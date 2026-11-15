import { lesson, module_, codeEx, fnEx, quiz, outputEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { typedFlashcard, estimateEx } from '../_formats.mjs';
import { ref, t, has, S, L } from './_local.mjs';

const M = 'metrics';

// ---------------------------------------------------------------- Lesson 1: counters, gauges and rates
const counters = lesson('counters-and-rates', 'Counters, Gauges and Rates', `
## Numbers over time

A **metric** is a number sampled over time with a name and a few labels: \`http_requests_total{route="/orders",status="500"}\`. Three kinds cover most needs:

- a **counter** only goes up (requests served, errors, bytes sent) and resets to 0 when the process restarts;
- a **gauge** goes up and down (queue length, memory in use, open connections);
- a **histogram** counts observations into buckets (request durations), so you can estimate percentiles later.

You almost never graph a raw counter. You graph its **rate**: how much it increased per second over a window.

### Worked example: increase with a reset

~~~js
// samples of a counter, taken every 15 s: [time in s, value]
const samples = [[0, 100], [15, 130], [30, 10], [45, 40]];
// 100 -> 130: +30
// 130 -> 10: the value dropped, so the process restarted; the counter began again at 0 and is now 10: +10
// 10 -> 40: +30
// increase = 70 over 45 s, rate = 70 / 45 ≈ 1.56 per second
~~~

Line by line: a drop can only mean a reset, so the new value itself is the increase since the reset. Treating the drop as \`10 - 130 = -120\` would make the graph dive below zero every deploy. Prometheus's \`rate()\` and \`increase()\` do exactly this.

### Common mistakes

- Graphing a counter's raw value, which only shows "it went up".
- Subtracting across a reset and getting negative rates after every deploy.
- Using a gauge for something that only increases (you lose increments between scrapes).
- Dividing by the number of samples instead of by elapsed time.
`, [
  quiz({
    slug: 'quiz-counter-or-gauge',
    prompt: 'Which of these should be a **gauge** rather than a counter?',
    options: ['Jobs currently waiting in the queue', 'Jobs completed since the process started', 'Emails sent since the process started', 'HTTP 500 responses since the process started'],
    answer: 0,
    hints: ['Which value can go down?'],
    explanation: 'Queue length rises and falls, so it is a gauge. The other three only increase, so they are counters, and you graph their rate.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'counter-increase',
    title: 'Increase of a counter, with resets',
    prompt: [
      'Export `increase(samples)`. `samples` is an array of `[timeSeconds, value]` pairs of one counter, in time order.',
      '',
      'Return the total increase: for each consecutive pair, add `next - prev` when the value did not drop, or `next` itself when it dropped (the process restarted and the counter began again from 0). Fewer than 2 samples gives 0.',
    ].join('\n'),
    fn: 'increase',
    starter: S('increase(samples)'),
    solution: L(
      'export function increase(samples) {',
      '  let total = 0;',
      '  for (let i = 1; i < samples.length; i++) {',
      '    const prev = samples[i - 1][1];',
      '    const next = samples[i][1];',
      '    total += next >= prev ? next - prev : next;',
      '  }',
      '  return total;',
      '}',
    ),
    cases: [
      { args: [[[0, 100], [15, 130], [30, 160]]], expect: 60 },
      { args: [[[0, 100], [15, 130], [30, 10], [45, 40]]], expect: 70 },
      { args: [[[0, 5]]], expect: 0, label: 'one sample has no increase' },
      { args: [[]], expect: 0, label: 'edge: no samples' },
      { args: [[[0, 7], [15, 7]]], expect: 0, label: 'an unchanged counter' },
      { args: [[[0, 50], [15, 0], [30, 0], [45, 3]]], expect: 3, label: 'a reset to exactly zero' },
    ],
    property: { gen: 'array(int(2, 8), (i) => [i * 15, int(0, 200)])', runs: 40 },
    hints: ['A drop can only mean a restart.', 'After a reset, the counter counted from 0 up to its new value, so the increase is the new value.'],
    explanation: 'Counters reset on restart, so a decrease is not negative traffic. Adding the new value after a drop counts what happened since the restart (and loses only what happened between the last scrape and the crash). This is how `increase()` in Prometheus keeps rates sane across deploys.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'counter-rate',
    title: 'Per-second rate over a window',
    prompt: [
      'Export `rate(samples, windowSeconds, now)`. Use only the samples with `now - windowSeconds <= time <= now`, compute their increase the same way as the previous exercise (drops are resets), and divide by the **elapsed time between the first and last sample used**.',
      '',
      'Return the rate rounded to 2 decimal places, or `null` when fewer than 2 samples are in the window.',
    ].join('\n'),
    fn: 'rate',
    starter: S('rate(samples, windowSeconds, now)'),
    solution: L(
      'export function rate(samples, windowSeconds, now) {',
      '  const used = samples.filter(([time]) => time >= now - windowSeconds && time <= now);',
      '  if (used.length < 2) return null;',
      '  let total = 0;',
      '  for (let i = 1; i < used.length; i++) {',
      '    const prev = used[i - 1][1], next = used[i][1];',
      '    total += next >= prev ? next - prev : next;',
      '  }',
      '  const elapsed = used[used.length - 1][0] - used[0][0];',
      '  return Math.round((total / elapsed) * 100) / 100;',
      '}',
    ),
    cases: [
      { args: [[[0, 0], [30, 60], [60, 120]], 60, 60], expect: 2 },
      { args: [[[0, 100], [15, 130], [30, 10], [45, 40]], 60, 45], expect: 1.56 },
      { args: [[[0, 0], [60, 600], [120, 660]], 60, 120], expect: 1, label: 'older samples are outside the window' },
      { args: [[[0, 0], [60, 600]], 30, 60], expect: null, label: 'only one sample in the window' },
      { args: [[[0, 0], [10, 10], [20, 40], [90, 50]], 30, 20], expect: 2, label: 'samples after now are ignored' },
      { args: [[[0, 5], [10, 5], [20, 15]], 20, 20], expect: 0.5, label: 'an unchanged value adds nothing' },
    ],
    hints: ['Filter by time first, then reuse the increase logic.', 'Divide by `last time - first time` of the samples you used, not by the window length or the sample count.'],
    explanation: 'Dividing by the time actually covered keeps the rate honest when scrapes are missing at the window edge. Rates are what alert rules and dashboards use: "errors per second" is comparable across instances and windows; "the counter is at 51,203" is not.',
    skills: ['observability'],
  }),
  fillEx({
    slug: 'fill-metric-kinds',
    mode: 'text',
    prompt: 'Complete the sentence.',
    template: 'A value that only goes up is a ___; a value that goes up and down is a ___; observations sorted into buckets form a ___.',
    blanks: [['counter'], ['gauge'], ['histogram']],
    hints: ['Requests served, memory in use, request durations.'],
    explanation: 'Counter, gauge and histogram are the three core metric kinds in Prometheus, OpenTelemetry and StatsD alike.',
  }),
  matchEx({
    slug: 'match-metric-kind',
    prompt: 'Match each measurement with the metric kind to use.',
    pairs: [
      ['HTTP requests served', 'counter'],
      ['database connections open right now', 'gauge'],
      ['request duration in milliseconds', 'histogram'],
      ['bytes uploaded since start', 'counter (graph its rate)'],
      ['disk space free', 'gauge (graph the value)'],
    ],
    hints: ['Does it go down? Do you need its distribution?'],
    explanation: 'Counters for things that accumulate, gauges for current levels, histograms for distributions you will want percentiles of.',
  }),
]);

// ---------------------------------------------------------------- Lesson 2: percentiles and histograms
const percentiles = lesson('percentiles', 'Percentiles, Not Averages', `
## The average hides the users who suffer

Latency is skewed: most requests are fast and a few are very slow. An average of 120 ms can hide that one request in fifty takes three seconds. **Percentiles** describe the distribution: p50 (the median) is what a typical request sees, p99 is what the slowest 1% see.

### Nearest-rank percentile

~~~js
function percentile(values, p) {          // p in (0, 100]
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);   // copy: never sort the caller's array
  const rank = Math.ceil((p / 100) * sorted.length);  // 1-based
  return sorted[rank - 1];
}
percentile([30, 10, 20, 40, 1000], 50);   // sorted 10,20,30,40,1000; rank ceil(2.5)=3 -> 30
percentile([30, 10, 20, 40, 1000], 99);   // rank ceil(4.95)=5 -> 1000
~~~

Note the comparator: the default \`sort()\` compares as strings and puts \`1000\` before \`20\`.

### Histograms

Services cannot keep every duration, so they count observations into **buckets** with upper bounds (\`le\`: less or equal), cumulatively: \`le=100: 900, le=250: 980, le=1000: 999, le=+Inf: 1000\`. To estimate a percentile, find the bucket the rank falls in and **interpolate linearly** inside it. That is what \`histogram_quantile\` does; the answer is only as precise as the bucket boundaries.

### Tail latency compounds

A page that calls 100 services in parallel waits for the slowest. If each has a 1% chance of being slow, the chance that at least one is slow is \`1 - 0.99^100\`, about 63%.

### Common mistakes

- Averaging percentiles across instances (the average of two p99s is not the p99 of the union).
- \`sort()\` without a numeric comparator.
- Sorting the input array in place inside a metrics helper.
- Buckets that do not cover the SLO threshold, so you cannot tell whether requests met it.
`, [
  quiz({
    slug: 'quiz-average-hides',
    prompt: 'A dashboard shows an average latency of 120 ms, but users complain of 3-second pages. What is the most likely explanation?',
    options: ['A small share of requests is very slow', 'The dashboard averages over the wrong unit', 'Users are measuring their network, not ours', 'The average is the 99th percentile'],
    answer: 0,
    hints: ['What does an average do with a few large values in many small ones?'],
    explanation: 'A long tail barely moves the mean: 98 requests at 60 ms and 2 at 3 s average about 119 ms. The p99 would show the 3-second requests immediately.',
    skills: ['percentiles'],
  }),
  fnEx({
    slug: 'percentile',
    title: 'Nearest-rank percentile',
    prompt: [
      'Export `percentile(values, p)` for `p` in (0, 100]: sort a **copy** of `values` numerically, take rank `ceil(p / 100 * n)` (1-based), and return that value. An empty array returns `null`. The input array must not be modified.',
    ].join('\n'),
    fn: 'percentile',
    starter: S('percentile(values, p)'),
    solution: L(
      'export function percentile(values, p) {',
      '  if (values.length === 0) return null;',
      '  const sorted = [...values].sort((a, b) => a - b);',
      '  const rank = Math.ceil((p / 100) * sorted.length);',
      '  return sorted[rank - 1];',
      '}',
    ),
    cases: [
      { args: [[30, 10, 20, 40, 1000], 50], expect: 30 },
      { args: [[30, 10, 20, 40, 1000], 99], expect: 1000 },
      { args: [[5, 1000, 20, 300], 50], expect: 20, label: 'numeric order, not string order' },
      { args: [[], 50], expect: null, label: 'edge: no values' },
      { args: [[7], 1], expect: 7, label: 'one value' },
      { args: [[1, 2, 3, 4], 100], expect: 4, label: 'p100 is the maximum' },
      { args: [[1, 2, 3, 4], 25], expect: 1, label: 'rank exactly on a boundary' },
    ],
    property: { gen: '[array(int(1, 30), () => int(1, 5000)), pick([50, 90, 95, 99, 99.9])]', runs: 50 },
    hints: ['`sort()` without a comparator compares strings: use `(a, b) => a - b`.', 'Sort a copy (`[...values]`): the tests freeze the input array.'],
    explanation: 'Nearest rank picks an actual observed value, which is easy to explain ("one request in a hundred took at least this long"). The numeric comparator matters (string sort puts 1000 before 20), and copying matters because metrics helpers are handed live arrays that other code still reads.',
    skills: ['percentiles', 'immutability'],
    reviewOf: ref(M, 'percentiles', 'histogram-quantile'),
  }),
  codeEx({
    slug: 'histogram-quantile',
    title: 'Estimate a percentile from histogram buckets',
    difficulty: 3,
    prompt: [
      'Export `histogramQuantile(q, buckets)`. `q` is in [0, 1]; `buckets` is an array of `{ le, count }` sorted by `le`, with **cumulative** counts, ending with `{ le: Infinity, count: total }`.',
      '',
      '- `rank = q * total`. Find the first bucket whose `count >= rank`.',
      '- If it is the `Infinity` bucket, return the `le` of the bucket before it (the highest finite bound).',
      '- Otherwise interpolate linearly between the previous bound (0 for the first bucket) and this bucket\'s `le`: `lower + (le - lower) * (rank - prevCount) / (count - prevCount)`.',
      '- Return `null` when `total` is 0. Round the result to 2 decimal places.',
    ].join('\n'),
    starter: S('histogramQuantile(q, buckets)'),
    solution: L(
      'export function histogramQuantile(q, buckets) {',
      '  const total = buckets[buckets.length - 1].count;',
      '  if (total === 0) return null;',
      '  const rank = q * total;',
      '  for (let i = 0; i < buckets.length; i++) {',
      '    const { le, count } = buckets[i];',
      '    if (count < rank) continue;',
      '    if (le === Infinity) return buckets[i - 1].le;',
      '    const lower = i === 0 ? 0 : buckets[i - 1].le;',
      '    const prevCount = i === 0 ? 0 : buckets[i - 1].count;',
      '    const inBucket = count - prevCount;',
      '    const value = inBucket === 0 ? le : lower + ((le - lower) * (rank - prevCount)) / inBucket;',
      '    return Math.round(value * 100) / 100;',
      '  }',
      '  return null;',
      '}',
    ),
    tests: [
      t('the median inside a bucket is interpolated', has('histogramQuantile') + "const b = [{ le: 100, count: 50 }, { le: 200, count: 100 }, { le: Infinity, count: 100 }];\nassert.equal(mod.histogramQuantile(0.5, b), 100);\nassert.equal(mod.histogramQuantile(0.75, b), 150);"),
      t('the first bucket interpolates from 0', "const b = [{ le: 100, count: 40 }, { le: 500, count: 100 }, { le: Infinity, count: 100 }];\nassert.equal(mod.histogramQuantile(0.2, b), 50);"),
      t('p99 in a wide bucket', "const b = [{ le: 100, count: 900 }, { le: 250, count: 980 }, { le: 1000, count: 999 }, { le: Infinity, count: 1000 }];\nassert.equal(mod.histogramQuantile(0.99, b), 644.74);\nassert.equal(mod.histogramQuantile(0.95, b), 193.75);"),
      t('ranks in the +Inf bucket return the highest finite bound', "const b = [{ le: 100, count: 90 }, { le: 250, count: 95 }, { le: Infinity, count: 100 }];\nassert.equal(mod.histogramQuantile(0.99, b), 250);"),
      t('a rank exactly on a bucket boundary stays in that bucket', "const b = [{ le: 100, count: 50 }, { le: 200, count: 50 }, { le: Infinity, count: 100 }];\nassert.equal(mod.histogramQuantile(0.5, b), 100);"),
      t('no observations gives null', "assert.equal(mod.histogramQuantile(0.5, [{ le: 100, count: 0 }, { le: Infinity, count: 0 }]), null);"),
    ],
    hints: ['Counts are cumulative: the number of observations inside bucket i is `count[i] - count[i-1]`.', 'Interpolate from the previous bound: `lower + (le - lower) * (rank - prevCount) / inBucket`.'],
    explanation: 'Histograms trade precision for bounded memory: the estimate assumes observations are spread evenly inside a bucket, so a p99 in a 250-1000 ms bucket could be off by hundreds of milliseconds. That is why bucket bounds should sit close to the thresholds you care about (your SLO latency), and why `+Inf` answers are capped at the highest finite bound.',
    skills: ['percentiles', 'observability'],
  }),
  outputEx({
    slug: 'out-mean-vs-p99',
    prompt: 'What does this print?',
    code: code`
      const durations = [...Array(98).fill(60), 3000, 3000];
      const mean = durations.reduce((a, b) => a + b, 0) / durations.length;
      const sorted = [...durations].sort((a, b) => a - b);
      const p99 = sorted[Math.ceil(0.99 * sorted.length) - 1];
      console.log(Math.round(mean), p99);
      console.log([1000, 20, 300].sort().join(','));
    `,
    hints: ['Mean: (98 × 60 + 6000) / 100. The last line sorts without a comparator.'],
    explanation: 'The mean is 118.8, which rounds to 119, while p99 is 3000: the average hides the slow requests completely. The last line shows the string-sort trap: without a comparator, `1000` sorts before `20`.',
    skills: ['percentiles'],
  }),
  estimateEx({
    slug: 'est-fan-out-tail',
    title: 'Fan-out and the tail',
    prompt: 'A product page calls **100** backend services in parallel and waits for all of them. Each service is slow (over 1 s) on **1%** of calls, independently. Estimate the share of page loads that hit at least one slow call.',
    givens: ['P(no slow call) = 0.99^100', '0.99^100 ≈ e^-1'],
    units: ['%', 'per mille'],
    answer: [63, '%'],
    tolerance: 1.3,
    suggestedSeconds: 120,
    assumptionsPrompt: 'What is the chance a single page load sees no slow call?',
    solution: '0.99^100 ≈ 0.366, so about **63%** of page loads see at least one slow call: each service\'s p99 becomes the page\'s typical experience.',
    hints: ['Work out the chance that all 100 calls are fast, then subtract from 1.'],
    explanation: 'Fan-out turns rare tail latency into the common case, which is why services that fan out track p99 and p99.9, use timeouts with fallbacks, and sometimes send hedged requests.',
    skills: ['percentiles', 'capacity-estimation'],
  }),
  spotEx({
    slug: 'spot-average-p99',
    prompt: 'The dashboard\'s "fleet p99" panel reads 180 ms, but the slowest instance alone has a p99 of 900 ms and serves a third of the traffic. Which line produces the misleading number?',
    code: code`
      export function fleetP99(instances) {
        // instances: [{ id, durations: number[] }]
        const perInstance = instances.map((i) => percentile(i.durations, 99));
        return perInstance.reduce((a, b) => a + b, 0) / perInstance.length;
      }
    `,
    bugLines: [4],
    hints: ['Is the average of three p99s the p99 of all requests?'],
    explanation: 'Percentiles do not average: line 4 gives each instance equal weight and blends their tails away. Compute the percentile over all durations together (or merge histograms bucket by bucket, which is what `histogram_quantile(sum by (le) ...)` does).',
    skills: ['percentiles'],
  }),
  typedFlashcard({
    slug: 'card-p50',
    front: 'Which percentile is another name for the median?',
    back: '**p50**: half of the requests are faster, half slower.',
    accept: ['p50', '50', '50th', 'the 50th percentile', '50th percentile'],
    explanation: 'p50 describes the typical request; p95 and p99 describe the tail users complain about.',
  }),
]);

// ---------------------------------------------------------------- Lesson 3: labels and cardinality
const cardinality = lesson('cardinality', 'Labels and Cardinality', `
## Every label value is a new time series

\`http_requests_total{route, method, status}\` is not one series: it is one series **per combination** of label values. With 20 routes, 4 methods and 6 statuses that is up to 480 series, which is fine. Add a \`userId\` label with 200,000 users and it is up to 96 million series, which takes down the metrics backend (and the bill).

### Keep labels bounded

- Use the **route pattern** (\`/users/:id\`), never the raw path (\`/users/48213\`).
- Use status **classes** or exact codes, never error messages.
- Put unbounded values (user ids, order ids, request ids) in **logs and traces**, not metric labels.

### Worked example: normalising a path

~~~js
function routeLabel(path) {
  return path
    .split('?')[0]
    .split('/')
    .map((seg) => (/^\\d+$/.test(seg) || UUID.test(seg) ? ':id' : seg))
    .join('/');
}
routeLabel('/users/48213/orders/9?expand=items');   // '/users/:id/orders/:id'
~~~

Walk through it: drop the query string, then replace each numeric or UUID segment with \`:id\`. In a framework, prefer the matched route (\`req.route.path\` in Express) over guessing from the URL.

### Common mistakes

- \`userId\`, \`email\` or a full URL as a label.
- Error messages as label values (\`timeout after 5003ms\`, \`timeout after 5004ms\` ...).
- Forgetting the query string, so every search term creates a series.
`, [
  quiz({
    slug: 'quiz-cardinality',
    prompt: 'Which label is safe to add to a request counter on a busy service?',
    options: ['`status_class` (2xx, 4xx, 5xx)', '`user_id`', '`request_path` (the raw URL path)', '`error_message`'],
    answer: 0,
    hints: ['How many distinct values can each label take?'],
    explanation: 'A status class has a handful of values. User ids, raw paths and error messages are unbounded, and each distinct value creates a new time series.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'series-count',
    title: 'How many series will this metric create?',
    prompt: [
      'Export `seriesCount(samples)`. `samples` is an array of label objects seen for one metric (for example `{ route: \'/a\', status: \'200\' }`). Return the number of **distinct label combinations**.',
      '',
      'Two objects are the same combination when they have the same keys with the same values, regardless of key order. A missing key is different from any value.',
    ].join('\n'),
    fn: 'seriesCount',
    starter: S('seriesCount(samples)'),
    solution: L(
      'export function seriesCount(samples) {',
      '  const seen = new Set();',
      '  for (const labels of samples) {',
      '    const key = JSON.stringify(Object.keys(labels).sort().map((k) => [k, labels[k]]));',
      '    seen.add(key);',
      '  }',
      '  return seen.size;',
      '}',
    ),
    cases: [
      { args: [[{ route: '/a', status: '200' }, { route: '/a', status: '200' }, { route: '/a', status: '500' }]], expect: 2 },
      { args: [[]], expect: 0, label: 'edge: nothing seen' },
      { args: [[{ a: '1', b: '2' }, { b: '2', a: '1' }]], expect: 1, label: 'key order does not matter' },
      { args: [[{ route: '/a' }, { route: '/a', status: '200' }]], expect: 2, label: 'a missing label is a different series' },
      { args: [[{ k: '1' }, { k: 1 }]], expect: 2, label: 'the string 1 and the number 1 differ' },
    ],
    hints: ['Two label objects are the same series when their key-value pairs match, whatever the key order.', 'Build a canonical key per object: sort its keys, then serialize the pairs.'],
    explanation: 'Sorting keys before serializing makes `{a,b}` and `{b,a}` one series, which is how metrics backends identify series. Counting combinations up front is a cheap check before adding a label: multiply the distinct values and see whether the result is in the hundreds or the millions.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'route-label',
    title: 'Normalise a path into a route label',
    prompt: [
      'Export `routeLabel(path)`: drop everything from the first `?` or `#`, then replace every path segment that is all digits, or a UUID (8-4-4-4-12 hex digits, any case), with `:id`. Keep empty segments, so the leading `/` and a trailing `/` survive.',
    ].join('\n'),
    fn: 'routeLabel',
    starter: S('routeLabel(path)'),
    solution: L(
      'const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;',
      'export function routeLabel(path) {',
      '  return path',
      '    .split(/[?#]/)[0]',
      "    .split('/')",
      "    .map((seg) => (/^\\d+$/.test(seg) || UUID.test(seg) ? ':id' : seg))",
      "    .join('/');",
      '}',
    ),
    cases: [
      { args: ['/users/48213/orders/9'], expect: '/users/:id/orders/:id' },
      { args: ['/search?q=red+shoes'], expect: '/search' },
      { args: ['/files/3F2504E0-4F89-11D3-9A0C-0305E82C3301'], expect: '/files/:id', label: 'upper-case UUIDs' },
      { args: ['/v2/items'], expect: '/v2/items', label: 'segments that only contain digits are ids, v2 is not' },
      { args: ['/orders/12/'], expect: '/orders/:id/', label: 'trailing slash kept' },
      { args: ['/docs#install'], expect: '/docs', label: 'fragments are dropped' },
      { args: ['/a/12ab'], expect: '/a/12ab', label: 'mixed segments are kept' },
    ],
    hints: ['Split on `?` or `#` first, then map over the `/` segments.', 'Anchor both patterns so `v2` and `12ab` are not treated as ids.'],
    explanation: 'Normalising paths keeps the `route` label to the number of routes in the app instead of the number of records in the database. Anchored patterns matter: an unanchored `\\d+` would turn `/v2/items` into `/v:id/items`. In Express, `req.route.path` gives the matched pattern directly; this function is the fallback for middleware that runs before routing.',
    skills: ['observability', 'regex-basics'],
  }),
  spotEx({
    slug: 'spot-user-label',
    prompt: 'A week after this change the metrics backend runs out of memory and drops data. Which line is responsible?',
    code: code`
      app.use((req, res, next) => {
        const start = process.hrtime.bigint();
        res.on('finish', () => {
          const ms = Number(process.hrtime.bigint() - start) / 1e6;
          const labels = { route: req.route?.path ?? 'unmatched', method: req.method, status: String(res.statusCode) };
          httpDuration.observe({ ...labels, user: String(req.session?.userId ?? 'anon') }, ms);
        });
        next();
      });
    `,
    bugLines: [6],
    hints: ['Which label has as many values as there are users?'],
    explanation: 'Line 6 adds a `user` label, so every user creates a new set of histogram series (one per bucket per route per status). Per-user data belongs in logs and traces; metrics keep bounded labels like route, method and status.',
    skills: ['observability'],
  }),
  stepsEx({
    slug: 'steps-series-math',
    prompt: 'Estimate how many time series a histogram creates.',
    steps: [
      { text: '`http_request_duration_ms` has labels `route` (25 values), `method` (4) and `status` (8).', question: 'How many label combinations at most?', options: ['800', '37', '200', '100'], answer: 0 },
      { text: '25 × 4 × 8 = 800 combinations. A histogram also creates one series per bucket, plus `_sum` and `_count`. With 10 buckets (plus `+Inf`):', question: 'About how many series is that?', options: ['10,400', '800', '10,800', '1,600'], answer: 0 },
      { text: '800 × (11 bucket series + sum + count) = 10,400 series. Fine. Adding a `customer` label with 5,000 values multiplies that by 5,000: 52 million, which no backend will hold cheaply.' },
    ],
    hints: ['Multiply the distinct values; then multiply by the series each combination produces.'],
    explanation: 'Cardinality multiplies: every label multiplies the series count, and histograms multiply it again by their bucket count. Doing this arithmetic before adding a label is the habit that prevents metric outages.',
    skills: ['observability', 'capacity-estimation'],
  }),
]);

// ---------------------------------------------------------------- Lesson 4: instrumenting Express
const instrument = lesson('instrumenting-express', 'Instrumenting a Real Express App', `
## RED metrics from one middleware

A single middleware can record the three RED signals for every route: count the request (**rate**), label it by status (**errors**), and observe its duration (**duration**). The trick is to record when the response **finishes**, not when the handler returns, and to label by the matched **route pattern**:

~~~js
app.use((req, res, next) => {
  const start = now();
  res.on('finish', () => {
    const route = req.route?.path ? req.baseUrl + req.route.path : 'unmatched';
    metrics.inc('http_requests_total', { method: req.method, route, status: String(res.statusCode) });
    metrics.observe('http_request_duration_ms', { method: req.method, route }, now() - start);
  });
  next();
});
~~~

Walk through it: \`res.on('finish')\` fires after the last byte is handed to the OS, so async handlers, error middleware and 404s are all measured. \`req.route\` is only set once a route matched, so unmatched paths share one label instead of creating a series per random URL a scanner tries. \`now\` is injected so tests control time.

In production, a library such as \`prom-client\` or OpenTelemetry's HTTP instrumentation does this; the shape is the same.

### Common mistakes

- Measuring in the handler (\`const ms = now() - start\` before \`res.json\`), which misses serialisation and every request that errors.
- Labelling by \`req.path\`, so every id creates a new series.
- Forgetting 404s and errors: they are exactly the requests you need to count.
`, [
  quiz({
    slug: 'quiz-finish-event',
    prompt: 'Why record request metrics in `res.on(\'finish\')` rather than at the end of each route handler?',
    options: [
      'It also covers 404s, errors and async handlers',
      'Handlers cannot read the clock in Express',
      'The finish event is the only place labels work',
      'It makes the middleware run before the handler',
    ],
    answer: 0,
    hints: ['Which requests never reach the end of a route handler?'],
    explanation: 'A middleware that listens for `finish` sees every response, including unmatched routes, thrown errors handled by error middleware, and handlers that respond after an await, with the final status code.',
    skills: ['observability'],
  }),
  codeEx({
    slug: 'red-middleware',
    title: 'Count and time every request',
    prompt: [
      'Using the real `express`, export `makeApp(now)` (an injected clock returning milliseconds) that returns `{ app, metrics }`:',
      '',
      '- `metrics.requests` is a `Map` from `\'METHOD route status\'` (for example `\'GET /users/:id 200\'`) to a count; `metrics.durations` is a `Map` from `\'METHOD route\'` to an array of durations in ms.',
      '- Register a middleware **before** the routes that records each request when the response **finishes**. `route` is `req.baseUrl + req.route.path` when a route matched, otherwise `\'unmatched\'`.',
      "- Routes: `GET /users/:id` answers 200 `{ id }` (from the param); `POST /users` answers 201 `{ ok: true }`; `GET /boom` throws an Error, which an error handler (after the routes) turns into a 500 `{ error: 'internal' }`.",
    ].join('\n'),
    starter: L(
      "import express from 'express';",
      'export function makeApp(now) {',
      '  const app = express();',
      '  const metrics = { requests: new Map(), durations: new Map() };',
      '  // your middleware and routes here',
      '  return { app, metrics };',
      '}',
    ),
    solution: L(
      "import express from 'express';",
      '',
      'export function makeApp(now) {',
      '  const app = express();',
      '  const metrics = { requests: new Map(), durations: new Map() };',
      '  app.use((req, res, next) => {',
      '    const start = now();',
      "    res.on('finish', () => {",
      "      const route = req.route?.path ? req.baseUrl + req.route.path : 'unmatched';",
      '      const key = `${req.method} ${route} ${res.statusCode}`;',
      '      metrics.requests.set(key, (metrics.requests.get(key) ?? 0) + 1);',
      '      const dKey = `${req.method} ${route}`;',
      '      const list = metrics.durations.get(dKey) ?? [];',
      '      list.push(now() - start);',
      '      metrics.durations.set(dKey, list);',
      '    });',
      '    next();',
      '  });',
      "  app.get('/users/:id', (req, res) => res.status(200).json({ id: req.params.id }));",
      "  app.post('/users', (req, res) => res.status(201).json({ ok: true }));",
      "  app.get('/boom', () => { throw new Error('boom'); });",
      "  app.use((err, req, res, next) => res.status(500).json({ error: 'internal' }));",
      '  return { app, metrics };',
      '}',
    ),
    tests: [
      t('counts requests by route pattern and status', has('makeApp') + "let clock = 0;\nconst { app, metrics } = mod.makeApp(() => clock);\nawait inject(app, { method: 'GET', url: '/users/1' });\nawait inject(app, { method: 'GET', url: '/users/2' });\nawait inject(app, { method: 'POST', url: '/users', body: {} });\nassert.equal(metrics.requests.get('GET /users/:id 200'), 2);\nassert.equal(metrics.requests.get('POST /users 201'), 1);\nassert.ok(![...metrics.requests.keys()].some((k) => k.includes('/users/1')), 'label by the route pattern, not the raw path');"),
      t('unmatched paths share one label', "const { app, metrics } = mod.makeApp(() => 0);\nconst r = await inject(app, { method: 'GET', url: '/wp-admin.php' });\nassert.equal(r.status, 404);\nawait inject(app, { method: 'GET', url: '/random/123' });\nassert.equal(metrics.requests.get('GET unmatched 404'), 2);"),
      t('errors are counted with their 500 status', "const { app, metrics } = mod.makeApp(() => 0);\nconst r = await inject(app, { method: 'GET', url: '/boom' });\nassert.equal(r.status, 500);\nassert.deepStrictEqual(r.json, { error: 'internal' });\nassert.equal(metrics.requests.get('GET /boom 500'), 1);"),
      t('durations come from the injected clock at finish', "let clock = 1000;\nconst { app, metrics } = mod.makeApp(() => { const t = clock; clock += 25; return t; });\nawait inject(app, { method: 'GET', url: '/users/7' });\nawait inject(app, { method: 'GET', url: '/users/8' });\nassert.deepStrictEqual(metrics.durations.get('GET /users/:id'), [25, 25]);"),
    ],
    hints: ['Register the metrics middleware first; inside it, listen for `res.on(\'finish\')` and read `req.route` there.', 'Unmatched requests have no `req.route`; label them `unmatched`. The error handler has four parameters and goes after the routes.'],
    explanation: 'Reading `req.route` in the finish handler works because Express has matched the route by then; at the start of the middleware it is still undefined. Recording at finish counts 404s and 500s (the requests an error-rate metric exists for), and the injected clock makes the durations testable, the same way a real histogram would observe them.',
    skills: ['observability', 'http-semantics'],
  }),
  fillEx({
    slug: 'fill-route-label',
    prompt: 'Complete the label so it uses the matched route pattern, with a single label for anything unmatched.',
    template: "res.on('___', () => {\n  const route = req.route?.path ? req.baseUrl + req.___.path : '___';\n});",
    blanks: [['finish'], ['route'], ['unmatched']],
    hints: ['The event fires when the response is done; Express stores the matched route on the request.'],
    explanation: '`finish` fires after the response is sent, when `req.route` holds the matched pattern; unmatched requests share one label so scanners cannot create series.',
    skills: ['observability'],
  }),
  outputEx({
    slug: 'out-route-vs-path',
    prompt: 'What does this print?',
    code: code`
      const seen = new Set();
      const paths = ['/users/1', '/users/2', '/users/3', '/orders/9'];
      const pattern = (p) => p.replace(/\\/\\d+$/, '/:id');
      for (const p of paths) seen.add('path=' + p);
      for (const p of paths) seen.add('route=' + pattern(p));
      console.log(seen.size);
      console.log([...seen].filter((s) => s.startsWith('route=')).join(' '));
    `,
    hints: ['Four distinct paths, but how many distinct patterns?'],
    explanation: 'Raw paths give 4 label values (and one more per user in production); patterns give 2. The set holds 4 + 2 = 6 entries. Every distinct label value is a separate time series, which is why metrics label by pattern.',
    skills: ['observability'],
  }),
]);

export default module_(M, 'Metrics', [counters, percentiles, cardinality, instrument]);
