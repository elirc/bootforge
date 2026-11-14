import { quiz, writtenEx, reviewEx, branchEx, estimateEx, traceStateEx, retrieve, code } from '../_lib.mjs';
import { t, PRE } from './_fs.mjs';

// Wave 15 core shape for Files, Uploads & Streams (c11, round 2): one explain-back per core lesson, retrievals of the
// node-core mechanisms this course builds on (stream.pipeline, SHA-256 uses, temp-then-rename), one core new-format
// item per module, the image-metadata trivia trimmed to the bounds-checking skill, and stronger tests for survivors.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills = ['streams'] }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

export const EXPLAIN_BACKS = {
  'streams-backpressure/readable-writable': explain({
    slug: 'explain-stream-large',
    title: 'Explain: stream instead of buffering',
    prompt: 'In 2–3 sentences, explain when a server should stream data instead of buffering it, and what consuming a Readable with `for await` gives you.',
    solution:
      'Large files and query results are streamed in chunks so memory stays flat whatever the size; buffering a 2 GB upload into one Buffer can take the process down. for await reads chunk by chunk, waits for each, and destroys the stream if you break out early, so the source can close its cursor or file.',
    rubric: [
      { id: 'when', label: 'Streams large files or results so memory stays flat.' },
      { id: 'why', label: 'Says buffering the whole payload can exhaust memory.' },
      { id: 'for-await', label: 'Says for await reads chunk by chunk and an early break destroys the stream (cleanup).' },
    ],
    hints: ['What is the memory cost of a 2 GB upload read with collectBuffer?'],
    explanation: 'Streaming turns "memory proportional to the file" into "memory proportional to one chunk", which is the difference between a server that survives a large upload and one that does not.',
  }),
  'streams-backpressure/backpressure': explain({
    slug: 'explain-backpressure',
    title: 'Explain: backpressure and pipeline()',
    prompt: 'In 2–3 sentences, explain what backpressure is and why `pipeline()` is the default way to connect streams.',
    solution:
      'When write() returns false the destination\'s buffer is full, and the producer must wait for drain or memory grows without bound. pipeline() does that waiting, forwards an error from any stage, and destroys every stream on failure, so nothing hangs or leaks file handles.',
    rubric: [
      { id: 'false', label: 'Says write() returning false means wait for drain.' },
      { id: 'why-memory', label: 'Says ignoring it lets buffered data grow without bound.' },
      { id: 'pipeline', label: 'Says pipeline waits, forwards errors and destroys all streams on failure.' },
    ],
    hints: ['What does .pipe() do when the source errors?'],
    explanation: 'Backpressure is flow control between stages. pipeline() is flow control plus error handling plus cleanup, which is why hand-written write loops are the exception.',
  }),
  'transforms/transform-basics': explain({
    slug: 'explain-chunks-not-lines',
    title: 'Explain: chunks are not records',
    prompt: 'In 2–3 sentences, explain why a Transform cannot treat each chunk as a line or record, and what `flush()` is for.',
    solution:
      'Chunks break wherever the network or file system decides, even inside a line or a multi-byte character, so a transform keeps the unfinished tail in a buffer and joins it with the next chunk. flush() runs after the last chunk to emit what is still buffered, otherwise the final line is lost.',
    rubric: [
      { id: 'boundaries', label: 'Says chunk boundaries fall anywhere, including mid-line or mid-character.' },
      { id: 'carry', label: 'Carries the partial tail over to the next chunk.' },
      { id: 'why-flush', label: 'Says flush emits the leftover at the end, or the last line is lost.' },
    ],
    hints: ['Where does "red\\ngr" end?'],
    explanation: 'Every text-processing Transform is a small state machine over a buffer. Tests that feed one character at a time are how you prove it.',
  }),
  'transforms/csv-parsing': explain({
    slug: 'explain-csv',
    title: 'Explain: why CSV needs a parser',
    prompt: 'In 2–3 sentences, explain why CSV needs a real parser rather than `split(",")`, and how an import should report bad rows.',
    solution:
      'CSV fields can be quoted and contain commas, doubled quotes and newlines, so split(",") shifts columns as soon as one name has a comma. A streaming parser tracks quote state across chunks, and the import validates each record and reports bad rows with line numbers instead of stopping the whole file.',
    rubric: [
      { id: 'quotes', label: 'Names quoted fields with commas, doubled quotes or newlines.' },
      { id: 'state', label: 'Says the parser tracks quote state (across chunks).' },
      { id: 'why-rows', label: 'Validates per row and reports bad rows with line numbers rather than failing everything.' },
    ],
    hints: ['How many fields does "Smith, Jr.",42 have?'],
    explanation: 'CSV looks trivial and is not. The parser handles the format; the import handles the data, one row at a time, with errors a person can act on.',
  }),
  'multipart-uploads/multipart': explain({
    slug: 'explain-multipart',
    title: 'Explain: parsing multipart uploads',
    prompt: 'In 2–3 sentences, explain how a multipart/form-data body is structured, and why an upload parser must work on bytes with limits.',
    solution:
      'Parts are separated by --boundary lines; each has headers, a blank line, then content up to the CRLF before the next delimiter. Files are binary, so the parser works on Buffers, never strings, and enforces part counts and per-file size limits while reading, because the client controls every byte.',
    rubric: [
      { id: 'structure', label: 'Describes boundary delimiters, part headers, a blank line and the content.' },
      { id: 'bytes', label: 'Parses Buffers, not decoded strings (binary files).' },
      { id: 'why-limits', label: 'Enforces part and size limits while reading because the client controls the body.' },
    ],
    hints: ['What does toString("utf8") do to a PNG?'],
    explanation: 'The format is simple; the discipline is in treating it as hostile bytes with a budget.',
    skills: ['streams', 'uploads'],
  }),
  'multipart-uploads/upload-validation': explain({
    slug: 'explain-validate-upload',
    title: 'Explain: what decides an upload',
    prompt: 'In 2–3 sentences, explain what should decide whether an uploaded file is accepted, and why.',
    solution:
      'The bytes decide: a size limit enforced while streaming, magic-byte sniffing against an allowlist of types, and a generated storage name. The filename and Content-Type are chosen by the client, so trusting them lets a script named photo.png through or a path like ../../app.js escape the upload folder.',
    rubric: [
      { id: 'bytes', label: 'Sniffs magic bytes against an allowlist and limits size while streaming.' },
      { id: 'name', label: 'Stores under a generated name, never the client\'s filename.' },
      { id: 'why', label: 'Says filename and Content-Type are client-controlled, so trusting them is unsafe.' },
    ],
    hints: ['Who wrote filename="photo.png"?'],
    explanation: 'Every upload field except the bytes is a claim. Validation reads the bytes, bounds them, and keeps the client\'s strings out of paths.',
    skills: ['uploads', 'security'],
  }),
  'storage-hashing/hashing-streams': explain({
    slug: 'explain-hash-while-streaming',
    title: 'Explain: hashing while streaming',
    prompt: 'In 2–3 sentences, explain how to compute a file\'s SHA-256 while storing it, and what the hash is good for.',
    solution:
      'Feed every chunk to one hash object with update() as it flows to storage and call digest() once at the end, so the data is read only once. The hash identifies the content: it verifies integrity on download, detects duplicates and can serve as the storage key.',
    rubric: [
      { id: 'incremental', label: 'Uses one hash object, update per chunk, digest once at the end.' },
      { id: 'one-pass', label: 'Hashes in the same pass that stores the data.' },
      { id: 'why', label: 'Names a use: integrity checks, dedupe or content-addressed keys.' },
    ],
    hints: ['What happens if you call digest() inside the loop?'],
    explanation: 'Hashing is free when it rides along with the copy you were doing anyway, and the result answers "is this the same file?" forever after.',
  }),
  'storage-hashing/content-addressed': explain({
    slug: 'explain-cas',
    title: 'Explain: content-addressed storage',
    prompt: 'In 2–3 sentences, explain how content-addressed storage names blobs, what it gives you, and when a blob may be deleted.',
    solution:
      'Each blob is stored under the hash of its bytes, so identical uploads share one blob and a key never points at changed content, which allows immutable caching. Because blobs are shared, deleting a file only drops a reference; the blob is garbage-collected when no file references it.',
    rubric: [
      { id: 'key', label: 'Names blobs by the hash of their bytes.' },
      { id: 'gives', label: 'Mentions dedupe and immutable caching (or integrity).' },
      { id: 'why-refs', label: 'Deletes a blob only when no file references it, because blobs are shared.' },
    ],
    hints: ['Two users upload the same PDF; one deletes it. What happens to the other?'],
    explanation: 'Content addressing moves identity from names to bytes. Names become pointers, which is exactly why deletion becomes reference counting.',
  }),
  'ranges-metadata/range-requests': explain({
    slug: 'explain-ranges',
    title: 'Explain: serving ranges and user files',
    prompt: 'In 2–3 sentences, explain how a server answers a Range request, and what headers it sends with user-uploaded files.',
    solution:
      'A satisfiable range gets 206 with Content-Range: bytes start-end/size and only those bytes (end inclusive); a start past the end gets 416 with bytes */size. User files also get an explicit Content-Type, nosniff and Content-Disposition: attachment for risky types, because browsers would otherwise run them.',
    rubric: [
      { id: '206', label: 'Answers 206 with Content-Range and the inclusive byte range.' },
      { id: '416', label: 'Answers 416 (bytes */size) for an unsatisfiable range.' },
      { id: 'why-headers', label: 'Sends explicit type, nosniff or attachment for user files, because browsers may execute them.' },
    ],
    hints: ['How many bytes is bytes=0-499?'],
    explanation: 'Ranges make seeking and resumable downloads work; the safety headers make serving strangers\' files survivable.',
    skills: ['http-semantics', 'uploads'],
  }),
  'ranges-metadata/binary-metadata': explain({
    slug: 'explain-binary-headers',
    title: 'Explain: reading untrusted binary headers',
    prompt: 'In 2–3 sentences, explain how to read dimensions from an untrusted image header safely.',
    solution:
      'Check that the Buffer is long enough and the signature matches before reading, then read the fields with the format\'s endianness. The values come from the file, so they are bounded too: a tiny PNG can declare 50,000 × 50,000 pixels, and decoding it would allocate gigabytes.',
    rubric: [
      { id: 'length', label: 'Checks length and signature before any read.' },
      { id: 'endian', label: 'Reads with the format\'s endianness.' },
      { id: 'why-budget', label: 'Bounds declared sizes (pixel budget) because the file can claim anything.' },
    ],
    hints: ['What does a 200-byte decompression bomb claim?'],
    explanation: 'Offsets are looked up; the habit of distrusting every number in a file is what you keep.',
    skills: ['binary-data', 'security'],
  }),
};

// ---------- New items ----------

const quizTempRename = quiz({
  slug: 'quiz-temp-then-rename',
  prompt: 'A blob store writes each upload straight to `blobs/<hash>`. During a large upload, a download of the same key returns half a file. Which pattern from course 8 fixes it?',
  options: [
    "Write to a temp file in the same folder, then rename it into place",
    "Lock the whole blobs folder for as long as any upload is in progress",
    "Check the file size before every download and retry when it is short",
    "Store uploads in memory",
  ],
  answer: 0,
  hints: ['Which file-system operation replaces a file in one step?'],
  explanation: 'A rename within one folder (one volume) is atomic: readers see the old file or the complete new one, never a partial write. Here it also solves the naming problem: the hash is known only after the last byte.',
  skills: ['streams', 'storage'],
});

const branchExportMemory = branchEx({
  slug: 'branch-export-memory',
  title: 'Debug: the export that eats memory',
  prompt: 'Since the "export all orders" button shipped, the API process grows to **3 GB** during exports of large accounts and is killed by the container limit.',
  steps: [
    { text: 'A heap snapshot during an export shows hundreds of thousands of CSV line Buffers queued inside the HTTP response.', options: [
      { text: 'Look at how the handler writes rows to the response', correct: true, result: 'The handler loops `for (const row of rows) res.write(toCsvLine(row));` and ignores what write() returns.' },
      { text: 'Raise the container memory limit to 8 GB', result: 'The next large account needs 9 GB.' },
      { text: 'Add an index to the orders table', result: 'The query gets faster, which fills the response buffer even faster.' },
    ] },
    { text: 'The client downloads at 2 MB/s while the database produces rows at 80 MB/s. write() has been returning false since the first second.', question: 'What is the fix?', options: [
      { text: 'Stream rows through a CSV Transform into res with pipeline()', correct: true, result: 'Memory stays under 60 MB: the cursor pauses whenever the response buffer is full.' },
      { text: 'Collect the whole CSV into one string, then send it in one write', result: 'Memory now spikes even higher, all at once.' },
      { text: 'Add a sleep of 10 ms after every write', result: 'Slower on fast clients, still unbounded on slow ones.' },
    ] },
    { text: 'Exports are flat now. When a user closes the tab mid-export, the database cursor stays open for minutes.', options: [
      { text: 'Rely on pipeline: a destroyed response destroys the source, which closes the cursor', correct: true, result: 'Closing the tab now ends the query within a second.' },
      { text: 'Add a nightly job that kills long queries', result: 'Cursors still pile up all day.' },
      { text: 'Ignore it: the cursor finishes eventually', result: 'Under load, open cursors exhaust the connection pool.' },
    ] },
  ],
  resolution: 'Replaced the write loop with pipeline(rowStream, toCsv(), res): backpressure pauses the cursor, and a closed connection destroys the whole chain.',
  tier: 'core',
  skills: ['streams', 'debugging'],
  explanation: 'Unbounded memory during a download is almost always ignored backpressure. pipeline() fixes it and adds the cleanup on disconnect that a hand-written loop forgets.',
});

const traceLineSplitter = await traceStateEx({
  slug: 'trace-line-splitter',
  title: 'Trace: carrying a partial line',
  prompt: 'Step through a line splitter that receives three chunks. Give the values at each checkpoint.',
  code: code`
    const chunks = ['red\\ngr', 'een\\nblu', 'e'];
    let buffer = '';
    const lines = [];
    for (const chunk of chunks) {
      buffer += chunk;
      const parts = buffer.split('\\n');
      buffer = parts.pop();
      lines.push(...parts);
    }
    if (buffer) lines.push(buffer);
    console.log(lines.join('|'));
  `,
  probes: { 8: ['buffer', 'lines.length'] },
  ask: [{ line: 8, visit: 1 }, { line: 8, visit: 2 }, { line: 8, visit: 3 }],
  tier: 'core',
  skills: ['streams'],
  explanation: 'After each chunk the last piece of the split is unfinished, so it waits in the buffer. The final "blue" is emitted only after the loop: that is the job flush() does in a Transform.',
});

const reviewAvatarUpload = reviewEx({
  slug: 'review-avatar-upload',
  title: 'Review: the avatar upload handler',
  prompt: 'A teammate wrote the avatar upload endpoint. Flag the lines that trust the client or put the server at risk, and tag them.',
  code: code`
    export async function uploadAvatar(req, res, { storage }) {
      const body = await readAll(req);
      const file = parseMultipart(body, getBoundary(req.headers['content-type']))[0];
      if (!file.contentType.startsWith('image/')) return res.status(415).end();
      const path = 'public/avatars/' + file.filename;
      await storage.write(path, file.data);
      res.json({ url: '/' + path });
    }
  `,
  issues: [
    { match: 'await readAll(req)', category: 'performance', note: 'Buffers the whole body with no size limit: one 5 GB request takes the process down. Stream it with a byte limit enforced while reading.' },
    { match: "file.contentType.startsWith('image/')", category: 'security', note: 'The part\'s Content-Type is written by the client. Sniff the magic bytes and check them against an allowlist (png, jpeg).' },
    { match: "'public/avatars/' + file.filename", category: 'security', note: 'The client\'s filename becomes a path inside the web root: ../ escapes the folder and a .html file is served as a page. Store under a generated name outside the web root.' },
  ],
  tier: 'core',
  hints: ['For each value, ask who chose it.'],
  explanation: 'Three classic upload holes in three lines: unbounded buffering, trusting the declared type, and paths built from user input. The fixes are the lesson\'s rules: limits while streaming, sniff and allowlist, generated names.',
  skills: ['uploads', 'security'],
});

const estDedupe = estimateEx({
  slug: 'est-dedupe-savings',
  title: 'Estimate: what does deduplication save?',
  prompt: 'A document app stores **2 million uploads a month**, averaging **3 MB** each. About **40%** are exact copies of files that are already stored (the same contract sent to many people). **Estimate the storage content addressing saves per month, in GB.**',
  unit: 'GB/month',
  answer: 2400,
  chain: '- 2,000,000 × 3 MB = 6,000,000 MB = 6,000 GB uploaded per month\n- 40% are duplicates: 0.4 × 6,000 GB ≈ 2,400 GB not stored again\n- About 2.4 TB a month, growing every month the data is kept',
  decides: 'Worth the reference counting: at object-storage prices the saving pays for the extra bookkeeping within the first month.',
  tier: 'core',
  skills: ['storage', 'estimation'],
});

const reviewFileDownload = reviewEx({
  slug: 'review-file-download',
  title: 'Review: a download endpoint with ranges',
  prompt: 'This handler serves user-uploaded files and adds Range support for video seeking. Flag the lines that are wrong or unsafe, and tag them.',
  code: code`
    export function downloadHandler(req, res, files) {
      const file = files.get(req.params.key);
      res.setHeader('Content-Type', file.declaredType);
      const m = /^bytes=(\\d+)-(\\d+)$/.exec(req.headers.range ?? '');
      if (m) {
        const start = Number(m[1]);
        const end = Number(m[2]);
        res.status(206).setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + file.data.length);
        return res.end(file.data.subarray(start, end));
      }
      res.end(file.data);
    }
  `,
  issues: [
    { match: 'const file = files.get(req.params.key);', category: 'bug', note: 'A missing key crashes on file.declaredType. Answer 404 first.' },
    { match: "res.setHeader('Content-Type', file.declaredType);", category: 'security', note: 'The type the uploader declared is served as is: an "image" that is really HTML runs in your origin. Use the sniffed type, add nosniff, and attachment for risky types.' },
    { match: 'const end = Number(m[2]);', category: 'bug', note: 'No checks: a start past the end should be 416 with bytes */size, an end past the file must be clamped, and end < start is not a valid range.' },
    { match: 'file.data.subarray(start, end)', category: 'bug', note: 'Range ends are inclusive; subarray\'s end is exclusive, so the last byte of every range is dropped. Use end + 1.' },
  ],
  tier: 'core',
  hints: ['How many bytes is bytes=0-499, and what does subarray(0, 499) return?'],
  explanation: 'Serving files mixes two contracts: HTTP ranges (inclusive ends, 206 and 416) and the browser\'s willingness to execute what you serve. Both fail quietly until a video skips or a "PNG" runs script.',
  skills: ['http-semantics', 'uploads', 'security'],
});

const ADDED = {
  'streams-backpressure/backpressure': [branchExportMemory],
  'transforms/transform-basics': [traceLineSplitter],
  'multipart-uploads/upload-validation': [reviewAvatarUpload],
  'storage-hashing/content-addressed': [estDedupe],
  'ranges-metadata/range-requests': [reviewFileDownload],
};

const OPENERS = {
  'storage-hashing/content-addressed': [retrieve('node-core/node-patterns/atomic-file-write', quizTempRename)],
};

const RETRIEVE = {
  'streams-backpressure/readable-writable': { 'output-for-await': ['node-core/node-patterns/stream-pipeline'] },
  'streams-backpressure/backpressure': { 'parsons-safe-copy': ['node-core/node-patterns/stream-pipeline'] },
  'storage-hashing/hashing-streams': { 'output-incremental-hash': ['node-core/node-patterns/hash-ids-passwords'] },
};

const CORE = {
  'streams-backpressure/backpressure': ['write-all'],
  'transforms/transform-basics': ['line-splitter-transform'],
  'multipart-uploads/upload-validation': ['detect-type'],
  'storage-hashing/content-addressed': ['shard-path'],
  'ranges-metadata/range-requests': ['parse-range'],
  'ranges-metadata/binary-metadata': ['png-size', 'pixel-budget'],
};

/** Removed: image-format trivia (B: trim) and the lab's text-mode vocabulary fills and GIF drill. */
const REMOVE = {
  'ranges-metadata/binary-metadata': ['gif-size', 'bmp-size', 'worked-jpeg-segments', 'png-chunks', 'image-info', 'jpeg-size-challenge', 'png-text-chunks', 'fill-buffer-reads', 'match-dimension-locations', 'spot-gif-endianness'],
  'practice-lab/fill-in': ['fill-backpressure-text', 'fill-cas-text'],
  'practice-lab/parsons': ['parsons-gif-size'],
};

// ---------- Stronger tests for mutation survivors ----------

const cases = (fn, name, rows) => ({
  name,
  code: rows.map(([args, expect]) => `assert.deepStrictEqual(mod.${fn}(...${JSON.stringify(args)}), ${JSON.stringify(expect)});`).join('\n'),
});
const PNG24 = "const png24 = (w, h) => { const b = Buffer.alloc(24); Buffer.from('89504e470d0a1a0a', 'hex').copy(b, 0); b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };";
const SIGS = "const JPEG3 = Buffer.from('ffd8ff', 'hex'); const WEBP12 = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]); const WAVE12 = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE')]);";
const NO_CLOSE = "const noClose = Buffer.from('--B\\r\\nContent-Disposition: form-data; name=\"a\"\\r\\n\\r\\nxyz');";
const BUF10 = "const buf = Buffer.from('0123456789');";

export const EXTRA_TESTS = {
  'streams-backpressure/readable-writable/stream-from-buffer': [t('a chunk size of 1 is valid', `${PRE}
    assert.deepStrictEqual((await collect(mod.streamFromBuffer(Buffer.from('ab'), 1))).map(String), ['a', 'b']);`)],
  'streams-backpressure/readable-writable/take-first': [t('n = 1 takes exactly one chunk', `${PRE}
    assert.deepStrictEqual((await mod.takeFirst(Readable.from(['a', 'b', 'c']), 1)).map(String), ['a']);`)],
  'streams-backpressure/backpressure/concat-sources': [t('resolves only after the destination has finished', `${PRE}
    let finished = false;
    const dest = new Writable({ write(c, e, cb) { cb(); }, final(cb) { setImmediate(() => { finished = true; cb(); }); } });
    await mod.concatInto([Readable.from(['a']), Readable.from(['b'])], dest);
    assert.equal(finished, true, 'await the finish event');`)],
  'transforms/csv-parsing/parse-csv': [cases('parseCsv', 'rows with a single field are rows too', [[['a\nb'], [['a'], ['b']]]])],
  'transforms/csv-parsing/parse-csv-errors': [cases('safeParseCsv', 'single-field rows and a trailing newline', [
    [['x\ny'], { ok: true, rows: [['x'], ['y']] }],
    [['a\n'], { ok: true, rows: [['a']] }],
  ])],
  'transforms/csv-parsing/csv-parser-challenge': [t('rows with a single field are emitted', `${PRE}
    const out = [];
    await pipeline(Readable.from([Buffer.from('a\\nb')]), mod.createCsvParser(), new Writable({ objectMode: true, write(r, e, cb) { out.push(r); cb(); } }));
    assert.deepStrictEqual(out, [['a'], ['b']]);`)],
  'multipart-uploads/multipart/split-parts': [t('a missing closing delimiter or a bad delimiter suffix is malformed', `${NO_CLOSE}
    assert.throws(() => mod.splitParts(noClose, 'B'), { message: 'malformed body' });
    assert.throws(() => mod.splitParts(Buffer.from('--B-X\\r\\n'), 'B'), { message: 'malformed body' });
    assert.throws(() => mod.splitParts(Buffer.from('--B\\rX\\r\\n--B--\\r\\n'), 'B'), { message: 'malformed body' });`)],
  'multipart-uploads/multipart/extract-file': [t('a missing closing delimiter is an error', `${NO_CLOSE}
    assert.throws(() => mod.extractFile(noClose, 'multipart/form-data; boundary=B', 'a'));`)],
  'multipart-uploads/multipart/parse-form-challenge': [t('a part without a blank line is malformed', `
    const body = Buffer.from('--B\\r\\nContent-Disposition: form-data; name="a"\\r\\nxyz\\r\\n--B--\\r\\n');
    assert.throws(() => mod.parseForm(body, 'multipart/form-data; boundary=B', { maxParts: 5, maxFileBytes: 100 }), { message: 'malformed part' });`)],
  'multipart-uploads/upload-validation/detect-type': [t('a buffer exactly as long as a signature matches it', `${SIGS}
    assert.equal(mod.detectType(JPEG3), 'jpeg');
    assert.equal(mod.detectType(WEBP12), 'webp');
    assert.equal(mod.detectType(WAVE12), null);`)],
  'multipart-uploads/upload-validation/extension-of': [cases('extensionOf', 'a one-letter stem still has an extension', [[['a.png'], 'png']])],
  'multipart-uploads/upload-validation/validate-upload': [t('a file exactly at maxBytes with an exact-length signature passes', `${SIGS}
    assert.deepStrictEqual(mod.validateUpload({ filename: 'a.jpg', declaredType: 'image/jpeg', data: JPEG3 }, { maxBytes: 3, allowed: ['jpeg'] }), { ok: true, type: 'jpeg' });
    assert.deepStrictEqual(mod.validateUpload({ filename: 'a.webp', declaredType: 'image/webp', data: WEBP12 }, { maxBytes: 12, allowed: ['webp'] }), { ok: true, type: 'webp' });`)],
  'multipart-uploads/upload-validation/type-guard-challenge': [t('a 12-byte WEBP passes; RIFF without WEBP does not', `${PRE}\n${SIGS}
    const guard = mod.createTypeGuard(['webp']);
    const out = [];
    await pipeline(Readable.from([WEBP12]), guard, new Writable({ write(c, e, cb) { out.push(c); cb(); } }));
    assert.equal(guard.detectedType, 'webp');
    assert.deepStrictEqual(Buffer.concat(out), WEBP12);
    await assert.rejects(pipeline(Readable.from([WAVE12]), mod.createTypeGuard(['webp']), new Writable({ write(c, e, cb) { cb(); } })), { message: 'unsupported file type' });`)],
  'multipart-uploads/upload-validation/check-upload-stream': [t('12 bytes are enough to decide; exactly maxBytes is allowed', `${PRE}\n${SIGS}
    assert.deepStrictEqual(await mod.inspectUpload(Readable.from([WEBP12]), { allowed: ['webp'], maxBytes: 12 }), { type: 'webp', size: 12 });`)],
  'storage-hashing/content-addressed/shard-path': [t('the shortest valid key is depth * width + 1 characters', `
    assert.equal(mod.shardPath('abcde', 2, 2), 'ab/cd/abcde');
    assert.throws(() => mod.shardPath('abcd', 2, 2), { message: 'invalid key' });`)],
  'ranges-metadata/range-requests/parse-range': [cases('parseRange', 'single-byte ranges, a 1-byte resource, end before start', [
    [['bytes=5-5', 10], { start: 5, end: 5 }],
    [['bytes=0-0', 1], { start: 0, end: 0 }],
    [['bytes=1500-1000', 1000], null],
  ])],
  'ranges-metadata/range-requests/parse-content-range': [cases('parseContentRange', 'a one-byte range', [[['bytes 5-5/10'], { start: 5, end: 5, size: 10 }]])],
  'ranges-metadata/range-requests/serve-range': [t('one-byte ranges and a one-byte suffix', `${BUF10}
    assert.equal(mod.serveRange(buf, 'bytes=5-5').body.toString(), '5');
    assert.equal(mod.serveRange(buf, 'bytes=-1').body.toString(), '9');
    assert.equal(mod.serveRange(buf, 'bytes=8-3').status, 200, 'end < start is not a usable range');`)],
  'ranges-metadata/range-requests/if-range': [t('a start exactly at the size is unsatisfiable; one-byte ranges work', `${BUF10}
    assert.equal(mod.serveConditional(buf, { range: 'bytes=10-' }, '"v"').status, 416);
    assert.equal(mod.serveConditional(buf, { range: 'bytes=-1' }, '"v"').body.toString(), '9');
    assert.equal(mod.serveConditional(buf, { range: 'bytes=4-4' }, '"v"').body.toString(), '4');
    assert.equal(mod.serveConditional(Buffer.from('x'), { range: 'bytes=0-0' }, '"v"').status, 206);`)],
  'ranges-metadata/range-requests/multi-range-challenge': [t('one-byte parts and an empty resource', `
    assert.deepStrictEqual(mod.parseRanges('bytes=5-5', 10), [{ start: 5, end: 5 }]);
    assert.deepStrictEqual(mod.parseRanges('bytes=0-1', 0), { unsatisfiable: true });
    assert.equal(mod.parseRanges('bytes=6-2', 10), null);`)],
  'ranges-metadata/range-requests/range-stream': [t('start 0 is valid', `${PRE}
    assert.deepStrictEqual((await collect(mod.rangeStream(Buffer.from('abc'), 0, 1, 1))).map(String), ['a', 'b']);`)],
  'ranges-metadata/binary-metadata/png-size': [t('a 24-byte PNG header is enough', `${PNG24}
    assert.deepStrictEqual(mod.pngSize(png24(640, 480)), { width: 640, height: 480 });
    assert.equal(mod.pngSize(png24(640, 480).subarray(0, 23)), null);`)],
  'ranges-metadata/binary-metadata/pixel-budget': [t('a 1-pixel-high image is valid; a 24-byte header is enough', `${PNG24}
    assert.deepStrictEqual(mod.checkPixelBudget(png24(10, 1), 100), { ok: true, width: 10, height: 1 });`)],
};

/** Adds explain-backs and new items, wraps retrievals, marks core picks and removes cut items (mutates). */
export function applyCoreShape(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    if (REMOVE[key]) {
      for (const slug of REMOVE[key]) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`files-streams: no exercise ${key}/${slug} to remove`);
      l.exercises = l.exercises.filter((e) => !REMOVE[key].includes(e.id));
    }
    if (ADDED[key]) l.exercises = [...l.exercises, ...ADDED[key]];
    if (EXPLAIN_BACKS[key]) l.exercises = [...l.exercises, EXPLAIN_BACKS[key]];
    for (const slug of CORE[key] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`files-streams: no exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`${key}/${ex.id}`); }
    }
    const wraps = RETRIEVE[key];
    if (wraps) {
      for (const slug of Object.keys(wraps)) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`files-streams: no exercise ${key}/${slug} to wrap`);
      l.exercises = l.exercises.map((e) => {
        if (!wraps[e.id]) return e;
        const [idea, tier] = wraps[e.id];
        return retrieve(idea, tier ? { ...e, tier } : e);
      });
    }
    if (OPENERS[key]) l.exercises = [...OPENERS[key], ...l.exercises];
    if (wraps || OPENERS[key]) l.exercises = [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)];
  }
  const unused = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (unused.length) throw new Error(`files-streams: EXTRA_TESTS for unknown exercises: ${unused.join(', ')}`);
  return course;
}
