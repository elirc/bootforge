import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, estimateEx, code } from '../_lib.mjs';
import { t, has, ref, S, sha256hex, scryptHex, encodeScrypt, explainBack, SALT1, SALT2, SALT3 } from './_auth.mjs';
import { scryptSync } from 'node:crypto';

const M = 'password-storage';
const IMP = "import { scryptSync, timingSafeEqual } from 'node:crypto';";

// ---------- build-time expected values ----------
const REC_A = encodeScrypt('correct horse', SALT1, 1024);
const REC_B = encodeScrypt('hunter2-hunter2', SALT2, 2048);
const REC_C = encodeScrypt('pässwörd', SALT3, 1024, 8, 2);
// N = 2 is the smallest legal cost (a power of two above 1): it must still verify.
const REC_N2 = encodeScrypt('tiny-cost', SALT2, 2);

const b64np = (buf) => buf.toString('base64').replace(/=+$/, '');
function phcRef(password, saltHex, ln, r, p) {
  const salt = Buffer.from(saltHex, 'hex');
  const hash = scryptSync(password, salt, 32, { N: 2 ** ln, r, p });
  return `$scrypt$ln=${ln},r=${r},p=${p}$${b64np(salt)}$${b64np(hash)}`;
}
const PHC_A = phcRef('open sesame', SALT1, 10, 8, 1);
const PHC_B = phcRef('tr0ub4dor&3', SALT2, 11, 8, 1);

// ---------- Lesson 1: scrypt basics ----------

const scryptBasics = lesson('scrypt-basics', 'Hashing passwords with scrypt', `
## Where this course starts

A fast hash such as SHA-256 is the wrong tool for passwords: a GPU can try billions of SHA-256 guesses per second against a leaked table, salt or no salt. This module builds the real thing. Every flow that follows (sessions, remember-me, reset links, OAuth, TOTP) assumes passwords are stored with a **slow, memory-hard key derivation function**. Node ships one: \`scrypt\`.

## How scrypt works

\`scryptSync(password, salt, keylen, { N, r, p })\` returns \`keylen\` bytes derived from the password.

- **N** is the cost. It must be a power of two. Doubling N doubles both the time and the memory for every guess.
- **r** is the block size (memory per step). **p** is parallelism. Typical production values are \`N = 2**17, r = 8, p = 1\`.
- **salt** is 16 random bytes per user, from \`randomBytes(16)\`.

Memory-hardness is the point. A GPU can run billions of SHA-256 guesses per second, but every scrypt guess needs about \`128 * N * r\` bytes of RAM, so cracking at scale gets expensive.

## Storing a self-describing record

A stored hash must carry everything needed to verify it later: algorithm, parameters, salt, and hash. In this course a record looks like this:

\`\`\`text
scrypt$1024$8$1$0102...0f10$9c4e...a1
\`\`\`

The exercises use \`N = 1024\` so tests run in milliseconds. The code is identical at production cost.

### Worked example: verifying a password

\`\`\`js
import { scryptSync, timingSafeEqual } from 'node:crypto';

function verify(password, record) {
  const [alg, N, r, p, saltHex, hashHex] = record.split('$');
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length,
    { N: Number(N), r: Number(r), p: Number(p) });
  return timingSafeEqual(actual, expected);
}
\`\`\`

Line by line: split the record into its six fields. Turn the stored hash back into bytes so its length tells us \`keylen\`. Re-derive using the **stored** salt and parameters, never the current defaults. Finally compare the two buffers in constant time, so response timing does not reveal how many leading bytes matched.

### Common mistakes

- Passing the salt as \`Buffer.from(saltHex)\` without \`'hex'\`. That hashes the hex *text* as UTF-8, and nothing ever verifies.
- Verifying with today's parameters instead of the record's, which breaks every old record the day you raise N.
- Calling \`timingSafeEqual\` on buffers of different lengths. It throws a \`RangeError\`, so check lengths (or parse safely) first.
- Comparing with \`===\` on hex strings. It returns at the first mismatch, which leaks timing.
`, [
  quiz({
    slug: 'quiz-cost-parameter',
    prompt: 'New password records are now made with scrypt `N = 2^17` instead of `2^16`. An attacker steals a table of these **new** records. What changed for them?',
    options: [
      'Every guess needs about twice the time and memory, so cracking costs double',
      'Nothing: N only slows down your own login server, never an attacker offline',
      'The salt is now twice as long, so their precomputed rainbow tables stop matching',
      'The records can now be reversed with the old N, so they can decrypt the passwords',
    ],
    answer: 0,
    hints: ['N is the work factor for every single guess.'],
    skills: ['authentication'],
    explanation: 'N scales both CPU work and RAM linearly. The defender pays that cost once per login. The attacker pays it for every guess across millions of candidates, which is why the parameter exists.',
  }),
  flashcard({
    slug: 'card-timing-safe-equal',
    front: 'What must be true of the two arguments to `crypto.timingSafeEqual(a, b)`?',
    back: 'Both must be Buffers (or typed arrays) of the **same byte length**. Unequal lengths throw `RangeError` instead of returning `false`.',
    explanation: 'Because of that throw, verification code parses the record and derives a key of the stored length, so the lengths always match before the comparison runs.',
    skills: ['authentication'],
  }),
  stepsEx({
    slug: 'worked-record-design',
    title: 'Designing a password record',
    prompt: 'Goal: decide what a stored password record must contain so you can verify it years from now.',
    tier: 'core',
    steps: [
      { text: 'Start with the naive version: store only `scryptSync(pw, salt, 32).toString("hex")`.',
        question: 'What is missing that verification will need?', options: ['The salt and the parameters used', 'A copy of the password, encrypted with a server key', "Only the user's email address"], answer: 0 },
      { text: 'Verification re-derives the key, so it needs the exact salt and the exact N, r, p. Store them next to the hash: `scrypt$1024$8$1$<salt>$<hash>`. The salt is not a secret; its job is uniqueness.',
        question: 'Next year you raise N to 2048 for new users. How should verification pick N for an old record?', options: ['Use the N stored in that record, whatever the default is now', 'Use the new default, 2048, for every record', 'Try 2048 first, then fall back to 1024'], answer: 0 },
      { text: 'Each record says how it was made, so old and new records verify side by side. Adding the algorithm name as the first field also lets you migrate to another algorithm later without guessing.',
        question: 'How many bytes should the derived key be when verifying?', options: ['The length of the stored hash', 'Always 64 bytes, the largest key scrypt allows', 'As many bytes as the password has in UTF-8'], answer: 0 },
      { text: 'Final rule: **the record is self-describing**. Parse algorithm, N, r, p, salt, and hash; derive `hash.length` bytes with those values; compare in constant time.' },
    ],
    hints: ['Verification has to repeat the exact computation that produced the hash.'],
    explanation: 'A self-describing record decouples stored data from current settings. That is what lets you raise cost factors or change algorithms without a flag day.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'derive-key-hex',
    title: 'Derive a key with scrypt',
    difficulty: 1,
    prompt: 'Export `deriveKeyHex(password, saltHex, N)` that returns a 32-byte scrypt key as lowercase hex, using `r = 8` and `p = 1`. The salt arrives as hex and must be decoded to bytes first.',
    fn: 'deriveKeyHex',
    cases: [
      { args: ['correct horse', SALT1, 1024], expect: scryptHex('correct horse', SALT1, 1024) },
      { args: ['correct horse', SALT2, 1024], expect: scryptHex('correct horse', SALT2, 1024) },
      { args: ['correct horse', SALT1, 2048], expect: scryptHex('correct horse', SALT1, 2048) },
    ],
    starter: S('deriveKeyHex(password, saltHex, N)', "import { scryptSync } from 'node:crypto';"),
    solution: code`
      import { scryptSync } from 'node:crypto';

      export function deriveKeyHex(password, saltHex, N) {
        const salt = Buffer.from(saltHex, 'hex');
        return scryptSync(password, salt, 32, { N, r: 8, p: 1 }).toString('hex');
      }
    `,
    hints: ['`Buffer.from(saltHex, "hex")` turns hex text into bytes.', 'The options object is the fourth argument: `{ N, r: 8, p: 1 }`.'],
    explanation: 'The three cases change one input each: salt, then N. Every change produces an unrelated key, which is exactly why the salt and N must be stored with the hash.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'hash-password-record',
    title: 'Build the stored record',
    prompt: 'Export `hashPassword(password, saltHex)` that returns `scrypt$1024$8$1$<saltHex>$<hashHex>`, where the hash is a 32-byte scrypt key (N=1024, r=8, p=1). (Real code gets the salt from `randomBytes(16)`; a fixed salt keeps this exercise deterministic.)',
    fn: 'hashPassword',
    cases: [
      { args: ['correct horse', SALT1], expect: encodeScrypt('correct horse', SALT1) },
      { args: ['correct horse', SALT2], expect: encodeScrypt('correct horse', SALT2) },
      { args: ['pässwörd', SALT3], expect: encodeScrypt('pässwörd', SALT3) },
    ],
    starter: S('hashPassword(password, saltHex)', "import { scryptSync } from 'node:crypto';"),
    solution: code`
      import { scryptSync } from 'node:crypto';

      export function hashPassword(password, saltHex) {
        const N = 1024, r = 8, p = 1;
        const hash = scryptSync(password, Buffer.from(saltHex, 'hex'), 32, { N, r, p }).toString('hex');
        return ['scrypt', N, r, p, saltHex, hash].join('$');
      }
    `,
    hints: ['Derive the key first, then join the six fields with `$`.'],
    explanation: 'Joining an array avoids fiddly string concatenation. The non-ASCII case shows that scrypt hashes the UTF-8 bytes of the string, so the same password must always be encoded the same way.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'parse-record',
    title: 'Parse a record safely',
    prompt: 'Export `parseHash(record)` that returns `{ N, r, p, salt, hash }` (numbers for N, r, p; hex strings for salt and hash) or `null` when the record is malformed. Malformed means any of: not exactly 6 `$`-separated fields; first field not `scrypt`; N, r, or p not a positive integer written in digits; N not a power of two greater than 1; salt or hash not non-empty, even-length, lowercase hex.',
    fn: 'parseHash',
    cases: [
      { args: ['scrypt$1024$8$1$0a0b$c0ffee00'], expect: { N: 1024, r: 8, p: 1, salt: '0a0b', hash: 'c0ffee00' } },
      { args: ['bcrypt$1024$8$1$0a0b$c0ffee00'], expect: null },
      { args: ['scrypt$1000$8$1$0a0b$c0ffee00'], expect: null },
      { args: ['scrypt$1024$8$1$0a0b'], expect: null },
      { args: ['scrypt$1024$8$x$0a0b$c0ffee00'], expect: null },
      { args: ['scrypt$1024$8$1$0a0$c0ffee00'], expect: null },
      { args: ['scrypt$1024$8$1$0a0b$'], expect: null },
      { args: ['scrypt$2$1$1$ab$cd'], expect: { N: 2, r: 1, p: 1, salt: 'ab', hash: 'cd' } },
      { args: ['scrypt$1$8$1$0a0b$c0ffee00'], expect: null },
    ],
    starter: S('parseHash(record)'),
    solution: code`
      const HEX = /^(?:[0-9a-f]{2})+$/;
      const INT = /^[1-9]\\d*$/;

      export function parseHash(record) {
        const parts = String(record).split('$');
        if (parts.length !== 6 || parts[0] !== 'scrypt') return null;
        const [, n, r, p, salt, hash] = parts;
        if (![n, r, p].every((x) => INT.test(x))) return null;
        const N = Number(n);
        if (N < 2 || (N & (N - 1)) !== 0) return null;
        if (!HEX.test(salt) || !HEX.test(hash)) return null;
        return { N, r: Number(r), p: Number(p), salt, hash };
      }
    `,
    hints: ['Check the field count and algorithm name before anything else.', 'A power of two has exactly one bit set: `(N & (N - 1)) === 0`.', '`/^(?:[0-9a-f]{2})+$/` matches non-empty, even-length hex.'],
    explanation: 'Parsing defensively means verification code never feeds garbage into scrypt or `timingSafeEqual`. Treat a malformed record as "does not verify" rather than crashing the login endpoint.',
    skills: ['authentication', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-verify',
    title: 'Assemble verifyPassword',
    prompt: 'Arrange the lines into `verifyPassword(password, record)`. Assume `parseHash` from the previous exercise is in scope.',
    lines: [
      'function verifyPassword(password, record) {',
      '  const parsed = parseHash(record);',
      '  if (!parsed) return false;',
      "  const expected = Buffer.from(parsed.hash, 'hex');",
      "  const actual = scryptSync(password, Buffer.from(parsed.salt, 'hex'), expected.length, parsed);",
      '  return timingSafeEqual(actual, expected);',
      '}',
    ],
    distractors: ['  return actual.toString("hex") === parsed.hash;'],
    hints: ['You need the expected length before you can derive.', 'Which comparison does not leak timing?'],
    explanation: 'The expected hash is decoded first so its length becomes keylen; `parsed` happens to carry `N`, `r`, and `p`, so it works as the options object. The `===` distractor short-circuits at the first different character.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'verify-password',
    title: 'Verify a password',
    prompt: 'Export `verifyPassword(password, record)` returning `true` only when the password matches a `scrypt$N$r$p$salt$hash` record. Use the parameters and hash length stored in the record, compare with `timingSafeEqual`, and return `false` (never throw) for malformed records.',
    fn: 'verifyPassword',
    cases: [
      { args: ['correct horse', REC_A], expect: true },
      { args: ['correct horsE', REC_A], expect: false },
      { args: ['hunter2-hunter2', REC_B], expect: true },
      { args: ['pässwörd', REC_C], expect: true },
      { args: ['passwörd', REC_C], expect: false },
      { args: ['correct horse', 'scrypt$1024$8$1$zz$00'], expect: false },
      { args: ['correct horse', 'plaintext'], expect: false },
      { args: ['tiny-cost', REC_N2], expect: true },
      { args: ['correct horse', REC_A.replace('scrypt$1024$', 'scrypt$1000$')], expect: false },
    ],
    starter: S('verifyPassword(password, record)', IMP),
    solution: code`
      import { scryptSync, timingSafeEqual } from 'node:crypto';

      export function verifyPassword(password, record) {
        const parts = String(record).split('$');
        if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
        const [, n, r, p, saltHex, hashHex] = parts;
        if (!/^(?:[0-9a-f]{2})+$/.test(saltHex) || !/^(?:[0-9a-f]{2})+$/.test(hashHex)) return false;
        const N = Number(n);
        if (!Number.isInteger(N) || N < 2 || (N & (N - 1)) !== 0) return false;
        const expected = Buffer.from(hashHex, 'hex');
        const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length, { N, r: Number(r), p: Number(p) });
        return timingSafeEqual(actual, expected);
      }
    `,
    hints: ['Record B was made with N=2048 and record C with p=2. Read them from the record.', 'Derive exactly `expected.length` bytes so `timingSafeEqual` never throws.'],
    explanation: 'Verification re-runs the original recipe from the record and compares in constant time. The mixed cases prove that records with different parameters coexist, which is what makes later upgrades possible.',
    skills: ['authentication'],
  }),
  spotEx({
    slug: 'spot-salt-encoding',
    title: 'Nothing verifies',
    prompt: 'After deploying this verifier, **every** login fails, even with the correct password, for records like `scrypt$1024$8$1$0102...$9c4e...`. Click the buggy line.',
    code: code`
      function verifyPassword(password, record) {
        const [alg, N, r, p, saltHex, hashHex] = record.split('$');
        if (alg !== 'scrypt') return false;
        const salt = Buffer.from(saltHex);
        const expected = Buffer.from(hashHex, 'hex');
        const actual = scryptSync(password, salt, expected.length, { N: +N, r: +r, p: +p });
        return timingSafeEqual(actual, expected);
      }`,
    bugLines: [4],
    hints: ['Compare how the salt and the hash are decoded.'],
    explanation: 'Line 4 omits the `"hex"` encoding, so the salt becomes the UTF-8 bytes of the hex text: 32 bytes of characters instead of 16 real bytes. The derived key differs from the stored one for every password.',
    skills: ['debugging', 'authentication'],
  }),
  fillEx({
    slug: 'fill-scrypt-call',
    title: 'Complete the scrypt call',
    prompt: 'Complete the hashing call so it derives a 32-byte key at production cost (N = 2^17, r = 8, p = 1) with a fresh 16-byte salt.',
    template: "const salt = randomBytes(___);\nconst key = scryptSync(password, salt, 32, { N: ___, r: 8, p: 1, maxmem: 256 * 1024 * 1024 });",
    blanks: [['16'], ['2 ** 17', '2**17', '131072', '1 << 17']],
    hints: ['2^17 can be written with the `**` operator.'],
    explanation: 'Sixteen random bytes is the usual salt size. At N = 2^17 and r = 8 scrypt needs about 128 MB, above Node\'s 32 MB default `maxmem`, which is why production code raises `maxmem`.',
    skills: ['authentication'],
  }),
  codeEx({
    slug: 'password-hasher',
    title: 'Challenge: a configurable password hasher',
    difficulty: 3,
    prompt:
      'Export `createPasswordHasher({ N, r, p, keylen = 32, randomSalt })`. `randomSalt()` returns a Buffer (tests inject a deterministic one). Return an object with:\n\n' +
      '- `hash(password)`: throw a `TypeError` if `password` is not a non-empty string; otherwise return `scrypt$N$r$p$<saltHex>$<hashHex>` using the configured parameters, a new salt from `randomSalt()`, and `keylen` bytes.\n' +
      '- `verify(password, record)`: return a boolean. Use the **record\'s** parameters and hash length (records made by an older configuration must still verify). Return `false` for non-string passwords and malformed records. Compare with `timingSafeEqual`.',
    starter: S('createPasswordHasher({ N, r, p, keylen = 32, randomSalt })', IMP),
    solution: code`
      import { scryptSync, timingSafeEqual } from 'node:crypto';

      const HEX = /^(?:[0-9a-f]{2})+$/;

      function parse(record) {
        const parts = String(record).split('$');
        if (parts.length !== 6 || parts[0] !== 'scrypt') return null;
        const [n, r, p] = parts.slice(1, 4).map(Number);
        if (![n, r, p].every((x) => Number.isInteger(x) && x > 0)) return null;
        if (n < 2 || (n & (n - 1)) !== 0) return null;
        if (!HEX.test(parts[4]) || !HEX.test(parts[5])) return null;
        return { N: n, r, p, salt: Buffer.from(parts[4], 'hex'), hash: Buffer.from(parts[5], 'hex') };
      }

      export function createPasswordHasher({ N, r, p, keylen = 32, randomSalt }) {
        return {
          hash(password) {
            if (typeof password !== 'string' || password === '') throw new TypeError('password must be a non-empty string');
            const salt = randomSalt();
            const key = scryptSync(password, salt, keylen, { N, r, p });
            return ['scrypt', N, r, p, salt.toString('hex'), key.toString('hex')].join('$');
          },
          verify(password, record) {
            if (typeof password !== 'string') return false;
            const rec = parse(record);
            if (!rec) return false;
            const key = scryptSync(password, rec.salt, rec.hash.length, { N: rec.N, r: rec.r, p: rec.p });
            return timingSafeEqual(key, rec.hash);
          },
        };
      }
    `,
    tests: [
      t('hash builds a record with a fresh salt each time', `${has('createPasswordHasher')}
        let n = 1; const randomSalt = () => Buffer.alloc(16, n++);
        const h = mod.createPasswordHasher({ N: 1024, r: 8, p: 1, randomSalt });
        const a = h.hash('correct horse');
        assert.equal(a, ${JSON.stringify(encodeScrypt('correct horse', '01'.repeat(16)))});
        const b = h.hash('correct horse');
        assert.equal(b, ${JSON.stringify(encodeScrypt('correct horse', '02'.repeat(16)))});
        assert.notEqual(a, b, 'two hashes of one password must differ');`),
      t("verify honors each record's own parameters", `${has('createPasswordHasher')}
        const h = mod.createPasswordHasher({ N: 2048, r: 8, p: 1, keylen: 64, randomSalt: () => Buffer.alloc(16, 7) });
        assert.equal(h.verify('correct horse', ${JSON.stringify(REC_A)}), true, 'old N=1024 record');
        assert.equal(h.verify('pässwörd', ${JSON.stringify(REC_C)}), true, 'p=2 record');
        const rec = h.hash('new user pw');
        assert.equal(rec.split('$')[5].length, 128, 'keylen 64 means 128 hex chars');
        assert.equal(h.verify('new user pw', rec), true);
        assert.equal(h.verify('new user pW', rec), false);`),
      t('bad input is rejected without crashing', `${has('createPasswordHasher')}
        const h = mod.createPasswordHasher({ N: 1024, r: 8, p: 1, randomSalt: () => Buffer.alloc(16, 1) });
        assert.throws(() => h.hash(''), TypeError);
        assert.throws(() => h.hash(42), TypeError);
        assert.equal(h.verify(undefined, ${JSON.stringify(REC_A)}), false);
        for (const bad of ['', 'scrypt$1000$8$1$00$00', 'scrypt$1024$8$1$xyz$00', 'md5$1$1$1$00$00', 'scrypt$1024$8$1$0102$', ${JSON.stringify(REC_A.replace('$8$1$', '$8$0$'))}])
          assert.equal(h.verify('correct horse', bad), false, 'malformed: ' + bad);
        assert.equal(h.verify('tiny-cost', ${JSON.stringify(REC_N2)}), true, 'N = 2 is the smallest legal cost');`),
    ],
    hints: ['Write a private `parse(record)` that returns null on anything suspicious.', 'In `verify`, derive `rec.hash.length` bytes with the record\'s N, r, p, never the configured ones.'],
    explanation: 'The hasher writes with the current configuration but reads with whatever each record says. That split is what lets you raise N or keylen at any time while every existing user keeps logging in.',
    skills: ['authentication', 'closures'],
  }),
  codeEx({
    slug: 'verify-phc',
    title: 'Verify a PHC-format record',
    reviewOf: ref(M, 'scrypt-basics', 'password-hasher'),
    prompt:
      'Another service stores scrypt hashes in the common **PHC string format**: `$scrypt$ln=10,r=8,p=1$<salt>$<hash>`, where `ln` is log2(N), and salt and hash are standard base64 **without** `=` padding.\n\n' +
      'Export `verifyPhc(password, phc)` returning a boolean. Decode the parameters (in any order inside the middle field), derive `hash.length` bytes, compare with `timingSafeEqual`. Return `false` for anything malformed: wrong prefix, missing parameter, empty salt or hash.',
    starter: S('verifyPhc(password, phc)', IMP),
    solution: code`
      import { scryptSync, timingSafeEqual } from 'node:crypto';

      export function verifyPhc(password, phc) {
        const parts = String(phc).split('$');
        if (parts.length !== 5 || parts[0] !== '' || parts[1] !== 'scrypt') return false;
        const params = Object.fromEntries(parts[2].split(',').map((kv) => kv.split('=')));
        const ln = Number(params.ln), r = Number(params.r), p = Number(params.p);
        if (![ln, r, p].every((x) => Number.isInteger(x) && x > 0)) return false;
        if (!parts[3] || !parts[4]) return false;
        const salt = Buffer.from(parts[3], 'base64');
        const expected = Buffer.from(parts[4], 'base64');
        if (!salt.length || !expected.length) return false;
        const actual = scryptSync(password, salt, expected.length, { N: 2 ** ln, r, p });
        return timingSafeEqual(actual, expected);
      }
    `,
    tests: [
      t('verifies records with different costs', `${has('verifyPhc')}
        assert.equal(mod.verifyPhc('open sesame', ${JSON.stringify(PHC_A)}), true);
        assert.equal(mod.verifyPhc('open sesamE', ${JSON.stringify(PHC_A)}), false);
        assert.equal(mod.verifyPhc('tr0ub4dor&3', ${JSON.stringify(PHC_B)}), true);`),
      t('parameter order does not matter', `${has('verifyPhc')}
        const reordered = ${JSON.stringify(PHC_A)}.replace('ln=10,r=8,p=1', 'p=1,ln=10,r=8');
        assert.equal(mod.verifyPhc('open sesame', reordered), true);`),
      t('malformed strings return false', `${has('verifyPhc')}
        const good = ${JSON.stringify(PHC_A)};
        for (const bad of [good.slice(1), good.replace('$scrypt$', '$argon2id$'), good.replace('ln=10,', ''), good.replace(/\\$[^$]*$/, '$'), 'nonsense', good.replace('p=1', 'p=0')])
          assert.equal(mod.verifyPhc('open sesame', bad), false, 'malformed: ' + bad);`),
    ],
    hints: ['Splitting on `$` gives an empty first field because the string starts with `$`.', '`Buffer.from(text, "base64")` accepts unpadded input; N is `2 ** ln`.'],
    explanation: 'Only the record syntax changed; the verification recipe did not: decode parameters and salt from the record, derive the stored length, compare in constant time. PHC strings are what libraries such as argon2 and passlib emit, so parsing one is a realistic migration task.',
    skills: ['authentication'],
  }),
  estimateEx({
    slug: 'est-scrypt-memory',
    title: 'Memory per guess',
    prompt: 'scrypt needs about `128 × N × r` bytes of RAM per derivation. At the production setting `N = 2^17, r = 8`, **estimate the memory one password guess needs, in megabytes.**',
    unit: 'MB',
    answer: 134,
    tolerance: { rel: 0.1 },
    chain: '- 2^17 = 131,072\n- 128 × 131,072 × 8 = 134,217,728 bytes\n- ÷ 1,000,000 ≈ 134 MB (exactly 128 MiB)',
    decides: 'Why Node needs `maxmem` raised above its 32 MB default, and why a GPU with 24 GB can run only about 180 guesses at once instead of millions.',
    hints: ['2^17 is 131,072. Multiply by 128, then by r.'],
    skills: ['authentication'],
  }),
  explainBack({
    slug: 'explain-self-describing-record',
    title: 'Explain it: the self-describing record',
    prompt: 'explain why a stored scrypt record carries its salt and its N, r, p next to the hash, and why verification compares with `timingSafeEqual` instead of `===`.',
    points: [
      ['recompute', 'Verification re-runs scrypt, so it needs the exact salt and parameters that made this record (old records keep their own N).'],
      ['constant-time', '`===` stops at the first differing character, which leaks timing; `timingSafeEqual` takes the same time for any mismatch.'],
    ],
    answer: 'Verifying means re-deriving the key with the same salt, N, r and p, so the record must carry them; that also lets old records keep verifying after you raise N. The comparison uses timingSafeEqual because === returns at the first mismatch and leaks how much matched.',
    explanation: 'Self-describing records decouple stored data from today\'s settings, which is what makes cost upgrades possible. Constant-time comparison closes the timing side channel on the final byte check.',
  }),
]);

// ---------- Lesson 2: upgrades and policy ----------

const CURRENT = { N: 2048, r: 8, p: 1 };
const legacyRec = (pw, salt) => `sha256$${salt}$${sha256hex(salt + pw)}`;
const LEG_A = legacyRec('letmein-please', 'pepperless');
const wrapRef = (legacy, saltHex) => {
  const [, salt, digest] = legacy.split('$');
  return ['scrypt-sha256', 1024, 8, 1, salt, saltHex, scryptHex(digest, saltHex, 1024)].join('$');
};

const upgradesPolicy = lesson('upgrades-policy', 'Rehashing, upgrades, and password policy', `
## Hashes age

The N that was expensive five years ago is cheap today. Because records are self-describing, you can raise the cost for **new** hashes at any time. Old records keep verifying with their own parameters. But how do old records get upgraded?

You only ever see a user's plaintext password at one moment: **a successful login**. That is when you rehash:

1. Verify against the stored record (old parameters).
2. If it verifies and the record is weaker than current policy, hash the same password with current parameters and save it.

For a database full of *legacy* fast hashes (say \`sha256(salt + password)\`), waiting for logins leaves inactive users exposed for years. The fix is **wrapping**: run scrypt over the existing digest right now, \`scrypt(sha256(salt + pw))\`, and mark the record so verification applies both steps.

## Password policy that helps

Current guidance (NIST SP 800-63B) is short:

- Require a **minimum length** (this course uses 12) and allow long passwords (at least 64 characters).
- **No composition rules** ("one symbol, one digit"). They produce \`Password1!\` and annoy everyone.
- **Block known-breached** and context-specific passwords, such as the username or the site name.
- Normalize Unicode (\`password.normalize('NFKC')\`) so the same visible password always hashes the same way, and count length in code points, not UTF-16 units.

A **pepper** is a server-side secret mixed in with HMAC before scrypt. It lives in config, not in the database, so a leaked database alone cannot be cracked.

### Worked example: needsRehash

\`\`\`js
function needsRehash(record, current) {
  const [alg, N, r, p] = record.split('$');
  if (alg !== 'scrypt') return true;
  return Number(N) < current.N || Number(r) < current.r || Number(p) < current.p;
}
\`\`\`

Any record that is not plain scrypt gets upgraded. Each numeric field is compared as a **number**; comparing the strings \`'1024' < '512'\` would be true, because strings compare character by character.

### Common mistakes

- Rehashing *before* verifying, which lets a wrong password overwrite the real one.
- Comparing parameters as strings.
- Silently truncating long passwords. Users then get "any password starting with these 72 characters works."
- Enforcing composition rules instead of checking a breached list.
`, [
  quiz({
    slug: 'quiz-when-rehash',
    prompt: 'You raised N from 1024 to 2048. When can your app rehash an existing user\'s password with the new N?',
    options: [
      'Right after a successful login, the one time the server holds the plaintext',
      'In a nightly batch job that re-derives every stored hash with the new N value',
      'On any authenticated request, using the session to re-derive the hash',
      'Never: old records must be deleted, and their users asked to sign up again',
    ],
    answer: 0,
    hints: ['scrypt is one-way. What input does rehashing need?'],
    skills: ['authentication'],
    explanation: 'Rehashing needs the password itself, and the server only holds it briefly during a login. A batch job cannot rehash; it can only *wrap* the old hash, a different technique covered later in this lesson.',
  }),
  flashcard({
    slug: 'card-composition-rules',
    front: 'What does NIST SP 800-63B say about composition rules like "must contain a digit and a symbol"?',
    back: 'Do not impose them. Require a minimum length, allow long passwords, and reject passwords found in breach lists or derived from context (username, site name).',
    explanation: 'Composition rules push people toward predictable patterns such as `Summer2026!`. Length plus a breached-list check blocks far more real attacks.',
    skills: ['authentication'],
  }),
  outputEx({
    slug: 'output-normalize',
    title: 'Two ways to write café',
    code: code`
      const composed = 'caf\\u00e9';
      const decomposed = 'cafe\\u0301';
      console.log(composed === decomposed);
      console.log(composed.length, decomposed.length);
      console.log(composed.normalize('NFKC') === decomposed.normalize('NFKC'));`,
    hints: ['`\\u0301` is a combining accent that attaches to the previous letter.'],
    explanation: 'Both strings look identical, but one uses a precomposed é and the other uses e plus a combining accent, so they differ in length and bytes. A phone keyboard and a desktop can produce different forms. Normalizing before hashing makes both log in.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'needs-rehash',
    title: 'Does this record need an upgrade?',
    prompt: 'Export `needsRehash(record, current)` where `current` is `{ N, r, p }`. Return `true` if the record does not start with `scrypt$`, or if any of its N, r, or p is lower than current policy (compare numbers, not strings). Otherwise return `false`.',
    fn: 'needsRehash',
    cases: [
      { args: ['scrypt$1024$8$1$00$00', CURRENT], expect: true },
      { args: ['scrypt$2048$8$1$00$00', CURRENT], expect: false },
      { args: ['scrypt$4096$8$1$00$00', CURRENT], expect: false },
      { args: ['scrypt$16384$4$1$00$00', CURRENT], expect: true },
      { args: ['scrypt$512$8$1$00$00', { N: 1024, r: 8, p: 1 }], expect: true },
      { args: [LEG_A, CURRENT], expect: true },
      { args: ['scrypt$2048$8$2$00$00', CURRENT], expect: false },
    ],
    starter: S('needsRehash(record, current)'),
    solution: code`
      export function needsRehash(record, current) {
        const [alg, n, r, p] = String(record).split('$');
        if (alg !== 'scrypt') return true;
        return Number(n) < current.N || Number(r) < current.r || Number(p) < current.p;
      }
    `,
    hints: ['Destructure the first four fields from `split("$")`.', 'Convert each field with `Number()` before comparing.'],
    explanation: 'A record is upgraded if it is the wrong algorithm or weaker on any axis. The 16384/r=4 case shows why every parameter is checked: a big N does not excuse a smaller r.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'password-policy',
    title: 'Check a new password',
    prompt:
      'Export `checkPassword(password, { minLength, maxLength, breached, context })` returning an array of problem codes in this order (empty if fine):\n\n' +
      "- `'too-short'` / `'too-long'`: length counted in **code points** after `normalize('NFKC')`;\n" +
      "- `'breached'`: the normalized password, lower-cased, appears in the `breached` array (entries are lower-case);\n" +
      "- `'contains-context'`: the lower-cased password contains any `context` string (lower-cased) that is at least 3 characters long.\n\n" +
      'Composition (digits, symbols) is never checked.',
    fn: 'checkPassword',
    cases: [
      { args: ['correct horse battery', { minLength: 12, maxLength: 64, breached: ['password123456'], context: ['ana', 'bootforge'] }], expect: [] },
      { args: ['short', { minLength: 12, maxLength: 64, breached: [], context: [] }], expect: ['too-short'] },
      { args: ['Password123456', { minLength: 12, maxLength: 64, breached: ['password123456'], context: [] }], expect: ['breached'] },
      { args: ['ilovebootforge!', { minLength: 12, maxLength: 64, breached: [], context: ['BootForge', 'ana'] }], expect: ['contains-context'] },
      { args: ['😀😀😀😀😀😀😀😀😀😀😀', { minLength: 12, maxLength: 64, breached: [], context: [] }], expect: ['too-short'] },
      { args: ['x'.repeat(70), { minLength: 12, maxLength: 64, breached: [], context: ['al'] }], expect: ['too-long'] },
      { args: ['al-is-my-name-1', { minLength: 12, maxLength: 64, breached: [], context: ['al'] }], expect: [] },
      { args: ['ana', { minLength: 12, maxLength: 64, breached: ['ana'], context: ['ana'] }], expect: ['too-short', 'breached', 'contains-context'] },
      { args: ['twelve-chars', { minLength: 12, maxLength: 12, breached: [], context: [] }], expect: [] },
    ],
    starter: S('checkPassword(password, { minLength, maxLength, breached, context })'),
    solution: code`
      export function checkPassword(password, { minLength, maxLength, breached, context }) {
        const normalized = password.normalize('NFKC');
        const length = [...normalized].length;
        const lower = normalized.toLowerCase();
        const problems = [];
        if (length < minLength) problems.push('too-short');
        if (length > maxLength) problems.push('too-long');
        if (breached.includes(lower)) problems.push('breached');
        if (context.some((c) => c.length >= 3 && lower.includes(c.toLowerCase()))) problems.push('contains-context');
        return problems;
      }
    `,
    hints: ['`[...str].length` counts code points; an emoji is one code point but two UTF-16 units.', 'Skip context strings shorter than 3 characters, or "al" would block half of all passwords.'],
    explanation: 'Eleven emoji have `.length` 22 but only 11 code points, so counting UTF-16 units would wrongly accept them. The checks follow NIST: length, breach list, and context, with no composition rules.',
    skills: ['authentication', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-login-upgrade',
    title: 'Upgrading a hash at login',
    prompt: 'Goal: a login function that transparently upgrades weak records. The store maps email to record; policy is N = 2048.',
    tier: 'core',
    steps: [
      { text: 'Ana logs in. Her record is `scrypt$1024$...`. First step: look up the record and verify the password **with the record\'s own N = 1024**.',
        question: 'Verification succeeds. What should happen before returning success?', options: ['Check needsRehash(record, policy)', 'Delete the old record and ask Ana to reset her password', 'Rehash with N = 1024 again so the salt is fresh'], answer: 0 },
      { text: '`needsRehash` says yes (1024 < 2048). We still hold the plaintext from this request, so we derive a new record with N = 2048 and a fresh salt, and save it.',
        question: 'Ben logs in with the WRONG password and also has an N = 1024 record. What happens to his record?', options: ['Nothing: a failed login never writes to the password store', 'It is upgraded to N = 2048 using the password he typed', 'It is deleted, so the next attempt has to reset'], answer: 0 },
      { text: 'Order matters: **verify first, then upgrade**. Upgrading on a failed attempt would replace Ben\'s real password with whatever an attacker typed.',
        question: 'Should the upgrade failing (say the DB write throws) make the login fail?', options: ['No: log them in; the upgrade retries next login', 'Yes: refuse the login until the database write succeeds', 'Yes, and also lock the account for an hour'], answer: 0 },
      { text: 'Final shape:\n\n```js\nif (!verify(pw, rec)) return { ok: false };\nif (needsRehash(rec, policy)) {\n  try { store.set(email, hash(pw)); } catch { /* retry next login */ }\n}\nreturn { ok: true };\n```' },
    ],
    hints: ['A write should only happen after the password is proven.'],
    explanation: 'Login-time upgrades are opportunistic: correct passwords trigger them, wrong ones never write, and a failed upgrade is not a failed login. Over time active users migrate to current parameters for free.',
    skills: ['authentication'],
  }),
  codeEx({
    slug: 'login-and-upgrade',
    title: 'Login with transparent upgrade',
    prompt:
      'Export `loginAndUpgrade(store, email, password, deps)` where `store` is a `Map` from email to record and `deps` is `{ verify(password, record), needsRehash(record), hash(password) }`.\n\n' +
      '- Unknown email or failed verification: return `{ ok: false }` and do not write.\n' +
      "- Success: if `deps.needsRehash(record)`, store `deps.hash(password)` and return `{ ok: true, upgraded: true }`; otherwise `{ ok: true, upgraded: false }`.\n" +
      '- If storing the new hash throws, still return `{ ok: true, upgraded: false }`.',
    starter: S('loginAndUpgrade(store, email, password, deps)'),
    solution: code`
      export function loginAndUpgrade(store, email, password, deps) {
        const record = store.get(email);
        if (record === undefined || !deps.verify(password, record)) return { ok: false };
        if (!deps.needsRehash(record)) return { ok: true, upgraded: false };
        try {
          store.set(email, deps.hash(password));
          return { ok: true, upgraded: true };
        } catch {
          return { ok: true, upgraded: false };
        }
      }
    `,
    tests: [
      t('upgrades weak records on success', `${has('loginAndUpgrade')}
        const store = new Map([['ana@x.com', 'weak:secret'], ['ben@x.com', 'strong:pw']]);
        const deps = { verify: (pw, rec) => rec.endsWith(':' + pw), needsRehash: (rec) => rec.startsWith('weak'), hash: (pw) => 'strong:' + pw };
        assert.deepStrictEqual(mod.loginAndUpgrade(store, 'ana@x.com', 'secret', deps), { ok: true, upgraded: true });
        assert.equal(store.get('ana@x.com'), 'strong:secret');
        assert.deepStrictEqual(mod.loginAndUpgrade(store, 'ben@x.com', 'pw', deps), { ok: true, upgraded: false });`),
      t('failures never write', `${has('loginAndUpgrade')}
        const store = new Map([['ana@x.com', 'weak:secret']]);
        let writes = 0; const real = store.set.bind(store); store.set = (k, v) => { writes++; return real(k, v); };
        const deps = { verify: (pw, rec) => rec.endsWith(':' + pw), needsRehash: () => true, hash: (pw) => 'strong:' + pw };
        assert.deepStrictEqual(mod.loginAndUpgrade(store, 'ana@x.com', 'guess', deps), { ok: false });
        assert.deepStrictEqual(mod.loginAndUpgrade(store, 'nobody@x.com', 'secret', deps), { ok: false });
        assert.equal(writes, 0);
        assert.equal(store.get('ana@x.com'), 'weak:secret');`),
      t('a wrong password on an up-to-date record still fails', `${has('loginAndUpgrade')}
        const store = new Map([['ben@x.com', 'strong:pw']]);
        const deps = { verify: (pw, rec) => rec.endsWith(':' + pw), needsRehash: (rec) => rec.startsWith('weak'), hash: (pw) => 'strong:' + pw };
        assert.deepStrictEqual(mod.loginAndUpgrade(store, 'ben@x.com', 'guess', deps), { ok: false }, 'verify before asking whether to rehash');`),
      t('a failed upgrade does not fail the login', `${has('loginAndUpgrade')}
        const store = new Map([['ana@x.com', 'weak:secret']]);
        store.set = () => { throw new Error('db down'); };
        const deps = { verify: (pw, rec) => rec.endsWith(':' + pw), needsRehash: () => true, hash: (pw) => 'strong:' + pw };
        assert.deepStrictEqual(mod.loginAndUpgrade(store, 'ana@x.com', 'secret', deps), { ok: true, upgraded: false });`),
    ],
    hints: ['Return early on the two failure cases.', 'Wrap only the store write in try/catch.'],
    explanation: 'The function writes only after verification succeeds, so a wrong password can never replace the real hash. Treating the upgrade as best-effort keeps a database hiccup from locking users out.',
    skills: ['authentication', 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-pepper',
    title: 'Pepper, then scrypt',
    prompt: 'Arrange the lines into `hashWithPepper(password, saltHex, pepper)`: HMAC the normalized password with the pepper, then scrypt the HMAC hex digest.',
    lines: [
      'function hashWithPepper(password, saltHex, pepper) {',
      "  const normalized = password.normalize('NFKC');",
      "  const peppered = createHmac('sha256', pepper).update(normalized).digest('hex');",
      "  const key = scryptSync(peppered, Buffer.from(saltHex, 'hex'), 32, { N: 1024, r: 8, p: 1 });",
      "  return ['scrypt', 1024, 8, 1, saltHex, key.toString('hex')].join('$');",
      '}',
    ],
    distractors: ["  const peppered = password + pepper;"],
    hints: ['Normalize before anything touches the password bytes.', 'A pepper should be mixed in with a keyed hash, not concatenation.'],
    explanation: 'Normalizing first makes the input canonical, the HMAC binds it to the server secret, and scrypt supplies the slow, salted step. Plain concatenation works mechanically but HMAC is the standard keyed construction and keeps the input a fixed length.',
    skills: ['authentication'],
  }),
  spotEx({
    slug: 'spot-rehash-before-verify',
    title: 'The vanishing password',
    prompt: 'Users report that after **one** failed login attempt, their real password stops working, and the mistyped one works instead. Click the buggy line.',
    code: code`
      function login(store, email, password) {
        const record = store.get(email);
        if (!record) return false;
        if (needsRehash(record)) store.set(email, hash(password));
        const ok = verify(password, store.get(email));
        return ok;
      }`,
    bugLines: [4],
    hints: ['What runs before the password is checked?'],
    explanation: 'Line 4 rehashes whatever password was typed before verifying it, so a typo replaces the stored record and then verifies against itself. The upgrade must happen only after `verify` succeeds against the original record.',
    skills: ['debugging', 'authentication'],
  }),
  matchEx({
    slug: 'match-storage-terms',
    title: 'Password storage vocabulary',
    prompt: 'Match each term with what it does.',
    pairs: [
      ['Salt', 'Unique per user, stored with the hash'],
      ['Pepper', 'Server secret kept outside the database'],
      ['N (cost)', 'Scales time and memory per guess'],
      ['Wrapping', 'Hashes an old digest without the plaintext'],
      ['Login-time rehash', 'Upgrades a record using the plaintext'],
    ],
    hints: ['Two of these are upgrade strategies; one needs the plaintext.'],
    explanation: 'Salt and pepper are both mixed into the hash but differ in where they live. Wrapping and login-time rehash are the two upgrade paths: one works offline on old digests, the other waits for a successful login.',
    skills: ['authentication'],
  }),
  codeEx({
    slug: 'verify-and-migrate',
    title: 'Challenge: verify any record, migrate as needed',
    difficulty: 3,
    prompt:
      'Your database holds three kinds of records:\n\n' +
      '- legacy `sha256$<salt>$<hex>` where hex is `sha256(salt + password)`;\n' +
      '- `scrypt$N$r$p$<saltHex>$<hashHex>` (any parameters);\n' +
      '- anything else (treat as invalid).\n\n' +
      'Export `verifyAndMigrate(record, password, { current, newSaltHex })` where `current` is `{ N, r, p }`. Return:\n\n' +
      '- `{ ok: false, record: null }` when the password does not verify or the record is invalid;\n' +
      '- `{ ok: true, record: null }` when it verifies and is already scrypt at or above `current`;\n' +
      '- `{ ok: true, record: <new scrypt record> }` when it verifies but is legacy or weaker: hash the password with `current` parameters, `newSaltHex`, and a 32-byte key.\n\n' +
      'Use `timingSafeEqual` for both comparisons.',
    starter: S('verifyAndMigrate(record, password, { current, newSaltHex })', "import { createHash, scryptSync, timingSafeEqual } from 'node:crypto';"),
    solution: code`
      import { createHash, scryptSync, timingSafeEqual } from 'node:crypto';

      const HEX = /^(?:[0-9a-f]{2})+$/;
      const safeEq = (a, b) => a.length === b.length && timingSafeEqual(a, b);

      function check(record, password) {
        const parts = String(record).split('$');
        if (parts[0] === 'sha256' && parts.length === 3 && HEX.test(parts[2])) {
          const actual = createHash('sha256').update(parts[1] + password).digest();
          return { ok: safeEq(actual, Buffer.from(parts[2], 'hex')), weak: true };
        }
        if (parts[0] === 'scrypt' && parts.length === 6 && HEX.test(parts[4]) && HEX.test(parts[5])) {
          const [N, r, p] = parts.slice(1, 4).map(Number);
          if (![N, r, p].every((x) => Number.isInteger(x) && x > 0) || N < 2 || (N & (N - 1))) return { ok: false };
          const expected = Buffer.from(parts[5], 'hex');
          const actual = scryptSync(password, Buffer.from(parts[4], 'hex'), expected.length, { N, r, p });
          return { ok: safeEq(actual, expected), params: { N, r, p } };
        }
        return { ok: false };
      }

      export function verifyAndMigrate(record, password, { current, newSaltHex }) {
        const result = check(record, password);
        if (!result.ok) return { ok: false, record: null };
        const p = result.params;
        const weak = result.weak || p.N < current.N || p.r < current.r || p.p < current.p;
        if (!weak) return { ok: true, record: null };
        const key = scryptSync(password, Buffer.from(newSaltHex, 'hex'), 32, current);
        return { ok: true, record: ['scrypt', current.N, current.r, current.p, newSaltHex, key.toString('hex')].join('$') };
      }
    `,
    tests: [
      t('legacy records verify and migrate', `${has('verifyAndMigrate')}
        const opts = { current: { N: 1024, r: 8, p: 1 }, newSaltHex: ${JSON.stringify(SALT2)} };
        assert.deepStrictEqual(mod.verifyAndMigrate(${JSON.stringify(LEG_A)}, 'letmein-please', opts), { ok: true, record: ${JSON.stringify(encodeScrypt('letmein-please', SALT2, 1024))} });
        assert.deepStrictEqual(mod.verifyAndMigrate(${JSON.stringify(LEG_A)}, 'letmein-pleasE', opts), { ok: false, record: null });`),
      t('weak scrypt records upgrade, current ones do not', `${has('verifyAndMigrate')}
        const opts = { current: { N: 2048, r: 8, p: 1 }, newSaltHex: ${JSON.stringify(SALT3)} };
        assert.deepStrictEqual(mod.verifyAndMigrate(${JSON.stringify(REC_A)}, 'correct horse', opts), { ok: true, record: ${JSON.stringify(encodeScrypt('correct horse', SALT3, 2048))} });
        assert.deepStrictEqual(mod.verifyAndMigrate(${JSON.stringify(REC_B)}, 'hunter2-hunter2', opts), { ok: true, record: null });
        assert.deepStrictEqual(mod.verifyAndMigrate(${JSON.stringify(REC_B)}, 'hunter2', opts), { ok: false, record: null });`),
      t('invalid records never verify', `${has('verifyAndMigrate')}
        const opts = { current: { N: 1024, r: 8, p: 1 }, newSaltHex: ${JSON.stringify(SALT2)} };
        for (const bad of ['', 'md5$aa$bb', 'sha256$salt$nothex', 'scrypt$1000$8$1$00$00', 'letmein-please', ${JSON.stringify(encodeScrypt('letmein-please', SALT1, 1024).replace('$8$1$', '$8$0$'))}])
          assert.deepStrictEqual(mod.verifyAndMigrate(bad, 'letmein-please', opts), { ok: false, record: null }, bad);`),
    ],
    hints: ['Write one `check(record, password)` helper that returns whether it verified and whether the record is weak.', 'Guard `timingSafeEqual` with a length check: a legacy hex digest of the wrong length must return false, not throw.'],
    explanation: 'A single entry point hides the zoo of record formats from the login handler. Every path verifies first, compares in constant time, and only then decides whether to emit a new record, so migration can never be triggered by a wrong password.',
    skills: ['authentication'],
  }),
  codeEx({
    slug: 'wrap-legacy',
    title: 'Wrap legacy hashes without the plaintext',
    reviewOf: ref(M, 'upgrades-policy', 'verify-and-migrate'),
    prompt:
      'Inactive users may never log in again, so their `sha256$<salt>$<hex>` records stay weak forever. Protect them **now** by wrapping.\n\n' +
      'Export two functions:\n\n' +
      '- `wrapLegacy(legacy, saltHex)` returns `scrypt-sha256$1024$8$1$<oldSalt>$<saltHex>$<hashHex>`, where hashHex is a 32-byte scrypt (N=1024, r=8, p=1) of the **legacy hex digest string** using `saltHex` decoded to bytes.\n' +
      '- `verifyWrapped(password, record)` recomputes `sha256(oldSalt + password)` as hex, scrypts that string with the record\'s parameters and salt, and compares with `timingSafeEqual`. Return `false` for anything that is not a 7-field `scrypt-sha256` record.',
    starter: `import { createHash, scryptSync, timingSafeEqual } from 'node:crypto';\n\nexport function wrapLegacy(legacy, saltHex) {\n  // your code here\n}\n\nexport function verifyWrapped(password, record) {\n  // your code here\n}\n`,
    solution: code`
      import { createHash, scryptSync, timingSafeEqual } from 'node:crypto';

      export function wrapLegacy(legacy, saltHex) {
        const [, oldSalt, digest] = legacy.split('$');
        const key = scryptSync(digest, Buffer.from(saltHex, 'hex'), 32, { N: 1024, r: 8, p: 1 });
        return ['scrypt-sha256', 1024, 8, 1, oldSalt, saltHex, key.toString('hex')].join('$');
      }

      export function verifyWrapped(password, record) {
        const parts = String(record).split('$');
        if (parts.length !== 7 || parts[0] !== 'scrypt-sha256') return false;
        const [, n, r, p, oldSalt, saltHex, hashHex] = parts;
        const digest = createHash('sha256').update(oldSalt + password).digest('hex');
        const expected = Buffer.from(hashHex, 'hex');
        if (!expected.length) return false;
        const actual = scryptSync(digest, Buffer.from(saltHex, 'hex'), expected.length, { N: Number(n), r: Number(r), p: Number(p) });
        return timingSafeEqual(actual, expected);
      }
    `,
    tests: [
      t('wrapping produces the documented record', `assert.equal(typeof mod.wrapLegacy, 'function', 'export wrapLegacy');
        assert.equal(mod.wrapLegacy(${JSON.stringify(LEG_A)}, ${JSON.stringify(SALT1)}), ${JSON.stringify(wrapRef(LEG_A, SALT1))});`),
      t('wrapped records verify the original password', `assert.equal(typeof mod.verifyWrapped, 'function', 'export verifyWrapped');
        const rec = ${JSON.stringify(wrapRef(LEG_A, SALT1))};
        assert.equal(mod.verifyWrapped('letmein-please', rec), true);
        assert.equal(mod.verifyWrapped('letmein-pleas', rec), false);
        assert.equal(mod.verifyWrapped('letmein-please', ${JSON.stringify(LEG_A)}), false, 'unwrapped legacy record is not accepted here');
        assert.equal(mod.verifyWrapped('letmein-please', ${JSON.stringify(REC_A)}), false);`),
    ],
    hints: ['The legacy digest string itself becomes the scrypt "password".', 'Verification repeats both layers: sha256 with the old salt, then scrypt with the new salt.'],
    explanation: 'Wrapping turns every weak record into a slow one in a single batch job, without knowing any plaintext. Verification simply replays both layers, and a later login can still rehash the user into a plain scrypt record.',
    skills: ['authentication'],
  }),
  explainBack({
    slug: 'explain-upgrade-paths',
    title: 'Explain it: two ways to upgrade old hashes',
    prompt: 'explain the difference between rehashing at login and wrapping legacy hashes, and why a login-time rehash must happen only after verification succeeds.',
    points: [
      ['plaintext-moment', 'Rehashing needs the plaintext, which the server only holds during a successful login; wrapping scrypts the old digest now, without it.'],
      ['verify-first', 'Rehashing before (or without) verifying lets a wrong password overwrite the real record.'],
    ],
    answer: 'A login-time rehash re-derives the record from the plaintext, which only exists during a successful login, so inactive users stay weak. Wrapping runs scrypt over the old digest in a batch job today. The rehash must come after verify, or a typo or an attacker\'s guess replaces the real password.',
    explanation: 'The two strategies complement each other: wrap everyone now, then let logins migrate active users to plain current-cost records.',
  }),
]);

export default module_(M, 'Password Storage with scrypt', [scryptBasics, upgradesPolicy]);
