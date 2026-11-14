import { lesson, module_, quiz, matchEx, stepsEx, outputEx, retrieve, code } from '../_lib.mjs';
import { huntTest, spotFix, fixEx, tracedOut, traceViz, annotateViz, fence, has, t } from '../_reading.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

const C = 'read-node';
const M = 'events-streams';
const ref = (lessonId, slug) => `${C}/${M}/${lessonId}/${slug}`;

// ---------------------------------------------------------------- lesson: emitters
const RUNNER = code`
  import { EventEmitter } from 'node:events';

  class JobRunner extends EventEmitter {
    constructor(jobs) {
      super();
      this.jobs = jobs;
    }
    run() {
      this.emit('start', this.jobs.length);
      for (const job of this.jobs) {
        try {
          const result = job.fn();
          this.emit('done', job.name, result);
        } catch (err) {
          this.emit('failed', job.name, err.message);
        }
      }
      this.emit('end');
      return 'run() returned';
    }
  }

  const runner = new JobRunner([
    { name: 'resize', fn: () => 'ok' },
    { name: 'upload', fn: () => { throw new Error('S3 timeout'); } },
  ]);
  runner.on('start', (n) => console.log('start', n));
  runner.on('done', (name, r) => console.log('done', name, r));
  runner.on('failed', (name, msg) => console.log('failed', name, msg));
  runner.once('end', () => console.log('end'));
  console.log(runner.run());
`;

const emittersMd = `
## Event emitters are synchronous function calls in disguise

> **Recap** from [Events](/lesson/node-core/runtime/events): \`emit()\` runs every listener synchronously, in order, before it returns. This lesson reads emitter code with that rule and hunts for the events it loses or leaks.

A lot of Node code (HTTP servers, streams, sockets, job runners) is built on \`EventEmitter\`. The single most useful fact for reading it: **\`emit()\` calls every listener immediately, synchronously, in the order they were added, and only then returns.** There is no queue and no "later". Reading \`this.emit('done', x)\` as "call each \`done\` listener with \`x\` right now" makes emitter code as easy to trace as plain function calls.

Other rules worth knowing:

- \`once\` listeners are removed before they are called.
- An \`'error'\` event with **no** listener throws, which crashes the process if nothing catches it.
- Events emitted in a **constructor** are lost: nobody has had a chance to call \`.on()\` yet.
- Every \`.on()\` adds another listener. Adding one per request is a leak (Node warns after 10).

### Worked example

${annotateViz({
  title: 'job-runner.js',
  code: RUNNER,
  regions: [
    { lines: [3, 7], kind: 'state', label: 'An emitter subclass', note: 'Inherits `on`, `once`, `emit`.' },
    { lines: [8, 20], kind: 'flow', label: 'run()', note: 'Emits `start`, one `done`/`failed` per job, then `end`, all synchronously.' },
    { lines: [11, 16], kind: 'risk', label: 'Errors become events', note: 'A thrown error is caught and re-emitted as `failed`, never as `error`.' },
    { lines: [27, 30], kind: 'io', label: 'Listeners', note: 'Registered before `run()`, so none of the events are missed.' },
  ],
})}

${await traceViz({
  title: 'run() with two jobs',
  code: RUNNER,
  probes: { 9: ['this.jobs.length'], 13: ['job.name', 'result'], 15: ['job.name', 'err.message'], 18: ['this.listenerCount("end")'], 19: [] },
  notes: {
    9: '`emit("start")` calls the start listener right now, before the loop begins.',
    13: 'The `done` listener prints before the loop moves to the next job.',
    15: 'The thrown error is caught and turned into a `failed` event.',
    18: 'One `end` listener (a `once`). It is removed as it is called.',
    19: 'Every listener has already run. Only now does `run()` return.',
  },
})}

Because \`emit\` is synchronous, \`run() returned\` prints **last**, after every listener. If any listener threw, the exception would propagate out of \`emit\` into \`run()\`, and here into the \`try\` block of whichever job was running. That is a subtle way for one bad listener to mark a job as failed.

### Common mistakes

- Assuming \`emit\` is asynchronous, and expecting code after it to run before the listeners.
- Emitting from a constructor or factory before callers can subscribe.
- Calling \`emitter.on(...)\` inside a request handler, adding one listener per request.
- Emitting \`'error'\` with no \`'error'\` listener registered.
`;

const emitters = lesson('emitters', 'Reading EventEmitter Code', emittersMd, [
  retrieve('node-core/runtime/emitter-sync-order', await tracedOut({
    slug: 'trace-emit-order', title: 'Listener order and once', difficulty: 2, skills: ['code-reading', 'event-driven'],
    prompt: 'An order service notifies listeners. Predict the full output, including the line printed after the emits.',
    code: code`
      import { EventEmitter } from 'node:events';

      const orders = new EventEmitter();
      const log = [];

      orders.on('placed', (id) => log.push('email ' + id));
      orders.once('placed', (id) => log.push('welcome-discount ' + id));
      orders.prependListener('placed', (id) => log.push('audit ' + id));
      orders.on('placed', (id) => {
        log.push('stock ' + id);
        if (id === 'o1') orders.emit('restock', 'pen');
      });
      orders.on('restock', (sku) => log.push('restock ' + sku));

      orders.emit('placed', 'o1');
      orders.emit('placed', 'o2');
      log.push('after emits');
      console.log(log.join('\\n'));
      console.log(orders.listenerCount('placed'));
    `,
    trace: { title: 'emits in order', probes: { 15: ['log'], 16: ['log'], 17: ['log'] } },
    hints: ['`prependListener` puts its listener first. `once` runs a single time.', 'The nested `emit("restock")` runs its listeners right away, inside the `stock` listener.'],
    explanation: 'Listeners run in registration order, except that `prependListener` goes first: audit, email, welcome-discount (once), stock. The nested `emit("restock")` runs **inside** the stock listener, so `restock pen` comes right after `stock o1`. The second emit skips the removed `once` listener. Everything is synchronous, so `after emits` is last. Three `placed` listeners remain.',
  })),
  await spotFix({
    slug: 'spot-emit-in-constructor', title: 'The "ready" event never arrives', skills: ['code-reading', 'debugging', 'event-driven'],
    prompt: 'The cache client should announce `ready` after it loads its seed data, but the app\'s ready handler never runs and the server never starts listening. Nothing throws. Click the line that causes it.',
    code: code`
      import { EventEmitter } from 'node:events';

      class CacheClient extends EventEmitter {
        constructor(seed) {
          super();
          this.store = new Map(Object.entries(seed));
          this.emit('ready', this.store.size);
        }
        get(key) {
          return this.store.get(key) ?? null;
        }
      }

      function startServer() {
        const cache = new CacheClient({ greeting: 'hello' });
        cache.on('ready', (n) => console.log('cache ready with', n, 'keys: start listening'));
        return cache;
      }
    `,
    fixed: code`
      import { EventEmitter } from 'node:events';

      class CacheClient extends EventEmitter {
        constructor(seed) {
          super();
          this.store = new Map(Object.entries(seed));
          queueMicrotask(() => this.emit('ready', this.store.size));
        }
        get(key) {
          return this.store.get(key) ?? null;
        }
      }

      function startServer() {
        const cache = new CacheClient({ greeting: 'hello' });
        cache.on('ready', (n) => console.log('cache ready with', n, 'keys: start listening'));
        return cache;
      }
    `,
    check: { driver: `startServer();\nawait null;\nconsole.log('end of startup');`, buggy: 'end of startup', fixed: 'cache ready with 1 keys: start listening\nend of startup' },
    hints: ['When does the `ready` listener get attached, relative to the `emit`?', '`emit` calls the listeners that exist **right now**.'],
    explanation: 'The constructor emits `ready` synchronously, before `new CacheClient(...)` has even returned, so `startServer` has no chance to attach its listener: the event goes to zero listeners and is lost silently. Deferring the emit (`queueMicrotask` or `process.nextTick`) lets the caller subscribe first. Many Node APIs (for example `server.listen`) defer their events for exactly this reason.',
  }),
  fixEx({
    slug: 'fix-ready-event', title: 'Fix: announce ready after callers can subscribe', difficulty: 2, tier: 'core', skills: ['code-reading', 'debugging', 'event-driven'],
    prompt: 'This is the cache client from "The \\"ready\\" event never arrives", exported as `CacheClient`. Fix it so a listener attached right after `new CacheClient(seed)` receives `ready` with the number of keys, exactly once. `get(key)` must keep working straight away (it returns `null` for a missing key).',
    buggy: code`
      import { EventEmitter } from 'node:events';

      export class CacheClient extends EventEmitter {
        constructor(seed) {
          super();
          this.store = new Map(Object.entries(seed));
          this.emit('ready', this.store.size);
        }
        get(key) {
          return this.store.get(key) ?? null;
        }
      }
    `,
    fixed: code`
      import { EventEmitter } from 'node:events';

      export class CacheClient extends EventEmitter {
        constructor(seed) {
          super();
          this.store = new Map(Object.entries(seed));
          queueMicrotask(() => this.emit('ready', this.store.size));
        }
        get(key) {
          return this.store.get(key) ?? null;
        }
      }
    `,
    tests: [
      t('a listener attached after construction hears ready', has('CacheClient') + `
        const calls = [];
        const cache = new mod.CacheClient({ a: 1, b: 2 });
        cache.on('ready', (n) => calls.push(n));
        await new Promise((r) => setTimeout(r, 5));
        assert.deepStrictEqual(calls, [2]);`),
      t('get works before ready', `
        const cache = new mod.CacheClient({ greeting: 'hello' });
        assert.equal(cache.get('greeting'), 'hello');
        assert.equal(cache.get('nope'), null);`),
      t('ready fires once, even with two listeners', `
        let n = 0;
        const cache = new mod.CacheClient({});
        cache.on('ready', () => n++);
        cache.on('ready', () => n++);
        await new Promise((r) => setTimeout(r, 5));
        assert.equal(n, 2);`),
    ],
    hints: ['`emit` calls the listeners that exist right now. When does the caller attach one?', 'Defer the emit until the current synchronous code (the caller\'s `.on(...)`) has run.'],
    explanation: 'Deferring the emit with `queueMicrotask` (or `process.nextTick`) gives the caller\'s synchronous code, including its `.on("ready")`, time to run before the event fires. The tests wait a few milliseconds and then count calls, so both "never fires" and "fires twice" fail.',
  }),
  await spotFix({
    slug: 'spot-listener-per-request', title: 'MaxListenersExceededWarning', skills: ['code-reading', 'debugging', 'event-driven'],
    prompt: 'After a few hundred requests the process logs `MaxListenersExceededWarning: Possible EventEmitter memory leak detected`, and memory keeps growing. After 3 requests, `config.listenerCount("change")` should be 1, but it is 4. Click the line that causes it.',
    code: code`
      import { EventEmitter } from 'node:events';

      const config = new EventEmitter();
      let currentLimit = 100;
      config.on('change', (key, value) => {
        if (key === 'limit') currentLimit = value;
      });

      function handleRequest(req) {
        let limit = currentLimit;
        config.on('change', (key, value) => { if (key === 'limit') limit = value; });
        return { path: req.path, allowed: req.size <= limit };
      }
    `,
    fixed: code`
      import { EventEmitter } from 'node:events';

      const config = new EventEmitter();
      let currentLimit = 100;
      config.on('change', (key, value) => {
        if (key === 'limit') currentLimit = value;
      });

      function handleRequest(req) {
        let limit = currentLimit;
        return { path: req.path, allowed: req.size <= limit };
      }
    `,
    check: { driver: `for (const size of [10, 200, 50]) handleRequest({ path: '/x', size });\nconsole.log(config.listenerCount('change'));`, buggy: '4', fixed: '1' },
    hints: ['Which lines run once at startup, and which run on every request?'],
    explanation: 'Every request adds another `change` listener (line 11) and never removes it. Each listener also keeps its request\'s variables alive, so memory grows with traffic, and Node warns once an emitter passes 10 listeners. Subscriptions belong to long-lived scope (startup, lines 5–7, which already keep `currentLimit` fresh); request code should just read the current value.',
  }),
  quiz({
    slug: 'quiz-error-event', title: 'An unhandled error event', difficulty: 2, skills: ['code-reading', 'error-handling', 'event-driven'],
    prompt: 'What happens when this runs?\n\n' + fence(code`
      import { EventEmitter } from 'node:events';
      const uploads = new EventEmitter();
      uploads.on('progress', (p) => console.log(p + '%'));
      uploads.emit('progress', 50);
      uploads.emit('error', new Error('disk full'));
      console.log('still running');
    `),
    options: ['It prints `50%`, then crashes with `disk full`', 'It prints `50%` and `still running`; the error is ignored', 'It prints `50%`, logs a warning, then `still running`', 'It throws at once, before it prints anything at all'],
    answer: 0,
    hints: ['`error` is special in EventEmitter.'],
    explanation: 'Emitting `\'error\'` with no `\'error\'` listener makes `emit` **throw** the error. With nothing catching it, the process crashes, so `still running` never prints. Whenever you read code that creates an emitter (or a stream, which is one), look for the `error` handler.',
  }),
  matchEx({
    slug: 'match-emitter-facts', title: 'EventEmitter facts', skills: ['code-reading', 'event-driven'],
    prompt: 'Match each emitter method or behavior to what it does.',
    pairs: [
      ['`emit(name, ...args)`', 'Calls listeners now, in order'],
      ['`once(name, fn)`', 'Removed before its first call'],
      ['`prependListener(name, fn)`', 'Added to the front'],
      ['`emit("error")` with no listener', 'Throws the error'],
      ['`on()` inside a request handler', 'One more listener per request'],
    ],
    explanation: 'With these five facts you can trace almost any emitter-based Node code by hand.',
  }),
  EXPLAIN_BACKS['events-streams/emitters'],
]);

// ---------------------------------------------------------------- lesson: streams
const SPLIT = code`
  import { Readable } from 'node:stream';

  async function* lines(chunks) {
    let rest = '';
    for await (const chunk of chunks) {
      const parts = (rest + chunk).split('\\n');
      rest = parts.pop();
      for (const line of parts) yield line;
    }
    if (rest) yield rest;
  }

  const chunks = Readable.from(['id,name\\n1,Ada\\n2,Gr', 'ace\\n3,Lin', 'us']);
  for await (const line of lines(chunks)) {
    console.log(JSON.stringify(line));
  }
`;

const streamsMd = `
## Streams: data arrives in chunks you don't control

> **Recap** from [Streams concepts](/lesson/node-core/node-patterns/streams-concepts): streams move data in chunks with backpressure, and \`pipeline()\` connects stages so an error in one closes them all. This lesson reads stream code for the two places it usually breaks: chunk boundaries and error propagation.

A stream delivers data in **chunks**, and chunk boundaries fall wherever the OS, the network or the file system put them: mid-line, mid-word, even mid-character for multi-byte text. Code that treats each chunk as a complete record works in tests with small inputs, and fails in production. When you read stream-processing code, ask:

1. **Does it carry a remainder between chunks?** A partial line at the end of one chunk must be joined to the start of the next.
2. **Does it flush at the end?** Whatever is left after the last chunk is a final record (if the file doesn't end with a newline).
3. **Does it respect backpressure?** Using \`pipeline()\` or \`for await\` handles it. A bare \`.on('data')\` that does slow async work per chunk does not.

Modern Node code often reads streams with **async iteration** (\`for await (const chunk of stream)\`) and processes them with **async generators**, as below.

### Worked example: a chunk-safe line splitter

${await traceViz({
  title: 'lines() over three awkward chunks',
  code: SPLIT,
  probes: { 6: ['chunk', 'rest'], 8: ['parts', 'rest'], 10: ['rest'] },
  notes: {
    6: ['First chunk ends in the middle of "Grace".', 'The next chunk starts with "ace". Joining it to `rest` repairs the line.', 'Last chunk: "us" completes "Linus", but there is no newline yet.'],
    8: ['Complete lines are yielded; "2,Gr" is held back in `rest`.', '"2,Grace" is complete now; "3,Lin" waits.', 'No complete line in this chunk.'],
    10: 'End of input: the final line had no trailing newline, so flush it.',
  },
})}

Delete line 7 (\`rest = parts.pop()\`) and you get \`"2,Gr"\` and \`"ace"\` as two broken records. Delete line 10 and the last record silently disappears. Both bugs pass tests whose input fits in one chunk.

### Common mistakes

- \`chunk.toString().split('\\n')\` per chunk, with no remainder.
- No final flush, which drops the last line of files without a trailing newline.
- Decoding binary chunks with \`chunk.toString()\` one at a time: a multi-byte UTF-8 character split across chunks turns into garbage. Use \`setEncoding('utf8')\` or a \`TextDecoder\` with \`{ stream: true }\`.
- Forgetting the \`'error'\` handler (or using \`.pipe()\` instead of \`pipeline()\`, which does not forward errors).
`;

const SPLIT_BUGGY = code`
  import { Readable } from 'node:stream';

  async function* records(chunks) {
    for await (const chunk of chunks) {
      for (const line of String(chunk).split('\\n')) {
        if (line) yield line.split(',');
      }
    }
  }

  async function importUsers(chunks) {
    const users = [];
    for await (const [id, name] of records(chunks)) {
      if (id === 'id') continue;
      users.push({ id: Number(id), name });
    }
    return users;
  }
`;
const SPLIT_FIXED = code`
  import { Readable } from 'node:stream';

  async function* records(chunks) {
    let rest = '';
    for await (const chunk of chunks) {
      const parts = (rest + String(chunk)).split('\\n');
      rest = parts.pop();
      for (const line of parts) {
        if (line) yield line.split(',');
      }
    }
    if (rest) yield rest.split(',');
  }

  async function importUsers(chunks) {
    const users = [];
    for await (const [id, name] of records(chunks)) {
      if (id === 'id') continue;
      users.push({ id: Number(id), name });
    }
    return users;
  }
`;

const streams = lesson('streams', 'Reading Stream Pipelines', streamsMd, [
  await spotFix({
    slug: 'spot-chunk-boundary', title: 'Imported names are cut in half', skills: ['code-reading', 'debugging', 'streams'],
    prompt: 'The user import works for small test files, but on real uploads some users come out broken: `{ id: 2, name: "Gr" }` followed by `{ id: NaN, name: undefined }`. Click the line that causes it.',
    code: SPLIT_BUGGY,
    fixed: SPLIT_FIXED,
    check: { driver: `console.log(JSON.stringify(await importUsers(Readable.from(['id,name\\n1,Ada\\n2,Gr', 'ace\\n3,Linus\\n']))));`, buggy: '[{"id":1,"name":"Ada"},{"id":2,"name":"Gr"},{"id":null},{"id":3,"name":"Linus"}]', fixed: '[{"id":1,"name":"Ada"},{"id":2,"name":"Grace"},{"id":3,"name":"Linus"}]' },
    hints: ['What happens to a line that is split across two chunks?', 'The splitter needs to carry the unfinished part of each chunk into the next one, and flush what is left at the end.'],
    explanation: 'Each chunk is split on its own, so a record that straddles a chunk boundary becomes two broken records (`"2,Gr"` and `"ace"`; `Number("ace")` is NaN, which JSON prints as `null`). The faulty line is the per-chunk `split` (line 5). The fix replaces it with the remainder pattern, which carries the last, possibly incomplete, piece into the next chunk, and adds a flush after the loop.',
  }),
  retrieve('node-core/node-patterns/stream-pipeline', await tracedOut({
    slug: 'trace-transform-pipeline', title: 'An object-mode pipeline', difficulty: 2, skills: ['code-reading', 'streams'],
    prompt: 'This pipeline parses, filters and totals orders. Predict the output.',
    code: code`
      import { Readable, Transform, Writable } from 'node:stream';
      import { pipeline } from 'node:stream/promises';

      const parse = new Transform({
        objectMode: true,
        transform(line, _enc, done) {
          const [id, cents, status] = line.split(',');
          done(null, { id, cents: Number(cents), status });
        },
      });

      const paidOnly = new Transform({
        objectMode: true,
        transform(order, _enc, done) {
          if (order.status === 'paid') this.push(order);
          done();
        },
      });

      let total = 0;
      const sum = new Writable({
        objectMode: true,
        write(order, _enc, done) {
          total += order.cents;
          console.log('add', order.id, order.cents);
          done();
        },
      });

      await pipeline(Readable.from(['a,500,paid', 'b,250,refunded', 'c,1200,paid', 'd,90,pending']), parse, paidOnly, sum);
      console.log('total', total);
    `,
    trace: { title: 'three stages', probes: { 8: ['line'], 15: ['order.id', 'order.status'], 24: ['order.id', 'total'], 31: ['total'] } },
    hints: ['A transform can emit zero or one output per input: `done(null, x)` emits `x`, `push` emits, and `done()` alone emits nothing.', '`await pipeline(...)` resolves after the writable has finished.'],
    explanation: '`parse` turns each line into an object, `paidOnly` pushes only paid orders, and `sum` adds them up: `add a 500`, `add c 1200`, then `total 1700` after the pipeline resolves. Reading a stream pipeline is reading a list of stages: for each one, how many outputs per input?',
  })),
  fixEx({
    slug: 'fix-line-splitter', title: 'Fix: a chunk-safe CSV reader', difficulty: 3, tier: 'core', skills: ['code-reading', 'debugging', 'streams'],
    prompt: 'Write the import\'s splitter properly. `splitLines(chunks)` is an **async generator** that receives an async (or sync) iterable of string chunks and yields complete lines:\n\n- lines may be split across any number of chunks (even one character per chunk);\n- both `\\n` and `\\r\\n` line endings are supported (the `\\r` is removed, even when `\\r` and `\\n` arrive in different chunks);\n- the last line is yielded even without a trailing newline, but an empty final line is not;\n- empty lines in the middle are yielded as `""`.\n\nThe current version splits each chunk on its own.',
    buggy: code`
      export async function* splitLines(chunks) {
        for await (const chunk of chunks) {
          for (const line of chunk.split('\\n')) yield line;
        }
      }
    `,
    fixed: code`
      export async function* splitLines(chunks) {
        let rest = '';
        for await (const chunk of chunks) {
          const parts = (rest + chunk).split('\\n');
          rest = parts.pop();
          for (const line of parts) yield line.endsWith('\\r') ? line.slice(0, -1) : line;
        }
        if (rest) yield rest.endsWith('\\r') ? rest.slice(0, -1) : rest;
      }
    `,
    tests: [
      t('lines across chunk boundaries', has('splitLines') + `const out = []; for await (const l of mod.splitLines(['id,na', 'me\\n1,A', 'da\\n2,Grace'])) out.push(l); assert.deepStrictEqual(out, ['id,name', '1,Ada', '2,Grace']);`),
      t('one character per chunk', `const text = 'ab\\ncd\\n\\nef'; const out = []; for await (const l of mod.splitLines([...text])) out.push(l); assert.deepStrictEqual(out, ['ab', 'cd', '', 'ef']);`),
      t('CRLF, including \\\\r and \\\\n in different chunks', `const out = []; for await (const l of mod.splitLines(['a\\r', '\\nb\\r\\n', 'c\\r\\n'])) out.push(l); assert.deepStrictEqual(out, ['a', 'b', 'c']);`),
      t('a final line that ends in \\\\r without \\\\n is trimmed too', `const out = []; for await (const l of mod.splitLines(['x\\r\\ny\\r'])) out.push(l); assert.deepStrictEqual(out, ['x', 'y']);`),
      t('no empty final line',`const out = []; for await (const l of mod.splitLines(['x\\ny\\n'])) out.push(l); assert.deepStrictEqual(out, ['x', 'y']);`),
      t('works with an async source', `async function* src() { yield 'p'; yield 'q\\nr'; } const out = []; for await (const l of mod.splitLines(src())) out.push(l); assert.deepStrictEqual(out, ['pq', 'r']);`),
    ],
    hints: ['Keep the unfinished tail of each chunk in a variable, and prepend it to the next chunk.', 'Only lines that end in a `\\n` are complete. `split` gives you those, plus the tail as the last element.', 'Strip a trailing `\\r` only when a line is complete (it might be followed by a `\\n` in the next chunk). After the loop, yield the tail if it is non-empty.'],
    explanation: 'The remainder pattern (prepend `rest`, split, pop the tail, yield the rest) is the core of every line-oriented stream reader: CSV imports, log tailers, NDJSON parsers. Stripping `\\r` only on complete lines handles a CRLF split across chunks. The final flush handles files without a trailing newline.',
  }),
  await huntTest(null, {
    base: code`
      async function* splitLines(chunks) {
        let rest = '';
        for await (const chunk of chunks) {
          const parts = (rest + chunk).split('\\n');
          rest = parts.pop();
          for (const line of parts) yield line.endsWith('\\r') ? line.slice(0, -1) : line;
        }
        if (rest) yield rest.endsWith('\\r') ? rest.slice(0, -1) : rest;
      }
    `,
    lang: 'js', slug: 'test-line-splitter', title: 'Write the tests: a chunk-safe splitter', difficulty: 2, tier: 'core', subject: 'split.js', exports: ['splitLines'],
    retrieves: 'testing-quality/test-design/test-boundaries',
    bugs: [
      { name: 'splits each chunk on its own', replace: ['const parts = (rest + chunk).split', 'const parts = chunk.split'] },
      { name: 'drops a last line with no newline', replace: ["if (rest) yield rest.endsWith('\\r') ? rest.slice(0, -1) : rest;", ''] },
      { name: 'keeps the \\r of CRLF lines', replace: ["for (const line of parts) yield line.endsWith('\\r') ? line.slice(0, -1) : line;", 'for (const line of parts) yield line;'], hidden: true },
    ],
    prompt: 'This is the fixed `splitLines` from the lesson. Its bugs live at chunk and line boundaries. Write tests that feed it chunks (any array of strings works as the source) and collect the lines with `for await`: a line split across chunks, a last line without a newline, and Windows `\\r\\n` endings.',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { splitLines } from './split.js';

      async function lines(chunks) {
        const out = [];
        for await (const line of splitLines(chunks)) out.push(line);
        return out;
      }

      test('a line split across chunks comes out whole', async () => {
        assert.deepEqual(await lines(['id,na', 'me\\n1,Ada\\n']), ['id,name', '1,Ada']);
      });

      test('the last line needs no newline', async () => {
        assert.deepEqual(await lines(['a\\nb']), ['a', 'b']);
      });

      test('CRLF endings lose their \\\\r', async () => {
        assert.deepEqual(await lines(['x\\r\\ny\\r\\n']), ['x', 'y']);
      });
    `,
    hints: ['Where can a chunk end? Put a boundary in the middle of a line.', 'What if the input does not end with a newline?', 'Try `\\r\\n` endings.'],
    explanation: 'A splitter has three boundaries: between chunks, at the end of the input, and inside a line ending. One small input per boundary is enough, and each catches a different bug. The input that ends exactly with a newline is the one most tests use, and it is the one that hides the missing final flush.',
  }),
  quiz({
    slug: 'quiz-pipe-vs-pipeline', title: '`.pipe()` vs `pipeline()`', difficulty: 2, skills: ['code-reading', 'streams', 'error-handling'],
    reviewOf: ref('streams', 'fix-line-splitter'),
    prompt: 'A reviewer flags this line in an upload handler:\n\n' + fence(`readable.pipe(gunzip).pipe(parser).pipe(dbWriter);`) + '\n\nWhat is the most important problem with it?',
    options: ['Errors are not forwarded, and failed streams are not closed', 'It ignores backpressure, so a fast source can overflow memory', 'It reads the whole file into memory before writing anything', 'It only works for object-mode streams, not for byte streams'],
    answer: 0,
    hints: ['`.pipe()` does handle backpressure. What does it **not** do?'],
    explanation: '`.pipe()` handles backpressure, but it does not forward errors or destroy the other streams when one fails. A gunzip error leaves the file handle and DB writer open, and the error is unhandled. `await pipeline(a, b, c)` from `node:stream/promises` forwards errors, cleans up every stage, and gives you one promise to `try/catch`.',
  }),
  outputEx({
    slug: 'trace-loop-phases', title: 'nextTick, promises, timers and immediates', difficulty: 2, skills: ['code-reading', 'async-control-flow'],
    prompt: 'A Node service logs from every kind of callback. Predict the order. (Assume this is the main module.)',
    code: code`
      const out = [];
      setTimeout(() => out.push('timeout'), 0);
      Promise.resolve().then(() => out.push('promise'));
      process.nextTick(() => out.push('nextTick'));
      queueMicrotask(() => out.push('microtask'));
      out.push('sync');
      setTimeout(() => console.log(out.join(' ')), 5);
    `,
    hints: ['Synchronous code first. Then Node drains the `nextTick` queue, then the promise/microtask queue, then moves on to timers.'],
    explanation: 'Synchronous code runs first (`sync`). Before anything else, Node drains `process.nextTick` callbacks, then promise and microtask callbacks in order (`promise`, then `microtask`), and only then the timer phase (`timeout`). `nextTick` jumping ahead of already-resolved promises surprises many readers, and it is why heavy `nextTick` use can starve I/O.',
  }),
  stepsEx({
    slug: 'walk-backpressure', title: 'Spot the missing backpressure', skills: ['code-reading', 'streams'],
    prompt: 'Read this export endpoint.\n\n' + fence(code`
      async function exportUsers(db, res) {
        res.setHeader('content-type', 'text/csv');
        res.write('id,email\\n');
        for await (const row of db.streamUsers()) {
          res.write(row.id + ',' + row.email + '\\n');
        }
        res.end();
      }
    `),
    steps: [
      { text: '`db.streamUsers()` yields rows lazily, so memory use should stay flat, and the loop pulls the next row only after handling the previous one.',
        question: 'What does `res.write()` return when the client is slower than the database?', options: ['`false`, meaning: wait for `drain`', 'It throws once the buffer is full', 'It blocks until the client has read the data', 'Always `true`: the chunk is buffered anyway'], answer: 0 },
      { text: '`write` returns `false` when the internal buffer is over its high-water mark. That is the signal to stop and wait for `\'drain\'`. This loop ignores it.',
        question: 'With a slow client and a million rows, what happens?', options: ['Rows pile up in memory inside `res`', 'Rows are dropped', 'The database slows down automatically', 'Nothing: `for await` handles it'], answer: 0 },
      { text: '`for await` gives backpressure on the **reading** side, but nothing slows the loop for the **writing** side, so the response buffer grows without limit. Fixes: `if (!res.write(line)) await once(res, "drain")`, or build a `Readable` and use `pipeline(source, res)`.' },
    ],
    explanation: 'Backpressure bugs are visible only by reading: the code is correct for small exports and fast clients. Look for `write()` calls whose return value is ignored inside loops.',
  }),
  EXPLAIN_BACKS['events-streams/streams'],
]);

export default module_(M, 'Events, Streams & the Event Loop', [emitters, streams]);
