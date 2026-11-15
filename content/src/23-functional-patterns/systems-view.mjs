// "Systems view" lesson for functional-patterns: stream processing, pure event handlers
// and paging generators. Message queues, paged APIs and replicas are SIMULATED with
// plain iterables and functions so every exercise is deterministic.
import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

const ID = 'functional-patterns/fp-utilities/systems-view';

// Shared test helper: an infinite counted source, to prove laziness.
const COUNTED = (lineExpr) => `
let pulled = 0;
function* source() { for (let i = 0; ; i++) { pulled++; yield ${lineExpr}; } }
`;

export default lesson(
  'systems-view',
  'Systems view: functional pipelines at scale',
  `
## The same functions, on data that never ends

A log processor, a metrics aggregator, a read replica, a sync job that walks a paged API: under the hood, real systems are full of the functional patterns from this course. What changes at scale is that the data is **unbounded** (an endless stream of events), arrives **more than once** (queues deliver at-least-once), and must be **replayable** (a crashed replica rebuilds itself from a log). This lesson maps each of those onto techniques you already have. The queues and APIs here are **simulated** with plain iterables, so everything stays deterministic.

- **Lazy pipelines are stream processors.** In *Lazy Pipelines & Bounded Infinity* you chained \`lazyMap\`, \`lazyFilter\` and \`lazyChunk\` over infinite generators. That is exactly the shape of a log or event stream processor: parse, filter, dedupe, batch, aggregate, one item at a time, with constant memory. Generators are **pull-based**, so a slow consumer automatically slows the producer, a built-in form of back-pressure.
- **Pure event handlers make state replayable.** The reducer pattern from React State, and \`todosReducer\` in *Immutable Deep Updates*, is \`(state, event) => newState\`. A read replica or event-sourced service applies a change log with exactly that function. Because it is pure, replaying the same log always produces the same state, and a **snapshot** plus the events after it reproduces the full state faster.
- **Generators hide paging.** \`lazyPaginate\` showed that a generator can walk pages on demand. Wrapped around an API's cursor (as in Full-Stack CRUD's paginated lists), it presents millions of records as one iterable and fetches a page only when the consumer actually needs it.
- **Composition builds the topology.** \`pipe\` from *Pipeline Combinators* composes stage functions into one processing graph that is easy to test stage by stage.

### Worked example: a lazy log pipeline

\`\`\`js
function* parse(lines) {
  for (const line of lines) {
    const [ts, level, service, ms] = line.split(' ');
    if (ms !== undefined) yield { ts, level, service, ms: Number(ms) };
  }
}
function* only(level, records) {
  for (const r of records) if (r.level === level) yield r;
}
const errors = only('ERROR', parse(readLinesForever()));
\`\`\`

Line by line: \`parse\` pulls one raw line at a time and yields one record, skipping lines that are too short. \`only\` pulls from \`parse\` and passes through matching records. Nothing runs until someone iterates \`errors\`. Each \`next()\` on it pulls just enough lines to produce one error record, so the pipeline handles an endless stream in constant memory. Swap \`readLinesForever\` for an array in a test and the same code is fully deterministic.

### Common mistakes

- Spreading a stream into an array (\`[...stream]\`) at any stage. On an endless source that never returns, and on a large one it defeats the point of being lazy.
- Event handlers that read \`Date.now()\`, call APIs or mutate shared state. Replaying the log then produces different results each time.
- Applying a redelivered event twice. With at-least-once delivery, dedupe by event id (or by sequence number) before applying.
- Treating a tumbling window as finished before the stream has moved past it. A window can only be emitted once an event from a later window, or the end of the stream, arrives.
`,
  [
    quiz({
      slug: 'quiz-pure-replay',
      prompt:
        'A read replica rebuilds its state after a crash by replaying the change log through `apply(state, event)`. Why must `apply` be pure?',
      options: [
        'So replaying the same log always produces the same state, which lets rebuilds, snapshots and replicas agree',
        'Because impure functions cannot be passed to reduce',
        'Pure functions run faster, which matters during replay because a very long log must be processed within seconds',
        'So the replica does not need a log at all',
      ],
      answer: 0,
      skills: ['system-design', 'reducers'],
      hints: ['If apply read the clock or a random number, would two replays agree?'],
      explanation:
        'Replication by log replay only works if the handler is deterministic: same state plus same event gives the same next state, every time, on every machine. A handler that reads Date.now, calls a network service or mutates shared state could produce different results on the second replay, so replicas would silently diverge. This is the reducer discipline from React State and todosReducer, applied to a whole database.',
    }),
    quiz({
      slug: 'quiz-lazy-memory',
      prompt:
        'A job processes a 50-million-line log with `lines.map(parse).filter(isError).map(toAlert)` on arrays. A colleague rewrites it as a lazy generator pipeline. What is the main gain?',
      options: [
        'Memory: the array version builds a full intermediate array at each stage, while the generator pipeline holds roughly one item at a time',
        'The generator version runs each line through fewer functions',
        'Generators run the stages in parallel on several CPU cores',
        'There is no difference, because JavaScript optimizes both into the same code',
      ],
      answer: 0,
      skills: ['system-design', 'generators'],
      hints: ['How many 50-million-element arrays does the array version create?'],
      explanation:
        'Each array method materializes its whole result before the next stage starts, so the array version allocates up to three huge intermediate arrays. The lazy pipeline passes one item through all stages before pulling the next, so memory stays flat no matter how long the log is. Each item still visits the same functions, and generators are single-threaded. The gain is memory and the ability to start producing output immediately.',
    }),
    quiz({
      slug: 'quiz-at-least-once',
      prompt:
        'A message queue guarantees at-least-once delivery. A consumer applies `{ id: "e42", type: "deposited", amount: 100 }` to an account. What must the consumer do?',
      options: [
        'Remember which event ids (or the highest sequence number) it has applied and skip any event it has already seen',
        'Nothing: "at least once" means exactly once in practice',
        'Apply every event twice, so that the count is predictable',
        'Acknowledge the message before applying it, so the queue never redelivers it and duplicates cannot happen at all',
      ],
      answer: 0,
      skills: ['system-design', 'idempotency'],
      hints: ['What happens to the balance if e42 is delivered a second time and applied again?'],
      explanation:
        'At-least-once means duplicates will happen, for example when a consumer crashes after applying an event but before acknowledging it. Applying the deposit twice adds 200 instead of 100. Deduping by id, or applying only events with a higher sequence number than the state\'s version, makes the consumer idempotent. Acknowledging first just swaps duplicates for lost events.',
    }),
    quiz({
      slug: 'quiz-pull-backpressure',
      prompt:
        'A generator reads records from a paged API, and the consumer writes each record to a slow database. What stops the generator from fetching thousands of pages ahead and running out of memory?',
      options: [
        'Generators are pull-based: the generator body only runs when the consumer calls next(), so it can never get ahead of the consumer',
        'Nothing; you must add a separate rate limiter',
        'The JavaScript engine automatically pauses any generator that uses too much memory, then resumes it later once the consumer catches up',
        'The API refuses to send more pages',
      ],
      answer: 0,
      skills: ['system-design', 'scalability'],
      hints: ['When does the code inside a generator function actually execute?'],
      explanation:
        'A generator is suspended at each yield until the consumer asks for the next value. If the consumer is slow, the generator simply waits, so no unbounded buffer builds up. That is back-pressure for free. Push-based designs, such as event emitters firing as fast as data arrives, need explicit buffering or pausing to get the same guarantee.',
    }),
    outputEx({
      slug: 'output-lazy-interleave',
      title: 'Who runs when in a lazy pipeline',
      code: code`
        function* source() {
          for (const x of [1, 2, 3, 4]) {
            console.log('read ' + x);
            yield x;
          }
        }
        function* map(it, f) { for (const x of it) yield f(x); }
        function* filter(it, p) { for (const x of it) if (p(x)) yield x; }

        const it = filter(map(source(), (x) => x * 10), (x) => x !== 20);
        for (const v of it) {
          console.log('got ' + v);
          if (v === 30) break;
        }
      `,
      skills: ['system-design', 'generators'],
      hints: ['Each item travels through every stage before the next item is read.', 'After break, does the source read 4?'],
      explanation:
        'Items flow one at a time: 1 is read, mapped to 10 and printed. 2 becomes 20, which the filter drops, so the consumer never sees it and the pipeline immediately reads 3, which arrives as 30. The break stops the whole chain, so 4 is never read. A stream processor does only the work its consumer asks for, which is why it handles endless inputs.',
    }),
    outputEx({
      slug: 'output-snapshot-replay',
      title: 'Snapshot plus tail equals full replay',
      code: code`
        const apply = (s, e) =>
          e.type === 'dep' ? { ...s, bal: s.bal + e.n, v: e.seq }
          : e.type === 'wd' ? { ...s, bal: s.bal - e.n, v: e.seq }
          : s;
        const log = [
          { seq: 1, type: 'dep', n: 100 },
          { seq: 2, type: 'wd', n: 30 },
          { seq: 3, type: 'dep', n: 5 },
          { seq: 4, type: 'note' },
          { seq: 5, type: 'wd', n: 50 },
        ];
        const snapshot = log.slice(0, 3).reduce(apply, { bal: 0, v: 0 });
        console.log(JSON.stringify(snapshot));
        const tail = log.filter((e) => e.seq > snapshot.v);
        console.log(tail.length);
        const now = tail.reduce(apply, snapshot);
        console.log(JSON.stringify(now));
        console.log(JSON.stringify(log.reduce(apply, { bal: 0, v: 0 })) === JSON.stringify(now));
      `,
      skills: ['system-design', 'reducers'],
      hints: ['Unknown event types return the state unchanged, including its version.'],
      explanation:
        'The snapshot after three events is a balance of 75 at version 3. Only events with a higher seq remain, 2 of them. The note event is unknown, so apply returns the state untouched, and the withdrawal brings the balance to 25 at version 5. Because apply is pure, snapshot plus tail gives exactly the same state as replaying the whole log, which is why replicas can start from a snapshot instead of from event 1.',
    }),
    outputEx({
      slug: 'output-paged-pulls',
      title: 'Pages fetched on demand',
      code: code`
        const pages = {
          start: { items: ['a', 'b'], next: 'p2' },
          p2: { items: ['c', 'd'], next: 'p3' },
          p3: { items: ['e'], next: null },
        };
        function* all(fetchPage) {
          let cursor = 'start';
          while (cursor) {
            console.log('fetch ' + cursor);
            const page = fetchPage(cursor);
            yield* page.items;
            cursor = page.next;
          }
        }
        const taken = [];
        for (const item of all((c) => pages[c])) {
          taken.push(item);
          if (taken.length === 3) break;
        }
        console.log(taken.join(','));
      `,
      skills: ['system-design', 'pagination'],
      hints: ['The third item, c, is on page p2. Is p3 ever needed?'],
      explanation:
        'The generator fetches the first page and yields a and b. The third pull needs page p2, so it is fetched and c is yielded. Then the loop breaks, and p3 is never requested. Hiding cursor paging behind a generator gives callers a plain iterable while keeping network calls proportional to what they actually consume, the same idea as lazyPaginate.',
    }),
    codeEx({
      slug: 'parse-log-lines',
      title: 'Stage 1: a lazy log parser',
      prompt: code`
        Export a generator function \`parseLogLines(lines)\`. \`lines\` is any iterable of strings shaped \`"<ts> <level> <service> <ms>"\`, for example \`"2024-03-10T10:00:00Z INFO api 120"\`. For each line, split on single spaces. If there are exactly 4 parts and \`ms\` is made only of digits, yield \`{ ts, level, service, ms }\` with \`ms\` as a number. Silently skip every other line.

        It must be **lazy**: pull one line at a time, so it works on an endless stream.
      `,
      starter: code`
        export function* parseLogLines(lines) {
          // your code here
        }
      `,
      solution: code`
        export function* parseLogLines(lines) {
          for (const line of lines) {
            const parts = line.split(' ');
            if (parts.length !== 4 || !/^\\d+$/.test(parts[3])) continue;
            const [ts, level, service, ms] = parts;
            yield { ts, level, service, ms: Number(ms) };
          }
        }
      `,
      tests: [
        {
          name: 'parses good lines and skips malformed ones',
          code: `
assert.equal(typeof mod.parseLogLines, 'function', 'export a generator function named parseLogLines');
const lines = [
  '2024-03-10T10:00:00Z INFO api 120',
  'garbage',
  '2024-03-10T10:00:01Z ERROR auth 15',
  '2024-03-10T10:00:02Z INFO api slow',
  '2024-03-10T10:00:03Z WARN api 7 extra',
  '2024-03-10T10:00:04Z WARN db 0',
];
assert.deepStrictEqual([...mod.parseLogLines(lines)], [
  { ts: '2024-03-10T10:00:00Z', level: 'INFO', service: 'api', ms: 120 },
  { ts: '2024-03-10T10:00:01Z', level: 'ERROR', service: 'auth', ms: 15 },
  { ts: '2024-03-10T10:00:04Z', level: 'WARN', service: 'db', ms: 0 },
]);
`,
        },
        {
          name: 'is lazy on an endless stream',
          code: `
assert.equal(typeof mod.parseLogLines, 'function', 'export a generator function named parseLogLines');
${COUNTED("'t' + i + ' INFO api ' + i")}
const it = mod.parseLogLines(source());
assert.deepStrictEqual(it.next().value, { ts: 't0', level: 'INFO', service: 'api', ms: 0 });
assert.deepStrictEqual(it.next().value, { ts: 't1', level: 'INFO', service: 'api', ms: 1 });
assert.equal(pulled, 2, 'two records should need exactly two lines from the source');
`,
        },
      ],
      skills: ['system-design', 'generators'],
      hints: [
        'for (const line of lines) { ... yield ... } keeps it lazy.',
        'Check parts.length === 4 and /^\\d+$/.test(parts[3]) before yielding; use continue to skip.',
      ],
      explanation:
        'The parser is the first stage of every log pipeline. Making it a generator means it consumes exactly one line per record it produces, so the same function handles a test array and an endless stream. Skipping malformed lines instead of throwing keeps one bad line from stopping the whole stream. A production system would also count the skipped lines as a metric.',
    }),
    codeEx({
      slug: 'batch-stream',
      title: 'Batch a stream for bulk writes',
      prompt: code`
        Databases and APIs are much faster with bulk writes than with one call per record. Export a generator \`batches(iterable, size)\` that yields arrays of \`size\` consecutive items, with a final shorter batch if items remain. An empty input yields nothing. It must be lazy: the first batch is produced after pulling exactly \`size\` items.
      `,
      starter: code`
        export function* batches(iterable, size) {
          // your code here
        }
      `,
      solution: code`
        export function* batches(iterable, size) {
          let batch = [];
          for (const item of iterable) {
            batch.push(item);
            if (batch.length === size) {
              yield batch;
              batch = [];
            }
          }
          if (batch.length > 0) yield batch;
        }
      `,
      tests: [
        {
          name: 'full batches plus a final partial batch',
          code: `
assert.equal(typeof mod.batches, 'function', 'export a generator function named batches');
assert.deepStrictEqual([...mod.batches([1, 2, 3, 4, 5, 6, 7], 3)], [[1, 2, 3], [4, 5, 6], [7]]);
assert.deepStrictEqual([...mod.batches(['a', 'b'], 2)], [['a', 'b']]);
assert.deepStrictEqual([...mod.batches([], 4)], []);
`,
        },
        {
          name: 'is lazy and does not reuse batch arrays',
          code: `
assert.equal(typeof mod.batches, 'function', 'export a generator function named batches');
${COUNTED('i')}
const it = mod.batches(source(), 3);
const first = it.next().value;
assert.deepStrictEqual(first, [0, 1, 2]);
assert.equal(pulled, 3, 'the first batch should need exactly 3 items');
const second = it.next().value;
assert.deepStrictEqual(second, [3, 4, 5]);
assert.deepStrictEqual(first, [0, 1, 2], 'each batch must be a fresh array');
`,
        },
      ],
      skills: ['system-design', 'generators'],
      hints: [
        'Collect items into an array, and yield it when it reaches size.',
        'Start a NEW array after each yield, and yield the leftovers after the loop.',
      ],
      explanation:
        'Batching trades a little latency for much higher throughput: one INSERT of 500 rows costs far less than 500 separate INSERTs. It is lazyChunk from the Lazy Pipelines lesson, used as the last stage before a sink. Starting a fresh array after each yield matters because a consumer may hold on to an earlier batch, for example while retrying it.',
    }),
    codeEx({
      slug: 'dedupe-by-id',
      title: 'Idempotent consumer: drop redeliveries',
      prompt: code`
        A queue delivers each event **at least once**, so duplicates appear. Export a generator \`dedupeById(events)\` that yields each event the first time its \`id\` is seen and skips later events with the same \`id\`. It must stay lazy.
      `,
      starter: code`
        export function* dedupeById(events) {
          // remember ids you have already yielded
        }
      `,
      solution: code`
        export function* dedupeById(events) {
          const seen = new Set();
          for (const e of events) {
            if (seen.has(e.id)) continue;
            seen.add(e.id);
            yield e;
          }
        }
      `,
      tests: [
        {
          name: 'keeps the first delivery of every id, in order',
          code: `
assert.equal(typeof mod.dedupeById, 'function', 'export a generator function named dedupeById');
const evs = [{ id: 'a', n: 1 }, { id: 'b', n: 2 }, { id: 'a', n: 99 }, { id: 'c', n: 3 }, { id: 'b', n: 98 }];
assert.deepStrictEqual([...mod.dedupeById(evs)], [{ id: 'a', n: 1 }, { id: 'b', n: 2 }, { id: 'c', n: 3 }]);
assert.deepStrictEqual([...mod.dedupeById([])], []);
`,
        },
        {
          name: 'is lazy',
          code: `
assert.equal(typeof mod.dedupeById, 'function', 'export a generator function named dedupeById');
${COUNTED('({ id: Math.floor(i / 2) })')}
const it = mod.dedupeById(source());
assert.deepStrictEqual(it.next().value, { id: 0 });
assert.deepStrictEqual(it.next().value, { id: 1 });
assert.equal(pulled, 3, 'ids arrive as 0,0,1,...; the second unique id is the third item');
`,
        },
      ],
      skills: ['system-design', 'idempotency'],
      hints: ['A Set of seen ids, created inside the generator, is all the state you need.'],
      explanation:
        'Deduplication is what turns at-least-once delivery into effectively-once processing. The Set lives in the generator\'s closure, so each pipeline has its own memory of seen ids. In production that memory must be bounded, for example by keeping ids only for a time window or by comparing sequence numbers instead, because an endless stream would otherwise grow the Set forever.',
    }),
    codeEx({
      slug: 'apply-account-event',
      title: 'A pure event handler for a replica',
      prompt: code`
        A read replica keeps account state up to date by applying a change log. Export a **pure** function \`applyEvent(state, event)\`. \`state\` is \`{ balance, owner, version }\` and every event has a numeric \`seq\`.

        - \`{ type: 'opened', owner }\` sets \`owner\`
        - \`{ type: 'deposited', amount }\` adds to \`balance\`
        - \`{ type: 'withdrew', amount }\` subtracts from \`balance\` (events are facts that already happened, so do not validate)
        - \`{ type: 'renamed', owner }\` sets \`owner\`

        For these four, return a **new** object with \`version\` set to the event's \`seq\`. For any other type, return the **same** \`state\` object unchanged. Never mutate \`state\`.
      `,
      starter: code`
        export function applyEvent(state, event) {
          // switch on event.type; return a new object
        }
      `,
      solution: code`
        export function applyEvent(state, event) {
          switch (event.type) {
            case 'opened':
            case 'renamed':
              return { ...state, owner: event.owner, version: event.seq };
            case 'deposited':
              return { ...state, balance: state.balance + event.amount, version: event.seq };
            case 'withdrew':
              return { ...state, balance: state.balance - event.amount, version: event.seq };
            default:
              return state;
          }
        }
      `,
      tests: [
        {
          name: 'each event type produces the right next state',
          code: `
assert.equal(typeof mod.applyEvent, 'function', 'export a function named applyEvent');
const s0 = Object.freeze({ balance: 0, owner: null, version: 0 });
const s1 = mod.applyEvent(s0, { seq: 1, type: 'opened', owner: 'ada' });
assert.deepStrictEqual(s1, { balance: 0, owner: 'ada', version: 1 });
const s2 = mod.applyEvent(Object.freeze(s1), { seq: 2, type: 'deposited', amount: 100 });
assert.deepStrictEqual(s2, { balance: 100, owner: 'ada', version: 2 });
const s3 = mod.applyEvent(Object.freeze(s2), { seq: 3, type: 'withdrew', amount: 130 });
assert.deepStrictEqual(s3, { balance: -30, owner: 'ada', version: 3 }, 'withdrawals are facts: no validation');
const s4 = mod.applyEvent(Object.freeze(s3), { seq: 4, type: 'renamed', owner: 'Ada L.' });
assert.deepStrictEqual(s4, { balance: -30, owner: 'Ada L.', version: 4 });
`,
        },
        {
          name: 'never mutates, and ignores unknown events by returning the same object',
          code: `
assert.equal(typeof mod.applyEvent, 'function', 'export a function named applyEvent');
const s = Object.freeze({ balance: 5, owner: 'x', version: 7 });
const next = mod.applyEvent(s, { seq: 8, type: 'deposited', amount: 1 });
assert.notEqual(next, s, 'return a new object for known events');
assert.deepStrictEqual(s, { balance: 5, owner: 'x', version: 7 });
assert.equal(mod.applyEvent(s, { seq: 9, type: 'audited' }), s, 'unknown events return the same state object');
`,
        },
      ],
      skills: ['system-design', 'reducers'],
      hints: [
        'A switch on event.type, with object spread for each known case.',
        'The default branch is simply return state.',
      ],
      explanation:
        'This is a reducer in the React State sense, applied to replication: the whole meaning of the change log lives in one pure function. Returning new objects lets callers keep old states, as snapshots or for comparison. Returning the same object for unknown types lets old replicas skip event types introduced by newer producers without crashing, a forward-compatibility habit worth having in any event consumer.',
    }),
    codeEx({
      slug: 'rebuild-from-snapshot',
      title: 'Rebuild a replica from snapshot and log',
      prompt: code`
        Export \`applyEvent(state, event)\` with the same contract as the previous exercise (\`opened\`/\`renamed\` set \`owner\`, \`deposited\`/\`withdrew\` change \`balance\`, known events set \`version = seq\`, unknown events return \`state\`), and export \`rebuild(events, snapshot)\`:

        - Start from \`snapshot.state\` when \`snapshot\` is given, otherwise from \`{ balance: 0, owner: null, version: 0 }\`.
        - Apply events in ascending \`seq\` order. Do not mutate the input array.
        - Skip any event whose \`seq\` is not greater than the current state's \`version\`. That skips events already in the snapshot **and** redelivered duplicates.
        - Return the final state.
      `,
      starter: code`
        export function applyEvent(state, event) {
          // same contract as before
        }

        export function rebuild(events, snapshot) {
          // sort a copy by seq, then reduce with applyEvent, skipping old seqs
        }
      `,
      solution: code`
        export function applyEvent(state, event) {
          switch (event.type) {
            case 'opened':
            case 'renamed':
              return { ...state, owner: event.owner, version: event.seq };
            case 'deposited':
              return { ...state, balance: state.balance + event.amount, version: event.seq };
            case 'withdrew':
              return { ...state, balance: state.balance - event.amount, version: event.seq };
            default:
              return state;
          }
        }

        export function rebuild(events, snapshot) {
          const start = snapshot ? snapshot.state : { balance: 0, owner: null, version: 0 };
          return [...events]
            .sort((a, b) => a.seq - b.seq)
            .reduce((s, e) => (e.seq > s.version ? applyEvent(s, e) : s), start);
        }
      `,
      tests: [
        {
          name: 'full replay from empty, with events out of order and duplicated',
          code: `
assert.equal(typeof mod.rebuild, 'function', 'export a function named rebuild');
const log = [
  { seq: 3, type: 'withdrew', amount: 40 },
  { seq: 1, type: 'opened', owner: 'ada' },
  { seq: 2, type: 'deposited', amount: 100 },
  { seq: 2, type: 'deposited', amount: 100 },
  { seq: 4, type: 'renamed', owner: 'Ada' },
];
const copy = JSON.stringify(log);
assert.deepStrictEqual(mod.rebuild(log, null), { balance: 60, owner: 'Ada', version: 4 }, 'the duplicate seq 2 must be applied once');
assert.equal(JSON.stringify(log), copy, 'do not sort the input array in place');
`,
        },
        {
          name: 'starting from a snapshot applies only newer events',
          code: `
assert.equal(typeof mod.rebuild, 'function', 'export a function named rebuild');
const log = [
  { seq: 1, type: 'opened', owner: 'ada' },
  { seq: 2, type: 'deposited', amount: 100 },
  { seq: 3, type: 'deposited', amount: 5 },
  { seq: 4, type: 'withdrew', amount: 50 },
];
const snapshot = { version: 2, state: { balance: 100, owner: 'ada', version: 2 } };
assert.deepStrictEqual(mod.rebuild(log, snapshot), { balance: 55, owner: 'ada', version: 4 });
assert.deepStrictEqual(mod.rebuild([], snapshot), snapshot.state);
assert.deepStrictEqual(mod.rebuild(log, null), mod.rebuild(log.slice(2), snapshot), 'snapshot + tail must equal full replay');
`,
        },
      ],
      skills: ['system-design', 'reducers'],
      hints: [
        'Copy and sort: [...events].sort((a, b) => a.seq - b.seq).',
        'reduce((s, e) => e.seq > s.version ? applyEvent(s, e) : s, start).',
      ],
      explanation:
        'Rebuilding is a reduce over the log, which is why the handler had to be pure. The version check does double duty: it fast-forwards past events already folded into the snapshot, and it makes redelivered duplicates harmless, because a seq that was already applied is never greater than the version again. The final assertion is the property event-sourced systems rely on: snapshot plus tail equals full replay.',
    }),
    codeEx({
      slug: 'fetch-all-pages',
      title: 'Walk a cursor-paged API lazily',
      prompt: code`
        A sync job must read every record from a cursor-paged API. The API is simulated by \`fetchPage(cursor)\`, which returns \`{ items, next }\` synchronously. The first call uses \`cursor = null\`, and \`next\` is \`null\` on the last page.

        Export a generator \`fetchAllPages(fetchPage)\` that yields every item of every page in order, fetching a page **only when** its first item is needed. Pages may be empty but still have a \`next\`.
      `,
      starter: code`
        export function* fetchAllPages(fetchPage) {
          // your code here
        }
      `,
      solution: code`
        export function* fetchAllPages(fetchPage) {
          let cursor = null;
          while (true) {
            const page = fetchPage(cursor);
            yield* page.items;
            if (page.next === null || page.next === undefined) return;
            cursor = page.next;
          }
        }
      `,
      tests: [
        {
          name: 'yields every item across pages, including after an empty page',
          code: `
assert.equal(typeof mod.fetchAllPages, 'function', 'export a generator function named fetchAllPages');
const pages = { null: { items: [1, 2], next: 'b' }, b: { items: [], next: 'c' }, c: { items: [3], next: null } };
const calls = [];
const fetchPage = (cursor) => { calls.push(cursor); return pages[String(cursor)]; };
assert.deepStrictEqual([...mod.fetchAllPages(fetchPage)], [1, 2, 3]);
assert.deepStrictEqual(calls, [null, 'b', 'c']);
`,
        },
        {
          name: 'fetches pages only on demand',
          code: `
assert.equal(typeof mod.fetchAllPages, 'function', 'export a generator function named fetchAllPages');
let calls = 0;
const fetchPage = (cursor) => { calls++; const n = cursor ?? 0; return { items: [n * 10, n * 10 + 1], next: n + 1 }; }; // endless API
const it = mod.fetchAllPages(fetchPage);
assert.equal(calls, 0, 'creating the generator must not fetch anything');
assert.equal(it.next().value, 0);
assert.equal(it.next().value, 1);
assert.equal(calls, 1, 'two items fit in the first page');
assert.equal(it.next().value, 10);
assert.equal(calls, 2);
`,
        },
      ],
      skills: ['system-design', 'pagination'],
      hints: [
        'Loop: fetch with the current cursor, yield* the items, stop when next is null.',
        'Because the fetch is inside the generator body, nothing runs until the first next().',
      ],
      explanation:
        'This is lazyPaginate pointed at a real paging contract like those in Full-Stack CRUD. Callers see one flat iterable and never handle cursors, while the generator\'s suspension at each yield guarantees no page is fetched before it is needed, which is back-pressure toward the API. An empty page with a next cursor is legal in many APIs (filters can empty a page), so the loop must follow next rather than stop on emptiness.',
    }),
    codeEx({
      slug: 'merge-sorted-streams',
      title: 'Merge two sorted streams',
      prompt: code`
        Logs from two shards each arrive sorted by time. Export a generator \`mergeSorted(a, b, key)\` that merges two iterables, each already sorted ascending by \`key(item)\`, into one ascending stream. When keys are equal, yield the item from \`a\` first. It must be lazy and work on endless inputs, so use the iterators directly (\`a[Symbol.iterator]()\`) rather than spreading.
      `,
      starter: code`
        export function* mergeSorted(a, b, key) {
          // hold the current head of each iterator; yield the smaller
        }
      `,
      solution: code`
        export function* mergeSorted(a, b, key) {
          const ia = a[Symbol.iterator]();
          const ib = b[Symbol.iterator]();
          let x = ia.next();
          let y = ib.next();
          while (!x.done && !y.done) {
            if (key(x.value) <= key(y.value)) {
              yield x.value;
              x = ia.next();
            } else {
              yield y.value;
              y = ib.next();
            }
          }
          while (!x.done) { yield x.value; x = ia.next(); }
          while (!y.done) { yield y.value; y = ib.next(); }
        }
      `,
      tests: [
        {
          name: 'merges finite streams, stable on ties',
          code: `
assert.equal(typeof mod.mergeSorted, 'function', 'export a generator function named mergeSorted');
const a = [{ t: 1, s: 'a' }, { t: 4, s: 'a' }, { t: 4, s: 'a2' }, { t: 9, s: 'a' }];
const b = [{ t: 2, s: 'b' }, { t: 4, s: 'b' }, { t: 10, s: 'b' }, { t: 11, s: 'b' }];
const got = [...mod.mergeSorted(a, b, (e) => e.t)].map((e) => e.t + e.s);
assert.deepStrictEqual(got, ['1a', '2b', '4a', '4a2', '4b', '9a', '10b', '11b']);
assert.deepStrictEqual([...mod.mergeSorted([], [3, 5], (n) => n)], [3, 5]);
assert.deepStrictEqual([...mod.mergeSorted([1], [], (n) => n)], [1]);
`,
        },
        {
          name: 'works lazily on endless streams',
          code: `
assert.equal(typeof mod.mergeSorted, 'function', 'export a generator function named mergeSorted');
function* evens() { for (let i = 0; ; i += 2) yield i; }
function* triples() { for (let i = 0; ; i += 3) yield i; }
const it = mod.mergeSorted(evens(), triples(), (n) => n);
const first = [];
for (let k = 0; k < 7; k++) first.push(it.next().value);
assert.deepStrictEqual(first, [0, 0, 2, 3, 4, 6, 6]);
`,
        },
        { name: 'orders by key(), not by the raw values', code: "assert.equal(typeof mod.mergeSorted, 'function', 'export a generator function named mergeSorted'); assert.deepStrictEqual([...mod.mergeSorted(['ccc', 'dddd'], ['z', 'yy', 'xxxxx'], (s) => s.length)], ['z', 'yy', 'ccc', 'dddd', 'xxxxx']);" },
      ],
      skills: ['system-design', 'iterators'],
      hints: [
        'Keep the current { value, done } result of each iterator in a variable.',
        'While both have values, yield the smaller (a wins ties with <=) and advance only that iterator. Then drain whichever remains.',
      ],
      explanation:
        'Merging sorted streams is how a system reassembles one ordered view from partitioned data: shard logs, per-partition queues, or the k sorted timelines of a news feed. Holding one head per stream keeps memory constant, and using the iterator protocol from The Iterator Protocol by Hand is what lets it work on endless sources. The <= comparison makes the merge stable, so equal keys keep a predictable order.',
    }),
    codeEx({
      slug: 'compose-stages',
      title: 'Compose stream stages into a topology',
      prompt: code`
        A stream processor is a chain of stages, each a function from an iterable to an iterable. Export \`composeStages(...stages)\` returning a function \`(source) => iterable\` that feeds \`source\` through the stages **left to right**. With no stages it returns the source unchanged.

        Also export two small stages built with it in mind:

        - \`mapStage(fn)\` returns a stage: a generator function that yields \`fn(x)\` for each item
        - \`filterStage(pred)\` returns a stage that yields only the items where \`pred(x)\` is true
      `,
      starter: code`
        export function composeStages(...stages) {
          // return (source) => ...
        }

        export function mapStage(fn) {
          // return function* (iterable) { ... }
        }

        export function filterStage(pred) {
          // return function* (iterable) { ... }
        }
      `,
      solution: code`
        export function composeStages(...stages) {
          return (source) => stages.reduce((it, stage) => stage(it), source);
        }

        export function mapStage(fn) {
          return function* (iterable) {
            for (const x of iterable) yield fn(x);
          };
        }

        export function filterStage(pred) {
          return function* (iterable) {
            for (const x of iterable) if (pred(x)) yield x;
          };
        }
      `,
      tests: [
        {
          name: 'stages run left to right',
          code: `
assert.equal(typeof mod.composeStages, 'function', 'export a function named composeStages');
assert.equal(typeof mod.mapStage, 'function', 'export a function named mapStage');
assert.equal(typeof mod.filterStage, 'function', 'export a function named filterStage');
const run = mod.composeStages(mod.filterStage((n) => n % 2 === 1), mod.mapStage((n) => n * 10));
assert.deepStrictEqual([...run([1, 2, 3, 4, 5])], [10, 30, 50]);
const other = mod.composeStages(mod.mapStage((n) => n * 10), mod.filterStage((n) => n > 20));
assert.deepStrictEqual([...other([1, 2, 3, 4])], [30, 40], 'order matters: map first, then filter');
const src = [7];
assert.equal(mod.composeStages()(src), src, 'no stages returns the source itself');
`,
        },
        {
          name: 'the composed pipeline stays lazy',
          code: `
assert.equal(typeof mod.composeStages, 'function', 'export a function named composeStages');
${COUNTED('i')}
const run = mod.composeStages(mod.mapStage((n) => n + 1), mod.filterStage((n) => n % 3 === 0));
const it = run(source())[Symbol.iterator]();
assert.equal(it.next().value, 3);
assert.equal(it.next().value, 6);
assert.equal(pulled, 6, 'only six source items are needed to produce 3 and 6');
`,
        },
      ],
      skills: ['system-design', 'composition'],
      hints: [
        'composeStages is pipe for stages: stages.reduce((it, stage) => stage(it), source).',
        'mapStage and filterStage are curried generator factories: configure now, receive the iterable later.',
      ],
      explanation:
        'This is pipe from Pipeline Combinators, specialized to stream stages, and it is how stream-processing frameworks describe a topology: a list of small, separately testable transformations. Because each stage is a generator, composition never materializes intermediate results, which the laziness test checks. mapStage and filterStage use the data-last, configure-first style from the Currying module, which is what makes them composable.',
    }),
    codeEx({
      slug: 'tumbling-windows',
      title: 'Tumbling-window counts on a stream',
      prompt: code`
        Export a generator \`tumblingWindows(events, sizeMs)\`. \`events\` is an iterable of \`{ t }\` objects (epoch ms), already sorted by \`t\`. Group them into fixed, non-overlapping windows \`[k * sizeMs, (k + 1) * sizeMs)\` and yield \`{ start, count }\` for each **non-empty** window, in order.

        A window can only be emitted once the stream has moved past it: yield it when an event from a later window arrives, or when the input ends. Stay lazy.
      `,
      starter: code`
        export function* tumblingWindows(events, sizeMs) {
          // track the current window's start and count
        }
      `,
      solution: code`
        export function* tumblingWindows(events, sizeMs) {
          let start = null;
          let count = 0;
          for (const e of events) {
            const s = Math.floor(e.t / sizeMs) * sizeMs;
            if (start !== null && s !== start) {
              yield { start, count };
              count = 0;
            }
            start = s;
            count++;
          }
          if (start !== null) yield { start, count };
        }
      `,
      tests: [
        {
          name: 'counts per window, skipping empty windows',
          code: `
assert.equal(typeof mod.tumblingWindows, 'function', 'export a generator function named tumblingWindows');
const evs = [0, 250, 999, 1000, 3500, 3999, 4000].map((t) => ({ t }));
assert.deepStrictEqual([...mod.tumblingWindows(evs, 1000)], [
  { start: 0, count: 3 },
  { start: 1000, count: 1 },
  { start: 3000, count: 2 },
  { start: 4000, count: 1 },
]);
assert.deepStrictEqual([...mod.tumblingWindows([], 1000)], []);
`,
        },
        {
          name: 'emits a window as soon as the stream moves past it',
          code: `
assert.equal(typeof mod.tumblingWindows, 'function', 'export a generator function named tumblingWindows');
${COUNTED('({ t: i * 300 })')}
const it = mod.tumblingWindows(source(), 1000);
assert.deepStrictEqual(it.next().value, { start: 0, count: 4 }, 't = 0, 300, 600, 900');
assert.equal(pulled, 5, 'the window closes when t = 1200 arrives, and no later');
`,
        },
      ],
      skills: ['system-design', 'observability'],
      hints: [
        'The window of an event is Math.floor(t / sizeMs) * sizeMs, the same flooring as metric buckets in Dates, Time & Formatting.',
        'When the window changes, yield the previous one and reset the count. After the loop, yield the last window if there was one.',
      ],
      explanation:
        'A tumbling window is GROUP BY time bucket on a stream. Because the input is sorted, a window is complete the moment an event from a later window shows up, so the generator holds only the current window\'s state and emits as it goes. This is the streaming counterpart of the window aggregates from Advanced SQL, and the laziness test shows the key property: results appear while the stream is still flowing.',
    }),
    fnEx({
      slug: 'window-stats',
      title: 'Latency summaries per window',
      reviewOf: `${ID}/challenge-latency-stream`,
      prompt: code`
        Export \`windowStats(events, windowMs)\`. \`events\` is an **array** of parsed request records \`{ t, status, ms }\`, sorted by \`t\`. Group them into tumbling windows of \`windowMs\` (\`start = Math.floor(t / windowMs) * windowMs\`) and return, for each non-empty window in order, \`{ start, count, errors, avgMs, maxMs }\`, where \`errors\` counts \`status >= 500\` and \`avgMs\` is \`Math.round\` of the mean \`ms\`.
      `,
      fn: 'windowStats',
      cases: [
        {
          args: [[{ t: 0, status: 200, ms: 10 }, { t: 400, status: 500, ms: 31 }, { t: 1000, status: 200, ms: 5 }, { t: 3100, status: 503, ms: 70 }, { t: 3900, status: 404, ms: 20 }], 1000],
          expect: [
            { start: 0, count: 2, errors: 1, avgMs: 21, maxMs: 31 },
            { start: 1000, count: 1, errors: 0, avgMs: 5, maxMs: 5 },
            { start: 3000, count: 2, errors: 1, avgMs: 45, maxMs: 70 },
          ],
        },
        { args: [[], 1000], expect: [] },
        {
          args: [[{ t: 59999, status: 200, ms: 3 }, { t: 60000, status: 200, ms: 4 }], 60000],
          expect: [
            { start: 0, count: 1, errors: 0, avgMs: 3, maxMs: 3 },
            { start: 60000, count: 1, errors: 0, avgMs: 4, maxMs: 4 },
          ],
        },
      ],
      starter: code`
        export function windowStats(events, windowMs) {
          // group by window start, then summarize each group
        }
      `,
      solution: code`
        export function windowStats(events, windowMs) {
          const out = [];
          let cur = null;
          let sum = 0;
          for (const e of events) {
            const start = Math.floor(e.t / windowMs) * windowMs;
            if (!cur || cur.start !== start) {
              if (cur) out.push({ ...cur, avgMs: Math.round(sum / cur.count) });
              cur = { start, count: 0, errors: 0, maxMs: -Infinity };
              sum = 0;
            }
            cur.count++;
            if (e.status >= 500) cur.errors++;
            cur.maxMs = Math.max(cur.maxMs, e.ms);
            sum += e.ms;
          }
          if (cur) out.push({ ...cur, avgMs: Math.round(sum / cur.count) });
          return out.map(({ start, count, errors, avgMs, maxMs }) => ({ start, count, errors, avgMs, maxMs }));
        }
      `,
      skills: ['system-design', 'observability'],
      hints: [
        'Walk the sorted array keeping the current window\'s count, error count, sum and max.',
        'When the window start changes, push the finished summary (avg = Math.round(sum / count)) and reset.',
      ],
      explanation:
        'This is the aggregation half of a metrics pipeline done over an array: count, errors, mean and max per window are the numbers a latency dashboard plots. Keeping a running sum instead of storing every latency keeps memory per window constant, which is the property that lets the challenge do the same thing on an endless stream. A 404 is not counted as an error, because only 5xx responses mean the service failed.',
    }),
    codeEx({
      slug: 'challenge-latency-stream',
      title: 'Challenge: a lazy latency aggregator',
      difficulty: 3,
      prompt: code`
        Build a complete stream processor. Export a generator \`aggregateLatency(lines, windowMs)\`:

        1. \`lines\` is an iterable of raw strings \`"<t> <requestId> <status> <ms>"\`, for example \`"1500 r2 500 90"\`, sorted by \`t\`. Skip a line unless it has exactly 4 space-separated parts and \`t\`, \`status\` and \`ms\` are all digits only.
        2. The source is at-least-once, so the same request line can appear twice. Keep only the **first** line for each \`requestId\`.
        3. Group the surviving records into tumbling windows of \`windowMs\` and yield \`{ start, count, errors, avgMs, maxMs }\` for each non-empty window, where \`errors\` counts \`status >= 500\` and \`avgMs\` is \`Math.round\` of the mean.
        4. Be lazy: yield each window as soon as a record from a later window (or the end of input) arrives, so this works on an endless stream.

        Composing small generator stages (parse, dedupe, window) is encouraged.
      `,
      starter: code`
        export function* aggregateLatency(lines, windowMs) {
          // parse -> dedupe -> tumbling windows, all lazily
        }
      `,
      solution: code`
        function* parse(lines) {
          for (const line of lines) {
            const parts = line.split(' ');
            if (parts.length !== 4) continue;
            const [t, id, status, ms] = parts;
            if (![t, status, ms].every((p) => /^\\d+$/.test(p))) continue;
            yield { t: Number(t), id, status: Number(status), ms: Number(ms) };
          }
        }

        function* dedupe(records) {
          const seen = new Set();
          for (const r of records) {
            if (seen.has(r.id)) continue;
            seen.add(r.id);
            yield r;
          }
        }

        function* windows(records, windowMs) {
          let cur = null;
          let sum = 0;
          const summary = () => ({ start: cur.start, count: cur.count, errors: cur.errors, avgMs: Math.round(sum / cur.count), maxMs: cur.maxMs });
          for (const r of records) {
            const start = Math.floor(r.t / windowMs) * windowMs;
            if (cur && cur.start !== start) {
              yield summary();
              cur = null;
            }
            if (!cur) {
              cur = { start, count: 0, errors: 0, maxMs: -Infinity };
              sum = 0;
            }
            cur.count++;
            if (r.status >= 500) cur.errors++;
            cur.maxMs = Math.max(cur.maxMs, r.ms);
            sum += r.ms;
          }
          if (cur) yield summary();
        }

        export function* aggregateLatency(lines, windowMs) {
          yield* windows(dedupe(parse(lines)), windowMs);
        }
      `,
      tests: [
        {
          name: 'parses, dedupes and summarizes each window',
          code: `
assert.equal(typeof mod.aggregateLatency, 'function', 'export a generator function named aggregateLatency');
const lines = [
  '1000 r1 200 30',
  '1500 r2 500 90',
  'bad line',
  '1500 r2 500 90',
  '2100 r3 200 10',
  '2500 r4 200 20',
  '2999 r5 503 60',
  '3000 r7 2xx 5',
  '3100 r8 200',
  '4200 r6 200 40',
];
assert.deepStrictEqual([...mod.aggregateLatency(lines, 1000)], [
  { start: 1000, count: 2, errors: 1, avgMs: 60, maxMs: 90 },
  { start: 2000, count: 3, errors: 1, avgMs: 30, maxMs: 60 },
  { start: 4000, count: 1, errors: 0, avgMs: 40, maxMs: 40 },
]);
assert.deepStrictEqual([...mod.aggregateLatency([], 1000)], []);
assert.deepStrictEqual([...mod.aggregateLatency(['nope'], 1000)], []);
`,
        },
        {
          name: 'a duplicate in a LATER window is still dropped',
          code: `
assert.equal(typeof mod.aggregateLatency, 'function', 'export a generator function named aggregateLatency');
const lines = ['100 a 200 10', '900 b 200 20', '1200 a 500 999', '1300 c 200 30'];
assert.deepStrictEqual([...mod.aggregateLatency(lines, 1000)], [
  { start: 0, count: 2, errors: 0, avgMs: 15, maxMs: 20 },
  { start: 1000, count: 1, errors: 0, avgMs: 30, maxMs: 30 },
]);
`,
        },
        {
          name: 'is lazy on an endless stream',
          code: `
assert.equal(typeof mod.aggregateLatency, 'function', 'export a generator function named aggregateLatency');
${COUNTED("(i * 100) + ' r' + i + ' ' + (i % 5 === 0 ? 500 : 200) + ' ' + (10 + i)")}
const it = mod.aggregateLatency(source(), 1000);
assert.deepStrictEqual(it.next().value, { start: 0, count: 10, errors: 2, avgMs: 15, maxMs: 19 });
assert.ok(pulled <= 11, 'the first window should close after reading at most 11 lines, read ' + pulled);
assert.deepStrictEqual(it.next().value, { start: 1000, count: 10, errors: 2, avgMs: 25, maxMs: 29 });
`,
        },
      ],
      hints: [
        'Write three generators (parse, dedupe, windows) and chain them: windows(dedupe(parse(lines)), windowMs).',
        'Parse: split on spaces, require 4 parts and /^\\d+$/ for t, status and ms.',
        'Windows: keep the current window\'s start, count, errors, max and sum. When a record\'s window differs, yield the summary and start a new one. After the loop, yield the last window.',
      ],
      explanation:
        'This is a miniature stream-processing job of the kind real systems run continuously: parse, deduplicate at-least-once input, aggregate into windows, emit results while the stream flows. Each stage is a small pure generator you have written before in this lesson, and composition makes the topology one line. Laziness is what lets it run forever in constant memory, apart from the dedupe Set, which a production version would bound by time window.',
      skills: ['system-design', 'generators'],
    }),
    writtenEx({
      slug: 'review-event-consumer',
      title: 'Design review: an order-events consumer',
      format: 'pr-review',
      difficulty: 2,
      prompt: code`
        A teammate opens a pull request for a service that consumes order events from a queue (at-least-once delivery) and keeps a per-customer summary used by the support dashboard. Review it.

        \`\`\`js
        const summaries = {}; // shared, module-level

        export async function consume(queue, api) {
          const all = [];
          let cursor = null;
          do { const page = await api.listEvents(cursor); all.push(...page.items); cursor = page.next; } while (cursor);
          for (const e of all) handle(e);
        }

        function handle(e) {
          const s = summaries[e.customerId] ?? (summaries[e.customerId] = { orders: 0, total: 0 });
          s.orders += 1;
          s.total += e.amount;
          s.updatedAt = Date.now();
        }
        \`\`\`

        Identify the problems for a system that receives millions of events and may need to rebuild its summaries after a crash. Propose a corrected design using the functional patterns from this course.
      `,
      starter: 'Problems:\n\nCorrected design:\n\nHow to test it:\n',
      solution: code`
        Problems:
        1. Reading every page into the all array before processing holds millions of events in memory and delays all output until the last page is fetched. Use a generator over pages (fetch on demand) and process items as they stream.
        2. No deduplication: at-least-once delivery means repeated events, and each repeat increments orders and total again, so summaries drift upward. Dedupe by event id, or track a per-customer last-applied sequence number and skip seq <= version.
        3. handle mutates a shared module-level object in place and reads Date.now(), so replaying the same events gives different results and cannot be tested deterministically. Make it a pure reducer: applyEvent(summary, event) returns a new summary, and updatedAt comes from the event's own timestamp, not the clock.
        4. Rebuild is impossible to trust: there is no version or snapshot, so after a crash you cannot tell which events are already reflected. Store a version (last seq) with each summary and periodically snapshot. Recovery is snapshot plus events with seq > version.
        Corrected design: composeStages(fetchAllPages, dedupeById, batches) feeding reduce-style updates keyed by customer, with each summary { orders, total, version } updated by a pure handler. Persist summaries in batches.
        Tests: feed a fixed array including duplicates and out-of-order seqs, then assert the summaries; assert that snapshot plus tail equals full replay; and check laziness by counting fetchPage calls when only the first few items are consumed.
      `,
      rubric: [
        { id: 'unbounded-buffer', label: 'Identifies that collecting every page into an array is unbounded in memory and proposes a lazy page generator or streaming processing.' },
        { id: 'duplicates', label: 'Explains that at-least-once delivery double-counts without dedupe and proposes dedupe by id or a sequence/version check.' },
        { id: 'pure-handler', label: 'Flags the shared mutation and Date.now() inside the handler and replaces them with a pure (state, event) => newState reducer that uses the event\'s own timestamp.' },
        { id: 'replay', label: 'Describes how state is rebuilt after a crash, using versions and/or snapshots plus replay of newer events.' },
        { id: 'testing', label: 'Proposes deterministic tests: fixed input with duplicates, snapshot plus tail equals full replay, or counting page fetches to prove laziness.' },
      ],
      skills: ['system-design', 'reducers'],
      hints: [
        'Ask what happens to memory with 10 million events, and what happens to totals when an event arrives twice.',
        'Could you replay this code\'s input tomorrow and get the same summaries?',
      ],
      explanation:
        'Each problem in the pull request maps onto a pattern from this course: eager arrays become lazy generators, duplicate deliveries need an idempotent consumer, and mutation plus clock reads become a pure reducer that can be replayed. Those properties are what make a consumer safe to restart, scale out and rebuild, which is the everyday reality of event-driven systems.',
    }),
  ]
);
