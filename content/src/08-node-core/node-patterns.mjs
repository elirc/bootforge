import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { jsonConfigExtras, asyncNodeExtras } from './w16-key-ideas.mjs';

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
        'Different — hashes include a timestamp',
        'Different — Node salts every hash per machine, so the digests never match across hosts',
        'Identical: SHA-256 depends only on its input',
        'Same prefix, random suffix',
      ],
      answer: 2,
      explanation:
        'Determinism is the property everything else builds on: cache keys match across servers, content fingerprints are comparable years later, and course exercises can assert exact digests. Anything time- or machine-dependent would make a hash useless as an identifier.',
    }),
    quiz({
      slug: 'quiz-one-way',
      prompt: 'You have the hash `2cf24dba...` and know it is sha256 of some string. How do you recover the string?',
      options: [
        'Call the inverse function createUnhash with the same algorithm name and the digest',
        'You cannot: hashing is one-way, so you can only guess and compare',
        'Decode it as base64',
        'digest() keeps a copy you can query',
      ],
      answer: 1,
      explanation:
        'No inverse exists — information is destroyed (infinitely many inputs map to each 256-bit output). But note the fine print: if the input space is SMALL (common passwords!), guess-and-compare works brilliantly. That is exactly why fast hashes are wrong for passwords and why rainbow tables exist.',
    }),
    quiz({
      slug: 'quiz-password-hash',
      prompt: 'Why is plain sha256 the WRONG tool for storing passwords, even though it is one-way?',
      options: [
        'sha256 is reversible for short inputs',
        'It is fast, so attackers test billions of guesses; use a slow salted KDF',
        'sha256 output is too short for passwords',
        'Passwords contain characters that sha256 cannot process without an encoding step first',
      ],
      answer: 1,
      explanation:
        'Speed is a feature for checksums and a vulnerability for passwords: a GPU rig tries billions of sha256 guesses per second against a leaked database. bcrypt and friends are deliberately slow and salted, turning a weekend crack into centuries. Same math family, opposite design goal.',
    }),
    quiz({
      slug: 'quiz-uuid-testing',
      prompt: 'How should a test verify a function that returns `crypto.randomUUID()`?',
      options: [
        'Assert it equals a UUID recorded from a previous run',
        'Seed the random generator and assert the exact value that it then produces each run',
        'Assert the format with a regex, and that two calls give different ids',
        'Randomness cannot be tested',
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
          nudge: "node:crypto's createHash makes a one-shot hash object for one input.",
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
            { args: ["abc2"], expect: "4bdd0bbf", label: 'another input' },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function shortHash(s) {\n  // full digest, then slice\n}\n",
          sol: "import { createHash } from 'node:crypto';\n\nexport function shortHash(s) {\n  return createHash('sha256').update(s).digest('hex').slice(0, 8);\n}",
          hint: 'Hash fully, slice the hex — never hash a sliced input.',
          hint2: "return createHash('sha256').update(s).digest('hex').slice(0, 8);",
          why: '8 hex chars = 32 bits ≈ 4 billion values — plenty for display labels and log correlation, collision-prone as a primary key (birthday math: ~50% collision odds at just 77,000 items). Git faces exactly this and lengthens short SHAs as repos grow.',
        },
        {
          slug: 'hash-pair',
          fn: 'hashPair',
          desc: "hashes two values joined with a colon separator — `sha256Hex(a + ':' + b)`: `hashPair('a', 'b')` → the digest of `'a:b'` (`'6783a31e...'`)",
          cases: [
            { args: ['a', 'b'], expect: '6783a31eabf68ccc0660f935c0826282bdd2241f3a80a9f2d10d59aea9ebb5d8' },
            { args: ['x', 'y'], expect: '1274e286686b54fe765ec40735665b4bf789cee2a5b22124c5e0491a88e15271' },
            { args: ["a","b2"], expect: "ea635c9fa57f29df138a6f40e999630920827325dafc75d5a2a9f86fb11a60ad", label: 'another input' },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function hashPair(a, b) {\n  // join with ':' then hash\n}\n",
          sol: "import { createHash } from 'node:crypto';\n\nexport function hashPair(a, b) {\n  return createHash('sha256').update(a + ':' + b).digest('hex');\n}",
          hint: "Hash the single string a + ':' + b.",
          hint2: "return createHash('sha256').update(a + ':' + b).digest('hex');",
          why: "The separator is load-bearing: without it, hashPair('ab', 'c') and hashPair('a', 'bc') would hash the same string 'abc' and collide by construction. Canonical serialization BEFORE hashing — unambiguous joins, sorted keys — is half of using hashes correctly.",
        },
        {
          slug: 'verify-hash',
          fn: 'verifyHash',
          desc: "checks data against an expected sha256 hex digest: `verifyHash('abc', 'ba7816bf...')` → `true` when the digest of the data equals the expected string",
          cases: [
            { args: ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'], expect: true },
            { args: ['abd', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'], expect: false },
            { args: ["abc","ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad2"], expect: false, label: 'another input' },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function verifyHash(data, expectedHex) {\n  // recompute and compare\n}\n",
          sol: "import { createHash } from 'node:crypto';\n\nexport function verifyHash(data, expectedHex) {\n  return createHash('sha256').update(data).digest('hex') === expectedHex;\n}",
          hint: 'There is no "unhash" — verification is always recompute-and-compare.',
          hint2: "return createHash('sha256').update(input).digest('hex') === expectedHex;",
          why: 'This is how download checksums, content-addressed storage, and signature schemes verify: hash what you received, compare to what was promised. One-way-ness is no obstacle because both sides run the hash FORWARD. (For secrets like auth tokens, use crypto.timingSafeEqual instead of === to avoid timing leaks.)',
        },
        {
          slug: 'cache-key',
          fn: 'cacheKey',
          desc: "builds a fixed-length cache key from variable parts: join the parts array with `':'` and sha256-hex the result: `cacheKey(['user', '42'])` → digest of `'user:42'` (`'ea3fd43b...'`)",
          cases: [
            { args: [['user', '42']], expect: 'ea3fd43be1e57d62e163dae19fc740bd6d660eec497235fd0ef859e2bd9fa328' },
            { args: [['a', 'b']], expect: '6783a31eabf68ccc0660f935c0826282bdd2241f3a80a9f2d10d59aea9ebb5d8' },
            { args: [["49","user"]], expect: "3b44eaa16489bba3c7169496699178052fb50f31e63a8aeb9404b9eba62d613d", label: 'another input' },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function cacheKey(parts) {\n  // join, then hash\n}\n",
          sol: "import { createHash } from 'node:crypto';\n\nexport function cacheKey(parts) {\n  return createHash('sha256').update(parts.join(':')).digest('hex');\n}",
          hint: "parts.join(':'), then the usual digest chain.",
          hint2: "return createHash('sha256').update(parts.join(':')).digest('hex');",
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
            { args: ["abc2"], expect: "#4bdd0b", label: 'another input' },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function colorFrom(s) {\n  // your code here\n}\n",
          sol: "import { createHash } from 'node:crypto';\n\nexport function colorFrom(s) {\n  return '#' + createHash('sha256').update(s).digest('hex').slice(0, 6);\n}",
          hint: 'Six hex chars happen to be exactly a CSS color.',
          hint2: "return '#' + createHash('sha256').update(s).digest('hex').slice(0, 6);",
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
          hint2: "return parseInt(createHash('sha256').update(key).digest('hex').slice(0, 8), 16) % n;",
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
          nudge: "Every key goes to exactly one shard, picked by the shard function; group the keys by that number.",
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
          hint2: "return typeof s === 'string' && /^[0-9a-f]{64}$/.test(s); (check whether the prompt allows upper case).",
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
            { args: [["hello2","abc"]], expect: ["87298cc2f31fba73181ea2a9e6ef10dce21ed95e98bdac9c4e1504ea16f486e4","ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"], label: 'another input' },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function hashLines(lines) {\n  // map each line through the digest chain — a FRESH hash per line\n}\n",
          sol: code`
            import { createHash } from 'node:crypto';

            export function hashLines(lines) {
              return lines.map((line) => createHash('sha256').update(line).digest('hex'));
            }
          `,
          hint: 'createHash INSIDE the map — hash objects are single-use.',
          hint2: "return lines.map((l) => createHash('sha256').update(l).digest('hex'));",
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
          nudge: "The id is a prefix plus a zero-padded number; larger numbers keep all their digits.",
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
          hint2: "const out = []; for (let i = 1; i <= count; i++) out.push(makeId(i)); return out; (with the prompt's id format).",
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
          nudge: "Lowercase and trim first, then turn every run of whitespace into a single dash.",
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
          hint2: "/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i (check the variant rule in the prompt).",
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
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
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
      hints: ["crypto.randomUUID() gives a fresh random id on every call; build the token from it as the prompt describes.", 'randomUUID needs no arguments; call it once per value you need.'],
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
        'Returns null',
        'Returns undefined',
        'Throws a SyntaxError — which is why boundary code wraps parse in try/catch',
        'Returns the string unchanged',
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
        "`'{\"c\":1}'` — undefined and functions are silently dropped from objects",
        'It throws',
        "`'{\"a\":\"undefined\",\"c\":1}'`",
      ],
      answer: 1,
      explanation:
        'stringify omits object properties whose values are undefined or functions — silently. (In ARRAYS they become null instead, inconsistently enough to be a favorite interview question.) Round-tripping an object through JSON is therefore lossy: what comes back is only what JSON can say.',
    }),
    quiz({
      slug: 'quiz-spread-precedence',
      prompt: 'In `{ ...defaults, ...fileConfig, ...envConfig }`, a key exists in all three. Whose value wins?',
      options: ['defaults', 'fileConfig', 'envConfig — later spreads overwrite earlier ones', 'It throws on duplicates'],
      answer: 2,
      explanation:
        'Spread applies left to right, each later object overwriting shared keys — so rightmost is highest precedence. The conventional order (defaults, file, env, CLI flags) puts the most deployment-specific source last, and writing it as ONE expression documents the whole policy.',
    }),
    quiz({
      slug: 'quiz-json-types',
      prompt: 'Which of these survives a JSON round-trip (`JSON.parse(JSON.stringify(x))`) unchanged?',
      options: [
        'A Date instance',
        'A Map with entries',
        '`{ list: [1, "two", null], nested: { ok: true } }`',
        'An object with a method',
      ],
      answer: 2,
      explanation:
        'JSON speaks exactly six types: object, array, string, number, boolean, null. Dates come back as ISO strings (stringify calls their toJSON), Maps collapse to {}, and methods vanish. Config files should therefore stick to JSON-native shapes — and anything fancier needs explicit revival code on the way in.',
    }),
    quiz({
      slug: 'quiz-shallow-merge',
      prompt: 'With `defaults = { server: { port: 80, timeout: 30 } }` and `override = { server: { port: 8080 } }`, what is `{ ...defaults, ...override }.server`?',
      options: [
        '`{ port: 8080, timeout: 30 }`',
        '`{ port: 8080 }` — the override REPLACES the whole nested object, and timeout is gone',
        '`{ port: 80, timeout: 30 }`',
        'It throws on nested objects',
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
          hint2: "try { return JSON.parse(text); } catch { return fallback; }",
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
          hint2: "return JSON.stringify(value, null, 2);",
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
          hint: 'One spread expression — order encodes precedence.',
          hint2: "return { ...defaults, ...fileConfig, ...envConfig }; later spreads win.",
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
          hint: 'Accumulate into one fresh object; each assign overwrites shared keys.',
          hint2: "return layers.reduce((acc, layer) => ({ ...acc, ...layer }), {});",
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
          nudge: "Each schema entry says which type a key must become; a value that cannot be converted is reported, not guessed.",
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
          nudge: "Nested keys become dotted paths: { db: { port: 1 } } is { 'db.port': 1 }.",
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
          hint2: "Missing means undefined, null or ''; 0 and false are real values and must pass.",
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
          nudge: "Only keys that already exist in the config may be overridden from the environment.",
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
            { args: [{"port":8084,"debug":false},"APP_2"], expect: {"APP_2PORT":"8084","APP_2DEBUG":"false"}, label: 'another input' },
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
          hint2: "Object.fromEntries(Object.entries(config).map(([k, v]) => [prefix + k.toUpperCase(), String(v)]))",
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
          hint2: "return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null));",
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
          hint2: "return typeof v === 'object' && v !== null && !Array.isArray(v);",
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
          nudge: "Return a new object at every level along the path; untouched branches can be reused.",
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
          nudge: "A key can be added, removed, changed or the same; compare the old and new objects key by key.",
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
          nudge: "A leaf value contributes one dotted path; a nested object contributes the paths inside it.",
          hint: 'Same recursion as flattenConfig; push paths, sort at the end.',
          why: 'The path inventory powers "unknown config key" warnings: list the paths of what the user provided, diff against the schema’s known paths, and typos like server.prot surface at startup instead of being silently ignored — one of the highest-value checks a config loader can do.',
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
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...jsonConfigExtras,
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
  'Streams: Chunks and Backpressure',
  `
## Data that does not fit in one piece

\`readFileSync\` hands you a whole file; a **stream** hands you the same bytes as a sequence of **chunks**. For a 2 GB log file on a 512 MB server, that is the difference between working and crashing — memory use is bounded by the chunk size, not the data size.

This lesson deliberately feeds your code arrays of chunks instead of real files. That is an authoring choice: it keeps every exercise deterministic and fast and puts the focus on the *logic* of streaming — functions over arrays of chunks, and stateful closures that consume data piece by piece — which is exactly the code you plug INTO real streams such as \`fs.createReadStream\`.

### The two hard problems

**1. Chunk boundaries are arbitrary.** The network does not care about your lines:

\`\`\`js
// three chunks:   'INFO start\\nWARN d'   'isk\\nERR'   'OR out of space\\n'
\`\`\`

The line \`'WARN disk'\` is split across two chunks. Any per-line processing must **buffer the partial line** until its ending arrives — the stateful-closure exercises (and the lineSplitter challenge) build exactly that.

**2. Producers can outrun consumers.** A fast disk reading into a slow network write would buffer unboundedly — the memory blow-up streams exist to prevent. The fix is **backpressure**: \`write()\` returns \`false\` when the internal buffer passes its \`highWaterMark\`; the producer pauses until the consumer emits \`'drain'\`. \`readable.pipe(writable)\` (and \`pipeline\`) manage that handshake for you — which is why "just use pipe" is real advice.

### Common mistakes

- Assuming a chunk is a complete line / JSON document / record.
- Ignoring \`write()\`'s return value — works in dev, leaks memory under production load.
- Decoding chunks to text byte-by-byte (splits multi-byte characters — remember concatBytes).
`,
  [
    quiz({
      slug: 'quiz-why-streams',
      prompt: 'Why stream a 2 GB file instead of readFileSync-ing it?',
      options: [
        'Streams read the disk faster',
        'readFileSync holds all 2 GB at once; a stream holds one chunk at a time',
        'readFileSync cannot open files over 1 GB on any platform, so the call would throw',
        'Streams compress the data',
      ],
      answer: 1,
      explanation:
        'The win is bounded memory: chunk-sized usage whether the file is 2 MB or 2 TB — plus processing starts immediately instead of after the full read. Throughput is similar; survival under load is not. The same argument applies to HTTP bodies, database result sets, and anything else that might be big.',
    }),
    quiz({
      slug: 'quiz-backpressure',
      prompt: 'What problem does backpressure solve?',
      options: [
        'Chunks arriving out of order',
        'A fast producer outruns a slow consumer, and the buffer grows without bound',
        'Network packet corruption',
        'Files locked by other processes while the stream is still reading them in chunks',
      ],
      answer: 1,
      explanation:
        'Reading a fast disk into a slow network connection means data arrives faster than it leaves; the difference accumulates in RAM. Backpressure is the flow-control handshake — the producer pauses when the consumer’s buffer is full and resumes when it drains — turning unbounded buffering into a bounded pipeline.',
    }),
    quiz({
      slug: 'quiz-write-false',
      prompt: '`writable.write(chunk)` just returned `false`. What does that mean, and what should a well-behaved producer do?',
      options: [
        'The write failed and must be retried',
        'The chunk was accepted, but the buffer is full: wait for "drain"',
        'The stream is closed',
        'Nothing; the return value is decorative and only kept for backwards compatibility',
      ],
      answer: 1,
      explanation:
        'false is not failure — the chunk IS buffered. It is the please-slow-down signal: keep writing anyway and the buffer grows without limit (the memory leak that only appears under production load). Honor it by pausing until "drain". pipe() does precisely this dance for you.',
    }),
    quiz({
      slug: 'quiz-highwatermark',
      prompt: 'What is `highWaterMark`?',
      options: [
        'The maximum file size a stream can read',
        'The buffer size at which a stream starts signalling backpressure',
        'The number of listeners a stream allows',
        'The number of chunks after which a stream closes itself and emits the end event',
      ],
      answer: 1,
      explanation:
        'It is a tuning knob, not a hard limit — the level at which the stream says "full, please pause" (default 64 KiB for byte streams). Higher values smooth bursty producers at the cost of memory; lower values cap memory at the cost of more pause/resume churn.',
    }),
    quiz({
      slug: 'quiz-chunk-type',
      prompt: 'Without configuration, what does a file read stream emit as chunks?',
      options: [
        'Strings, split at line breaks',
        'Buffers of bytes split at arbitrary points, even mid-character',
        'One string per file',
        'JSON objects',
      ],
      answer: 1,
      explanation:
        'Chunks are byte Buffers cut wherever the read happened to end — no respect for lines, characters, or records. Every structure you want (lines, JSON documents, CSV rows) must be reassembled by buffering across boundaries, which is exactly what the closure exercises in this lesson practice.',
    }),
    quiz({
      slug: 'quiz-pipe',
      prompt: 'What does `readable.pipe(writable)` handle that a manual read-write loop often gets wrong?',
      options: [
        'It compresses the data in transit',
        'Backpressure: it pauses the source until the destination drains',
        'It retries failed chunks',
        'It converts Buffers to strings so that the destination always receives readable text',
      ],
      answer: 1,
      explanation:
        'pipe wires the flow-control handshake correctly: pause on false, resume on drain, end propagation at EOF. (Error handling it does NOT fully solve — streams in the middle of a pipe chain need their own error listeners, which is why stream.pipeline exists and is the modern recommendation.)',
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
          hint2: "const out = []; for (let i = 0; i < s.length; i += size) out.push(s.slice(i, i + size)); return out;",
          why: 'The inverse of consuming a stream is producing one, and tests need producers: this function manufactures "network-like" chunkings of known data so you can verify a consumer handles every split point. Property-style tests literally loop over sizes 1..n with it.',
        },
        {
          slug: 'join-chunks',
          fn: 'joinChunks',
          desc: "reassembles chunks into the full string — the buffer-everything consumer: `joinChunks(['ab', 'cd', 'e'])` → `'abcde'`",
          cases: [
            { args: [['ab', 'cd', 'e']], expect: 'abcde' },
            { args: [[]], expect: '' },
            { args: [["e","cd2","ab"]], expect: "ecd2ab", label: 'another input' },
          ],
          starter: 'export function joinChunks(chunks) {\n  // your code here\n}\n',
          sol: "export function joinChunks(chunks) {\n  return chunks.join('');\n}",
          hint: "join('') — the empty separator.",
          hint2: "return chunks.join('');",
          why: 'Buffering everything and joining once is the degenerate consumer — correct, simple, and exactly what streams exist to AVOID for large data. Knowing when it is fine (bounded, small payloads: an HTTP JSON body) versus a time bomb (user uploads) is the judgment call.',
        },
        {
          slug: 'total-length',
          fn: 'totalLength',
          desc: "sums the lengths of all chunks WITHOUT joining them (no giant intermediate string): `totalLength(['ab', 'cde'])` → `5`",
          cases: [
            { args: [['ab', 'cde']], expect: 5 },
            { args: [[]], expect: 0 },
            { args: [["cde2","ab"]], expect: 6, label: 'another input' },
          ],
          starter: 'export function totalLength(chunks) {\n  // accumulate — do not join\n}\n',
          sol: code`
            export function totalLength(chunks) {
              let total = 0;
              for (const chunk of chunks) {
                total += chunk.length;
              }
              return total;
            }
          `,
          hint: 'A running sum of chunk.length values.',
          hint2: "return chunks.reduce((sum, c) => sum + c.length, 0);",
          why: "`joinChunks(chunks).length` gives the same number while allocating a copy of ALL the data to measure it — the anti-pattern this drill exists to flag. Streaming aggregation (fold chunk-local facts into a running value) computes sizes, counts, and checksums in O(chunk) memory.",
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
          hint2: "let n = 0; for (const c of chunks) for (const ch of c) if (ch === '\\n') n++; return n;",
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
          nudge: "The first line may span several chunks; keep collecting until a chunk contains the newline.",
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
          nudge: "Only the last n characters of the whole stream matter; keep a small tail as chunks arrive.",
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
            { args: [["g","cdef2","ab"]], expect: {"count":3,"totalLength":8,"maxLength":5}, label: 'another input' },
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
          hint2: "let count = 0, totalLength = 0, maxLength = 0; for (const c of chunks) { count++; totalLength += c.length; maxLength = Math.max(maxLength, c.length); }",
          why: 'Multiple aggregates in one pass is the monitoring pattern: chunk counts and max sizes are exactly what you log to diagnose a stream that stalls or balloons. One traversal computing N statistics beats N traversals — and for a true stream there IS only one traversal; the data is gone after it passes.',
        },
        {
          slug: 'drop-empty-chunks',
          fn: 'dropEmptyChunks',
          desc: "filters out empty-string chunks, preserving order — a cleanup transform stages often need (empty chunks are legal but usually noise): `dropEmptyChunks(['a', '', 'b', ''])` → `['a', 'b']`",
          cases: [
            { args: [['a', '', 'b', '']], expect: ['a', 'b'] },
            { args: [['', '']], expect: [] },
            { args: [[]], expect: [] },
          ],
          starter: 'export function dropEmptyChunks(chunks) {\n  // your code here\n}\n',
          sol: "export function dropEmptyChunks(chunks) {\n  return chunks.filter((chunk) => chunk.length > 0);\n}",
          hint: 'A length filter.',
          hint2: "return chunks.filter((c) => c.length > 0);",
          why: 'Trivial code, real reason: empty chunks arise from filters and splitters upstream, and some consumers misbehave on them (a writer might treat "" as EOF-ish, a parser might emit a phantom record). Normalizing the stream between stages keeps each stage’s contract simple.',
        },
        {
          slug: 'average-chunk-size',
          fn: 'averageChunkSize',
          desc: "returns the mean chunk length (0 for no chunks): `averageChunkSize(['ab', 'cdef'])` → `3`",
          cases: [
            { args: [['ab', 'cdef']], expect: 3 },
            { args: [[]], expect: 0 },
            { args: [['abc']], expect: 3 },
          ],
          starter: 'export function averageChunkSize(chunks) {\n  // guard the empty case, then sum / count\n}\n',
          sol: code`
            export function averageChunkSize(chunks) {
              if (chunks.length === 0) return 0;
              let total = 0;
              for (const chunk of chunks) {
                total += chunk.length;
              }
              return total / chunks.length;
            }
          `,
          hint: 'Empty guard first — 0/0 is NaN.',
          hint2: "return chunks.length === 0 ? 0 : total / chunks.length (rounded as the prompt says).",
          why: 'Average chunk size is a diagnostic worth logging: tiny averages mean syscall/overhead-dominated throughput (classic with unbuffered line-by-line writes), huge ones mean latency spikes per chunk. The NaN guard is the same empty-collection discipline as every average you have written.',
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
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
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

// ---------- Lesson: async-node ----------

const asyncNodeLesson = lesson(
  'async-node',
  'Callbacks, Promises, and Scheduling',
  `
## The two async dialects

Node grew up on **error-first callbacks**: the last parameter is a function called as \`cb(error, result)\` — error or \`null\` first, so it cannot be ignored by accident:

\`\`\`js
function fetchUser(id, cb) {
  setTimeout(() => {
    if (id <= 0) cb(new Error('bad id'));
    else cb(null, { id, name: 'user' + id });
  }, 10);
}
\`\`\`

Modern code speaks promises, and the bridge is **promisification** — wrapping the callback so it settles a promise:

\`\`\`js
function fetchUserAsync(id) {
  return new Promise((resolve, reject) => {
    fetchUser(id, (err, user) => {
      if (err) reject(err);
      else resolve(user);
    });
  });
}
\`\`\`

Line by line: the executor runs immediately and calls the callback-style function; when the callback eventually fires, the error branch rejects and the success branch resolves. This is exactly what \`util.promisify\` generates — and you will write the generic version yourself.

### Scheduling

\`\`\`js
console.log('one');
setTimeout(() => console.log('three'), 0);
Promise.resolve().then(() => console.log('two'));
\`\`\`

Synchronous code first, then **microtasks** (promise callbacks), then **macrotasks** (timers) — hence one, two, three, deterministically. And \`await\` on a non-promise value still yields to the microtask queue: \`await\` always pauses at least a tick.

### Common mistakes

- \`cb(result)\` — forgetting the error slot; callers then treat the result as an error.
- Calling the callback twice (once per branch, no \`return\`/\`else\`).
- \`await\`-ing in a loop when the work is independent — serializing what could run in parallel.
`,
  [
    quiz({
      slug: 'quiz-error-first',
      prompt: 'In the Node callback convention, what is the FIRST argument of every callback?',
      options: [
        'The result',
        'The error (or null when the operation succeeded) — the result comes second',
        'The operation name',
        'A status code number',
      ],
      answer: 1,
      explanation:
        'Error-first makes failure impossible to ignore silently: to reach the result you must step past the error slot, and `if (err)` became the most-typed line in Node history. Every promisify wrapper (including the one you will write) is a mechanical translation of this convention: err → reject, result → resolve.',
    }),
    quiz({
      slug: 'quiz-micro-macro',
      prompt: 'What prints?\n```js\nconsole.log("a");\nsetTimeout(() => console.log("c"), 0);\nPromise.resolve().then(() => console.log("b"));\n```',
      options: ['a b c', 'a c b', 'b a c', 'The order is unpredictable'],
      answer: 0,
      explanation:
        'Synchronous code runs to completion first (a). Then the microtask queue drains — promise callbacks (b). Only then does the event loop take a macrotask — the timer, even at 0ms (c). This priority is specified, deterministic, and the reason a flood of promise callbacks can starve timers.',
    }),
    quiz({
      slug: 'quiz-promisify',
      prompt: 'What does promisifying `fetchUser(id, cb)` produce?',
      options: [
        'A faster version of fetchUser',
        'A function returning a Promise of the callback\'s result or error',
        'A synchronous version of fetchUser that blocks until the callback has been called',
        'A version that retries on failure',
      ],
      answer: 1,
      explanation:
        'Promisification is adaptation, not reimplementation: the same underlying operation, re-expressed so await/try-catch replace nested callbacks. The mapping is fixed — cb(err) → rejection, cb(null, value) → resolution — which is why one generic wrapper (util.promisify, or yours) handles every conforming API.',
    }),
    quiz({
      slug: 'quiz-all-rejects',
      prompt: 'Three promises run under `Promise.all`; the second rejects after 10ms while the others would resolve at 50ms. What does the `Promise.all` do?',
      options: [
        'Waits for all three, then resolves with two values and one error',
        'Rejects at about 10 ms with the first rejection',
        'Resolves with undefined in the failed slot and keeps the other two values in order',
        'Retries the failed promise',
      ],
      answer: 1,
      explanation:
        'all is fail-fast: the first rejection settles it immediately — and note the OTHER operations are not cancelled; they continue and their outcomes vanish. When you need every outcome regardless of failures, that is Promise.allSettled — whose lite version you will build in this lesson.',
    }),
    quiz({
      slug: 'quiz-sequential-await',
      prompt: 'Each of 3 independent fetches takes ~100ms. Compare `for (const u of urls) { await fetchOne(u); }` with `await Promise.all(urls.map(fetchOne))`.',
      options: [
        'Both take ~100ms',
        'Both take ~300ms',
        'The loop takes about 300 ms; Promise.all takes about 100 ms',
        'Promise.all is slower, because of the overhead of creating every promise at once',
      ],
      answer: 2,
      explanation:
        'await in a loop creates a dependency the problem never had: request 2 starts only after request 1 finishes. Mapping to promises FIRST launches everything, and one await collects. The judgment call: parallel is right for independent work, sequential is right when order matters or a rate limit applies — and bounded concurrency (the challenge) is the professional middle.',
    }),
    outputEx({
      slug: 'output-event-loop',
      code: code`
        console.log('start');
        setTimeout(() => console.log('timer'), 0);
        Promise.resolve().then(() => console.log('micro 1')).then(() => console.log('micro 2'));
        console.log('end');
      `,
      difficulty: 2,
      hints: ['Sync first, then ALL queued microtasks (including chained ones), then the timer.'],
      explanation:
        "Synchronous statements run first: start, end. Then the microtask queue drains COMPLETELY — including the chained then, which was queued by the first: micro 1, micro 2. Only with the microtask queue empty does the event loop run the timer macrotask. Chained promise callbacks never let a timer cut in line.",
    }),
    ...variants(
      [
        {
          slug: 'async-sum',
          fn: 'asyncSum',
          desc: 'is an `async function` returning the sum of two numbers — the point is the wrapper: calling it returns a PROMISE of the sum, not the sum',
          cases: [
            { args: [2, 3], expect: 5, await: true },
            { args: [0, 0], expect: 0, await: true },
            { args: [-1, 1], expect: 0, await: true },
          ],
          difficulty: 1,
          starter: 'export async function asyncSum(a, b) {\n  // just return the sum — async does the wrapping\n}\n',
          sol: 'export async function asyncSum(a, b) {\n  return a + b;\n}',
          hint: 'Returning a plain value from an async function resolves the promise with it.',
          why: 'An async function ALWAYS returns a promise — return 5 becomes a promise resolving to 5, and a throw becomes a rejection. That uniformity is the contract callers rely on: they can await any async function without asking whether it happened to be synchronous inside.',
        },
        {
          slug: 'delayed-double',
          fn: 'delayedDouble',
          desc: 'resolves to `n * 2` after a ~10ms setTimeout — a promise you construct yourself around a timer: `new Promise((resolve) => setTimeout(() => resolve(n * 2), 10))`',
          cases: [
            { args: [21], expect: 42, await: true },
            { args: [0], expect: 0, await: true },
            { args: [25], expect: 50, label: 'another input', await: true },
          ],
          difficulty: 2,
          starter: 'export function delayedDouble(n) {\n  // wrap setTimeout in a Promise\n}\n',
          sol: code`
            export function delayedDouble(n) {
              return new Promise((resolve) => {
                setTimeout(() => resolve(n * 2), 10);
              });
            }
          `,
          hint: 'The executor schedules the timer; the timer callback resolves.',
          hint2: "return new Promise((resolve) => setTimeout(() => resolve(n * 2), ms));",
          why: 'setTimeout predates promises and speaks callbacks — this is manual promisification of the simplest possible async source. Note the structure: new Promise wraps the SCHEDULING, resolve happens inside the eventual callback. Everything in this lesson elaborates this one shape.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.difficulty,
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'delay',
      title: 'delay',
      prompt:
        'Export `delay(ms)` returning a promise that resolves (with no value) after `ms` milliseconds — the awaitable sleep: `await delay(30)` pauses ~30ms.',
      difficulty: 2,
      starter: 'export function delay(ms) {\n  // your code here\n}\n',
      solution: code`
        export function delay(ms) {
          return new Promise((resolve) => {
            setTimeout(resolve, ms);
          });
        }
      `,
      tests: [
        { name: 'waits at least roughly the requested time', code: "assert.equal(typeof mod.delay, 'function', 'export delay'); const t0 = Date.now(); await mod.delay(30); assert.ok(Date.now() - t0 >= 25, 'should wait ~30ms');" },
        { name: 'resolves with undefined', code: 'assert.equal(await mod.delay(5), undefined);' },
        { name: 'returns a promise', code: "assert.equal(typeof mod.delay(1).then, 'function');" },
      ],
      hints: ['Pass resolve ITSELF as the setTimeout callback — no wrapper arrow needed.'],
      explanation:
        'The most-written utility in async JavaScript (and since Node 16, built in as timers/promises setTimeout). Note the test asserts >= 25, not === 30: timers guarantee "no EARLIER than", never exactness — asserting a lower bound with slack is the honest way to test timing. Passing resolve directly as the callback works because setTimeout calls it with no meaningful arguments.',
    }),
    codeEx({
      slug: 'delay-value',
      title: 'delayValue',
      prompt:
        "Export `delayValue(value, ms)` — a promise resolving to `value` after `ms` milliseconds. The building block for simulating slow APIs in tests: `await delayValue('hi', 10)` → `'hi'` (after ~10ms).",
      difficulty: 2,
      starter: 'export function delayValue(value, ms) {\n  // your code here\n}\n',
      solution: code`
        export function delayValue(value, ms) {
          return new Promise((resolve) => {
            setTimeout(() => resolve(value), ms);
          });
        }
      `,
      tests: [
        { name: 'resolves to the value', code: "assert.equal(typeof mod.delayValue, 'function', 'export delayValue'); assert.equal(await mod.delayValue('hi', 10), 'hi');" },
        { name: 'preserves object identity', code: 'const obj = { a: 1 }; assert.strictEqual(await mod.delayValue(obj, 5), obj);' },
        { name: 'actually waits', code: 'const t0 = Date.now(); await mod.delayValue(1, 30); assert.ok(Date.now() - t0 >= 25);' },
      ],
      hints: ['Like delay, but the timer callback resolves WITH the value.'],
      explanation:
        'delay carries no value; delayValue carries one — together they fake any slow operation, which is how the rest of this lesson tests timeout logic, racing, and concurrency without a network. The identity test is a nicety worth knowing: resolution passes the value through untouched, no cloning.',
    }),
    codeEx({
      slug: 'fetch-user-both',
      title: 'Callback and promise, both sides',
      prompt: code`
        Export BOTH dialects of the same fake operation:
        - \`fetchUser(id, cb)\` — callback style, ASYNC (wrap the callback invocation in \`setTimeout(..., 5)\`), error-first: for \`id <= 0\` call \`cb(new Error('bad id'))\`; otherwise \`cb(null, { id, name: 'user' + id })\`. Never call the callback twice.
        - \`fetchUserAsync(id)\` — a promise wrapper around \`fetchUser\`: resolves with the user, rejects with the error.
      `,
      difficulty: 2,
      starter: code`
        export function fetchUser(id, cb) {
          // setTimeout, then error-first dispatch
        }

        export function fetchUserAsync(id) {
          // new Promise wrapping a fetchUser call
        }
      `,
      solution: code`
        export function fetchUser(id, cb) {
          setTimeout(() => {
            if (id <= 0) {
              cb(new Error('bad id'));
            } else {
              cb(null, { id, name: 'user' + id });
            }
          }, 5);
        }

        export function fetchUserAsync(id) {
          return new Promise((resolve, reject) => {
            fetchUser(id, (err, user) => {
              if (err) reject(err);
              else resolve(user);
            });
          });
        }
      `,
      tests: [
        { name: 'callback success is error-first', code: "assert.equal(typeof mod.fetchUser, 'function', 'export fetchUser'); const result = await new Promise((res) => mod.fetchUser(2, (err, user) => res({ err, user }))); assert.equal(result.err, null); assert.deepStrictEqual(result.user, { id: 2, name: 'user2' });" },
        { name: 'callback failure puts the Error first', code: 'const result = await new Promise((res) => mod.fetchUser(-1, (err, user) => res({ err, user }))); assert.ok(result.err instanceof Error); assert.equal(result.user, undefined);' },
        { name: 'promise wrapper resolves', code: "assert.deepStrictEqual(await mod.fetchUserAsync(3), { id: 3, name: 'user3' });" },
        { name: 'promise wrapper rejects', code: "await assert.rejects(() => mod.fetchUserAsync(0), { message: 'bad id' });" },
        { name: 'callback is async (not called synchronously)', code: 'let called = false; mod.fetchUser(1, () => { called = true; }); assert.equal(called, false, "callback must not run synchronously"); await new Promise((res) => setTimeout(res, 20));' },
      ],
      hints: [
        'The if/else in fetchUser guarantees exactly one callback invocation.',
        'The wrapper is mechanical: err → reject, value → resolve.',
        'The setTimeout matters: an API that is SOMETIMES sync and sometimes async is a bug factory (zalgo) — always defer.',
      ],
      explanation:
        'Writing both halves teaches each dialect’s discipline. Callback side: error-first argument order, exactly-one-invocation (the if/else), and ALWAYS asynchronous — the last test enforces that, because APIs that call back synchronously on some paths and asynchronously on others ("releasing zalgo") make caller code unreasonable. Promise side: the wrapper is four mechanical lines, which is the point — it is so mechanical that util.promisify generates it, as you do next.',
    }),
    codeEx({
      slug: 'promisify',
      title: 'promisify',
      prompt:
        'Export `promisify(fn)` — the generic adapter: given ANY error-first callback-style function `fn(...args, cb)`, return a new function `(...args) => Promise` that calls `fn` with the args plus a callback, rejecting on error and resolving with the result. (This is your own `util.promisify`.)',
      difficulty: 2,
      starter: code`
        export function promisify(fn) {
          return (...args) => {
            // new Promise; call fn(...args, (err, value) => ...)
          };
        }
      `,
      solution: code`
        export function promisify(fn) {
          return (...args) =>
            new Promise((resolve, reject) => {
              fn(...args, (err, value) => {
                if (err) reject(err);
                else resolve(value);
              });
            });
        }
      `,
      tests: [
        { name: 'resolves with the callback result', code: "assert.equal(typeof mod.promisify, 'function', 'export promisify'); const add = (a, b, cb) => setTimeout(() => cb(null, a + b), 5); const addAsync = mod.promisify(add); assert.equal(await addAsync(2, 3), 5);" },
        { name: 'rejects with the callback error', code: "const fail = (cb) => setTimeout(() => cb(new Error('nope')), 5); await assert.rejects(() => mod.promisify(fail)(), { message: 'nope' });" },
        { name: 'works with zero extra args', code: "const now = (cb) => cb(null, 'ok'); assert.equal(await mod.promisify(now)(), 'ok');" },
        { name: 'passes multiple args through in order', code: "const join = (a, b, c, cb) => cb(null, a + '-' + b + '-' + c); assert.equal(await mod.promisify(join)('x', 'y', 'z'), 'x-y-z');" },
      ],
      hints: [
        'Rest args collect the caller’s arguments; spread them into fn with YOUR callback appended last.',
        'The appended callback is the fetchUserAsync wrapper, generalized.',
      ],
      explanation:
        'A higher-order function over the calling convention itself: rest-collect the arguments, append your own error-first callback, translate its two outcomes into the promise’s two outcomes. Every callback API in the ecosystem converts through these ten lines — which is literally what util.promisify is, minus special cases for multi-value callbacks. Writing it once makes both async dialects, and the bridge between them, transparent.',
    }),
    codeEx({
      slug: 'with-timeout',
      title: 'withTimeout',
      prompt:
        "Export `withTimeout(promise, ms)` — returns a promise that settles with the original's outcome if it settles within `ms` milliseconds, and otherwise rejects with `new Error('timeout')`. Use `Promise.race` against a timer promise.",
      difficulty: 2,
      starter: code`
        export function withTimeout(promise, ms) {
          // race the promise against a rejecting timer
        }
      `,
      solution: code`
        export function withTimeout(promise, ms) {
          const timer = new Promise((_resolve, reject) => {
            setTimeout(() => reject(new Error('timeout')), ms);
          });
          return Promise.race([promise, timer]);
        }
      `,
      tests: [
        { name: 'fast promise wins', code: "assert.equal(typeof mod.withTimeout, 'function', 'export withTimeout'); const fast = new Promise((res) => setTimeout(() => res('done'), 10)); assert.equal(await mod.withTimeout(fast, 50), 'done');" },
        { name: 'slow promise times out', code: "const slow = new Promise((res) => setTimeout(() => res('late'), 60)); await assert.rejects(() => mod.withTimeout(slow, 15), { message: 'timeout' });" },
        { name: 'original rejection passes through', code: "const failing = Promise.reject(new Error('original')); await assert.rejects(() => mod.withTimeout(failing, 50), { message: 'original' });" },
      ],
      hints: [
        'Promise.race settles with whichever input settles FIRST.',
        'The timer promise only ever rejects — its resolve parameter goes unused.',
      ],
      explanation:
        'race turns a timeout into composition: two promises, first settlement wins. Two honest caveats that make this interview-grade knowledge: the LOSING operation is not cancelled (JavaScript promises cannot be cancelled from outside — the slow fetch completes and its result is dropped), and in long-lived servers you would also clearTimeout the timer on the fast path so it does not hold the event loop open. Wrapping every external call in withTimeout is basic production hygiene.',
    }),
    codeEx({
      slug: 'timeout-fallback',
      title: 'timeoutFallback',
      prompt:
        "Export `timeoutFallback(promise, ms, fallback)` — the graceful-degradation variant: settle with the promise's value if it resolves within `ms`, otherwise RESOLVE with `fallback` (never reject on timeout). A rejection from the original promise before the deadline still rejects.",
      difficulty: 2,
      starter: code`
        export function timeoutFallback(promise, ms, fallback) {
          // race against a timer that RESOLVES with the fallback
        }
      `,
      solution: code`
        export function timeoutFallback(promise, ms, fallback) {
          const timer = new Promise((resolve) => {
            setTimeout(() => resolve(fallback), ms);
          });
          return Promise.race([promise, timer]);
        }
      `,
      tests: [
        { name: 'fast value wins', code: "assert.equal(typeof mod.timeoutFallback, 'function', 'export timeoutFallback'); const fast = new Promise((res) => setTimeout(() => res('real'), 10)); assert.equal(await mod.timeoutFallback(fast, 50, 'cached'), 'real');" },
        { name: 'timeout yields the fallback instead of an error', code: "const slow = new Promise((res) => setTimeout(() => res('late'), 60)); assert.equal(await mod.timeoutFallback(slow, 15, 'cached'), 'cached');" },
        { name: 'early rejection still propagates', code: "const failing = new Promise((_res, rej) => setTimeout(() => rej(new Error('boom')), 5)); await assert.rejects(() => mod.timeoutFallback(failing, 50, 'cached'), { message: 'boom' });" },
      ],
      hints: ['One character of difference from withTimeout: the timer resolves instead of rejecting.', "return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(fallback), ms))]);"],
      explanation:
        'Same race, opposite policy: withTimeout says "slow is an error", timeoutFallback says "slow means serve the cached/default value" — recommendation carousels and dashboards degrade this way instead of erroring. That a one-line change flips the failure semantics is the argument for naming these wrappers well: the call site reads as policy.',
    }),
    codeEx({
      slug: 'all-settled-lite',
      title: 'allSettledLite',
      prompt:
        "Export `allSettledLite(promises)` — every outcome, no fail-fast: resolves (never rejects) with an array, in input order, of `{ ok: true, value }` for fulfilled promises and `{ ok: false, error }` (error = the rejection's `.message`) for rejected ones. Build it from `Promise.all` over per-promise `.then/.catch` wrappers — do not call `Promise.allSettled`.",
      difficulty: 2,
      starter: code`
        export function allSettledLite(promises) {
          // wrap EACH promise so it always resolves, then Promise.all the wrappers
        }
      `,
      solution: code`
        export function allSettledLite(promises) {
          return Promise.all(
            promises.map((p) =>
              Promise.resolve(p)
                .then((value) => ({ ok: true, value }))
                .catch((err) => ({ ok: false, error: err.message }))
            )
          );
        }
      `,
      tests: [
        { name: 'mixed outcomes, input order', code: "assert.equal(typeof mod.allSettledLite, 'function', 'export allSettledLite'); const out = await mod.allSettledLite([Promise.resolve(1), Promise.reject(new Error('bad')), Promise.resolve(3)]); assert.deepStrictEqual(out, [{ ok: true, value: 1 }, { ok: false, error: 'bad' }, { ok: true, value: 3 }]);" },
        { name: 'never rejects even when everything fails', code: "const out = await mod.allSettledLite([Promise.reject(new Error('a')), Promise.reject(new Error('b'))]); assert.deepStrictEqual(out, [{ ok: false, error: 'a' }, { ok: false, error: 'b' }]);" },
        { name: 'empty input', code: 'assert.deepStrictEqual(await mod.allSettledLite([]), []);' },
        { name: 'slower promises keep their slots', code: "const slow = new Promise((res) => setTimeout(() => res('slow'), 30)); const out = await mod.allSettledLite([slow, Promise.resolve('fast')]); assert.deepStrictEqual(out, [{ ok: true, value: 'slow' }, { ok: true, value: 'fast' }]);" },
      ],
      hints: [
        'A promise with a .catch attached CANNOT reject — that is what defuses Promise.all’s fail-fast.',
        'map first, Promise.all second; all preserves input order regardless of settle order.',
      ],
      explanation:
        'The trick is neutralizing each promise BEFORE all sees it: `.catch` converts every rejection into a resolved result-object, so Promise.all faces only fulfillments and its fail-fast never triggers. The result type is your old friend the Result union — batch operations produce exactly the array summarizeResults consumed back in the TypeScript course. Order preservation (test 4) comes from Promise.all slotting results by INPUT position, not completion time.',
    }),
    codeEx({
      slug: 'retry',
      title: 'retry',
      prompt:
        "Export `retry(fn, attempts)` — call the async function `fn` up to `attempts` times, returning the first success; if every attempt fails, throw the LAST error. `fn` is called with no arguments. One attempt means no retrying at all.",
      difficulty: 2,
      starter: code`
        export async function retry(fn, attempts) {
          // loop: try/await/return — catch, remember, continue
        }
      `,
      solution: code`
        export async function retry(fn, attempts) {
          let lastError;
          for (let i = 0; i < attempts; i++) {
            try {
              return await fn();
            } catch (err) {
              lastError = err;
            }
          }
          throw lastError;
        }
      `,
      tests: [
        { name: 'succeeds after transient failures', code: "assert.equal(typeof mod.retry, 'function', 'export retry'); let calls = 0; const flaky = async () => { calls++; if (calls < 3) throw new Error('transient'); return 'ok'; }; assert.equal(await mod.retry(flaky, 5), 'ok'); assert.equal(calls, 3);" },
        { name: 'throws the last error when exhausted', code: "let n = 0; const alwaysFail = async () => { n++; throw new Error('fail ' + n); }; await assert.rejects(() => mod.retry(alwaysFail, 3), { message: 'fail 3' }); assert.equal(n, 3);" },
        { name: 'immediate success calls fn once', code: "let calls = 0; const good = async () => { calls++; return 42; }; assert.equal(await mod.retry(good, 5), 42); assert.equal(calls, 1);" },
      ],
      hints: [
        'return await fn() inside try exits the loop on first success.',
        'The await inside try is REQUIRED: without it the rejection escapes the catch.',
      ],
      explanation:
        'The hint hides the deep lesson: `return fn()` inside try/catch does NOT catch the rejection — the promise leaves the function before failing. `return await fn()` forces settlement inside the try, making the catch reachable. (This is the one place "redundant await" is load-bearing.) Production retry adds backoff delays and an is-retryable predicate — a 400 should never be retried, a 503 should — but this loop is the skeleton of every network client’s resilience layer.',
    }),
    codeEx({
      slug: 'map-series',
      title: 'mapSeries',
      prompt:
        'Export `mapSeries(items, fn)` — sequential async map: await `fn(item, index)` for each item IN ORDER (never two in flight at once), collecting results. The sequential-by-design version of `Promise.all(items.map(fn))`.',
      difficulty: 2,
      starter: code`
        export async function mapSeries(items, fn) {
          // a plain for...of with await — that is the point
        }
      `,
      solution: code`
        export async function mapSeries(items, fn) {
          const results = [];
          for (let i = 0; i < items.length; i++) {
            results.push(await fn(items[i], i));
          }
          return results;
        }
      `,
      tests: [
        { name: 'maps with results in order', code: "assert.equal(typeof mod.mapSeries, 'function', 'export mapSeries'); const out = await mod.mapSeries([1, 2, 3], async (n) => n * 10); assert.deepStrictEqual(out, [10, 20, 30]);" },
        { name: 'strictly one at a time', code: "const log = []; await mod.mapSeries([1, 2], async (n) => { log.push('start' + n); await new Promise((res) => setTimeout(res, 10)); log.push('end' + n); }); assert.deepStrictEqual(log, ['start1', 'end1', 'start2', 'end2']);" },
        { name: 'receives the index', code: 'const out = await mod.mapSeries([5, 5], async (n, i) => n + i); assert.deepStrictEqual(out, [5, 6]);' },
        { name: 'empty input', code: 'assert.deepStrictEqual(await mod.mapSeries([], async () => 1), []);' },
      ],
      hints: ['An ordinary loop with await IS the implementation — item 2 starts only after item 1 settles.', "const out = []; for (const item of items) out.push(await fn(item)); return out;"],
      explanation:
        'The quiz called await-in-a-loop a mistake for independent work; this exercise is the other side: when calls MUST be ordered (migrations, rate-limited APIs, operations where each step feeds the next), the "mistake" is the correct tool, chosen on purpose and named. The interleaving test (start1, end1, start2, end2) is the proof of sequentiality — a parallel version would show both starts first.',
    }),
    codeEx({
      slug: 'race-first',
      title: 'raceFirst',
      prompt:
        "Export `raceFirst(promises)` returning the value of whichever promise RESOLVES first (`Promise.race` wrapped). With fakes from delayValue: racing a 40ms 'slow' against a 10ms 'fast' yields 'fast'.",
      difficulty: 2,
      starter: 'export function raceFirst(promises) {\n  // your code here\n}\n',
      solution: 'export function raceFirst(promises) {\n  return Promise.race(promises);\n}',
      tests: [
        { name: 'fastest value wins', code: "assert.equal(typeof mod.raceFirst, 'function', 'export raceFirst'); const slow = new Promise((res) => setTimeout(() => res('slow'), 40)); const fast = new Promise((res) => setTimeout(() => res('fast'), 10)); assert.equal(await mod.raceFirst([slow, fast]), 'fast');" },
        { name: 'works with an already-resolved promise', code: "const pending = new Promise(() => {}); assert.equal(await mod.raceFirst([pending, Promise.resolve('instant')]), 'instant');" },
        { name: 'the winner can sit anywhere in the array', code: "const after = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms)); assert.equal(await mod.raceFirst([after(40, 'a'), after(5, 'b'), after(20, 'c')]), 'b');" },
      ],
      hints: ["The first promise to settle decides the result, whether it is the first in the array or not.", 'Promise.race, directly.'],
      explanation:
        'race generalizes beyond timeouts: query two replicas and take the faster answer, try cache and database together, offer a cancel signal as one of the contestants. The second test sneaks in a useful fact — a never-settling promise (new Promise(() => {})) is harmless in a race, which is exactly how "optional" contestants are modeled.',
    }),
    ...asyncNodeExtras,
    codeEx({
      slug: 'map-concurrency-challenge',
      title: 'Challenge: mapWithConcurrency',
      prompt: code`
        Export \`mapWithConcurrency(items, fn, limit)\` — async map with AT MOST \`limit\` calls of \`fn(item, index)\` in flight at once. Results in input order; all items processed. This is the professional middle ground between mapSeries (limit 1) and Promise.all (unbounded).

        The classic implementation: a shared index counter plus \`limit\` worker loops, each grabbing the next unclaimed index until none remain, all awaited with Promise.all.
      `,
      difficulty: 3,
      starter: code`
        export async function mapWithConcurrency(items, fn, limit) {
          // shared next-index counter + limit workers + Promise.all
        }
      `,
      solution: code`
        export async function mapWithConcurrency(items, fn, limit) {
          const results = new Array(items.length);
          let next = 0;
          const workerCount = Math.min(limit, items.length);
          const workers = [];
          for (let w = 0; w < workerCount; w++) {
            workers.push(
              (async () => {
                while (next < items.length) {
                  const i = next;
                  next++;
                  results[i] = await fn(items[i], i);
                }
              })()
            );
          }
          await Promise.all(workers);
          return results;
        }
      `,
      tests: [
        { name: 'maps everything, results in input order', code: "assert.equal(typeof mod.mapWithConcurrency, 'function', 'export mapWithConcurrency'); const out = await mod.mapWithConcurrency([1, 2, 3, 4, 5], async (n) => { await new Promise((res) => setTimeout(res, 5)); return n * 2; }, 2); assert.deepStrictEqual(out, [2, 4, 6, 8, 10]);" },
        {
          name: 'never exceeds the limit',
          code: "let active = 0; let maxActive = 0; await mod.mapWithConcurrency([1, 2, 3, 4, 5, 6], async () => { active++; maxActive = Math.max(maxActive, active); await new Promise((res) => setTimeout(res, 15)); active--; }, 2); assert.ok(maxActive <= 2, 'max in flight was ' + maxActive);",
        },
        {
          name: 'actually runs in parallel up to the limit',
          code: "let active = 0; let maxActive = 0; await mod.mapWithConcurrency([1, 2, 3, 4], async () => { active++; maxActive = Math.max(maxActive, active); await new Promise((res) => setTimeout(res, 20)); active--; }, 2); assert.equal(maxActive, 2, 'should reach 2 concurrent');",
        },
        { name: 'limit larger than input', code: 'const out = await mod.mapWithConcurrency([1, 2], async (n) => n + 1, 10); assert.deepStrictEqual(out, [2, 3]);' },
        { name: 'limit 1 behaves like mapSeries', code: "const log = []; await mod.mapWithConcurrency([1, 2], async (n) => { log.push('s' + n); await new Promise((res) => setTimeout(res, 5)); log.push('e' + n); }, 1); assert.deepStrictEqual(log, ['s1', 'e1', 's2', 'e2']);" },
        { name: 'index is passed through', code: 'const out = await mod.mapWithConcurrency([10, 10], async (n, i) => n + i, 2); assert.deepStrictEqual(out, [10, 11]);' },
      ],
      hints: [
        'Each worker is an async IIFE looping: claim an index, await the work, write results[i].',
        'Claiming (read + increment of next) has NO await between the read and increment, so single-threaded JS makes it race-free.',
        'Writing into a pre-sized results array by index keeps input order regardless of completion order.',
      ],
      explanation:
        'The worker-pool is THE concurrency-limiting pattern (this course’s own validator runs one to grade exercises). Three ideas make it work: workers self-schedule by claiming indexes from a shared counter — safe without locks because the claim happens synchronously between awaits; writing results[i] by claimed index makes completion order irrelevant to output order; and Math.min(limit, items.length) avoids idle workers. The two active-count tests pin BOTH directions — never above the limit, but actually reaching it — because a sequential implementation would pass the first and fail the second. Unbounded Promise.all against a real API is a self-inflicted denial of service; this function is how batch jobs behave like good citizens.',
    }),
  ]
);

export default module_('node-patterns', 'Node Patterns', [
  cryptoLesson,
  jsonConfigLesson,
  streamsLesson,
  asyncNodeLesson,
]);
