import { lesson, module_, codeEx, fnEx, quiz, outputEx, fillEx, variants, code } from '../_lib.mjs';
import { createHash, createHmac, scryptSync } from 'node:crypto';
import { noEarlyExitTest, timingSafeSpy, withTests } from '../_timing.mjs';

// Expected values are computed at BUILD TIME with the same node:crypto
// primitives the reference solutions use — fixed inputs, fixed keys, fixed
// salts, so every digest reproduces on any machine.
const sha256hex = (s) => createHash('sha256').update(s).digest('hex');
const sha256In = (s, enc) => createHash('sha256').update(s).digest(enc);
const hmacHex = (msg, key) => createHmac('sha256', key).update(msg).digest('hex');
const b64u = (s) => Buffer.from(s, 'utf8').toString('base64url');
const chainOf = (entries) => entries.reduce((prev, e) => sha256hex(prev + '|' + e), '');
const chainSteps = (entries) => entries.map((_, i) => chainOf(entries.slice(0, i + 1)));
// Password records are 'saltHex:scryptHex' (scrypt with Node's default cost, 64-byte key).
// The salts below stand in for randomBytes(16).toString('hex') so the expected values reproduce.
const pwHash = (password, salt) => salt + ':' + scryptSync(password, salt, 64).toString('hex');

// ---------- Lesson: sha256-digests ----------

const digestsLesson = lesson(
  'sha256-digests',
  'Hashes and Digests',
  `
## A fingerprint for data

A **cryptographic hash function** like SHA-256 takes any input — a password, a file, a 4GB video — and produces a fixed-size output called a *digest*. Three properties make it the workhorse of security engineering: it is **deterministic** (same input, same digest, forever, on every machine), it is **one-way** (no feasible way to recover the input from the digest), and it is **collision-resistant** (no feasible way to find two inputs with the same digest). Change one bit of the input and roughly half the output bits flip — the *avalanche effect* — so a digest works as a tamper-evident fingerprint.

### Worked example

\`\`\`js
import { createHash } from 'node:crypto';

export function sha256Hex(text) {
  return createHash('sha256')   // 1. pick the algorithm
    .update(text)               // 2. feed in the bytes
    .digest('hex');             // 3. finalize, choose an encoding
}
\`\`\`

Line 1 creates a fresh hash object — one per digest, they are not reusable after \`digest()\`. Line 2 feeds the input; you can call \`update\` repeatedly for streaming data. Line 3 closes the computation and returns the 32-byte digest encoded as 64 hex characters. The same bytes could be encoded \`'base64'\` (44 chars, uses \`+\` \`/\` \`=\`) or \`'base64url'\` (43 chars, URL-safe \`-\` \`_\`, no padding) — **encodings change how the bytes are written down, not the bytes**.

### Common mistakes

- Treating a hash like encryption: there is no key and no way back. You cannot "decrypt" a digest — and that is the point.
- Comparing digests in different encodings: \`hex\` and \`base64\` of the same digest look nothing alike.
- Reusing a hash object after \`digest()\` — create a new one per computation.
`,
  [
    quiz({
      slug: 'quiz-hash-properties',
      title: 'What makes a hash useful?',
      prompt: 'A deploy pipeline stores the SHA-256 digest of each artifact and re-hashes the artifact before running it. Which property combination makes this an integrity check?',
      options: [
        'Hashes are encrypted, so attackers cannot read them',
        'The same bytes always give the same digest, and no feasible other input matches it',
        'Hashes are random, so attackers cannot guess them',
        'The digest contains a compressed copy of the artifact that can be restored and compared',
      ],
      answer: 1,
      skills: ['hashing', 'data-integrity'],
      explanation:
        'Determinism gives you reproducibility (anyone can re-hash and compare), and collision resistance means an attacker cannot craft a different artifact with the same digest. Nothing is secret or random about a plain hash — the security comes from it being infeasible to invert or collide, not from hiding it.',
    }),
    quiz({
      slug: 'quiz-hash-vs-encryption',
      title: 'Hashing is not encryption',
      prompt: 'A teammate suggests "decrypting the password hashes" to help users recover forgotten passwords. What is wrong with this plan?',
      options: [
        'Nothing — hashes decrypt with the right key',
        'Hashes are one-way with no key, so recovery means a reset',
        'It would work but is too slow to be practical',
        'Hashes can only be decrypted by the same user account that created them',
      ],
      answer: 1,
      skills: ['hashing'],
      explanation:
        'Encryption is reversible-with-a-key; hashing deliberately destroys the information needed to go backwards. That is exactly why passwords are stored hashed: a database leak exposes digests, not passwords. The only legitimate "recovery" is a reset flow — any site that can email you your actual password is storing it wrong.',
    }),
    outputEx({
      slug: 'output-avalanche',
      title: 'The avalanche effect',
      code: code`
        import { createHash } from 'node:crypto';
        const h = (s) => createHash('sha256').update(s).digest('hex');
        console.log(h('launch the rocket'));
        console.log(h('launch the rockets'));
        console.log(h('launch the rocket') === h('launch the rocket'));
      `,
      skills: ['hashing'],
      hints: ['Two different inputs, then the same input twice — what must be true of each pair?'],
      explanation:
        'Adding one letter produces a completely unrelated digest — that is the avalanche effect, and it is why a digest reveals nothing about how "close" two inputs are. The third line prints true: hashing is deterministic, so equal inputs always produce equal digests. Those two facts together are the whole basis of integrity checking.',
    }),
    ...variants(
      [
        {
          slug: 'sha256-hex',
          fn: 'sha256Hex',
          desc: 'returns the SHA-256 digest of a string, encoded as lowercase hex. Use `createHash` from `node:crypto`',
          cases: [
            { args: ['hello'], expect: sha256hex('hello') },
            { args: [''], expect: sha256hex('') },
            { args: ['correct horse battery staple'], expect: sha256hex('correct horse battery staple') },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function sha256Hex(text) {\n  // createHash -> update -> digest\n}\n",
          sol: code`
            import { createHash } from 'node:crypto';

            export function sha256Hex(text) {
              return createHash('sha256').update(text).digest('hex');
            }
          `,
          hints: ["The three-step chain: createHash('sha256'), .update(text), .digest('hex')."],
          why: "This is the canonical digest pipeline: pick the algorithm, feed the bytes, finalize with an encoding. Note that even the empty string has a digest — SHA-256 of nothing is a famous constant starting e3b0c442. Every integrity check, fingerprint, and HMAC signature in this course builds on exactly this three-call chain. (Passwords are the exception: they need a deliberately slow function, which the next lesson uses.)",
        },
        {
          slug: 'digest-encodings',
          fn: 'digestIn',
          desc: "computes the SHA-256 digest of `text` and returns it in the requested `encoding` — one of `'hex'`, `'base64'`, or `'base64url'`. Same bytes, three spellings",
          cases: [
            { args: ['abc', 'hex'], expect: sha256In('abc', 'hex') },
            { args: ['abc', 'base64'], expect: sha256In('abc', 'base64') },
            { args: ['abc', 'base64url'], expect: sha256In('abc', 'base64url') },
            { args: ['hello', 'base64url'], expect: sha256In('hello', 'base64url') },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function digestIn(text, encoding) {\n  // digest() accepts the encoding name directly\n}\n",
          sol: code`
            import { createHash } from 'node:crypto';

            export function digestIn(text, encoding) {
              return createHash('sha256').update(text).digest(encoding);
            }
          `,
          hints: ["createHash('sha256').update(text) is the same for every encoding; only the final digest call changes.", 'digest(encoding) does the conversion for you — no manual Buffer work needed.'],
          why: "Compare the three outputs for 'abc': 64 hex chars, 44 base64 chars ending in '=', 43 base64url chars with '-'/'_' instead of '+'/'/'. They are the SAME 32 bytes written three ways. Mixing encodings is a classic integration bug — a token signed in base64url but verified against hex will never match, even though nothing is 'wrong' cryptographically.",
        },
        {
          slug: 'to-base64url',
          fn: 'toBase64Url',
          desc: "encodes a UTF-8 string as base64url — the URL-safe variant used in tokens and cookies: `-` and `_` instead of `+` and `/`, and no `=` padding. Use `Buffer.from(text, 'utf8').toString('base64url')`",
          cases: [
            { args: ['hello'], expect: b64u('hello') },
            { args: ['???'], expect: b64u('???') },
            { args: ['>>>'], expect: b64u('>>>') },
            { args: ['{"sub":"user-1"}'], expect: b64u('{"sub":"user-1"}') },
          ],
          starter: 'export function toBase64Url(text) {\n  // Buffer.from, then toString with the right encoding name\n}\n',
          sol: code`
            export function toBase64Url(text) {
              return Buffer.from(text, 'utf8').toString('base64url');
            }
          `,
          hints: ["Node's Buffer supports 'base64url' directly as an encoding name.", "Buffer.from(text, 'utf8').toString('base64url') already drops the = padding and uses - and _."],
          why: "Plain base64 uses '+', '/', and '=' — all three of which have special meanings in URLs, query strings, and cookies, where they get mangled or percent-encoded. base64url swaps them for '-' and '_' and drops the padding, which is why JWTs and signed cookies use it. The '???' case makes the difference visible: base64 'Pz8/' becomes base64url 'Pz8_'.",
        },
        {
          slug: 'from-base64url',
          fn: 'fromBase64Url',
          desc: "decodes a base64url string back to its original UTF-8 text — the inverse of the encoder: `Buffer.from(encoded, 'base64url').toString('utf8')`",
          cases: [
            { args: [b64u('hello')], expect: 'hello' },
            { args: [b64u('???')], expect: '???' },
            { args: [b64u('{"sub":"user-1"}')], expect: '{"sub":"user-1"}' },
          ],
          starter: 'export function fromBase64Url(encoded) {\n  // Buffer.from with the base64url encoding, then back to utf8\n}\n',
          sol: code`
            export function fromBase64Url(encoded) {
              return Buffer.from(encoded, 'base64url').toString('utf8');
            }
          `,
          hints: ["The encoding name goes in Buffer.from's SECOND argument — it describes the input, not the output."],
          why: "Decoding is the mirror image: tell Buffer.from how the INPUT is encoded, then pick the output text encoding. Remember what this is and is not: base64url is an ENCODING, not encryption — anyone can decode it. A token payload encoded this way is readable by everyone who holds the token; only a signature (next lessons) stops them from changing it.",
        },
        {
          slug: 'short-fingerprint',
          fn: 'fingerprint',
          desc: 'returns a short human-friendly fingerprint of a string: the first 12 characters of its SHA-256 hex digest — the pattern behind short commit hashes and cache keys',
          cases: [
            { args: ['hello'], expect: sha256hex('hello').slice(0, 12) },
            { args: ['config v1'], expect: sha256hex('config v1').slice(0, 12) },
            { args: ['config v2'], expect: sha256hex('config v2').slice(0, 12) },
          ],
          starter: "import { createHash } from 'node:crypto';\n\nexport function fingerprint(text) {\n  // full hex digest, then slice\n}\n",
          sol: code`
            import { createHash } from 'node:crypto';

            export function fingerprint(text) {
              return createHash('sha256').update(text).digest('hex').slice(0, 12);
            }
          `,
          hints: ["The fingerprint is just a prefix of the normal hex SHA-256 digest of the input.", 'Compute the full 64-char hex digest first, then take .slice(0, 12).'],
          why: 'Truncated digests trade collision resistance for readability — 12 hex chars (48 bits) are plenty for "did the config change?" and cache-busting filenames, where an accidental collision is merely a stale cache. They are NOT enough where an attacker benefits from engineering a collision; security decisions should compare the full digest.',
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
          hints: p.hints,
          explanation: p.why,
          skills: ['hashing', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
        })
    ),
    fnEx({
      slug: 'first-tampered',
      title: 'Locate the tampered log entry',
      difficulty: 2,
      skills: ['hashing', 'data-integrity'],
      reviewOf: 'security-auth/hashing-crypto/sha256-digests/hash-chain',
      prompt: code`
        An audit log stored, next to each entry, the running chain digest at write time:
        \`digests[i] = sha256hex(digests[i - 1] + '|' + entries[i])\`, starting from \`''\` before the first entry.
        An auditor now has the (possibly edited) \`entries\` and the recorded \`digests\`.

        Export \`firstTampered(entries, digests)\`: recompute the chain from the entries and return the FIRST index where the
        recomputed digest differs from the recorded one. If one array is longer than the other, the first index present in
        only one of them counts as tampered (a truncated or padded log). Return \`-1\` when everything matches.
      `,
      fn: 'firstTampered',
      cases: [
        { args: [['login ada', 'grant admin', 'logout ada'], chainSteps(['login ada', 'grant admin', 'logout ada'])], expect: -1 },
        { args: [['login ada', 'grant viewer', 'logout ada'], chainSteps(['login ada', 'grant admin', 'logout ada'])], expect: 1 },
        { args: [['grant admin', 'login ada'], chainSteps(['login ada', 'grant admin'])], expect: 0 },
        { args: [['login ada', 'grant admin'], chainSteps(['login ada', 'grant admin', 'logout ada'])], expect: 2 },
        {
          args: [['login ada', 'grant admin', 'logout ada'], [...chainSteps(['login ada', 'grant admin']), chainSteps(['login ada', 'grant admin', 'delete logs'])[2]]],
          expect: 2,
        },
        { args: [[], []], expect: -1 },
      ],
      starter: code`
        import { createHash } from 'node:crypto';

        export function firstTampered(entries, digests) {
          // walk both arrays, carrying the recomputed chain digest forward
        }
      `,
      solution: code`
        import { createHash } from 'node:crypto';

        const sha256hex = (s) => createHash('sha256').update(s).digest('hex');

        export function firstTampered(entries, digests) {
          let prev = '';
          const n = Math.max(entries.length, digests.length);
          for (let i = 0; i < n; i++) {
            if (i >= entries.length || i >= digests.length) return i;
            prev = sha256hex(prev + '|' + entries[i]);
            if (prev !== digests[i]) return i;
          }
          return -1;
        }
      `,
      hints: [
        'Carry the RECOMPUTED digest forward (not the recorded one), comparing at every step.',
        'Return at the first mismatch: once one entry changes, every later digest differs too.',
        'Loop to the longer length so that a missing entry or a missing digest is reported at its index.',
      ],
      explanation:
        'The challenge produced one final digest that says only whether something changed. Keeping the intermediate digests turns the chain into a locator: the first mismatch marks where the history was altered, because every later digest depends on it and mismatches too. Chaining from your own recomputed values matters, since copying the recorded digest forward would let a forger who rewrote the stored digests hide everything after their edit. Length differences are reported at the first unmatched index, so a deleted tail cannot pass silently.',
    }),
    fnEx({
      slug: 'hash-chain',
      title: 'Challenge: tamper-evident log chain',
      difficulty: 3,
      skills: ['hashing', 'data-integrity'],
      prompt: code`
        Export \`chainDigest(entries)\` — the integrity core of an append-only audit log.

        Each log entry is folded into a running digest so that changing, removing, or
        reordering ANY entry changes the final result:

        - Start with \`prev = ''\` (the empty string).
        - For each entry, in order: \`prev = sha256hex(prev + '|' + entry)\`.
        - Return the final \`prev\` (a 64-char hex string; for an empty array return the
          starting value \`''\`).
      `,
      fn: 'chainDigest',
      cases: [
        { args: [['deploy v1']], expect: chainOf(['deploy v1']) },
        { args: [['deploy v1', 'rollback v1']], expect: chainOf(['deploy v1', 'rollback v1']) },
        { args: [['deploy v1', 'rollback v1', 'deploy v2']], expect: chainOf(['deploy v1', 'rollback v1', 'deploy v2']) },
        { args: [['rollback v1', 'deploy v1']], expect: chainOf(['rollback v1', 'deploy v1']) },
        { args: [[]], expect: '' },
      ],
      starter: code`
        import { createHash } from 'node:crypto';

        export function chainDigest(entries) {
          // fold each entry into a running sha256-hex digest
        }
      `,
      solution: code`
        import { createHash } from 'node:crypto';

        const sha256hex = (s) => createHash('sha256').update(s).digest('hex');

        export function chainDigest(entries) {
          let prev = '';
          for (const entry of entries) {
            prev = sha256hex(prev + '|' + entry);
          }
          return prev;
        }
      `,
      hints: [
        'A loop (or reduce) carrying the previous digest forward is all you need.',
        "Each step hashes prev + '|' + entry — the separator keeps ('ab','c') distinct from ('a','bc').",
        'Compare the second and fourth test cases: same entries, different order, different digest.',
      ],
      explanation:
        'Because every digest includes the previous digest, entry N\'s fingerprint transitively covers entries 1 through N-1 — editing any earlier entry cascades a mismatch all the way to the final value. This is the structural idea behind git history and blockchain integrity. The fourth case shows order is part of what is protected, and the separator prevents two different entry boundaries from colliding into the same concatenation.',
    }),
  ]
);

// ---------- Lesson: hmac-and-salts ----------

const HM_KEY1 = 'secret-key-1';
const HM_KEY2 = 'secret-key-2';
// Test prelude: replaces node:crypto's scryptSync (also in ESM named imports) with a fast recorder that
// returns 64 bytes of 0x07, so the tests that only check HOW scrypt is called cost no real key derivation
// (scryptSync with the default cost takes tens of milliseconds, far more on a loaded machine).
const SCRYPT_STUB = `
            const { default: nodeCrypto } = await import('node:crypto');
            const { syncBuiltinESMExports } = await import('node:module');
            const realScrypt = nodeCrypto.scryptSync;
            const scryptCalls = [];
            nodeCrypto.scryptSync = (password, salt, keylen) => { scryptCalls.push([password, salt, keylen]); return Buffer.alloc(keylen, 7); };
            syncBuiltinESMExports();
            const restoreScrypt = () => { nodeCrypto.scryptSync = realScrypt; syncBuiltinESMExports(); };`;
const SALT_A = '5f2b9c0e7d1a4b6c8e3f0a9d2c7b1e4f';
const SALT_B = '9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b';
const storedA = pwHash('hunter2', SALT_A);
const storedB = pwHash('hunter2', SALT_B);
// A legacy fast-hash record with the same salt: a SHA-256 verifier would accept it.
const legacyShaA = SALT_A + ':' + sha256hex(SALT_A + ':' + 'hunter2');
const cookieSig = (v, k) => hmacHex(v, k);

// One fnEx drill per entry (the hmac and password drills share this shape).
const hashDrill = (p) => withTests(
  fnEx({
    slug: p.slug,
    title: p.fn,
    prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
    fn: p.fn,
    cases: p.cases,
    difficulty: 2,
    starter: p.starter,
    solution: p.sol,
    hints: p.hints,
    explanation: p.why,
    skills: ['hashing', ...(p.vocab || [])],
    reviewOf: p.reviewOf,
  }),
  p.extraTests || [],
);

const hmacLesson = lesson(
  'hmac-and-salts',
  'HMAC, Salts, and Safe Comparison',
  `
## A hash only you can produce

A plain hash proves *integrity* — the bytes didn't change — but anyone can compute one, so it proves nothing about *who* produced it. An **HMAC** (hash-based message authentication code) mixes a secret key into the hash: \`createHmac('sha256', key).update(message).digest('hex')\`. Only holders of the key can produce or verify the tag, which turns a fingerprint into a *signature-like* proof of authenticity. HMACs sign cookies, API webhooks, and the tokens you will build in the next module.

### Worked example: verifying

\`\`\`js
import { createHmac } from 'node:crypto';

export function hmacVerify(message, key, tag) {
  const expected = createHmac('sha256', key)  // 1. recompute from scratch
    .update(message)
    .digest('hex');
  return expected === tag;                    // 2. compare
}
\`\`\`

Line 1 is the key insight: verification is *recomputation*. You never "decode" the tag — you rebuild it from the message you received plus the key you hold, and check that it matches. If the message was altered, the recomputed tag differs; if the sender lacked the key, they could not have produced a matching tag in the first place.

### Passwords need a slow, salted hash

**Passwords are different.** SHA-256 is built to be fast, and that is exactly wrong for passwords: after a database leak the attacker guesses *offline*, and a single GPU computes billions of SHA-256 hashes per second, so every common password falls in moments, salt or no salt. Password storage uses a deliberately slow, tunable key-derivation function: **scrypt** (built into \`node:crypto\`), **Argon2** or **bcrypt**. Each guess then costs tens of milliseconds of CPU and memory instead of nanoseconds.

The second ingredient is a **salt**: a random value generated for each user (\`randomBytes(16)\`), stored next to the hash. Salts make equal passwords hash differently, which defeats precomputed tables and hides which users share a password. A salt is not secret; its power is that it is unique.

\`\`\`js
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');                // 1. fresh salt per user
  return salt + ':' + scryptSync(password, salt, 64).toString('hex'); // 2. slow KDF, store both
}

export function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const expected = Buffer.from(hash, 'hex');                   // 3. the stored key bytes
  const attempt = scryptSync(password, salt, 64);              // 4. same recipe, stored salt
  return attempt.length === expected.length && timingSafeEqual(attempt, expected); // 5.
}
\`\`\`

Line 2 runs scrypt with Node's default cost (N = 16384, r = 8), which takes tens of milliseconds. Verification (line 4) never decrypts anything; it re-runs the same recipe with the stored salt. Line 5 compares the bytes with \`crypto.timingSafeEqual\`, which reads every byte wherever the first difference is, so response time does not reveal how close a guess was. It throws on unequal lengths, hence the length check first.

### Common mistakes

- Hashing \`secret + message\` yourself instead of using HMAC — the HMAC construction exists because naive concatenation has real weaknesses (length-extension).
- Comparing secrets with early-exit \`===\` in timing-sensitive contexts — production code uses \`crypto.timingSafeEqual\`.
- Storing one global salt: it must differ per user to do its job.
- Storing passwords as SHA-256, even salted: it is fast, so stolen hashes are cheap to guess. Use scrypt, Argon2 or bcrypt.
`,
  [
    quiz({
      slug: 'quiz-hmac-purpose',
      title: 'What does the key add?',
      prompt: 'A webhook sender includes `sha256(body)` with each delivery so receivers can check integrity. An attacker who can modify traffic can still forge messages. Why — and what fixes it?',
      options: [
        'SHA-256 is too weak; switching to SHA-512 fixes it',
        'Anyone can recompute a plain hash; an HMAC needs the shared secret key',
        'The hash should be sent in base64url instead of hex',
        'Hashing the body twice, then comparing both digests, would prevent forgery',
      ],
      answer: 1,
      skills: ['hashing', 'data-integrity'],
      explanation:
        'A plain digest travels WITH the message, so whoever can rewrite the message can rewrite the digest to match — integrity without authenticity is no defense against an active attacker. The HMAC key is what the attacker does not have: they can alter the body but cannot produce the tag that verifies. This is exactly how Stripe, GitHub, and Slack sign their webhooks.',
    }),
    quiz({
      slug: 'quiz-salt-purpose',
      title: 'Why salt password hashes?',
      prompt: 'Two users both choose the password `hunter2`. The database stores `sha256(password)` with no salt. What does an attacker with a database dump learn, and how does a per-user salt change it?',
      options: [
        'Nothing — hashes are one-way, so the dump is useless',
        'Shared passwords show up as equal hashes; a per-user salt makes each unique',
        'The salt encrypts each stored hash, so a leaked database dump cannot be read',
        'Salting makes the hash shorter and faster to verify',
      ],
      answer: 1,
      skills: ['hashing'],
      explanation:
        'Unsalted hashes are vulnerable to PRECOMPUTATION: attackers hash the top million passwords once, then look up every leaked hash in that table — and identical rows unmask shared passwords instantly. A salt mixed into each hash makes the precomputed table worthless and every row a separate job. The salt is not secret; it is stored in plain sight next to the hash — its power is uniqueness, not secrecy.',
    }),
    quiz({
      slug: 'quiz-slow-kdf',
      title: 'Fast is the enemy',
      prompt: 'Salted SHA-256 password hashes still worry a security reviewer. Why is a FAST hash the wrong tool for passwords, even salted?',
      options: [
        'Fast hashes produce shorter digests',
        'GPUs try billions of fast hashes a second; password KDFs make each guess slow',
        'Fast hashes cannot use salts correctly, so equal passwords still collide in the dump',
        'SHA-256 is reversible when the input is short',
      ],
      answer: 1,
      skills: ['hashing'],
      explanation:
        "The salt stops precomputation but not brute force against one hash: at billions of guesses per second, every password in the \"top 100 million\" list falls in moments. Purpose-built password hashes burn CPU time and memory ON PURPOSE — turning each guess from nanoseconds into tens of milliseconds, which multiplies the attacker's cost by a factor of millions. That is why the exercises in this lesson store passwords with scrypt from node:crypto.",
    }),
    outputEx({
      slug: 'output-hmac-keys',
      title: 'Key and message both matter',
      code: code`
        import { createHmac } from 'node:crypto';
        const tag = (msg, key) => createHmac('sha256', key).update(msg).digest('hex').slice(0, 16);
        console.log(tag('amount=100', 'key-a'));
        console.log(tag('amount=100', 'key-b'));
        console.log(tag('amount=999', 'key-a'));
        console.log(tag('amount=100', 'key-a') === tag('amount=100', 'key-a'));
      `,
      skills: ['hashing'],
      hints: ['Same message + different key, and different message + same key — four lines, how many distinct tags?'],
      explanation:
        'Three different (message, key) pairs produce three unrelated tags, and the repeated pair reproduces exactly — HMACs are as deterministic as plain hashes. Changing the key changes every tag, which is why rotating a leaked signing key instantly invalidates everything signed under it.',
    }),
    ...variants(
      [
        {
          slug: 'hmac-sign',
          fn: 'hmacSign',
          desc: 'computes the HMAC-SHA256 tag of `message` under the secret `key`, returned as lowercase hex. Use `createHmac` from `node:crypto`',
          cases: [
            { args: ['amount=100&to=alice', HM_KEY1], expect: hmacHex('amount=100&to=alice', HM_KEY1) },
            { args: ['amount=100&to=alice', HM_KEY2], expect: hmacHex('amount=100&to=alice', HM_KEY2) },
            { args: ['hello', 'k'], expect: hmacHex('hello', 'k') },
          ],
          starter: "import { createHmac } from 'node:crypto';\n\nexport function hmacSign(message, key) {\n  // createHmac takes the algorithm AND the key\n}\n",
          sol: code`
            import { createHmac } from 'node:crypto';

            export function hmacSign(message, key) {
              return createHmac('sha256', key).update(message).digest('hex');
            }
          `,
          hints: ["createHmac('sha256', key) — the key is part of construction, then update/digest as usual.", "createHmac('sha256', key).update(message).digest('hex') is the whole body."],
          why: 'The shape mirrors createHash exactly, with the key supplied up front — the HMAC construction mixes it into the computation twice internally, which is what defeats the length-extension tricks that plague naive hash(key + message) schemes. The second test case shows the same message under a different key: a completely different tag.',
        },
        {
          slug: 'hmac-verify', reviewOf: 'security-auth/hashing-crypto/hmac-and-salts/signed-cookie',
          fn: 'hmacVerify',
          desc: 'verifies an HMAC-SHA256 hex tag: recompute the tag for `message` under `key` and return `true` only if it equals `tag`. Non-string or empty tags are simply `false`',
          cases: [
            { args: ['amount=100&to=alice', HM_KEY1, hmacHex('amount=100&to=alice', HM_KEY1)], expect: true },
            { args: ['amount=999&to=mallory', HM_KEY1, hmacHex('amount=100&to=alice', HM_KEY1)], expect: false },
            { args: ['amount=100&to=alice', HM_KEY2, hmacHex('amount=100&to=alice', HM_KEY1)], expect: false },
            { args: ['amount=100&to=alice', HM_KEY1, ''], expect: false },
          ],
          starter: "import { createHmac } from 'node:crypto';\n\nexport function hmacVerify(message, key, tag) {\n  // verification = recomputation + comparison\n}\n",
          sol: code`
            import { createHmac } from 'node:crypto';

            export function hmacVerify(message, key, tag) {
              if (typeof tag !== 'string' || tag.length === 0) return false;
              const expected = createHmac('sha256', key).update(message).digest('hex');
              return expected === tag;
            }
          `,
          hints: ['You never decode a tag — rebuild it from (message, key) and compare.', 'Guard the tag argument first: empty or missing tags must fail closed.'],
          why: 'Verification is recomputation: the receiver independently derives what the tag MUST be and compares. The second case is a tampered message (tag no longer matches), the third is a forger without the right key, and the fourth is the lazy client that sent nothing — all fail closed. Production comparisons use crypto.timingSafeEqual; the logic is otherwise identical.',
        },
      ],
      (p) => hashDrill(p)
    ),
    codeEx({
      slug: 'hash-password',
      title: 'hashPassword',
      difficulty: 2,
      skills: ['hashing', 'password-storage'],
      prompt: code`
        Export \`hashPassword(password)\` that returns a password record to store in the database:
        \`salt + ':' + hash\`, where

        - \`salt\` is a FRESH random salt for every call: \`randomBytes(16).toString('hex')\` (32 hex characters);
        - \`hash\` is \`scryptSync(password, salt, 64).toString('hex')\` (128 hex characters), passing the
          hex string itself as the salt, so a verifier can recompute it from the record alone.

        Use \`randomBytes\` and \`scryptSync\` from \`node:crypto\`. Do not use a fast hash such as SHA-256:
        passwords need a deliberately slow function. Hashing the same password twice must give two
        different records.
      `,
      starter: "import { randomBytes, scryptSync } from 'node:crypto';\n\nexport function hashPassword(password) {\n  // 1. a new random salt  2. scrypt with that salt  3. 'salt:hash'\n}\n",
      solution: code`
        import { randomBytes, scryptSync } from 'node:crypto';

        export function hashPassword(password) {
          const salt = randomBytes(16).toString('hex');
          const hash = scryptSync(password, salt, 64).toString('hex');
          return salt + ':' + hash;
        }
      `,
      tests: [
        {
          name: "the record is a 32-hex-character salt, ':' and the 128-hex-character scrypt key",
          code: `
            assert.equal(typeof mod.hashPassword, 'function', 'export a function named hashPassword');
            const { scryptSync } = await import('node:crypto');
            const record = mod.hashPassword('correct horse');
            assert.equal(typeof record, 'string', 'return the record as a string');
            assert.match(record, /^[0-9a-f]{32}:[0-9a-f]{128}$/, 'expected 32 hex characters of salt, a colon, then the 128 hex characters of a 64-byte scrypt key (a 64-character part means a SHA-256 digest, which is too fast for passwords)');
            const [salt, hash] = record.split(':');
            assert.equal(hash, scryptSync('correct horse', salt, 64).toString('hex'), 'the hash part must equal scryptSync(password, salt, 64) in hex, with the salt string from the record');
          `,
        },
        {
          name: "scryptSync is called with the password, the record's own salt and 64",
          code: `
            assert.equal(typeof mod.hashPassword, 'function', 'export a function named hashPassword');
            ${SCRYPT_STUB}
            let record;
            try { record = String(mod.hashPassword('hunter2')); } finally { restoreScrypt(); }
            assert.equal(scryptCalls.length, 1, 'derive the key with crypto.scryptSync (exactly once per password); a fast hash such as SHA-256 is the wrong tool');
            const [salt, hash] = record.split(':');
            assert.deepStrictEqual(scryptCalls[0], ['hunter2', salt, 64], 'call scryptSync(password, salt, 64) with the same salt string the record stores');
            assert.equal(hash, '07'.repeat(64), 'store the hex of the Buffer scryptSync returned');
          `,
        },
        {
          name: 'edge: the same password hashed twice gets two different salts and records',
          code: `
            assert.equal(typeof mod.hashPassword, 'function', 'export a function named hashPassword');
            ${SCRYPT_STUB}
            let first, second;
            try { first = String(mod.hashPassword('hunter2')); second = String(mod.hashPassword('hunter2')); } finally { restoreScrypt(); }
            assert.notEqual(first.split(':')[0], second.split(':')[0], 'each call must generate a new random salt: a fixed or reused salt lets an attacker see which users share a password and attack them all at once');
            assert.notEqual(first, second, 'two users with the same password must get different records');
          `,
        },
      ],
      hints: [
        "Generate the salt inside the function with randomBytes(16).toString('hex'); never take it from a constant.",
        "scryptSync(password, salt, 64) returns a Buffer: turn it into hex and join it to the salt with ':'.",
      ],
      explanation:
        'The salt is generated per call, so two users who both pick hunter2 get unrelated records and an attacker cannot crack them both with one guess. Storing the salt inside the record is standard practice (bcrypt and Argon2 strings do the same): the verifier needs it, and it was never secret. scrypt is slow and memory-hungry on purpose, so each offline guess against a stolen record costs tens of milliseconds instead of the nanoseconds a SHA-256 guess costs on a GPU.',
    }),
    ...variants(
      [
        {
          slug: 'verify-password',
          fn: 'verifyPassword',
          vocab: ['password-storage'],
          desc: "verifies a password attempt against a stored `'salt:hash'` record made by `hashPassword` (salt in hex, then the hex of `scryptSync(password, salt, 64)`). Split the record on its colon, recompute `scryptSync(password, salt, 64)` with the STORED salt string, and compare the bytes in constant time: `Buffer.from(hash, 'hex')` for the stored key, return `false` when the lengths differ, otherwise use `timingSafeEqual` from `node:crypto`. Return a boolean; a truncated or malformed record returns `false` and must not throw",
          extraTests: [{ name: 'compares with crypto.timingSafeEqual', code: timingSafeSpy(`mod.verifyPassword('hunter2', ${JSON.stringify(storedA)})`, 'true', 'the key comparison') }],
          cases: [
            { args: ['hunter2', storedA], expect: true },
            { args: ['hunter3', storedA], expect: false },
            { args: ['hunter2', storedB], expect: true, label: 'the same password verifies against a record with a different salt' },
            { args: ['hunter2', storedA.slice(0, 32 + 1 + 64)], expect: false, label: 'edge: a truncated key returns false instead of throwing' },
            { args: ['hunter2', legacyShaA], expect: false, label: 'edge: a fast SHA-256 record is not a valid scrypt record' },
          ],
          starter: "import { scryptSync, timingSafeEqual } from 'node:crypto';\n\nexport function verifyPassword(password, stored) {\n  // split 'salt:hash', recompute with the stored salt, compare the bytes in constant time\n}\n",
          sol: code`
            import { scryptSync, timingSafeEqual } from 'node:crypto';

            export function verifyPassword(password, stored) {
              const sep = stored.indexOf(':');
              if (sep === -1) return false;
              const salt = stored.slice(0, sep);
              const expected = Buffer.from(stored.slice(sep + 1), 'hex');
              if (expected.length !== 64) return false;
              return timingSafeEqual(scryptSync(password, salt, 64), expected);
            }
          `,
          hints: ['Recompute with the STORED salt (the text before the colon); that is why the record carries it.', "Buffer.from(hash, 'hex') gives the stored bytes; timingSafeEqual throws on unequal lengths, so compare lengths first."],
          why: 'Verification never reverses anything: it re-runs scrypt on the attempt with the salt the record carries and compares the bytes. timingSafeEqual reads every byte wherever the first difference is, while === on hex strings stops at the first mismatch, and that timing difference leaks how close a guess was. The length check turns a truncated record into a clean false instead of a RangeError, and the SHA-256 case shows a fast-hash verifier accepting a record this system must never trust.',
        },
        {
          slug: 'constant-time-equal',
          fn: 'constantTimeEqual',
          desc: 'compares two strings in constant time relative to their contents: if lengths differ return `false`; otherwise XOR every character-code pair into an accumulator and return whether it ended at 0 — NO early exit on the first mismatch. Read the strings only through `.length` and `.charCodeAt(i)` (or `a[i]`), and do not check `typeof`: one test passes string wrapper objects that count how many characters you read, and requires a mismatch at position 0 to cost as many reads as a full match',
          extraTests: [{ name: 'no early exit: every comparison reads the same number of characters', code: noEarlyExitTest('constantTimeEqual') }],
          cases: [
            { args: ['deadbeef', 'deadbeef'], expect: true },
            { args: ['deadbeef', 'deadbeee'], expect: false },
            { args: ['deadbeef', 'dead'], expect: false },
            { args: ['', ''], expect: true },
            { args: ['aaaaaaaa', 'baaaaaaa'], expect: false },
          ],
          starter: 'export function constantTimeEqual(a, b) {\n  // accumulate diff |= codeA ^ codeB across ALL positions\n}\n',
          sol: code`
            export function constantTimeEqual(a, b) {
              if (a.length !== b.length) return false;
              let diff = 0;
              for (let i = 0; i < a.length; i++) {
                diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
              }
              return diff === 0;
            }
          `,
          hints: ['XOR of equal character codes is 0; OR-ing all the XORs stays 0 only if every pair matched.', 'The loop must always run the full length — the lack of an early return IS the defense.'],
          why: "An early-exit === comparison runs longer the more leading characters match, so an attacker submitting guesses and timing responses can discover a secret one character at a time. Accumulating XORs makes the work identical for 'wrong at position 0' and 'wrong at the last position' — the timing reveals nothing. Node ships crypto.timingSafeEqual for production; this exercise is the idea behind it.",
        },
      ],
      (p) => hashDrill(p)
    ),
    fnEx({
      slug: 'needs-rehash',
      title: 'needsRehash',
      difficulty: 2,
      skills: ['password-storage'],
      prompt: `Password hashing costs are raised over time (a bigger scrypt \`N\` as hardware gets faster), and old records are upgraded when the user next logs in, the only moment the plain password is available. Export \`needsRehash(record, policy)\`. \`record\` is the stored parameters \`{ alg, N, r, p }\`; \`policy\` is the current \`{ N, r, p }\` for scrypt. Return \`true\` when the record must be re-hashed after a successful login:

- \`alg\` is not \`'scrypt'\` (for example a legacy \`'sha256'\` record);
- any of \`N\`, \`r\`, \`p\` is not a positive integer;
- any of \`N\`, \`r\`, \`p\` is LOWER than the policy value.

A record with parameters equal to or stronger than the policy needs no rehash: never downgrade it.`,
      fn: 'needsRehash',
      cases: [
        { args: [{ alg: 'scrypt', N: 16384, r: 8, p: 1 }, { N: 16384, r: 8, p: 1 }], expect: false },
        { args: [{ alg: 'scrypt', N: 8192, r: 8, p: 1 }, { N: 16384, r: 8, p: 1 }], expect: true },
        { args: [{ alg: 'sha256', N: 16384, r: 8, p: 1 }, { N: 16384, r: 8, p: 1 }], expect: true, label: 'edge: a fast legacy hash is always upgraded' },
        { args: [{ alg: 'scrypt', N: 32768, r: 8, p: 1 }, { N: 16384, r: 8, p: 1 }], expect: false, label: 'edge: stronger than the policy is never downgraded' },
        { args: [{ alg: 'scrypt', N: 16384, r: 4, p: 1 }, { N: 16384, r: 8, p: 1 }], expect: true, label: 'a lower block size r counts too' },
        { args: [{ alg: 'scrypt', N: 16384, r: 8, p: 1 }, { N: 16384, r: 8, p: 2 }], expect: true, label: 'a lower parallelism p counts too' },
        { args: [{ alg: 'scrypt', r: 8, p: 1 }, { N: 16384, r: 8, p: 1 }], expect: true, label: 'edge: a missing parameter means the record cannot be trusted' },
        { args: [{ alg: 'scrypt', N: '16384', r: 8, p: 1 }, { N: 16384, r: 8, p: 1 }], expect: true, label: 'edge: parameters must be numbers' },
      ],
      starter: 'export function needsRehash(record, policy) {\n  // your code here\n}\n',
      solution: code`
        export function needsRehash(record, policy) {
          if (record.alg !== 'scrypt') return true;
          for (const key of ['N', 'r', 'p']) {
            const value = record[key];
            if (!Number.isInteger(value) || value < 1) return true;
            if (value < policy[key]) return true;
          }
          return false;
        }
      `,
      hints: ['Check the algorithm first, then each of N, r and p in turn.', 'Use `<` against the policy (not `!==`), so a stronger record is left alone.'],
      explanation:
        'Login is the only time you hold the plain password, so it is when a weak record can be replaced: verify against the old parameters, then hash again with the current policy and store the new record. A legacy SHA-256 record is always upgraded, because a fast hash is the weakest thing in the table. Comparing with `<` keeps records that were hashed under a later, stronger policy from being downgraded when an older server version reads them.',
    }),
    fillEx({
      slug: 'fill-scrypt-verify',
      title: 'Verify a password record',
      skills: ['password-storage'],
      prompt: 'Complete the verification of a `salt:hash` record made with scrypt and a 64-byte key. Use the two `node:crypto` functions this lesson relies on.',
      template: "const [salt, hash] = stored.split(':');\nconst expected = Buffer.from(hash, 'hex');\nconst attempt = crypto.___(password, salt, 64);\nif (attempt.length !== expected.length) return false;\nreturn crypto.___(attempt, expected);",
      blanks: [['scryptSync'], ['timingSafeEqual']],
      hints: ['The first function is the slow key-derivation function, called synchronously.', 'The second compares two Buffers without stopping at the first difference.'],
      explanation: 'Verification re-runs the same slow function with the stored salt; there is nothing to decrypt. The length check comes first because `timingSafeEqual` throws on Buffers of different lengths, and the constant-time compare keeps response times from revealing how much of a guess matched.',
    }),
    codeEx({
      slug: 'signed-cookie',
      title: 'Challenge: sign and unsign a cookie value',
      difficulty: 3,
      skills: ['hashing', 'tokens', 'data-integrity'],
      prompt: code`
        Cookies live in the user's browser, where the user (or an XSS payload) can edit
        them freely. Signing lets the server detect any edit. Export two functions:

        - \`sign(value, key)\` → \`value + '.' + tag\` where tag is the HMAC-SHA256 hex
          of \`value\` under \`key\`.
        - \`unsign(signed, key)\` → the original value if the tag verifies, else \`null\`.
          Values may themselves contain dots, so split on the LAST \`'.'\`. A string with
          no dot, a bad tag, or the wrong key all return \`null\`.
      `,
      starter: code`
        import { createHmac } from 'node:crypto';

        export function sign(value, key) {
          // value + '.' + hmac-sha256-hex(value, key)
        }

        export function unsign(signed, key) {
          // split on the LAST dot, recompute, compare — null on any failure
        }
      `,
      solution: code`
        import { createHmac } from 'node:crypto';

        const tag = (value, key) => createHmac('sha256', key).update(value).digest('hex');

        export function sign(value, key) {
          return value + '.' + tag(value, key);
        }

        export function unsign(signed, key) {
          const sep = signed.lastIndexOf('.');
          if (sep === -1) return null;
          const value = signed.slice(0, sep);
          const got = signed.slice(sep + 1);
          return got === tag(value, key) ? value : null;
        }
      `,
      tests: [
        {
          name: 'sign produces value.tag with the right HMAC',
          code: `
            assert.equal(typeof mod.sign, 'function', 'export a function named sign');
            assert.equal(mod.sign('session-42', 'k1'), ${JSON.stringify('session-42.' + cookieSig('session-42', 'k1'))});
          `,
        },
        {
          name: 'unsign returns the value for an untampered cookie',
          code: `
            assert.equal(typeof mod.unsign, 'function', 'export a function named unsign');
            assert.equal(mod.unsign(${JSON.stringify('session-42.' + cookieSig('session-42', 'k1'))}, 'k1'), 'session-42');
          `,
        },
        {
          name: 'a tampered value fails to unsign',
          code: `
            assert.equal(typeof mod.unsign, 'function', 'export a function named unsign');
            assert.equal(mod.unsign(${JSON.stringify('session-43.' + cookieSig('session-42', 'k1'))}, 'k1'), null);
          `,
        },
        {
          name: 'the wrong key fails to unsign',
          code: `
            assert.equal(typeof mod.unsign, 'function', 'export a function named unsign');
            assert.equal(mod.unsign(${JSON.stringify('session-42.' + cookieSig('session-42', 'k1'))}, 'k2'), null);
          `,
        },
        {
          name: 'values containing dots round-trip (split on the LAST dot)',
          code: `
            assert.equal(typeof mod.sign, 'function', 'export a function named sign');
            assert.equal(typeof mod.unsign, 'function', 'export a function named unsign');
            const signed = mod.sign('user.7.cart', 'k1');
            assert.equal(signed, ${JSON.stringify('user.7.cart.' + cookieSig('user.7.cart', 'k1'))});
            assert.equal(mod.unsign(signed, 'k1'), 'user.7.cart');
          `,
        },
        {
          name: 'a string with no dot returns null',
          code: `
            assert.equal(typeof mod.unsign, 'function', 'export a function named unsign');
            assert.equal(mod.unsign('garbage-without-a-dot', 'k1'), null);
          `,
        },
      ],
      hints: [
        'A shared helper computing the hex HMAC keeps sign and unsign in perfect agreement.',
        "lastIndexOf('.') — the hex tag contains no dots, but the value might.",
        'unsign has three failure paths (no dot, tag mismatch, wrong key) and they all return the same null.',
      ],
      explanation:
        "This is precisely how Express's cookie-parser signed cookies and countless session libraries work: the value stays readable (it is NOT encrypted), but any edit — to the value or the tag — breaks verification. Splitting on the last dot matters because the value is user-shaped data that may contain dots, while the hex tag never does. Returning one uniform null for every failure mode avoids giving attackers an oracle about WHICH part they got wrong.",
    }),
  ]
);

export default module_('hashing-crypto', 'Hashing & Crypto Basics', [digestsLesson, hmacLesson]);
