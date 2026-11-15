import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { R } from './_fs.mjs';

// Practice Lab: the whole Files, Uploads & Streams course, practiced through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course. **Answer it in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice; rereading notes feels productive but builds much weaker memories.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or it was wrong. The card comes back soon.
- **Got it**: you produced it with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why must a streaming line splitter have a \`flush\` method?*

1. Commit to an answer first, for example: "because the last piece of text is held back in \`partial\`."
2. Flip and compare. The back adds the consequence: without \`flush\`, input that does not end with a newline loses its last line.
3. You had the mechanism but not the symptom. That is still **Got it**, but next time say the symptom too, because the symptom is what you will see in a bug report.

### Common mistakes

- Flipping immediately. With no committed answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Rushing the deck. Ten honest cards beat forty skimmed ones.
`, [
  flashcard({ slug: 'card-break-destroys', front: 'What happens to a Readable when you `break` out of a `for await` loop over it?', back: 'The loop calls the iterator\'s `return()`, which destroys the stream. A generator source runs its `finally` block, so resources such as cursors get closed.', explanation: 'That is why `for await` with an early exit is a safe way to read only the first part of a large stream.', skills: ['streams'] }),
  flashcard({ slug: 'card-write-false', front: 'What does `writable.write(chunk) === false` mean, and what should you do?', back: 'The buffer reached its highWaterMark. The chunk **was** accepted. Stop writing and wait for the `drain` event before writing more.', explanation: 'Treating `false` as a failure leads to duplicated or dropped data; ignoring it leads to unbounded memory use.', skills: ['streams'] }),
  flashcard({ slug: 'card-pipeline-vs-pipe', front: 'Why prefer `pipeline()` from `node:stream/promises` over `a.pipe(b)`?', back: '`pipeline` forwards errors, destroys every stream when one fails, and returns a promise that settles when the destination finishes. `.pipe()` handles backpressure but leaves other streams open on error.', explanation: 'A source error with `.pipe()` typically leaves a request hanging forever, waiting for a `finish` that never comes.', skills: ['streams', 'error-handling'] }),
  flashcard({ slug: 'card-flush', front: 'What is a Transform\'s `flush(callback)` for?', back: 'It runs once after the last chunk, before the readable side ends. Use it to emit data you were holding back, such as a final partial line or the last batch.', explanation: 'Every stateful transform in this course (line splitter, CSV parser, batcher, hasher) needs a `flush`.', skills: ['streams'] }),
  flashcard({ slug: 'card-pending-quote', front: 'Why does a streaming CSV parser need a `pendingQuote` flag instead of peeking at the next character?', back: 'A quote inside a quoted field means either "escaped quote" (`""`) or "end of field", and the deciding character may arrive in the **next** chunk. The flag carries that decision across the boundary.', explanation: 'Peeking with `str[i + 1]` works for whole lines but breaks whenever a chunk ends between the two quotes.' }),
  flashcard({ slug: 'card-multipart-crlf', front: 'In multipart/form-data, why does the parser search for `\\r\\n--boundary` rather than `--boundary`?', back: 'The `\\r\\n` before each delimiter belongs to the delimiter, not the content. Searching for `--boundary` alone would leave two extra bytes at the end of every part.', explanation: 'Off-by-two file sizes and broken checksums are the symptom of getting this wrong.' }),
  flashcard({ slug: 'card-magic-bytes-trust', front: 'Which of filename, Content-Type, and file bytes should decide an upload\'s type?', back: 'The **bytes**, checked against known signatures (magic bytes) and an allowlist. The filename and Content-Type are client claims, useful only for consistency checks.', explanation: 'A PHP script renamed to `cat.png` and labeled `image/png` still starts with `<?php`.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-cas-refcount', front: 'In content-addressed storage, when can a blob be deleted?', back: 'Only when no path (metadata record) references it any more. Deduplication means one blob can back many files, so deletes decrement a reference count and garbage collection removes blobs at zero.', explanation: 'Deleting the blob on the first path delete would destroy other users\' identical files.' }),
  flashcard({ slug: 'card-range-inclusive', front: 'HTTP range `bytes=0-499`: how many bytes is that, and how do you slice it from a Buffer?', back: '500 bytes, because HTTP range ends are **inclusive**. Slice with `buf.subarray(0, 500)`, that is `subarray(start, end + 1)`, because `subarray` excludes its end.', explanation: 'Mixing the two conventions drops the last byte while Content-Length still promises it.', skills: ['http-semantics'] }),
  flashcard({ slug: 'card-gif-endian', front: 'GIF stores its width at offset 6. Which Buffer method reads it?', back: '`buf.readUInt16LE(6)`. GIF is little-endian; reading big-endian turns a width of 10 into 2560.', explanation: 'PNG and JPEG are big-endian, GIF and BMP little-endian. The spec decides, not habit.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled, and you put them in order. It isolates **program structure**: what has to happen first, what belongs inside a loop or callback, and where values are returned. In stream code, order often decides correctness: count bytes before passing a chunk on, call the callback after pushing, digest only after the last update.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: a \`transform\` method that uppercases text. Scrambled:

\`\`\`js
    callback();
  transform(chunk, encoding, callback) {
    this.push(decoder.write(chunk).toUpperCase());
  },
\`\`\`

Distractor: \`    this.push(chunk.toString().toUpperCase());\`

Reasoning: the method header comes first and the closing \`},\` last. Inside, the push must happen before \`callback()\`, because calling back tells Node you are done with this chunk. The distractor decodes each chunk on its own, which breaks characters that are split across chunks; the decoder version holds partial bytes back.

### Common mistakes

- Ignoring indentation, which shows nesting.
- Calling \`callback()\` before the work for that chunk is done.
- Choosing a distractor that works on small test input but fails on real chunked data.
`, [
  parsonsEx({
    slug: 'parsons-collect-buffer',
    title: 'Collect a stream',
    prompt: 'Arrange the lines into `collectBuffer(readable)`, which returns all bytes of a stream as one Buffer.',
    lines: [
      'async function collectBuffer(readable) {',
      '  const parts = [];',
      '  for await (const chunk of readable) {',
      '    parts.push(chunk);',
      '  }',
      '  return Buffer.concat(parts);',
      '}',
    ],
    distractors: ["    parts.push(chunk.toString('utf8'));"],
    hints: ['Keep bytes as bytes until the very end.'],
    explanation: 'Chunks are collected as Buffers and joined once with `Buffer.concat`. The distractor decodes each chunk separately, which corrupts binary data and splits multi-byte characters.',
    skills: ['streams'],
  }),
  parsonsEx({
    slug: 'parsons-write-all',
    title: 'Write with backpressure',
    prompt: 'Arrange the lines into `writeAll(writable, chunks)`, which respects backpressure and resolves after everything is processed.',
    lines: [
      'async function writeAll(writable, chunks) {',
      '  for (const chunk of chunks) {',
      "    if (!writable.write(chunk)) await once(writable, 'drain');",
      '  }',
      '  writable.end();',
      "  await once(writable, 'finish');",
      '}',
    ],
    distractors: ['    if (!writable.write(chunk)) writable.write(chunk);', "  await once(writable, 'end');"],
    hints: ['Pause on false; Writables emit `finish`, not `end`.'],
    explanation: 'Each write that returns `false` waits for `drain`. After the loop, `end()` closes the writable side and `finish` confirms the last chunk was processed. The distractors write a chunk twice and wait for an event a Writable never emits.',
    skills: ['streams', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-size-limiter',
    title: 'A size-limiting transform',
    prompt: 'Arrange the lines into the `transform` method of a size limiter that fails as soon as more than `maxBytes` have arrived.',
    lines: [
      'transform(chunk, encoding, callback) {',
      '  total += chunk.length;',
      '  if (total > maxBytes) {',
      "    return callback(new Error('file too large'));",
      '  }',
      '  callback(null, chunk);',
      '},',
    ],
    distractors: ['  this.push(chunk);'],
    hints: ['Count first, decide second, pass on last.'],
    explanation: 'The count is updated before the check, and the chunk is passed on only when the total is still within the limit. Pushing the chunk before checking (the distractor) would leak the over-limit chunk into storage.',
    skills: ['streams', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-hasher',
    title: 'A hashing pass-through',
    prompt: 'Arrange the lines into a Transform that hashes data as it flows through and records the digest at the end.',
    lines: [
      'const stream = new Transform({',
      '  transform(chunk, encoding, callback) {',
      '    hash.update(chunk);',
      '    callback(null, chunk);',
      '  },',
      '  flush(callback) {',
      "    stream.digest = hash.digest('hex');",
      '    callback();',
      '  },',
      '});',
    ],
    distractors: ["    stream.digest = hash.update(chunk).digest('hex');"],
    hints: ['A hash can be finalized only once.'],
    explanation: 'Each chunk updates the hash and passes through unchanged; the digest is computed once in `flush`. The distractor finalizes the hash on the first chunk, so the second chunk throws `ERR_CRYPTO_HASH_FINALIZED`.',
    skills: ['streams'],
  }),
  parsonsEx({
    slug: 'parsons-gc',
    title: 'Garbage-collect unreferenced blobs',
    prompt: 'Arrange the lines into `gc(blobs, counts)`, which deletes blobs with a reference count of 0 and returns their keys.',
    lines: [
      'function gc(blobs, counts) {',
      '  const removed = [];',
      '  for (const [key, n] of counts) {',
      '    if (n > 0) continue;',
      '    blobs.delete(key);',
      '    counts.delete(key);',
      '    removed.push(key);',
      '  }',
      '  return removed;',
      '}',
    ],
    hints: ['Skip referenced blobs before deleting anything.'],
    explanation: 'The guard skips every blob that is still referenced, so only zero-count blobs reach the deletes. Removing the key from both Maps keeps the store consistent, and the list of removed keys is returned for logging.',
  }),
  parsonsEx({
    slug: 'parsons-gif-size',
    title: 'Read GIF dimensions',
    prompt: 'Arrange the lines into `gifSize(buf)`.',
    lines: [
      'function gifSize(buf) {',
      '  if (buf.length < 10) return null;',
      "  const head = buf.toString('latin1', 0, 6);",
      "  if (head !== 'GIF87a' && head !== 'GIF89a') return null;",
      '  return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };',
      '}',
    ],
    distractors: ['  return { width: buf.readUInt16BE(6), height: buf.readUInt16BE(8) };'],
    hints: ['Length first, signature second, reads last.', 'GIF is little-endian.'],
    explanation: 'The length guard makes every later read safe, the signature check confirms the format, and the dimensions are read little-endian. The big-endian distractor multiplies small sizes by 256.',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. Each blank is one decision: an event name, an option, a status code, a Buffer method. They sit between reading code and writing it, and they are a fast way to check that you remember the exact names the stream, crypto, and Buffer APIs use.

Type exactly what belongs in each blank. Extra spaces and a trailing semicolon don't matter; letter case does in code blanks.

### Worked example

\`\`\`js
const r = new Transform({
  ___: true,
  transform(chunk, enc, cb) { cb(null, { size: chunk.length }); },
});
\`\`\`

The transform pushes **objects** but receives bytes, so only the readable side needs object mode: \`readableObjectMode\`. \`objectMode\` would also put the writable side into object mode, which is not what a byte parser wants, and \`writableObjectMode\` is the wrong side.

### Common mistakes

- Picking the right idea with the wrong name, such as \`end\` instead of \`finish\` for a Writable.
- Forgetting that HTTP range ends are inclusive when the blank is an index.
- Typing a whole line when the blank is one token.
`, [
  fillEx({
    slug: 'fill-events',
    title: 'Which event?',
    prompt: 'Fill in the event names.',
    template: "if (!out.write(chunk)) await once(out, '___');\nout.end();\nawait once(out, '___');\n// on a Readable, the last chunk was consumed:\nsrc.on('___', () => console.log('done'));",
    blanks: [['drain'], ['finish'], ['end']],
    hints: ['Writables drain and finish; Readables end.'],
    explanation: '`drain` resumes a paused producer, `finish` means a Writable processed everything after `end()`, and `end` means a Readable has no more data.',
    skills: ['streams', 'event-driven'],
  }),
  fillEx({
    slug: 'fill-backpressure-text',
    title: 'Backpressure in words',
    mode: 'text',
    prompt: 'Complete the description of backpressure.',
    template: 'When the buffer of a Writable reaches its ___, write() returns false. The producer should pause until the ___ event. The pipeline() helper does this automatically and also ___ every stream when one of them fails.',
    blanks: [['highWaterMark', 'high water mark', 'high-water mark'], ['drain'], ['destroys', 'closes', 'cleans up']],
    hints: ['Threshold, resume signal, cleanup.'],
    explanation: 'The highWaterMark is the threshold, `drain` is the signal to resume, and `pipeline` both handles that handshake and destroys all streams on error.',
    skills: ['streams'],
  }),
  fillEx({
    slug: 'fill-decoder',
    title: 'Decode text safely',
    prompt: 'Complete the transform so multi-byte characters split across chunks survive.',
    template: "const decoder = new ___('utf8');\n// in transform:\nconst text = decoder.___(chunk);\n// in flush:\nconst rest = decoder.___();",
    blanks: [['StringDecoder'], ['write'], ['end']],
    hints: ['From `node:string_decoder`.'],
    explanation: '`StringDecoder.write` returns only complete characters and keeps partial bytes for the next call; `end()` releases anything left at the end of the stream.',
    skills: ['streams'],
  }),
  fillEx({
    slug: 'fill-multipart',
    title: 'Multipart markers',
    prompt: 'Complete the multipart parsing steps for boundary `b`.',
    template: "const next = Buffer.from('___' + b);   // where a part ends\nconst sep = part.indexOf('___');      // end of part headers\nconst data = part.subarray(sep + ___);",
    blanks: [['\\r\\n--'], ['\\r\\n\\r\\n'], ['4']],
    hints: ['The CRLF before a delimiter belongs to the delimiter.', 'The header separator is two CRLFs: four bytes.'],
    explanation: 'Parts end at `\\r\\n--boundary`, headers end at the first blank line (`\\r\\n\\r\\n`), and the content starts 4 bytes after that separator.',
    skills: ['streams'],
  }),
  fillEx({
    slug: 'fill-png-signature',
    title: 'Sniff a PNG',
    prompt: 'Complete the PNG check.',
    template: "const SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];\nconst isPng = buf.___ >= SIG.length && SIG.___((b, i) => buf[i] === b);",
    blanks: [['length'], ['every']],
    hints: ['Check the size before comparing; every byte must match.'],
    explanation: 'The length guard rejects short input before any comparison, and `every` requires all eight signature bytes to match, comparing numbers rather than decoded text.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-hash-stream',
    title: 'Hash a stream',
    prompt: 'Complete the streaming hash.',
    template: "const h = createHash('sha256');\nfor await (const chunk of readable) h.___(chunk);\nconst key = h.___('hex');",
    blanks: [['update'], ['digest']],
    hints: ['Feed, then finalize once.'],
    explanation: '`update` is called per chunk; `digest` finalizes once after the loop. The result is the same for any chunking.',
    skills: ['streams'],
  }),
  fillEx({
    slug: 'fill-range-response',
    title: 'A partial response',
    prompt: 'A client sent `Range: bytes=100-199` for a 1,000-byte file. Complete the response.',
    template: "res.status = ___;\nres.headers['Content-Range'] = 'bytes 100-199/___';\nres.body = buf.subarray(100, ___);",
    blanks: [['206'], ['1000'], ['200']],
    hints: ['Partial Content; the total size goes after the slash; the HTTP end is inclusive.'],
    explanation: '206 Partial Content, the total size after the slash, and `subarray(100, 200)` because the inclusive HTTP end 199 becomes an exclusive index 200.',
    skills: ['http-semantics'],
  }),
  fillEx({
    slug: 'fill-cas-text',
    title: 'Content addressing in words',
    mode: 'text',
    prompt: 'Complete the description of content-addressed storage.',
    template: 'Each blob is stored under the ___ of its bytes, so identical uploads are stored only once. Deleting a file decrements the blob\'s reference ___, and garbage collection removes blobs that reach zero.',
    blanks: [['hash', 'digest', 'sha256', 'sha-256'], ['count']],
    hints: ['Key, then the counter that protects shared blobs.'],
    explanation: 'Keying by hash gives deduplication; reference counts make deletes safe when several files share one blob.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet has a described symptom: an input, and the wrong result or failure it causes. Click the line that **causes** the problem, which is not always the line where it shows up. A stream that hangs at \`await once(dest, 'finish')\` is usually broken earlier, where the streams were connected.

### Worked example

Symptom: *uploads larger than one chunk crash with \`ERR_CRYPTO_HASH_FINALIZED\`.*

\`\`\`js
for await (const chunk of upload) {
  hash.update(chunk);
  key = hash.digest('hex');
}
\`\`\`

The error is thrown by \`update\` on the second iteration, but the cause is the \`digest\` line: it finalizes the hash on the first chunk. Moving \`digest\` after the loop fixes it, so the \`digest\` line is the answer.

### How to approach these

1. Reproduce the symptom in your head with the smallest input that triggers it: two chunks, a quoted comma, a file without a trailing newline.
2. Trace state chunk by chunk: what is buffered, what was pushed, has the callback run?
3. Look for convention mismatches: inclusive versus exclusive ends, big- versus little-endian, bytes versus characters.

### Common mistakes

- Clicking the line where the error is thrown instead of where it is caused.
- Testing only one chunk, where most stream bugs are invisible.
`, [
  spotEx({
    slug: 'spot-push-after-eof',
    title: 'push after EOF',
    prompt: '`countTo(3)` should emit 1, 2, 3 and end. Instead it emits 1, 2, 3 and then crashes with `ERR_STREAM_PUSH_AFTER_EOF`. Click the buggy line.',
    code: R`
      function countTo(n) {
        let i = 1;
        return new Readable({
          objectMode: true,
          read() {
            if (i > n) this.push(null);
            this.push(i++);
          },
        });
      }
    `,
    bugLines: [7],
    hints: ['What runs right after `push(null)`?'],
    explanation: 'When `i > n`, line 6 ends the stream, but line 7 still runs and pushes another value. It must only run otherwise: `else this.push(i++);` (or `return` after pushing null).',
    skills: ['debugging', 'streams'],
  }),
  spotEx({
    slug: 'spot-wait-end',
    title: 'The export never resolves',
    prompt: 'All rows are written to the sink correctly, but `exportRows` never resolves. Click the buggy line.',
    code: R`
      async function exportRows(rows, sink) {
        for (const row of rows) {
          if (!sink.write(JSON.stringify(row) + '\n')) await once(sink, 'drain');
        }
        sink.end();
        await once(sink, 'end');
      }
    `,
    bugLines: [6],
    hints: ['Which event does a Writable emit when everything is processed?'],
    explanation: 'Line 6 waits for `end`, which only Readables emit. A Writable emits `finish` after `end()` once all data has been handled, so this promise waits forever. Use `await once(sink, "finish")`.',
    skills: ['debugging', 'streams'],
  }),
  spotEx({
    slug: 'spot-csv-no-escape',
    title: 'Shifted columns in the export',
    prompt: 'Exporting a product named `2" bolt, steel` produces a CSV row that spreadsheets split into the wrong columns. Click the buggy line.',
    code: R`
      function toCsvField(value) {
        const s = value === null || value === undefined ? '' : String(value);
        if (/[",\r\n]/.test(s)) {
          return '"' + s + '"';
        }
        return s;
      }
    `,
    bugLines: [4],
    hints: ['What happens to a quote inside a quoted field?'],
    explanation: 'Line 4 wraps the value in quotes but does not double the quotes inside it, so the `"` after `2` closes the field early. It should be `\'"\' + s.replaceAll(\'"\', \'""\') + \'"\'`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-multipart-offset',
    title: 'Every file starts with a line break',
    prompt: 'Uploaded files are 2 bytes larger than the originals and start with `\\r\\n`. Text fields also start with a stray newline. Click the buggy line.',
    code: R`
      function parsePart(part) {
        const sep = part.indexOf('\r\n\r\n');
        if (sep === -1) throw new Error('malformed part');
        const head = part.subarray(0, sep).toString('utf8');
        const data = part.subarray(sep + 2);
        return { head, data };
      }
    `,
    bugLines: [5],
    hints: ['How many bytes long is the separator?'],
    explanation: 'The separator `\\r\\n\\r\\n` is 4 bytes, but line 5 skips only 2, so the content keeps the second `\\r\\n`. Use `part.subarray(sep + 4)`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-limit-order',
    title: 'One chunk too many',
    prompt: 'With `maxBytes = 10`, an upload of three 4-byte chunks fails as expected, but the destination still receives all 12 bytes. Click the buggy line.',
    code: R`
      function createSizeLimiter(maxBytes) {
        let total = 0;
        return new Transform({
          transform(chunk, encoding, callback) {
            this.push(chunk);
            total += chunk.length;
            if (total > maxBytes) return callback(new Error('file too large'));
            callback();
          },
        });
      }
    `,
    bugLines: [5],
    hints: ['When is the chunk handed downstream?'],
    explanation: 'Line 5 pushes each chunk before the limit is checked, so the chunk that crosses the limit is already on its way to storage. Remove the early push and pass the chunk only after the check: `callback(null, chunk)`.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-hash-decoded',
    title: 'Checksums that do not match',
    prompt: 'For text files, this checksum matches `sha256sum`. For images it never does. Click the buggy line.',
    code: R`
      async function checksum(readable) {
        const h = createHash('sha256');
        for await (const chunk of readable) {
          h.update(chunk.toString('utf8'));
        }
        return h.digest('hex');
      }
    `,
    bugLines: [4],
    hints: ['What happens to the byte 0x89 when decoded as UTF-8?'],
    explanation: 'Line 4 decodes each chunk to a string before hashing. Invalid UTF-8 bytes become replacement characters, so binary files hash differently (and a character split across chunks breaks text too). Hash the raw chunk: `h.update(chunk)`.',
    skills: ['debugging', 'streams'],
  }),
  spotEx({
    slug: 'spot-cas-remove',
    title: 'Deleting one file breaks another',
    prompt: 'Two users upload the same PDF. When one deletes their copy, the other user\'s download returns 404. Click the buggy line.',
    code: R`
      function removeFile(paths, blobs, refs, path) {
        const key = paths.get(path);
        if (key === undefined) return false;
        paths.delete(path);
        refs.set(key, refs.get(key) - 1);
        blobs.delete(key);
        return true;
      }
    `,
    bugLines: [6],
    hints: ['When is it safe to delete a shared blob?'],
    explanation: 'Line 6 deletes the blob unconditionally, even though the reference count on line 5 is still 1. Delete it only when the count reaches 0: `if (refs.get(key) === 0) { blobs.delete(key); refs.delete(key); }`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-negative-suffix',
    title: 'A negative Content-Range',
    prompt: 'For a 1,000-byte file, `Range: bytes=-5000` produces the header `Content-Range: bytes -4000-999/1000`. Click the buggy line.',
    code: R`
      function suffixRange(n, size) {
        if (n === 0 || size === 0) return { unsatisfiable: true };
        const start = size - n;
        const end = size - 1;
        return { start, end };
      }
    `,
    bugLines: [3],
    hints: ['What if the suffix is longer than the file?'],
    explanation: 'Line 3 does not clamp, so a suffix longer than the file gives a negative start. A suffix longer than the resource means "the whole thing": `Math.max(0, size - n)`.',
    skills: ['debugging', 'http-semantics'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to pair related items: an attack with its defense, a status code with its situation, a stream class with its role. They train **discrimination**, the ability to tell similar ideas apart, which is exactly what you need when you choose between a Transform and a PassThrough, or between 413 and 415.

Read every item on both sides before you start. Then match the pairs you are sure of first, and use elimination for the rest.

### Worked example

Pair \`bytes=-200\` with one of: "bytes 0-199", "the last 200 bytes", "200 bytes from offset 200".

An empty start in a Range header means a suffix, so it is "the last 200 bytes". The other two options describe \`bytes=0-199\` and \`bytes=200-399\`, which you can eliminate because both have an explicit start.

### Common mistakes

- Matching on a shared keyword instead of the meaning (both 413 and 416 are "too much" in some sense).
- Locking in an early guess and not revisiting it when a later pair does not fit.
`, [
  matchEx({
    slug: 'match-stream-classes',
    title: 'Stream classes',
    prompt: 'Match each stream class with its role.',
    pairs: [
      ['`Readable`', 'a source of chunks'],
      ['`Writable`', 'a destination that consumes chunks'],
      ['`Transform`', 'changes chunks on the way through'],
      ['`PassThrough`', 'forwards chunks unchanged, handy for taps and counters'],
      ['`Readable.from(iterable)`', 'wraps an array or generator as a source'],
    ],
    hints: ['A PassThrough is a Transform that does nothing to the data.'],
    explanation: 'Every pipeline in this course is a Readable, any number of Transforms (or PassThrough taps), and a Writable, connected with `pipeline`.',
    skills: ['streams'],
  }),
  matchEx({
    slug: 'match-upload-attacks',
    title: 'Upload attacks and defenses',
    prompt: 'Match each attack with the defense that stops it.',
    pairs: [
      ['Content-Length says 1 KB, body is 3 GB', 'count bytes while streaming and stop at the limit'],
      ['a script renamed to photo.png', 'sniff magic bytes against an allowlist'],
      ['filename="../../app/config.js"', 'store under a generated key, show a sanitized base name'],
      ['a 40-byte PNG declaring 50000 x 50000 pixels', 'check a pixel budget before decoding'],
      ['a form with 100,000 tiny parts', 'limit the number of multipart parts'],
    ],
    hints: ['Each defense checks something the client cannot fake.'],
    explanation: 'Every defense replaces a client claim with something the server measures itself: bytes received, actual signature, its own storage key, real dimensions, and part counts.',
    skills: ['crud-validation'],
  }),
  matchEx({
    slug: 'match-status-codes',
    title: 'File-serving status codes',
    prompt: 'Match each status code with the situation that produces it.',
    pairs: [
      ['200', 'full file, Range missing or malformed'],
      ['206', 'a satisfiable byte range was served'],
      ['304', 'If-None-Match matched the current ETag'],
      ['413', 'the upload exceeded the size limit'],
      ['415', 'the upload type is not allowed'],
      ['416', 'the requested range starts past the end'],
    ],
    hints: ['Two are about ranges, one about caching, two about uploads.'],
    explanation: 'Picking precise status codes lets clients react correctly: a 416 tells a downloader to restart, a 304 to use its cache, a 413 to shrink the file, and a 415 to convert it.',
    skills: ['http-semantics'],
  }),
  matchEx({
    slug: 'match-binary-reads',
    title: 'Binary header fields',
    prompt: 'Match each header field with the Buffer call that reads it.',
    pairs: [
      ['PNG width (offset 16)', 'buf.readUInt32BE(16)'],
      ['GIF width (offset 6)', 'buf.readUInt16LE(6)'],
      ['BMP height, may be negative (offset 22)', 'buf.readInt32LE(22)'],
      ['a JPEG segment length at i', 'buf.readUInt16BE(i)'],
      ['a 4-letter PNG chunk type at p', "buf.toString('latin1', p, p + 4)"],
    ],
    hints: ['Endianness and signedness come from each format spec.'],
    explanation: 'Each read method encodes size, signedness, and byte order. Choosing the wrong one gives numbers that look plausible but are off by factors of 256 or by billions.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through a complete solution one step at a time. At each checkpoint you **predict the next step before revealing it**. Predicting forces you to apply the idea yourself, and the reveal tells you immediately whether your reasoning matched.

These examples combine several modules at once, the way real tasks do: an upload endpoint uses streams, validation, hashing, and storage together.

### Worked example (in miniature)

Problem: *a CSV import should reject a file with a malformed row and say which row.*

- Step 1: parse bytes into rows with a streaming parser. Checkpoint: where does the row number come from? Prediction: count rows in the next stage.
- Step 2: a mapping Transform counts rows, checks the field count, and calls \`callback(new Error("row 7: expected 3 fields, got 4"))\`.
- Step 3: \`pipeline\` rejects with that error and destroys the source, so the rest of the file is never read.

### Common mistakes

- Clicking through without predicting. The prediction is the practice.
- Reading only the final code. The intermediate steps show *why* each line is there.
`, [
  stepsEx({
    slug: 'worked-stalled-pipeline',
    title: 'Debugging a stalled pipeline',
    prompt: 'An export pipeline `pipeline(rows, toCsv, auditSink)` never finishes. No error is thrown. Investigate.',
    steps: [
      { text: 'Add a counter to each stage. `rows` produced 10,000 rows, `toCsv` emitted 16 chunks, and `auditSink` received 1 chunk.',
        question: 'Which stage is the likely culprit?', options: ['auditSink, because it stopped after one chunk', 'rows, because it produced too much', 'toCsv, because 16 is a strange number for a buffer limit'], answer: 0 },
      { text: 'The sink received one chunk and never asked for more. Upstream stages filled their buffers to the highWaterMark (16 objects) and then paused, correctly, because of backpressure. Now read the sink\'s `write` method.',
        question: 'What would make a Writable stop after the first chunk?', options: ['Its write method never calls callback()', 'Its highWaterMark is too large for the rows', 'The rows are too long'], answer: 0 },
      { text: 'The sink does `entries.push(chunk); return true;` and never calls `callback()`. Node waits for the callback before delivering the next chunk, so the whole pipeline waits forever.',
        question: 'Why was there no error?', options: ['Waiting for a callback is not an error; nothing failed, everything is paused', 'Errors are swallowed by pipeline', 'The error went to stderr'], answer: 0 },
      { text: 'Fix: call `callback()` after storing the chunk. A missing callback is the most common cause of a silent stall, and per-stage counters find the stage quickly: the stuck stage is the first one whose count stops.' },
    ],
    hints: ['Follow the chunk counts downstream.'],
    explanation: 'Backpressure means a stalled consumer pauses everything upstream without any error. Counting chunks per stage points at the first stage that stopped, and a missing write callback is the usual reason.',
    skills: ['debugging', 'streams'],
  }),
  stepsEx({
    slug: 'worked-upload-endpoint',
    title: 'Designing an upload endpoint',
    prompt: 'Design `POST /avatars`: accept one PNG or JPEG up to 2 MB, store it, and return a URL.',
    steps: [
      { text: 'The request is multipart/form-data. Read the boundary from Content-Type; if there is none, reply 415. Find the `avatar` file part.',
        question: 'Can you use the client\'s filename as the storage key?', options: ['No; store under a key you generate, such as the content hash', 'Yes, after lowercasing it', 'Yes, as long as it ends in .png and the magic bytes match the type'], answer: 0 },
      { text: 'The filename is display data only. Stream the file part through a pipeline: size limiter (2 MB), type guard (sniff the first 12 bytes; allow png and jpeg), hasher, then a temporary store.',
        question: 'The limiter fails at 2 MB. Which status code do you return?', options: ['413 Payload Too Large', '400 Bad Request', '416 Range Not Satisfiable'], answer: 0 },
      { text: '413 for size, 415 for a disallowed type. If the pipeline succeeds, the hasher has the SHA-256 digest. Read the header with `pngSize`/`jpegSize` and enforce a pixel budget before any image library touches it.',
        question: 'The hash already exists in the blob store. What do you do?', options: ['Discard the temporary copy and reuse the existing blob', 'Store a second copy', 'Reject the upload as a duplicate and tell the user to rename it'], answer: 0 },
      { text: 'Reuse the blob, increment its reference count, and save metadata `{ user, key, type, width, height }`. Reply 201 with a URL like `/blobs/9f/86/9f86d0...png`, served with `Cache-Control: immutable` and an ETag equal to the hash, plus range support for large files.' },
    ],
    hints: ['Limit, sniff, hash, dedupe, record metadata.'],
    explanation: 'Each module of the course contributes one stage: multipart parsing, streaming limits, magic-byte sniffing, hashing, content-addressed storage, and range-capable serving. None of the stages trusts a client claim.',
    skills: ['system-design', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-csv-import',
    title: 'A CSV import with good errors',
    prompt: 'Import a 2 GB product CSV with constant memory, rejecting bad rows with useful messages.',
    steps: [
      { text: 'Build `pipeline(upload, createCsvParser(), createRecordMapper(), validate, createBatcher(500), writer)`. The parser turns bytes into rows of strings, the mapper turns rows into objects using the header.',
        question: 'Row 4,812 has a quoted field containing a newline. What does the parser emit?', options: ['One row; the newline is part of the quoted field', 'Two broken rows', 'An error'], answer: 0 },
      { text: 'Quoted fields may contain newlines, and the state machine keeps `inQuotes` across chunks and lines, so the row stays whole. The mapper checks field counts and fails with `row 4812: expected 3 fields, got 4` if one is off.',
        question: 'Should one bad price stop the whole import?', options: ['It depends on the product decision; either fail fast or collect errors and skip the row', 'Always crash the server', 'Silently store 0'], answer: 0 },
      { text: 'Both policies are valid if they are explicit. A strict import fails on the first error via `callback(err)`. A lenient one has the validate stage collect `{ row, errors }` and push only valid records, then reports the skipped rows at the end.',
        question: 'Why batch 500 records before writing?', options: ['Bulk inserts are far cheaper than one insert per row', 'Streams require batches, since each chunk must hold whole rows', 'To use more memory'], answer: 0 },
      { text: 'Batching turns millions of single-row writes into a few thousand bulk writes, while backpressure keeps only a few batches in memory at once. The whole 2 GB file flows through with memory proportional to one batch, not to the file size.' },
    ],
    hints: ['Parse, map, validate, batch, write.'],
    explanation: 'Each Transform does one job and reports errors with enough context to act on. Backpressure and batching together give constant memory and good throughput.',
    skills: ['streams', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-serve-video',
    title: 'Serving a video from blob storage',
    prompt: 'Serve `/blobs/<key>` for a 48 MB video stored by its SHA-256 key.',
    steps: [
      { text: 'Validate the key (lowercase hex, 64 characters) before building a storage path, then look up the blob. The ETag is the key itself in quotes.',
        question: 'The request has `If-None-Match` equal to the ETag. What do you send?', options: ['304 Not Modified with no body', '200 with the full video', '206 with the first chunk of video'], answer: 0 },
      { text: 'Content at a hash key never changes, so a matching ETag means the client already has these exact bytes: 304. Next request: `Range: bytes=24000000-`.',
        question: 'What are the start and end?', options: ['24000000 to 47999999 (assuming exactly 48,000,000 bytes)', '0 to 24000000', '24000000 to 48000000'], answer: 0 },
      { text: 'An open-ended range runs to the last byte, size - 1. Respond 206 with `Content-Range: bytes 24000000-47999999/48000000` and stream that slice instead of loading it into memory.',
        question: 'Is `If-Range` needed for content-addressed URLs?', options: ['Not really, because the bytes behind a key can never change', 'Yes, always', 'Only for images'], answer: 0 },
      { text: 'If-Range protects against content changing between range requests. Under a content-addressed URL it cannot change, which is one more benefit of naming data by its hash. Add `Cache-Control: public, max-age=31536000, immutable` and `Accept-Ranges: bytes`.' },
    ],
    hints: ['ETag from the hash, ranges for seeking, immutable caching.'],
    explanation: 'Content addressing simplifies HTTP caching: ETags are free, responses never go stale, and range requests can never splice two versions. The server only needs to validate the key and slice correctly.',
    skills: ['http-semantics', 'caching'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
