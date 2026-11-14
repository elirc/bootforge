import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, variants, code } from '../_lib.mjs';
import { filesLesson, httpServerLesson, shutdownLesson } from './files-servers.mjs';

/** Test prelude for real-file stream tests: a fresh temp directory `dir` (remove it in a finally). */
const TMP_PRELUDE = "const fs = await import('node:fs/promises'); const path = await import('node:path'); const os = await import('node:os'); const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bf-node-'));";

// ---------- Lesson: crypto-and-ids ----------

const cryptoLesson = lesson(
  'crypto-and-ids',
  'Hashing and IDs',
  `
## Fingerprints for data

A cryptographic hash turns any input into a fixed-size fingerprint. \`node:crypto\` ships the standard algorithms:

\`\`\`js
import { createHash, randomUUID } from 'node:crypto';

function sha256Hex(s) {
  return createHash('sha256').update(s).digest('hex');
}
sha256Hex('abc');
// 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
\`\`\`

Line by line: \`createHash\` picks the algorithm, \`update\` feeds bytes in (you can call it repeatedly for streams), and \`digest('hex')\` closes the hash and renders the 32 result bytes as 64 hex characters. Three properties make hashes useful: **deterministic** (same input → same output, on every machine, forever — which is why we can test them against fixed strings), **one-way** (no feasible way back to the input), and **collision-resistant** (two inputs sharing a hash is astronomically unlikely). That combination powers cache keys, content fingerprints, dedupe, and sharding.

Random identifiers are the other half:

\`\`\`js
randomUUID();  // '3b241101-e2bb-4255-8caf-4136c566a962' — different every call
\`\`\`

Testing rule: **never assert a specific random value**. Test the *format* (regex) and *uniqueness* (two calls differ), nothing more.

### Common mistakes

- Using sha256 for passwords. It is deliberately FAST — attackers love fast. Passwords need bcrypt/scrypt/argon2.
- Treating a truncated hash as collision-proof. 8 hex chars is fine for display, not for identity.
- Hashing objects without a canonical serialization — key order changes the JSON, which changes the hash.
`,
  [
    quiz({
      slug: 'quiz-deterministic',
      prompt: "Your laptop computes `sha256Hex('abc')` today; a server in another country computes it next year. How do the results compare?",
      options: [
        "Different, because each hash mixes in a timestamp",
        "Different, because Node salts hashes per machine",
        "Identical: SHA-256 depends only on its input",
        "The same first half, then a random suffix",
      ],
      answer: 2,
      explanation:
        'Determinism is the property everything else builds on: cache keys match across servers, content fingerprints are comparable years later, and course exercises can assert exact digests. Anything time- or machine-dependent would make a hash useless as an identifier.',
    }),
    quiz({
      slug: 'quiz-one-way',
      prompt: 'You have the hash `2cf24dba...` and know it is sha256 of some string. How do you recover the string?',
      options: [
        "Call `crypto.createUnhash('sha256')`",
        "In general you cannot; you can only guess and compare",
        "Decode the hex as base64: a digest is just encoded input",
        "Ask digest() for its saved copy of the input",
      ],
      answer: 1,
      explanation:
        'No inverse exists — information is destroyed (infinitely many inputs map to each 256-bit output). But note the fine print: if the input space is SMALL (common passwords!), guess-and-compare works brilliantly. That is exactly why fast hashes are wrong for passwords and why rainbow tables exist.',
    }),
    quiz({
      slug: 'quiz-password-hash',
      prompt: 'Why is plain sha256 the WRONG tool for storing passwords, even though it is one-way?',
      options: [
        "sha256 can be reversed for short inputs",
        "It is fast, so attackers can try billions of guesses per second",
        "Its 256-bit output is too short to hold a long password safely",
        "Passwords contain characters sha256 cannot process",
      ],
      answer: 1,
      explanation:
        'Speed is a feature for checksums and a vulnerability for passwords: a GPU rig tries billions of sha256 guesses per second against a leaked database. bcrypt and friends are deliberately slow and salted, turning a weekend crack into centuries. Same math family, opposite design goal.',
    }),
    quiz({
      slug: 'quiz-uuid-testing',
      prompt: 'How should a test verify a function that returns `crypto.randomUUID()`?',
      options: [
        "Assert it equals a UUID that was recorded from an earlier run",
        "Seed Math.random first, then assert the exact value",
        "Check the format, and that two calls return different values",
        "Skip it: randomness cannot be tested",
      ],
      answer: 2,
      explanation:
        'Random output has no "expected value", but it has an invariant shape and an invariant promise of uniqueness — test those. This generalizes: with any nondeterministic output, assert properties (format, range, monotonicity, uniqueness), not values. Asserting a recorded random value gives you a test that passes exactly once.',
    }),
    outputEx({
      slug: 'output-sha256',
      code: code`
        import { createHash } from 'node:crypto';

        function sha256Hex(s) {
          return createHash('sha256').update(s).digest('hex');
        }
        const digest = sha256Hex('abc');
        console.log(digest);
        console.log(digest.length);
        console.log(sha256Hex('abc') === digest);
        console.log(sha256Hex('abd') === digest);
      `,
      explanation:
        "The famous test vector: sha256('abc') is ba7816bf… — printable from memory of the spec, same on every machine. 64 characters (32 bytes in hex). Re-hashing the same input matches (deterministic); changing one letter produces a completely different digest (the avalanche effect), so the last comparison is false.",
    }),
    ...variants(
      [
        {
          slug: 'sha256-hex',
          fn: 'sha256Hex',
          desc: "computes the sha256 hex digest of a string using node:crypto: `sha256Hex('abc')` → `'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'`",
          cases: [
            { args: ['abc'], expect: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' },
            { args: ['hello'], expect: '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824' },
            { args: [''], expect: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function sha256Hex(s) {\n  // createHash → update → digest\n}\n",
          sol: "import { createHash } from 'node:crypto';\n\nexport function sha256Hex(s) {\n  return createHash('sha256').update(s).digest('hex');\n}",
          hint: "createHash('sha256').update(s).digest('hex') — the three-step chain.",
          why: "The empty-string digest (e3b0c442…) is worth recognizing on sight — it shows up in logs whenever something hashed nothing by accident. The chain is stateful: update feeds bytes, digest finalizes; after digest the hash object is spent and cannot be reused.",
        },
        {
          slug: 'short-hash',
          fn: 'shortHash',
          desc: "returns the first 8 hex characters of a string's sha256 — a display-friendly fingerprint like git's short SHAs: `shortHash('abc')` → `'ba7816bf'`",
          cases: [
            { args: ['abc'], expect: 'ba7816bf' },
            { args: ['hello'], expect: '2cf24dba' },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function shortHash(s) {\n  // full digest, then slice\n}\n",
          sol: "import { createHash } from 'node:crypto';\n\nexport function shortHash(s) {\n  return createHash('sha256').update(s).digest('hex').slice(0, 8);\n}",
          hint: 'Hash fully, slice the hex — never hash a sliced input.',
          why: '8 hex chars = 32 bits ≈ 4 billion values — plenty for display labels and log correlation, collision-prone as a primary key (birthday math: ~50% collision odds at just 77,000 items). Git faces exactly this and lengthens short SHAs as repos grow.',
        },
        {
          slug: 'hash-pair',
          fn: 'hashPair',
          desc: "hashes two values joined with a colon separator — `sha256Hex(a + ':' + b)`: `hashPair('a', 'b')` → the digest of `'a:b'` (`'6783a31e...'`)",
          cases: [
            { args: ['a', 'b'], expect: '6783a31eabf68ccc0660f935c0826282bdd2241f3a80a9f2d10d59aea9ebb5d8' },
            { args: ['x', 'y'], expect: '1274e286686b54fe765ec40735665b4bf789cee2a5b22124c5e0491a88e15271' },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function hashPair(a, b) {\n  // join with ':' then hash\n}\n",
          sol: "import { createHash } from 'node:crypto';\n\nexport function hashPair(a, b) {\n  return createHash('sha256').update(a + ':' + b).digest('hex');\n}",
          hint: "Hash the single string a + ':' + b.",
          why: "The separator is load-bearing: without it, hashPair('ab', 'c') and hashPair('a', 'bc') would hash the same string 'abc' and collide by construction. Canonical serialization BEFORE hashing — unambiguous joins, sorted keys — is half of using hashes correctly.",
        },
        {
          slug: 'verify-hash',
          fn: 'verifyHash',
          desc: "checks data against an expected sha256 hex digest: `verifyHash('abc', 'ba7816bf...')` → `true` when the digest of the data equals the expected string",
          cases: [
            { args: ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'], expect: true },
            { args: ['abd', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'], expect: false },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function verifyHash(data, expectedHex) {\n  // recompute and compare\n}\n",
          sol: "import { createHash } from 'node:crypto';\n\nexport function verifyHash(data, expectedHex) {\n  return createHash('sha256').update(data).digest('hex') === expectedHex;\n}",
          hint: 'There is no "unhash" — verification is always recompute-and-compare.',
          why: 'This is how download checksums, content-addressed storage, and signature schemes verify: hash what you received, compare to what was promised. One-way-ness is no obstacle because both sides run the hash FORWARD. (For secrets like auth tokens, use crypto.timingSafeEqual instead of === to avoid timing leaks.)',
        },
        {
          slug: 'cache-key',
          fn: 'cacheKey',
          desc: "builds a fixed-length cache key from variable parts: join the parts array with `':'` and sha256-hex the result: `cacheKey(['user', '42'])` → digest of `'user:42'` (`'ea3fd43b...'`)",
          cases: [
            { args: [['user', '42']], expect: 'ea3fd43be1e57d62e163dae19fc740bd6d660eec497235fd0ef859e2bd9fa328' },
            { args: [['a', 'b']], expect: '6783a31eabf68ccc0660f935c0826282bdd2241f3a80a9f2d10d59aea9ebb5d8' },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function cacheKey(parts) {\n  // join, then hash\n}\n",
          sol: "import { createHash } from 'node:crypto';\n\nexport function cacheKey(parts) {\n  return createHash('sha256').update(parts.join(':')).digest('hex');\n}",
          hint: "parts.join(':'), then the usual digest chain.",
          why: 'Hashing the joined parts gives keys a FIXED length and safe alphabet no matter how long or weird the inputs (URLs, queries, user input) — important for stores with key-length limits. The cost is opacity: you cannot read a hashed key in redis-cli, which is why some teams prefix a readable hint before the digest.',
        },
        {
          slug: 'file-fingerprint',
          fn: 'fileFingerprint',
          desc: "returns the first 12 hex chars of a string's sha256 — the kind of content fingerprint bundlers put in asset filenames: `fileFingerprint('img.png')` → `'2fcbc7ca6bdd'`",
          cases: [
            { args: ['img.png'], expect: '2fcbc7ca6bdd' },
            { args: ['report.pdf'], expect: '6466e450a16b' },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function fileFingerprint(content) {\n  // your code here\n}\n",
          sol: "import { createHash } from 'node:crypto';\n\nexport function fileFingerprint(content) {\n  return createHash('sha256').update(content).digest('hex').slice(0, 12);\n}",
          hint: 'Same as shortHash with a longer slice.',
          why: "This is why bundled assets are named app.2fcbc7ca6bdd.js: the name changes exactly when the CONTENT changes, so caches can be told 'immutable, forever' with zero risk of staleness. Content-addressing — the file's name IS its hash — is the idea behind git objects and most CDN cache-busting.",
        },
        {
          slug: 'color-from',
          fn: 'colorFrom',
          desc: "derives a stable display color from any string — '#' plus the first 6 hex chars of its sha256: `colorFrom('abc')` → `'#ba7816'`. Same input, same color, forever",
          cases: [
            { args: ['abc'], expect: '#ba7816' },
            { args: ['hello'], expect: '#2cf24d' },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function colorFrom(s) {\n  // your code here\n}\n",
          sol: "import { createHash } from 'node:crypto';\n\nexport function colorFrom(s) {\n  return '#' + createHash('sha256').update(s).digest('hex').slice(0, 6);\n}",
          hint: 'Six hex chars happen to be exactly a CSS color.',
          why: 'Deterministic pseudo-randomness: avatar colors and tag colors that look random but never flicker between sessions and need no database column. The hash gives uniform spread across the color space; the determinism gives stability. A tiny, honest use of crypto for pure UX.',
        },
        {
          slug: 'shard-for',
          fn: 'shardFor',
          desc: "assigns a key to one of `n` shards deterministically: parse the first 8 hex chars of its sha256 as an integer (`parseInt(hex, 16)`) and take `% n`. `shardFor('user:42', 4)` → `3`; `shardFor('session', 4)` → `0`",
          cases: [
            { args: ['user:42', 4], expect: 3 },
            { args: ['session', 4], expect: 0 },
            { args: ['abc', 10], expect: 9 },
            { args: ['alpha', 10], expect: 7 },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function shardFor(key, n) {\n  // first 8 hex chars → integer → modulo\n}\n",
          sol: code`
            import { createHash } from 'node:crypto';

            export function shardFor(key, n) {
              const hex = createHash('sha256').update(key).digest('hex').slice(0, 8);
              return parseInt(hex, 16) % n;
            }
          `,
          hint: 'parseInt with radix 16 turns 8 hex chars into a 32-bit number; % n buckets it.',
          why: "Hash-mod-n is how databases, queues, and caches spread keys across partitions: deterministic (the same user always lands on the same shard — no lookup table) and uniform (the hash scrambles any input pattern). The known weakness: changing n remaps almost every key, which is what consistent hashing was invented to fix.",
        },
        {
          slug: 'distribute',
          fn: 'distribute',
          desc: "groups keys by their shard (same rule as shardFor: first 8 sha256 hex chars, parseInt base 16, % n), returning an object of shard → keys in input order, only for non-empty shards: `distribute(['user:42', 'session'], 4)` → `{ 0: ['session'], 3: ['user:42'] }`",
          cases: [
            { args: [['user:42', 'session'], 4], expect: { 0: ['session'], 3: ['user:42'] } },
            { args: [[], 4], expect: {} },
            { args: [['abc', 'alpha'], 10], expect: { 7: ['alpha'], 9: ['abc'] } },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function distribute(keys, n) {\n  // shardFor each key, group into a record\n}\n",
          sol: code`
            import { createHash } from 'node:crypto';

            function shardFor(key, n) {
              const hex = createHash('sha256').update(key).digest('hex').slice(0, 8);
              return parseInt(hex, 16) % n;
            }

            export function distribute(keys, n) {
              const out = {};
              for (const key of keys) {
                const shard = shardFor(key, n);
                if (!out[shard]) out[shard] = [];
                out[shard].push(key);
              }
              return out;
            }
          `,
          hint: 'groupBy where the grouping key is computed by the shard function.',
          why: 'groupBy meets hashing: the bucketing function is a hash instead of a property read. This is literally the batch-assignment step of a sharded migration ("which rows go to which database"), and the deterministic hash means re-running it gives identical placement.',
        },
        {
          slug: 'is-sha256-hex',
          fn: 'isSha256Hex',
          desc: "validates the SHAPE of a sha256 hex digest: a string of exactly 64 lowercase hex characters (`/^[0-9a-f]{64}$/`). `isSha256Hex('ba7816bf...')` (full 64) → `true`; wrong length, uppercase, or non-string → `false`",
          cases: [
            { args: ['ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'], expect: true },
            { args: ['ba7816bf'], expect: false },
            { args: ['BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD'], expect: false },
            { args: [42], expect: false },
          ],
          starter: "export function isSha256Hex(v) {\n  // typeof + one regex\n}\n",
          sol: "export function isSha256Hex(v) {\n  return typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);\n}",
          hint: 'The byte math from the buffers lesson: 32 bytes → exactly 64 hex chars.',
          why: 'A validator for hashes themselves — useful at every boundary that RECEIVES digests (webhook signatures, integrity manifests). The length check encodes the size arithmetic: 64 hex chars or it is not sha256; 40 would be sha1, 32 would be md5.',
        },
        {
          slug: 'hash-lines',
          fn: 'hashLines',
          desc: "hashes each string in an array independently, returning the digests in order: `hashLines(['abc', 'hello'])` → `['ba7816bf...', '2cf24dba...']` (full digests)",
          cases: [
            {
              args: [['abc', 'hello']],
              expect: [
                'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
                '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
              ],
            },
            { args: [[]], expect: [] },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function hashLines(lines) {\n  // map each line through the digest chain — a FRESH hash per line\n}\n",
          sol: code`
            import { createHash } from 'node:crypto';

            export function hashLines(lines) {
              return lines.map((line) => createHash('sha256').update(line).digest('hex'));
            }
          `,
          hint: 'createHash INSIDE the map — hash objects are single-use.',
          why: 'The trap this drill exists for: a hash object cannot be reused after digest(), and update() calls ACCUMULATE — one shared hash would compute the digest of the concatenation, not per-line digests. Fresh createHash per item, always.',
        },
        {
          slug: 'make-id',
          fn: 'makeId',
          desc: "builds a deterministic, sortable id: the prefix, a dash, and the number padded to 4 digits with padStart: `makeId('user', 7)` → `'user-0007'`; numbers beyond 4 digits keep their full length (`makeId('order', 12345)` → `'order-12345'`)",
          cases: [
            { args: ['user', 7], expect: 'user-0007' },
            { args: ['order', 12345], expect: 'order-12345' },
            { args: ['t', 0], expect: 't-0000' },
          ],
          starter: "export function makeId(prefix, n) {\n  // your code here\n}\n",
          sol: "export function makeId(prefix, n) {\n  return prefix + '-' + String(n).padStart(4, '0');\n}",
          hint: "String(n).padStart(4, '0') — padStart never truncates.",
          why: "Zero-padding makes LEXICOGRAPHIC order match NUMERIC order — 'user-0007' sorts before 'user-0010' as strings, which matters in any system that sorts keys as text (object keys, S3 listings, filenames). padStart leaving long numbers intact means overflow degrades gracefully instead of corrupting ids.",
        },
        {
          slug: 'batch-ids',
          fn: 'batchIds',
          desc: "generates `count` sequential ids using the makeId scheme, starting at 1: `batchIds('item', 3)` → `['item-0001', 'item-0002', 'item-0003']`; count 0 → `[]`",
          cases: [
            { args: ['item', 3], expect: ['item-0001', 'item-0002', 'item-0003'] },
            { args: ['x', 1], expect: ['x-0001'] },
            { args: ['x', 0], expect: [] },
          ],
          starter: "export function batchIds(prefix, count) {\n  // your code here\n}\n",
          sol: code`
            export function batchIds(prefix, count) {
              const out = [];
              for (let i = 1; i <= count; i++) {
                out.push(prefix + '-' + String(i).padStart(4, '0'));
              }
              return out;
            }
          `,
          hint: 'Loop from 1 to count inclusive.',
          why: 'Sequential ids are the deterministic opposite of UUIDs: readable, sortable, and guessable — fine for internal fixtures and seed data, wrong for anything public (enumeration attacks: /orders/0001, /orders/0002…). Knowing WHEN each id style is appropriate matters more than generating them.',
        },
        {
          slug: 'slug-id',
          fn: 'slugId',
          desc: "combines a URL slug with a numeric suffix: trim the title, lowercase it, replace each space run with a single dash (`replace(/\\s+/g, '-')`), then append `'-' + n`: `slugId('Hello  World', 7)` → `'hello-world-7'`",
          cases: [
            { args: ['Hello  World', 7], expect: 'hello-world-7' },
            { args: ['  Trim Me ', 1], expect: 'trim-me-1' },
            { args: ['one', 42], expect: 'one-42' },
          ],
          starter: "export function slugId(title, n) {\n  // trim → lowercase → spaces to dashes → suffix\n}\n",
          sol: code`
            export function slugId(title, n) {
              return title.trim().toLowerCase().replace(/\\s+/g, '-') + '-' + n;
            }
          `,
          hint: 'The regex \\s+ collapses runs of whitespace into ONE dash — replaceAll(" ", "-") would leave double dashes.',
          why: "The numeric suffix is the collision strategy: two posts titled 'Hello World' become hello-world-1 and hello-world-2 — which is why real slug columns pair a unique index with a retry loop. The \\s+ regex (vs plain space replace) handles double spaces and tabs in one pass.",
        },
        {
          slug: 'is-uuid-v4',
          fn: 'isUuidV4',
          desc: "validates the v4 UUID format: 8-4-4-4-12 lowercase hex groups, version nibble `4` leading the third group, variant nibble `[89ab]` leading the fourth. Regex: `/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/`",
          cases: [
            { args: ['123e4567-e89b-42d3-a456-426614174000'], expect: true },
            { args: ['123e4567-e89b-12d3-a456-426614174000'], expect: false },
            { args: ['not-a-uuid'], expect: false },
            { args: [42], expect: false },
          ],
          starter: "export function isUuidV4(v) {\n  // typeof check + the format regex\n}\n",
          sol: code`
            export function isUuidV4(v) {
              return (
                typeof v === 'string' &&
                /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v)
              );
            }
          `,
          hint: 'The 4 after the second dash is literal — it IS the version number.',
          why: 'UUIDs carry metadata in plain sight: the third group starts with the version (4 = random) and the fourth with the variant. The second test case differs by ONE character — version 1 (timestamp-based) — and must fail. This regex is also exactly how you test your own randomUUID()-returning functions: format, not value.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'make-token',
      title: 'makeToken',
      prompt:
        "Export `makeToken()` returning a fresh v4 UUID from `crypto.randomUUID()`, and `makeTokenPair()` returning `{ id, secret }` — two INDEPENDENT UUIDs. (The tests check format and uniqueness only — the correct way to test randomness.)",
      difficulty: 2,
      starter: code`
        import { randomUUID } from 'node:crypto';

        export function makeToken() {
          // your code here
        }

        export function makeTokenPair() {
          // your code here
        }
      `,
      solution: code`
        import { randomUUID } from 'node:crypto';

        export function makeToken() {
          return randomUUID();
        }

        export function makeTokenPair() {
          return { id: randomUUID(), secret: randomUUID() };
        }
      `,
      tests: [
        { name: 'makeToken returns v4 UUID format', code: "assert.equal(typeof mod.makeToken, 'function', 'export makeToken'); const t = mod.makeToken(); assert.match(t, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);" },
        { name: 'two tokens differ', code: 'assert.notStrictEqual(mod.makeToken(), mod.makeToken());' },
        { name: 'pair has two distinct well-formed UUIDs', code: "const p = mod.makeTokenPair(); const re = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/; assert.match(p.id, re); assert.match(p.secret, re); assert.notStrictEqual(p.id, p.secret);" },
      ],
      hints: ['randomUUID needs no arguments; call it once per value you need.'],
      explanation:
        'The exercise is really about the TESTS: they assert shape (regex) and uniqueness (two calls differ) and nothing else, because asserting a specific random value produces a test that can never pass twice. randomUUID uses a cryptographically secure source — unlike Math.random, it is safe for session ids and tokens.',
    }),
    codeEx({
      slug: 'integrity-check-challenge',
      title: 'Challenge: integrityCheck',
      prompt:
        "Export `integrityCheck(files)` where each file is `{ name, content, expectedHash }` (expectedHash is a sha256 hex digest). Recompute each content's digest and sort the names into `{ valid, corrupted }` — both arrays in input order. This is how package managers and download verifiers decide whether to trust bytes.",
      difficulty: 3,
      starter: code`
        import { createHash } from 'node:crypto';

        export function integrityCheck(files) {
          // recompute, compare, bucket
        }
      `,
      solution: code`
        import { createHash } from 'node:crypto';

        export function integrityCheck(files) {
          const valid = [];
          const corrupted = [];
          for (const file of files) {
            const digest = createHash('sha256').update(file.content).digest('hex');
            if (digest === file.expectedHash) {
              valid.push(file.name);
            } else {
              corrupted.push(file.name);
            }
          }
          return { valid, corrupted };
        }
      `,
      tests: [
        {
          name: 'separates valid from corrupted',
          code: "assert.equal(typeof mod.integrityCheck, 'function', 'export integrityCheck'); const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex'); const files = [{ name: 'a.txt', content: 'hello', expectedHash: h('hello') }, { name: 'b.txt', content: 'tampered', expectedHash: h('original') }]; assert.deepStrictEqual(mod.integrityCheck(files), { valid: ['a.txt'], corrupted: ['b.txt'] });",
        },
        {
          name: 'all valid',
          code: "const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex'); assert.deepStrictEqual(mod.integrityCheck([{ name: 'x', content: 'abc', expectedHash: h('abc') }]), { valid: ['x'], corrupted: [] });",
        },
        { name: 'empty manifest', code: 'assert.deepStrictEqual(mod.integrityCheck([]), { valid: [], corrupted: [] });' },
        {
          name: 'order within buckets is input order',
          code: "const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex'); const files = [{ name: 'c', content: '1', expectedHash: h('1') }, { name: 'a', content: '2', expectedHash: h('2') }, { name: 'b', content: '3', expectedHash: 'wrong' }]; assert.deepStrictEqual(mod.integrityCheck(files), { valid: ['c', 'a'], corrupted: ['b'] });",
        },
      ],
      hints: [
        'It is partition (from the generics lesson) where the predicate recomputes a digest.',
        'Compare the freshly computed digest to expectedHash with plain === (hex strings).',
      ],
      explanation:
        'npm lockfile integrity fields, Subresource Integrity in HTML, and OS package managers all run this exact loop: recompute the hash of the bytes you actually have, compare to the manifest you were promised, and refuse the mismatches. Notice the test computes its expected hashes dynamically with node:crypto — a second legitimate testing strategy for hash code (the first being known test vectors like abc → ba7816…).',
    }),
  ]
);

// ---------- Lesson: json-config ----------

const jsonConfigLesson = lesson(
  'json-config',
  'JSON and Configuration',
  `
## Parse, merge, validate — every app's breakfast

Config arrives as JSON text and environment strings, and your job is turning that into one trustworthy object. Step one is respecting what \`JSON.parse\` and \`JSON.stringify\` actually do:

\`\`\`js
JSON.parse('{"port": 3000}')   // { port: 3000 }
JSON.parse('{port: 3000}')     // THROWS SyntaxError — JSON is stricter than JS
JSON.stringify({ a: undefined, b: () => {} })   // '{}' — both silently dropped
JSON.stringify({ when: new Date(0) })           // '{"when":"1970-01-01T00:00:00.000Z"}'
\`\`\`

\`parse\` throws on bad input — so boundary code wraps it (\`parseJsonSafe\` below) and returns a result object instead of letting a stray comma take down a request. \`stringify\` silently drops \`undefined\` and functions, stringifies Dates, and turns Maps into \`{}\` — JSON has only objects, arrays, strings, numbers, booleans, and null.

### Layering

Config comes in layers — defaults, then a config file, then environment overrides. Precedence is spread order:

\`\`\`js
const config = { ...defaults, ...fileConfig, ...envConfig };  // rightmost wins
\`\`\`

That spread is **shallow**: a nested \`server\` object in \`envConfig\` *replaces* the whole \`defaults.server\`, losing keys you did not mention. Merging nested config correctly needs the recursive \`deepMerge\` — this lesson's challenge.

### Common mistakes

- Unwrapped \`JSON.parse\` on anything a user or network can touch.
- Forgetting env values are strings: \`{ ...config, port: env.PORT }\` quietly turns port into \`'8080'\`.
- Shallow-merging nested config and wondering where \`server.timeout\` went.
`,
  [
    quiz({
      slug: 'quiz-parse-throws',
      prompt: "What does `JSON.parse('{bad json')` do?",
      options: [
        "It returns null",
        "It returns undefined, the same as reading a missing key",
        "It throws a SyntaxError",
        "It returns the input string unchanged",
      ],
      answer: 2,
      explanation:
        'parse is the rare core API that throws on bad data rather than returning a sentinel. Unwrapped, one malformed request body becomes an unhandled exception; wrapped once in a parseJsonSafe helper, it becomes a value your code routes like any other error.',
    }),
    quiz({
      slug: 'quiz-stringify-drops',
      prompt: 'What is `JSON.stringify({ a: undefined, b: () => {}, c: 1 })`?',
      options: [
        "`'{\"a\":null,\"b\":null,\"c\":1}'`",
        "`'{\"c\":1}'`: undefined and functions are left out",
        "It throws a TypeError",
        "`'{\"a\":\"undefined\",\"c\":1}'`",
      ],
      answer: 1,
      explanation:
        'stringify omits object properties whose values are undefined or functions — silently. (In ARRAYS they become null instead, inconsistently enough to be a favorite interview question.) Round-tripping an object through JSON is therefore lossy: what comes back is only what JSON can say.',
    }),
    quiz({
      slug: 'quiz-spread-precedence',
      prompt: 'In `{ ...defaults, ...fileConfig, ...envConfig }`, a key exists in all three. Whose value wins?',
      options: [
        "defaults, because the first spread sets the key",
        "fileConfig, because it sits in the middle",
        "envConfig, the last spread",
        "It throws on duplicate keys",
      ],
      answer: 2,
      explanation:
        'Spread applies left to right, each later object overwriting shared keys — so rightmost is highest precedence. The conventional order (defaults, file, env, CLI flags) puts the most deployment-specific source last, and writing it as ONE expression documents the whole policy.',
    }),
    quiz({
      slug: 'quiz-json-types',
      prompt: 'Which of these survives a JSON round-trip (`JSON.parse(JSON.stringify(x))`) unchanged?',
      options: [
        "A Date instance",
        "A Map with entries",
        "`{ list: [1, \"two\", null], nested: { ok: true } }`",
        "An object with a method",
      ],
      answer: 2,
      explanation:
        'JSON speaks exactly six types: object, array, string, number, boolean, null. Dates come back as ISO strings (stringify calls their toJSON), Maps collapse to {}, and methods vanish. Config files should therefore stick to JSON-native shapes — and anything fancier needs explicit revival code on the way in.',
    }),
    quiz({
      slug: 'quiz-shallow-merge',
      prompt: 'With `defaults = { server: { port: 80, timeout: 30 } }` and `override = { server: { port: 8080 } }`, what is `{ ...defaults, ...override }.server`?',
      options: [
        "`{ port: 8080, timeout: 30 }`",
        "`{ port: 8080 }`: the override replaces the whole object",
        "`{ port: 80, timeout: 30 }`, because defaults win",
        "It throws on nested objects",
      ],
      answer: 1,
      explanation:
        'Spread copies one level: the key `server` is overwritten wholesale with the override’s object, and `timeout` silently disappears. This is THE classic config bug ("it worked until I overrode one nested value"). Merging within nested objects requires recursion — deepMerge, this lesson’s challenge.',
    }),
    outputEx({
      slug: 'output-json-roundtrip',
      code: code`
        const raw = '{"port": 8080, "debug": true}';
        const fileConfig = JSON.parse(raw);
        const defaults = { port: 3000, debug: false, name: 'app' };
        const config = { ...defaults, ...fileConfig };
        console.log(config.port);
        console.log(config.name);
        console.log(JSON.stringify({ a: undefined, b: 1 }));
      `,
      explanation:
        'parse turns the JSON text into an object with a real number 8080, which overrides the default; name survives from defaults because the file never mentioned it (8080, app). The last line shows stringify dropping the undefined property — only {"b":1} remains.',
    }),
    ...variants(
      [
        {
          slug: 'parse-json-safe',
          fn: 'parseJsonSafe',
          desc: "wraps JSON.parse in the result pattern: valid JSON → `{ ok: true, value }`; anything that throws → `{ ok: false, error: 'invalid json' }`",
          cases: [
            { args: ['{"a":1}'], expect: { ok: true, value: { a: 1 } } },
            { args: ['[1,2]'], expect: { ok: true, value: [1, 2] } },
            { args: ['{bad'], expect: { ok: false, error: 'invalid json' } },
            { args: [''], expect: { ok: false, error: 'invalid json' } },
          ],
          starter: 'export function parseJsonSafe(s) {\n  // try/catch around JSON.parse\n}\n',
          sol: code`
            export function parseJsonSafe(s) {
              try {
                return { ok: true, value: JSON.parse(s) };
              } catch {
                return { ok: false, error: 'invalid json' };
              }
            }
          `,
          hint: 'try { ... } catch { ... } — the catch binding is optional when unused.',
          why: 'Converting an exception into a result value moves the decision to the caller: a request handler returns 400, a config loader falls back to defaults, a queue consumer dead-letters the message. One throw-to-value adapter at the boundary; typed, boring flow everywhere else — the same Result union you built in TypeScript.',
        },
        {
          slug: 'stringify-pretty',
          fn: 'stringifyPretty',
          desc: "serializes with 2-space indentation — `JSON.stringify(value, null, 2)` — the format for files humans read and git diffs: `stringifyPretty({ a: 1 })` → a two-line indented string",
          cases: [
            { args: [{ a: 1 }], expect: '{\n  "a": 1\n}' },
            { args: [[1, 2]], expect: '[\n  1,\n  2\n]' },
            { args: ['plain'], expect: '"plain"' },
          ],
          starter: 'export function stringifyPretty(value) {\n  // the third argument of JSON.stringify\n}\n',
          sol: 'export function stringifyPretty(value) {\n  return JSON.stringify(value, null, 2);\n}',
          hint: 'stringify(value, replacer, space) — pass null and 2.',
          why: 'The mysterious middle argument is the replacer (a filter/transform hook, null = keep everything); the third is indentation. Two-space pretty JSON is the convention for package.json and friends because stable formatting makes git diffs reviewable — a one-line config change shows as one line.',
        },
        {
          slug: 'merge-config',
          fn: 'mergeConfig',
          desc: 'shallow-merges overrides over defaults into a NEW object (neither input mutated): `mergeConfig({ port: 80, host: "x" }, { port: 8080 })` → `{ port: 8080, host: "x" }`',
          cases: [
            { args: [{ port: 80, host: 'x' }, { port: 8080 }], expect: { port: 8080, host: 'x' } },
            { args: [{ a: 1 }, {}], expect: { a: 1 } },
            { args: [{}, { b: 2 }], expect: { b: 2 } },
          ],
          starter: 'export function mergeConfig(defaults, overrides) {\n  // your code here\n}\n',
          sol: 'export function mergeConfig(defaults, overrides) {\n  return { ...defaults, ...overrides };\n}',
          frozen: "const defaults = Object.freeze({ port: 80, host: 'x' }); const overrides = Object.freeze({ port: 8080 }); const got = mod.mergeConfig(defaults, overrides); assert.deepStrictEqual(got, { port: 8080, host: 'x' }); assert.notStrictEqual(got, defaults, 'return a new object'); assert.deepStrictEqual(defaults, { port: 80, host: 'x' });",
          hint: 'One spread expression — order encodes precedence.',
          why: 'The fillDefaults pattern again, now named for its config role. It stays correct exactly as long as the config is FLAT — the quiz about vanishing nested keys is the boundary of this function’s safety, and the reason deepMerge exists.',
        },
        {
          slug: 'get-path',
          fn: 'getPath',
          desc: "reads a nested value by a dotted path: `getPath({ server: { port: 8080 } }, 'server.port')` → `8080`. Any missing step along the way → `null`",
          cases: [
            { args: [{ server: { port: 8080 } }, 'server.port'], expect: 8080 },
            { args: [{ server: {} }, 'server.port'], expect: null },
            { args: [{}, 'a.b.c'], expect: null },
            { args: [{ a: 1 }, 'a'], expect: 1 },
          ],
          starter: "export function getPath(obj, path) {\n  // split('.') and walk, bailing out on any miss\n}\n",
          sol: code`
            export function getPath(obj, path) {
              let current = obj;
              for (const key of path.split('.')) {
                if (current === null || typeof current !== 'object' || !(key in current)) {
                  return null;
                }
                current = current[key];
              }
              return current;
            }
          `,
          hint: 'Walk one key at a time; before each step, verify you are standing on an object that has the key.',
          why: "The walk needs a guard per step — stepping into a number or null would throw ('cannot read properties of null'). This hand-rolled getPath is what optional chaining compiles down to in spirit: `obj?.server?.port ?? null` is the inline spelling when the path is static; the function version handles paths that arrive as data.",
        },
        {
          slug: 'get-path-or',
          fn: 'getPathOr',
          desc: "is getPath with a default — but ONLY for missing paths: a present value is returned even when falsy. `getPathOr({ a: { b: 0 } }, 'a.b', 99)` → `0` (not 99!); `getPathOr({}, 'a.b', 99)` → `99`",
          cases: [
            { args: [{ a: { b: 0 } }, 'a.b', 99], expect: 0 },
            { args: [{}, 'a.b', 99], expect: 99 },
            { args: [{ a: { b: false } }, 'a.b', true], expect: false },
          ],
          starter: "export function getPathOr(obj, path, fallback) {\n  // careful: present-but-falsy must NOT trigger the fallback\n}\n",
          sol: code`
            export function getPathOr(obj, path, fallback) {
              let current = obj;
              for (const key of path.split('.')) {
                if (current === null || typeof current !== 'object' || !(key in current)) {
                  return fallback;
                }
                current = current[key];
              }
              return current;
            }
          `,
          hint: 'Return the fallback from INSIDE the walk (on a miss), not by || on the result.',
          why: 'The tempting one-liner `getPath(obj, path) || fallback` is wrong twice: it clobbers legitimate falsy values (0, false, "") AND cannot distinguish a stored null from a missing path. Distinguishing absent from falsy is the recurring boundary-code discipline — the test cases 0 and false are there to catch the || shortcut.',
        },
        {
          slug: 'layer-configs',
          fn: 'layerConfigs',
          desc: 'merges an array of config layers left to right (later layers win), shallowly, into a new object: `layerConfigs([{ a: 1, b: 1 }, { b: 2 }, { c: 3 }])` → `{ a: 1, b: 2, c: 3 }`',
          cases: [
            { args: [[{ a: 1, b: 1 }, { b: 2 }, { c: 3 }]], expect: { a: 1, b: 2, c: 3 } },
            { args: [[]], expect: {} },
            { args: [[{ x: 1 }]], expect: { x: 1 } },
          ],
          starter: 'export function layerConfigs(layers) {\n  // fold Object.assign over the layers\n}\n',
          sol: code`
            export function layerConfigs(layers) {
              const out = {};
              for (const layer of layers) {
                Object.assign(out, layer);
              }
              return out;
            }
          `,
          frozen: "const a = Object.freeze({ port: 80, host: 'x' }); const b = Object.freeze({ port: 8080 }); const layers = Object.freeze([a, b]); const got = mod.layerConfigs(layers); assert.deepStrictEqual(got, { port: 8080, host: 'x' }); assert.notStrictEqual(got, a, 'return a new object, not the first layer'); assert.deepStrictEqual(a, { port: 80, host: 'x' });",
          hint: 'Accumulate into one fresh object; each assign overwrites shared keys.',
          why: 'This is the defaults→file→env→flags pipeline as a function: the ARRAY ORDER is the precedence policy, stated once. Variadic layering also makes testing precedence trivial — pass three tiny objects and assert who won.',
        },
        {
          slug: 'coerce-config-types',
          fn: 'coerceConfigTypes',
          desc: "converts raw string config values to typed ones per a schema (`{ key: 'number' | 'boolean' | 'string' }`): numbers must match `/^-?\\d+(\\.\\d+)?$/`, booleans must be exactly `'true'`/`'false'`; a raw key that fails its rule — or has no schema entry — is SKIPPED. `coerceConfigTypes({ port: '8080', debug: 'true', junk: 'x' }, { port: 'number', debug: 'boolean' })` → `{ port: 8080, debug: true }`",
          cases: [
            { args: [{ port: '8080', debug: 'true', junk: 'x' }, { port: 'number', debug: 'boolean' }], expect: { port: 8080, debug: true } },
            { args: [{ port: 'abc' }, { port: 'number' }], expect: {} },
            { args: [{ name: 'api' }, { name: 'string' }], expect: { name: 'api' } },
            { args: [{}, { port: 'number' }], expect: {} },
            { args: [{ debug: 'false', verbose: 'yes' }, { debug: 'boolean', verbose: 'boolean' }], expect: { debug: false } },
          ],
          starter: "export function coerceConfigTypes(raw, schema) {\n  // per schema key: validate the raw string, convert, or skip\n}\n",
          sol: code`
            export function coerceConfigTypes(raw, schema) {
              const out = {};
              for (const key of Object.keys(schema)) {
                if (!Object.hasOwn(raw, key)) continue;
                const value = raw[key];
                const type = schema[key];
                if (type === 'number') {
                  if (/^-?\\d+(\\.\\d+)?$/.test(value)) out[key] = Number(value);
                } else if (type === 'boolean') {
                  if (value === 'true') out[key] = true;
                  else if (value === 'false') out[key] = false;
                } else {
                  out[key] = value;
                }
              }
              return out;
            }
          `,
          hint: 'Drive the loop from the schema; each type has its own validate-then-convert rule.',
          why: 'Environment variables and .env files hand you strings; this function is the typed border crossing, driven by a schema-as-data like checkFieldTypes was. Skipping failures (rather than passing garbage through) means downstream code can trust every key that IS present — pair it with requireConfig to catch what went missing.',
        },
        {
          slug: 'flatten-config',
          fn: 'flattenConfig',
          desc: "flattens nested config into dotted keys: `flattenConfig({ server: { port: 80 }, debug: true })` → `{ 'server.port': 80, debug: true }`. Recurse into plain objects only (arrays and null are VALUES, not containers)",
          cases: [
            { args: [{ server: { port: 80 }, debug: true }], expect: { 'server.port': 80, debug: true } },
            { args: [{ a: { b: { c: 1 } } }], expect: { 'a.b.c': 1 } },
            { args: [{ list: [1, 2], nothing: null }], expect: { list: [1, 2], nothing: null } },
            { args: [{}], expect: {} },
          ],
          starter: "export function flattenConfig(obj) {\n  // recursive walk carrying the path prefix\n}\n",
          sol: code`
            export function flattenConfig(obj, prefix = '') {
              const out = {};
              for (const key of Object.keys(obj)) {
                const value = obj[key];
                const path = prefix ? prefix + '.' + key : key;
                if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
                  Object.assign(out, flattenConfig(value, path));
                } else {
                  out[path] = value;
                }
              }
              return out;
            }
          `,
          hint: 'Recurse with the accumulated prefix; the is-plain-object test decides recurse vs emit.',
          why: 'Flattening is how nested config meets flat worlds: env-var names, CLI flags, log fields, and diff tools all want dotted paths. The container test (object, non-null, non-array) is the same three-way classification as deepKeysToCamel — by now it should feel like a reflex. It is also getPath’s inverse: every emitted key is a valid getPath argument.',
        },
        {
          slug: 'require-config',
          fn: 'requireConfig',
          desc: "returns the sorted list of required keys whose value is missing, `null`, or `undefined` in the config object (0, false, and '' are PRESENT values): `requireConfig({ port: 0, token: null }, ['port', 'token', 'host'])` → `['host', 'token']`",
          cases: [
            { args: [{ port: 0, token: null }, ['port', 'token', 'host']], expect: ['host', 'token'] },
            { args: [{ a: false, b: '' }, ['a', 'b']], expect: [] },
            { args: [{}, []], expect: [] },
          ],
          starter: "export function requireConfig(config, required) {\n  // missing = not own, null, or undefined\n}\n",
          sol: code`
            export function requireConfig(config, required) {
              return required
                .filter((key) => !Object.hasOwn(config, key) || config[key] === null || config[key] === undefined)
                .sort();
            }
          `,
          hint: 'Three "missing" conditions ORed together; falsy-but-real values must survive.',
          why: 'Port 0 ("pick any free port") and debug: false are meaningful configuration — a truthiness check would demand the user "fix" them. Defining missing as absent-or-nullish, explicitly, is the difference between a validator and a nuisance. Compare requireEnv: there, blank strings counted as missing, because env has no null — each boundary gets its own definition.',
        },
        {
          slug: 'env-overrides',
          fn: 'envOverrides',
          desc: "applies environment overrides to a flat config: for each config key, if `env` contains `prefix + KEY` (the key uppercased), replace the value with the env STRING; otherwise keep it. `envOverrides({ port: 3000, host: 'a' }, { APP_PORT: '8080' }, 'APP_')` → `{ port: '8080', host: 'a' }` — note the string!",
          cases: [
            { args: [{ port: 3000, host: 'a' }, { APP_PORT: '8080' }, 'APP_'], expect: { port: '8080', host: 'a' } },
            { args: [{ debug: false }, {}, 'APP_'], expect: { debug: false } },
            { args: [{}, { APP_X: '1' }, 'APP_'], expect: {} },
          ],
          starter: "export function envOverrides(config, env, prefix) {\n  // for each CONFIG key, look up prefix + KEY.toUpperCase() in env\n}\n",
          sol: code`
            export function envOverrides(config, env, prefix) {
              const out = { ...config };
              for (const key of Object.keys(config)) {
                const envKey = prefix + key.toUpperCase();
                if (Object.hasOwn(env, envKey)) {
                  out[key] = env[envKey];
                }
              }
              return out;
            }
          `,
          hint: 'Iterate the CONFIG keys (so env cannot inject new ones), look up the derived env name.',
          why: 'Two deliberate properties: iterating config keys means the environment can override but never INVENT settings (an injection surface closed by construction), and the overridden value is knowingly left a string — the deliberate type wound that coerceConfigTypes exists to heal in the next pipeline step. Real config loaders chain exactly these two.',
        },
        {
          slug: 'config-to-env',
          fn: 'configToEnv',
          desc: "does the reverse mapping — flat config to environment shape: each key becomes `prefix + KEY` uppercased, each value `String(...)`: `configToEnv({ port: 8080, debug: true }, 'APP_')` → `{ APP_PORT: '8080', APP_DEBUG: 'true' }`",
          cases: [
            { args: [{ port: 8080, debug: true }, 'APP_'], expect: { APP_PORT: '8080', APP_DEBUG: 'true' } },
            { args: [{}, 'APP_'], expect: {} },
          ],
          starter: "export function configToEnv(config, prefix) {\n  // your code here\n}\n",
          sol: code`
            export function configToEnv(config, prefix) {
              const out = {};
              for (const key of Object.keys(config)) {
                out[prefix + key.toUpperCase()] = String(config[key]);
              }
              return out;
            }
          `,
          hint: 'Uppercase the key, String() the value — the environment speaks only strings.',
          why: 'The export direction matters when you LAUNCH things: spawning a child process or writing a container env file means serializing typed config back into the all-strings world. Owning both directions (envOverrides in, configToEnv out) makes the string boundary explicit instead of something that corrupts types by surprise.',
        },
        {
          slug: 'prune-nulls',
          fn: 'pruneNulls',
          desc: 'returns a copy of a flat object with every `null`-valued key removed (false, 0, and "" stay): `pruneNulls({ a: 1, b: null, c: false })` → `{ a: 1, c: false }`',
          cases: [
            { args: [{ a: 1, b: null, c: false }], expect: { a: 1, c: false } },
            { args: [{ a: null }], expect: {} },
            { args: [{}], expect: {} },
          ],
          starter: 'export function pruneNulls(obj) {\n  // your code here\n}\n',
          sol: code`
            export function pruneNulls(obj) {
              const out = {};
              for (const key of Object.keys(obj)) {
                if (obj[key] !== null) {
                  out[key] = obj[key];
                }
              }
              return out;
            }
          `,
          hint: 'Copy every key whose value is not strictly null.',
          why: 'Pruning nulls before stringify keeps JSON payloads lean and makes "field absent" the single representation of nothing (instead of sometimes-null-sometimes-missing). The strict !== null comparison — not truthiness — is by now the house style: false and 0 are data.',
        },
        {
          slug: 'is-plain-object',
          fn: 'isPlainObject',
          desc: 'detects a plain object (the "container" test used by flatten and deepMerge): typeof object, not null, not an array. `isPlainObject({})` → `true`; arrays, null, strings, numbers → `false`',
          cases: [
            { args: [{}], expect: true },
            { args: [{ a: 1 }], expect: true },
            { args: [[1]], expect: false },
            { args: [null], expect: false },
            { args: ['x'], expect: false },
          ],
          starter: 'export function isPlainObject(v) {\n  // three checks\n}\n',
          sol: "export function isPlainObject(v) {\n  return typeof v === 'object' && v !== null && !Array.isArray(v);\n}",
          hint: 'The three usual suspects: typeof, the null exception, Array.isArray.',
          why: 'Named because it keeps the two classic lies straight: typeof null is "object" and arrays are objects too. Extracting the test into a predicate lets flattenConfig and deepMerge share ONE definition of "container" — when recursive functions disagree about that, you get the weirdest bugs.',
        },
        {
          slug: 'set-path',
          fn: 'setPath',
          desc: "immutably sets a nested value by dotted path, creating objects along the way, copying each level it touches (the input is never mutated): `setPath({ a: { b: 1, c: 3 } }, 'a.b', 2)` → `{ a: { b: 2, c: 3 } }`; `setPath({}, 'x.y', 1)` → `{ x: { y: 1 } }`",
          cases: [
            { args: [{ a: { b: 1, c: 3 } }, 'a.b', 2], expect: { a: { b: 2, c: 3 } } },
            { args: [{}, 'x.y', 1], expect: { x: { y: 1 } } },
            { args: [{ keep: 1 }, 'new.deep', 'v'], expect: { keep: 1, new: { deep: 'v' } } },
          ],
          starter: "export function setPath(obj, path, value) {\n  // recursive: copy this level, recurse for the rest of the path\n}\n",
          sol: code`
            export function setPath(obj, path, value) {
              const keys = path.split('.');
              function assign(current, index) {
                const key = keys[index];
                const base = current !== null && typeof current === 'object' && !Array.isArray(current) ? current : {};
                if (index === keys.length - 1) {
                  return { ...base, [key]: value };
                }
                return { ...base, [key]: assign(base[key], index + 1) };
              }
              return assign(obj, 0);
            }
          `,
          frozen: "const inner = Object.freeze({ b: 1, c: 3 }); const obj = Object.freeze({ a: inner, other: Object.freeze({ z: 1 }) }); const got = mod.setPath(obj, 'a.b', 2); assert.deepStrictEqual(got, { a: { b: 2, c: 3 }, other: { z: 1 } }); assert.deepStrictEqual(obj, { a: { b: 1, c: 3 }, other: { z: 1 } }, 'the original is unchanged'); assert.notStrictEqual(got.a, inner, 'copy each level on the path'); assert.strictEqual(got.other, obj.other, 'share what is off the path');",
          hint: 'Each recursion level spreads a copy and replaces exactly one key; the last level writes the value.',
          why: 'The immutable-update pattern from the reducers lesson, generalized to any depth: copy every object ALONG the path, share everything off the path. Missing intermediate levels default to {} so the path self-creates. This is lodash set minus mutation — and the core move inside immer-style state updates.',
        },
        {
          slug: 'diff-config',
          fn: 'diffConfig',
          desc: "compares two flat configs: `{ changed, added, removed }`, each a sorted array of keys — `changed` where both have a key with different (strict) values, `added` only in the new one, `removed` only in the old. `diffConfig({ a: 1, b: 2 }, { a: 1, b: 3, c: 4 })` → `{ changed: ['b'], added: ['c'], removed: [] }`",
          cases: [
            { args: [{ a: 1, b: 2 }, { a: 1, b: 3, c: 4 }], expect: { changed: ['b'], added: ['c'], removed: [] } },
            { args: [{ x: 1 }, {}], expect: { changed: [], added: [], removed: ['x'] } },
            { args: [{}, {}], expect: { changed: [], added: [], removed: [] } },
          ],
          starter: 'export function diffConfig(oldConfig, newConfig) {\n  // walk old keys (changed/removed), then new keys (added)\n}\n',
          sol: code`
            export function diffConfig(oldConfig, newConfig) {
              const changed = [];
              const added = [];
              const removed = [];
              for (const key of Object.keys(oldConfig)) {
                if (!Object.hasOwn(newConfig, key)) removed.push(key);
                else if (newConfig[key] !== oldConfig[key]) changed.push(key);
              }
              for (const key of Object.keys(newConfig)) {
                if (!Object.hasOwn(oldConfig, key)) added.push(key);
              }
              return { changed: changed.sort(), added: added.sort(), removed: removed.sort() };
            }
          `,
          hint: 'Two passes: old keys classify into removed/changed/same; new keys catch the added.',
          why: 'Config diffs are what good deploy logs print: "changed: [port], added: [cache_ttl]" tells on-call exactly what this release touched. The two-pass structure (old keys then new keys) is the standard shape for set-difference problems, and sorting keeps the output stable for tests and humans alike.',
        },
        {
          slug: 'list-paths',
          fn: 'listPaths',
          desc: "returns every dotted LEAF path of a nested config, sorted — the keys of flattenConfig without the values: `listPaths({ server: { port: 80 }, debug: true })` → `['debug', 'server.port']` (arrays and null are leaves)",
          cases: [
            { args: [{ server: { port: 80 }, debug: true }], expect: ['debug', 'server.port'] },
            { args: [{ a: { b: { c: 1 } }, d: null }], expect: ['a.b.c', 'd'] },
            { args: [{}], expect: [] },
          ],
          starter: "export function listPaths(obj) {\n  // flatten-style recursion, collecting paths instead of values\n}\n",
          sol: code`
            export function listPaths(obj, prefix = '') {
              const out = [];
              for (const key of Object.keys(obj)) {
                const value = obj[key];
                const path = prefix ? prefix + '.' + key : key;
                if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
                  out.push(...listPaths(value, path));
                } else {
                  out.push(path);
                }
              }
              return out.sort();
            }
          `,
          hint: 'Same recursion as flattenConfig; push paths, sort at the end.',
          why: 'The path inventory powers "unknown config key" warnings: list the paths of what the user provided, diff against the schema’s known paths, and typos like server.prot surface at startup instead of being silently ignored — one of the highest-value checks a config loader can do.',
        },
      ],
      (p) => {
        const ex = fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        });
        // "Neither input mutated": run once more on frozen inputs (a mutating solution throws in strict mode).
        if (p.frozen) ex.tests.push({ name: `${p.fn} leaves frozen inputs untouched`, code: p.frozen });
        return ex;
      }
    ),
    codeEx({
      slug: 'deep-merge-challenge',
      title: 'Challenge: deepMerge',
      prompt:
        "Export `deepMerge(base, override)` — the recursive merge that fixes the shallow-spread bug: when BOTH sides hold a plain object at a key, merge them recursively; otherwise the override's value wins (arrays and null REPLACE, never merge). Keys only in one side survive. Neither input may be mutated. Example: `deepMerge({ server: { port: 80, timeout: 30 } }, { server: { port: 8080 } })` → `{ server: { port: 8080, timeout: 30 } }`.",
      difficulty: 3,
      starter: code`
        function isPlainObject(v) {
          return typeof v === 'object' && v !== null && !Array.isArray(v);
        }

        export function deepMerge(base, override) {
          // your code here
        }
      `,
      solution: code`
        function isPlainObject(v) {
          return typeof v === 'object' && v !== null && !Array.isArray(v);
        }

        export function deepMerge(base, override) {
          const out = { ...base };
          for (const key of Object.keys(override)) {
            const baseValue = base[key];
            const overrideValue = override[key];
            if (isPlainObject(baseValue) && isPlainObject(overrideValue)) {
              out[key] = deepMerge(baseValue, overrideValue);
            } else {
              out[key] = overrideValue;
            }
          }
          return out;
        }
      `,
      tests: [
        {
          name: 'nested keys survive a partial override',
          code: "assert.equal(typeof mod.deepMerge, 'function', 'export deepMerge'); assert.deepStrictEqual(mod.deepMerge({ server: { port: 80, timeout: 30 } }, { server: { port: 8080 } }), { server: { port: 8080, timeout: 30 } });",
        },
        { name: 'override-only keys are added', code: "assert.deepStrictEqual(mod.deepMerge({ a: 1 }, { b: { c: 2 } }), { a: 1, b: { c: 2 } });" },
        { name: 'arrays replace, never merge', code: "assert.deepStrictEqual(mod.deepMerge({ tags: ['a', 'b'] }, { tags: ['c'] }), { tags: ['c'] });" },
        { name: 'null replaces an object', code: "assert.deepStrictEqual(mod.deepMerge({ cache: { ttl: 60 } }, { cache: null }), { cache: null });" },
        { name: 'three levels deep', code: "assert.deepStrictEqual(mod.deepMerge({ a: { b: { c: 1, d: 2 } } }, { a: { b: { c: 9 } } }), { a: { b: { c: 9, d: 2 } } });" },
        {
          name: 'inputs are not mutated',
          code: "const base = { server: { port: 80 } }; const override = { server: { host: 'x' } }; mod.deepMerge(base, override); assert.deepStrictEqual(base, { server: { port: 80 } }); assert.deepStrictEqual(override, { server: { host: 'x' } });",
        },
      ],
      hints: [
        'Start from a shallow copy of base; walk the override keys.',
        'Recurse ONLY when both sides are plain objects (use the provided isPlainObject).',
        'Arrays and null fall into the replace branch automatically if your container test is right.',
      ],
      explanation:
        'The whole algorithm hangs on one decision per key: are BOTH sides containers? Then merge inside; otherwise the override wins wholesale. Arrays replacing (not concatenating or index-merging) is the convention most config systems chose, because element-wise array merging has no intuitive semantics — and the null-replaces-object test enshrines "null means: clear this whole section". Recursion plus spread-copies gives immutability for free: every path you touch is fresh, everything else is shared. This function IS lodash.merge’s core, and the shallow-merge quiz bug is permanently fixed.',
    }),
  ]
);

// ---------- Lesson: streams-concepts ----------

const streamsLesson = lesson(
  'streams-concepts',
  'Streams: pipeline, files and backpressure',
  `
## Data that does not fit in one piece

\`readFile\` hands you a whole file; a **stream** hands you the same bytes as a sequence of **chunks**. For a 2 GB log file on a 512 MB server, that is the difference between working and crashing: memory use is bounded by the chunk size, not the data size. HTTP request and response bodies are streams too.

\`\`\`js
import { createReadStream, createWriteStream } from 'node:fs';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export async function keepErrors(src, dest) {
  let partial = '';
  const errorsOnly = new Transform({
    transform(chunk, _encoding, done) {
      const lines = (partial + chunk).split('\\n');
      partial = lines.pop();                       // the last piece may be half a line
      done(null, lines.filter((l) => l.startsWith('ERROR ')).map((l) => l + '\\n').join(''));
    },
    flush(done) {                                  // end of input: the last line has no \\n
      done(null, partial.startsWith('ERROR ') ? partial + '\\n' : '');
    },
  });
  await pipeline(createReadStream(src, { encoding: 'utf8' }), errorsOnly, createWriteStream(dest));
}
\`\`\`

Walk through it:

- \`createReadStream(src, { encoding: 'utf8' })\` emits strings of up to 64 KiB (\`highWaterMark\`), cut at **arbitrary** positions. The encoding option also keeps multi-byte characters whole across chunk edges.
- A \`Transform\` is a stream that is written to and read from. \`transform(chunk, encoding, done)\` gets each chunk; \`done(null, output)\` passes output on. \`flush(done)\` runs once at the end, the only place to emit what is still buffered.
- Because a line can be split between two chunks (\`'WARN d'\` + \`'isk\\n'\`), the transform keeps the unfinished tail in \`partial\` and prepends it to the next chunk.
- \`pipeline(a, b, c)\` connects the streams, handles **backpressure** (when the slow writer's buffer is full, \`write()\` returns \`false\` and pipeline pauses the reader until \`'drain'\`), destroys every stream if one fails, and resolves when the last byte is written. A missing file rejects the promise with \`ENOENT\`.
- To consume a readable yourself, \`for await (const chunk of readable)\` works on any stream, including \`req\` in an HTTP handler.

### The two hard problems

1. **Chunk boundaries are arbitrary.** Never assume a chunk is a whole line, record or JSON document.
2. **Producers can outrun consumers.** A fast disk read into a slow network write buffers without bound unless something honours backpressure. \`pipeline\` does; a manual \`on('data')\` loop that ignores \`write()\`'s return value does not.

### Common mistakes

- \`readable.pipe(writable)\` without error handling: an error in the middle stream leaves the others open. Prefer \`pipeline\`.
- Forgetting \`flush\`, so a file without a final newline loses its last line.
- Decoding Buffer chunks one by one with \`toString()\`, which can split a multi-byte character; pass an \`encoding\` or use \`StringDecoder\`.
`,
  [
    quiz({
      slug: 'quiz-why-streams',
      prompt: 'Why stream a 2 GB file instead of readFileSync-ing it?',
      options: [
        "Streams read from the disk faster than readFileSync does",
        "Memory stays at one chunk instead of the whole file",
        "readFileSync cannot open files over 1 GB",
        "Streams compress the data while reading",
      ],
      answer: 1,
      explanation:
        'The win is bounded memory: chunk-sized usage whether the file is 2 MB or 2 TB — plus processing starts immediately instead of after the full read. Throughput is similar; survival under load is not. The same argument applies to HTTP bodies, database result sets, and anything else that might be big.',
    }),
    quiz({
      slug: 'quiz-backpressure',
      prompt: 'What problem does backpressure solve?',
      options: [
        "Chunks that arrive out of order",
        "A fast producer outrunning a slow consumer",
        "Network packets that arrive corrupted and must be resent",
        "Files that another process keeps locked",
      ],
      answer: 1,
      explanation:
        'Reading a fast disk into a slow network connection means data arrives faster than it leaves; the difference accumulates in RAM. Backpressure is the flow-control handshake — the producer pauses when the consumer’s buffer is full and resumes when it drains — turning unbounded buffering into a bounded pipeline.',
    }),
    quiz({
      slug: 'quiz-write-false',
      prompt: '`writable.write(chunk)` just returned `false`. What does that mean, and what should a well-behaved producer do?',
      options: [
        "The write failed, so the chunk must be written again",
        "The chunk was buffered; wait for 'drain' before writing more",
        "The stream has closed",
        "Nothing: the value only matters in old Node versions",
      ],
      answer: 1,
      explanation:
        'false is not failure — the chunk IS buffered. It is the please-slow-down signal: keep writing anyway and the buffer grows without limit (the memory leak that only appears under production load). Honor it by pausing until "drain". pipe() does precisely this dance for you.',
    }),
    quiz({
      slug: 'quiz-chunk-type',
      prompt: 'Without configuration, what does a file read stream emit as chunks?',
      options: [
        "Strings, one per line",
        "Buffers, cut at arbitrary positions",
        "One string that holds the whole file",
        "Parsed JSON objects, one for each record in the file",
      ],
      answer: 1,
      explanation:
        'Chunks are byte Buffers cut wherever the read happened to end — no respect for lines, characters, or records. Every structure you want (lines, JSON documents, CSV rows) must be reassembled by buffering across boundaries, which is exactly what the closure exercises in this lesson practice.',
    }),
    outputEx({
      slug: 'output-chunk-loop',
      code: code`
        const chunks = ['INFO start\\n', 'WARN d', 'isk\\n'];
        let buffered = '';
        let lines = 0;
        for (const chunk of chunks) {
          buffered += chunk;
          let nl = buffered.indexOf('\\n');
          while (nl !== -1) {
            lines++;
            console.log('line ' + lines + ': ' + buffered.slice(0, nl));
            buffered = buffered.slice(nl + 1);
            nl = buffered.indexOf('\\n');
          }
        }
        console.log('leftover: "' + buffered + '"');
      `,
      difficulty: 2,
      hints: ['The second line is split across chunks — it only completes when chunk 3 arrives.'],
      explanation:
        "Chunk 1 completes 'INFO start' immediately. Chunk 2 ends mid-line, so 'WARN d' waits in the buffer. Chunk 3 brings 'isk\\n', completing 'WARN disk' as line 2. Nothing remains buffered (leftover is empty). This buffer-and-scan loop IS the core of every line-oriented stream processor.",
    }),
    quiz({
      slug: 'quiz-pipeline-errors',
      prompt: 'A log job does `createReadStream(src).pipe(gunzip).pipe(createWriteStream(dest))`. The input is a corrupt archive, so `gunzip` emits an error. What happens?',
      options: [
        "The error travels down the chain and every stream is closed",
        "Only gunzip errors; the other streams stay open",
        "pipe retries the bad chunk once, then skips it",
        "createWriteStream deletes the partial file",
      ],
      answer: 1,
      skills: ['streams', 'error-handling'],
      hints: ['pipe() forwards data and backpressure. Does it forward errors?'],
      explanation:
        '`pipe` handles backpressure but not errors: each stream needs its own error listener, the source keeps its file handle open, and an `error` event with no listener crashes the process. `await pipeline(src, gunzip, dest)` from `node:stream/promises` destroys every stream on failure and rejects one promise you can catch.',
    }),
    codeEx({
      slug: 'count-lines',
      title: 'Count the lines in a stream',
      prompt: 'Export `async function countLines(readable)` that consumes a readable stream (chunks are strings or Buffers) with `for await` and resolves to its number of lines. A line ends at `\\n`; a final piece without a trailing `\\n` is one more line; an empty stream has 0 lines. Lines may be split across chunks. Do not collect the whole stream into one string.',
      starter: code`
        export async function countLines(readable) {
          // for await (const chunk of readable) { ... }
        }
      `,
      solution: code`
        export async function countLines(readable) {
          let count = 0;
          let openLine = false;
          for await (const chunk of readable) {
            const text = String(chunk);
            for (const ch of text) {
              if (ch === '\\n') {
                count++;
                openLine = false;
              } else {
                openLine = true;
              }
            }
          }
          return openLine ? count + 1 : count;
        }
      `,
      tests: [
        { name: 'lines split across chunks', code: "assert.equal(typeof mod.countLines, 'function', 'export countLines');\nconst { Readable } = await import('node:stream');\nassert.equal(await mod.countLines(Readable.from(['a\\nb', 'c\\n', 'd'])), 3);" },
        { name: 'a trailing newline does not add a line', code: "const { Readable } = await import('node:stream');\nassert.equal(await mod.countLines(Readable.from(['one\\ntwo\\n'])), 2);\nassert.equal(await mod.countLines(Readable.from(['one\\n', 'two'])), 2);" },
        { name: 'empty stream and empty lines', code: "const { Readable } = await import('node:stream');\nassert.equal(await mod.countLines(Readable.from([])), 0);\nassert.equal(await mod.countLines(Readable.from(['\\n', '\\n'])), 2);\nassert.equal(await mod.countLines(Readable.from(['', 'x'])), 1);" },
        { name: 'Buffer chunks from a real file with tiny chunks', code: TMP_PRELUDE + "\ntry {\n  const file = path.join(dir, 'app.log');\n  const lines = Array.from({ length: 50 }, (_, i) => 'INFO request ' + i);\n  await fs.writeFile(file, lines.join('\\n'));\n  const { createReadStream } = await import('node:fs');\n  assert.equal(await mod.countLines(createReadStream(file, { highWaterMark: 7 })), 50);\n} finally { await fs.rm(dir, { recursive: true, force: true }); }" },
        { name: 'a chunk boundary right after a newline', code: "const { Readable } = await import('node:stream');\nassert.equal(await mod.countLines(Readable.from(['a\\n', 'b\\n', 'c'])), 3);\nassert.equal(await mod.countLines(Readable.from(['a', '\\n'])), 1);" },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['streams'],
      hints: ['Count the \\n characters as they pass; you only need to remember whether the current line has started.', 'At the end, an unfinished line counts as one more.'],
      explanation:
        'Counting needs only two pieces of state, so memory stays flat however large the file is: each `\\n` closes a line, and a flag remembers whether text arrived after the last one. `for await` works on any Readable, including `fs.createReadStream` and an HTTP `req`. The tiny `highWaterMark` in the file test forces lines to be split across chunks, which is the case naive per-chunk code gets wrong.',
    }),
    codeEx({
      slug: 'filter-log',
      title: 'Filter a log file with pipeline',
      prompt: code`
        Export \`async function filterLog(src, dest, level)\` that copies only the lines of the file \`src\` that start with \`level + ' '\` (for example \`'ERROR '\`) into a new file \`dest\`, each followed by \`\\n\`. Stream it: \`fs.createReadStream\` → a \`Transform\` that splits lines (keep the partial last line between chunks, emit it in \`flush\`) → \`fs.createWriteStream\`, connected with \`pipeline\` from \`node:stream/promises\`. The promise resolves after \`dest\` is completely written and rejects if \`src\` cannot be read.
      `,
      starter: code`
        import { createReadStream, createWriteStream } from 'node:fs';
        import { Transform } from 'node:stream';
        import { pipeline } from 'node:stream/promises';

        export async function filterLog(src, dest, level) {
          // your code here
        }
      `,
      solution: code`
        import { createReadStream, createWriteStream } from 'node:fs';
        import { Transform } from 'node:stream';
        import { pipeline } from 'node:stream/promises';

        export async function filterLog(src, dest, level) {
          const keep = (line) => line.startsWith(level + ' ');
          let partial = '';
          const filter = new Transform({
            transform(chunk, _encoding, done) {
              const lines = (partial + chunk).split('\\n');
              partial = lines.pop();
              done(null, lines.filter(keep).map((line) => line + '\\n').join(''));
            },
            flush(done) {
              done(null, partial && keep(partial) ? partial + '\\n' : '');
            },
          });
          await pipeline(createReadStream(src, { encoding: 'utf8' }), filter, createWriteStream(dest));
        }
      `,
      tests: [
        { name: 'keeps only matching lines of a large file', code: TMP_PRELUDE + "\ntry {\n  assert.equal(typeof mod.filterLog, 'function', 'export filterLog');\n  const lines = Array.from({ length: 4000 }, (_, i) => ['INFO', 'WARN', 'ERROR'][i % 3] + ' request ' + i + ' took ' + (i % 97) + 'ms');\n  const src = path.join(dir, 'app.log'); const dest = path.join(dir, 'errors.log');\n  await fs.writeFile(src, lines.join('\\n') + '\\n');\n  await mod.filterLog(src, dest, 'ERROR');\n  const want = lines.filter((l) => l.startsWith('ERROR ')).map((l) => l + '\\n').join('');\n  const got = await fs.readFile(dest, 'utf8');\n  assert.equal(got.split('\\n').length - 1, 1333, 'number of ERROR lines');\n  assert.ok(got === want, 'the output must be exactly the ERROR lines, in order (lines split across 64 KiB chunks must come out whole)');\n} finally { await fs.rm(dir, { recursive: true, force: true }); }" },
        { name: 'a last line without a newline is still filtered', code: TMP_PRELUDE + "\ntry {\n  const src = path.join(dir, 'a.log'); const dest = path.join(dir, 'b.log');\n  await fs.writeFile(src, 'WARN disk\\nINFO ok\\nWARN cpu');\n  await mod.filterLog(src, dest, 'WARN');\n  assert.equal(await fs.readFile(dest, 'utf8'), 'WARN disk\\nWARN cpu\\n');\n} finally { await fs.rm(dir, { recursive: true, force: true }); }" },
        { name: 'the level must be followed by a space', code: TMP_PRELUDE + "\ntry {\n  const src = path.join(dir, 'a.log'); const dest = path.join(dir, 'b.log');\n  await fs.writeFile(src, 'ERRORS are fine\\nERROR boom\\n ERROR indented\\n');\n  await mod.filterLog(src, dest, 'ERROR');\n  assert.equal(await fs.readFile(dest, 'utf8'), 'ERROR boom\\n');\n} finally { await fs.rm(dir, { recursive: true, force: true }); }" },
        { name: 'no matches gives an empty file', code: TMP_PRELUDE + "\ntry {\n  const src = path.join(dir, 'a.log'); const dest = path.join(dir, 'b.log');\n  await fs.writeFile(src, 'INFO a\\nINFO b\\n');\n  await mod.filterLog(src, dest, 'ERROR');\n  assert.equal(await fs.readFile(dest, 'utf8'), '');\n} finally { await fs.rm(dir, { recursive: true, force: true }); }" },
        { name: 'a missing source rejects with ENOENT', code: TMP_PRELUDE + "\ntry {\n  await assert.rejects(mod.filterLog(path.join(dir, 'missing.log'), path.join(dir, 'out.log'), 'ERROR'), (err) => err.code === 'ENOENT');\n} finally { await fs.rm(dir, { recursive: true, force: true }); }" },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['streams', 'error-handling'],
      hints: [
        'In transform: split partial + chunk on \\n, keep the last element as the new partial, pass on the matching complete lines.',
        'flush runs once at the end: emit the partial line if it matches.',
        'await pipeline(...) is what makes the promise wait until dest is written.',
      ],
      explanation:
        'The transform is the line splitter from this lesson running inside a real stream, and `pipeline` is the plumbing: it applies backpressure between the file reader and writer, tears all three streams down if one fails (so a missing file rejects instead of leaving a dangling write stream), and resolves only after the last write is flushed. The 4000-line test is larger than one 64 KiB chunk, so some lines are always split across chunks.',
    }),
    codeEx({
      slug: 'split-lines-transform',
      title: 'A reusable line-splitting Transform',
      prompt: 'Export `splitLines()` that returns a new `Transform` stream with `readableObjectMode: true`: it accepts text or Buffer chunks and pushes one string per line, without the `\\n` and without a trailing `\\r` (for `\\r\\n` files). A final line without `\\n` is pushed at the end if it is not empty. Each call returns an independent stream.',
      starter: code`
        import { Transform } from 'node:stream';

        export function splitLines() {
          // return new Transform({ readableObjectMode: true, transform(...) {...}, flush(...) {...} })
        }
      `,
      solution: code`
        import { Transform } from 'node:stream';

        export function splitLines() {
          let partial = '';
          const clean = (line) => (line.endsWith('\\r') ? line.slice(0, -1) : line);
          return new Transform({
            readableObjectMode: true,
            transform(chunk, _encoding, done) {
              const lines = (partial + chunk).split('\\n');
              partial = lines.pop();
              for (const line of lines) this.push(clean(line));
              done();
            },
            flush(done) {
              if (partial) this.push(clean(partial));
              done();
            },
          });
        }
      `,
      tests: [
        { name: 'splits lines across chunks', code: "assert.equal(typeof mod.splitLines, 'function', 'export splitLines');\nconst { Readable } = await import('node:stream');\nassert.deepStrictEqual(await Readable.from(['a\\nb', 'c\\n', 'd']).pipe(mod.splitLines()).toArray(), ['a', 'bc', 'd']);" },
        { name: 'strips \\r from CRLF lines, even when \\r and \\n are in different chunks', code: "const { Readable } = await import('node:stream');\nassert.deepStrictEqual(await Readable.from(['x\\r', '\\ny\\r\\n']).pipe(mod.splitLines()).toArray(), ['x', 'y']);" },
        { name: 'keeps empty lines in the middle, drops an empty final piece', code: "const { Readable } = await import('node:stream');\nassert.deepStrictEqual(await Readable.from(['a\\n\\nb\\n']).pipe(mod.splitLines()).toArray(), ['a', '', 'b']);" },
        { name: 'accepts Buffer chunks', code: "const { Readable } = await import('node:stream');\nassert.deepStrictEqual(await Readable.from([Buffer.from('one\\ntw'), Buffer.from('o')]).pipe(mod.splitLines()).toArray(), ['one', 'two']);" },
        { name: 'each call has its own buffer', code: "const { Readable } = await import('node:stream');\nconst a = mod.splitLines(); const b = mod.splitLines();\nconst pa = Readable.from(['p', 'q\\n']).pipe(a).toArray();\nconst pb = Readable.from(['r\\n']).pipe(b).toArray();\nassert.deepStrictEqual(await pa, ['pq']);\nassert.deepStrictEqual(await pb, ['r']);" },
      ],
      difficulty: 2,
      skills: ['streams'],
      hints: ['readableObjectMode lets you push one string per line instead of a byte stream.', 'Keep `partial` inside splitLines so each stream has its own.'],
      explanation:
        'Object mode on the readable side is what lets a stream emit records instead of bytes, so later stages (a filter, a parser, a database writer) receive whole lines. Stripping `\\r` after splitting on `\\n` handles CRLF files with no special case, even when the two characters arrive in different chunks. Node ships the same idea as `readline.createInterface({ input })`.',
    }),
    writtenEx({
      slug: 'explain-pipeline',
      title: 'Explain: what pipeline does for you',
      prompt: 'In 2–3 sentences, explain why you would connect a file reader, a transform and a file writer with `pipeline` instead of reading the whole file and writing the result.',
      starter: '',
      solution:
        'Reading the whole file keeps all of it in memory, so a 2 GB log can crash a small server; a stream holds one chunk at a time. pipeline also applies backpressure, pausing the reader when the writer falls behind, destroys every stream if one fails, and resolves once the last byte is written.',
      rubric: [
        { id: 'bounded-memory', label: 'Says streaming keeps memory bounded to a chunk instead of the whole file.' },
        { id: 'backpressure', label: 'Explains backpressure: the reader pauses when the writer is slower.' },
        { id: 'errors-cleanup', label: 'Mentions error handling: every stream is cleaned up and one promise rejects.' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['streams'],
      hints: ['Name what happens to memory, to a slow writer, and to an error.'],
      explanation:
        'Those three properties are why pipeline is the default for files, uploads and proxies. pipe() gives you the first two but not the third.',
    }),
    ...variants(
      [
        {
          slug: 'split-into-chunks',
          fn: 'splitIntoChunks',
          desc: "simulates a producer: split a string into consecutive pieces of `size` characters (last may be shorter): `splitIntoChunks('abcdefg', 3)` → `['abc', 'def', 'g']`",
          cases: [
            { args: ['abcdefg', 3], expect: ['abc', 'def', 'g'] },
            { args: ['abcd', 2], expect: ['ab', 'cd'] },
            { args: ['', 3], expect: [] },
          ],
          starter: 'export function splitIntoChunks(s, size) {\n  // your code here\n}\n',
          sol: code`
            export function splitIntoChunks(s, size) {
              const out = [];
              for (let i = 0; i < s.length; i += size) {
                out.push(s.slice(i, i + size));
              }
              return out;
            }
          `,
          hint: 'Step by size, slice [i, i + size) — same shape as array chunking.',
          why: 'The inverse of consuming a stream is producing one, and tests need producers: this function manufactures "network-like" chunkings of known data so you can verify a consumer handles every split point. Property-style tests literally loop over sizes 1..n with it.',
        },
        {
          slug: 'count-newlines',
          fn: 'countNewlines',
          desc: "counts `\\n` characters across all chunks — line counting that works even when lines span chunk boundaries: `countNewlines(['a\\nb', 'c\\n', 'd'])` → `2`",
          cases: [
            { args: [['a\nb', 'c\n', 'd']], expect: 2 },
            { args: [['no newlines']], expect: 0 },
            { args: [[]], expect: 0 },
          ],
          starter: 'export function countNewlines(chunks) {\n  // per chunk, count the \\n characters; sum\n}\n',
          sol: code`
            export function countNewlines(chunks) {
              let count = 0;
              for (const chunk of chunks) {
                for (const ch of chunk) {
                  if (ch === '\\n') count++;
                }
              }
              return count;
            }
          `,
          hint: 'Newline counting needs NO buffering — each \\n is wholly inside some chunk.',
          why: 'A contrast case: counting newline characters is boundary-proof (a one-character delimiter cannot be split), so no buffering is needed — unlike extracting the LINES themselves, which is the challenge. Recognizing which computations need cross-chunk state and which do not is the streaming skill.',
        },
        {
          slug: 'rechunk',
          fn: 'rechunk',
          desc: "re-blocks data into uniform sizes — join the incoming chunks, then split into pieces of `size`: `rechunk(['ab', 'cdef'], 3)` → `['abc', 'def']`",
          cases: [
            { args: [['ab', 'cdef'], 3], expect: ['abc', 'def'] },
            { args: [['abcdefg'], 2], expect: ['ab', 'cd', 'ef', 'g'] },
            { args: [[], 3], expect: [] },
          ],
          starter: 'export function rechunk(chunks, size) {\n  // join, then split by size\n}\n',
          sol: code`
            export function rechunk(chunks, size) {
              const joined = chunks.join('');
              const out = [];
              for (let i = 0; i < joined.length; i += size) {
                out.push(joined.slice(i, i + size));
              }
              return out;
            }
          `,
          hint: 'Compose joinChunks with splitIntoChunks.',
          why: 'Re-blocking happens whenever the input chunking and the required output framing disagree — encryption blocks, fixed-width records, flash-memory pages. This batch version joins everything first; the createChunkBuffer exercise does the same job incrementally, in bounded memory.',
        },
        {
          slug: 'first-line',
          fn: 'firstLine',
          desc: "returns the text before the first `\\n` across chunks — WITHOUT joining chunks you don't need: accumulate until a chunk contains `\\n`, then stop. If no newline exists anywhere, return all the text. `firstLine(['ab', 'c\\ndef'])` → `'abc'`",
          cases: [
            { args: [['ab', 'c\ndef']], expect: 'abc' },
            { args: [['one\n', 'two']], expect: 'one' },
            { args: [['no', 'newline']], expect: 'nonewline' },
            { args: [[]], expect: '' },
          ],
          starter: 'export function firstLine(chunks) {\n  // stop consuming as soon as the newline shows up\n}\n',
          sol: code`
            export function firstLine(chunks) {
              let acc = '';
              for (const chunk of chunks) {
                const nl = chunk.indexOf('\\n');
                if (nl !== -1) {
                  return acc + chunk.slice(0, nl);
                }
                acc += chunk;
              }
              return acc;
            }
          `,
          hint: 'Check each chunk for \\n; found → return the accumulator plus the prefix; not found → accumulate and continue.',
          why: 'Early exit is a streaming superpower: peeking at a header line (CSV columns, shebang, magic string) should read one or two chunks of a multi-gigabyte file, not all of it. The accumulate-until-delimiter loop here is the challenge’s lineSplitter specialized to "just the first one".',
        },
        {
          slug: 'batch-items',
          fn: 'batchItems',
          desc: "groups a flat list into batches of `size` for batched processing (DB inserts, API calls): `batchItems([1, 2, 3, 4, 5], 2)` → `[[1, 2], [3, 4], [5]]`",
          cases: [
            { args: [[1, 2, 3, 4, 5], 2], expect: [[1, 2], [3, 4], [5]] },
            { args: [[1], 5], expect: [[1]] },
            { args: [[], 2], expect: [] },
          ],
          starter: 'export function batchItems(items, size) {\n  // your code here\n}\n',
          sol: code`
            export function batchItems(items, size) {
              const out = [];
              for (let i = 0; i < items.length; i += size) {
                out.push(items.slice(i, i + size));
              }
              return out;
            }
          `,
          hint: 'The chunk pattern applied to arrays instead of strings.',
          why: 'Batching is streaming’s sibling for discrete items: APIs limit payload counts, databases insert faster in groups, and rate limits meter requests — so "1000 items, 50 per call" is an everyday transform. Same index arithmetic as splitIntoChunks; the data type is the only difference.',
        },
        {
          slug: 'last-n-chars',
          fn: 'lastNChars',
          desc: "returns the final `n` characters of the streamed data (join conceptually, keep the tail): `lastNChars(['abc', 'def'], 4)` → `'cdef'`; `n` of 0 → `''`; n larger than the data → everything",
          cases: [
            { args: [['abc', 'def'], 4], expect: 'cdef' },
            { args: [['ab'], 10], expect: 'ab' },
            { args: [['abc'], 0], expect: '' },
          ],
          starter: 'export function lastNChars(chunks, n) {\n  // careful: slice(-0) is NOT an empty slice\n}\n',
          sol: code`
            export function lastNChars(chunks, n) {
              if (n === 0) return '';
              let tail = '';
              for (const chunk of chunks) {
                tail = (tail + chunk).slice(-n);
              }
              return tail;
            }
          `,
          hint: 'Keep only the last n chars after each chunk — the tail buffer never exceeds n. And guard n = 0: slice(-0) returns the WHOLE string.',
          why: 'Two lessons in one: the rolling tail buffer (keep slice(-n) after every chunk) gives tail-of-file in O(n) memory however huge the stream — and `slice(-0)` is slice(0), the whole string, because -0 === 0. The explicit n === 0 guard around a negative-index API is a real-world papercut worth having bled on once.',
        },
        {
          slug: 'chunk-stats',
          fn: 'chunkStats',
          desc: "computes streaming statistics in one pass: `{ count, totalLength, maxLength }` over the chunks (empty input → all zeros): `chunkStats(['ab', 'cdef', 'g'])` → `{ count: 3, totalLength: 7, maxLength: 4 }`",
          cases: [
            { args: [['ab', 'cdef', 'g']], expect: { count: 3, totalLength: 7, maxLength: 4 } },
            { args: [[]], expect: { count: 0, totalLength: 0, maxLength: 0 } },
          ],
          starter: 'export function chunkStats(chunks) {\n  // three accumulators, one pass\n}\n',
          sol: code`
            export function chunkStats(chunks) {
              let count = 0;
              let totalLength = 0;
              let maxLength = 0;
              for (const chunk of chunks) {
                count++;
                totalLength += chunk.length;
                if (chunk.length > maxLength) maxLength = chunk.length;
              }
              return { count, totalLength, maxLength };
            }
          `,
          hint: 'count, sum, and max all update from the same loop body.',
          why: 'Multiple aggregates in one pass is the monitoring pattern: chunk counts and max sizes are exactly what you log to diagnose a stream that stalls or balloons. One traversal computing N statistics beats N traversals — and for a true stream there IS only one traversal; the data is gone after it passes.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'byte-counter',
      title: 'createByteCounter',
      prompt:
        "Export `createByteCounter()` — a stateful consumer: `feed(s)` adds the UTF-8 byte length of `s` (use `Buffer.byteLength`) to a running total and returns the new total; `total()` returns the current total; `reset()` zeroes it.",
      difficulty: 2,
      starter: code`
        export function createByteCounter() {
          // closure state: one number
        }
      `,
      solution: code`
        export function createByteCounter() {
          let bytes = 0;
          return {
            feed(s) {
              bytes += Buffer.byteLength(s, 'utf8');
              return bytes;
            },
            total() {
              return bytes;
            },
            reset() {
              bytes = 0;
            },
          };
        }
      `,
      tests: [
        { name: 'accumulates byte lengths', code: "assert.equal(typeof mod.createByteCounter, 'function', 'export createByteCounter'); const c = mod.createByteCounter(); assert.equal(c.feed('ab'), 2); assert.equal(c.feed('é'), 4); assert.equal(c.total(), 4);" },
        { name: 'reset zeroes the state', code: "const c = mod.createByteCounter(); c.feed('abc'); c.reset(); assert.equal(c.total(), 0);" },
        { name: 'counters are independent', code: "const a = mod.createByteCounter(); const b = mod.createByteCounter(); a.feed('xx'); assert.equal(b.total(), 0);" },
      ],
      hints: ['Same closure-factory shape as createStack; the state is one number.', 'Bytes, not chars: Buffer.byteLength, not s.length.'],
      explanation:
        'This is the minimal stateful stream consumer: feed is what you would call from a data listener, and the closure keeps the running answer between chunks. Counting BYTES (é adds 2) rather than characters matters because Content-Length, quotas, and disk space are all byte-denominated — the buffers lesson cashing out in streaming form.',
    }),
    codeEx({
      slug: 'chunk-buffer',
      title: 'createChunkBuffer',
      prompt:
        "Export `createChunkBuffer(size)` — an incremental re-blocker: `feed(s)` appends `s` to an internal buffer and returns an ARRAY of complete `size`-character blocks now available (possibly empty), keeping the remainder buffered; `flush()` returns whatever remains (possibly `''`) and empties the buffer. Feeding 'ab' then 'cdef' with size 3 yields `[]` then `['abc', 'def']` (buffer left empty).",
      difficulty: 2,
      starter: code`
        export function createChunkBuffer(size) {
          // buffer string in the closure; emit whole blocks, keep the tail
        }
      `,
      solution: code`
        export function createChunkBuffer(size) {
          let buffer = '';
          return {
            feed(s) {
              buffer += s;
              const blocks = [];
              while (buffer.length >= size) {
                blocks.push(buffer.slice(0, size));
                buffer = buffer.slice(size);
              }
              return blocks;
            },
            flush() {
              const rest = buffer;
              buffer = '';
              return rest;
            },
          };
        }
      `,
      tests: [
        { name: 'buffers until a block completes', code: "assert.equal(typeof mod.createChunkBuffer, 'function', 'export createChunkBuffer'); const b = mod.createChunkBuffer(3); assert.deepStrictEqual(b.feed('ab'), []); assert.deepStrictEqual(b.feed('cdef'), ['abc', 'def']);" },
        { name: 'one feed can emit several blocks', code: "const b = mod.createChunkBuffer(2); assert.deepStrictEqual(b.feed('abcdef'), ['ab', 'cd', 'ef']);" },
        { name: 'flush returns the remainder and clears', code: "const b = mod.createChunkBuffer(4); b.feed('abcde'); assert.equal(b.flush(), 'e'); assert.equal(b.flush(), '');" },
        { name: 'exact fit leaves nothing buffered', code: "const b = mod.createChunkBuffer(3); assert.deepStrictEqual(b.feed('abc'), ['abc']); assert.equal(b.flush(), '');" },
      ],
      hints: [
        'feed: append, then a while loop peels off size-length blocks.',
        'A while (not if) — one big feed may complete several blocks.',
        'flush: hand back the buffer and reset it.',
      ],
      explanation:
        'This is rechunk made incremental: instead of joining everything, the closure holds AT MOST size-1 characters between calls — bounded memory, the streaming guarantee. The while loop is the subtle part (a 6-char feed into a 2-char blocker must emit three blocks), and flush is the end-of-stream handshake every buffering transform needs, or the final partial block is silently lost.',
    }),
    codeEx({
      slug: 'buffered-writer',
      title: 'createBufferedWriter',
      prompt:
        "Export `createBufferedWriter(highWaterMark)` — a backpressure simulator: `write(s)` appends `s` to an internal buffer and returns `true` if the buffered length is still BELOW the highWaterMark (keep writing) or `false` once it reaches/passes it (please pause); `buffered()` returns the current buffered length; `drain()` empties the buffer and returns the content that was flushed.",
      difficulty: 2,
      starter: code`
        export function createBufferedWriter(highWaterMark) {
          // write returns the keep-writing boolean, exactly like real streams
        }
      `,
      solution: code`
        export function createBufferedWriter(highWaterMark) {
          let buffer = '';
          return {
            write(s) {
              buffer += s;
              return buffer.length < highWaterMark;
            },
            buffered() {
              return buffer.length;
            },
            drain() {
              const flushed = buffer;
              buffer = '';
              return flushed;
            },
          };
        }
      `,
      tests: [
        { name: 'write accepts and signals below the mark', code: "assert.equal(typeof mod.createBufferedWriter, 'function', 'export createBufferedWriter'); const w = mod.createBufferedWriter(5); assert.equal(w.write('ab'), true); assert.equal(w.buffered(), 2);" },
        { name: 'write returns false at/after the mark but still buffers', code: "const w = mod.createBufferedWriter(5); w.write('abc'); assert.equal(w.write('de'), false); assert.equal(w.buffered(), 5);" },
        { name: 'drain flushes and recovers capacity', code: "const w = mod.createBufferedWriter(4); w.write('abcd'); assert.equal(w.drain(), 'abcd'); assert.equal(w.buffered(), 0); assert.equal(w.write('x'), true);" },
        { name: 'data is never rejected, only signaled', code: "const w = mod.createBufferedWriter(2); w.write('abcdef'); assert.equal(w.buffered(), 6); assert.equal(w.drain(), 'abcdef');" },
      ],
      hints: [
        'false does NOT mean the data was dropped — it is buffered either way; only the signal changes.',
        'Compare the buffer length to the mark AFTER appending.',
      ],
      explanation:
        'Now write()-returns-false is something you have implemented rather than memorized: the writer ACCEPTS everything (no data loss) and the boolean is pure advice — which is why ignoring it "works" in dev and leaks memory under load, exactly as the quiz said. The drain() method plays the role of the drain event: capacity restored, producer may resume. Map these three methods onto a real Writable and the backpressure docs read like your own code.',
    }),
    codeEx({
      slug: 'line-splitter-challenge',
      title: 'Challenge: createLineSplitter',
      prompt: code`
        Export \`createLineSplitter()\` — the classic stateful stream transform. API:
        - \`push(piece)\`: append the piece to the internal buffer and return an array of the COMPLETE lines now available (text before each \`'\\n'\`), in order. A trailing \`'\\r'\` on a line (from \`'\\r\\n'\` endings) is stripped. Lines split across pieces must come out whole.
        - \`flush()\`: return the remaining partial line (\`''\` if none) and clear the buffer.
        Example: \`push('a\\nb')\` → \`['a']\`; then \`push('c\\n')\` → \`['bc']\`; then \`flush()\` → \`''\`.
      `,
      difficulty: 3,
      starter: code`
        export function createLineSplitter() {
          // buffer partial lines between pushes; strip \\r before \\n
        }
      `,
      solution: code`
        export function createLineSplitter() {
          let buffer = '';
          return {
            push(piece) {
              buffer += piece;
              const lines = [];
              let nl = buffer.indexOf('\\n');
              while (nl !== -1) {
                let line = buffer.slice(0, nl);
                if (line.endsWith('\\r')) {
                  line = line.slice(0, -1);
                }
                lines.push(line);
                buffer = buffer.slice(nl + 1);
                nl = buffer.indexOf('\\n');
              }
              return lines;
            },
            flush() {
              const rest = buffer;
              buffer = '';
              return rest;
            },
          };
        }
      `,
      tests: [
        { name: 'complete lines come out immediately', code: "assert.equal(typeof mod.createLineSplitter, 'function', 'export createLineSplitter'); const ls = mod.createLineSplitter(); assert.deepStrictEqual(ls.push('one\\ntwo\\n'), ['one', 'two']);" },
        { name: 'lines split across pushes are reassembled', code: "const ls = mod.createLineSplitter(); assert.deepStrictEqual(ls.push('a\\nb'), ['a']); assert.deepStrictEqual(ls.push('c\\n'), ['bc']);" },
        { name: 'CRLF endings are stripped', code: "const ls = mod.createLineSplitter(); assert.deepStrictEqual(ls.push('win\\r\\nline\\n'), ['win', 'line']);" },
        { name: 'flush returns the trailing partial line', code: "const ls = mod.createLineSplitter(); ls.push('full\\npart'); assert.equal(ls.flush(), 'part'); assert.equal(ls.flush(), '');" },
        { name: 'empty lines are preserved', code: "const ls = mod.createLineSplitter(); assert.deepStrictEqual(ls.push('a\\n\\nb\\n'), ['a', '', 'b']);" },
        { name: 'a \\r split from its \\n still works', code: "const ls = mod.createLineSplitter(); assert.deepStrictEqual(ls.push('x\\r'), []); assert.deepStrictEqual(ls.push('\\ny\\n'), ['x', 'y']);" },
      ],
      hints: [
        'Keep ONE string buffer in the closure; push appends then extracts every complete line.',
        'Scan with indexOf("\\n") in a while loop; slice the line off the front of the buffer each time.',
        'Strip the \\r AFTER splitting on \\n — then a \\r\\n split across two pushes needs no special case.',
      ],
      explanation:
        "This is the most-reimplemented transform in streaming history (readline, split2, every log shipper). The design that makes it clean: split ONLY on \\n, and strip a trailing \\r from each extracted line afterward — then the nasty case of '\\r' arriving in one push and '\\n' in the next (test 6) needs zero special handling, because the \\r just sits in the buffer like any other character until its \\n lands. The empty-line test guards against 'skip blank pieces' over-filtering, and flush is the EOF contract: without it, a file not ending in a newline silently loses its last line — a real bug in real log pipelines.",
    }),
  ]
);

export default module_('node-patterns', 'Files, Streams & Servers', [
  cryptoLesson,
  jsonConfigLesson,
  filesLesson,
  streamsLesson,
  httpServerLesson,
  shutdownLesson,
]);
