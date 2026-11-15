import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { t, has, ref, S, R, PRE } from './_fs.mjs';

const M = 'ranges-metadata';

const PARSE_RANGE_FN = R`
  function parseRange(header, size) {
    if (typeof header !== 'string') return null;
    const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
    if (!m || (m[1] === '' && m[2] === '')) return null;
    if (m[1] === '') {
      const n = Number(m[2]);
      if (n === 0 || size === 0) return { unsatisfiable: true };
      return { start: Math.max(0, size - n), end: size - 1 };
    }
    const start = Number(m[1]);
    if (m[2] !== '' && Number(m[2]) < start) return null;
    if (start >= size) return { unsatisfiable: true };
    const end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
    return { start, end };
  }
`;

const SERVE_FN = R`
  function serveRange(buf, rangeHeader) {
    const size = buf.length;
    const r = parseRange(rangeHeader, size);
    if (r === null) return { status: 200, headers: { 'Accept-Ranges': 'bytes', 'Content-Length': String(size) }, body: buf };
    if (r.unsatisfiable) return { status: 416, headers: { 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes */' + size }, body: Buffer.alloc(0) };
    return {
      status: 206,
      headers: { 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes ' + r.start + '-' + r.end + '/' + size, 'Content-Length': String(r.end - r.start + 1) },
      body: buf.subarray(r.start, r.end + 1),
    };
  }
`;

// ---------- Lesson 1: range requests ----------

const rangeRequests = lesson('range-requests', 'HTTP Range Requests', `
## Asking for part of a file

When you drag a video's progress bar, the browser does not download the whole file again. It asks for a **byte range**:

\`\`\`text
GET /videos/intro.mp4
Range: bytes=1000000-1999999
\`\`\`

A server that supports ranges replies with **206 Partial Content** and says which bytes it sent:

\`\`\`text
HTTP/1.1 206 Partial Content
Accept-Ranges: bytes
Content-Range: bytes 1000000-1999999/48213450
Content-Length: 1000000
\`\`\`

Ranges also power resumable downloads and parallel downloaders.

### The three forms

| header | meaning for a 1,000-byte file |
|---|---|
| \`bytes=0-499\` | bytes 0 to 499 (both ends **inclusive**) |
| \`bytes=500-\` | from 500 to the end: 500-999 |
| \`bytes=-200\` | the **last** 200 bytes: 800-999 |

An end past the file is clamped (\`bytes=900-5000\` gives 900-999). A start at or past the end cannot be served: reply **416 Range Not Satisfiable** with \`Content-Range: bytes */1000\`. A malformed header is ignored, and the server sends the whole file with 200.

### Worked example: \`bytes=-200\` on a 1,000-byte file

1. The start is empty, so this is a suffix range of length 200.
2. start = max(0, 1000 - 200) = 800, end = 1000 - 1 = 999.
3. Body: \`buf.subarray(800, 1000)\`. Note the \`+ 1\`: \`subarray\` excludes its end index, while HTTP ranges include it.
4. Headers: \`Content-Range: bytes 800-999/1000\`, \`Content-Length: 200\`.

If the client also sends \`If-Range: "etag"\`, honor the range only if the ETag still matches; otherwise the file changed and a partial response would splice two versions, so send the full file with 200.

### Common mistakes

- Off-by-one: HTTP ends are inclusive, \`subarray\` ends are exclusive.
- Treating \`bytes=-200\` as "from 0 to 200".
- Returning 416 for a merely malformed header (it should be ignored, 200).
- Forgetting \`Accept-Ranges: bytes\`, so clients never try ranges.
`, [
  quiz({
    slug: 'quiz-suffix-range',
    prompt: 'A file is 1,000 bytes long. Which bytes does `Range: bytes=-200` ask for?',
    options: ['800 to 999', '0 to 200', '0 to 199', '200 to 999'],
    answer: 0,
    hints: ['An empty start means "the last N bytes".'],
    explanation: 'A suffix range asks for the final N bytes. For 1,000 bytes and N = 200, that is 800 through 999, inclusive.',
  }),
  fnEx({
    slug: 'parse-range',
    title: 'Parse a single Range header',
    prompt: 'Export `parseRange(header, size)` for a resource of `size` bytes. Accept only one range of the form `bytes=start-end`, `bytes=start-`, or `bytes=-suffix` (surrounding spaces allowed). Return `{ start, end }` (inclusive, end clamped to `size - 1`), `{ unsatisfiable: true }` when the start is at or past `size` (or a suffix of 0, or an empty resource), and `null` when the header is missing, malformed, has several ranges, or has `end < start`.',
    fn: 'parseRange',
    cases: [
      { args: ['bytes=0-499', 1000], expect: { start: 0, end: 499 } },
      { args: ['bytes=500-', 1000], expect: { start: 500, end: 999 } },
      { args: ['bytes=-200', 1000], expect: { start: 800, end: 999 } },
      { args: ['bytes=-5000', 1000], expect: { start: 0, end: 999 } },
      { args: ['bytes=900-5000', 1000], expect: { start: 900, end: 999 } },
      { args: ['bytes=1000-', 1000], expect: { unsatisfiable: true } },
      { args: ['bytes=-0', 1000], expect: { unsatisfiable: true } },
      { args: ['bytes=5-3', 1000], expect: null },
      { args: ['bytes=0-1,5-6', 1000], expect: null },
      { args: ['items=0-5', 1000], expect: null },
      { args: [undefined, 1000], expect: null },
    ],
    starter: S('parseRange(header, size)'),
    solution: PARSE_RANGE_FN.replace('function parseRange', 'export function parseRange'),
    hints: ['One regex handles all three forms: `/^bytes=(\\d*)-(\\d*)$/`.', 'Branch on whether the start is empty (suffix range).', 'Check for unsatisfiable starts after rejecting malformed input.'],
    explanation: 'The three forms differ only in which side is empty, so one pattern with two optional numbers covers them. Keeping "malformed" (`null`, serve everything) separate from "unsatisfiable" (416) matches HTTP: a bad header is ignored, but a valid range outside the file is an error the client should hear about.',
    skills: ['http-semantics', 'regex-basics'],
  }),
  fnEx({
    slug: 'parse-content-range',
    title: 'Read Content-Range on the client',
    prompt: 'A download client must check what the server sent. Export `parseContentRange(header)` returning `{ start, end, size }` for `bytes 0-499/1234` (`size` is `null` for `bytes 0-499/*`), `{ unsatisfiable: true, size }` for `bytes */1234`, and `null` for anything else, including `end < start` or `end >= size` when the size is known.',
    fn: 'parseContentRange',
    cases: [
      { args: ['bytes 0-499/1234'], expect: { start: 0, end: 499, size: 1234 } },
      { args: ['bytes 1200-1233/1234'], expect: { start: 1200, end: 1233, size: 1234 } },
      { args: ['bytes 0-99/*'], expect: { start: 0, end: 99, size: null } },
      { args: ['bytes */1234'], expect: { unsatisfiable: true, size: 1234 } },
      { args: ['bytes 0-1234/1234'], expect: null },
      { args: ['bytes 10-5/100'], expect: null },
      { args: ['bytes=0-10'], expect: null },
    ],
    starter: S('parseContentRange(header)'),
    solution: R`
      export function parseContentRange(header) {
        const u = /^bytes \*\/(\d+)$/.exec(header);
        if (u) return { unsatisfiable: true, size: Number(u[1]) };
        const m = /^bytes (\d+)-(\d+)\/(\d+|\*)$/.exec(header);
        if (!m) return null;
        const start = Number(m[1]);
        const end = Number(m[2]);
        const size = m[3] === '*' ? null : Number(m[3]);
        if (end < start || (size !== null && end >= size)) return null;
        return { start, end, size };
      }
    `,
    hints: ['Handle the `*/size` form first with its own regex.', 'Note the space after `bytes` (Content-Range) versus `=` (Range).'],
    explanation: 'A careful client verifies that the server sent the range it asked for before writing bytes at that offset. Otherwise a server that ignores ranges (200 with the full file) could be appended to a half-finished download and corrupt it.',
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'serve-range',
    title: 'Serve a Buffer with range support',
    prompt: 'Export `serveRange(buf, rangeHeader)` returning `{ status, headers, body }` (include your `parseRange`):\n\n' +
      '- no usable range: `200`, headers `{ "Accept-Ranges": "bytes", "Content-Length": "<size>" }`, body is `buf`;\n' +
      '- unsatisfiable: `416`, headers `{ "Accept-Ranges": "bytes", "Content-Range": "bytes */<size>" }`, empty Buffer body;\n' +
      '- otherwise `206`, headers `{ "Accept-Ranges": "bytes", "Content-Range": "bytes <start>-<end>/<size>", "Content-Length": "<length>" }`, body is the slice.\n\nHeader values are strings.',
    starter: S('serveRange(buf, rangeHeader)'),
    solution: PARSE_RANGE_FN + '\n\n' + SERVE_FN.replace('function serveRange', 'export function serveRange'),
    tests: [
      t('206 slices', R`${has('serveRange')}
        const buf = Buffer.from('0123456789');
        const r = mod.serveRange(buf, 'bytes=2-5');
        assert.equal(r.status, 206);
        assert.deepStrictEqual(r.headers, { 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes 2-5/10', 'Content-Length': '4' });
        assert.equal(r.body.toString(), '2345');
        assert.equal(mod.serveRange(buf, 'bytes=-3').body.toString(), '789');
        assert.equal(mod.serveRange(buf, 'bytes=8-100').headers['Content-Range'], 'bytes 8-9/10');`),
      t('200 and 416', R`${has('serveRange')}
        const buf = Buffer.from('0123456789');
        const full = mod.serveRange(buf, undefined);
        assert.equal(full.status, 200);
        assert.deepStrictEqual(full.headers, { 'Accept-Ranges': 'bytes', 'Content-Length': '10' });
        assert.equal(full.body.toString(), '0123456789');
        assert.equal(mod.serveRange(buf, 'bytes=abc').status, 200);
        const bad = mod.serveRange(buf, 'bytes=10-');
        assert.equal(bad.status, 416);
        assert.deepStrictEqual(bad.headers, { 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes */10' });
        assert.equal(bad.body.length, 0);`),
    ],
    hints: ['Three branches: `null`, unsatisfiable, and a real range.', '`buf.subarray(start, end + 1)`, because HTTP ends are inclusive.'],
    explanation: 'This is the whole server side of range support. `Accept-Ranges` on every response tells clients they may ask for ranges; `Content-Range` on 206 and 416 tells them exactly what they got and how big the resource is.',
    skills: ['http-semantics'],
  }),
  stepsEx({
    slug: 'worked-video-seek',
    title: 'Seeking in a video',
    prompt: 'A 48,000,000-byte video is playing. The user jumps to the middle.',
    steps: [
      { text: 'The first request had no Range header. The server replied 200 with `Accept-Ranges: bytes` and started streaming. The player now wants data starting at byte 24,000,000.',
        question: 'What header does the player send?', options: ['`Range: bytes=24000000-`', '`Range: bytes=-24000000`', '`Content-Range: bytes 24000000-`'], answer: 0 },
      { text: 'It sends `Range: bytes=24000000-`, an open-ended range. The server parses start = 24,000,000 and end = 47,999,999.',
        question: 'What status and Content-Range come back?', options: ['206 with `bytes 24000000-47999999/48000000`', '200 with the whole file', '416 with `bytes */48000000`, because the range is too large'], answer: 0 },
      { text: '206 Partial Content, `Content-Range: bytes 24000000-47999999/48000000`, `Content-Length: 24000000`. The server streams only that slice.',
        question: 'Meanwhile the video file is replaced by a re-encoded version. How can the player avoid mixing old and new bytes on its next range request?', options: ['Send `If-Range` with the ETag it saw first', 'Send a smaller range so the file cannot change mid-way', 'Retry until it works'], answer: 0 },
      { text: 'With `If-Range: "<old etag>"`, the server compares ETags. They differ now, so it ignores the Range and sends the full new file with 200. The player notices the status and restarts cleanly instead of splicing two different files.' },
    ],
    hints: ['Open-ended ranges, 206, and If-Range for safety.'],
    explanation: 'Range requests make seeking cheap, and `If-Range` makes them safe when content changes. Content-addressed URLs avoid the problem entirely, because new content gets a new URL.',
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'byte-range-transform',
    title: 'Cut a range out of a stream',
    prompt: 'Some sources (a compressed or remote stream) cannot seek. Export `createByteRange(start, end)` returning a Transform that passes on only the bytes at positions `start` through `end` (inclusive) of its input, counting from 0 across chunks. Bytes outside the range are dropped.',
    starter: S('createByteRange(start, end)', "import { Transform } from 'node:stream';"),
    solution: R`
      import { Transform } from 'node:stream';

      export function createByteRange(start, end) {
        let pos = 0;
        return new Transform({
          transform(chunk, encoding, callback) {
            const chunkStart = pos;
            pos += chunk.length;
            const from = Math.max(start - chunkStart, 0);
            const to = Math.min(end + 1 - chunkStart, chunk.length);
            if (from < to) return callback(null, chunk.subarray(from, to));
            callback();
          },
        });
      }
    `,
    tests: [
      t('extracts the range for any chunking', R`${has('createByteRange')}${PRE}
        const data = Buffer.from('abcdefghijklmnopqrstuvwxyz');
        for (const size of [1, 3, 7, 26]) {
          const parts = [];
          for (let i = 0; i < data.length; i += size) parts.push(data.subarray(i, i + size));
          assert.equal(await text(Readable.from(parts).pipe(mod.createByteRange(5, 12))), 'fghijklm', 'chunk size ' + size);
        }`),
      t('edges', R`${has('createByteRange')}${PRE}
        const parts = [Buffer.from('0123'), Buffer.from('4567'), Buffer.from('89')];
        assert.equal(await text(Readable.from(parts).pipe(mod.createByteRange(0, 0))), '0');
        assert.equal(await text(Readable.from(parts).pipe(mod.createByteRange(4, 7))), '4567');
        assert.equal(await text(Readable.from(parts).pipe(mod.createByteRange(8, 100))), '89');
        assert.equal(await text(Readable.from(parts).pipe(mod.createByteRange(50, 60))), '');`),
      t('ranges inside one chunk or starting at a boundary; output stays binary', R`${has('createByteRange')}${PRE}
        const parts = () => [Buffer.from([0, 1, 2, 3, 4, 5]), Buffer.from([0xf6, 0xf7, 0xf8, 0xf9])];
        const bytes = async (s) => [...Buffer.concat(await collect(s))];
        assert.deepStrictEqual(await bytes(Readable.from(parts()).pipe(mod.createByteRange(2, 3))), [2, 3]);
        assert.deepStrictEqual(await bytes(Readable.from(parts()).pipe(mod.createByteRange(6, 9))), [0xf6, 0xf7, 0xf8, 0xf9]);
        assert.deepStrictEqual(await bytes(Readable.from(parts()).pipe(mod.createByteRange(5, 6))), [5, 0xf6]);`),
    ],
    hints: ['Track the absolute position of the first byte of each chunk.', 'Convert the absolute range into indexes inside the chunk and clamp them to `[0, chunk.length]`.'],
    explanation: 'Translating the absolute range into chunk-relative indexes, then clamping, handles every case: chunks entirely before, entirely after, straddling the start, straddling the end, or containing the whole range. It is the streaming equivalent of `subarray(start, end + 1)`.',
    skills: ['streams'],
  }),
  codeEx({
    slug: 'range-stream',
    title: 'Stream a 206 body',
    prompt: 'Large files should be sent as streams, not one big Buffer. Export `rangeStream(buf, start, end, chunkSize)` returning a Readable that emits the bytes from `start` to `end` (inclusive) of `buf` as Buffer chunks of at most `chunkSize` bytes. It must not copy the bytes (use views into `buf`). Throw a `RangeError` if `start > end`, `start < 0`, or `end >= buf.length`.',
    starter: S('rangeStream(buf, start, end, chunkSize)', "import { Readable } from 'node:stream';"),
    solution: R`
      import { Readable } from 'node:stream';

      export function rangeStream(buf, start, end, chunkSize) {
        if (start < 0 || start > end || end >= buf.length) throw new RangeError('range outside the buffer');
        function* pieces() {
          for (let i = start; i <= end; i += chunkSize) yield buf.subarray(i, Math.min(i + chunkSize, end + 1));
        }
        return Readable.from(pieces());
      }
    `,
    tests: [
      t('emits the inclusive range in chunks', R`${has('rangeStream')}${PRE}
        const buf = Buffer.from('0123456789abcdef');
        const chunks = await collect(mod.rangeStream(buf, 3, 12, 4));
        assert.deepStrictEqual(chunks.map(String), ['3456', '789a', 'bc']);
        assert.equal(chunks[0].buffer, buf.buffer, 'chunks should be views, not copies');
        assert.deepStrictEqual((await collect(mod.rangeStream(buf, 15, 15, 8))).map(String), ['f']);`),
      t('rejects impossible ranges', R`${has('rangeStream')}
        const buf = Buffer.from('abc');
        assert.throws(() => mod.rangeStream(buf, 2, 1, 4), RangeError);
        assert.throws(() => mod.rangeStream(buf, 0, 3, 4), RangeError);
        assert.throws(() => mod.rangeStream(buf, -1, 1, 4), RangeError);`),
      t('views start at the right offset; one chunk when chunkSize is large', R`${has('rangeStream')}${PRE}
        const buf = Buffer.from('abcdefgh');
        const one = await collect(mod.rangeStream(buf, 2, 4, 10));
        assert.deepStrictEqual(one.map(String), ['cde']);
        assert.equal(one[0].byteOffset, buf.byteOffset + 2, 'a view into buf, not a copy');
        assert.deepStrictEqual((await collect(mod.rangeStream(buf, 0, 7, 3))).map(String), ['abc', 'def', 'gh']);`),
    ],
    hints: ['A generator can yield `buf.subarray(i, ...)` slices.', 'Clamp each slice end to `end + 1`.'],
    explanation: 'Streaming the range keeps memory flat even when a client asks for a gigabyte, and `subarray` views avoid copying bytes that already sit in memory. In a real server the source would be a file read stream opened with `{ start, end }`, which uses the same inclusive convention.',
    skills: ['streams', 'http-semantics'],
  }),
  spotEx({
    slug: 'spot-range-off-by-one',
    title: 'The last byte goes missing',
    prompt: 'For `Range: bytes=0-499` the response says `Content-Length: 500`, but the body has only 499 bytes and clients hang waiting for the last one. Click the buggy line.',
    code: R`
      function partial(buf, range) {
        const { start, end } = range;
        const body = buf.subarray(start, end);
        return {
          status: 206,
          headers: { 'Content-Range': 'bytes ' + start + '-' + end + '/' + buf.length, 'Content-Length': String(end - start + 1) },
          body,
        };
      }
    `,
    bugLines: [3],
    hints: ['Is the HTTP end inclusive? Is the `subarray` end inclusive?'],
    explanation: 'Line 3 passes the inclusive HTTP `end` to `subarray`, whose end is exclusive, so the last byte is dropped. The headers on line 6 are correct, which is why the length and body disagree. Use `buf.subarray(start, end + 1)`.',
    skills: ['debugging', 'http-semantics'],
  }),
  parsonsEx({
    slug: 'parsons-suffix',
    title: 'Resolve a suffix range',
    prompt: 'Arrange the lines into `suffixRange(n, size)`, which resolves `bytes=-n` for a resource of `size` bytes.',
    lines: [
      'function suffixRange(n, size) {',
      '  if (n === 0 || size === 0) return { unsatisfiable: true };',
      '  const start = Math.max(0, size - n);',
      '  return { start, end: size - 1 };',
      '}',
    ],
    distractors: ['  return { start: 0, end: n - 1 };'],
    hints: ['A suffix counts back from the end.', 'A suffix longer than the file means the whole file.'],
    explanation: 'The guard handles the cases with nothing to send. `Math.max(0, size - n)` clamps an oversized suffix to the start of the file. The distractor reads the suffix as a prefix, the most common misunderstanding of `bytes=-n`.',
    skills: ['http-semantics'],
  }),
  fillEx({
    slug: 'fill-range-status',
    title: 'Range response codes',
    prompt: 'Complete the response details for range requests.',
    template: "// valid range\nres.status = ___;\nres.headers['Content-Range'] = 'bytes 0-99/' + size;\n// start past the end\nres.status = ___;\nres.headers['Content-Range'] = 'bytes ___/' + size;",
    blanks: [['206'], ['416'], ['*']],
    hints: ['Partial Content, then Range Not Satisfiable.'],
    explanation: '206 Partial Content carries the served range. 416 Range Not Satisfiable uses `bytes */size` to report the real size, so the client can correct its request.',
    skills: ['http-semantics'],
  }),
  matchEx({
    slug: 'match-ranges',
    title: 'Ranges on a 1,000-byte file',
    prompt: 'Match each Range header with the response a server gives for a 1,000-byte file.',
    pairs: [
      ['`bytes=0-99`', '206 with bytes 0-99'],
      ['`bytes=900-`', '206 with bytes 900-999'],
      ['`bytes=-50`', '206 with bytes 950-999'],
      ['`bytes=990-2000`', '206 with bytes 990-999'],
      ['`bytes=1000-1100`', '416 with bytes */1000'],
      ['`bytes=9-3`', '200 with the full file'],
    ],
    hints: ['Clamping, suffixes, and the difference between unsatisfiable and malformed.'],
    explanation: 'Ends are clamped, suffixes count from the end, a start past the end is a 416, and an inverted range is malformed and ignored.',
    skills: ['http-semantics'],
  }),
  fnEx({
    slug: 'next-range',
    title: 'Plan the next download chunk',
    prompt: 'A resumable downloader fetches a file in pieces. Export `nextRange(size, received, chunkSize)` returning the Range header value for the next piece, such as `"bytes=1000-1999"`, starting at `received` and covering at most `chunkSize` bytes without going past the end. Return `null` when `received >= size`.',
    fn: 'nextRange',
    cases: [
      { args: [5000, 0, 1000], expect: 'bytes=0-999' },
      { args: [5000, 1000, 1000], expect: 'bytes=1000-1999' },
      { args: [5000, 4500, 1000], expect: 'bytes=4500-4999' },
      { args: [5000, 5000, 1000], expect: null },
      { args: [1, 0, 1000], expect: 'bytes=0-0' },
    ],
    starter: S('nextRange(size, received, chunkSize)'),
    solution: R`
      export function nextRange(size, received, chunkSize) {
        if (received >= size) return null;
        const end = Math.min(received + chunkSize, size) - 1;
        return 'bytes=' + received + '-' + end;
      }
    `,
    hints: ['The last byte index is `size - 1`.', "Both ends of a Range are inclusive, so the end index is one less than where the piece stops, and it can never be past `size - 1`."],
    explanation: 'After a dropped connection, the client restarts at the number of bytes it already has. Small pieces limit how much is lost on each failure, and the inclusive end means subtracting one.',
    skills: ['http-semantics', 'reliability'],
  }),
  codeEx({
    slug: 'multi-range-challenge',
    title: 'Challenge: several ranges at once',
    difficulty: 3,
    prompt: 'HTTP allows several ranges in one header: `bytes=0-99, 200-299, -50`. Export `parseRanges(header, size, maxRanges = 10)`:\n\n' +
      '- Return `null` if the header is missing, does not start with `bytes=`, or any comma-separated part is malformed or has `end < start`.\n' +
      '- Throw `Error("too many ranges")` if there are more than `maxRanges` parts (a defense against "range amplification" attacks).\n' +
      '- Resolve each part like `parseRange` (clamping, suffixes). Drop parts that are unsatisfiable; if none remain, return `{ unsatisfiable: true }`.\n' +
      '- Sort by start and **merge** ranges that overlap or touch (`next.start <= current.end + 1`). Return the array of `{ start, end }`.',
    starter: S('parseRanges(header, size, maxRanges = 10)'),
    solution: R`
      export function parseRanges(header, size, maxRanges = 10) {
        if (typeof header !== 'string') return null;
        const trimmed = header.trim();
        if (!trimmed.startsWith('bytes=')) return null;
        const parts = trimmed.slice(6).split(',').map((p) => p.trim());
        if (parts.length > maxRanges) throw new Error('too many ranges');
        const ranges = [];
        for (const part of parts) {
          const m = /^(\d*)-(\d*)$/.exec(part);
          if (!m || (m[1] === '' && m[2] === '')) return null;
          if (m[1] === '') {
            const n = Number(m[2]);
            if (n > 0 && size > 0) ranges.push({ start: Math.max(0, size - n), end: size - 1 });
            continue;
          }
          const start = Number(m[1]);
          if (m[2] !== '' && Number(m[2]) < start) return null;
          if (start >= size) continue;
          ranges.push({ start, end: m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1) });
        }
        if (ranges.length === 0) return { unsatisfiable: true };
        ranges.sort((a, b) => a.start - b.start);
        const merged = [{ ...ranges[0] }];
        for (const r of ranges.slice(1)) {
          const last = merged[merged.length - 1];
          if (r.start <= last.end + 1) last.end = Math.max(last.end, r.end);
          else merged.push({ ...r });
        }
        return merged;
      }
    `,
    tests: [
      t('resolves, sorts, and merges', R`${has('parseRanges')}
        assert.deepStrictEqual(mod.parseRanges('bytes=0-99, 200-299, -50', 1000), [{ start: 0, end: 99 }, { start: 200, end: 299 }, { start: 950, end: 999 }]);
        assert.deepStrictEqual(mod.parseRanges('bytes=500-600,0-10,550-700,11-20', 1000), [{ start: 0, end: 20 }, { start: 500, end: 700 }]);
        assert.deepStrictEqual(mod.parseRanges('bytes=900-,-200', 1000), [{ start: 800, end: 999 }]);
        assert.deepStrictEqual(mod.parseRanges('bytes=0-5', 1000), [{ start: 0, end: 5 }]);`),
      t('unsatisfiable parts are dropped', R`${has('parseRanges')}
        assert.deepStrictEqual(mod.parseRanges('bytes=2000-3000, 10-19', 1000), [{ start: 10, end: 19 }]);
        assert.deepStrictEqual(mod.parseRanges('bytes=2000-3000, -0', 1000), { unsatisfiable: true });`),
      t('malformed headers and limits', R`${has('parseRanges')}
        assert.equal(mod.parseRanges('bytes=0-10, x-5', 1000), null);
        assert.equal(mod.parseRanges('bytes=10-5', 1000), null);
        assert.equal(mod.parseRanges('chars=0-5', 1000), null);
        assert.equal(mod.parseRanges(undefined, 1000), null);
        const many = 'bytes=' + Array.from({ length: 11 }, (_, i) => i * 10 + '-' + (i * 10 + 1)).join(',');
        assert.throws(() => mod.parseRanges(many, 1000), /too many ranges/);
        assert.equal(mod.parseRanges(many, 1000, 20).length, 11);`),
    ],
    hints: ['Parse every part first; any malformed part invalidates the whole header.', 'Resolve parts with the same rules as `parseRange`, skipping unsatisfiable ones.', 'After sorting by start, merge when `r.start <= last.end + 1`.'],
    explanation: 'Merging overlapping and adjacent ranges stops a client from asking for the same bytes hundreds of times in one request, which is the amplification attack the limit also guards against. Dropping unsatisfiable parts but keeping the rest follows the HTTP rule that a request is unsatisfiable only if no part can be served.',
    skills: ['http-semantics', 'data-transformation'],
  }),
  codeEx({
    slug: 'if-range',
    title: 'Honor Range only if the file is unchanged',
    reviewOf: ref(M, 'range-requests', 'multi-range-challenge'),
    prompt: 'Export `serveConditional(buf, headers, etag)`. `headers` has lowercase keys (`range`, `if-range`); `etag` is the current strong ETag, such as `"v2"`. If `if-range` is present and is not exactly equal to `etag` (a weak `W/` tag never matches), ignore the Range header. Otherwise behave like `serveRange` (include it and `parseRange`). Every response also includes the header `ETag: <etag>`.',
    starter: S('serveConditional(buf, headers, etag)'),
    solution: PARSE_RANGE_FN + '\n\n' + SERVE_FN + '\n\n' + R`
      export function serveConditional(buf, headers, etag) {
        const ifRange = headers['if-range'];
        const range = ifRange !== undefined && ifRange !== etag ? undefined : headers.range;
        const res = serveRange(buf, range);
        return { ...res, headers: { ...res.headers, ETag: etag } };
      }
    `,
    tests: [
      t('matching If-Range serves the range', R`${has('serveConditional')}
        const buf = Buffer.from('version-two-content');
        const r = mod.serveConditional(buf, { range: 'bytes=0-6', 'if-range': '"v2"' }, '"v2"');
        assert.equal(r.status, 206);
        assert.equal(r.body.toString(), 'version');
        assert.equal(r.headers.ETag, '"v2"');
        assert.equal(r.headers['Content-Range'], 'bytes 0-6/19');`),
      t('stale or weak If-Range sends everything', R`${has('serveConditional')}
        const buf = Buffer.from('version-two-content');
        for (const ir of ['"v1"', 'W/"v2"']) {
          const r = mod.serveConditional(buf, { range: 'bytes=0-6', 'if-range': ir }, '"v2"');
          assert.equal(r.status, 200, 'If-Range ' + ir);
          assert.equal(r.body.length, 19);
          assert.deepStrictEqual(r.headers, { 'Accept-Ranges': 'bytes', 'Content-Length': '19', ETag: '"v2"' });
        }`),
      t('no If-Range behaves like serveRange', R`${has('serveConditional')}
        const buf = Buffer.from('abcdef');
        assert.equal(mod.serveConditional(buf, { range: 'bytes=-2' }, '"x"').body.toString(), 'ef');
        assert.equal(mod.serveConditional(buf, { range: 'bytes=10-' }, '"x"').status, 416);
        assert.equal(mod.serveConditional(buf, {}, '"x"').status, 200);`),
    ],
    hints: ['Decide which Range header to use first, then reuse `serveRange`.', 'Add `ETag` to whatever headers come back.'],
    explanation: 'If-Range turns "give me bytes 0-6" into "give me bytes 0-6 of the version I already have, or else the whole new file". A strong comparison is required because a weak ETag only promises semantic equivalence, not identical bytes, and splicing bytes needs identical bytes.',
    skills: ['http-semantics', 'caching'],
  }),
]);

// ---------- Lesson 2: binary metadata ----------

const IMG = R`
const png = (w, h) => { const b = Buffer.alloc(33); Buffer.from('89504e470d0a1a0a', 'hex').copy(b, 0); b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); b[24] = 8; b[25] = 6; return b; };
const chunk = (type, data) => { const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, 'latin1'); return Buffer.concat([head, data, Buffer.alloc(4)]); };
const gif = (w, h) => { const b = Buffer.alloc(13); b.write('GIF89a', 0, 'latin1'); b.writeUInt16LE(w, 6); b.writeUInt16LE(h, 8); return b; };
const bmp = (w, h) => { const b = Buffer.alloc(54); b.write('BM', 0, 'latin1'); b.writeUInt32LE(54, 10); b.writeUInt32LE(40, 14); b.writeInt32LE(w, 18); b.writeInt32LE(h, 22); return b; };
const seg = (marker, payload) => { const s = Buffer.alloc(4); s[0] = 0xff; s[1] = marker; s.writeUInt16BE(payload.length + 2, 2); return Buffer.concat([s, payload]); };
const sof = (marker, w, h) => { const p = Buffer.alloc(15); p[0] = 8; p.writeUInt16BE(h, 1); p.writeUInt16BE(w, 3); p[5] = 3; return seg(marker, p); };
`;

const PNG_SIZE_FN = R`
  function pngSize(buf) {
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (buf.length < 24 || !sig.every((b, i) => buf[i] === b)) return null;
    if (buf.toString('latin1', 12, 16) !== 'IHDR') return null;
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
`;

const GIF_SIZE_FN = R`
  function gifSize(buf) {
    if (buf.length < 10) return null;
    const head = buf.toString('latin1', 0, 6);
    if (head !== 'GIF87a' && head !== 'GIF89a') return null;
    return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  }
`;

const binaryMetadata = lesson('binary-metadata', 'Reading Image Metadata from Buffers', `
## Width and height without decoding pixels

Before you accept an image, you often need its dimensions: to reject a 50,000 x 50,000 "decompression bomb", to build an \`<img width height>\` tag, or to choose a thumbnail size. You do not need an image library for that. Every format stores the dimensions in its header at a known place, and a Buffer can read numbers straight out of bytes.

### Reading numbers from bytes

\`\`\`js
const b = Buffer.from([0x01, 0x02, 0x03, 0x04]);
b.readUInt8(0)       // 1
b.readUInt16BE(0)    // 0x0102 = 258    (big-endian: first byte is most significant)
b.readUInt16LE(0)    // 0x0201 = 513    (little-endian: first byte is least significant)
b.readUInt32BE(0)    // 0x01020304 = 16909060
\`\`\`

**Endianness** is part of each format's spec: PNG and JPEG are big-endian, GIF and BMP are little-endian. Reading with the wrong one gives plausible-looking but wrong numbers. Reading past the end throws a \`RangeError\` (\`ERR_OUT_OF_RANGE\`), so check lengths first.

### Worked example: PNG dimensions

\`\`\`text
offset  0-7   signature 89 50 4E 47 0D 0A 1A 0A
offset  8-11  length of the first chunk (13)       UInt32BE
offset 12-15  chunk type "IHDR"
offset 16-19  width                                UInt32BE
offset 20-23  height                               UInt32BE
\`\`\`

\`\`\`js
function pngSize(buf) {
  if (buf.length < 24 || !isPngSignature(buf)) return null;
  if (buf.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
\`\`\`

The length check comes before any read. The \`IHDR\` check confirms the structure before trusting the numbers. \`latin1\` decoding maps each byte to one character, so it is safe for 4-character ASCII tags.

### Formats with segments

JPEG and the rest of PNG are sequences of **segments** (chunks), each with a type and a length. To find something, read a header, then skip ahead by the length, repeating until you find the type you want. Every length comes from the file, so every skip must be bounds-checked: a malicious file can claim a length of 4 GB.

### Common mistakes

- Using the wrong endianness (GIF is little-endian).
- Reading before checking \`buf.length\`, which throws on short or truncated uploads.
- Trusting a segment length without checking it fits in the Buffer.
- Forgetting that a BMP height can be negative (rows stored top-down).
`, [
  quiz({
    slug: 'quiz-endianness',
    prompt: 'A Buffer holds the bytes `0A 00`. What does `readUInt16LE(0)` return?',
    options: ['10', '2560', '160', '0'],
    answer: 0,
    hints: ['Little-endian: the first byte is the least significant.'],
    explanation: 'Little-endian reads the first byte as the low byte: 0x000A = 10. Big-endian would read 0x0A00 = 2560. That factor of 256 is the typical symptom of the wrong endianness.',
  }),
  outputEx({
    slug: 'output-read-numbers',
    title: 'Reading integers from bytes',
    code: R`
      const b = Buffer.from([0x00, 0x00, 0x01, 0x2c, 0x80, 0x02]);
      console.log(b.readUInt32BE(0));
      console.log(b.readUInt16BE(2), b.readUInt16LE(2));
      console.log(b.readUInt8(4), b.readInt8(4));
      try {
        b.readUInt32BE(4);
      } catch (err) {
        console.log(err.code);
      }
    `,
    hints: ['0x012C is 300.', 'A signed 8-bit value of 0x80 is negative.'],
    explanation: '`00 00 01 2C` is 300 as a big-endian 32-bit number. The same two bytes `01 2C` read little-endian give 0x2C01 = 11265. `0x80` is 128 unsigned but -128 signed. Reading 4 bytes at offset 4 of a 6-byte Buffer goes out of bounds and throws `ERR_OUT_OF_RANGE`.',
  }),
  flashcard({
    slug: 'card-big-endian',
    front: 'What does "big-endian" mean, and which image formats use it?',
    back: 'The most significant byte comes first, so `01 02` is 258. PNG and JPEG store numbers big-endian; GIF and BMP use little-endian.',
    explanation: 'Network protocols are traditionally big-endian ("network byte order"), while many PC-era formats are little-endian.',
  }),
  codeEx({
    slug: 'png-size',
    title: 'PNG dimensions',
    prompt: 'Export `pngSize(buf)` returning `{ width, height }` read from the IHDR chunk of a PNG (both are UInt32BE at offsets 16 and 20), or `null` if the Buffer is shorter than 24 bytes, lacks the PNG signature, or the first chunk type (offset 12-15) is not `IHDR`.',
    starter: S('pngSize(buf)'),
    solution: PNG_SIZE_FN.replace('function pngSize', 'export function pngSize'),
    tests: [
      t('reads dimensions', R`${has('pngSize')}${IMG}
        assert.deepStrictEqual(mod.pngSize(png(640, 480)), { width: 640, height: 480 });
        assert.deepStrictEqual(mod.pngSize(png(1, 70000)), { width: 1, height: 70000 });`),
      t('rejects other data safely', R`${has('pngSize')}${IMG}
        assert.equal(mod.pngSize(Buffer.alloc(0)), null);
        assert.equal(mod.pngSize(png(10, 10).subarray(0, 20)), null, 'truncated');
        const wrong = png(10, 10); wrong.write('tEXt', 12, 'latin1');
        assert.equal(mod.pngSize(wrong), null);
        assert.equal(mod.pngSize(gif(10, 10)), null);`),
      t('dimensions are unsigned; every signature byte counts', R`${has('pngSize')}${IMG}
        assert.deepStrictEqual(mod.pngSize(png(4294967295, 1)), { width: 4294967295, height: 1 });
        assert.deepStrictEqual(mod.pngSize(Buffer.concat([png(7, 9), Buffer.alloc(50)])), { width: 7, height: 9 });
        const bad = png(5, 5); bad[6] = 0x00;
        assert.equal(mod.pngSize(bad), null);`),
    ],
    hints: ['Check the length first, then the 8 signature bytes, then the chunk type.', '`buf.readUInt32BE(16)` is the width.'],
    explanation: 'Validating length, signature, and chunk type before reading keeps the function safe on truncated or disguised input. The PNG spec requires IHDR to be the first chunk, so its position is fixed.',
  }),
  codeEx({
    slug: 'gif-size',
    title: 'GIF dimensions',
    prompt: 'Export `gifSize(buf)` returning `{ width, height }` for a GIF, or `null`. A GIF starts with `GIF87a` or `GIF89a`; the logical screen width and height follow as **little-endian** 16-bit numbers at offsets 6 and 8.',
    starter: S('gifSize(buf)'),
    solution: GIF_SIZE_FN.replace('function gifSize', 'export function gifSize'),
    tests: [
      t('reads little-endian dimensions', R`${has('gifSize')}${IMG}
        assert.deepStrictEqual(mod.gifSize(gif(10, 20)), { width: 10, height: 20 });
        assert.deepStrictEqual(mod.gifSize(gif(500, 65535)), { width: 500, height: 65535 });
        const old = gif(3, 4); old.write('GIF87a', 0, 'latin1');
        assert.deepStrictEqual(mod.gifSize(old), { width: 3, height: 4 });`),
      t('rejects non-GIF and short input', R`${has('gifSize')}${IMG}
        assert.equal(mod.gifSize(Buffer.from('GIF89a')), null);
        assert.equal(mod.gifSize(png(1, 1)), null);
        assert.equal(mod.gifSize(Buffer.from('GIF90a\x01\x00\x01\x00')), null);`),
      t('exactly 10 bytes is enough; width comes first', R`${has('gifSize')}${IMG}
        assert.deepStrictEqual(mod.gifSize(gif(7, 300).subarray(0, 10)), { width: 7, height: 300 });
        assert.equal(mod.gifSize(gif(7, 300).subarray(0, 9)), null);`),
    ],
    hints: ['Use `readUInt16LE`, not `BE`.', 'Ten bytes are needed to read both numbers.'],
    explanation: 'GIF comes from the PC world and stores numbers little-endian. Reading them big-endian turns a 10-pixel width into 2,560, a classic bug the next spot-the-bug item shows.',
  }),
  spotEx({
    slug: 'spot-gif-endianness',
    title: 'Giant GIFs',
    prompt: 'A 10 x 20 pixel GIF is reported as 2560 x 5120, and the upload is rejected as too large. Click the buggy line.',
    code: R`
      function gifSize(buf) {
        if (buf.length < 10) return null;
        const head = buf.toString('latin1', 0, 6);
        if (head !== 'GIF87a' && head !== 'GIF89a') return null;
        return { width: buf.readUInt16BE(6), height: buf.readUInt16BE(8) };
      }
    `,
    bugLines: [5],
    hints: ['2560 is 10 x 256.'],
    explanation: 'Line 5 reads the dimensions big-endian, but GIF stores them little-endian, so the bytes `0A 00` become 0x0A00 = 2560 instead of 10. Use `readUInt16LE`.',
    skills: ['debugging'],
  }),
  codeEx({
    slug: 'bmp-size',
    title: 'BMP dimensions and row order',
    prompt: 'Export `bmpSize(buf)` returning `{ width, height, topDown }` or `null`. A BMP starts with `BM`; width and height are **signed** little-endian 32-bit integers at offsets 18 and 22. A negative height means the rows are stored top-down: report `height` as a positive number and `topDown: true`. Return `null` if the Buffer is shorter than 26 bytes, lacks `BM`, or the width is not positive.',
    starter: S('bmpSize(buf)'),
    solution: R`
      export function bmpSize(buf) {
        if (buf.length < 26 || buf.toString('latin1', 0, 2) !== 'BM') return null;
        const width = buf.readInt32LE(18);
        const height = buf.readInt32LE(22);
        if (width <= 0 || height === 0) return null;
        return { width, height: Math.abs(height), topDown: height < 0 };
      }
    `,
    tests: [
      t('bottom-up and top-down', R`${has('bmpSize')}${IMG}
        assert.deepStrictEqual(mod.bmpSize(bmp(800, 600)), { width: 800, height: 600, topDown: false });
        assert.deepStrictEqual(mod.bmpSize(bmp(32, -16)), { width: 32, height: 16, topDown: true });`),
      t('invalid input', R`${has('bmpSize')}${IMG}
        assert.equal(mod.bmpSize(bmp(-5, 10)), null);
        assert.equal(mod.bmpSize(bmp(5, 10).subarray(0, 25)), null);
        assert.equal(mod.bmpSize(Buffer.alloc(54)), null);`),
      t('26 bytes is enough; zero width and a lowercase marker are rejected', R`${has('bmpSize')}${IMG}
        assert.deepStrictEqual(mod.bmpSize(bmp(2, -1).subarray(0, 26)), { width: 2, height: 1, topDown: true });
        assert.equal(mod.bmpSize(bmp(0, 5)), null);
        const lower = bmp(3, 3); lower.write('bm', 0, 'latin1');
        assert.equal(mod.bmpSize(lower), null);`),
    ],
    hints: ['`readInt32LE` (signed) reads negative values correctly; `readUInt32LE` would return about 4.29 billion.', "Read both numbers with `readInt32LE`, reject a width of 0 or less, then report `Math.abs(height)` with `topDown` set from whether the height was negative."],
    explanation: 'Signedness matters as much as endianness: the bytes for -16 read unsigned are 4,294,967,280. Normalizing to a positive height plus a flag gives callers one simple shape.',
  }),
  parsonsEx({
    slug: 'parsons-png-size',
    title: 'Assemble pngSize',
    prompt: 'Arrange the lines into `pngSize(buf)`. Assume `hasPngSignature(buf)` checks the 8 signature bytes.',
    lines: [
      'function pngSize(buf) {',
      '  if (buf.length < 24 || !hasPngSignature(buf)) return null;',
      "  if (buf.toString('latin1', 12, 16) !== 'IHDR') return null;",
      '  const width = buf.readUInt32BE(16);',
      '  const height = buf.readUInt32BE(20);',
      '  return { width, height };',
      '}',
    ],
    distractors: ['  const width = buf.readUInt32LE(16);'],
    hints: ['Check before you read.', 'Width comes before height in the IHDR chunk.'],
    explanation: 'Guards come first so no read can go out of bounds, then the two big-endian reads in file order. The distractor uses little-endian, which is wrong for PNG.',
  }),
  stepsEx({
    slug: 'worked-jpeg-segments',
    title: 'Walking JPEG segments',
    prompt: 'Find the dimensions in this JPEG header (hex): `FF D8 | FF E0 00 10 <14 bytes> | FF DB 00 43 <65 bytes> | FF C0 00 11 08 01 E0 02 80 03 ...`',
    steps: [
      { text: '`FF D8` is the start-of-image marker. The next marker starts at offset 2: `FF E0` (an APP0 segment), followed by a big-endian length `00 10` = 16.',
        question: 'Does the length 16 include the 2 marker bytes?', options: ['No; it counts itself (2 bytes) plus the payload', 'Yes, it counts the two marker bytes too, before the payload', 'It counts only the payload'], answer: 0 },
      { text: 'A JPEG segment length counts the two length bytes plus the payload, but not the `FF xx` marker. So the next marker is at 2 + 2 + 16 = 20. There we find `FF DB` (a quantization table) with length `00 43` = 67.',
        question: 'Where is the next marker?', options: ['20 + 2 + 67 = 89', '20 + 67 = 87', '20 + 4 + 67 = 91'], answer: 0 },
      { text: 'At offset 89: `FF C0`, a start-of-frame (SOF0) segment with length 17. Its payload is: precision (1 byte), height (2 bytes), width (2 bytes), components.',
        question: 'What are the dimensions?', options: ['height 0x01E0 = 480, width 0x0280 = 640', 'width 480, height 640', 'width 0x01E0, height 0x0280 little-endian'], answer: 0 },
      { text: 'After the precision byte `08`, height is `01 E0` = 480 and width is `02 80` = 640, both big-endian. Note the order: JPEG stores height first. The other SOF markers (C1, C2, ...) share this layout, except C4, C8, and CC, which are not frames.' },
    ],
    hints: ['Next marker = current + 2 (marker) + length.'],
    explanation: 'Segment walking is: read the marker, read the length, either use this segment or jump ahead by the length. Every jump must stay inside the Buffer, which the challenge requires.',
  }),
  codeEx({
    slug: 'png-chunks',
    title: 'List the chunks in a PNG',
    prompt: 'Export `pngChunks(buf)` returning `[{ type, length }]` for every chunk of a PNG, in order. After the 8-byte signature, each chunk is: length (UInt32BE), type (4 ASCII bytes), `length` bytes of data, and a 4-byte CRC. Stop after the `IEND` chunk. Throw `Error("not a png")` for a bad signature and `Error("truncated")` if a chunk header or its data plus CRC would run past the end of the Buffer, or if the data ends without `IEND`.',
    starter: S('pngChunks(buf)'),
    solution: R`
      export function pngChunks(buf) {
        const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
        if (buf.length < 8 || !sig.every((b, i) => buf[i] === b)) throw new Error('not a png');
        const out = [];
        let pos = 8;
        while (true) {
          if (pos + 8 > buf.length) throw new Error('truncated');
          const length = buf.readUInt32BE(pos);
          const type = buf.toString('latin1', pos + 4, pos + 8);
          if (pos + 12 + length > buf.length) throw new Error('truncated');
          out.push({ type, length });
          pos += 12 + length;
          if (type === 'IEND') return out;
        }
      }
    `,
    tests: [
      t('walks every chunk', R`${has('pngChunks')}${IMG}
        const file = Buffer.concat([png(4, 4), chunk('tEXt', Buffer.from('Author\0Ada')), chunk('IDAT', Buffer.alloc(20)), chunk('IEND', Buffer.alloc(0))]);
        assert.deepStrictEqual(mod.pngChunks(file), [{ type: 'IHDR', length: 13 }, { type: 'tEXt', length: 10 }, { type: 'IDAT', length: 20 }, { type: 'IEND', length: 0 }]);`),
      t('detects truncation and lies', R`${has('pngChunks')}${IMG}
        const good = Buffer.concat([png(4, 4), chunk('IEND', Buffer.alloc(0))]);
        assert.throws(() => mod.pngChunks(good.subarray(0, good.length - 2)), /truncated/);
        const liar = Buffer.concat([png(4, 4), chunk('IDAT', Buffer.alloc(8))]);
        liar.writeUInt32BE(0xfffffff0, 33);
        assert.throws(() => mod.pngChunks(liar), /truncated/);
        assert.throws(() => mod.pngChunks(Buffer.concat([png(4, 4)])), /truncated/);
        assert.throws(() => mod.pngChunks(gif(1, 1)), /not a png/);`),
      t('stops at IEND even when bytes follow', R`${has('pngChunks')}${IMG}
        const file = Buffer.concat([png(4, 4), chunk('IEND', Buffer.alloc(0)), Buffer.from([1, 2, 3])]);
        assert.deepStrictEqual(mod.pngChunks(file), [{ type: 'IHDR', length: 13 }, { type: 'IEND', length: 0 }]);`),
    ],
    hints: ['Each chunk occupies `12 + length` bytes in total.', 'Check `pos + 8` before reading the header and `pos + 12 + length` before accepting the chunk.'],
    explanation: 'The second check is the important one: a crafted file can claim a chunk length of nearly 4 GB, and code that trusts it will read out of bounds or allocate huge buffers. Bounds-checking every jump is the core habit of safe binary parsing.',
  }),
  codeEx({
    slug: 'pixel-budget',
    title: 'Reject decompression bombs',
    prompt: 'A small file can declare enormous dimensions, and decoding it would allocate gigabytes. Export `checkPixelBudget(buf, maxPixels)` returning `{ ok: true, width, height }` or `{ ok: false, reason }`. Read dimensions from PNG or GIF headers (include `pngSize` and `gifSize`). Reasons: `"unknown format"` if neither parser recognizes the data, `"zero dimension"` if width or height is 0, `"too many pixels"` if `width * height > maxPixels`.',
    starter: S('checkPixelBudget(buf, maxPixels)'),
    solution: PNG_SIZE_FN + '\n\n' + GIF_SIZE_FN + '\n\n' + R`
      export function checkPixelBudget(buf, maxPixels) {
        const dims = pngSize(buf) ?? gifSize(buf);
        if (!dims) return { ok: false, reason: 'unknown format' };
        if (dims.width === 0 || dims.height === 0) return { ok: false, reason: 'zero dimension' };
        if (dims.width * dims.height > maxPixels) return { ok: false, reason: 'too many pixels' };
        return { ok: true, width: dims.width, height: dims.height };
      }
    `,
    tests: [
      t('accepts normal images', R`${has('checkPixelBudget')}${IMG}
        assert.deepStrictEqual(mod.checkPixelBudget(png(1920, 1080), 25_000_000), { ok: true, width: 1920, height: 1080 });
        assert.deepStrictEqual(mod.checkPixelBudget(gif(100, 100), 10_000), { ok: true, width: 100, height: 100 });`),
      t('rejects bombs and junk', R`${has('checkPixelBudget')}${IMG}
        assert.deepStrictEqual(mod.checkPixelBudget(png(50000, 50000), 25_000_000), { ok: false, reason: 'too many pixels' });
        assert.deepStrictEqual(mod.checkPixelBudget(gif(100, 101), 10_000), { ok: false, reason: 'too many pixels' });
        assert.deepStrictEqual(mod.checkPixelBudget(png(0, 10), 100), { ok: false, reason: 'zero dimension' });
        assert.deepStrictEqual(mod.checkPixelBudget(Buffer.from('hello'), 100), { ok: false, reason: 'unknown format' });`),
      t('exactly maxPixels is allowed; a zero GIF height is a zero dimension', R`${has('checkPixelBudget')}${IMG}
        assert.deepStrictEqual(mod.checkPixelBudget(png(100, 100), 10000), { ok: true, width: 100, height: 100 });
        assert.deepStrictEqual(mod.checkPixelBudget(png(4, 4), 15), { ok: false, reason: 'too many pixels' });
        assert.deepStrictEqual(mod.checkPixelBudget(gif(5, 0), 100), { ok: false, reason: 'zero dimension' });`),
    ],
    hints: ['Try the PNG parser, then the GIF parser: `pngSize(buf) ?? gifSize(buf)`.', 'Compare the product with the budget.'],
    explanation: 'A 33-byte PNG header can claim 50,000 x 50,000 pixels, which is 10 GB of RGBA when decoded. Checking the header before handing the file to an image library is cheap and stops that attack. The budget is in pixels because memory use scales with pixels, not file size.',
    skills: ['crud-validation'],
  }),
  codeEx({
    slug: 'image-info',
    title: 'One entry point for image headers',
    prompt: 'Export `imageInfo(buf)` returning `{ type, width, height }` for PNG, GIF, or BMP data (`type` is `"png"`, `"gif"`, or `"bmp"`), or `null` for anything else. Use the header layouts from this lesson: PNG IHDR (UInt32BE at 16 and 20), GIF (UInt16LE at 6 and 8), BMP (`BM`, signed Int32LE at 18 and 22, report the absolute height). Every format check must be safe on short input.',
    starter: S('imageInfo(buf)'),
    solution: PNG_SIZE_FN + '\n\n' + GIF_SIZE_FN + '\n\n' + R`
      function bmpSize(buf) {
        if (buf.length < 26 || buf.toString('latin1', 0, 2) !== 'BM') return null;
        const width = buf.readInt32LE(18);
        const height = buf.readInt32LE(22);
        if (width <= 0 || height === 0) return null;
        return { width, height: Math.abs(height) };
      }

      export function imageInfo(buf) {
        const parsers = [['png', pngSize], ['gif', gifSize], ['bmp', bmpSize]];
        for (const [type, parse] of parsers) {
          const dims = parse(buf);
          if (dims) return { type, width: dims.width, height: dims.height };
        }
        return null;
      }
    `,
    tests: [
      t('identifies each format', R`${has('imageInfo')}${IMG}
        assert.deepStrictEqual(mod.imageInfo(png(300, 200)), { type: 'png', width: 300, height: 200 });
        assert.deepStrictEqual(mod.imageInfo(gif(16, 16)), { type: 'gif', width: 16, height: 16 });
        assert.deepStrictEqual(mod.imageInfo(bmp(64, -48)), { type: 'bmp', width: 64, height: 48 });`),
      t('unknown and short input', R`${has('imageInfo')}${IMG}
        assert.equal(mod.imageInfo(Buffer.from('%PDF-1.7')), null);
        assert.equal(mod.imageInfo(Buffer.alloc(0)), null);
        assert.equal(mod.imageInfo(Buffer.from('BM')), null);
        assert.equal(mod.imageInfo(png(1, 1).subarray(0, 23)), null);`),
      t('GIF87a, a bottom-up BMP, and a BMP with no width', R`${has('imageInfo')}${IMG}
        const old = gif(3, 4); old.write('GIF87a', 0, 'latin1');
        assert.deepStrictEqual(mod.imageInfo(old), { type: 'gif', width: 3, height: 4 });
        assert.deepStrictEqual(mod.imageInfo(bmp(10, 20)), { type: 'bmp', width: 10, height: 20 });
        assert.equal(mod.imageInfo(bmp(0, 5)), null);`),
    ],
    hints: ['Write one small parser per format, each returning `null` when it does not recognize the data.', 'Try them in turn and return the first match.'],
    explanation: 'A list of independent, defensive parsers is easy to extend with new formats. Because each parser checks its own signature and length, the order does not affect correctness, and short or unknown input falls through to `null`.',
  }),
  fillEx({
    slug: 'fill-buffer-reads',
    title: 'Pick the read method',
    prompt: 'Fill in the Buffer method for each format\'s 16-bit or 32-bit dimension fields.',
    template: "// PNG width: 32-bit big-endian at 16\nconst pngW = buf.___(16);\n// GIF width: 16-bit little-endian at 6\nconst gifW = buf.___(6);\n// JPEG SOF height: 16-bit big-endian\nconst jpgH = buf.___(sofOffset + 5);",
    blanks: [['readUInt32BE'], ['readUInt16LE'], ['readUInt16BE']],
    hints: ['The method name encodes size, signedness, and endianness.'],
    explanation: 'Buffer read methods spell out everything that matters: `UInt` vs `Int`, the bit width, and `BE` vs `LE`. Matching them to the format spec is most of the work of binary parsing.',
  }),
  matchEx({
    slug: 'match-dimension-locations',
    title: 'Where do the dimensions live?',
    prompt: 'Match each format with how its width and height are stored.',
    pairs: [
      ['PNG', 'IHDR chunk, UInt32BE at offsets 16 and 20'],
      ['GIF', 'UInt16LE at offsets 6 and 8'],
      ['BMP', 'signed Int32LE at offsets 18 and 22'],
      ['JPEG', 'inside the first SOF segment, height before width'],
    ],
    hints: ['Only one of them needs a segment walk.'],
    explanation: 'Three formats keep dimensions at fixed offsets; JPEG requires walking segments until a start-of-frame marker, because the segments before it vary in number and size.',
  }),
  codeEx({
    slug: 'jpeg-size-challenge',
    title: 'Challenge: JPEG dimensions',
    difficulty: 3,
    prompt: 'Export `jpegSize(buf)` returning `{ width, height }` or `null`:\n\n' +
      '- The data must start with `FF D8`.\n' +
      '- Then walk markers: each starts with `FF`; extra `FF` fill bytes before a marker are allowed and skipped. Markers `D0`-`D7` and `01` stand alone (no length). If you reach `D9` (end of image) or `DA` (start of scan) before a frame, return `null`.\n' +
      '- Every other marker is followed by a UInt16BE length that counts itself plus the payload. Markers `C0`-`CF`, **except** `C4`, `C8`, and `CC`, are start-of-frame: the payload is precision (1 byte), height (UInt16BE), width (UInt16BE).\n' +
      '- Return `null` (never throw) if a byte that should be `FF` is not, or if any length is below 2 or runs past the end of the Buffer.',
    starter: S('jpegSize(buf)'),
    solution: R`
      export function jpegSize(buf) {
        if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
        let i = 2;
        while (i < buf.length) {
          if (buf[i] !== 0xff) return null;
          while (i < buf.length && buf[i] === 0xff) i++;
          if (i >= buf.length) return null;
          const marker = buf[i++];
          if (marker === 0xd9 || marker === 0xda) return null;
          if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) continue;
          if (i + 2 > buf.length) return null;
          const len = buf.readUInt16BE(i);
          if (len < 2 || i + len > buf.length) return null;
          const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
          if (isFrame) {
            if (len < 7) return null;
            return { height: buf.readUInt16BE(i + 3), width: buf.readUInt16BE(i + 5) };
          }
          i += len;
        }
        return null;
      }
    `,
    tests: [
      t('finds SOF after other segments', R`${has('jpegSize')}${IMG}
        const file = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0')), seg(0xdb, Buffer.alloc(65)), seg(0xc4, Buffer.alloc(30)), sof(0xc0, 640, 480), Buffer.from([0xff, 0xd9])]);
        assert.deepStrictEqual(mod.jpegSize(file), { width: 640, height: 480 });`),
      t('progressive frames, fill bytes, standalone markers', R`${has('jpegSize')}${IMG}
        const file = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe1, Buffer.alloc(10)), Buffer.from([0xff, 0xff, 0xff]), Buffer.from([0xd0]), Buffer.from([0xff, 0x01]), sof(0xc2, 3000, 2000)]);
        assert.deepStrictEqual(mod.jpegSize(file), { width: 3000, height: 2000 });`),
      t('returns null on bad or truncated data', R`${has('jpegSize')}${IMG}
        const good = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe0, Buffer.alloc(14)), sof(0xc0, 10, 10)]);
        for (let cut = 0; cut < good.length; cut++) {
          assert.equal(mod.jpegSize(good.subarray(0, cut)), null, 'cut at ' + cut);
        }
        const scanFirst = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xda, Buffer.alloc(4)), sof(0xc0, 1, 1)]);
        assert.equal(mod.jpegSize(scanFirst), null);
        const liar = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.from([0xff, 0xe0, 0xff, 0xff]), Buffer.alloc(10)]);
        assert.equal(mod.jpegSize(liar), null);
        assert.equal(mod.jpegSize(Buffer.concat([Buffer.from([0xff, 0xd8, 0x00]), sof(0xc0, 1, 1)])), null);
        assert.equal(mod.jpegSize(Buffer.from([0x89, 0x50, 0x4e, 0x47])), null);`),
    ],
    hints: ['Keep an index `i`. At each step: expect `FF`, skip extra `FF`s, read the marker byte.', 'Standalone markers have no length; for the rest, read the length at `i` and jump `i += len`.', 'For a frame, height is at `i + 3` and width at `i + 5` (after the 2 length bytes and 1 precision byte).'],
    explanation: 'JPEG is the hardest of the common formats because the frame header can appear after any number of variable-length segments. A careful walk handles fill bytes, standalone markers, and the C4/C8/CC exceptions, and returns `null` instead of throwing on every truncation point, which the test proves by cutting the file at each byte.',
  }),
  codeEx({
    slug: 'png-text-chunks',
    title: 'Read PNG text metadata',
    reviewOf: ref(M, 'binary-metadata', 'jpeg-size-challenge'),
    prompt: 'PNG files can carry text metadata in `tEXt` chunks: a Latin-1 keyword, a zero byte, then Latin-1 text. Export `pngText(buf)` that walks the chunks (same layout as `pngChunks`: length, type, data, CRC; stop at `IEND`) and returns an object mapping each keyword to its text (a later duplicate keyword overwrites an earlier one). Return `null` for a bad signature, a truncated chunk, or missing `IEND`. A `tEXt` chunk with no zero byte is skipped.',
    starter: S('pngText(buf)'),
    solution: R`
      export function pngText(buf) {
        const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
        if (buf.length < 8 || !sig.every((b, i) => buf[i] === b)) return null;
        const out = {};
        let pos = 8;
        while (pos + 8 <= buf.length) {
          const length = buf.readUInt32BE(pos);
          const type = buf.toString('latin1', pos + 4, pos + 8);
          if (pos + 12 + length > buf.length) return null;
          if (type === 'IEND') return out;
          if (type === 'tEXt') {
            const data = buf.subarray(pos + 8, pos + 8 + length);
            const zero = data.indexOf(0);
            if (zero !== -1) out[data.toString('latin1', 0, zero)] = data.toString('latin1', zero + 1);
          }
          pos += 12 + length;
        }
        return null;
      }
    `,
    tests: [
      t('collects keywords', R`${has('pngText')}${IMG}
        const file = Buffer.concat([png(2, 2), chunk('tEXt', Buffer.from('Title\0Sunset', 'latin1')), chunk('IDAT', Buffer.alloc(5)), chunk('tEXt', Buffer.from('Author\0Zoë', 'latin1')), chunk('tEXt', Buffer.from('broken', 'latin1')), chunk('tEXt', Buffer.from('Title\0Dawn', 'latin1')), chunk('IEND', Buffer.alloc(0))]);
        assert.deepStrictEqual(mod.pngText(file), { Title: 'Dawn', Author: 'Zoë' });`),
      t('nothing to read and bad data', R`${has('pngText')}${IMG}
        const plain = Buffer.concat([png(1, 1), chunk('IEND', Buffer.alloc(0))]);
        assert.deepStrictEqual(mod.pngText(plain), {});
        assert.equal(mod.pngText(plain.subarray(0, plain.length - 1)), null);
        assert.equal(mod.pngText(Buffer.concat([png(1, 1)])), null);
        assert.equal(mod.pngText(gif(1, 1)), null);`),
      t('empty text, zero bytes inside text, nothing after IEND', R`${has('pngText')}${IMG}
        const file = Buffer.concat([png(1, 1), chunk('tEXt', Buffer.from('Comment\0', 'latin1')), chunk('tEXt', Buffer.from('Key\0a\0b', 'latin1')), chunk('IEND', Buffer.alloc(0)), chunk('tEXt', Buffer.from('Late\0x', 'latin1'))]);
        assert.deepStrictEqual(mod.pngText(file), { Comment: '', Key: 'a\0b' });`),
    ],
    hints: ['Reuse the chunk walk, with a bounds check before using each chunk.', 'Inside a `tEXt` chunk, `data.indexOf(0)` finds the separator.'],
    explanation: 'The same bounds-checked walk as the JPEG challenge, applied to PNG chunks, extracts metadata such as titles and authors. Text chunks are also where unexpected personal data hides, which is why many upload pipelines strip metadata before publishing images.',
  }),
]);

export default module_(M, 'Range Requests & Binary Metadata', [rangeRequests, binaryMetadata]);
