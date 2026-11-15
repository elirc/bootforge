import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { t, has, ref, S, SA, R, PRE } from './_fs.mjs';

const M = 'streams-backpressure';

// ---------- Lesson 1: Readable and Writable streams in memory ----------

const readableWritable = lesson('readable-writable', 'Readable and Writable Streams in Memory', `
## Real streams, no files

The Node.js Core course modeled streams as arrays of chunks. Here you use the real classes from \`node:stream\`. You never need a file to do that: a Readable can be built from any iterable, and a Writable can push its chunks into an array. That is also how you test stream code in a real project.

### Making a Readable

\`\`\`js
import { Readable } from 'node:stream';

const r = Readable.from([Buffer.from('he'), Buffer.from('llo')]);
for await (const chunk of r) console.log(chunk.length);   // 2, then 3
\`\`\`

\`Readable.from(iterable)\` emits each element as one chunk. It accepts arrays, generators, and async generators, and it defaults to **object mode**, so chunks can be any value. (A plain string passed as the whole iterable is emitted as **one** chunk, not character by character.) \`for await\` is the simplest way to consume a Readable. If you \`break\` out of the loop, the stream is destroyed and a generator's \`finally\` block runs.

For full control, implement \`read()\` and call \`this.push(value)\`. Pushing \`null\` ends the stream.

### Making a Writable

\`\`\`js
import { Writable } from 'node:stream';

function createSink(chunks) {
  return new Writable({
    write(chunk, encoding, callback) {
      chunks.push(chunk);
      callback();
    },
  });
}
\`\`\`

Walk through it: Node calls \`write\` once per chunk. The chunk arrives as a Buffer (strings are converted unless you set \`decodeStrings: false\`). Calling \`callback()\` says "done with this one, send the next". \`callback(err)\` fails the stream.

### Worked example: collect a stream into one Buffer

\`\`\`js
async function collectBuffer(readable) {
  const parts = [];
  for await (const chunk of readable) parts.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(parts);
}
\`\`\`

Each chunk is normalized to a Buffer, so a mix of strings and Buffers works. \`Buffer.concat\` builds the result once at the end, which is cheaper than concatenating on every chunk.

### Common mistakes

- Forgetting to call the \`write\` callback. The stream stalls after the first chunk and never finishes.
- Calling \`push\` after \`push(null)\`. That throws \`ERR_STREAM_PUSH_AFTER_EOF\`.
- Pushing numbers or objects into a stream that is not in object mode. Byte streams only take strings, Buffers, and typed arrays.
`, [
  quiz({
    slug: 'quiz-readable-from',
    prompt: 'What does `for await (const c of Readable.from(["ab", "cd", "e"]))` give you?',
    options: ['Three chunks: "ab", "cd", "e"', 'Five chunks, one per character', 'One chunk: "abcde"', 'Three Buffers of bytes'],
    answer: 0,
    hints: ['`Readable.from` emits each element of the iterable as it is.'],
    explanation: '`Readable.from` emits each element of the iterable as one chunk and defaults to object mode, so the strings arrive unchanged. Only a single string passed as the whole iterable is emitted as one chunk.',
  }),
  outputEx({
    slug: 'output-for-await',
    title: 'Consuming with for await',
    code: R`
      import { Readable } from 'node:stream';

      const r = Readable.from([Buffer.from('hey'), Buffer.from('there')]);
      let total = 0;
      for await (const chunk of r) {
        total += chunk.length;
        console.log(Buffer.isBuffer(chunk), chunk.toString());
      }
      console.log('bytes:', total);
      console.log('ended:', r.readableEnded);
    `,
    hints: ['Each array element is one chunk.'],
    explanation: 'Each Buffer in the array arrives as one chunk, so the loop runs twice. After the loop finishes normally, the stream has emitted `end`, so `readableEnded` is true.',
  }),
  stepsEx({
    slug: 'worked-collect-text',
    title: 'Collecting a stream as text',
    prompt: 'Build `collectText(readable)`, which reads a whole byte stream and returns it as a UTF-8 string.',
    steps: [
      { text: 'Start with a loop that gathers chunks: `const parts = []; for await (const chunk of readable) parts.push(chunk);`',
        question: 'Why not `text += chunk.toString()` inside the loop?', options: ['A multi-byte character may be split across two chunks', 'Strings cannot be concatenated in a loop without corrupting them', 'toString is async'], answer: 0 },
      { text: 'A character like `é` is 2 bytes in UTF-8. If one chunk ends after the first byte, decoding each chunk separately produces two replacement characters. So keep the bytes and decode once at the end.',
        question: 'What joins the Buffers?', options: ['`Buffer.concat(parts)`', '`parts.join("")` on the raw chunks', '`parts.flat()`'], answer: 0 },
      { text: '`Buffer.concat(parts)` makes one Buffer with all the bytes in order. `parts.join("")` would call `toString` on each Buffer separately, which has the same split-character problem.',
        question: 'What is the last line?', options: ['`return Buffer.concat(parts).toString("utf8");`', '`return parts;`', '`return readable.read();` after the loop has ended'], answer: 0 },
      { text: 'Finished:\n\n```js\nasync function collectText(readable) {\n  const parts = [];\n  for await (const chunk of readable) parts.push(chunk);\n  return Buffer.concat(parts).toString("utf8");\n}\n```' },
    ],
    hints: ['Decode once, after all bytes are in.'],
    explanation: 'Collecting raw bytes and decoding once avoids broken characters at chunk boundaries. `Buffer.concat` keeps byte order and makes one allocation.',
  }),
  codeEx({
    slug: 'collect-buffer',
    title: 'Collect a stream into a Buffer',
    prompt: 'Export `async function collectBuffer(readable)` that reads every chunk and resolves to one Buffer with all the bytes. Chunks may be Buffers or strings (encode strings as UTF-8). An empty stream gives an empty Buffer.',
    starter: SA('collectBuffer(readable)'),
    solution: R`
      export async function collectBuffer(readable) {
        const parts = [];
        for await (const chunk of readable) parts.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8'));
        return Buffer.concat(parts);
      }
    `,
    tests: [
      t('joins Buffers and strings', R`${has('collectBuffer')}${PRE}
        const got = await mod.collectBuffer(Readable.from([Buffer.from('he'), 'llo', Buffer.from(' w')]));
        assert.ok(Buffer.isBuffer(got), 'resolve to a Buffer');
        assert.equal(got.toString(), 'hello w');`),
      t('keeps multi-byte characters intact', R`${has('collectBuffer')}${PRE}
        const bytes = Buffer.from('café');
        const got = await mod.collectBuffer(Readable.from([bytes.subarray(0, 4), bytes.subarray(4)]));
        assert.equal(got.toString(), 'café');
        assert.equal(got.length, 5);`),
      t('empty stream', R`${has('collectBuffer')}${PRE}
        const got = await mod.collectBuffer(Readable.from([]));
        assert.ok(Buffer.isBuffer(got));
        assert.equal(got.length, 0);`),
    ],
    hints: ['Use `for await` to read each chunk.', 'Normalize strings with `Buffer.from(chunk, "utf8")`, then `Buffer.concat` at the end.'],
    explanation: 'Gathering parts and concatenating once is linear in the data size. Normalizing every chunk to a Buffer means the function works for byte streams and for object-mode streams that emit strings.',
    skills: ['streams'],
  }),
  codeEx({
    slug: 'stream-from-buffer',
    title: 'Slice a Buffer into a stream',
    prompt: 'Export `streamFromBuffer(buf, chunkSize)` returning a Readable that emits `buf` as Buffer chunks of exactly `chunkSize` bytes (the last chunk may be shorter). An empty Buffer gives a stream with no chunks. Throw a `RangeError` if `chunkSize` is not a positive integer.',
    starter: S('streamFromBuffer(buf, chunkSize)', "import { Readable } from 'node:stream';"),
    solution: R`
      import { Readable } from 'node:stream';

      export function streamFromBuffer(buf, chunkSize) {
        if (!Number.isInteger(chunkSize) || chunkSize < 1) throw new RangeError('chunkSize must be a positive integer');
        function* slices() {
          for (let i = 0; i < buf.length; i += chunkSize) yield buf.subarray(i, i + chunkSize);
        }
        return Readable.from(slices());
      }
    `,
    tests: [
      t('chunks of the requested size', R`${has('streamFromBuffer')}${PRE}
        const chunks = await collect(mod.streamFromBuffer(Buffer.from('abcdefgh'), 3));
        assert.ok(chunks.every((c) => Buffer.isBuffer(c)), 'chunks must be Buffers');
        assert.deepStrictEqual(chunks.map((c) => c.toString()), ['abc', 'def', 'gh']);`),
      t('edge sizes', R`${has('streamFromBuffer')}${PRE}
        assert.deepStrictEqual((await collect(mod.streamFromBuffer(Buffer.from('ab'), 10))).map(String), ['ab']);
        assert.deepStrictEqual(await collect(mod.streamFromBuffer(Buffer.alloc(0), 4)), []);
        assert.deepStrictEqual((await collect(mod.streamFromBuffer(Buffer.from('abcd'), 2))).map(String), ['ab', 'cd']);`),
      t('rejects bad chunk sizes', R`${has('streamFromBuffer')}
        assert.throws(() => mod.streamFromBuffer(Buffer.from('a'), 0), RangeError);
        assert.throws(() => mod.streamFromBuffer(Buffer.from('a'), 1.5), RangeError);`),
    ],
    hints: ['A generator function can `yield` each slice.', '`buf.subarray(i, i + chunkSize)` clamps at the end of the Buffer.'],
    explanation: 'A generator produces slices lazily, and `Readable.from` turns it into a stream. `subarray` shares memory with the original Buffer, so no bytes are copied. Tests of upload and parser code use exactly this helper to simulate awkward chunk boundaries.',
    skills: ['streams'],
  }),
  codeEx({
    slug: 'counting-readable',
    title: 'A Readable with read()',
    prompt: 'Export `countTo(n)` returning an **object-mode** Readable built with `new Readable({ objectMode: true, read() { ... } })` (not `Readable.from`). It emits the numbers `1, 2, ..., n` and then ends. `countTo(0)` ends immediately.',
    starter: S('countTo(n)', "import { Readable } from 'node:stream';"),
    solution: R`
      import { Readable } from 'node:stream';

      export function countTo(n) {
        let next = 1;
        return new Readable({
          objectMode: true,
          read() {
            if (next > n) this.push(null);
            else this.push(next++);
          },
        });
      }
    `,
    tests: [
      t('emits 1..n', R`${has('countTo')}${PRE}
        const r = mod.countTo(5);
        assert.ok(r instanceof Readable);
        assert.equal(r.readableObjectMode, true, 'use objectMode');
        assert.deepStrictEqual(await collect(r), [1, 2, 3, 4, 5]);`),
      t('zero items', R`${has('countTo')}${PRE}
        assert.deepStrictEqual(await collect(mod.countTo(0)), []);`),
      t('large n stays correct', R`${has('countTo')}${PRE}
        const all = await collect(mod.countTo(1000));
        assert.equal(all.length, 1000);
        assert.equal(all[999], 1000);`),
    ],
    hints: ['Keep a counter in a closure.', 'Push one value per `read()` call; push `null` when the counter passes `n`.'],
    explanation: 'Node calls `read()` whenever it wants more data. Pushing one value per call is the simplest correct implementation, and `push(null)` signals the end. Object mode is required because numbers are not bytes.',
    skills: ['streams', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-sink',
    title: 'Assemble an array sink',
    prompt: 'Arrange the lines into `createSink(chunks)`, a Writable that stores every chunk in the given array.',
    lines: [
      'function createSink(chunks) {',
      '  return new Writable({',
      '    write(chunk, encoding, callback) {',
      '      chunks.push(chunk);',
      '      callback();',
      '    },',
      '  });',
      '}',
    ],
    distractors: ['      return chunk;'],
    hints: ['Store the chunk first, then tell Node you are ready for the next one.'],
    explanation: 'The `write` method stores the chunk and then calls `callback()` so Node sends the next one. Returning a value from `write` does nothing; only the callback moves the stream forward.',
  }),
  spotEx({
    slug: 'spot-missing-callback',
    title: 'The stream that stops after one chunk',
    prompt: 'Writing three chunks into this sink stores only the first one, and `finish` never fires. Click the buggy line.',
    code: R`
      function createAuditSink(entries) {
        return new Writable({
          write(chunk, encoding, callback) {
            if (chunk.length === 0) return callback();
            entries.push(chunk.toString());
            return entries.length;
          },
        });
      }
    `,
    bugLines: [6],
    hints: ['How does Node learn that a chunk has been handled?'],
    explanation: 'Line 6 returns a number instead of calling `callback()`. Node waits for the callback before delivering the next chunk, so the stream stalls after the first non-empty write and never reaches `finish`. Replace it with `callback();`.',
    skills: ['debugging', 'streams'],
  }),
  codeEx({
    slug: 'stats-sink',
    title: 'A Writable that keeps statistics',
    prompt: 'Export `createStatsSink()` returning `{ sink, stats }`. `sink` is a Writable; `stats` is an object `{ chunks, bytes, largest }` that starts at zeros and is updated on every write: number of chunks, total bytes, and the size of the largest chunk.',
    starter: S('createStatsSink()', "import { Writable } from 'node:stream';"),
    solution: R`
      import { Writable } from 'node:stream';

      export function createStatsSink() {
        const stats = { chunks: 0, bytes: 0, largest: 0 };
        const sink = new Writable({
          write(chunk, encoding, callback) {
            stats.chunks += 1;
            stats.bytes += chunk.length;
            stats.largest = Math.max(stats.largest, chunk.length);
            callback();
          },
        });
        return { sink, stats };
      }
    `,
    tests: [
      t('counts chunks and bytes through pipeline', R`${has('createStatsSink')}${PRE}
        const { sink: w, stats } = mod.createStatsSink();
        assert.deepStrictEqual(stats, { chunks: 0, bytes: 0, largest: 0 });
        await pipeline(Readable.from([Buffer.from('abc'), Buffer.from('de'), Buffer.from('fghij')]), w);
        assert.deepStrictEqual(stats, { chunks: 3, bytes: 10, largest: 5 });`),
      t('strings count as UTF-8 bytes', R`${has('createStatsSink')}${PRE}
        const { sink: w, stats } = mod.createStatsSink();
        w.write('é');
        w.end('ab');
        await once(w, 'finish');
        assert.deepStrictEqual(stats, { chunks: 2, bytes: 4, largest: 2 });`),
      t('largest is the maximum, not the last chunk', R`${has('createStatsSink')}${PRE}
        const { sink: w, stats } = mod.createStatsSink();
        const same = stats;
        await pipeline(Readable.from([Buffer.alloc(7), Buffer.alloc(2), Buffer.alloc(3)]), w);
        assert.deepStrictEqual(stats, { chunks: 3, bytes: 12, largest: 7 });
        assert.equal(stats, same, 'update the returned object in place');`),
    ],
    hints: ['Strings are converted to Buffers before `write` sees them, so `chunk.length` is a byte count.', "Mutate the same `stats` object you returned (do not replace it), and keep `largest` as the maximum seen so far, not the last chunk's size."],
    explanation: 'Because Writables decode strings into Buffers by default, `chunk.length` counts bytes, so `é` counts as 2. Returning the live `stats` object lets callers read the numbers after the stream finishes.',
    skills: ['streams'],
  }),
  codeEx({
    slug: 'take-first',
    title: 'Stop reading early',
    prompt: 'Export `async function takeFirst(readable, n)` that resolves to an array of the first `n` chunks and then stops reading, so the stream is destroyed and its source can clean up. If the stream has fewer than `n` chunks, return them all. `n = 0` reads nothing.',
    starter: SA('takeFirst(readable, n)'),
    solution: R`
      export async function takeFirst(readable, n) {
        const out = [];
        if (n <= 0) {
          readable.destroy();
          return out;
        }
        for await (const chunk of readable) {
          out.push(chunk);
          if (out.length >= n) break;
        }
        return out;
      }
    `,
    tests: [
      t('takes n from an endless source and cleans up', R`${has('takeFirst')}${PRE}
        let cleaned = false;
        let produced = 0;
        async function* endless() { try { while (true) yield ++produced; } finally { cleaned = true; } }
        const r = Readable.from(endless());
        assert.deepStrictEqual(await mod.takeFirst(r, 3), [1, 2, 3]);
        await new Promise((res) => setImmediate(res));
        assert.equal(cleaned, true, 'the generator finally block should run');
        assert.equal(r.destroyed, true);`),
      t('short streams and zero', R`${has('takeFirst')}${PRE}
        assert.deepStrictEqual(await mod.takeFirst(Readable.from(['a', 'b']), 5), ['a', 'b']);
        assert.deepStrictEqual(await mod.takeFirst(Readable.from(['a', 'b']), 0), []);`),
      t('n equal to the length, n = 1, and n = 0 destroys the stream', R`${has('takeFirst')}${PRE}
        assert.deepStrictEqual(await mod.takeFirst(Readable.from(['x', 'y', 'z']), 3), ['x', 'y', 'z']);
        assert.deepStrictEqual(await mod.takeFirst(Readable.from(['x', 'y', 'z']), 1), ['x']);
        const r0 = Readable.from(['a']);
        assert.deepStrictEqual(await mod.takeFirst(r0, 0), []);
        assert.equal(r0.destroyed, true, 'n = 0 still stops the stream');`),
    ],
    hints: ['`break` inside `for await` destroys the stream for you.', 'Check the count after pushing, so you never read one chunk too many.'],
    explanation: 'Leaving a `for await` loop early calls the iterator\'s `return()`, which destroys the Readable and runs the generator\'s `finally`. That is how a request handler stops reading a huge upload once it has seen enough, without leaking the source.',
    skills: ['streams', 'async-control-flow'],
  }),
  fillEx({
    slug: 'fill-readable-basics',
    title: 'Readable basics',
    prompt: 'Complete the code: build a stream from an array, read it with a loop, and end a custom Readable.',
    template: "const r = Readable.___(['a', 'b']);\nfor ___ (const chunk of r) console.log(chunk);\n\nconst done = new Readable({ read() { this.push(___); } });",
    blanks: [['from'], ['await'], ['null']],
    hints: ['Pushing one special value ends a stream.'],
    explanation: '`Readable.from` wraps an iterable, `for await` consumes any async iterable including streams, and `push(null)` signals the end of a custom Readable.',
  }),
  codeEx({
    slug: 'paged-source-challenge',
    title: 'Challenge: a lazy paged source',
    difficulty: 3,
    prompt: 'An API returns results one page at a time. Export `fromPages(fetchPage)` returning an object-mode Readable of **individual items**.\n\n' +
      '- `fetchPage(cursor)` is async and resolves to `{ items, next }`. Call it first with `null`, then with each `next` value until `next` is `null`.\n' +
      '- Fetch **lazily**: never request a page before the consumer has used up the previous one. A consumer that stops after 3 items must not cause extra pages to load beyond the one it was reading.\n' +
      '- Empty pages are allowed and simply skipped.\n' +
      '- If `fetchPage` rejects, the stream errors with that error.',
    starter: S('fromPages(fetchPage)', "import { Readable } from 'node:stream';"),
    solution: R`
      import { Readable } from 'node:stream';

      export function fromPages(fetchPage) {
        async function* items() {
          let cursor = null;
          do {
            const page = await fetchPage(cursor);
            for (const item of page.items) yield item;
            cursor = page.next;
          } while (cursor !== null);
        }
        return Readable.from(items(), { highWaterMark: 1 });
      }
    `,
    tests: [
      t('walks every page', R`${has('fromPages')}${PRE}
        const pages = { null: { items: [1, 2], next: 'b' }, b: { items: [], next: 'c' }, c: { items: [3], next: null } };
        const calls = [];
        const r = mod.fromPages(async (c) => { calls.push(c); return pages[String(c)]; });
        assert.deepStrictEqual(await collect(r), [1, 2, 3]);
        assert.deepStrictEqual(calls, [null, 'b', 'c']);`),
      t('is lazy when the consumer stops early', R`${has('fromPages')}${PRE}
        let fetched = 0;
        const r = mod.fromPages(async (c) => { fetched++; const n = c ?? 0; return { items: [n * 3 + 1, n * 3 + 2, n * 3 + 3], next: n + 1 }; });
        const got = [];
        for await (const item of r) { got.push(item); if (got.length === 3) break; }
        await new Promise((res) => setTimeout(res, 20));
        assert.deepStrictEqual(got, [1, 2, 3]);
        assert.ok(fetched <= 2, 'fetched ' + fetched + ' pages for 3 items');`),
      t('errors propagate', R`${has('fromPages')}${PRE}
        const r = mod.fromPages(async (c) => { if (c === null) return { items: ['x'], next: 2 }; throw new Error('page 2 failed'); });
        await assert.rejects(collect(r), /page 2 failed/);`),
    ],
    hints: ['An async generator is naturally lazy: code after a `yield` runs only when the next item is requested.', 'Loop: fetch, yield each item, move the cursor, stop at `null`.', 'Pass `{ highWaterMark: 1 }` to `Readable.from` so it does not read far ahead.'],
    explanation: 'An async generator pauses at each `yield`, so the next page is fetched only after the consumer has drained the current one. `Readable.from` adds the stream interface, turns a rejected `await` into a stream error, and a small `highWaterMark` limits read-ahead. The same shape streams database cursors or S3 listings.',
    skills: ['streams', 'pagination'],
  }),
  codeEx({
    slug: 'cursor-source',
    title: 'A source that closes its cursor',
    reviewOf: ref(M, 'readable-writable', 'paged-source-challenge'),
    prompt: 'A database driver gives you a cursor with `async next()` (resolves to the next row, or `null` when done) and `async close()`. Export `fromCursor(cursor)` returning an object-mode Readable of rows. `close()` must be called **exactly once**: when the rows run out, when the consumer stops early, or when `next()` rejects (the stream then errors with that error).',
    starter: S('fromCursor(cursor)', "import { Readable } from 'node:stream';"),
    solution: R`
      import { Readable } from 'node:stream';

      export function fromCursor(cursor) {
        async function* rows() {
          try {
            while (true) {
              const row = await cursor.next();
              if (row === null) return;
              yield row;
            }
          } finally {
            await cursor.close();
          }
        }
        return Readable.from(rows(), { highWaterMark: 1 });
      }
    `,
    tests: [
      t('reads all rows and closes once', R`${has('fromCursor')}${PRE}
        const data = [{ id: 1 }, { id: 2 }];
        let closes = 0;
        const cur = { async next() { return data.shift() ?? null; }, async close() { closes++; } };
        assert.deepStrictEqual(await collect(mod.fromCursor(cur)), [{ id: 1 }, { id: 2 }]);
        assert.equal(closes, 1);`),
      t('closes when the consumer stops early', R`${has('fromCursor')}${PRE}
        let n = 0, closes = 0;
        const cur = { async next() { return { id: ++n }; }, async close() { closes++; } };
        for await (const row of mod.fromCursor(cur)) { if (row.id === 2) break; }
        await new Promise((res) => setTimeout(res, 20));
        assert.equal(closes, 1);`),
      t('closes and errors when next() fails', R`${has('fromCursor')}${PRE}
        let closes = 0, n = 0;
        const cur = { async next() { if (++n === 2) throw new Error('connection lost'); return { id: n }; }, async close() { closes++; } };
        await assert.rejects(collect(mod.fromCursor(cur)), /connection lost/);
        assert.equal(closes, 1);`),
    ],
    hints: ['Wrap the loop of an async generator in `try { ... } finally { ... }`.', 'The `finally` block runs on normal end, on `break` by the consumer, and on errors.'],
    explanation: 'A generator\'s `finally` block runs on every exit path: normal completion, early `return()` when the consumer breaks (or the stream is destroyed), and thrown errors. Putting `close()` there guarantees exactly one cleanup, which is the resource-safety half of the lazy-source pattern.',
    skills: ['streams', 'error-handling'],
  }),
]);

// ---------- Lesson 2: Backpressure and pipeline ----------

const backpressure = lesson('backpressure', 'Backpressure and pipeline()', `
## When the producer is faster

A Writable has an internal buffer. \`highWaterMark\` (16 KiB by default for byte streams, 16 objects in object mode) is the level at which it asks you to slow down. **\`write()\` returns \`false\` once the buffered amount reaches the highWaterMark.** That is a request, not an error: the chunk was accepted, but you should stop writing until the stream emits \`'drain'\`.

If you ignore the signal, nothing breaks right away. Memory just grows. Pipe a fast in-memory source into a slow network socket and the whole response ends up buffered in RAM. Backpressure is the handshake that prevents it.

### Worked example: writing with backpressure

\`\`\`js
import { once } from 'node:events';

async function writeAll(writable, chunks) {
  for (const chunk of chunks) {
    if (!writable.write(chunk)) await once(writable, 'drain');
  }
  writable.end();
  await once(writable, 'finish');
}
\`\`\`

Line by line: write a chunk; if \`write\` returned \`false\`, wait for \`'drain'\` before writing the next one. After the last chunk, \`end()\` says "no more data", and \`'finish'\` fires when everything has been processed. The buffer never holds much more than one highWaterMark.

### pipeline() does this for you

\`\`\`js
import { pipeline } from 'node:stream/promises';
await pipeline(source, transform, destination);
\`\`\`

\`pipeline\` connects the streams, respects backpressure, waits until the destination finishes, and, most importantly, **destroys every stream and rejects if any of them fails**. The older \`source.pipe(dest)\` handles backpressure but does not forward errors: if the source fails, the destination is left open and a promise waiting for \`'finish'\` waits forever.

On the readable side, \`push()\` returns \`false\` when the readable buffer is full. A custom \`read()\` should stop pushing and wait for Node to call \`read()\` again.

### Common mistakes

- Treating \`write() === false\` as a failure and dropping the chunk. The chunk was accepted.
- Writing in a tight loop and never checking the return value.
- Using \`.pipe()\` without error handling, which leaks streams when something fails.
- Waiting for \`'end'\` on a Writable. Writables emit \`'finish'\`; Readables emit \`'end'\`.
`, [
  quiz({
    slug: 'quiz-write-false',
    prompt: 'A call to `writable.write(chunk)` returns `false`. What should the producer do?',
    options: ['Stop writing and wait for the `drain` event before writing more', 'Write the same chunk again', 'Call `end()` because the stream failed', 'Nothing; the return value is informational and safe to ignore entirely'],
    answer: 0,
    hints: ['Was the chunk accepted?'],
    explanation: '`false` means the internal buffer reached its highWaterMark. The chunk was still accepted, so writing it again would duplicate data. Wait for `drain`, then continue.',
  }),
  outputEx({
    slug: 'output-high-water-mark',
    title: 'Watching write() return false',
    code: R`
      import { Writable } from 'node:stream';

      const slow = new Writable({
        highWaterMark: 4,
        write(chunk, encoding, callback) { setTimeout(callback, 5); },
      });
      console.log(slow.write('ab'), slow.writableLength);
      console.log(slow.write('cd'), slow.writableLength);
      console.log(slow.write('e'), slow.writableLength);
      slow.on('drain', () => console.log('drain', slow.writableLength));
    `,
    hints: ['`write` returns whether the buffered byte count is still below the highWaterMark.'],
    explanation: 'The first write leaves 2 bytes pending, which is below 4. The second brings the total to 4, which reaches the highWaterMark, so it returns `false`. The third still gets buffered (5 bytes) and also returns `false`. Once the slow consumer has processed everything, `drain` fires with an empty buffer.',
  }),
  flashcard({
    slug: 'card-high-water-mark',
    front: 'What does `highWaterMark` control on a Writable stream?',
    back: 'The buffer level at which `write()` starts returning `false`. It is a threshold, not a hard limit: data past it is still accepted, but the producer is asked to pause until `drain`.',
    explanation: 'Thinking of highWaterMark as a cap leads to dropped data. It is a signal level for cooperative flow control.',
  }),
  stepsEx({
    slug: 'worked-write-all',
    title: 'Writing with backpressure',
    prompt: 'Build `writeAll(writable, chunks)` that never lets the buffer grow without bound.',
    steps: [
      { text: 'Naive version: `for (const c of chunks) writable.write(c); writable.end();`. With 100,000 chunks and a slow consumer, every chunk sits in memory at once.',
        question: 'Which value tells you to pause?', options: ['The boolean returned by `write()`', 'The chunk length', '`writable.destroyed`'], answer: 0 },
      { text: 'Check it: `if (!writable.write(c)) ...`. When it is `false`, the buffer reached the highWaterMark.',
        question: 'What do you wait for?', options: ["`await once(writable, 'drain')`", "`await once(writable, 'finish')`", "`await once(writable, 'end')`"], answer: 0 },
      { text: "`once` from `node:events` returns a promise for the next `'drain'`. Inside an async function the loop pauses there, so at most about one highWaterMark of data is buffered.",
        question: 'After the loop, how do you know all data was handled?', options: ["Call `end()`, then `await once(writable, 'finish')`", 'Return immediately', "Wait for `'drain'` once more, then return without ending"], answer: 0 },
      { text: "Finished:\n\n```js\nasync function writeAll(writable, chunks) {\n  for (const c of chunks) {\n    if (!writable.write(c)) await once(writable, 'drain');\n  }\n  writable.end();\n  await once(writable, 'finish');\n}\n```" },
    ],
    hints: ['Pause on false, resume on drain, finish on finish.'],
    explanation: 'The loop writes while the stream has room and waits for `drain` when it does not. `end()` plus `finish` confirms the consumer processed the last chunk, not just that you handed it over.',
    skills: ['streams', 'async-control-flow'],
  }),
  fnEx({
    slug: 'simulate-write-results',
    title: 'Predict write() return values',
    prompt: 'Model a Writable whose consumer is stuck (nothing is ever processed). Export `writeResults(highWaterMark, sizes)` returning the boolean each `write()` would return for chunks of the given byte sizes. Each write adds its size to the buffer and returns `true` only if the new total is still **below** the highWaterMark.',
    fn: 'writeResults',
    cases: [
      { args: [16, [5, 5, 5, 5]], expect: [true, true, true, false] },
      { args: [4, [2, 2, 1]], expect: [true, false, false] },
      { args: [10, [20]], expect: [false] },
      { args: [10, []], expect: [] },
      { args: [3, [1, 1, 0]], expect: [true, true, true] },
    ],
    starter: S('writeResults(highWaterMark, sizes)'),
    solution: R`
      export function writeResults(highWaterMark, sizes) {
        let buffered = 0;
        return sizes.map((size) => {
          buffered += size;
          return buffered < highWaterMark;
        });
      }
    `,
    hints: ['Keep a running total.', 'Compare with `<`, not `<=`.'],
    explanation: 'Node accepts every chunk, adds it to the buffered length, and returns whether that length is still under the highWaterMark. Exactly reaching it already returns `false`, as the `[4, [2, 2, 1]]` case shows.',
    skills: ['streams'],
  }),
  codeEx({
    slug: 'write-all',
    title: 'writeAll with drain',
    prompt: 'Export `async function writeAll(writable, chunks)` that writes every chunk in order, waits for `drain` whenever `write()` returns `false`, then ends the stream and resolves after `finish`. The tests use a slow Writable and check that you never write while it is asking you to wait.',
    starter: SA('writeAll(writable, chunks)', "import { once } from 'node:events';"),
    solution: R`
      import { once } from 'node:events';

      export async function writeAll(writable, chunks) {
        for (const chunk of chunks) {
          if (!writable.write(chunk)) await once(writable, 'drain');
        }
        writable.end();
        await once(writable, 'finish');
      }
    `,
    tests: [
      t('respects backpressure', R`${has('writeAll')}${PRE}
        const w = sink({ highWaterMark: 4, delay: 2 });
        const realWrite = w.write.bind(w);
        let violations = 0;
        w.write = (c, ...rest) => { if (w.writableNeedDrain) violations++; return realWrite(c, ...rest); };
        const chunks = ['ab', 'cd', 'ef', 'gh', 'ij', 'kl', 'mn'];
        await mod.writeAll(w, chunks);
        assert.equal(violations, 0, 'wrote while the stream needed drain');
        assert.equal(Buffer.concat(w.chunks).toString(), chunks.join(''));
        assert.equal(w.writableFinished, true);`),
      t('empty input still finishes', R`${has('writeAll')}${PRE}
        const w = sink();
        await mod.writeAll(w, []);
        assert.equal(w.writableFinished, true);`),
      t('each chunk is its own write, in order', R`${has('writeAll')}${PRE}
        const w = sink({ highWaterMark: 1, delay: 1 });
        const realWrite = w.write.bind(w);
        let violations = 0;
        w.write = (c, ...rest) => { if (w.writableNeedDrain) violations++; return realWrite(c, ...rest); };
        await mod.writeAll(w, [Buffer.from('a'), Buffer.from('bc'), Buffer.from('d')]);
        assert.equal(violations, 0);
        assert.deepStrictEqual(w.chunks.map(String), ['a', 'bc', 'd']);
        assert.equal(w.writableFinished, true);`),
    ],
    hints: ["`once(writable, 'drain')` returns a promise.", 'Do not forget `end()` and waiting for `finish`.'],
    explanation: 'Checking the return value of `write` and awaiting `drain` keeps the buffer bounded. `writableNeedDrain` is Node\'s own flag for "write returned false and drain has not happened yet", which is exactly what the test watches.',
    skills: ['streams', 'async-control-flow'],
  }),
  codeEx({
    slug: 'polite-source',
    title: 'A Readable that respects push()',
    prompt: 'Export `createNumberSource(n)` returning an object-mode Readable with `highWaterMark: 2` that emits `1..n`. Inside `read()`, keep pushing values while `push()` returns `true`, and stop as soon as it returns `false` (Node will call `read()` again later). End the stream after `n`.',
    starter: S('createNumberSource(n)', "import { Readable } from 'node:stream';"),
    solution: R`
      import { Readable } from 'node:stream';

      export function createNumberSource(n) {
        let next = 1;
        return new Readable({
          objectMode: true,
          highWaterMark: 2,
          read() {
            while (next <= n) {
              if (!this.push(next++)) return;
            }
            this.push(null);
          },
        });
      }
    `,
    tests: [
      t('buffers at most the highWaterMark before anyone reads', R`${has('createNumberSource')}${PRE}
        const r = mod.createNumberSource(100);
        assert.equal(r.readableHighWaterMark, 2);
        r.pause();
        r.read(0);
        await new Promise((res) => setImmediate(res));
        assert.ok(r.readableLength <= 2, 'buffered ' + r.readableLength + ' items without a consumer');
        const all = await collect(r);
        assert.equal(all.length, 100);
        assert.equal(all[99], 100);`),
      t('small and empty sources', R`${has('createNumberSource')}${PRE}
        assert.deepStrictEqual(await collect(mod.createNumberSource(3)), [1, 2, 3]);
        assert.deepStrictEqual(await collect(mod.createNumberSource(0)), []);`),
      t('emits numbers 1..n in object mode', R`${has('createNumberSource')}${PRE}
        const r = mod.createNumberSource(7);
        assert.equal(r.readableObjectMode, true);
        assert.equal(r.readableHighWaterMark, 2);
        assert.deepStrictEqual(await collect(r), [1, 2, 3, 4, 5, 6, 7]);
        assert.deepStrictEqual(await collect(mod.createNumberSource(1)), [1]);`),
    ],
    hints: ['Loop with `while (next <= n)` and `return` when `push` gives `false`.', 'Push `null` only after the loop has emitted the last value.'],
    explanation: '`push()` returning `false` is the readable side of backpressure: the buffer reached its highWaterMark. Returning from `read()` there means the source produces only what the consumer can take. A source that pushes all 100 values at once defeats the point of streaming.',
    skills: ['streams'],
  }),
  spotEx({
    slug: 'spot-pipe-hang',
    title: 'The upload that hangs forever',
    prompt: 'When the incoming upload stream errors halfway (the client disconnects), `saveUpload` never resolves or rejects, and the request hangs. Click the line that causes it.',
    code: R`
      import { once } from 'node:events';

      async function saveUpload(upload, store) {
        const dest = store.createWriteStream();
        upload.pipe(dest);
        await once(dest, 'finish');
        return dest.bytesWritten;
      }
    `,
    bugLines: [5],
    hints: ['Which way of connecting streams forwards errors?'],
    explanation: 'Line 5 uses `.pipe()`, which does not forward the source\'s error to the destination. `dest` never finishes and never errors, so the `once` on line 6 waits forever. The bug is caused on line 5 even though it surfaces on line 6. Use `await pipeline(upload, dest)`, which destroys both streams and rejects on failure.',
    skills: ['debugging', 'streams'],
  }),
  parsonsEx({
    slug: 'parsons-safe-copy',
    title: 'Copy with pipeline and a result',
    prompt: 'Arrange the lines into `safeCopy(source, dest)`, which resolves to `{ ok: true }` or `{ ok: false, error }` and never throws.',
    lines: [
      'async function safeCopy(source, dest) {',
      '  try {',
      '    await pipeline(source, dest);',
      '    return { ok: true };',
      '  } catch (err) {',
      '    return { ok: false, error: err.message };',
      '  }',
      '}',
    ],
    distractors: ['    source.pipe(dest);'],
    hints: ['Only one of the two ways to connect streams rejects when a stream fails.'],
    explanation: '`await pipeline(...)` either resolves after the destination finishes or rejects with the first error, which the `catch` turns into a result object. The `.pipe()` distractor neither waits nor reports errors.',
    skills: ['streams', 'error-handling'],
  }),
  codeEx({
    slug: 'pipe-and-count',
    title: 'pipeline with a counting stage',
    prompt: 'Export `async function pipeAndCount(source, dest)` that copies `source` into `dest` with `pipeline` from `node:stream/promises`, passing the data through a `PassThrough` (or Transform) in the middle that counts bytes. Resolve to the byte count. If any stream fails, reject with that error, and both `source` and `dest` must end up destroyed.',
    starter: SA('pipeAndCount(source, dest)', "import { PassThrough } from 'node:stream';\nimport { pipeline } from 'node:stream/promises';"),
    solution: R`
      import { PassThrough } from 'node:stream';
      import { pipeline } from 'node:stream/promises';

      export async function pipeAndCount(source, dest) {
        let bytes = 0;
        const counter = new PassThrough();
        counter.on('data', (chunk) => { bytes += chunk.length; });
        await pipeline(source, counter, dest);
        return bytes;
      }
    `,
    tests: [
      t('counts the bytes that reached dest', R`${has('pipeAndCount')}${PRE}
        const w = sink();
        const n = await mod.pipeAndCount(Readable.from([Buffer.from('hello'), Buffer.from(' world')]), w);
        assert.equal(n, 11);
        assert.equal(Buffer.concat(w.chunks).toString(), 'hello world');`),
      t('rejects and destroys on source failure', R`${has('pipeAndCount')}${PRE}
        async function* failing() { yield Buffer.from('abc'); throw new Error('client aborted'); }
        const src = Readable.from(failing());
        const w = sink();
        await assert.rejects(mod.pipeAndCount(src, w), /client aborted/);
        assert.equal(w.destroyed, true, 'dest should be destroyed');
        assert.equal(src.destroyed, true);`),
      t('rejects on dest failure', R`${has('pipeAndCount')}${PRE}
        const bad = new Writable({ write(c, e, cb) { cb(new Error('disk full')); } });
        await assert.rejects(mod.pipeAndCount(Readable.from([Buffer.from('x')]), bad), /disk full/);`),
    ],
    hints: ['A `data` listener on a PassThrough sees every chunk on its way through.', 'Let `pipeline` handle errors and cleanup.'],
    explanation: 'The PassThrough is a transparent middle stage; listening for `data` on it counts bytes without changing them. `pipeline` destroys every stream when one fails and rejects with that error, so you get correct cleanup without writing any error handlers yourself.',
    skills: ['streams', 'error-handling'],
  }),
  matchEx({
    slug: 'match-stream-events',
    title: 'Stream events',
    prompt: 'Match each event with when it fires.',
    pairs: [
      ['`drain` (Writable)', 'the buffer emptied after write() returned false'],
      ['`finish` (Writable)', 'end() was called and every chunk was processed'],
      ['`end` (Readable)', 'the last chunk has been consumed'],
      ['`close`', 'the stream and its resources are released'],
      ['`error`', 'something failed and the stream is being destroyed'],
    ],
    hints: ['Writables finish; Readables end.'],
    explanation: 'Waiting on the wrong event is a classic hang: a Writable never emits `end`. `pipeline` hides most of this, but you need these events when writing by hand.',
    skills: ['streams', 'event-driven'],
  }),
  fillEx({
    slug: 'fill-pipeline',
    title: 'Import and await pipeline',
    prompt: 'Complete the code to copy a stream with full error handling.',
    template: "import { pipeline } from 'node:stream/___';\n\nawait ___(source, gzip, destination);\n// a failure in any stage ___ the promise",
    blanks: [['promises'], ['pipeline'], ['rejects']],
    hints: ['The promise version lives in a sub-path.'],
    explanation: '`node:stream/promises` exports a promise-returning `pipeline`. Awaiting it waits for the destination to finish and rejects with the first error from any stage.',
  }),
  codeEx({
    slug: 'collect-limited',
    title: 'Collect with a size limit',
    prompt: 'Export `async function collectLimited(readable, maxBytes)` that collects a byte stream into one Buffer. As soon as the total would exceed `maxBytes`, destroy the readable and throw `Error("payload too large")` without reading further. Exactly `maxBytes` is allowed.',
    starter: SA('collectLimited(readable, maxBytes)'),
    solution: R`
      export async function collectLimited(readable, maxBytes) {
        const parts = [];
        let total = 0;
        for await (const chunk of readable) {
          total += chunk.length;
          if (total > maxBytes) {
            readable.destroy();
            throw new Error('payload too large');
          }
          parts.push(chunk);
        }
        return Buffer.concat(parts);
      }
    `,
    tests: [
      t('under and at the limit', R`${has('collectLimited')}${PRE}
        assert.equal((await mod.collectLimited(Readable.from([Buffer.from('abc'), Buffer.from('de')]), 5)).toString(), 'abcde');
        assert.equal((await mod.collectLimited(Readable.from([Buffer.from('ab')]), 10)).toString(), 'ab');`),
      t('stops reading once over', R`${has('collectLimited')}${PRE}
        let produced = 0, cleaned = false;
        async function* big() { try { while (true) { produced++; yield Buffer.alloc(4); } } finally { cleaned = true; } }
        const r = Readable.from(big());
        await assert.rejects(mod.collectLimited(r, 10), /payload too large/);
        await new Promise((res) => setImmediate(res));
        assert.ok(produced <= 4, 'read ' + produced + ' chunks');
        assert.equal(cleaned, true);
        assert.equal(r.destroyed, true);`),
      t('the limit counts bytes, and the result is a Buffer', R`${has('collectLimited')}${PRE}
        const ok = await mod.collectLimited(Readable.from([Buffer.from('é'), Buffer.from('ab')]), 4);
        assert.ok(Buffer.isBuffer(ok));
        assert.equal(ok.toString(), 'éab');
        await assert.rejects(mod.collectLimited(Readable.from([Buffer.from('é'), Buffer.from('ab')]), 3), /payload too large/);
        assert.equal((await mod.collectLimited(Readable.from([]), 0)).length, 0);`),
    ],
    hints: ['Track a running total and check it on every chunk.', 'Throwing inside `for await` also destroys the stream, but calling `destroy()` makes the intent explicit.'],
    explanation: 'Checking the running total per chunk means a 10 GB upload is rejected after the first few kilobytes, not after it has filled memory. Destroying the source tells the producer to stop sending.',
    skills: ['streams', 'crud-validation'],
  }),
  codeEx({
    slug: 'tee-challenge',
    title: 'Challenge: write to two destinations',
    difficulty: 3,
    prompt: 'You must store an upload and also send it to a virus scanner, reading the source only once. Export `async function tee(source, a, b)`:\n\n' +
      '- Read `source` with `for await` and write each chunk to **both** Writables `a` and `b`.\n' +
      '- Respect backpressure on both: if either `write()` returned `false`, wait until **that** stream drains before reading the next chunk (wait for both if both returned false).\n' +
      '- After the source ends, end both and resolve when **both** have emitted `finish`.\n' +
      '- If the source errors, destroy `a` and `b` with that error and reject with it.',
    starter: SA('tee(source, a, b)', "import { once } from 'node:events';"),
    solution: R`
      import { once } from 'node:events';

      export async function tee(source, a, b) {
        try {
          for await (const chunk of source) {
            const waits = [];
            if (!a.write(chunk)) waits.push(once(a, 'drain'));
            if (!b.write(chunk)) waits.push(once(b, 'drain'));
            if (waits.length) await Promise.all(waits);
          }
        } catch (err) {
          a.destroy(err);
          b.destroy(err);
          throw err;
        }
        a.end();
        b.end();
        await Promise.all([once(a, 'finish'), once(b, 'finish')]);
      }
    `,
    tests: [
      t('both get every byte, backpressure respected', R`${has('tee')}${PRE}
        const fast = sink();
        const slow = sink({ highWaterMark: 3, delay: 2 });
        let violations = 0;
        for (const w of [fast, slow]) { const real = w.write.bind(w); w.write = (c, ...r) => { if (w.writableNeedDrain) violations++; return real(c, ...r); }; }
        const parts = ['ab', 'cd', 'ef', 'gh', 'ij'];
        await mod.tee(Readable.from(parts.map((p) => Buffer.from(p))), fast, slow);
        assert.equal(violations, 0, 'wrote to a stream that needed drain');
        assert.equal(Buffer.concat(fast.chunks).toString(), 'abcdefghij');
        assert.equal(Buffer.concat(slow.chunks).toString(), 'abcdefghij');
        assert.ok(fast.writableFinished && slow.writableFinished);`),
      t('source error destroys both', R`${has('tee')}${PRE}
        async function* failing() { yield Buffer.from('x'); throw new Error('reset by peer'); }
        const a = sink(), b = sink();
        a.on('error', () => {}); b.on('error', () => {});
        await assert.rejects(mod.tee(Readable.from(failing()), a, b), /reset by peer/);
        assert.ok(a.destroyed && b.destroyed);`),
      t('a slow first destination is waited for and finished', R`${has('tee')}${PRE}
        const slow = sink({ highWaterMark: 1, delay: 3 });
        const fast = sink();
        let violations = 0;
        const real = slow.write.bind(slow);
        slow.write = (c, ...r) => { if (slow.writableNeedDrain) violations++; return real(c, ...r); };
        await mod.tee(Readable.from(['w', 'x', 'y', 'z'].map((s) => Buffer.from(s))), slow, fast);
        assert.equal(violations, 0, 'wrote to a that needed drain');
        assert.equal(slow.writableFinished, true, 'resolve only after both finish');
        assert.equal(Buffer.concat(slow.chunks).toString(), 'wxyz');
        assert.equal(Buffer.concat(fast.chunks).toString(), 'wxyz');`),
    ],
    hints: ['Collect a drain promise for each stream whose write returned `false`, then `Promise.all` them.', 'Wrap the read loop in try/catch to destroy both destinations on failure.', 'Finish with `Promise.all` of two `once(..., "finish")` promises.'],
    explanation: 'A tee runs at the speed of the slowest destination: the next chunk is read only after every stream that asked for a pause has drained. Waiting only on one stream would let the other buffer without limit. Destroying both on a source error prevents half-written files and a scanner waiting forever.',
    skills: ['streams', 'async-control-flow'],
  }),
  codeEx({
    slug: 'concat-sources',
    title: 'Concatenate several sources',
    reviewOf: ref(M, 'backpressure', 'tee-challenge'),
    prompt: 'Export `async function concatInto(sources, dest)` that writes every chunk of each Readable in `sources`, one source after another, into `dest`. Respect backpressure (wait for `drain` when `write()` returns `false`). After the last source, end `dest` and resolve after `finish`. If any source errors, destroy `dest` with that error, destroy the sources that were not read yet, and reject.',
    starter: SA('concatInto(sources, dest)', "import { once } from 'node:events';"),
    solution: R`
      import { once } from 'node:events';

      export async function concatInto(sources, dest) {
        for (let i = 0; i < sources.length; i++) {
          try {
            for await (const chunk of sources[i]) {
              if (!dest.write(chunk)) await once(dest, 'drain');
            }
          } catch (err) {
            dest.destroy(err);
            for (const rest of sources.slice(i + 1)) rest.destroy();
            throw err;
          }
        }
        dest.end();
        await once(dest, 'finish');
      }
    `,
    tests: [
      t('joins in order with backpressure', R`${has('concatInto')}${PRE}
        const w = sink({ highWaterMark: 2, delay: 1 });
        let violations = 0;
        const real = w.write.bind(w);
        w.write = (c, ...r) => { if (w.writableNeedDrain) violations++; return real(c, ...r); };
        const srcs = [Readable.from([Buffer.from('ab'), Buffer.from('c')]), Readable.from([]), Readable.from([Buffer.from('de')])];
        await mod.concatInto(srcs, w);
        assert.equal(violations, 0);
        assert.equal(Buffer.concat(w.chunks).toString(), 'abcde');`),
      t('error cleans up the rest', R`${has('concatInto')}${PRE}
        async function* failing() { yield Buffer.from('a'); throw new Error('part 1 broke'); }
        const later = Readable.from([Buffer.from('z')]);
        const w = sink();
        w.on('error', () => {});
        await assert.rejects(mod.concatInto([Readable.from(failing()), later], w), /part 1 broke/);
        assert.ok(w.destroyed);
        assert.ok(later.destroyed, 'unread sources should be destroyed');`),
      t('sources are read one after another, never interleaved', R`${has('concatInto')}${PRE}
        async function* gen(tag) { for (let i = 0; i < 3; i++) { await null; yield Buffer.from(tag + i); } }
        const w = sink();
        await mod.concatInto([Readable.from(gen('a')), Readable.from(gen('b'))], w);
        assert.equal(Buffer.concat(w.chunks).toString(), 'a0a1a2b0b1b2');
        const empty = sink();
        await mod.concatInto([], empty);
        assert.equal(empty.writableFinished, true);`),
    ],
    hints: ['An outer loop over sources, an inner `for await` over chunks.', 'The index tells you which sources were never read.'],
    explanation: 'Same backpressure rule as the tee, applied in the other direction: many sources into one destination. Cleaning up unread sources matters when they hold resources such as open sockets or file handles.',
    skills: ['streams', 'error-handling'],
  }),
]);

export default module_(M, 'Streams & Backpressure', [readableWritable, backpressure]);
