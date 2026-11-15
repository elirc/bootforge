import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref, DB, PLAIN } from './_cs.mjs';

const M = 'file-storage';

// The metadata schema used by the SQLite exercises (tests create it unless the exercise asks the learner to).
const SCHEMA =
  'CREATE TABLE blobs(hash TEXT PRIMARY KEY, size INTEGER NOT NULL CHECK(size >= 0), ref_count INTEGER NOT NULL DEFAULT 0); ' +
  'CREATE TABLE files(id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, hash TEXT NOT NULL REFERENCES blobs(hash), created_at INTEGER NOT NULL, UNIQUE(owner, name));';
const WITH_SCHEMA = `${DB} ${PLAIN} db.exec(${JSON.stringify(SCHEMA)});`;
const SCHEMA_DOC = code`
  \`\`\`sql
  CREATE TABLE blobs(hash TEXT PRIMARY KEY, size INTEGER NOT NULL CHECK(size >= 0),
                     ref_count INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE files(id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL,
                     hash TEXT NOT NULL REFERENCES blobs(hash), created_at INTEGER NOT NULL,
                     UNIQUE(owner, name));
  \`\`\`
`;
const HELLO = 'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9'; // sha256('hello world')

// ---------- Lesson 1: chunked uploads and content hashing ----------

const chunked = lesson(
  'chunked-uploads',
  'Chunked uploads and content hashing',
  `
## What you already know

- **Web Security & Auth Fundamentals** (hashing): "What makes a hash useful?" and "Challenge: tamper-evident log chain". A SHA-256 digest identifies content: same bytes, same hash; different bytes, a different hash for all practical purposes.
- **Node.js Core**: \`node:crypto\`'s \`createHash\`, and streaming data in pieces rather than loading it all at once.
- **Events, Queues & Real-Time Apps**: "Connection state machine". An upload is another explicit state machine.
- **TypeScript for Applications**: discriminated unions, the typed version of "a value that is in exactly one state".

## The system

Users upload files (photos, documents, videos up to several GB) and later list, download and delete them, like a simplified Dropbox or S3 front end.

**Functional:** upload (resumable), list my files, download, delete; identical files should not be stored twice.
**Non-functional:** uploads survive flaky networks; storage cost matters (it is the main bill); metadata queries ("list my files") are fast.

### Estimate

1 million uploads a day at 5 MB average is 5 TB per day. Stored with 3 replicas, that is 15 TB of raw disk per day, about 5.5 PB per year. If 20% of uploads are duplicates (the same meme, the same PDF), content-hash dedupe saves about 1 PB a year.

### Chunked, resumable uploads

A 2 GB upload in one request fails at 1.9 GB on a train and must restart. Instead the client splits the file into chunks (say 8 MB), uploads each with its index, and the server records which ones it has. After a disconnect, the client asks "what are you missing?" and sends only those. Chunks can also be uploaded in parallel.

\`\`\`js
function planChunks(size, chunkSize) {
  const chunks = [];
  for (let start = 0, index = 0; start < size; start += chunkSize, index++)
    chunks.push({ index, start, end: Math.min(size, start + chunkSize) }); // end is exclusive
  return chunks;
}
planChunks(20, 8); // [{0,0,8}, {1,8,16}, {2,16,20}] -> the last chunk is short
\`\`\`

Line by line: start walks through the file in steps of chunkSize; the end is clamped to the file size so the last chunk is shorter. An empty file has no chunks. Every chunk except the last must be exactly chunkSize, which lets the server validate lengths.

### Content-addressed storage

Once all chunks arrive, the server computes the SHA-256 of the whole content **incrementally** (feeding chunks to one hash, never concatenating gigabytes in memory) and stores the bytes under that hash. A second upload with the same hash just adds a reference.

> Blob storage and sessions here are **in-memory simulations**; lesson 2 puts the metadata in real SQLite.

### Common mistakes

- Trusting a hash the client claims instead of computing it from received bytes (someone could claim the hash of a file they do not have and gain access to it).
- Deleting a blob when one file referencing it is deleted, although other files still point to it.
- Accepting chunks of the wrong length or out-of-range indexes.
- Hashing each chunk and calling the list of chunk hashes "the file hash" without defining it that way consistently.
`,
  [
    quiz({
      slug: 'quiz-why-chunks',
      prompt: 'Why do large-file upload APIs (S3 multipart, Google resumable uploads) split files into chunks?',
      options: [
        'A failed connection only loses the current chunk, chunks can be retried and sent in parallel, and uploads can resume',
        'Chunks are compressed automatically',
        'HTTP cannot carry bodies larger than 8 MB',
        'Chunks make files encrypted at rest',
      ],
      answer: 0,
      hints: ['Think about a 2 GB upload on a phone that loses signal.'],
      skills: ['reliability', 'system-design'],
      explanation:
        'Chunking turns one fragile long request into many small, independently retryable ones. The server tracks which chunks it has, so a client can resume after a disconnect, and parallel chunks use more of the available bandwidth.',
    }),
    quiz({
      slug: 'quiz-storage-estimate',
      prompt: '1 million uploads per day average 5 MB each, and every blob is stored with 3 replicas. How much raw disk is consumed per day before dedupe?',
      options: ['15 TB', '5 TB', '1.5 TB', '150 TB'],
      answer: 0,
      hints: ['1M x 5 MB = 5 TB, then multiply by replicas.'],
      skills: ['capacity-estimation'],
      explanation:
        '1,000,000 x 5 MB is 5 TB of logical data per day, and 3 replicas make 15 TB of raw disk. Over a year that is about 5.5 PB, which is why dedupe, compression and cheaper storage tiers for cold files are worth engineering effort.',
    }),
    quiz({
      slug: 'quiz-trust-hash',
      prompt: 'A client says "the file I am about to upload has SHA-256 X" and the server already stores a blob with hash X. Should the server skip the upload and link the existing blob to this user?',
      options: [
        'Not on the client\'s word alone: anyone who learns a hash could claim the file. Verify the bytes (or use a proof that requires them)',
        'Yes, hashes are unique so the claim must be true',
        'Yes, but only for files larger than 1 MB',
        'No, dedupe is never safe',
      ],
      answer: 0,
      hints: ['Web Security & Auth: never trust client-supplied identity claims.'],
      explanation:
        'Linking on a claimed hash lets an attacker who knows a document\'s hash obtain the document itself. Dedupe is safe when the server computes the hash from bytes it received, or uses a challenge that requires possessing the bytes. This is a real class of vulnerability in sync services.',
    }),
    outputEx({
      slug: 'output-chunk-plan',
      code: code`
        function planChunks(size, chunkSize) {
          const out = [];
          for (let start = 0, i = 0; start < size; start += chunkSize, i++) out.push(i + ':' + start + '-' + Math.min(size, start + chunkSize));
          return out;
        }
        console.log(planChunks(20, 8).join(' '));
        console.log(planChunks(16, 8).join(' '));
        console.log(planChunks(0, 8).length);
      `,
      hints: ['The end is exclusive and clamped to the size.'],
      explanation:
        '20 bytes in 8-byte chunks gives 0-8, 8-16 and a short 16-20. 16 bytes divides evenly into two full chunks. An empty file has no chunks, so the client can complete it immediately.',
    }),
    fnEx({
      slug: 'plan-chunks',
      title: 'Plan chunk boundaries',
      prompt: code`
        Export \`planChunks(size, chunkSize)\` returning \`[{ index, start, end }]\` with \`end\` exclusive: consecutive chunks of \`chunkSize\` bytes, the last one possibly shorter. A size of 0 gives \`[]\`.
      `,
      fn: 'planChunks',
      cases: [
        { args: [20, 8], expect: [{ index: 0, start: 0, end: 8 }, { index: 1, start: 8, end: 16 }, { index: 2, start: 16, end: 20 }] },
        { args: [16, 8], expect: [{ index: 0, start: 0, end: 8 }, { index: 1, start: 8, end: 16 }] },
        { args: [3, 10], expect: [{ index: 0, start: 0, end: 3 }] },
        { args: [0, 8], expect: [] },
      ],
      starter: 'export function planChunks(size, chunkSize) {\n  // your code here\n}\n',
      solution: code`
        export function planChunks(size, chunkSize) {
          const chunks = [];
          for (let start = 0, index = 0; start < size; start += chunkSize, index++) chunks.push({ index, start, end: Math.min(size, start + chunkSize) });
          return chunks;
        }
      `,
      hints: ['Step start by chunkSize while start < size.', 'Clamp end with Math.min.'],
      explanation:
        'Client and server must agree on the plan, because the server validates each chunk\'s length against it. Exclusive ends make lengths simple (end - start) and match how slice() works on Buffers and strings.',
    }),
    fnEx({
      slug: 'storage-estimate',
      title: 'Storage after dedupe and replication',
      prompt: code`
        Export \`storageBytes({ uploadsPerDay, avgBytes, dedupeRatio, replication, days })\`: logical bytes per day are \`uploadsPerDay * avgBytes\`; dedupe removes the fraction \`dedupeRatio\`; each stored byte is kept \`replication\` times. Return \`Math.round(uploadsPerDay * avgBytes * (1 - dedupeRatio) * replication * days)\`.
      `,
      fn: 'storageBytes',
      cases: [
        { args: [{ uploadsPerDay: 1000000, avgBytes: 5000000, dedupeRatio: 0, replication: 3, days: 1 }], expect: 15000000000000 },
        { args: [{ uploadsPerDay: 1000000, avgBytes: 5000000, dedupeRatio: 0.2, replication: 3, days: 365 }], expect: 4380000000000000 },
        { args: [{ uploadsPerDay: 10, avgBytes: 100, dedupeRatio: 0.5, replication: 1, days: 2 }], expect: 1000 },
      ],
      starter: 'export function storageBytes({ uploadsPerDay, avgBytes, dedupeRatio, replication, days }) {\n  // your code here\n}\n',
      solution: code`
        export function storageBytes({ uploadsPerDay, avgBytes, dedupeRatio, replication, days }) {
          return Math.round(uploadsPerDay * avgBytes * (1 - dedupeRatio) * replication * days);
        }
      `,
      hints: ['Multiply the factors; round at the end.'],
      skills: ['capacity-estimation'],
      explanation:
        '4.38 PB per year even after 20% dedupe. Writing the estimate as a function makes it easy to see which lever matters most: replication factor and dedupe ratio both multiply the whole bill.',
    }),
    codeEx({
      slug: 'upload-state-machine',
      title: 'Upload state machine',
      prompt: code`
        Export \`uploadTransition(state, eventType)\` returning the next state, or throwing \`Error('invalid transition: ' + state + ' + ' + eventType)\`.
        | from | event | to |
        |---|---|---|
        | initiated | chunk | uploading |
        | uploading | chunk | uploading |
        | uploading | complete | assembling |
        | assembling | assembled | done |
        | uploading, assembling | error | failed |
        | initiated, uploading | abort | aborted |
        Everything else is invalid (including any event in \`done\`, \`failed\` or \`aborted\`).
      `,
      starter: 'export function uploadTransition(state, eventType) {\n  // your code here\n}\n',
      solution: code`
        const TABLE = {
          initiated: { chunk: 'uploading', abort: 'aborted' },
          uploading: { chunk: 'uploading', complete: 'assembling', error: 'failed', abort: 'aborted' },
          assembling: { assembled: 'done', error: 'failed' },
        };

        export function uploadTransition(state, eventType) {
          const next = TABLE[state]?.[eventType];
          if (!next) throw new Error('invalid transition: ' + state + ' + ' + eventType);
          return next;
        }
      `,
      tests: [
        t('happy path', "assert.equal(typeof mod.uploadTransition, 'function', 'export uploadTransition'); let s = 'initiated'; for (const e of ['chunk', 'chunk', 'complete', 'assembled']) s = mod.uploadTransition(s, e); assert.equal(s, 'done');"),
        t('errors and aborts', "assert.equal(mod.uploadTransition('uploading', 'error'), 'failed'); assert.equal(mod.uploadTransition('assembling', 'error'), 'failed'); assert.equal(mod.uploadTransition('initiated', 'abort'), 'aborted'); assert.equal(mod.uploadTransition('uploading', 'abort'), 'aborted');"),
        t('invalid transitions throw', "for (const [s, e] of [['initiated', 'complete'], ['assembling', 'abort'], ['assembling', 'chunk'], ['done', 'chunk'], ['failed', 'chunk'], ['aborted', 'abort'], ['initiated', 'error']]) assert.throws(() => mod.uploadTransition(s, e), new RegExp('invalid transition: ' + s + ' \\\\+ ' + e));"),
      ],
      hints: ['A nested lookup table (state -> event -> next) is clearer than if/else.', 'Optional chaining handles unknown states.'],
      skills: ['system-design', 'reducers'],
      explanation:
        'An explicit table documents every legal move and rejects the rest, so a late chunk for an aborted upload cannot resurrect it. Terminal states (done, failed, aborted) accept nothing. The same table works as a database CHECK or as a TypeScript discriminated union.',
    }),
    codeEx({
      slug: 'upload-session',
      title: 'Track received chunks',
      prompt: code`
        Export \`createUploadSession({ size, chunkSize })\` with:
        - \`receive(index, length)\`: throw \`Error('bad chunk')\` if \`index\` is outside the plan or \`length\` differs from that chunk's expected length (\`chunkSize\`, or the remainder for the last chunk). Return \`'stored'\` the first time and \`'duplicate'\` for a retry of a stored chunk;
        - \`missing()\`: indexes not yet received, ascending;
        - \`isComplete()\`.
      `,
      starter: 'export function createUploadSession({ size, chunkSize }) {\n  // your code here\n}\n',
      solution: code`
        export function createUploadSession({ size, chunkSize }) {
          const count = Math.ceil(size / chunkSize);
          const got = new Set();
          const expected = (i) => Math.min(size, (i + 1) * chunkSize) - i * chunkSize;
          return {
            receive(index, length) {
              if (!Number.isInteger(index) || index < 0 || index >= count || length !== expected(index)) throw new Error('bad chunk');
              if (got.has(index)) return 'duplicate';
              got.add(index);
              return 'stored';
            },
            missing() {
              const out = [];
              for (let i = 0; i < count; i++) if (!got.has(i)) out.push(i);
              return out;
            },
            isComplete() {
              return got.size === count;
            },
          };
        }
      `,
      tests: [
        t('tracks chunks', "assert.equal(typeof mod.createUploadSession, 'function', 'export createUploadSession'); const s = mod.createUploadSession({ size: 20, chunkSize: 8 }); assert.deepStrictEqual(s.missing(), [0, 1, 2]); assert.equal(s.receive(2, 4), 'stored'); assert.equal(s.receive(0, 8), 'stored'); assert.equal(s.receive(0, 8), 'duplicate'); assert.deepStrictEqual(s.missing(), [1]); assert.equal(s.isComplete(), false); s.receive(1, 8); assert.equal(s.isComplete(), true); assert.deepStrictEqual(s.missing(), []);"),
        t('rejects bad chunks', "const s = mod.createUploadSession({ size: 20, chunkSize: 8 }); assert.throws(() => s.receive(3, 8), /bad chunk/); assert.throws(() => s.receive(-1, 8), /bad chunk/); assert.throws(() => s.receive(2, 8), /bad chunk/, 'last chunk is 4 bytes'); assert.throws(() => s.receive(0, 7), /bad chunk/); assert.deepStrictEqual(s.missing(), [0, 1, 2]);"),
        t('even split', "const s = mod.createUploadSession({ size: 16, chunkSize: 8 }); assert.deepStrictEqual(s.missing(), [0, 1]); s.receive(1, 8); s.receive(0, 8); assert.equal(s.isComplete(), true);"),
      ],
      hints: ['The chunk count is Math.ceil(size / chunkSize).', 'Expected length of chunk i is min(size, (i+1)*chunkSize) - i*chunkSize.'],
      skills: ['reliability', 'idempotency'],
      explanation:
        'Retries are normal on flaky networks, so receiving the same chunk twice must be harmless (idempotent). Strict length validation catches truncated chunks early, before an assembled file with a hole gets a hash and becomes permanent.',
    }),
    codeEx({
      slug: 'content-hash',
      title: 'Streaming content hash',
      prompt: code`
        Export \`contentHash(chunks)\`: the SHA-256 hex digest of all chunks (strings) concatenated in order. Use \`createHash('sha256')\` from \`node:crypto\` and call \`update\` once per chunk instead of concatenating, as you would for a multi-GB file.
      `,
      starter: "import { createHash } from 'node:crypto';\n\nexport function contentHash(chunks) {\n  // your code here\n}\n",
      solution: code`
        import { createHash } from 'node:crypto';

        export function contentHash(chunks) {
          const h = createHash('sha256');
          for (const c of chunks) h.update(c);
          return h.digest('hex');
        }
      `,
      tests: [
        t('same digest however the content is split', `assert.equal(typeof mod.contentHash, 'function', 'export contentHash'); assert.equal(mod.contentHash(['hello world']), '${HELLO}'); assert.equal(mod.contentHash(['hello', ' ', 'world']), '${HELLO}'); assert.equal(mod.contentHash(['he', 'llo wor', 'ld']), '${HELLO}');`),
        t('empty and different content', "assert.equal(mod.contentHash([]), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'); assert.notEqual(mod.contentHash(['hello world!']), mod.contentHash(['hello world']));"),
        t("chunk order matters and the digest is lowercase hex", "const ab = mod.contentHash(['a', 'b']); assert.match(ab, /^[0-9a-f]{64}$/); assert.equal(ab, 'fb8e20fc2e4c3f248c60c39bd652f3c1347298bb977b8b4d5903b85055620603'); assert.notEqual(mod.contentHash(['b', 'a']), ab);"),
      ],
      hints: ['createHash returns an object with update() and digest().', 'digest("hex") gives the 64-character string.'],
      explanation:
        'Hashes are computed incrementally, so the digest is the same however the bytes were chunked; that is what lets the server hash an upload as chunks arrive without holding the whole file in memory. The hash then becomes the blob\'s address.',
    }),
    fnEx({
      slug: 'parallel-upload-time',
      title: 'Upload time with parallel chunks',
      difficulty: 1,
      prompt: code`
        Export \`parallelUploadMs({ chunks, chunkMs, concurrency })\`: chunks upload in waves of \`concurrency\`, each wave taking \`chunkMs\`. Return \`Math.ceil(chunks / concurrency) * chunkMs\` (0 chunks take 0 ms).
      `,
      fn: 'parallelUploadMs',
      cases: [
        { args: [{ chunks: 10, chunkMs: 2000, concurrency: 1 }], expect: 20000 },
        { args: [{ chunks: 10, chunkMs: 2000, concurrency: 4 }], expect: 6000 },
        { args: [{ chunks: 8, chunkMs: 500, concurrency: 8 }], expect: 500 },
        { args: [{ chunks: 0, chunkMs: 500, concurrency: 3 }], expect: 0 },
      ],
      starter: 'export function parallelUploadMs({ chunks, chunkMs, concurrency }) {\n  // your code here\n}\n',
      solution: code`
        export function parallelUploadMs({ chunks, chunkMs, concurrency }) {
          return Math.ceil(chunks / concurrency) * chunkMs;
        }
      `,
      hints: ['How many waves are needed?'],
      skills: ['capacity-estimation'],
      explanation:
        'This idealized model ignores shared bandwidth, but it shows why parallel chunks help on high-latency links: per-request latency, not bandwidth, often dominates. It is the "Map with bounded concurrency" idea from Performance & Caching applied to uploads.',
    }),
    codeEx({
      slug: 'blob-store',
      title: 'Reference-counted blob store',
      prompt: code`
        Export \`createBlobStore()\` with:
        - \`put(hash, size)\`: if the hash is new, store it with 1 reference and return \`{ deduped: false }\`; otherwise add a reference and return \`{ deduped: true }\`;
        - \`release(hash)\`: remove one reference; when none remain, delete the blob and return \`true\`; otherwise return \`false\` (unknown hashes return \`false\`);
        - \`stats()\`: \`{ blobs, physicalBytes, logicalBytes }\` where physical counts each stored blob once and logical counts each reference.
      `,
      starter: 'export function createBlobStore() {\n  // your code here\n}\n',
      solution: code`
        export function createBlobStore() {
          const blobs = new Map();
          return {
            put(hash, size) {
              const b = blobs.get(hash);
              if (b) {
                b.refs++;
                return { deduped: true };
              }
              blobs.set(hash, { size, refs: 1 });
              return { deduped: false };
            },
            release(hash) {
              const b = blobs.get(hash);
              if (!b) return false;
              b.refs--;
              if (b.refs > 0) return false;
              blobs.delete(hash);
              return true;
            },
            stats() {
              let physicalBytes = 0;
              let logicalBytes = 0;
              for (const b of blobs.values()) {
                physicalBytes += b.size;
                logicalBytes += b.size * b.refs;
              }
              return { blobs: blobs.size, physicalBytes, logicalBytes };
            },
          };
        }
      `,
      tests: [
        t('dedupes and counts references', "assert.equal(typeof mod.createBlobStore, 'function', 'export createBlobStore'); const s = mod.createBlobStore(); assert.deepStrictEqual(s.put('h1', 100), { deduped: false }); assert.deepStrictEqual(s.put('h1', 100), { deduped: true }); assert.deepStrictEqual(s.put('h2', 50), { deduped: false }); assert.deepStrictEqual(s.stats(), { blobs: 2, physicalBytes: 150, logicalBytes: 250 });"),
        t('frees only at zero references', "const s = mod.createBlobStore(); s.put('h', 10); s.put('h', 10); assert.equal(s.release('h'), false); assert.deepStrictEqual(s.stats(), { blobs: 1, physicalBytes: 10, logicalBytes: 10 }); assert.equal(s.release('h'), true); assert.deepStrictEqual(s.stats(), { blobs: 0, physicalBytes: 0, logicalBytes: 0 }); assert.equal(s.release('h'), false); assert.equal(s.release('nope'), false);"),
        t("logical bytes follow references", "const s = mod.createBlobStore(); s.put('h', 7); s.put('h', 7); s.put('h', 7); s.put('g', 1); assert.deepStrictEqual(s.stats(), { blobs: 2, physicalBytes: 8, logicalBytes: 22 }); s.release('h'); assert.deepStrictEqual(s.stats(), { blobs: 2, physicalBytes: 8, logicalBytes: 15 }); assert.equal(s.release('g'), true); assert.deepStrictEqual(s.put('g', 1), { deduped: false }, 'a freed blob is new again');"),
      ],
      hints: ['Store { size, refs } per hash.', 'Logical bytes multiply size by references.'],
      skills: ['system-design', 'data-transformation'],
      explanation:
        'Reference counting is what makes dedupe safe to delete from: a blob disappears only when the last file pointing at it is gone. The gap between logical and physical bytes is exactly the storage dedupe saves, and a great metric for the dashboard.',
    }),
  ],
);

// ---------- Lesson 2: metadata DB with real SQLite ----------

const metadata = lesson(
  'metadata-db',
  'Metadata schema, dedupe and listing in SQLite',
  `
## What you already know

- **SQL & Data Modeling**: primary keys, foreign keys, \`UNIQUE\` constraints, joins and \`GROUP BY\`.
- **Advanced SQL & Data Modeling**: transactions, upserts (\`ON CONFLICT ... DO UPDATE\`) and indexes.
- **API Design & Data Contracts**: "Page after an id", keyset pagination, here on file names.
- **Lesson 1**: content hashes and reference-counted blobs.

## Bytes and metadata live apart

Blob bytes go to object storage (cheap, huge, slow to query). Everything you **query** goes to a relational metadata database: who owns which file, its name, size and hash, and how many files reference each blob. A typical schema:

${SCHEMA_DOC}

Each file row points to a blob by hash; \`UNIQUE(owner, name)\` stops one user from having two files with the same name; \`ref_count\` says how many file rows use the blob.

> These exercises run **real SQLite** through \`node:sqlite\` in an in-memory database. Only the blob bytes are imagined.

### Worked example: register a file atomically

\`\`\`js
function registerFile(db, f) {
  db.exec('BEGIN');
  try {
    const existed = db.prepare('SELECT 1 FROM blobs WHERE hash = ?').get(f.hash) !== undefined;
    db.prepare('INSERT INTO blobs(hash, size, ref_count) VALUES (?, ?, 1) ' +
               'ON CONFLICT(hash) DO UPDATE SET ref_count = ref_count + 1').run(f.hash, f.size);
    db.prepare('INSERT INTO files(id, owner, name, hash, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(f.id, f.owner, f.name, f.hash, f.createdAt);
    db.exec('COMMIT');
    return { deduped: existed };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
\`\`\`

Line by line: everything happens in one transaction. We note whether the blob existed (that is the dedupe), then upsert it: insert with one reference, or bump the count. Then we insert the file row. If that fails, for example because the user already has a file with that name, \`ROLLBACK\` undoes the reference bump too, so counts never drift from reality.

### Common mistakes

- Updating \`ref_count\` and inserting the file in separate transactions: a crash between them leaves a count that is wrong forever.
- Deleting the blob row when its count reaches zero but forgetting the bytes in object storage (or the reverse). Real systems use a garbage-collection sweep for blobs with zero references.
- \`OFFSET\` pagination over a user's 50,000 files.
- Comparing rows from \`node:sqlite\` with \`deepStrictEqual\` without converting them: they have a null prototype.
`,
  [
    quiz({
      slug: 'quiz-split-metadata',
      prompt: 'Why store file metadata in a relational database but the file bytes in object storage, instead of putting the bytes in a BLOB column?',
      options: [
        'Metadata needs indexed queries and transactions; bytes need cheap, huge, replicated storage. Each system is good at one job',
        'Relational databases cannot store binary data',
        'Object storage supports SQL joins',
        'It makes uploads synchronous',
      ],
      answer: 0,
      hints: ['What do you query, and what do you only stream?'],
      skills: ['system-design', 'schema-design'],
      explanation:
        'Listing files, checking ownership and counting references are queries that benefit from indexes and transactions. Multi-GB bytes would bloat the database, its backups and its replicas. Splitting them lets each layer scale independently.',
    }),
    quiz({
      slug: 'quiz-orphans',
      prompt: 'An upload writes its bytes to object storage, then the metadata transaction fails. What is left behind, and what is the usual fix?',
      options: [
        'An orphaned blob with no metadata; a periodic garbage-collection job deletes blobs no row references (after a grace period)',
        'Nothing; object storage rolls back with the database',
        'A file row with no bytes; users see an error',
        'A duplicate file row',
      ],
      answer: 0,
      hints: ['The two stores do not share a transaction.'],
      skills: ['reliability', 'consistency'],
      explanation:
        'Two systems cannot commit atomically without heavy machinery, so one side can be left over. Orphan bytes are harmless but cost money, so a background sweep removes unreferenced blobs older than, say, a day (the grace period protects uploads still in progress).',
    }),
    outputEx({
      slug: 'output-dedupe-sql',
      prompt: 'This snippet runs real SQLite in memory. Predict exactly what it prints.',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE blobs(hash TEXT PRIMARY KEY, size INTEGER, ref_count INTEGER)');
        const up = db.prepare('INSERT INTO blobs VALUES (?, ?, 1) ON CONFLICT(hash) DO UPDATE SET ref_count = ref_count + 1');
        for (const [h, s] of [['aa', 100], ['bb', 40], ['aa', 100], ['aa', 100]]) up.run(h, s);
        const r = db.prepare('SELECT COUNT(*) AS blobs, SUM(size) AS physical, SUM(size * ref_count) AS logical FROM blobs').get();
        console.log(r.blobs, r.physical, r.logical);
      `,
      difficulty: 2,
      hints: ['aa is inserted once and bumped twice.'],
      skills: ['sql-aggregation'],
      explanation:
        'The upsert stores aa once with ref_count 3 and bb once with ref_count 1. Physical bytes are 100 + 40 = 140; logical bytes are 100 x 3 + 40 = 340. The difference, 200 bytes, is what dedupe saved.',
    }),
    codeEx({
      slug: 'create-schema',
      title: 'Create the metadata schema',
      prompt:
        'Export `createSchema(db)` that creates this schema on a `node:sqlite` `DatabaseSync` (foreign keys are already enabled):\n\n' +
        SCHEMA_DOC +
        '\n\nThe tests check behavior: unknown hashes, duplicate names per owner, missing values and negative sizes must be rejected.',
      starter: 'export function createSchema(db) {\n  // your code here\n}\n',
      solution: code`
        export function createSchema(db) {
          db.exec(\`
            CREATE TABLE blobs(
              hash TEXT PRIMARY KEY,
              size INTEGER NOT NULL CHECK(size >= 0),
              ref_count INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE files(
              id TEXT PRIMARY KEY,
              owner TEXT NOT NULL,
              name TEXT NOT NULL,
              hash TEXT NOT NULL REFERENCES blobs(hash),
              created_at INTEGER NOT NULL,
              UNIQUE(owner, name)
            );
          \`);
        }
      `,
      tests: [
        t('tables accept valid rows', `${DB} assert.equal(typeof mod.createSchema, 'function', 'export createSchema'); mod.createSchema(db); db.prepare('INSERT INTO blobs(hash, size) VALUES (?, ?)').run('h1', 10); assert.equal(db.prepare('SELECT ref_count FROM blobs').get().ref_count, 0, 'ref_count defaults to 0'); db.prepare('INSERT INTO files VALUES (?, ?, ?, ?, ?)').run('f1', 'ana', 'a.txt', 'h1', 1); db.prepare('INSERT INTO files VALUES (?, ?, ?, ?, ?)').run('f2', 'ben', 'a.txt', 'h1', 2); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM files').get().n, 2);`),
        t('constraints reject bad rows', `${DB} mod.createSchema(db); db.prepare('INSERT INTO blobs(hash, size) VALUES (?, ?)').run('h1', 10); db.prepare('INSERT INTO files VALUES (?, ?, ?, ?, ?)').run('f1', 'ana', 'a.txt', 'h1', 1); assert.throws(() => db.prepare('INSERT INTO files VALUES (?, ?, ?, ?, ?)').run('f2', 'ana', 'a.txt', 'h1', 2), /UNIQUE/, 'same owner and name'); assert.throws(() => db.prepare('INSERT INTO files VALUES (?, ?, ?, ?, ?)').run('f3', 'ana', 'b.txt', 'nope', 3), /FOREIGN KEY/); assert.throws(() => db.prepare('INSERT INTO blobs(hash, size) VALUES (?, ?)').run('h2', -1), /CHECK/); assert.throws(() => db.prepare('INSERT INTO files(id, owner, name, hash) VALUES (?, ?, ?, ?)').run('f4', 'ana', 'c.txt', 'h1'), /NOT NULL/);`),
        t("zero-byte blobs and duplicate hashes", `${DB} mod.createSchema(db); db.prepare('INSERT INTO blobs(hash, size) VALUES (?, ?)').run('empty', 0); assert.throws(() => db.prepare('INSERT INTO blobs(hash, size) VALUES (?, ?)').run('empty', 0), /UNIQUE|PRIMARY KEY/); assert.throws(() => db.prepare('INSERT INTO blobs(hash) VALUES (?)').run('h3'), /NOT NULL/); assert.throws(() => db.prepare('INSERT INTO files(id, owner, hash, created_at) VALUES (?, ?, ?, ?)').run('f', 'ana', 'empty', 1), /NOT NULL/, 'name is required');`),
      ],
      hints: ['db.exec can run several statements at once.', 'Put UNIQUE(owner, name) as a table constraint.'],
      skills: ['schema-design'],
      explanation:
        'Constraints are the last line of defense: even if application code has a bug, the database refuses a file pointing at a missing blob or a second "a.txt" for the same owner. The UNIQUE constraint also creates an index on (owner, name), which makes per-owner listing fast.',
    }),
    codeEx({
      slug: 'register-file',
      title: 'Register a file with dedupe, atomically',
      prompt: code`
        The tests create the schema above. Export \`registerFile(db, { id, owner, name, hash, size, createdAt })\`.
        In **one transaction**: upsert the blob (insert with \`ref_count = 1\`, or add 1 if the hash exists), then insert the file row. Return \`{ deduped }\` (true if the blob already existed).
        If anything fails (for example a duplicate name), roll back so the reference count is unchanged, and rethrow the error.
      `,
      starter: 'export function registerFile(db, { id, owner, name, hash, size, createdAt }) {\n  // your code here\n}\n',
      solution: code`
        export function registerFile(db, { id, owner, name, hash, size, createdAt }) {
          db.exec('BEGIN');
          try {
            const existed = db.prepare('SELECT 1 FROM blobs WHERE hash = ?').get(hash) !== undefined;
            db.prepare('INSERT INTO blobs(hash, size, ref_count) VALUES (?, ?, 1) ON CONFLICT(hash) DO UPDATE SET ref_count = ref_count + 1').run(hash, size);
            db.prepare('INSERT INTO files(id, owner, name, hash, created_at) VALUES (?, ?, ?, ?, ?)').run(id, owner, name, hash, createdAt);
            db.exec('COMMIT');
            return { deduped: existed };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('dedupes identical content', `${WITH_SCHEMA} assert.equal(typeof mod.registerFile, 'function', 'export registerFile'); assert.deepStrictEqual(mod.registerFile(db, { id: 'f1', owner: 'ana', name: 'cat.jpg', hash: 'h1', size: 500, createdAt: 1 }), { deduped: false }); assert.deepStrictEqual(mod.registerFile(db, { id: 'f2', owner: 'ben', name: 'meme.jpg', hash: 'h1', size: 500, createdAt: 2 }), { deduped: true }); assert.deepStrictEqual(plain(db.prepare('SELECT hash, size, ref_count FROM blobs').all()), [{ hash: 'h1', size: 500, ref_count: 2 }]); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM files').get().n, 2);`),
        t('failure rolls back the reference', `${WITH_SCHEMA} mod.registerFile(db, { id: 'f1', owner: 'ana', name: 'a.txt', hash: 'h1', size: 5, createdAt: 1 }); assert.throws(() => mod.registerFile(db, { id: 'f2', owner: 'ana', name: 'a.txt', hash: 'h1', size: 5, createdAt: 2 }), /UNIQUE/); assert.equal(db.prepare('SELECT ref_count FROM blobs WHERE hash = ?').get('h1').ref_count, 1); assert.throws(() => mod.registerFile(db, { id: 'f3', owner: 'ana', name: 'a.txt', hash: 'h2', size: 9, createdAt: 3 }), /UNIQUE/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM blobs WHERE hash = ?').get('h2').n, 0, 'new blob row rolled back'); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.deepStrictEqual(mod.registerFile(db, { id: 'f4', owner: 'ana', name: 'b.txt', hash: 'h2', size: 9, createdAt: 4 }), { deduped: false });`),
        t("separate blobs per hash, third reference", `${WITH_SCHEMA} const r = []; r.push(mod.registerFile(db, { id: 'a', owner: 'o', name: '1', hash: 'h1', size: 3, createdAt: 1 })); r.push(mod.registerFile(db, { id: 'b', owner: 'o', name: '2', hash: 'h2', size: 8, createdAt: 2 })); r.push(mod.registerFile(db, { id: 'c', owner: 'o', name: '3', hash: 'h1', size: 3, createdAt: 3 })); r.push(mod.registerFile(db, { id: 'd', owner: 'p', name: '1', hash: 'h1', size: 3, createdAt: 4 })); assert.deepStrictEqual(r.map((x) => x.deduped), [false, false, true, true]); assert.deepStrictEqual(plain(db.prepare('SELECT hash, size, ref_count FROM blobs ORDER BY hash').all()), [{ hash: 'h1', size: 3, ref_count: 3 }, { hash: 'h2', size: 8, ref_count: 1 }]); assert.equal(db.prepare('SELECT created_at FROM files WHERE id = ?').get('d').created_at, 4);`),
      ],
      hints: ['BEGIN, then try { ... COMMIT } catch { ROLLBACK; throw }.', 'INSERT ... ON CONFLICT(hash) DO UPDATE SET ref_count = ref_count + 1.'],
      skills: ['sql-transactions', 'consistency'],
      explanation:
        'The transaction makes the reference count and the file rows change together or not at all. The test proves it by forcing a UNIQUE violation after the blob upsert already ran; without the rollback, ref_count would drift upward and the blob could never be freed.',
    }),
    codeEx({
      slug: 'delete-file',
      title: 'Delete a file and release its blob',
      prompt: code`
        The tests create the schema above. Export \`deleteFile(db, id)\`. If no such file exists return \`{ deleted: false, blobFreed: null }\`.
        Otherwise, in one transaction: delete the file row, decrement its blob's \`ref_count\`, and delete the blob row if the count reaches 0. Return \`{ deleted: true, blobFreed }\` where \`blobFreed\` is the hash if the blob row was deleted, else \`null\` (the caller then deletes the bytes).
      `,
      starter: 'export function deleteFile(db, id) {\n  // your code here\n}\n',
      solution: code`
        export function deleteFile(db, id) {
          db.exec('BEGIN');
          try {
            const file = db.prepare('SELECT hash FROM files WHERE id = ?').get(id);
            if (!file) {
              db.exec('COMMIT');
              return { deleted: false, blobFreed: null };
            }
            db.prepare('DELETE FROM files WHERE id = ?').run(id);
            db.prepare('UPDATE blobs SET ref_count = ref_count - 1 WHERE hash = ?').run(file.hash);
            const { ref_count } = db.prepare('SELECT ref_count FROM blobs WHERE hash = ?').get(file.hash);
            let blobFreed = null;
            if (ref_count <= 0) {
              db.prepare('DELETE FROM blobs WHERE hash = ?').run(file.hash);
              blobFreed = file.hash;
            }
            db.exec('COMMIT');
            return { deleted: true, blobFreed };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('frees the blob only with the last reference', `${WITH_SCHEMA} assert.equal(typeof mod.deleteFile, 'function', 'export deleteFile'); db.exec("INSERT INTO blobs VALUES ('h1', 10, 2), ('h2', 5, 1); INSERT INTO files VALUES ('f1', 'ana', 'a', 'h1', 1), ('f2', 'ben', 'b', 'h1', 2), ('f3', 'ana', 'c', 'h2', 3)"); assert.deepStrictEqual(mod.deleteFile(db, 'f1'), { deleted: true, blobFreed: null }); assert.equal(db.prepare("SELECT ref_count FROM blobs WHERE hash = 'h1'").get().ref_count, 1); assert.deepStrictEqual(mod.deleteFile(db, 'f2'), { deleted: true, blobFreed: 'h1' }); assert.deepStrictEqual(mod.deleteFile(db, 'f2'), { deleted: false, blobFreed: null }); assert.deepStrictEqual(plain(db.prepare('SELECT hash, ref_count FROM blobs').all()), [{ hash: 'h2', ref_count: 1 }]); assert.deepStrictEqual(plain(db.prepare('SELECT id FROM files').all()), [{ id: 'f3' }]); db.exec('BEGIN'); db.exec('ROLLBACK');`),
        t("unknown id is a no-op and leaves no open transaction", `${WITH_SCHEMA} db.exec("INSERT INTO blobs VALUES ('h1', 10, 1); INSERT INTO files VALUES ('f1', 'ana', 'a', 'h1', 1)"); assert.deepStrictEqual(mod.deleteFile(db, 'nope'), { deleted: false, blobFreed: null }); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.deepStrictEqual(plain(db.prepare('SELECT hash, ref_count FROM blobs').all()), [{ hash: 'h1', ref_count: 1 }]); assert.deepStrictEqual(mod.deleteFile(db, 'f1'), { deleted: true, blobFreed: 'h1' }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM blobs').get().n, 0);`),
        t("a blob shared by three files", `${WITH_SCHEMA} db.exec("INSERT INTO blobs VALUES ('h', 4, 3); INSERT INTO files VALUES ('1', 'a', 'x', 'h', 1), ('2', 'b', 'x', 'h', 2), ('3', 'c', 'x', 'h', 3)"); assert.deepStrictEqual(['2', '3', '1'].map((id) => mod.deleteFile(db, id).blobFreed), [null, null, 'h']); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM files').get().n, 0);`),
      ],
      hints: ['Look up the file\'s hash first.', 'Delete the file row before the blob row, or the foreign key will complain.'],
      skills: ['sql-transactions', 'consistency'],
      explanation:
        'Deleting the file before touching the blob respects the foreign key, and doing it all in one transaction keeps ref_count equal to the number of file rows. Returning the freed hash hands the slow, non-transactional part (deleting bytes from object storage) to the caller or a GC job.',
    }),
    codeEx({
      slug: 'list-files',
      title: 'Keyset listing by name',
      prompt: code`
        The tests create the schema above. Export \`listFiles(db, owner, { afterName = null, limit })\` returning \`{ items, nextAfter }\`:
        - \`items\`: up to \`limit\` of the owner's files as \`{ id, name, size }\` (size from the blob), ordered by name, with names strictly greater than \`afterName\` when given;
        - \`nextAfter\`: the last item's name if more files remain, else \`null\`.
        Use a parameterized query with \`LIMIT\` (no \`OFFSET\`).
      `,
      starter: 'export function listFiles(db, owner, { afterName = null, limit }) {\n  // your code here\n}\n',
      solution: code`
        export function listFiles(db, owner, { afterName = null, limit }) {
          const rows = db
            .prepare('SELECT f.id AS id, f.name AS name, b.size AS size FROM files f JOIN blobs b ON b.hash = f.hash WHERE f.owner = ? AND (? IS NULL OR f.name > ?) ORDER BY f.name LIMIT ?')
            .all(owner, afterName, afterName, limit + 1)
            .map((r) => ({ id: r.id, name: r.name, size: r.size }));
          const items = rows.slice(0, limit);
          return { items, nextAfter: rows.length > limit ? items[items.length - 1].name : null };
        }
      `,
      tests: [
        t('pages through one owner', `${WITH_SCHEMA} assert.equal(typeof mod.listFiles, 'function', 'export listFiles'); db.exec("INSERT INTO blobs VALUES ('h1', 10, 3), ('h2', 20, 1); INSERT INTO files VALUES ('1', 'ana', 'c.txt', 'h1', 1), ('2', 'ana', 'a.txt', 'h2', 2), ('3', 'ana', 'b.txt', 'h1', 3), ('4', 'ben', 'a0.txt', 'h1', 4)"); const p1 = plain(mod.listFiles(db, 'ana', { limit: 2 })); assert.deepStrictEqual(p1, { items: [{ id: '2', name: 'a.txt', size: 20 }, { id: '3', name: 'b.txt', size: 10 }], nextAfter: 'b.txt' }); assert.deepStrictEqual(plain(mod.listFiles(db, 'ana', { afterName: 'b.txt', limit: 2 })), { items: [{ id: '1', name: 'c.txt', size: 10 }], nextAfter: null }); assert.deepStrictEqual(plain(mod.listFiles(db, 'zed', { limit: 5 })), { items: [], nextAfter: null });`),
        t('exact page boundary and hostile names', `${WITH_SCHEMA} db.exec("INSERT INTO blobs VALUES ('h', 1, 2); INSERT INTO files VALUES ('1', 'o', 'a', 'h', 1), ('2', 'o', 'b', 'h', 2)"); assert.deepStrictEqual(plain(mod.listFiles(db, 'o', { limit: 2 })).nextAfter, null, 'no extra page when exactly limit rows remain'); assert.deepStrictEqual(plain(mod.listFiles(db, "o' OR '1'='1", { limit: 5 })).items, [], 'owner must be a bound parameter');`),
        t("limit 1 walks every page of one owner", `${WITH_SCHEMA} db.exec("INSERT INTO blobs VALUES ('h', 2, 5); INSERT INTO files VALUES ('1', 'ana', 'b', 'h', 1), ('2', 'ben', 'bb', 'h', 2), ('3', 'ana', 'c', 'h', 3), ('4', 'ana', 'a', 'h', 4), ('5', 'ben', 'a', 'h', 5)"); const names = []; let after = null; for (let i = 0; i < 5; i++) { const p = plain(mod.listFiles(db, 'ana', { afterName: after, limit: 1 })); names.push(...p.items.map((x) => x.name)); after = p.nextAfter; if (after === null) break; } assert.deepStrictEqual(names, ['a', 'b', 'c']); assert.deepStrictEqual(plain(mod.listFiles(db, 'ana', { afterName: 'c', limit: 3 })), { items: [], nextAfter: null });`),
      ],
      hints: ['Fetch limit + 1 rows to learn whether another page exists.', '(? IS NULL OR f.name > ?) handles the first page.'],
      skills: ['pagination', 'sql-joins'],
      explanation:
        'Keyset pagination uses the UNIQUE(owner, name) index to jump straight to the next page, so page 500 costs the same as page 1; OFFSET would scan and discard every earlier row. Fetching one extra row is the cheap way to know whether to return a next cursor.',
    }),
    codeEx({
      slug: 'storage-by-owner',
      title: 'Storage report per owner',
      prompt: code`
        The tests create the schema above. Export \`storageByOwner(db)\` returning \`[{ owner, files, logicalBytes }]\`: each owner's file count and the sum of their files' blob sizes, ordered by \`logicalBytes\` descending, then \`owner\` ascending. Return plain objects.
      `,
      starter: 'export function storageByOwner(db) {\n  // your code here\n}\n',
      solution: code`
        export function storageByOwner(db) {
          return db
            .prepare('SELECT f.owner AS owner, COUNT(*) AS files, SUM(b.size) AS logicalBytes FROM files f JOIN blobs b ON b.hash = f.hash GROUP BY f.owner ORDER BY logicalBytes DESC, owner ASC')
            .all()
            .map((r) => ({ owner: r.owner, files: r.files, logicalBytes: r.logicalBytes }));
        }
      `,
      tests: [
        t('aggregates per owner', `${WITH_SCHEMA} assert.equal(typeof mod.storageByOwner, 'function', 'export storageByOwner'); db.exec("INSERT INTO blobs VALUES ('h1', 100, 2), ('h2', 30, 1), ('h3', 70, 1); INSERT INTO files VALUES ('1', 'ana', 'a', 'h1', 1), ('2', 'ben', 'b', 'h1', 2), ('3', 'ben', 'c', 'h2', 3), ('4', 'cy', 'd', 'h3', 4), ('5', 'dee', 'e', 'h2', 5), ('6', 'dee', 'f', 'h3', 6)"); assert.deepStrictEqual(plain(mod.storageByOwner(db)), [{ owner: 'ben', files: 2, logicalBytes: 130 }, { owner: 'ana', files: 1, logicalBytes: 100 }, { owner: 'dee', files: 2, logicalBytes: 100 }, { owner: 'cy', files: 1, logicalBytes: 70 }]);`),
        t('empty database', `${WITH_SCHEMA} assert.deepStrictEqual(plain(mod.storageByOwner(db)), []);`),
        t("one owner with the same blob twice", `${WITH_SCHEMA} db.exec("INSERT INTO blobs VALUES ('h', 50, 2), ('g', 1, 1); INSERT INTO files VALUES ('1', 'zed', 'a', 'h', 1), ('2', 'zed', 'b', 'h', 2), ('3', 'amy', 'c', 'g', 3)"); assert.deepStrictEqual(plain(mod.storageByOwner(db)), [{ owner: 'zed', files: 2, logicalBytes: 100 }, { owner: 'amy', files: 1, logicalBytes: 1 }]);`),
      ],
      hints: ['JOIN files to blobs, GROUP BY owner.', 'ORDER BY the aggregate alias, then owner.'],
      skills: ['sql-aggregation', 'sql-joins'],
      explanation:
        'Quotas and billing are charged on logical bytes (what each user stored), even though dedupe means physical bytes are lower. The report is a classic join plus GROUP BY; at scale it would be precomputed nightly rather than run on demand.',
    }),
    codeEx({
      slug: 'upload-challenge',
      title: 'Challenge: the upload service end to end',
      difficulty: 3,
      prompt: code`
        Export \`createUploadService(db, { chunkSize, now, nextId })\`. \`db\` is an empty \`node:sqlite\` database with foreign keys on; \`now()\` and \`nextId()\` are injected.
        - \`init()\`: create the \`blobs\` and \`files\` schema from this lesson.
        - \`begin(owner, name, size)\` returns an upload id from \`nextId()\`. Sessions live in memory.
        - \`putChunk(uploadId, index, text)\`: \`text\` is the chunk content (1 character = 1 byte). Throw \`Error('bad chunk')\` for an unknown upload, an index outside the plan, or a wrong length. A retry of a stored index is ignored. Return the number of chunks still missing.
        - \`complete(uploadId)\`: throw \`Error('incomplete')\` if chunks are missing. Otherwise compute the SHA-256 hex of the chunks in index order (with \`node:crypto\`), and in one transaction upsert the blob (dedupe by hash, ref counting) and insert the file row (\`id\` = upload id, \`created_at\` = \`now()\`). On a duplicate name, roll back and throw \`Error('name taken')\` (the session stays open). On success, remove the session and return \`{ fileId, hash, deduped }\`.
        - \`abort(uploadId)\`: forget the session; later calls on it throw \`Error('bad chunk')\`.
        A size of 0 has no chunks and can complete immediately.
      `,
      starter: "import { createHash } from 'node:crypto';\n\nexport function createUploadService(db, { chunkSize, now, nextId }) {\n  // your code here\n}\n",
      solution: code`
        import { createHash } from 'node:crypto';

        export function createUploadService(db, { chunkSize, now, nextId }) {
          const sessions = new Map();

          function session(id) {
            const s = sessions.get(id);
            if (!s) throw new Error('bad chunk');
            return s;
          }

          return {
            init() {
              db.exec(
                'CREATE TABLE blobs(hash TEXT PRIMARY KEY, size INTEGER NOT NULL CHECK(size >= 0), ref_count INTEGER NOT NULL DEFAULT 0);' +
                  'CREATE TABLE files(id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, hash TEXT NOT NULL REFERENCES blobs(hash), created_at INTEGER NOT NULL, UNIQUE(owner, name));',
              );
            },
            begin(owner, name, size) {
              const id = nextId();
              sessions.set(id, { owner, name, size, count: Math.ceil(size / chunkSize), chunks: new Map() });
              return id;
            },
            putChunk(id, index, text) {
              const s = session(id);
              const expected = Math.min(s.size, (index + 1) * chunkSize) - index * chunkSize;
              if (!Number.isInteger(index) || index < 0 || index >= s.count || text.length !== expected) throw new Error('bad chunk');
              if (!s.chunks.has(index)) s.chunks.set(index, text);
              return s.count - s.chunks.size;
            },
            complete(id) {
              const s = session(id);
              if (s.chunks.size !== s.count) throw new Error('incomplete');
              const h = createHash('sha256');
              for (let i = 0; i < s.count; i++) h.update(s.chunks.get(i));
              const hash = h.digest('hex');
              db.exec('BEGIN');
              let deduped;
              try {
                deduped = db.prepare('SELECT 1 FROM blobs WHERE hash = ?').get(hash) !== undefined;
                db.prepare('INSERT INTO blobs(hash, size, ref_count) VALUES (?, ?, 1) ON CONFLICT(hash) DO UPDATE SET ref_count = ref_count + 1').run(hash, s.size);
                db.prepare('INSERT INTO files(id, owner, name, hash, created_at) VALUES (?, ?, ?, ?, ?)').run(id, s.owner, s.name, hash, now());
                db.exec('COMMIT');
              } catch (err) {
                db.exec('ROLLBACK');
                if (/UNIQUE/.test(String(err && err.message))) throw new Error('name taken');
                throw err;
              }
              sessions.delete(id);
              return { fileId: id, hash, deduped };
            },
            abort(id) {
              sessions.delete(id);
            },
          };
        }
      `,
      tests: [
        t('chunked upload lands in SQLite', `${DB} ${PLAIN} assert.equal(typeof mod.createUploadService, 'function', 'export createUploadService'); let n = 0; const svc = mod.createUploadService(db, { chunkSize: 4, now: () => 1000, nextId: () => 'u' + (++n) }); svc.init(); const id = svc.begin('ana', 'hello.txt', 11); assert.equal(id, 'u1'); assert.equal(svc.putChunk(id, 2, 'rld'), 2); assert.equal(svc.putChunk(id, 0, 'hell'), 1); assert.equal(svc.putChunk(id, 0, 'hell'), 1, 'retry ignored'); assert.throws(() => svc.complete(id), /incomplete/); assert.equal(svc.putChunk(id, 1, 'o wo'), 0); assert.deepStrictEqual(svc.complete(id), { fileId: 'u1', hash: '${HELLO}', deduped: false }); assert.deepStrictEqual(plain(db.prepare('SELECT * FROM files').all()), [{ id: 'u1', owner: 'ana', name: 'hello.txt', hash: '${HELLO}', created_at: 1000 }]); assert.deepStrictEqual(plain(db.prepare('SELECT * FROM blobs').all()), [{ hash: '${HELLO}', size: 11, ref_count: 1 }]); assert.throws(() => svc.putChunk(id, 0, 'hell'), /bad chunk/, 'completed session is gone');`),
        t('dedupe across users and different chunking', `${DB} ${PLAIN} let n = 0; const svc = mod.createUploadService(db, { chunkSize: 6, now: () => 5, nextId: () => 'x' + (++n) }); svc.init(); const a = svc.begin('ana', 'a.txt', 11); svc.putChunk(a, 0, 'hello '); svc.putChunk(a, 1, 'world'); assert.equal(svc.complete(a).deduped, false); const b = svc.begin('ben', 'copy.txt', 11); svc.putChunk(b, 1, 'world'); svc.putChunk(b, 0, 'hello '); assert.deepStrictEqual(svc.complete(b), { fileId: 'x2', hash: '${HELLO}', deduped: true }); assert.equal(db.prepare('SELECT ref_count FROM blobs').get().ref_count, 2); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM files').get().n, 2);`),
        t('validation, name conflicts and abort', `${DB} let n = 0; const svc = mod.createUploadService(db, { chunkSize: 4, now: () => 5, nextId: () => 'y' + (++n) }); svc.init(); const a = svc.begin('ana', 'same.txt', 5); assert.throws(() => svc.putChunk(a, 1, 'xx'), /bad chunk/, 'last chunk is 1 byte'); assert.throws(() => svc.putChunk(a, 2, 'x'), /bad chunk/); assert.throws(() => svc.putChunk('nope', 0, 'abcd'), /bad chunk/); svc.putChunk(a, 0, 'abcd'); svc.putChunk(a, 1, 'e'); svc.complete(a); const b = svc.begin('ana', 'same.txt', 3); svc.putChunk(b, 0, 'xyz'); assert.throws(() => svc.complete(b), /name taken/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM blobs').get().n, 1, 'blob for the failed upload rolled back'); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.throws(() => svc.complete(b), /name taken/, 'session stays open for a rename or retry'); const c = svc.begin('ana', 'gone.txt', 4); svc.abort(c); assert.throws(() => svc.putChunk(c, 0, 'abcd'), /bad chunk/); const e = svc.begin('ana', 'empty.txt', 0); assert.equal(svc.complete(e).hash, 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');`),
      ],
      hints: [
        'Keep sessions in a Map: { owner, name, size, count, chunks: Map(index -> text) }.',
        'Hash the chunks in index order with update(), not in arrival order.',
        'Wrap the blob upsert and file insert in BEGIN/COMMIT, ROLLBACK on error, and translate UNIQUE failures to name taken.',
      ],
      skills: ['system-design', 'sql-transactions'],
      explanation:
        'This integrates the module: a chunk plan with strict validation and idempotent retries, a streaming content hash computed from received bytes (never trusted from the client), and a transactional metadata write that dedupes by hash. Hashing in index order is essential: the second test uploads chunks out of order and must still produce the same digest.',
    }),
    codeEx({
      slug: 'finalize-upload',
      title: 'Finalize an upload with dedupe',
      reviewOf: ref(M, 'metadata-db', 'upload-challenge'),
      prompt: code`
        A mobile client uploads all chunks to a temporary area and calls "finalize". The tests create the schema from this lesson.
        Export \`finalizeUpload(db, { id, owner, name, chunks, createdAt })\` where \`chunks\` is an array of strings in order:
        - compute the SHA-256 hex of the chunks (streaming \`update\` per chunk) and the size (total characters);
        - in one transaction, upsert the blob with reference counting and insert the file row; on any error roll back and rethrow;
        - return \`{ hash, size, deduped }\`.
      `,
      starter: "import { createHash } from 'node:crypto';\n\nexport function finalizeUpload(db, { id, owner, name, chunks, createdAt }) {\n  // your code here\n}\n",
      solution: code`
        import { createHash } from 'node:crypto';

        export function finalizeUpload(db, { id, owner, name, chunks, createdAt }) {
          const h = createHash('sha256');
          let size = 0;
          for (const c of chunks) {
            h.update(c);
            size += c.length;
          }
          const hash = h.digest('hex');
          db.exec('BEGIN');
          try {
            const deduped = db.prepare('SELECT 1 FROM blobs WHERE hash = ?').get(hash) !== undefined;
            db.prepare('INSERT INTO blobs(hash, size, ref_count) VALUES (?, ?, 1) ON CONFLICT(hash) DO UPDATE SET ref_count = ref_count + 1').run(hash, size);
            db.prepare('INSERT INTO files(id, owner, name, hash, created_at) VALUES (?, ?, ?, ?, ?)').run(id, owner, name, hash, createdAt);
            db.exec('COMMIT');
            return { hash, size, deduped };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('hashes, registers and dedupes', `${WITH_SCHEMA} assert.equal(typeof mod.finalizeUpload, 'function', 'export finalizeUpload'); assert.deepStrictEqual(mod.finalizeUpload(db, { id: 'f1', owner: 'ana', name: 'h.txt', chunks: ['hello', ' world'], createdAt: 1 }), { hash: '${HELLO}', size: 11, deduped: false }); assert.deepStrictEqual(mod.finalizeUpload(db, { id: 'f2', owner: 'ben', name: 'h.txt', chunks: ['hello world'], createdAt: 2 }), { hash: '${HELLO}', size: 11, deduped: true }); assert.deepStrictEqual(plain(db.prepare('SELECT size, ref_count FROM blobs').all()), [{ size: 11, ref_count: 2 }]);`),
        t('rolls back on conflict', `${WITH_SCHEMA} mod.finalizeUpload(db, { id: 'f1', owner: 'ana', name: 'x', chunks: ['a'], createdAt: 1 }); assert.throws(() => mod.finalizeUpload(db, { id: 'f2', owner: 'ana', name: 'x', chunks: ['b'], createdAt: 2 }), /UNIQUE/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM blobs').get().n, 1); db.exec('BEGIN'); db.exec('ROLLBACK');`),
        t("size counts characters and empty chunks are fine", `${WITH_SCHEMA} assert.deepStrictEqual(mod.finalizeUpload(db, { id: 'f1', owner: 'o', name: 'n', chunks: ['ab', '', 'c'], createdAt: 7 }), { hash: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', size: 3, deduped: false }); assert.equal(mod.finalizeUpload(db, { id: 'f2', owner: 'o', name: 'm', chunks: ['abc'], createdAt: 8 }).deduped, true); assert.deepStrictEqual(plain(db.prepare('SELECT id, hash, created_at FROM files ORDER BY id').all()).map((r) => r.created_at), [7, 8]);`),
      ],
      hints: ['Hash and measure first, outside the transaction.', 'Reuse the register-file transaction shape.'],
      skills: ['sql-transactions', 'system-design'],
      explanation:
        'Computing the hash before opening the transaction keeps the transaction short, which matters because SQLite (and row locks in other databases) block other writers while it is open. The content address makes the second upload a cheap reference bump instead of another copy of the bytes.',
    }),
    writtenEx({
      slug: 'review-storage-pr',
      title: 'Design review: "simple file storage"',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'schema-design'],
      prompt: code`
        A PR adds file storage to the product:

        - \`POST /files\` accepts the whole file in one request (up to 2 GB) and stores it in a \`files.content BLOB\` column next to \`owner\` and \`name\`.
        - Dedupe: the client sends \`X-Content-SHA256\`; if a row with that hash exists, the server links the user to it and skips the body.
        - \`DELETE /files/:id\` deletes the row and, "to save space", any other row with the same hash.
        - \`GET /files?page=N\` uses \`LIMIT 50 OFFSET N*50\`.
        - Counts of how many users share a blob are kept in a separate \`blob_refs\` table updated after the file insert commits.

        Write a review: problems (with concrete failure scenarios), the design you would ask for, and how to verify it.
      `,
      starter: 'Problems:\n\nRequested design:\n\nVerification:\n',
      solution: code`
        Problems:
        1. Single 2 GB requests fail and restart on any network blip, tie up a server thread for minutes, and have no resume. Use chunked, resumable uploads with a session that tracks received chunks and validates lengths; retries of a chunk are idempotent.
        2. Bytes in a BLOB column bloat the database, its backups and every replica, and make metadata queries slower. Put bytes in object storage addressed by hash; keep only metadata (owner, name, hash, size, created_at) in SQL with UNIQUE(owner, name) and a foreign key to blobs.
        3. Trusting the client's X-Content-SHA256 lets anyone who knows a hash obtain another user's file. Compute the hash on the server from the received bytes (streaming update per chunk) before deduping.
        4. Deleting every row with the same hash deletes other users' files. Use reference counts: decrement on delete, free the blob only at zero.
        5. Updating blob_refs after the insert commits means a crash between the two leaves counts wrong forever. Upsert the blob ref count and insert the file in one transaction; a GC sweep handles orphan bytes in object storage.
        6. OFFSET pagination gets slower with depth and shifts when files are added. Use keyset pagination on (owner, name).
        Verification: tests that upload chunks out of order and with retries and check the digest; a test forcing a UNIQUE conflict after the blob upsert and asserting ref_count is unchanged; deleting one of two deduped files and asserting the other still downloads; and a check that an unknown claimed hash never grants access.
      `,
      rubric: rubric([
        ['chunked', 'Replaces single huge requests with chunked, resumable, idempotent uploads.'],
        ['split-storage', 'Moves bytes to object storage addressed by hash and keeps metadata in SQL with constraints.'],
        ['trust-hash', 'Identifies the client-supplied hash as a data-exposure vulnerability and requires server-side hashing.'],
        ['refcount', 'Replaces delete-all-by-hash with reference counting, updated in the same transaction as file rows.'],
        ['pagination', 'Replaces OFFSET with keyset pagination.'],
        ['verification', 'Proposes concrete tests for ordering/retries, rollback, shared-blob deletion and hash trust.'],
      ]),
      hints: ['Ask what happens to user B\'s file when user A deletes an identical one.', 'Who computes the hash in this PR?'],
      explanation:
        'Storage systems fail in costly ways: lost data, leaked data, or a bill that grows forever. Every requested change maps to a module exercise: chunk sessions, content hashing, reference counts in transactions, and keyset listing.',
    }),
  ],
);

export default module_(M, 'Case study: file uploads and storage metadata', [chunked, metadata]);
