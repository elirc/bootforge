import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { createHash, createHmac, scryptSync } from 'node:crypto';

// Expected values are computed at BUILD TIME with the same node:crypto
// primitives the reference solutions use — fixed inputs, fixed keys, fixed
// salts, so every digest reproduces on any machine.
const sha256hex = (s) => createHash('sha256').update(s).digest('hex');
const sha256In = (s, enc) => createHash('sha256').update(s).digest(enc);
const hmacHex = (msg, key) => createHmac('sha256', key).update(msg).digest('hex');
const b64u = (s) => Buffer.from(s, 'utf8').toString('base64url');
const chainOf = (entries) => entries.reduce((prev, e) => sha256hex(prev + '|' + e), '');
const chainSteps = (entries) => entries.map((_, i) => chainOf(entries.slice(0, i + 1)));
// Password records use scrypt (a slow KDF) at a low test cost, N = 1024; production keeps the default 16384 or more.
const scryptHex = (password, salt) => scryptSync(password, salt, 32, { N: 1024 }).toString('hex');
const pwHash = (password, salt) => salt + ':' + scryptHex(password, salt);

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
        'Hashes are encrypted with the pipeline\'s key, so an attacker who swaps the artifact cannot read or replace the digest',
        'Hashing is deterministic and collision-resistant, so a matching digest means the bytes are unchanged',
        'Hashes are random, so attackers cannot guess them',
        'The digest contains a compressed copy of the artifact, which the pipeline restores and compares byte by byte',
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
        'Hashing has no key and is one-way: the password cannot be recovered from the digest',
        'It would work, but decrypting SHA-256 takes too long per password to be practical for a support team',
        'Hashes can be decrypted only with the private key of the user who created them, which the server never has',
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
          why: "This is the canonical digest pipeline: pick the algorithm, feed the bytes, finalize with an encoding. Note that even the empty string has a digest — SHA-256 of nothing is a famous constant starting e3b0c442. Every integrity check, password hash, and signature in this course builds on exactly this three-call chain.",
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
          hints: ['digest(encoding) does the conversion for you — no manual Buffer work needed.'],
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
          hints: ["Node's Buffer supports 'base64url' directly as an encoding name."],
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
          hints: ['Compute the full 64-char hex digest first, then take .slice(0, 12).'],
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
const storedA = pwHash('hunter2', 'salt-a');
const storedB = pwHash('hunter2', 'salt-b');
const cookieSig = (v, k) => hmacHex(v, k);

const hmacLesson = lesson(
  'hmac-and-salts',
  'HMAC, Salts, and Safe Comparison',
  `
## A hash only you can produce

A plain hash proves *integrity* — the bytes didn't change — but anyone can compute one, so it proves nothing about *who* produced it. An **HMAC** (hash-based message authentication code) mixes a secret key into the hash: \`createHmac('sha256', key).update(message).digest('hex')\`. Only holders of the key can produce or verify the tag, which turns a fingerprint into a *signature-like* proof of authenticity. HMACs sign cookies, API webhooks, and the tokens you will build in the next module.

### Worked example: verifying

\`\`\`js
import { createHmac, timingSafeEqual } from 'node:crypto';

export function hmacVerify(message, key, tag) {
  const expected = createHmac('sha256', key)  // 1. recompute from scratch
    .update(message)
    .digest();
  const given = Buffer.from(tag, 'hex');
  return given.length === expected.length     // 2. compare in constant time
    && timingSafeEqual(given, expected);
}
\`\`\`

Line 1 is the key insight: verification is *recomputation*. You never "decode" the tag — you rebuild it from the message you received plus the key you hold, and check that it matches. If the message was altered, the recomputed tag differs; if the sender lacked the key, they could not have produced a matching tag in the first place. Step 2 uses \`timingSafeEqual\` rather than \`===\`, which stops at the first differing character and so leaks, through response time, how much of a guessed tag was right.

For **passwords**, hashing gains two ingredients. A **salt**, a unique value stored next to each hash, makes equal passwords hash differently, which defeats precomputed rainbow tables and stops "these two users have the same password" leaks. And the hash must be deliberately **slow**: \`scryptSync(password, salt, 32)\` (or bcrypt, argon2), never a fast hash like sha256, which a GPU tries billions of times per second. The exercises use fixed salts and a low scrypt cost (\`N: 1024\`) so they are reproducible and quick; real systems generate a random salt per user with \`randomBytes(16)\` and keep the default cost.

### Common mistakes

- Hashing \`secret + message\` yourself instead of using HMAC — the HMAC construction exists because naive concatenation has real weaknesses (length-extension).
- Comparing secrets with early-exit \`===\` — use \`crypto.timingSafeEqual\` on equal-length Buffers.
- Hashing passwords with a fast hash (sha256, even salted) instead of scrypt, bcrypt or argon2.
- Storing one global salt: it must differ per user to do its job.
`,
  [
    quiz({
      slug: 'quiz-hmac-purpose',
      title: 'What does the key add?',
      prompt: 'A webhook sender includes `sha256(body)` with each delivery so receivers can check integrity. An attacker who can modify traffic can still forge messages. Why — and what fixes it?',
      options: [
        'SHA-256 is too weak; a longer digest such as SHA-512 fixes it',
        'Anyone can compute a plain hash of a new body; an HMAC with a shared secret key fixes it',
        'The hash should be sent in base64url instead of hex',
        'Hashing the body twice would prevent forgery',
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
        'Identical hashes reveal shared passwords and can be looked up in precomputed tables; a per-user salt makes each hash distinct',
        'Nothing useful: SHA-256 cannot be reversed; a salt would encrypt each stored hash',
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
        'A GPU tries billions of SHA-256 guesses per second, so one salted hash falls to a password list quickly',
        'Fast hashes cannot use salts correctly, because the salt has to be mixed in over many rounds to take effect',
        'SHA-256 can be reversed when the input is shorter than one 64-byte block, and almost every password is that short',
      ],
      answer: 1,
      skills: ['hashing'],
      explanation:
        "The salt stops precomputation but not brute force against one hash: at billions of guesses per second, every password in the \"top 100 million\" list falls in moments. Purpose-built password hashes burn CPU time and memory ON PURPOSE — turning each guess from nanoseconds into tens of milliseconds, which multiplies the attacker's cost by a factor of millions. That is why this lesson's password exercises use scrypt (built into node:crypto, at a low cost so tests run fast).",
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
          hints: ["createHmac('sha256', key) — the key is part of construction, then update/digest as usual."],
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
          starter: "import { createHmac, timingSafeEqual } from 'node:crypto';\n\nexport function hmacVerify(message, key, tag) {\n  // verification = recomputation + constant-time comparison\n}\n",
          sol: code`
            import { createHmac, timingSafeEqual } from 'node:crypto';

            export function hmacVerify(message, key, tag) {
              if (typeof tag !== 'string' || tag.length === 0) return false;
              const expected = createHmac('sha256', key).update(message).digest();
              const given = Buffer.from(tag, 'hex');
              return given.length === expected.length && timingSafeEqual(given, expected);
            }
          `,
          hints: ['You never decode a tag — rebuild it from (message, key) and compare.', 'Guard the tag argument first: empty or missing tags must fail closed.', 'Compare Buffers with timingSafeEqual; it throws on a length mismatch, so check the length first.'],
          why: 'Verification is recomputation: the receiver independently derives what the tag MUST be and compares. The second case is a tampered message (tag no longer matches), the third is a forger without the right key, and the fourth is the lazy client that sent nothing — all fail closed. `===` stops at the first differing character, so response timing can leak how much of a guessed tag was right; `timingSafeEqual` always compares every byte.',
        },
        {
          slug: 'hash-password',
          fn: 'hashPassword',
          desc: "produces a salted password record: return `salt + ':' + hex`, where `hex` is `scryptSync(password, salt, 32, { N: 1024 }).toString('hex')` — the stored string carries its own salt so verification can reproduce the hash. (Fixed salts keep this exercise deterministic; real systems generate a random salt per user with `randomBytes(16)` and use the default cost.)",
          cases: [
            { args: ['hunter2', 'salt-a'], expect: pwHash('hunter2', 'salt-a') },
            { args: ['hunter2', 'salt-b'], expect: pwHash('hunter2', 'salt-b') },
            { args: ['correct horse', 'salt-a'], expect: pwHash('correct horse', 'salt-a') },
          ],
          starter: "import { scryptSync } from 'node:crypto';\n\nexport function hashPassword(password, salt) {\n  // derive the scrypt hash, then prefix the salt so it travels with the hash\n}\n",
          sol: code`
            import { scryptSync } from 'node:crypto';

            export function hashPassword(password, salt) {
              const hex = scryptSync(password, salt, 32, { N: 1024 }).toString('hex');
              return salt + ':' + hex;
            }
          `,
          hints: ["Two steps: the scrypt hash as hex, then prepend salt + ':'.", 'The first two test cases are the SAME password with different salts — the records must differ.'],
          why: 'Storing the salt inside the record is standard practice (bcrypt and scrypt strings do the same): the verifier needs it to reproduce the hash, and it was never secret. Compare the first two cases — one password, two salts, two unrelated records. That stops precomputed tables and cross-user matching; scrypt\'s deliberate cost is what slows down guessing one record.',
        },
        {
          slug: 'verify-password',
          fn: 'verifyPassword',
          desc: "verifies a password attempt against a stored `'salt:hex'` record: split out the salt, recompute `scryptSync(password, salt, 32, { N: 1024 })`, and compare it with the stored hash using `timingSafeEqual`. Return a boolean",
          cases: [
            { args: ['hunter2', storedA], expect: true },
            { args: ['hunter3', storedA], expect: false },
            { args: ['hunter2', storedB], expect: true },
            { args: ['', storedA], expect: false },
          ],
          starter: "import { scryptSync, timingSafeEqual } from 'node:crypto';\n\nexport function verifyPassword(password, stored) {\n  // split 'salt:hex', recompute from the attempt, compare in constant time\n}\n",
          sol: code`
            import { scryptSync, timingSafeEqual } from 'node:crypto';

            export function verifyPassword(password, stored) {
              const sep = stored.indexOf(':');
              const salt = stored.slice(0, sep);
              const expected = Buffer.from(stored.slice(sep + 1), 'hex');
              const attempt = scryptSync(password, salt, 32, { N: 1024 });
              return attempt.length === expected.length && timingSafeEqual(attempt, expected);
            }
          `,
          hints: ['The record is salt, one colon, then the hex hash — indexOf/slice splits it cleanly.', 'Recompute using the STORED salt, not a new one — that is the whole point of storing it.', 'timingSafeEqual compares Buffers and throws on a length mismatch.'],
          why: 'Like HMAC verification, this never reverses anything: it re-runs the hashing recipe on the attempt, using the salt the record carries, and compares in constant time. The third case proves salt-portability — the same password verifies against a record made with a different salt because the salt travels with the hash.',
        },
        {
          slug: 'constant-time-equal',
          fn: 'constantTimeEqual',
          desc: 'compares two strings in constant time relative to their contents: if lengths differ return `false`; otherwise XOR every character-code pair into an accumulator and return whether it ended at 0 — NO early exit on the first mismatch',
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
