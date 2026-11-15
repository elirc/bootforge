import { lesson, module_, codeEx, fnEx, quiz, outputEx, fillEx, spotEx, matchEx, stepsEx, parsonsEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';
import { ref, t, has, S, L } from './_local.mjs';

const M = 'tracing';

// ---------------------------------------------------------------- Lesson 1: trace context
const contextLesson = lesson('trace-context', 'Trace Context and traceparent', `
## One request, many services

A **trace** is the tree of work one request caused: the API handler, its database queries, the call to the payment service and that service's own queries. Each unit of work is a **span** with a name, a start and end time, a span id, and the id of its parent span. All spans of one request share a **trace id**.

To connect spans across services, the caller sends the trace context in a header. The W3C standard (used by OpenTelemetry and most vendors) is **traceparent**:

~~~text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             |  |                                |                |
          version  trace-id (32 hex)       parent-id (16 hex)   flags (01 = sampled)
~~~

### Worked example: continuing a trace

~~~js
const incoming = parseTraceparent(req.headers.traceparent);
// { traceId: '4bf9...4736', parentId: '00f0...02b7', sampled: true }
const mySpanId = newSpanId();                      // 16 hex characters, not all zeros
const outgoing = \`00-\${incoming.traceId}-\${mySpanId}-01\`;
await fetch(paymentUrl, { headers: { traceparent: outgoing } });
~~~

The trace id travels unchanged; the parent id becomes **this** service's span id, so the payment service's spans hang under ours. The sampled flag travels too, so every service makes the same keep-or-drop decision.

### Validation

The header comes from outside: version \`00\`, lower-case hex of exactly the right lengths, and an all-zero trace id or parent id is invalid. An invalid header is ignored (start a new trace), never trusted.

### Common mistakes

- Generating a new trace id in every service, so a request becomes five unrelated traces.
- Forwarding the incoming parent id unchanged, so downstream spans attach to the wrong parent.
- Accepting upper-case hex or all-zero ids.
`, [
  quiz({
    slug: 'quiz-trace-vs-span',
    prompt: 'A request hits the API, which queries the database twice and calls a payment service. How many trace ids should the resulting spans share?',
    options: ['One for all of them', 'One per service involved', 'One per database query', 'One per span'],
    answer: 0,
    hints: ['A trace is everything one request caused.'],
    explanation: 'Every span caused by the request shares one trace id; each span has its own span id and points at its parent. That is what lets a tracing UI draw the whole request as one waterfall.',
    skills: ['distributed-tracing'],
  }),
  fnEx({
    slug: 'parse-traceparent',
    title: 'Parse a traceparent header',
    prompt: [
      'Export `parseTraceparent(header)`. A valid header is four `-`-separated fields:',
      '',
      '- version: exactly `00`;',
      '- trace id: 32 **lower-case** hex characters, not all zeros;',
      '- parent id: 16 lower-case hex characters, not all zeros;',
      '- flags: 2 lower-case hex characters; the trace is sampled when bit 0 is set (`flags & 1`).',
      '',
      'Return `{ traceId, parentId, sampled }`, or `null` for anything else (including a missing header).',
    ].join('\n'),
    fn: 'parseTraceparent',
    starter: S('parseTraceparent(header)'),
    solution: L(
      'export function parseTraceparent(header) {',
      "  if (typeof header !== 'string') return null;",
      '  const m = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/.exec(header);',
      '  if (!m) return null;',
      '  const [, traceId, parentId, flags] = m;',
      '  if (/^0+$/.test(traceId) || /^0+$/.test(parentId)) return null;',
      '  return { traceId, parentId, sampled: (parseInt(flags, 16) & 1) === 1 };',
      '}',
    ),
    cases: [
      { args: ['00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01'], expect: { traceId: '4bf92f3577b34da6a3ce929d0e0e4736', parentId: '00f067aa0ba902b7', sampled: true } },
      { args: ['00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-00'], expect: { traceId: '4bf92f3577b34da6a3ce929d0e0e4736', parentId: '00f067aa0ba902b7', sampled: false } },
      { args: ['00-00000000000000000000000000000000-00f067aa0ba902b7-01'], expect: null, label: 'an all-zero trace id is invalid' },
      { args: ['00-4bf92f3577b34da6a3ce929d0e0e4736-0000000000000000-01'], expect: null, label: 'an all-zero parent id is invalid' },
      { args: ['00-4BF92F3577B34DA6A3CE929D0E0E4736-00f067aa0ba902b7-01'], expect: null, label: 'upper-case hex is invalid' },
      { args: ['01-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01'], expect: null, label: 'only version 00' },
      { args: ['00-4bf92f3577b34da6a3ce929d0e0e473-00f067aa0ba902b7-01'], expect: null, label: 'a trace id one character short' },
      { args: [['00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01']], expect: null, label: 'a repeated header arrives as an array: not trusted' },
      { args: ['00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-f1'], expect: { traceId: '4bf92f3577b34da6a3ce929d0e0e4736', parentId: '00f067aa0ba902b7', sampled: true }, label: 'flags are hexadecimal' },
      { args: ['00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-03'], expect: { traceId: '4bf92f3577b34da6a3ce929d0e0e4736', parentId: '00f067aa0ba902b7', sampled: true }, label: 'other flag bits do not matter' },
      { args: [null], expect: null, label: 'no header' },
    ],
    hints: ['One anchored regex with exact lengths: `/^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/`.', 'Then reject all-zero ids, and read the sampled bit with `parseInt(flags, 16) & 1`.'],
    explanation: 'Strict parsing matters because the header is client-controlled and its ids end up as keys in your tracing backend. Testing bit 0 instead of comparing flags to `01` keeps working when newer specs define more flag bits.',
    skills: ['distributed-tracing', 'crud-validation'],
  }),
  fnEx({
    slug: 'child-traceparent',
    title: 'Build the header for an outgoing call',
    prompt: [
      'Export `childTraceparent(incoming, spanId)`: the `traceparent` value for an outgoing call made from inside span `spanId`.',
      '',
      '- `incoming` is a parsed context (`{ traceId, parentId, sampled }`) or `null`.',
      '- With a context, keep its `traceId` and `sampled` flag (`01` or `00`) and use `spanId` as the new parent id.',
      '- With `null`, there is no trace to continue: return `null` (the caller starts a new trace elsewhere).',
    ].join('\n'),
    fn: 'childTraceparent',
    starter: S('childTraceparent(incoming, spanId)'),
    solution: L(
      'export function childTraceparent(incoming, spanId) {',
      '  if (!incoming) return null;',
      "  return `00-${incoming.traceId}-${spanId}-${incoming.sampled ? '01' : '00'}`;",
      '}',
    ),
    cases: [
      { args: [{ traceId: '4bf92f3577b34da6a3ce929d0e0e4736', parentId: '00f067aa0ba902b7', sampled: true }, 'b7ad6b7169203331'], expect: '00-4bf92f3577b34da6a3ce929d0e0e4736-b7ad6b7169203331-01' },
      { args: [{ traceId: '4bf92f3577b34da6a3ce929d0e0e4736', parentId: '00f067aa0ba902b7', sampled: false }, 'b7ad6b7169203331'], expect: '00-4bf92f3577b34da6a3ce929d0e0e4736-b7ad6b7169203331-00', label: 'an unsampled trace stays unsampled' },
      { args: [null, 'b7ad6b7169203331'], expect: null, label: 'no incoming context' },
      { args: [{ traceId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', parentId: '1111111111111111', sampled: true }, '2222222222222222'], expect: '00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-2222222222222222-01', label: 'the incoming parent id is replaced' },
    ],
    hints: ['Keep the version format: 00, the trace id, a 16-character parent id, and the flags.', 'The trace id travels unchanged; the parent id becomes your own span id.'],
    explanation: 'Replacing the parent id with your span id is what nests the downstream service\'s spans under yours. Forwarding the incoming parent id instead would make them siblings of your span, and propagating the sampled flag keeps every service\'s keep-or-drop decision consistent.',
    skills: ['distributed-tracing'],
  }),
  fillEx({
    slug: 'fill-traceparent-parts',
    prompt: 'Label the four parts of `00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`.',
    mode: 'text',
    template: '`00` is the ___; `4bf9...4736` is the ___ id; `00f0...02b7` is the ___ id; `01` holds the ___ flag.',
    blanks: [['version'], ['trace'], ['parent', 'parent span', 'span'], ['sampled', 'sampling', 'sample']],
    hints: ['Version, then two ids, then flags.'],
    explanation: 'traceparent is version-traceid-parentid-flags. The trace id identifies the whole request; the parent id is the caller\'s span.',
  }),
  spotEx({
    slug: 'spot-new-trace',
    prompt: 'In the tracing UI, every request to the API shows up as two separate traces: one for the API and one for the inventory service. Which line breaks the link?',
    code: code`
      export async function getStock(req, sku) {
        const ctx = parseTraceparent(req.headers.traceparent);
        const span = startSpan('inventory.get', ctx);
        const header = \`00-\${randomTraceId()}-\${span.id}-01\`;
        const res = await fetch(inventoryUrl + '/stock/' + sku, { headers: { traceparent: header } });
        span.end();
        return res.json();
      }
    `,
    bugLines: [4],
    hints: ['Which id should travel unchanged to the next service?'],
    explanation: 'Line 4 starts a fresh trace id for the outgoing call, so the inventory service\'s spans belong to a new trace. It must reuse `ctx.traceId` (and `ctx.sampled`), changing only the parent id to `span.id`.',
    skills: ['distributed-tracing'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: span trees
const trees = lesson('span-trees', 'Reading Span Trees and Waterfalls', `
## From a flat list to a story

A tracing backend receives spans as a flat list: \`{ id, parentId, name, start, end }\`. The UI rebuilds the tree (children grouped under their parent, sorted by start time) and draws a **waterfall**: one bar per span, indented by depth.

### Worked example

~~~text
GET /checkout          0 ─────────────────────────── 480 ms
  auth.verify          5 ──── 40
  cart.load           42 ─────── 120
    db.query          50 ───── 110
  payment.charge     125 ────────────────────── 470
    http POST /pay   130 ───────────────────── 465
~~~

Reading it: the request took 480 ms, and \`payment.charge\` took 345 of them. Within it, almost all the time is the outgoing HTTP call, so the slowness is in the payment provider, not in our code. Spans that run **one after another** add up; spans that overlap ran concurrently.

### The slowest path

To find where to look first, start at the root and repeatedly step into the child that **ends last**: it is the one the parent was waiting for at the end. Here: \`GET /checkout\` → \`payment.charge\` → \`http POST /pay\`.

### Self time

A span's **self time** is its duration minus the time covered by its children. A parent with large self time is doing slow work itself (CPU, a lock, an unrecorded call).

### Common mistakes

- Optimising the longest span without checking whether it overlapped with others.
- Ignoring orphan spans (a parent id that never arrived), usually a propagation bug.
- Summing children durations for self time when children overlap.
`, [
  quiz({
    slug: 'quiz-waterfall-overlap',
    prompt: 'A request takes 300 ms. Its two child spans, `db.users` (0-250 ms) and `db.orders` (10-260 ms), overlap almost completely. What does that mean?',
    options: [
      'They ran at once: speeding one up barely helps',
      'They ran one after the other, for 500 ms in total',
      'The tracer recorded the same query twice',
      'The parent span ended before its children',
    ],
    answer: 0,
    hints: ['What does it mean for two bars in a waterfall to overlap?'],
    explanation: 'Overlapping spans ran at the same time, so the request waits for the slower of the two. Making `db.users` instant would save almost nothing while `db.orders` still takes 250 ms.',
    skills: ['distributed-tracing'],
  }),
  fnEx({
    slug: 'build-span-tree',
    title: 'Rebuild the tree from a flat span list',
    prompt: [
      'Export `buildTree(spans)`. Each span is `{ id, parentId, name, start, end }`; the root has `parentId: null`.',
      '',
      'Return the root as `{ name, ms, children }`, where `ms` is `end - start` and `children` are the child spans built the same way, **sorted by start time**. Spans whose parent is not in the list (orphans) are ignored. Return `null` when there is no root. The input must not be modified.',
    ].join('\n'),
    fn: 'buildTree',
    starter: S('buildTree(spans)'),
    solution: L(
      'export function buildTree(spans) {',
      '  const byParent = new Map();',
      '  for (const span of spans) {',
      '    const list = byParent.get(span.parentId) ?? [];',
      '    list.push(span);',
      '    byParent.set(span.parentId, list);',
      '  }',
      '  const build = (span) => ({',
      '    name: span.name,',
      '    ms: span.end - span.start,',
      '    children: [...(byParent.get(span.id) ?? [])].sort((a, b) => a.start - b.start).map(build),',
      '  });',
      '  const root = spans.find((span) => span.parentId === null);',
      '  return root ? build(root) : null;',
      '}',
    ),
    cases: [
      { args: [[{ id: 'a', parentId: null, name: 'GET /', start: 0, end: 100 }, { id: 'b', parentId: 'a', name: 'db', start: 10, end: 60 }]], expect: { name: 'GET /', ms: 100, children: [{ name: 'db', ms: 50, children: [] }] } },
      { args: [[{ id: 'c', parentId: 'a', name: 'late', start: 50, end: 70 }, { id: 'b', parentId: 'a', name: 'early', start: 5, end: 20 }, { id: 'a', parentId: null, name: 'root', start: 0, end: 80 }]], expect: { name: 'root', ms: 80, children: [{ name: 'early', ms: 15, children: [] }, { name: 'late', ms: 20, children: [] }] }, label: 'children sorted by start, input in any order' },
      { args: [[{ id: 'a', parentId: null, name: 'r', start: 0, end: 9 }, { id: 'b', parentId: 'a', name: 'x', start: 1, end: 8 }, { id: 'c', parentId: 'b', name: 'y', start: 2, end: 3 }]], expect: { name: 'r', ms: 9, children: [{ name: 'x', ms: 7, children: [{ name: 'y', ms: 1, children: [] }] }] }, label: 'grandchildren' },
      { args: [[{ id: 'a', parentId: null, name: 'r', start: 0, end: 5 }, { id: 'z', parentId: 'missing', name: 'orphan', start: 1, end: 2 }]], expect: { name: 'r', ms: 5, children: [] }, label: 'orphans are ignored' },
      { args: [[]], expect: null, label: 'edge: no spans' },
    ],
    hints: ['Group spans by `parentId` in a Map first, then build recursively from the root.', 'Sort a copy of each child list by `start`.'],
    explanation: 'Grouping by parent once and recursing is linear in the number of spans, which matters for traces with thousands of spans. Sorting by start time is what makes the waterfall read top to bottom in time order; orphans are dropped here, but a real UI shows them, because they reveal a broken propagation hop.',
    skills: ['distributed-tracing', 'recursion'],
    reviewOf: ref(M, 'span-trees', 'slowest-path'),
  }),
  codeEx({
    slug: 'slowest-path',
    title: 'Follow the slowest path',
    difficulty: 3,
    prompt: [
      'Export `slowestPath(spans)` (same span shape as before). Start at the root and repeatedly step into the child that **ends last**; on a tie, the one that started first; if still tied, the one listed first. Return the list of span names visited, from the root down. Return `[]` when there is no root.',
      '',
      'Also export `selfTime(spans, id)`: the duration of span `id` minus the length of the **union** of its children\'s intervals (clipped to the span), so overlapping children are not counted twice.',
    ].join('\n'),
    starter: L(S('slowestPath(spans)'), S('selfTime(spans, id)')),
    solution: L(
      'const childrenOf = (spans, id) => spans.filter((s) => s.parentId === id);',
      '',
      'export function slowestPath(spans) {',
      '  let current = spans.find((s) => s.parentId === null);',
      '  const path = [];',
      '  while (current) {',
      '    path.push(current.name);',
      '    const kids = childrenOf(spans, current.id);',
      '    current = kids.reduce((best, s) => (!best || s.end > best.end || (s.end === best.end && s.start < best.start) ? s : best), null);',
      '  }',
      '  return path;',
      '}',
      '',
      'export function selfTime(spans, id) {',
      '  const span = spans.find((s) => s.id === id);',
      '  const intervals = childrenOf(spans, id)',
      '    .map((c) => [Math.max(c.start, span.start), Math.min(c.end, span.end)])',
      '    .filter(([a, b]) => b > a)',
      '    .sort((x, y) => x[0] - y[0]);',
      '  let covered = 0;',
      '  let curStart = null, curEnd = null;',
      '  for (const [a, b] of intervals) {',
      '    if (curEnd === null || a > curEnd) {',
      '      if (curEnd !== null) covered += curEnd - curStart;',
      '      curStart = a; curEnd = b;',
      '    } else if (b > curEnd) curEnd = b;',
      '  }',
      '  if (curEnd !== null) covered += curEnd - curStart;',
      '  return span.end - span.start - covered;',
      '}',
    ),
    tests: [
      t('follows the child that ends last', has('slowestPath') + "const spans = [\n  { id: 'r', parentId: null, name: 'GET /checkout', start: 0, end: 480 },\n  { id: 'a', parentId: 'r', name: 'auth', start: 5, end: 40 },\n  { id: 'c', parentId: 'r', name: 'cart', start: 42, end: 120 },\n  { id: 'p', parentId: 'r', name: 'payment', start: 125, end: 470 },\n  { id: 'h', parentId: 'p', name: 'http POST /pay', start: 130, end: 465 },\n  { id: 'q', parentId: 'c', name: 'db', start: 50, end: 110 },\n];\nassert.deepStrictEqual(mod.slowestPath(spans), ['GET /checkout', 'payment', 'http POST /pay']);"),
      t('the longest child is not always the one that ends last', "const spans = [\n  { id: 'r', parentId: null, name: 'root', start: 0, end: 100 },\n  { id: 'long', parentId: 'r', name: 'long', start: 0, end: 80 },\n  { id: 'late', parentId: 'r', name: 'late', start: 85, end: 99 },\n];\nassert.deepStrictEqual(mod.slowestPath(spans), ['root', 'late']);"),
      t('ties go to the earlier start; no root gives []', "const spans = [\n  { id: 'r', parentId: null, name: 'root', start: 0, end: 50 },\n  { id: 'x', parentId: 'r', name: 'x', start: 20, end: 40 },\n  { id: 'y', parentId: 'r', name: 'y', start: 10, end: 40 },\n];\nassert.deepStrictEqual(mod.slowestPath(spans), ['root', 'y']);\nassert.deepStrictEqual(mod.slowestPath([]), []);"),
      t('self time subtracts the union of children', has('selfTime') + "const spans = [\n  { id: 'r', parentId: null, name: 'r', start: 0, end: 300 },\n  { id: 'a', parentId: 'r', name: 'a', start: 0, end: 250 },\n  { id: 'b', parentId: 'r', name: 'b', start: 10, end: 260 },\n  { id: 'c', parentId: 'r', name: 'c', start: 280, end: 290 },\n];\nassert.equal(mod.selfTime(spans, 'r'), 30);\nassert.equal(mod.selfTime(spans, 'a'), 250);"),
      t('tie rules hold whatever the input order', "const kids = (list) => [{ id: 'r', parentId: null, name: 'root', start: 0, end: 100 }, ...list];\nassert.deepStrictEqual(mod.slowestPath(kids([{ id: 'b', parentId: 'r', name: 'b', start: 10, end: 60 }, { id: 'a', parentId: 'r', name: 'a', start: 0, end: 50 }])), ['root', 'b'], 'an earlier start does not beat a later end');\nassert.deepStrictEqual(mod.slowestPath(kids([{ id: 'y', parentId: 'r', name: 'y', start: 10, end: 40 }, { id: 'x', parentId: 'r', name: 'x', start: 20, end: 40 }])), ['root', 'y'], 'equal ends: the earlier start wins even when listed first');\nassert.deepStrictEqual(mod.slowestPath(kids([{ id: 'p', parentId: 'r', name: 'p', start: 5, end: 40 }, { id: 'q', parentId: 'r', name: 'q', start: 5, end: 40 }])), ['root', 'p'], 'a full tie keeps the first listed');"),
      t('nested and unordered children merge correctly', "const spans = [\n  { id: 'r', parentId: null, name: 'r', start: 0, end: 200 },\n  { id: 'a', parentId: 'r', name: 'a', start: 0, end: 100 },\n  { id: 'b', parentId: 'r', name: 'b', start: 10, end: 20 },\n  { id: 'c', parentId: 'r', name: 'c', start: 50, end: 60 },\n];\nassert.equal(mod.selfTime(spans, 'r'), 100);\nconst chain = [\n  { id: 'r', parentId: null, name: 'r', start: 0, end: 300 },\n  { id: 'c', parentId: 'r', name: 'c', start: 200, end: 210 },\n  { id: 'a', parentId: 'r', name: 'a', start: 0, end: 150 },\n  { id: 'b', parentId: 'r', name: 'b', start: 100, end: 250 },\n];\nassert.equal(mod.selfTime(chain, 'r'), 50, 'overlapping children listed out of order');"),
      t('children outside the span are clipped', "const spans = [\n  { id: 'r', parentId: null, name: 'r', start: 100, end: 200 },\n  { id: 'a', parentId: 'r', name: 'a', start: 50, end: 150 },\n  { id: 'b', parentId: 'r', name: 'b', start: 190, end: 400 },\n];\nassert.equal(mod.selfTime(spans, 'r'), 40);"),
    ],
    hints: ['For the path: at each step pick the child with the greatest `end` (ties: smallest `start`).', 'For self time: clip children to the span, sort by start, merge overlapping intervals, and subtract the merged length.'],
    explanation: 'The child that ends last is the one the parent was still waiting for, which is not necessarily the longest child. Self time needs the union of child intervals: summing durations of overlapping children (250 + 250 + 10 here) would report negative self time for a parent that is actually idle for only 30 ms.',
    skills: ['distributed-tracing', 'problem-solving'],
  }),
  stepsEx({
    slug: 'steps-read-waterfall',
    prompt: 'A checkout request takes 2.1 s. Read its waterfall.',
    steps: [
      { text: '`POST /checkout` 0-2100 ms. Children: `cart.load` 10-90, `inventory.reserve` 95-1900, `email.queue` 1905-1950.', question: 'Which child should you open first?', options: ['`inventory.reserve`', '`cart.load`', '`email.queue`', 'None: the parent is slow itself'], answer: 0 },
      { text: '`inventory.reserve` covers 1805 of the 2100 ms. Inside it: twelve `db.query` spans, each about 150 ms, one after another.', question: 'What pattern is that?', options: ['Sequential queries, likely N+1', 'Concurrent queries sharing one pool', 'A single slow query', 'Clock skew between hosts'], answer: 0 },
      { text: 'Twelve sequential, similar queries inside one span is the trace signature of an N+1 loop: one query per cart item. Batching them into one `WHERE sku IN (...)` query (or running them concurrently) removes most of the 1.8 s.' },
    ],
    hints: ['Open the span that covers most of the parent, then look at the shape of its children.'],
    explanation: 'Waterfalls make N+1 queries obvious: a staircase of identical short spans. Logs show the same queries, but only the trace shows they ran one after another inside one request.',
    skills: ['distributed-tracing', 'n-plus-one'],
  }),
  outputEx({
    slug: 'out-sequential-vs-parallel',
    prompt: 'Each fake call takes the given number of milliseconds of virtual time. What does this print?',
    code: code`
      const spans = [];
      let clock = 0;
      async function call(name, ms, start) {
        spans.push({ name, start, end: start + ms });
        return start + ms;
      }
      let t = await call('a', 100, clock);
      t = await call('b', 50, t);
      const [c, d] = await Promise.all([call('c', 80, t), call('d', 30, t)]);
      const end = Math.max(c, d);
      console.log(spans.map((s) => s.name + ':' + s.start + '-' + s.end).join(' '));
      console.log('total ' + end);
    `,
    hints: ['`a` and `b` are awaited one after another; `c` and `d` start at the same time.'],
    explanation: '`a` runs 0-100 and `b` 100-150 because each waits for the previous one. `c` and `d` both start at 150; the request ends when the slower one (`c`, at 230) does. In a waterfall, `c` and `d` would overlap, and only `c` is on the slowest path.',
    skills: ['distributed-tracing', 'async-control-flow'],
  }),
]);

// ---------------------------------------------------------------- Lesson 3: sampling
const sampling = lesson('sampling', 'Sampling Traces', `
## You cannot keep everything

At thousands of requests per second, storing every span is expensive. **Sampling** keeps a fraction.

### Head sampling

The first service decides when the trace starts, and the decision travels in the \`sampled\` flag so every service agrees. A **consistent** decision is derived from the trace id itself, so a service that has to decide again (a missing flag, a new trace in a batch job) reaches the same answer:

~~~js
function headSample(traceId, rate) {
  const n = parseInt(traceId.slice(-8), 16);   // last 32 bits as an unsigned number
  return n / 2 ** 32 < rate;                     // the same id always gives the same answer
}
~~~

Random sampling (\`Math.random() < rate\`) in each service would keep the API span of one request and drop its database spans.

### Tail sampling

Head sampling decides before anything interesting happens, so a 1% sample keeps only 1% of your errors. **Tail sampling** buffers a trace until it finishes, then keeps it if it is interesting: any span errored, it was slow, or it was head-sampled anyway. It costs memory in a collector (OpenTelemetry Collector's tail sampling processor does this), but it keeps the traces you actually open during incidents.

### Common mistakes

- Independent random decisions per service, producing broken partial traces.
- Sampling errors at the same rate as successes.
- Recording metrics from sampled traces, which undercounts by the sampling rate. Count with metrics; explain with traces.
`, [
  quiz({
    slug: 'quiz-head-vs-tail',
    prompt: 'You keep 1% of traces with head sampling. An incident affects 0.2% of requests. Roughly what share of the failing requests have a trace?',
    options: ['About 1% of them', 'All of them, since errors are always kept', 'About 0.2% of them', 'None of them'],
    answer: 0,
    hints: ['When is the head-sampling decision made?'],
    explanation: 'Head sampling decides at the start, before anyone knows the request will fail, so failing requests are kept at the same 1% rate as everything else. Tail sampling (decide after the trace completes) is how you keep all error traces.',
    skills: ['distributed-tracing'],
  }),
  fnEx({
    slug: 'head-sample',
    title: 'Consistent head sampling',
    prompt: [
      'Export `headSample(traceId, rate)`. Read the **last 8 hex characters** of the 32-character trace id as an unsigned number `n`, and return `true` when `n / 2**32 < rate`. A `rate` of 0 keeps nothing and 1 keeps everything.',
    ].join('\n'),
    fn: 'headSample',
    starter: S('headSample(traceId, rate)'),
    solution: L(
      'export function headSample(traceId, rate) {',
      '  const n = parseInt(traceId.slice(-8), 16);',
      '  return n / 2 ** 32 < rate;',
      '}',
    ),
    cases: [
      { args: ['4bf92f3577b34da6a3ce929d00000000', 0.01], expect: true },
      { args: ['4bf92f3577b34da6a3ce929dffffffff', 0.5], expect: false },
      { args: ['4bf92f3577b34da6a3ce929d7fffffff', 0.5], expect: true, label: 'just under the halfway point' },
      { args: ['4bf92f3577b34da6a3ce929d80000000', 0.5], expect: false, label: 'exactly halfway is not under 0.5' },
      { args: ['00000000000000000000000000000001', 0], expect: false, label: 'rate 0 keeps nothing' },
      { args: ['ffffffffffffffffffffffffffffffff', 1], expect: true, label: 'rate 1 keeps everything' },
      { args: ['ffffffff00000000000000000028f5c2', 0.01], expect: true, label: 'only the last 8 characters count' },
    ],
    hints: ['`parseInt(traceId.slice(-8), 16)` reads the last 32 bits.', 'Compare with `<`, not `<=`, so rate 0 keeps nothing.'],
    explanation: 'Because the decision depends only on the trace id, every service (and a re-run of the same batch) keeps or drops the same traces, so sampled traces are complete. Trace ids are random, so the last 32 bits are uniformly spread and the kept fraction matches the rate.',
    skills: ['distributed-tracing'],
  }),
  fnEx({
    slug: 'tail-keep',
    title: 'A tail-sampling rule',
    prompt: [
      'Export `tailKeep(trace, { slowMs, rate })`. `trace` is `{ traceId, spans }`; each span has `start`, `end` and optional `error: true`.',
      '',
      'Keep the trace (return `true`) when **any** of these holds: a span has `error: true`; the trace\'s duration (latest `end` minus earliest `start`) is **at least** `slowMs`; or it is head-sampled at `rate` (last 8 hex characters of the trace id over `2**32`, below `rate`). An empty span list is never kept.',
    ].join('\n'),
    fn: 'tailKeep',
    starter: S('tailKeep(trace, { slowMs, rate })'),
    solution: L(
      'export function tailKeep(trace, { slowMs, rate }) {',
      '  const { spans } = trace;',
      '  if (spans.length === 0) return false;',
      '  if (spans.some((s) => s.error === true)) return true;',
      '  const duration = Math.max(...spans.map((s) => s.end)) - Math.min(...spans.map((s) => s.start));',
      '  if (duration >= slowMs) return true;',
      '  return parseInt(trace.traceId.slice(-8), 16) / 2 ** 32 < rate;',
      '}',
    ),
    cases: [
      { args: [{ traceId: 'a'.repeat(24) + 'ffffffff', spans: [{ start: 0, end: 50, error: true }] }, { slowMs: 1000, rate: 0.01 }], expect: true },
      { args: [{ traceId: 'a'.repeat(24) + 'ffffffff', spans: [{ start: 0, end: 50 }] }, { slowMs: 1000, rate: 0.01 }], expect: false },
      { args: [{ traceId: 'a'.repeat(24) + 'ffffffff', spans: [{ start: 100, end: 600 }, { start: 550, end: 1100 }] }, { slowMs: 1000, rate: 0.01 }], expect: true, label: 'duration spans all spans, exactly at the threshold' },
      { args: [{ traceId: 'a'.repeat(24) + '00000001', spans: [{ start: 0, end: 10 }] }, { slowMs: 1000, rate: 0.01 }], expect: true, label: 'head-sampled anyway' },
      { args: [{ traceId: 'a'.repeat(24) + 'ffffffff', spans: [] }, { slowMs: 1000, rate: 1 }], expect: false, label: 'no spans' },
      { args: [{ traceId: 'a'.repeat(24) + '80000000', spans: [{ start: 0, end: 10 }] }, { slowMs: 1000, rate: 0.5 }], expect: false, label: 'exactly at the sampling rate is not kept' },
      { args: [{ traceId: 'a'.repeat(24) + 'ffffffff', spans: [{ start: 0, end: 10, error: true }, { start: 2, end: 5 }] }, { slowMs: 1000, rate: 0 }], expect: true, label: 'one errored span is enough' },
      { args: [{ traceId: 'a'.repeat(24) + 'ffffffff', spans: [{ start: 0, end: 999 }, { start: 5, end: 6, error: false }] }, { slowMs: 1000, rate: 0 }], expect: false, label: 'error: false is not an error, 999 ms is not slow' },
    ],
    hints: ['The duration is the latest end minus the earliest start across all spans, not one span\'s length.', 'Check errors, then slowness (`>=`), then the head-sampling rule.'],
    explanation: 'Tail sampling keeps what you will want during an incident (every error, every slow request) plus a baseline sample of normal traffic for comparison. Measuring the duration across all spans matters: no single span of the 1.1-second trace above is slow, but the request is.',
    skills: ['distributed-tracing'],
  }),
  matchEx({
    slug: 'match-signals',
    prompt: 'Match each question with the signal that answers it best.',
    pairs: [
      ['How many checkouts failed in the last hour?', 'a counter metric'],
      ['Why was this one checkout slow?', 'its trace'],
      ['What exactly did the payment provider return?', 'the log lines with that request id'],
      ['Is p99 latency within our SLO this month?', 'a histogram metric'],
    ],
    hints: ['Metrics count, traces explain timing, logs hold details.'],
    explanation: 'Metrics are cheap aggregates for counting and alerting, traces explain where time went in one request, and logs carry the detailed events. They are joined by ids: a request id in logs, a trace id in logs and traces, and exemplars linking metrics to traces.',
  }),
  typedFlashcard({
    slug: 'card-traceparent-header',
    front: 'What is the name of the W3C header that carries the trace id and parent span id between services?',
    back: '`traceparent`',
    accept: ['traceparent'],
    explanation: 'Its companion `tracestate` carries vendor-specific data; `traceparent` alone is enough to link spans.',
  }),
  parsonsEx({
    slug: 'parsons-propagate',
    prompt: 'Arrange the steps a service takes to continue a trace for an outgoing call.',
    lines: [
      'const ctx = parseTraceparent(req.headers.traceparent);',
      "const span = startSpan('stock.lookup', ctx);",
      'const header = childTraceparent(ctx, span.id);',
      "const res = await fetch(stockUrl, { headers: header ? { traceparent: header } : {} });",
      'span.end();',
    ],
    hints: ['You need your own span id before you can build the outgoing header.'],
    explanation: 'Parse the incoming context, start your span under it, derive the outgoing header from your span id, make the call, and end the span after the call returns so its duration covers the call.',
  }),
]);

export default module_(M, 'Distributed Tracing', [contextLesson, trees, sampling]);
