import { createHash } from 'node:crypto';
import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { t, has, ref, S, SA, R, PRE } from './_fs.mjs';

const M = 'storage-hashing';

// Build-time helpers: expected digests are computed here and baked into the tests.
const sha = (data, enc = 'hex') => createHash('sha256').update(data).digest(enc);

// ---------- Lesson 1: hashing while streaming ----------

const hashingStreams = lesson('hashing-streams', 'Hashing While Streaming', `
## One pass, constant memory

The Node.js Core course hashed whole strings. Uploads are streams, and you do not want to hold a 4 GB video in memory just to hash it. A hash object from \`node:crypto\` is **incremental**: feed it chunks with \`update()\` as they arrive, and call \`digest()\` once at the end.

\`\`\`js
import { createHash } from 'node:crypto';

const h = createHash('sha256');
h.update('ab');
h.update('c');
h.digest('hex') === createHash('sha256').update('abc').digest('hex');  // true
\`\`\`

The result depends only on the bytes, not on how they were chunked. That is what lets you hash data **while** it streams to storage, instead of reading it twice.

### Worked example: hash a stream

\`\`\`js
async function hashStream(readable) {
  const h = createHash('sha256');
  for await (const chunk of readable) h.update(chunk);
  return h.digest('hex');
}
\`\`\`

One hash object lives for the whole stream. Each chunk updates it. \`digest\` is called once, after the loop, and returns 64 hex characters (32 bytes). Calling \`digest\` a second time, or \`update\` after it, throws, because the hash is finalized.

### Where digests show up

- **Storage keys**: the next lesson stores files under their SHA-256.
- **Integrity checks**: compare the digest of what you received with the one the client or manifest promised.
- **ETags**: an HTTP response can carry \`ETag: "<hash>"\`. When the client sends it back in \`If-None-Match\` and it still matches, reply \`304 Not Modified\` with no body.
- **Subresource Integrity**: \`sha256-<base64 digest>\`, as used in \`<script integrity>\`.

### Common mistakes

- Hashing each chunk separately and combining the results. That gives a different value for every chunking.
- Calling \`digest()\` inside the loop.
- Decoding chunks to strings before hashing. Binary data changes, so the hash changes.
- Mixing up encodings: hex is 64 characters, base64 is 44 (with \`=\` padding), base64url has no padding.
`, [
  quiz({
    slug: 'quiz-incremental',
    prompt: 'A 3-chunk upload is hashed with one `createHash("sha256")` object, calling `update(chunk)` per chunk and `digest()` once. A second server receives the same bytes in 7 chunks. Do the digests match?',
    options: ['Yes, the digest depends only on the bytes and their order', 'No, the chunk count changes the digest', 'Only if every chunk has the same size, so the hash blocks line up', 'Only with base64 output'],
    answer: 0,
    hints: ['`update` appends to the same running computation.'],
    explanation: 'Incremental hashing is defined to equal hashing the concatenated input, so chunk boundaries never matter. Hashing chunks separately and combining the digests is a different, chunking-dependent function.',
  }),
  outputEx({
    slug: 'output-incremental-hash',
    title: 'Incremental digests',
    code: R`
      import { createHash } from 'node:crypto';

      const whole = createHash('sha256').update('hello world').digest('hex');
      const h = createHash('sha256');
      for (const part of ['hel', 'lo w', 'orld']) h.update(part);
      const parts = h.digest('hex');
      console.log(whole === parts);
      console.log(whole.length, createHash('sha256').update('x').digest('base64').length);
      try {
        h.digest('hex');
      } catch (err) {
        console.log(err.code);
      }
    `,
    hints: ['Hex uses 2 characters per byte; SHA-256 has 32 bytes.', 'A hash object can only be finalized once.'],
    explanation: 'The chunked and whole digests are identical. A SHA-256 digest is 32 bytes: 64 hex characters, or 44 base64 characters with padding. Calling `digest` again on a finalized hash throws an error with the code `ERR_CRYPTO_HASH_FINALIZED`.',
  }),
  flashcard({
    slug: 'card-digest-once',
    front: 'Why must you call `digest()` only once, after the last `update()`?',
    back: '`digest()` finalizes the hash object. Later `update()` or `digest()` calls throw `ERR_CRYPTO_HASH_FINALIZED`. Feed every chunk first, then digest.',
    explanation: 'If you need intermediate digests, `hash.copy()` gives an independent copy you can finalize without ending the original.',
  }),
  codeEx({
    slug: 'hash-stream',
    title: 'Hash a stream',
    prompt: 'Export `async function hashStream(readable, algorithm = "sha256")` that resolves to the hex digest of every byte in the stream, using one hash object updated per chunk.',
    starter: SA('hashStream(readable, algorithm = "sha256")', "import { createHash } from 'node:crypto';"),
    solution: R`
      import { createHash } from 'node:crypto';

      export async function hashStream(readable, algorithm = 'sha256') {
        const h = createHash(algorithm);
        for await (const chunk of readable) h.update(chunk);
        return h.digest('hex');
      }
    `,
    tests: [
      t('matches the whole-buffer digest for any chunking', R`${has('hashStream')}${PRE}
        const data = Buffer.from('the quick brown fox jumps over the lazy dog');
        const parts = [data.subarray(0, 1), data.subarray(1, 20), data.subarray(20)];
        assert.equal(await mod.hashStream(Readable.from(parts)), '${sha('the quick brown fox jumps over the lazy dog')}');
        assert.equal(await mod.hashStream(Readable.from([data])), '${sha('the quick brown fox jumps over the lazy dog')}');`),
      t('empty stream and other algorithms', R`${has('hashStream')}${PRE}
        assert.equal(await mod.hashStream(Readable.from([])), '${sha('')}');
        assert.equal(await mod.hashStream(Readable.from([Buffer.from('abc')]), 'sha1'), '${createHash('sha1').update('abc').digest('hex')}');`),
      t('string chunks hash as UTF-8; other algorithms work', R`${has('hashStream')}${PRE}
        assert.equal(await mod.hashStream(Readable.from(['caf', 'é'])), '${sha('café')}');
        assert.equal(await mod.hashStream(Readable.from([Buffer.from('a'), Buffer.from('b')]), 'sha512'), '${createHash('sha512').update('ab').digest('hex')}');`),
    ],
    hints: ['Create the hash before the loop.', 'Call `digest("hex")` once, after the loop.'],
    explanation: 'Memory use is one chunk plus the hash state, whatever the file size. The empty-stream case matters: the SHA-256 of zero bytes is a fixed, well-known value, not an error.',
    skills: ['streams'],
  }),
  codeEx({
    slug: 'hashing-passthrough',
    title: 'Hash data as it flows to storage',
    prompt: 'Export `createHasher(algorithm = "sha256")` returning a Transform that passes every chunk through unchanged and updates a hash. When the input ends (in `flush`), set a `digest` property on the stream to the hex digest and a `bytes` property to the total byte count. Before that, `digest` is `null`.',
    starter: S('createHasher(algorithm = "sha256")', "import { Transform } from 'node:stream';\nimport { createHash } from 'node:crypto';"),
    solution: R`
      import { Transform } from 'node:stream';
      import { createHash } from 'node:crypto';

      export function createHasher(algorithm = 'sha256') {
        const h = createHash(algorithm);
        let bytes = 0;
        const stream = new Transform({
          transform(chunk, encoding, callback) {
            h.update(chunk);
            bytes += chunk.length;
            callback(null, chunk);
          },
          flush(callback) {
            stream.digest = h.digest('hex');
            stream.bytes = bytes;
            callback();
          },
        });
        stream.digest = null;
        stream.bytes = 0;
        return stream;
      }
    `,
    tests: [
      t('digest is ready after pipeline', R`${has('createHasher')}${PRE}
        const hasher = mod.createHasher();
        assert.equal(hasher.digest, null);
        const w = sink();
        await pipeline(Readable.from([Buffer.from('upload '), Buffer.from('body')]), hasher, w);
        assert.equal(Buffer.concat(w.chunks).toString(), 'upload body');
        assert.equal(hasher.digest, '${sha('upload body')}');
        assert.equal(hasher.bytes, 11);`),
      t('binary data and algorithm choice', R`${has('createHasher')}${PRE}
        const bin = Buffer.from([0, 255, 128, 10, 13]);
        const hasher = mod.createHasher('md5');
        await pipeline(Readable.from([bin.subarray(0, 2), bin.subarray(2)]), hasher, sink());
        assert.equal(hasher.digest, '${createHash('md5').update(Buffer.from([0, 255, 128, 10, 13])).digest('hex')}');`),
      t('digest stays null until the input ends; empty input works', R`${has('createHasher')}${PRE}
        const h1 = mod.createHasher();
        await pipeline(Readable.from([]), h1, sink());
        assert.equal(h1.digest, '${sha('')}');
        assert.equal(h1.bytes, 0);
        const h2 = mod.createHasher();
        h2.resume();
        h2.write(Buffer.from('ab'));
        await new Promise((res) => setImmediate(res));
        assert.equal(h2.digest, null, 'not final until the input ends');
        h2.end();
        await once(h2, 'end');
        assert.equal(h2.digest, '${sha('ab')}');
        assert.equal(h2.bytes, 2);`),
    ],
    hints: ['`update` in `transform`, `digest` in `flush`.', 'Pass the original chunk on with `callback(null, chunk)`.'],
    explanation: 'Placing the hasher between the upload and the storage writer computes the content hash in the same pass that saves the file. `flush` is the right moment to finalize, because it runs only after every chunk has gone through.',
    skills: ['streams'],
  }),
  fnEx({
    slug: 'sri-hash',
    title: 'A Subresource Integrity value',
    prompt: 'Export `integrityFor(content)` returning the SRI string for a UTF-8 string: `"sha256-"` followed by the **base64** (not hex) SHA-256 digest of the content.',
    fn: 'integrityFor',
    cases: [
      { args: ['alert(1)'], expect: 'sha256-' + sha('alert(1)', 'base64') },
      { args: [''], expect: 'sha256-' + sha('', 'base64') },
      { args: ['console.log("é")'], expect: 'sha256-' + sha('console.log("é")', 'base64') },
    ],
    starter: S('integrityFor(content)', "import { createHash } from 'node:crypto';"),
    solution: R`
      import { createHash } from 'node:crypto';

      export function integrityFor(content) {
        return 'sha256-' + createHash('sha256').update(content, 'utf8').digest('base64');
      }
    `,
    hints: ['`digest("base64")` gives the encoding SRI uses.', "Hash the string's UTF-8 bytes (the default for `update` with a string) and put `sha256-` in front of the base64 digest, with no separator or padding changes."],
    explanation: 'Browsers compare this value against the downloaded file before running it, so a tampered CDN copy is refused. The format names the algorithm so it can be upgraded later.',
  }),
  fnEx({
    slug: 'if-none-match',
    title: 'Does If-None-Match match?',
    prompt: 'Export `isNotModified(ifNoneMatch, etag)` returning `true` when a response can be `304 Not Modified`. `ifNoneMatch` is the request header value (or `undefined`); `etag` is the current ETag, such as `"abc123"` with quotes. Rules: `*` matches anything; otherwise the header is a comma-separated list, and it matches if any entry equals the ETag after removing an optional `W/` prefix from **both** sides (weak comparison). Surrounding spaces do not matter.',
    fn: 'isNotModified',
    cases: [
      { args: ['"abc123"', '"abc123"'], expect: true },
      { args: ['"old", "abc123"', '"abc123"'], expect: true },
      { args: ['W/"abc123"', '"abc123"'], expect: true },
      { args: ['"abc123"', 'W/"abc123"'], expect: true },
      { args: ['*', '"anything"'], expect: true },
      { args: ['"abc124"', '"abc123"'], expect: false },
      { args: ['abc123', '"abc123"'], expect: false },
      { args: [undefined, '"abc123"'], expect: false },
    ],
    starter: S('isNotModified(ifNoneMatch, etag)'),
    solution: R`
      export function isNotModified(ifNoneMatch, etag) {
        if (!ifNoneMatch) return false;
        if (ifNoneMatch.trim() === '*') return true;
        const strip = (s) => s.trim().replace(/^W\//, '');
        const current = strip(etag);
        return ifNoneMatch.split(',').some((entry) => strip(entry) === current);
      }
    `,
    hints: ['Normalize each entry: trim, then drop a leading `W/`.', 'The quotes are part of the ETag; `abc123` without quotes does not match `"abc123"`.'],
    explanation: 'Content hashes make excellent ETags: same bytes, same tag. A matching `If-None-Match` lets the server skip sending the body, saving bandwidth on every revalidation. Weak comparison is what HTTP specifies for `If-None-Match`.',
    skills: ['http-semantics', 'caching'],
  }),
  stepsEx({
    slug: 'worked-hash-while-uploading',
    title: 'Hashing during an upload',
    prompt: 'An upload must be stored and its SHA-256 recorded, without reading the data twice.',
    steps: [
      { text: 'The slow way: write the upload to storage, then read it back to hash it. That doubles the I/O for every file.',
        question: 'Where can the hash be computed instead?', options: ['In a Transform between the upload and the storage writer', 'In the storage writer, by reading the file back after `finish`', 'From the Content-Length header'], answer: 0 },
      { text: 'Build `pipeline(upload, hasher, storageWriter)`. The hasher calls `update` on every chunk it passes through.',
        question: 'When is the digest available?', options: ['After the pipeline resolves, because flush has run', 'After the first chunk', 'Before the upload starts, from the declared Content-Length'], answer: 0 },
      { text: 'The hasher finalizes in `flush`, which runs after the last chunk. Once `await pipeline(...)` resolves, `hasher.digest` holds the hex digest.',
        question: 'The client sent a header `X-Checksum-SHA256`. What do you do with it?', options: ['Compare it with the computed digest and reject on mismatch', 'Store it as the digest without checking, since the client computed it', 'Ignore it'], answer: 0 },
      { text: 'Compare the client\'s value with the digest you computed. A mismatch means the bytes were damaged or tampered with in transit; delete the stored object and reply with an error. The value you computed is the only one you store.' },
    ],
    hints: ['Hash in the middle of the pipeline.'],
    explanation: 'A pass-through hasher adds integrity checking at almost no cost. Clients can still send a checksum, but it is something to verify, never something to trust.',
    skills: ['streams'],
  }),
  parsonsEx({
    slug: 'parsons-hash-stream',
    title: 'Assemble hashStream',
    prompt: 'Arrange the lines into `hashStream(readable)`, which returns the SHA-256 hex digest of a stream.',
    lines: [
      'async function hashStream(readable) {',
      "  const h = createHash('sha256');",
      '  for await (const chunk of readable) {',
      '    h.update(chunk);',
      '  }',
      "  return h.digest('hex');",
      '}',
    ],
    distractors: ["    h.update(chunk.toString('utf8'));", "  const h = createHash('sha256').update(readable);"],
    hints: ['One hash object, updated with raw chunks.'],
    explanation: 'The hash is created once, updated with every raw chunk, and finalized after the loop. Decoding chunks to UTF-8 first would change binary data and break multi-byte characters at chunk boundaries.',
    skills: ['streams'],
  }),
  spotEx({
    slug: 'spot-digest-in-loop',
    title: 'Crash on the second chunk',
    prompt: 'Small files hash fine, but any upload that arrives in more than one chunk crashes with `ERR_CRYPTO_HASH_FINALIZED`. Click the buggy line.',
    code: R`
      async function checksum(readable) {
        const h = createHash('sha256');
        let digest = '';
        for await (const chunk of readable) {
          h.update(chunk);
          digest = h.digest('hex');
        }
        return digest;
      }
    `,
    bugLines: [6],
    hints: ['What happens to a hash object after `digest()`?'],
    explanation: 'Line 6 finalizes the hash after the first chunk, so the next `update` on line 5 throws. The bug is on line 6 even though the error is raised on line 5. Move `digest` after the loop: `return h.digest("hex");`.',
    skills: ['debugging', 'streams'],
  }),
  codeEx({
    slug: 'chunk-manifest',
    title: 'A chunk manifest for resumable uploads',
    prompt: 'Resumable uploads send a file in fixed-size chunks and verify each one. Export `buildManifest(buf, chunkSize)` returning `{ size, chunkSize, chunks, root }`: `chunks` is an array of SHA-256 hex digests, one per `chunkSize` slice (last may be shorter); `root` is the SHA-256 hex of the chunk digests joined with `"\\n"`. An empty Buffer has `chunks: []`.',
    starter: S('buildManifest(buf, chunkSize)', "import { createHash } from 'node:crypto';"),
    solution: R`
      import { createHash } from 'node:crypto';

      export function buildManifest(buf, chunkSize) {
        const chunks = [];
        for (let i = 0; i < buf.length; i += chunkSize) {
          chunks.push(createHash('sha256').update(buf.subarray(i, i + chunkSize)).digest('hex'));
        }
        const root = createHash('sha256').update(chunks.join('\n')).digest('hex');
        return { size: buf.length, chunkSize, chunks, root };
      }
    `,
    tests: [
      t('per-chunk digests and root', R`${has('buildManifest')}
        const m = mod.buildManifest(Buffer.from('aaaabbbbcc'), 4);
        assert.deepStrictEqual(m, ${JSON.stringify({ size: 10, chunkSize: 4, chunks: [sha('aaaa'), sha('bbbb'), sha('cc')], root: sha([sha('aaaa'), sha('bbbb'), sha('cc')].join('\n')) })});`),
      t('empty and single chunk', R`${has('buildManifest')}
        assert.deepStrictEqual(mod.buildManifest(Buffer.alloc(0), 4), ${JSON.stringify({ size: 0, chunkSize: 4, chunks: [], root: sha('') })});
        assert.deepStrictEqual(mod.buildManifest(Buffer.from('xy'), 8).chunks, ${JSON.stringify([sha('xy')])});`),
      t('a length that is an exact multiple adds no empty chunk', R`${has('buildManifest')}
        assert.deepStrictEqual(mod.buildManifest(Buffer.from('abcd'), 4), ${JSON.stringify({ size: 4, chunkSize: 4, chunks: [sha('abcd')], root: sha(sha('abcd')) })});
        assert.deepStrictEqual(mod.buildManifest(Buffer.from('abcdefgh'), 4).chunks, ${JSON.stringify([sha('abcd'), sha('efgh')])});`),
    ],
    hints: ['Slice with `subarray(i, i + chunkSize)` and hash each slice with a fresh hash object.', 'The root hashes the text of the digests, not the original data.'],
    explanation: 'Per-chunk digests let a client resume after a failure by re-sending only chunks the server does not have, and verify each one independently. The root digest summarizes the whole manifest, so one value identifies the full file layout.',
    skills: ['streams'],
  }),
  fillEx({
    slug: 'fill-hash-api',
    title: 'The hash API',
    prompt: 'Complete the incremental hash.',
    template: "const h = crypto.___('sha256');\nfor (const chunk of chunks) h.___(chunk);\nconst hex = h.___('hex');",
    blanks: [['createHash'], ['update'], ['digest']],
    hints: ['Create, update, finalize.'],
    explanation: '`createHash` makes the hash object, `update` feeds it bytes as many times as you like, and `digest` finalizes it into an encoded string.',
  }),
  matchEx({
    slug: 'match-digest-encodings',
    title: 'Digest encodings',
    prompt: 'Match each SHA-256 digest form with its description.',
    pairs: [
      ['`digest("hex")`', '64 characters, 0-9 and a-f'],
      ['`digest("base64")`', '44 characters ending in ='],
      ['`digest("base64url")`', '43 URL-safe characters, no padding'],
      ['`digest()`', 'a 32-byte Buffer'],
      ['`sha256-` + base64', 'a Subresource Integrity value'],
    ],
    hints: ['32 bytes is the raw size; encodings only change how it is written.'],
    explanation: 'All of these are the same 32 bytes written differently. Hex is common for storage keys, base64url for URLs and tokens, and base64 for SRI.',
  }),
  codeEx({
    slug: 'verifier-challenge',
    title: 'Challenge: an integrity-checking stream',
    difficulty: 3,
    prompt: 'Export `createVerifier(expected)` returning a Transform that passes bytes through unchanged and checks them against `expected` when the input ends. `expected` is either a 64-character hex SHA-256 digest (any letter case) or an SRI string `sha256-<base64>`. If the digest does not match, fail the stream with `Error("integrity check failed")`; if `expected` is in neither format, throw `Error("unsupported checksum format")` immediately from `createVerifier`.',
    starter: S('createVerifier(expected)', "import { Transform } from 'node:stream';\nimport { createHash } from 'node:crypto';"),
    solution: R`
      import { Transform } from 'node:stream';
      import { createHash } from 'node:crypto';

      export function createVerifier(expected) {
        let want;
        if (/^[0-9a-f]{64}$/i.test(expected)) want = Buffer.from(expected, 'hex');
        else if (/^sha256-[A-Za-z0-9+/]{43}=$/.test(expected)) want = Buffer.from(expected.slice(7), 'base64');
        else throw new Error('unsupported checksum format');
        const h = createHash('sha256');
        return new Transform({
          transform(chunk, encoding, callback) {
            h.update(chunk);
            callback(null, chunk);
          },
          flush(callback) {
            const got = h.digest();
            callback(got.equals(want) ? null : new Error('integrity check failed'));
          },
        });
      }
    `,
    tests: [
      t('accepts matching hex and SRI values', R`${has('createVerifier')}${PRE}
        const parts = [Buffer.from('chunk one, '), Buffer.from('chunk two')];
        for (const expected of ['${sha('chunk one, chunk two')}', '${sha('chunk one, chunk two').toUpperCase()}', 'sha256-${sha('chunk one, chunk two', 'base64')}']) {
          const w = sink();
          await pipeline(Readable.from(parts), mod.createVerifier(expected), w);
          assert.equal(Buffer.concat(w.chunks).toString(), 'chunk one, chunk two');
        }`),
      t('rejects tampered data', R`${has('createVerifier')}${PRE}
        await assert.rejects(pipeline(Readable.from([Buffer.from('chunk one, chunk tw0')]), mod.createVerifier('${sha('chunk one, chunk two')}'), sink()), /integrity check failed/);
        await assert.rejects(pipeline(Readable.from([Buffer.from('x')]), mod.createVerifier('sha256-${sha('y', 'base64')}'), sink()), /integrity check failed/);`),
      t('rejects unknown formats up front', R`${has('createVerifier')}
        assert.throws(() => mod.createVerifier('md5-abc'), /unsupported checksum format/);
        assert.throws(() => mod.createVerifier('${sha('a').slice(0, 63)}'), /unsupported checksum format/);`),
    ],
    hints: ['Parse `expected` into raw bytes first: hex with `Buffer.from(s, "hex")`, SRI with `Buffer.from(s.slice(7), "base64")`.', 'Compare raw digests with `buf.equals`, which sidesteps letter case and encoding differences.', 'Report a mismatch from `flush` with `callback(new Error(...))`.'],
    explanation: 'Converting both forms to raw bytes means one comparison handles hex of any case and base64. Failing in `flush` makes `pipeline` reject, so the caller can discard what was written. Validating the format up front turns a typo into an immediate, clear error instead of a confusing mismatch later.',
    skills: ['streams', 'error-handling'],
  }),
  codeEx({
    slug: 'multi-digest',
    title: 'Several digests in one pass',
    reviewOf: ref(M, 'hashing-streams', 'verifier-challenge'),
    prompt: 'A storage service records both an MD5 (for legacy clients) and a SHA-256 of each upload. Export `async function digests(readable, algorithms)` that reads the stream **once** and resolves to an object mapping each algorithm name to its hex digest, plus `bytes` with the total size.',
    starter: SA('digests(readable, algorithms)', "import { createHash } from 'node:crypto';"),
    solution: R`
      import { createHash } from 'node:crypto';

      export async function digests(readable, algorithms) {
        const hashes = algorithms.map((a) => [a, createHash(a)]);
        let bytes = 0;
        for await (const chunk of readable) {
          bytes += chunk.length;
          for (const [, h] of hashes) h.update(chunk);
        }
        const out = { bytes };
        for (const [name, h] of hashes) out[name] = h.digest('hex');
        return out;
      }
    `,
    tests: [
      t('computes every digest in one pass', R`${has('digests')}${PRE}
        let reads = 0;
        async function* src() { for (const p of ['legacy ', 'and ', 'modern']) { reads++; yield Buffer.from(p); } }
        const got = await mod.digests(Readable.from(src()), ['md5', 'sha256', 'sha1']);
        assert.deepStrictEqual(got, ${JSON.stringify({ bytes: 17, md5: createHash('md5').update('legacy and modern').digest('hex'), sha256: sha('legacy and modern'), sha1: createHash('sha1').update('legacy and modern').digest('hex') })});
        assert.equal(reads, 3);`),
      t('empty input', R`${has('digests')}${PRE}
        assert.deepStrictEqual(await mod.digests(Readable.from([]), ['sha256']), { bytes: 0, sha256: '${sha('')}' });`),
      t('bytes counts bytes, not chunks; no algorithms still reads', R`${has('digests')}${PRE}
        assert.deepStrictEqual(await mod.digests(Readable.from([Buffer.from('é'), Buffer.from('z')]), ['md5']), { bytes: 3, md5: '${createHash('md5').update('éz').digest('hex')}' });
        assert.deepStrictEqual(await mod.digests(Readable.from([Buffer.from('abc')]), []), { bytes: 3 });`),
    ],
    hints: ['Create one hash object per algorithm before reading.', 'Update all of them with each chunk.'],
    explanation: 'Like the verifier, this keeps hashing inside the single streaming pass. Several hash objects can consume the same chunk; reading the source once per algorithm would multiply I/O and is impossible for a network stream that cannot be replayed.',
    skills: ['streams'],
  }),
]);

// ---------- Lesson 2: content-addressed storage ----------

const STORE_PRE = `
const { createHash } = await import('node:crypto');
const sha = (b) => createHash('sha256').update(b).digest('hex');
`;

const contentAddressed = lesson('content-addressed', 'Content-Addressed Storage', `
## Name the file by what is in it

In **content-addressed storage** (CAS), the key of a stored object is the hash of its bytes. Git stores every file this way, and so do many artifact stores, image caches, and backup tools.

\`\`\`text
put(bytes)  -> key = sha256(bytes)  -> blobs[key] = bytes
get(key)    -> blobs[key]
\`\`\`

Several useful properties follow:

- **Deduplication is free.** The same bytes always produce the same key, so a file uploaded by 1,000 users is stored once.
- **Blobs are immutable.** Changing the content changes the key, so an object at a key never changes. Responses can be cached forever (\`Cache-Control: public, max-age=31536000, immutable\`).
- **Integrity is checkable.** Re-hash a blob and compare with its key to detect corruption.

Human-facing names live in a separate **metadata** layer: \`{ path: "reports/q3.pdf", key: "9f86..." }\`. Many paths can point to one blob, so deleting a path must not delete the blob until nothing references it. That is **reference counting** plus **garbage collection**.

### Worked example: a tiny blob store

\`\`\`js
function createBlobStore() {
  const blobs = new Map();
  return {
    put(buf) {
      const key = createHash('sha256').update(buf).digest('hex');
      if (!blobs.has(key)) blobs.set(key, Buffer.from(buf));
      return key;
    },
    get(key) {
      const b = blobs.get(key);
      return b ? Buffer.from(b) : null;
    },
  };
}
\`\`\`

\`put\` hashes the bytes and stores a **copy** only if the key is new; a second identical upload just returns the same key. \`get\` returns a copy too, so a caller who modifies the returned Buffer cannot corrupt the stored blob and break the key-equals-hash rule.

On disk, keys are usually **sharded** into folders such as \`9f/86/9f86d0...\`, so no single directory holds millions of files.

### Common mistakes

- Using the client's filename as the key, so two different \`logo.png\` uploads overwrite each other.
- Deleting a blob when one path is removed, while other paths still point to it.
- Handing out the stored Buffer itself, which lets callers mutate stored content.
- Forgetting that identical content from two users is now one object: access control belongs on the metadata, not the blob.
`, [
  quiz({
    slug: 'quiz-dedup',
    prompt: 'Two users upload the same 20 MB video to a content-addressed store. How much blob storage is used?',
    options: ['20 MB, because both uploads have the same key', '40 MB, one copy per user', '0 MB until someone downloads it, because storage is lazy', 'It depends on the filenames'],
    answer: 0,
    hints: ['What is the key derived from?'],
    explanation: 'Both uploads hash to the same key, so the second `put` finds the blob already present. Each user gets a metadata record pointing at the single blob.',
  }),
  flashcard({
    slug: 'card-immutable-cache',
    front: 'Why can a response for a content-addressed URL be cached with `immutable` and a one-year max-age?',
    back: 'Because the bytes at a given hash key can never change. New content gets a new key, and therefore a new URL.',
    explanation: 'This is how build tools fingerprint assets (`app.3f9a1c.js`): changing the file changes the name, so caches never serve stale content.',
    skills: ['caching'],
  }),
  fnEx({
    slug: 'shard-path',
    title: 'Shard a key into folders',
    prompt: 'Export `shardPath(key, depth = 2, width = 2)` returning a storage path: `depth` folder names, each made of the next `width` characters of the key, followed by the full key. Example: `shardPath("9f86d081", 2, 2)` is `"9f/86/9f86d081"`. Throw an `Error("invalid key")` if the key is not lowercase hex or is shorter than `depth * width + 1` characters.',
    fn: 'shardPath',
    cases: [
      { args: ['9f86d081884c7d65', 2, 2], expect: '9f/86/9f86d081884c7d65' },
      { args: ['9f86d081884c7d65', 3, 1], expect: '9/f/8/9f86d081884c7d65' },
      { args: ['abcdef', 1, 4], expect: 'abcd/abcdef' },
      { args: ['abcdef'], expect: 'ab/cd/abcdef' },
    ],
    starter: S('shardPath(key, depth = 2, width = 2)'),
    solution: R`
      export function shardPath(key, depth = 2, width = 2) {
        if (!/^[0-9a-f]+$/.test(key) || key.length < depth * width + 1) throw new Error('invalid key');
        const parts = [];
        for (let i = 0; i < depth; i++) parts.push(key.slice(i * width, (i + 1) * width));
        return [...parts, key].join('/');
      }
    `,
    hints: ['Slice `width` characters at offsets `0, width, 2 * width, ...`.', 'Validate with `/^[0-9a-f]+$/`.'],
    explanation: 'Two levels of two hex characters give 65,536 folders, so even a billion blobs average about 15,000 per folder. Validating the key also blocks path tricks like `../`, since only hex characters can reach the file system.',
  }),
  codeEx({
    slug: 'shard-path-invalid',
    title: 'Reject bad keys',
    prompt: 'Export `shardPath(key, depth = 2, width = 2)` as in the previous exercise. This time the tests focus on rejection: throw `Error("invalid key")` for uppercase hex, non-hex characters, path tricks, and keys that are too short.',
    starter: S('shardPath(key, depth = 2, width = 2)'),
    solution: R`
      export function shardPath(key, depth = 2, width = 2) {
        if (typeof key !== 'string' || !/^[0-9a-f]+$/.test(key) || key.length < depth * width + 1) throw new Error('invalid key');
        const parts = [];
        for (let i = 0; i < depth; i++) parts.push(key.slice(i * width, (i + 1) * width));
        return [...parts, key].join('/');
      }
    `,
    tests: [
      t('rejects bad keys', R`${has('shardPath')}
        for (const bad of ['ABCDEF12', '../etc/passwd', 'ab/cd', 'abcd', '', 'zz1234567']) {
          assert.throws(() => mod.shardPath(bad), /invalid key/, 'should reject ' + JSON.stringify(bad));
        }
        assert.throws(() => mod.shardPath(42), /invalid key/);`),
      t('still shards good keys', R`${has('shardPath')}
        assert.equal(mod.shardPath('0123456789'), '01/23/0123456789');
        assert.equal(mod.shardPath('abcde', 2, 2), 'ab/cd/abcde');`),
    ],
    hints: ['Check the type, the character set, and the length before slicing.'],
    explanation: 'A storage path built from user-influenced input is a classic traversal risk. Allowing only lowercase hex of sufficient length means the function can never produce `..` or a slash inside a folder name.',
    skills: ['injection-defense'],
  }),
  codeEx({
    slug: 'blob-store',
    title: 'An in-memory blob store',
    prompt: 'Export `createBlobStore()` returning `{ put(buf), get(key), has(key), count(), bytes() }`. `put` stores a **copy** of the Buffer under its SHA-256 hex key (only once per key) and returns the key. `get` returns a **copy** of the stored bytes, or `null`. `count()` is the number of distinct blobs and `bytes()` their total size.',
    starter: S('createBlobStore()', "import { createHash } from 'node:crypto';"),
    solution: R`
      import { createHash } from 'node:crypto';

      export function createBlobStore() {
        const blobs = new Map();
        let total = 0;
        return {
          put(buf) {
            const key = createHash('sha256').update(buf).digest('hex');
            if (!blobs.has(key)) {
              blobs.set(key, Buffer.from(buf));
              total += buf.length;
            }
            return key;
          },
          get(key) {
            const b = blobs.get(key);
            return b ? Buffer.from(b) : null;
          },
          has: (key) => blobs.has(key),
          count: () => blobs.size,
          bytes: () => total,
        };
      }
    `,
    tests: [
      t('stores by hash and dedupes', R`${has('createBlobStore')}${STORE_PRE}
        const s = mod.createBlobStore();
        const a = s.put(Buffer.from('same bytes'));
        const b = s.put(Buffer.from('same bytes'));
        const c = s.put(Buffer.from('other'));
        assert.equal(a, sha('same bytes'));
        assert.equal(a, b);
        assert.notEqual(a, c);
        assert.equal(s.count(), 2);
        assert.equal(s.bytes(), 15);
        assert.equal(s.has(c), true);
        assert.equal(s.get('0'.repeat(64)), null);`),
      t('copies on the way in and out', R`${has('createBlobStore')}
        const s = mod.createBlobStore();
        const input = Buffer.from('original');
        const key = s.put(input);
        input.fill(0);
        const out = s.get(key);
        assert.equal(out.toString(), 'original', 'mutating the input must not change the blob');
        out.fill(0);
        assert.equal(s.get(key).toString(), 'original', 'mutating the result must not change the blob');`),
      t('binary keys hash the raw bytes; an empty blob is a blob', R`${has('createBlobStore')}${STORE_PRE}
        const s = mod.createBlobStore();
        const bin = Buffer.from([0xff, 0xfe, 0x00]);
        assert.equal(s.put(bin), sha(bin));
        const e = s.put(Buffer.alloc(0));
        assert.equal(e, sha(''));
        assert.ok(Buffer.isBuffer(s.get(e)));
        assert.equal(s.get(e).length, 0);
        assert.equal(s.count(), 2);
        assert.equal(s.bytes(), 3);
        assert.equal(s.has('nope'), false);`),
    ],
    hints: ['`Buffer.from(buf)` makes a copy.', 'Only add to the byte total when the key is new.'],
    explanation: 'The defining rule of CAS is that the bytes under a key always hash to that key. Copying on `put` and `get` protects that rule from callers who reuse or modify their Buffers, which is easy to do by accident with `subarray` views.',
    skills: ['caching'],
  }),
  stepsEx({
    slug: 'worked-upload-to-cas',
    title: 'An upload, end to end',
    prompt: 'A user uploads `q3.pdf` (3 MB). Follow it into content-addressed storage.',
    steps: [
      { text: 'The upload streams through a size limiter and a hasher. When the pipeline finishes, the digest is `9f86d0...` and the size is 3,145,728 bytes.',
        question: 'The store already has a blob with key `9f86d0...`. What happens to the uploaded bytes?', options: ['They are discarded; the existing blob is reused', 'They overwrite the existing blob', 'They are stored under a new random key next to the old blob'], answer: 0 },
      { text: 'Same key means same bytes, so nothing new is stored. (If the upload went to a temporary location first, that temporary copy is deleted.)',
        question: 'What record ties the user\'s file name to the blob?', options: ['A metadata row: owner, path q3.pdf, key 9f86d0..., size', 'The blob key itself', 'The shard folder name'], answer: 0 },
      { text: 'A metadata row `{ owner: 42, path: "reports/q3.pdf", key: "9f86d0...", size: 3145728 }` is inserted, and the blob\'s reference count goes from 1 to 2.',
        question: 'The other user deletes their copy. Should the blob be deleted?', options: ['No; the reference count drops to 1, so it is still in use', 'Yes, immediately', 'Only if the paths match exactly, since paths are the real owners'], answer: 0 },
      { text: 'Deleting a path removes the metadata row and decrements the count. Only when the count reaches 0 does garbage collection remove the blob. Access checks use the metadata (who owns which path), never the blob key alone.' },
    ],
    hints: ['Blobs are shared; metadata is per user.'],
    explanation: 'CAS splits storage into shared immutable blobs and per-user metadata. Reference counts connect the two, so deduplication never causes one user\'s delete to destroy another user\'s file.',
    skills: ['system-design'],
  }),
  codeEx({
    slug: 'put-stream',
    title: 'Store a stream by its hash',
    prompt: 'Export `async function putStream(blobs, readable)`. `blobs` is a `Map` from hex key to Buffer. Read the stream, hashing as you go, then store the bytes under their SHA-256 key unless the key already exists. Resolve to `{ key, size, deduped }`, where `deduped` is `true` when the key was already present.',
    starter: SA('putStream(blobs, readable)', "import { createHash } from 'node:crypto';"),
    solution: R`
      import { createHash } from 'node:crypto';

      export async function putStream(blobs, readable) {
        const h = createHash('sha256');
        const parts = [];
        let size = 0;
        for await (const chunk of readable) {
          h.update(chunk);
          parts.push(chunk);
          size += chunk.length;
        }
        const key = h.digest('hex');
        const deduped = blobs.has(key);
        if (!deduped) blobs.set(key, Buffer.concat(parts));
        return { key, size, deduped };
      }
    `,
    tests: [
      t('stores new content and dedupes repeats', R`${has('putStream')}${PRE}${STORE_PRE}
        const blobs = new Map();
        const first = await mod.putStream(blobs, Readable.from([Buffer.from('annual '), Buffer.from('report')]));
        assert.deepStrictEqual(first, { key: sha('annual report'), size: 13, deduped: false });
        assert.equal(blobs.get(first.key).toString(), 'annual report');
        const again = await mod.putStream(blobs, Readable.from([Buffer.from('annual report')]));
        assert.deepStrictEqual(again, { key: first.key, size: 13, deduped: true });
        assert.equal(blobs.size, 1);`),
      t('empty uploads have a key too', R`${has('putStream')}${PRE}${STORE_PRE}
        const blobs = new Map();
        assert.deepStrictEqual(await mod.putStream(blobs, Readable.from([])), { key: sha(''), size: 0, deduped: false });`),
      t('binary bytes are stored exactly; an existing blob is not replaced', R`${has('putStream')}${PRE}${STORE_PRE}
        const blobs = new Map();
        const bin = Buffer.from([0xff, 0x00, 0x80]);
        const r = await mod.putStream(blobs, Readable.from([bin.subarray(0, 1), bin.subarray(1)]));
        assert.deepStrictEqual(r, { key: sha(bin), size: 3, deduped: false });
        assert.ok(blobs.get(r.key).equals(bin));
        const stored = Buffer.from('dup');
        blobs.set(sha('dup'), stored);
        assert.equal((await mod.putStream(blobs, Readable.from([Buffer.from('dup')]))).deduped, true);
        assert.equal(blobs.get(sha('dup')), stored, 'keep the stored Buffer');`),
    ],
    hints: ['Update the hash with each chunk while collecting it.', 'Check `blobs.has(key)` before storing.'],
    explanation: 'The key cannot be known until the last byte arrives, which is why real stores write to a temporary location while hashing and then rename or copy to the final key. Here the Map stands in for the store, and dedup is a single `has` check.',
    skills: ['streams'],
  }),
  spotEx({
    slug: 'spot-name-as-key',
    title: 'Uploads replace each other',
    prompt: 'Two users each upload a different file named `logo.png`. Afterwards, both users see the second file. Click the buggy line.',
    code: R`
      function saveUpload(store, meta, user, upload) {
        const key = createHash('sha256').update(upload.filename).digest('hex');
        store.set(key, Buffer.from(upload.data));
        meta.push({ user, path: upload.filename, key, size: upload.data.length });
        return key;
      }
    `,
    bugLines: [2],
    hints: ['What should the key be derived from?'],
    explanation: 'Line 2 hashes the **filename**, not the content, so every `logo.png` gets the same key and line 3 overwrites the previous blob. Hash `upload.data` instead; then different files get different keys and identical files dedupe correctly.',
    skills: ['debugging'],
  }),
  codeEx({
    slug: 'ref-counted-store',
    title: 'Reference counts and garbage collection',
    prompt: 'Export `createRefStore()` returning `{ put(buf), release(key), refs(key), gc() }`. `put` stores the blob under its SHA-256 key if new and **increments** its reference count, returning the key. `release(key)` decrements the count (never below 0; unknown keys are ignored). `refs(key)` returns the count (0 if unknown). `gc()` deletes every blob whose count is 0 and returns the deleted keys, sorted.',
    starter: S('createRefStore()', "import { createHash } from 'node:crypto';"),
    solution: R`
      import { createHash } from 'node:crypto';

      export function createRefStore() {
        const blobs = new Map();
        const counts = new Map();
        return {
          put(buf) {
            const key = createHash('sha256').update(buf).digest('hex');
            if (!blobs.has(key)) blobs.set(key, Buffer.from(buf));
            counts.set(key, (counts.get(key) ?? 0) + 1);
            return key;
          },
          release(key) {
            if (!counts.has(key)) return;
            counts.set(key, Math.max(0, counts.get(key) - 1));
          },
          refs: (key) => counts.get(key) ?? 0,
          gc() {
            const removed = [];
            for (const [key, n] of counts) {
              if (n === 0) {
                blobs.delete(key);
                counts.delete(key);
                removed.push(key);
              }
            }
            return removed.sort();
          },
        };
      }
    `,
    tests: [
      t('counts references and collects garbage', R`${has('createRefStore')}${STORE_PRE}
        const s = mod.createRefStore();
        const a = s.put(Buffer.from('shared'));
        s.put(Buffer.from('shared'));
        const b = s.put(Buffer.from('solo'));
        assert.equal(s.refs(a), 2);
        s.release(a);
        s.release(b);
        assert.deepStrictEqual(s.gc(), [b]);
        assert.equal(s.refs(a), 1);
        s.release(a);
        s.release(a);
        assert.equal(s.refs(a), 0, 'never below zero');
        assert.deepStrictEqual(s.gc(), [a]);
        assert.deepStrictEqual(s.gc(), []);`),
      t('re-adding after gc and unknown keys', R`${has('createRefStore')}${STORE_PRE}
        const s = mod.createRefStore();
        s.release('nope');
        assert.equal(s.refs('nope'), 0);
        const k = s.put(Buffer.from('x'));
        s.release(k);
        s.gc();
        assert.equal(s.put(Buffer.from('x')), k);
        assert.equal(s.refs(k), 1);
        const keys = [s.put(Buffer.from('m')), s.put(Buffer.from('n'))];
        keys.forEach((key) => s.release(key));
        assert.deepStrictEqual(s.gc(), [...keys].sort());`),
      t('releasing an unknown key leaves nothing for gc', R`${has('createRefStore')}${STORE_PRE}
        const s = mod.createRefStore();
        s.release('ghost');
        assert.deepStrictEqual(s.gc(), []);
        const a = s.put(Buffer.from('a'));
        const b = s.put(Buffer.from('b'));
        s.release(a);
        assert.equal(s.refs(b), 1);
        assert.deepStrictEqual(s.gc(), [a]);
        assert.equal(s.refs(b), 1);`),
    ],
    hints: ['Keep two Maps: blobs and counts.', 'In `gc`, delete from both and collect the keys.'],
    explanation: 'Separating "no longer referenced" (release) from "actually deleted" (gc) is how real systems avoid races: a blob released a moment ago might be re-referenced by an upload in progress. Collecting later, in one sweep, also batches the expensive deletes.',
    skills: ['caching'],
  }),
  codeEx({
    slug: 'scrub-store',
    title: 'Scrub for corruption',
    prompt: 'Export `scrub(blobs)` where `blobs` is a `Map` from key to Buffer. Re-hash every blob with SHA-256 and return `{ checked, corrupt }`: the number of blobs checked and the sorted list of keys whose content no longer matches the key.',
    starter: S('scrub(blobs)', "import { createHash } from 'node:crypto';"),
    solution: R`
      import { createHash } from 'node:crypto';

      export function scrub(blobs) {
        const corrupt = [];
        for (const [key, buf] of blobs) {
          if (createHash('sha256').update(buf).digest('hex') !== key) corrupt.push(key);
        }
        return { checked: blobs.size, corrupt: corrupt.sort() };
      }
    `,
    tests: [
      t('finds blobs whose bytes changed', R`${has('scrub')}${STORE_PRE}
        const blobs = new Map();
        for (const s of ['alpha', 'beta', 'gamma']) blobs.set(sha(s), Buffer.from(s));
        const broken = sha('beta');
        blobs.get(broken)[0] = 0x42;
        const fake = 'f'.repeat(64);
        blobs.set(fake, Buffer.from('anything'));
        assert.deepStrictEqual(mod.scrub(blobs), { checked: 4, corrupt: [broken, fake].sort() });`),
      t('clean and empty stores', R`${has('scrub')}${STORE_PRE}
        assert.deepStrictEqual(mod.scrub(new Map()), { checked: 0, corrupt: [] });
        assert.deepStrictEqual(mod.scrub(new Map([[sha('ok'), Buffer.from('ok')]])), { checked: 1, corrupt: [] });`),
      t('swapped content and non-canonical keys are corrupt', R`${has('scrub')}${STORE_PRE}
        const blobs = new Map();
        blobs.set(sha('a'), Buffer.from('b'));
        blobs.set(sha('b'), Buffer.from('b'));
        const upper = sha('c').toUpperCase();
        blobs.set(upper, Buffer.from('c'));
        assert.deepStrictEqual(mod.scrub(blobs), { checked: 3, corrupt: [sha('a'), upper].sort() });`),
    ],
    hints: ['Compare the recomputed hex digest with the key.', "Compare the lowercase hex digest with the key exactly: a blob holding another blob's bytes, or a key in uppercase, is still corrupt. Sort the list before returning it."],
    explanation: 'Because the key is a checksum, any storage system built on CAS can verify itself without extra metadata. Periodic scrubbing finds silent disk corruption before a user downloads a broken file.',
    skills: ['reliability'],
  }),
  parsonsEx({
    slug: 'parsons-cas-put',
    title: 'Assemble put()',
    prompt: 'Arrange the lines into `put(blobs, buf)` for a content-addressed Map that dedupes and stores a copy.',
    lines: [
      'function put(blobs, buf) {',
      "  const key = createHash('sha256').update(buf).digest('hex');",
      '  if (!blobs.has(key)) {',
      '    blobs.set(key, Buffer.from(buf));',
      '  }',
      '  return key;',
      '}',
    ],
    distractors: ['    blobs.set(key, buf);'],
    hints: ['Hash before you can check for the key.', 'What happens if the caller later modifies `buf`?'],
    explanation: 'The key comes from the bytes, the existence check gives deduplication, and storing `Buffer.from(buf)` keeps a private copy. The distractor stores the caller\'s Buffer, which the caller could modify later.',
  }),
  matchEx({
    slug: 'match-cas-concepts',
    title: 'Content-addressing concepts',
    prompt: 'Match each concept with what it gives you.',
    pairs: [
      ['key = sha256(content)', 'identical uploads share one blob'],
      ['immutable blobs', 'responses can be cached forever'],
      ['reference counting', 'a blob survives while any path uses it'],
      ['garbage collection', 'unreferenced blobs are removed in a sweep'],
      ['sharded key folders', 'no single directory grows huge'],
      ['scrubbing', 'silent corruption is detected'],
    ],
    hints: ['Each property follows from keying by hash.'],
    explanation: 'All of these come from one decision: naming data by its hash. Git, IPFS, Docker layers, and build caches all rely on the same set of properties.',
    skills: ['system-design'],
  }),
  codeEx({
    slug: 'cas-files-challenge',
    title: 'Challenge: a file system on top of CAS',
    difficulty: 3,
    prompt: 'Export `createCasFiles()` returning an object with:\n\n' +
      '- `write(path, buf)`: store `buf` by its SHA-256 key (deduplicated) and point `path` at it. Overwriting a path releases its old blob.\n' +
      '- `read(path)`: a **copy** of the bytes, or `null` for an unknown path.\n' +
      '- `remove(path)`: delete the path; returns `true` if it existed. A blob is deleted immediately once no path points to it.\n' +
      '- `stats()`: `{ files, blobs, logicalBytes, storedBytes }`, where `logicalBytes` sums the size of every path and `storedBytes` sums the size of every distinct blob.\n\n' +
      'Writing the same content to the same path twice must not leak or double-count a reference.',
    starter: S('createCasFiles()', "import { createHash } from 'node:crypto';"),
    solution: R`
      import { createHash } from 'node:crypto';

      export function createCasFiles() {
        const blobs = new Map();
        const refs = new Map();
        const paths = new Map();
        const release = (key) => {
          const n = refs.get(key) - 1;
          if (n === 0) {
            refs.delete(key);
            blobs.delete(key);
          } else refs.set(key, n);
        };
        return {
          write(path, buf) {
            const key = createHash('sha256').update(buf).digest('hex');
            if (!blobs.has(key)) blobs.set(key, Buffer.from(buf));
            refs.set(key, (refs.get(key) ?? 0) + 1);
            const old = paths.get(path);
            paths.set(path, key);
            if (old !== undefined) release(old);
            return key;
          },
          read(path) {
            const key = paths.get(path);
            return key === undefined ? null : Buffer.from(blobs.get(key));
          },
          remove(path) {
            const key = paths.get(path);
            if (key === undefined) return false;
            paths.delete(path);
            release(key);
            return true;
          },
          stats() {
            let logicalBytes = 0;
            for (const key of paths.values()) logicalBytes += blobs.get(key).length;
            let storedBytes = 0;
            for (const b of blobs.values()) storedBytes += b.length;
            return { files: paths.size, blobs: blobs.size, logicalBytes, storedBytes };
          },
        };
      }
    `,
    tests: [
      t('dedupes across paths', R`${has('createCasFiles')}
        const fs = mod.createCasFiles();
        fs.write('a/report.pdf', Buffer.from('PDFDATA'));
        fs.write('b/copy.pdf', Buffer.from('PDFDATA'));
        fs.write('c/notes.txt', Buffer.from('hi'));
        assert.deepStrictEqual(fs.stats(), { files: 3, blobs: 2, logicalBytes: 16, storedBytes: 9 });
        assert.equal(fs.read('b/copy.pdf').toString(), 'PDFDATA');
        assert.equal(fs.read('missing'), null);`),
      t('remove keeps shared blobs until the last path goes', R`${has('createCasFiles')}
        const fs = mod.createCasFiles();
        fs.write('x', Buffer.from('same'));
        fs.write('y', Buffer.from('same'));
        assert.equal(fs.remove('x'), true);
        assert.equal(fs.read('y').toString(), 'same');
        assert.deepStrictEqual(fs.stats(), { files: 1, blobs: 1, logicalBytes: 4, storedBytes: 4 });
        assert.equal(fs.remove('y'), true);
        assert.equal(fs.remove('y'), false);
        assert.deepStrictEqual(fs.stats(), { files: 0, blobs: 0, logicalBytes: 0, storedBytes: 0 });`),
      t('overwrites release old blobs, same-content rewrites do not leak', R`${has('createCasFiles')}
        const fs = mod.createCasFiles();
        fs.write('doc', Buffer.from('v1'));
        fs.write('doc', Buffer.from('v2-longer'));
        assert.deepStrictEqual(fs.stats(), { files: 1, blobs: 1, logicalBytes: 9, storedBytes: 9 });
        fs.write('doc', Buffer.from('v2-longer'));
        fs.write('doc', Buffer.from('v2-longer'));
        fs.remove('doc');
        assert.deepStrictEqual(fs.stats(), { files: 0, blobs: 0, logicalBytes: 0, storedBytes: 0 }, 'rewriting the same content must not leak references');
        const input = Buffer.from('mutable');
        fs.write('m', input);
        input.fill(0);
        const out = fs.read('m');
        out.fill(0);
        assert.equal(fs.read('m').toString(), 'mutable');`),
    ],
    hints: ['Three Maps: path to key, key to blob, key to reference count.', 'On write, add the new reference **before** releasing the old one, so rewriting identical content never drops the count to zero in between.', 'Compute stats from the Maps rather than tracking running totals.'],
    explanation: 'The order inside `write` is the subtle part: incrementing the new key before releasing the old one means a same-content rewrite goes 1 to 2 to 1 instead of 1 to 0 (deleting the blob) to 1. The gap between `logicalBytes` and `storedBytes` is exactly the space deduplication saves.',
    skills: ['system-design', 'data-transformation'],
  }),
  codeEx({
    slug: 'dedupe-report',
    title: 'How much would dedup save?',
    reviewOf: ref(M, 'content-addressed', 'cas-files-challenge'),
    prompt: 'Before migrating to CAS you want numbers. Export `dedupeReport(files)` where `files` is an array of `{ path, data }` (`data` is a Buffer). Group files by SHA-256 of their data and return `{ uniqueBlobs, duplicateGroups, savedBytes }`: `duplicateGroups` lists, for each hash shared by 2+ files, the sorted array of their paths (groups sorted by their first path); `savedBytes` is the total size minus the size of unique blobs.',
    starter: S('dedupeReport(files)', "import { createHash } from 'node:crypto';"),
    solution: R`
      import { createHash } from 'node:crypto';

      export function dedupeReport(files) {
        const groups = new Map();
        let total = 0;
        for (const f of files) {
          total += f.data.length;
          const key = createHash('sha256').update(f.data).digest('hex');
          if (!groups.has(key)) groups.set(key, { size: f.data.length, paths: [] });
          groups.get(key).paths.push(f.path);
        }
        let unique = 0;
        for (const g of groups.values()) unique += g.size;
        const duplicateGroups = [...groups.values()]
          .filter((g) => g.paths.length > 1)
          .map((g) => [...g.paths].sort())
          .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
        return { uniqueBlobs: groups.size, duplicateGroups, savedBytes: total - unique };
      }
    `,
    tests: [
      t('groups duplicates and counts savings', R`${has('dedupeReport')}
        const files = [
          { path: 'z/logo.png', data: Buffer.from('LOGO') },
          { path: 'a/logo-copy.png', data: Buffer.from('LOGO') },
          { path: 'm/readme.md', data: Buffer.from('# hi') },
          { path: 'b/report.pdf', data: Buffer.from('PDF!!!') },
          { path: 'c/report-final.pdf', data: Buffer.from('PDF!!!') },
          { path: 'd/report-final-2.pdf', data: Buffer.from('PDF!!!') },
        ];
        assert.deepStrictEqual(mod.dedupeReport(files), {
          uniqueBlobs: 3,
          duplicateGroups: [['a/logo-copy.png', 'z/logo.png'], ['b/report.pdf', 'c/report-final.pdf', 'd/report-final-2.pdf']],
          savedBytes: 16,
        });`),
      t('no duplicates and empty input', R`${has('dedupeReport')}
        assert.deepStrictEqual(mod.dedupeReport([{ path: 'a', data: Buffer.from('1') }, { path: 'b', data: Buffer.from('2') }]), { uniqueBlobs: 2, duplicateGroups: [], savedBytes: 0 });
        assert.deepStrictEqual(mod.dedupeReport([]), { uniqueBlobs: 0, duplicateGroups: [], savedBytes: 0 });`),
      t('groups sort by first path; sizes are bytes', R`${has('dedupeReport')}
        const files = [
          { path: 'x', data: Buffer.from('é') }, { path: 'z', data: Buffer.from('é') }, { path: 'y', data: Buffer.from('é') },
          { path: 'e2', data: Buffer.alloc(0) }, { path: 'e1', data: Buffer.alloc(0) },
        ];
        assert.deepStrictEqual(mod.dedupeReport(files), { uniqueBlobs: 2, duplicateGroups: [['e1', 'e2'], ['x', 'y', 'z']], savedBytes: 4 });`),
    ],
    hints: ['Group by hash in a Map of `{ size, paths }`.', 'Saved bytes = total size of all files minus the size of one copy per group.'],
    explanation: 'This is the CAS file system from the challenge viewed as a one-off analysis: the same hash grouping gives you the duplicate list and the savings. Running such a report first is how teams justify (or reject) a dedup migration.',
    skills: ['data-transformation'],
  }),
]);

export default module_(M, 'Hashing & Content-Addressed Storage', [hashingStreams, contentAddressed]);
