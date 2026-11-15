import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, sha256hex, hmacB64url, base32Encode, base32Decode, hotpRef, totpRef } from './_auth.mjs';

const M = 'mfa-totp';

// ---------- build-time values ----------
const RFC_KEY = Buffer.from('12345678901234567890');
const RFC_B32 = base32Encode(RFC_KEY); // GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ
const SEED = { SHA1: '12345678901234567890', SHA256: '12345678901234567890123456789012', SHA512: '1234567890123456789012345678901234567890123456789012345678901234' };
const seedHex = (alg) => Buffer.from(SEED[alg]).toString('hex');
const DEMO = 'JBSWY3DPEHPK3PXP';
const DEMO_KEY = base32Decode(DEMO);
const NOW = 1700000000;
const STEP = Math.floor(NOW / 30);
const codeAt = (step) => hotpRef(DEMO_KEY, step);
const counterHex = (c) => { const b = Buffer.alloc(8); b.writeUInt32BE(Math.floor(c / 2 ** 32), 0); b.writeUInt32BE(c % 2 ** 32, 4); return b.toString('hex'); };
function resyncRef(key, codes, start, lookahead) {
  for (let c = start; c <= start + lookahead; c++) if (hotpRef(key, c) === codes[0] && hotpRef(key, c + 1) === codes[1]) return c + 2;
  return null;
}
const recHash = (c) => sha256hex(c.replace(/[-\s]/g, '').toUpperCase());

// ---------- Lesson 1: HOTP and TOTP ----------

const hotpTotp = lesson('hotp-totp', 'Implementing HOTP and TOTP', `
## The six digits in your authenticator app

An authenticator app and your server share a random **secret**. Both compute a short code from that secret and a moving number. If the codes match, the user has the device. No network is involved; the math does all the work.

**HOTP** (RFC 4226) uses a counter:

1. Write the counter as an **8-byte big-endian** integer.
2. Compute \`HMAC-SHA1(secret, counterBytes)\`, 20 bytes.
3. **Dynamic truncation**: take the low 4 bits of the last byte as an offset (0 to 15). Read 4 bytes starting there as a big-endian integer and clear the top bit: \`(b[o] & 0x7f) << 24 | b[o+1] << 16 | b[o+2] << 8 | b[o+3]\`.
4. Take that number modulo \`10 ** digits\` and left-pad with zeros.

**TOTP** (RFC 6238) is HOTP with \`counter = floor(unixSeconds / 30)\`. The code changes every 30 seconds, and both sides only need roughly synchronized clocks.

Secrets are shown to users as **base32** (\`A-Z\` and \`2-7\`), usually inside an \`otpauth://\` URI rendered as a QR code. Each base32 character carries 5 bits.

### Worked example: truncation by hand

RFC 4226 gives this HMAC result:

\`\`\`text
1f 86 98 69 0e 02 ca 16 61 85 50 ef 7f 19 da 8e 94 5b 55 5a
\`\`\`

The last byte is \`0x5a\`; its low nibble is \`0xa\` = 10, so the offset is 10. Bytes 10 to 13 are \`50 ef 7f 19\`. Clearing the top bit leaves \`0x50ef7f19\` = 1357872921. Modulo 10^6 gives **872921**. Clearing the top bit keeps the number positive whether a language treats it as signed or unsigned.

### Common mistakes

- Writing the counter into only 4 bytes, or at the wrong offset. The counter is 8 bytes and the low 32 bits go at offset 4.
- Using milliseconds (\`Date.now()\`) instead of seconds for TOTP.
- Forgetting to left-pad: code 012345 must not become 12345.
- Decoding the base32 secret as UTF-8 text instead of base32.

All exercises use \`node:crypto\` for real and are checked against the official RFC test vectors.
`, [
  flashcard({
    slug: 'card-totp-counter',
    front: 'How does TOTP turn the current time into an HOTP counter?',
    back: '`counter = Math.floor(unixSeconds / 30)` with the default 30-second period (and T0 = 0). The counter is then fed to HOTP as an 8-byte big-endian integer.',
    explanation: 'Everything else in TOTP is plain HOTP. Two devices with the same secret and roughly the same clock compute the same counter and therefore the same code.',
    skills: ['authentication'],
  }),
  quiz({
    slug: 'quiz-otp-offline',
    prompt: 'Your authenticator app shows valid codes even in airplane mode. Why?',
    options: [
      'Both sides compute the code from a shared secret and the current time; nothing is sent',
      'The app downloaded a year of codes in advance',
      'The phone receives codes over SMS in the background and caches them until the app is opened',
      'The code is the same every time; only the server changes',
    ],
    answer: 0,
    hints: ['What inputs does the TOTP function need?'],
    skills: ['authentication'],
    explanation: 'TOTP needs only the secret and the clock. That makes it work offline, and it also explains its weakness: anyone who learns the secret (or tricks the user into typing a code on a phishing page) can produce or relay codes.',
  }),
  outputEx({
    slug: 'output-time-steps',
    title: 'Which time step?',
    code: code`
      for (const seconds of [0, 29, 30, 59, 1111111109]) {
        console.log(seconds, Math.floor(seconds / 30));
      }`,
    hints: ['Each step is a 30-second window starting at a multiple of 30.'],
    explanation: 'Seconds 0 to 29 share step 0 and 30 to 59 share step 1, so a code stays valid until its window ends. The last value is one of the RFC 6238 test times; its step, 37037036, is the HOTP counter for that moment.',
    skills: ['authentication', 'timestamps'],
  }),
  stepsEx({
    slug: 'worked-truncation',
    title: 'From counter to six digits',
    prompt: 'Compute HOTP for secret `"12345678901234567890"` (ASCII) and counter 1.',
    steps: [
      { text: 'Counter 1 as 8 big-endian bytes is `00 00 00 00 00 00 00 01`. HMAC-SHA1 over those bytes with the secret gives 20 bytes ending in `...e2 2f`.',
        question: 'The last byte is 0x2f. What is the offset?', options: ['15 (0x2f & 0x0f)', '47 (0x2f)', '2 (0x2f >> 4)'], answer: 0 },
      { text: 'Offset = `0x2f & 0x0f` = 15. Bytes 15 to 18 hold the 31-bit chunk. Byte 19 is never the start, because 15 + 3 = 18 always leaves room for 4 bytes.',
        question: 'Why mask the first of those four bytes with 0x7f?', options: ['To drop the sign bit so the number is never negative', 'To make the code shorter', 'Because HMAC output is 7-bit, so the top bit is always zero anyway'], answer: 0 },
      { text: 'Masking keeps a 31-bit positive integer. Here it is 1094287082. Now reduce it to six digits.',
        question: 'What is 1094287082 % 1000000, padded to 6 digits?', options: ['287082', '109428', '94287082'], answer: 0 },
      { text: 'The result is **287082**, exactly the RFC 4226 test vector for counter 1. In code:\n\n```js\nconst o = mac[mac.length - 1] & 0x0f;\nconst bin = ((mac[o] & 0x7f) << 24) | (mac[o + 1] << 16) | (mac[o + 2] << 8) | mac[o + 3];\nreturn String(bin % 10 ** digits).padStart(digits, "0");\n```' },
    ],
    hints: ['The offset comes from the low nibble of the last byte.'],
    explanation: 'Dynamic truncation picks a data-dependent window of the HMAC, which spreads the code across the whole output. The 0x7f mask and the zero-padding are the two details implementations most often get wrong.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'counter-bytes',
    title: 'Encode the counter',
    difficulty: 1,
    prompt: 'Export `counterBytes(counter)` returning the counter as an **8-byte big-endian** buffer, in lowercase hex. Counters can exceed 2^32, so write the high 32 bits at offset 0 and the low 32 bits at offset 4 (or use `writeBigUInt64BE`).',
    fn: 'counterBytes',
    cases: [0, 1, 255, 37037036, 2 ** 32 + 5, 2 ** 40].map((c) => ({ args: [c], expect: counterHex(c) })),
    starter: S('counterBytes(counter)'),
    solution: code`
      export function counterBytes(counter) {
        const buf = Buffer.alloc(8);
        buf.writeBigUInt64BE(BigInt(counter));
        return buf.toString('hex');
      }
    `,
    hints: ['`Buffer.alloc(8)` gives you zeroed bytes to write into.', '`writeBigUInt64BE(BigInt(n))` writes all 8 bytes at once.'],
    explanation: 'The 2^32 + 5 case is why the full 8 bytes matter: a 4-byte counter would wrap to 5. Real TOTP counters are about 57 million today, but HOTP counters and future-proof code should not assume they stay small.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'dynamic-truncate',
    title: 'Dynamic truncation',
    prompt: 'Export `truncate(hmacHex, digits)` that applies HOTP dynamic truncation to an HMAC given as hex and returns the code as a zero-padded string of `digits` characters.',
    fn: 'truncate',
    cases: [
      { args: ['1f8698690e02ca16618550ef7f19da8e945b555a', 6], expect: '872921' },
      { args: ['1f8698690e02ca16618550ef7f19da8e945b555a', 8], expect: '57872921' },
      { args: ['cc93cf18508d94934c64b65d8ba7667fb7cde4b0', 6], expect: hotpRef(RFC_KEY, 0) },
      { args: ['ffffffff00000000000000000000000000000000', 6], expect: '483647' },
      { args: ['0000000a0000000000000000000000000000000f', 6], expect: '000000' },
    ],
    starter: S('truncate(hmacHex, digits)'),
    solution: code`
      export function truncate(hmacHex, digits) {
        const mac = Buffer.from(hmacHex, 'hex');
        const o = mac[mac.length - 1] & 0x0f;
        const bin = ((mac[o] & 0x7f) << 24) | (mac[o + 1] << 16) | (mac[o + 2] << 8) | mac[o + 3];
        return String(bin % 10 ** digits).padStart(digits, '0');
      }
    `,
    hints: ['Decode the hex into a Buffer so you can index bytes.', 'Mask with `0x7f` before shifting by 24.'],
    explanation: 'The first case is the worked example from RFC 4226. The 0xffffffff case shows the mask at work: without it the value would be negative in JavaScript\'s 32-bit bitwise math. The last case shows the zero-padding.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'hotp',
    title: 'Implement HOTP',
    prompt: 'Export `hotp(secret, counter, digits = 6)` where `secret` is an ASCII string used directly as the HMAC key. Encode the counter as 8 big-endian bytes, compute HMAC-SHA1, apply dynamic truncation, and return the zero-padded code.',
    fn: 'hotp',
    cases: [0, 1, 2, 3, 4, 5, 9].map((c) => ({ args: ['12345678901234567890', c], expect: hotpRef(RFC_KEY, c) }))
      .concat([{ args: ['12345678901234567890', 1, 8], expect: hotpRef(RFC_KEY, 1, 8) }]),
    starter: S('hotp(secret, counter, digits = 6)', "import { createHmac } from 'node:crypto';"),
    solution: code`
      import { createHmac } from 'node:crypto';

      export function hotp(secret, counter, digits = 6) {
        const buf = Buffer.alloc(8);
        buf.writeBigUInt64BE(BigInt(counter));
        const mac = createHmac('sha1', secret).update(buf).digest();
        const o = mac[mac.length - 1] & 0x0f;
        const bin = ((mac[o] & 0x7f) << 24) | (mac[o + 1] << 16) | (mac[o + 2] << 8) | mac[o + 3];
        return String(bin % 10 ** digits).padStart(digits, '0');
      }
    `,
    hints: ['Combine the last two exercises: counter bytes, HMAC, truncation.', "`const h = createHmac('sha1', secret).update(counterBytes).digest()`; the offset is `h[19] & 0x0f`; read 4 bytes there with the top bit masked, then take `% 10 ** digits` and `padStart(digits, '0')`."],
    explanation: 'These are the RFC 4226 Appendix D vectors (755224, 287082, 359152, ...). Matching them means your HOTP agrees with every authenticator app in existence.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'base32-decode',
    title: 'Decode a base32 secret',
    prompt: 'Export `base32Decode(text)` returning the decoded bytes as lowercase hex, or `null` if the text contains a character outside the RFC 4648 alphabet `A-Z2-7`. Ignore case, spaces, and `=` padding. Collect 5 bits per character and emit a byte whenever 8 bits are available; leftover bits at the end are dropped.',
    fn: 'base32Decode',
    cases: [
      { args: ['JBSWY3DPEHPK3PXP'], expect: base32Decode('JBSWY3DPEHPK3PXP').toString('hex') },
      { args: ['jbsw y3dp ehpk 3pxp'], expect: base32Decode('JBSWY3DPEHPK3PXP').toString('hex') },
      { args: [RFC_B32], expect: RFC_KEY.toString('hex') },
      { args: ['MZXW6==='], expect: Buffer.from('foo').toString('hex') },
      { args: ['JBSWY3DP1'], expect: null },
      { args: [''], expect: '' },
    ],
    starter: S('base32Decode(text)'),
    solution: code`
      const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

      export function base32Decode(text) {
        const clean = text.replace(/[\\s=]/g, '').toUpperCase();
        let bits = 0, value = 0;
        const out = [];
        for (const ch of clean) {
          const idx = ALPHABET.indexOf(ch);
          if (idx < 0) return null;
          value = (value << 5) | idx;
          bits += 5;
          if (bits >= 8) {
            out.push((value >>> (bits - 8)) & 0xff);
            bits -= 8;
          }
        }
        return Buffer.from(out).toString('hex');
      }
    `,
    hints: ['Keep an accumulator `value` and a count of buffered `bits`.', 'When `bits >= 8`, the next byte is `(value >>> (bits - 8)) & 0xff`.'],
    explanation: 'Base32 avoids characters that are easy to confuse when typed (no 0, 1, 8, or 9) and is case-insensitive, which is why authenticator setup screens use it. The digit `1` in the failing case is not in the alphabet, so the whole secret is rejected.',
    skills: ['authentication'],
  }),
  parsonsEx({
    slug: 'parsons-totp',
    title: 'Assemble totp()',
    prompt: 'Arrange the lines into `totp(secretB32, unixSeconds)`. Assume `base32ToBuffer` and `truncate(mac, digits)` exist.',
    lines: [
      'function totp(secretB32, unixSeconds) {',
      '  const counter = Math.floor(unixSeconds / 30);',
      '  const buf = Buffer.alloc(8);',
      '  buf.writeBigUInt64BE(BigInt(counter));',
      "  const mac = createHmac('sha1', base32ToBuffer(secretB32)).update(buf).digest();",
      '  return truncate(mac, 6);',
      '}',
    ],
    distractors: ['  const counter = Math.floor(Date.now() / 30);'],
    hints: ['TOTP works in seconds, not milliseconds.'],
    explanation: 'Time becomes a counter, the counter becomes 8 bytes, and the rest is HOTP. The distractor uses milliseconds, which produces a counter 1000 times too large and codes that never match an authenticator.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'totp',
    title: 'Implement TOTP',
    prompt: 'Export `totp(secretB32, unixSeconds, { digits = 6, period = 30 } = {})`. Decode the base32 secret (RFC 4648, ignore spaces/padding/case) to bytes, compute `counter = Math.floor(unixSeconds / period)`, and return HOTP-SHA1 for that counter.',
    fn: 'totp',
    cases: [
      { args: [RFC_B32, 59, { digits: 8 }], expect: '94287082' },
      { args: [RFC_B32, 1111111109, { digits: 8 }], expect: '07081804' },
      { args: [RFC_B32, 1234567890, { digits: 8 }], expect: '89005924' },
      { args: [DEMO, NOW], expect: totpRef(DEMO_KEY, NOW) },
      { args: [DEMO.toLowerCase(), NOW + 29 - (NOW % 30)], expect: totpRef(DEMO_KEY, NOW) },
      { args: [DEMO, NOW, { period: 60 }], expect: totpRef(DEMO_KEY, NOW, 6, 'sha1', 60) },
    ],
    starter: S('totp(secretB32, unixSeconds, { digits = 6, period = 30 } = {})', "import { createHmac } from 'node:crypto';"),
    solution: code`
      import { createHmac } from 'node:crypto';

      const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

      function decode(text) {
        let bits = 0, value = 0;
        const out = [];
        for (const ch of text.replace(/[\\s=]/g, '').toUpperCase()) {
          value = (value << 5) | ALPHABET.indexOf(ch);
          bits += 5;
          if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
        }
        return Buffer.from(out);
      }

      export function totp(secretB32, unixSeconds, { digits = 6, period = 30 } = {}) {
        const buf = Buffer.alloc(8);
        buf.writeBigUInt64BE(BigInt(Math.floor(unixSeconds / period)));
        const mac = createHmac('sha1', decode(secretB32)).update(buf).digest();
        const o = mac[mac.length - 1] & 0x0f;
        const bin = ((mac[o] & 0x7f) << 24) | (mac[o + 1] << 16) | (mac[o + 2] << 8) | mac[o + 3];
        return String(bin % 10 ** digits).padStart(digits, '0');
      }
    `,
    hints: ['Reuse your base32 decoder and HOTP code.', 'The second case starts with a 0, so padding matters.'],
    explanation: 'The first three cases are RFC 6238 vectors (SHA-1, 8 digits). The fifth case uses the last second of the same 30-second window, and gets the same code, which is why a code typed a few seconds late still works.',
    skills: ['authentication'],
  }),
  spotEx({
    slug: 'spot-counter-offset',
    title: 'Only the first code is right',
    prompt: '`hotp(secret, 0)` matches the RFC vector `755224`, but `hotp(secret, 1)` returns a different code from the expected `287082`. Click the buggy line.',
    code: code`
      function hotp(secret, counter) {
        const buf = Buffer.alloc(8);
        buf.writeUInt32BE(counter, 0);
        const mac = createHmac('sha1', secret).update(buf).digest();
        const o = mac[mac.length - 1] & 0x0f;
        const bin = ((mac[o] & 0x7f) << 24) | (mac[o + 1] << 16) | (mac[o + 2] << 8) | mac[o + 3];
        return String(bin % 1000000).padStart(6, '0');
      }`,
    bugLines: [3],
    hints: ['Counter 0 is all zero bytes wherever you write it.'],
    explanation: 'Line 3 writes the counter into the **high** 4 bytes (offset 0), so counter 1 becomes `00 00 00 01 00 00 00 00`. Big-endian puts the low 32 bits at offset 4. Counter 0 hides the bug because zero looks the same at any offset.',
    skills: ['debugging', 'authentication'],
  }),
  fnEx({
    slug: 'otpauth-uri',
    title: 'Build the enrollment URI',
    prompt: "Export `otpauthUri(issuer, account, secretB32)` returning `otpauth://totp/<issuer>:<account>?secret=<secret>&issuer=<issuer>&algorithm=SHA1&digits=6&period=30`, with issuer and account each passed through `encodeURIComponent` (in both places issuer appears). This string is what the QR code on an enrollment screen encodes.",
    fn: 'otpauthUri',
    cases: [
      { args: ['BootForge', 'ana@x.com', DEMO], expect: `otpauth://totp/BootForge:ana%40x.com?secret=${DEMO}&issuer=BootForge&algorithm=SHA1&digits=6&period=30` },
      { args: ['Acme & Co', 'ben', RFC_B32], expect: `otpauth://totp/Acme%20%26%20Co:ben?secret=${RFC_B32}&issuer=Acme%20%26%20Co&algorithm=SHA1&digits=6&period=30` },
      { args: ["Acme & Co","a+b@x.com","JBSWY3DP"], expect: "otpauth://totp/Acme%20%26%20Co:a%2Bb%40x.com?secret=JBSWY3DP&issuer=Acme%20%26%20Co&algorithm=SHA1&digits=6&period=30", label: "edge: & and + are encoded in both places" },
    ],
    starter: S('otpauthUri(issuer, account, secretB32)'),
    solution: code`
      export function otpauthUri(issuer, account, secretB32) {
        const i = encodeURIComponent(issuer);
        const a = encodeURIComponent(account);
        return 'otpauth://totp/' + i + ':' + a + '?secret=' + secretB32 + '&issuer=' + i + '&algorithm=SHA1&digits=6&period=30';
      }
    `,
    hints: ['`encodeURIComponent` turns `@` into `%40` and `&` into `%26`.', "Encode once into variables (`const i = encodeURIComponent(issuer)`, `const a = encodeURIComponent(account)`) and use `i` both in the label and in `issuer=`."],
    explanation: 'The label tells the user which account a code belongs to, and the `issuer` parameter lets apps group and label entries. Encoding matters: an unescaped `&` in an issuer name would split the query string and corrupt the parameters.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'totp-rfc-all',
    title: 'Challenge: TOTP with every RFC 6238 algorithm',
    difficulty: 3,
    prompt:
      "Export `totpAny(seedHex, unixSeconds, { algorithm = 'SHA1', digits = 6, period = 30, t0 = 0 } = {})`. The key is the hex seed decoded to bytes. `algorithm` is `'SHA1'`, `'SHA256'`, or `'SHA512'` (return `null` for anything else). The counter is `Math.floor((unixSeconds - t0) / period)` and may exceed 2^32. Return the zero-padded code. The tests use the full RFC 6238 Appendix B table.",
    fn: 'totpAny',
    cases: (() => {
      const cases = [];
      for (const alg of ['SHA1', 'SHA256', 'SHA512'])
        for (const time of [59, 1111111109, 1234567890, 2000000000, 20000000000])
          cases.push({ args: [seedHex(alg), time, { algorithm: alg, digits: 8 }], expect: totpRef(Buffer.from(SEED[alg]), time, 8, alg.toLowerCase()) });
      cases.push({ args: [seedHex('SHA1'), 1111111111, { t0: 31, period: 60 }], expect: hotpRef(Buffer.from(SEED.SHA1), Math.floor((1111111111 - 31) / 60)) });
      cases.push({ args: [seedHex('SHA1'), 59, { algorithm: 'MD5' }], expect: null });
      cases.push({ args: [seedHex('SHA256'), 2 ** 32 * 30 + 15, { algorithm: 'SHA256' }], expect: hotpRef(Buffer.from(SEED.SHA256), 2 ** 32, 6, 'sha256') });
      return cases;
    })(),
    starter: S("totpAny(seedHex, unixSeconds, { algorithm = 'SHA1', digits = 6, period = 30, t0 = 0 } = {})", "import { createHmac } from 'node:crypto';"),
    solution: code`
      import { createHmac } from 'node:crypto';

      const ALGS = { SHA1: 'sha1', SHA256: 'sha256', SHA512: 'sha512' };

      export function totpAny(seedHex, unixSeconds, { algorithm = 'SHA1', digits = 6, period = 30, t0 = 0 } = {}) {
        const alg = ALGS[algorithm];
        if (!alg) return null;
        const counter = Math.floor((unixSeconds - t0) / period);
        const buf = Buffer.alloc(8);
        buf.writeBigUInt64BE(BigInt(counter));
        const mac = createHmac(alg, Buffer.from(seedHex, 'hex')).update(buf).digest();
        const o = mac[mac.length - 1] & 0x0f;
        const bin = ((mac[o] & 0x7f) << 24) | (mac[o + 1] << 16) | (mac[o + 2] << 8) | mac[o + 3];
        return String(bin % 10 ** digits).padStart(digits, '0');
      }
    `,
    hints: ['Map the algorithm names to node:crypto names with a lookup object; anything not in it returns null.', 'Truncation reads the offset from the **last** byte, whose index depends on the digest length (20, 32, or 64 bytes).'],
    explanation: 'This combines every piece: 64-bit counters, a configurable epoch and period, several hash functions, and truncation that adapts to the digest length. Passing the full RFC 6238 table, including the year-2603 time 20000000000, means the implementation is interoperable, not just right for SHA-1 today.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'hotp-resync',
    title: 'Resynchronize an HOTP token',
    reviewOf: ref(M, 'hotp-totp', 'totp-rfc-all'),
    prompt: 'Hardware HOTP tokens advance their counter on every button press, so they drift ahead of the server. Export `resync(secret, codes, start, lookahead)` where `secret` is ASCII and `codes` holds two **consecutive** codes the user typed. Search counters `c` from `start` to `start + lookahead` (inclusive) for the first where `hotp(c)` equals `codes[0]` and `hotp(c + 1)` equals `codes[1]`. Return `c + 2` (the next counter to expect), or `null` if none matches.',
    fn: 'resync',
    cases: [
      { args: ['12345678901234567890', [hotpRef(RFC_KEY, 7), hotpRef(RFC_KEY, 8)], 2, 10], expect: resyncRef(RFC_KEY, [hotpRef(RFC_KEY, 7), hotpRef(RFC_KEY, 8)], 2, 10) },
      { args: ['12345678901234567890', [hotpRef(RFC_KEY, 3), hotpRef(RFC_KEY, 5)], 0, 10], expect: null },
      { args: ['12345678901234567890', [hotpRef(RFC_KEY, 40), hotpRef(RFC_KEY, 41)], 0, 10], expect: null },
      { args: ['12345678901234567890', [hotpRef(RFC_KEY, 2), hotpRef(RFC_KEY, 3)], 2, 0], expect: 4 },
    ],
    starter: S('resync(secret, codes, start, lookahead)', "import { createHmac } from 'node:crypto';"),
    solution: code`
      import { createHmac } from 'node:crypto';

      function hotp(secret, counter) {
        const buf = Buffer.alloc(8);
        buf.writeBigUInt64BE(BigInt(counter));
        const mac = createHmac('sha1', secret).update(buf).digest();
        const o = mac[mac.length - 1] & 0x0f;
        const bin = ((mac[o] & 0x7f) << 24) | (mac[o + 1] << 16) | (mac[o + 2] << 8) | mac[o + 3];
        return String(bin % 1000000).padStart(6, '0');
      }

      export function resync(secret, codes, start, lookahead) {
        for (let c = start; c <= start + lookahead; c++) {
          if (hotp(secret, c) === codes[0] && hotp(secret, c + 1) === codes[1]) return c + 2;
        }
        return null;
      }
    `,
    hints: ['Requiring two consecutive codes makes an accidental match astronomically unlikely.', "Loop `c` from `start` to `start + lookahead` inclusive and return `c + 2` at the first counter where both `hotp(secret, c)` and `hotp(secret, c + 1)` match."],
    explanation: 'One six-digit code matches a random counter with probability 1 in a million per try, so searching a window with a single code risks false matches. Two consecutive codes drop that to 1 in 10^12. The bounded lookahead keeps the search cheap and limits how far an attacker can push the counter.',
    skills: ['authentication'],
  }),
]);

// ---------- Lesson 2: MFA flows ----------

const TRUST_SECRET = 'device-trust-key';
const deviceRef = (uid, dev, exp) => `${uid}.${dev}.${exp}.${hmacB64url(TRUST_SECRET, `trust:${uid}:${dev}:${exp}`)}`;
const REC_CODES = ['ABCD-EFGH', 'JKLM-NPQR', 'STUV-WXYZ'];

const mfaFlows = lesson('mfa-flows', 'MFA enrollment, verification, and recovery', `
## TOTP in a real login system

Computing a code is the easy part. The flow around it decides whether MFA actually protects anyone.

**Enrollment.** Generate a random 20-byte secret, show it as a QR code (\`otpauth://\` URI), and store it as **pending**. Only enable MFA after the user types a valid code. That proves the authenticator app really has the secret, so they are not locked out by a bad scan.

**Verification.**

- **Window**: accept the current step and one step either side (±30 s) to tolerate clock drift and slow typing.
- **Replay**: remember the last accepted step (\`lastUsedStep\`) and only accept codes from a strictly **later** step. Otherwise a code shoulder-surfed or phished a few seconds ago works again.
- **Throttle**: six digits is only a million possibilities. Lock MFA after a handful of failures.

**Login as a state machine.** After the password check, the user is not logged in yet. They are in an intermediate **mfa-pending** state that can only lead to "authenticated" (correct code) or "locked" (too many failures). A full session is issued only at the end.

**Recovery codes.** Generate about ten one-time codes at enrollment, show them once, and store only their **hashes**. Each works once. Normalize input (case, dashes, spaces) before hashing, because people type them by hand.

### Worked example: window plus replay

\`\`\`js
function verify(secret, code, nowSec, lastUsedStep) {
  const current = Math.floor(nowSec / 30);
  for (let step = current - 1; step <= current + 1; step++) {
    if (step <= lastUsedStep) continue;
    if (hotp(secret, step) === code) return step;
  }
  return null;
}
\`\`\`

Three candidate steps are tried. Any step at or before the last accepted one is skipped, which is the replay defense. On success the caller stores the returned step as the new \`lastUsedStep\`. In production the comparison should be constant-time too.

### Common mistakes

- Enabling MFA before the first code is confirmed.
- No replay protection, or comparing with \`<\` instead of \`<=\`.
- Unlimited attempts at the MFA step.
- Storing recovery codes in plain text, or letting one code work twice.
- Issuing the real session after the password step "and checking MFA later".
`, [
  quiz({
    slug: 'quiz-confirm-enrollment',
    prompt: 'Why should enrollment require the user to type a valid code before MFA is turned on?',
    options: [
      'It proves the authenticator really holds the secret, so a failed scan cannot lock the user out',
      'It makes the secret longer',
      'Authenticator apps need a first confirmed code to start their clocks in sync with the server\'s time',
      'It is required to generate recovery codes',
    ],
    answer: 0,
    hints: ['What happens if MFA is enabled but the app never saved the secret?'],
    skills: ['authentication'],
    explanation: 'Until a code verifies, you cannot know the user\'s app has the right secret. Confirming first turns a scanning mistake into a harmless retry instead of a support ticket and an account lockout.',
  }),
  flashcard({
    slug: 'card-totp-replay',
    front: 'How does a server stop a TOTP code from being used twice?',
    back: 'Store the step of the last accepted code (`lastUsedStep`) and only accept codes whose step is **strictly greater**.',
    explanation: 'Within a ±1 window, the same code stays valid for up to 90 seconds. Tracking the last step closes that replay window without storing every code.',
    skills: ['authentication'],
  }),
  stepsEx({
    slug: 'worked-window-replay',
    title: 'Window and replay in action',
    prompt: 'Window ±1 step. Ana\'s `lastUsedStep` is 1000. Predict each verification.',
    steps: [
      { text: 'The server\'s current step is **1002**. Ana types the code for step 1001 because her phone clock is a little slow.',
        question: 'Accepted?', options: ['Yes: 1001 is inside the window and greater than 1000', 'No: it is not the current step'], answer: 0 },
      { text: 'Step 1001 is within ±1 of 1002 and later than the last used step 1000, so it is accepted and `lastUsedStep` becomes 1001.',
        question: 'Five seconds later an attacker replays the same code (step 1001). Accepted?', options: ['No: 1001 is not greater than lastUsedStep 1001', 'Yes: still inside the window'], answer: 0 },
      { text: 'The replay fails because the check is `step > lastUsedStep`. With `>=` (or `<` in the skip test) the attacker would get in.',
        question: 'Ana logs in again at step 1002 with that step\'s code. Accepted?', options: ['Yes: 1002 > 1001', 'No: she already logged in this minute'], answer: 0 },
      { text: 'Fresh steps keep working. The only cost of replay protection is that one user cannot log in **twice with the same code**, which is the point.' },
    ],
    hints: ['Two conditions: inside the window, and strictly after the last used step.'],
    explanation: 'The window handles clock drift; `lastUsedStep` handles replay. Together they accept every honest code exactly once.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'verify-window',
    title: 'Verify with a window and replay check',
    prompt: 'Export `verifyTotp(secretB32, code, unixSeconds, window, lastUsedStep)`. If `code` is not exactly 6 digits, return `{ ok: false }`. Otherwise try steps from `current - window` to `current + window` (current = `floor(unixSeconds / 30)`), skipping any step `<= lastUsedStep` (`lastUsedStep` may be `-1`). Return `{ ok: true, step }` for the first match, else `{ ok: false }`. Use SHA-1, 6 digits.',
    fn: 'verifyTotp',
    cases: [
      { args: [DEMO, codeAt(STEP), NOW, 1, -1], expect: { ok: true, step: STEP } },
      { args: [DEMO, codeAt(STEP - 1), NOW, 1, -1], expect: { ok: true, step: STEP - 1 } },
      { args: [DEMO, codeAt(STEP + 1), NOW, 1, -1], expect: { ok: true, step: STEP + 1 } },
      { args: [DEMO, codeAt(STEP - 2), NOW, 1, -1], expect: { ok: false } },
      { args: [DEMO, codeAt(STEP - 2), NOW, 2, -1], expect: { ok: true, step: STEP - 2 } },
      { args: [DEMO, codeAt(STEP), NOW, 1, STEP], expect: { ok: false } },
      { args: [DEMO, codeAt(STEP + 1), NOW, 1, STEP], expect: { ok: true, step: STEP + 1 } },
      { args: [DEMO, '12345', NOW, 1, -1], expect: { ok: false } },
      { args: [DEMO, ' ' + codeAt(STEP), NOW, 1, -1], expect: { ok: false } },
    ],
    starter: S('verifyTotp(secretB32, code, unixSeconds, window, lastUsedStep)', "import { createHmac } from 'node:crypto';"),
    solution: code`
      import { createHmac } from 'node:crypto';

      const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
      function decode(text) {
        let bits = 0, value = 0;
        const out = [];
        for (const ch of text.replace(/[\\s=]/g, '').toUpperCase()) {
          value = (value << 5) | ALPHABET.indexOf(ch);
          bits += 5;
          if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
        }
        return Buffer.from(out);
      }
      function hotp(key, counter) {
        const buf = Buffer.alloc(8);
        buf.writeBigUInt64BE(BigInt(counter));
        const mac = createHmac('sha1', key).update(buf).digest();
        const o = mac[mac.length - 1] & 0x0f;
        const bin = ((mac[o] & 0x7f) << 24) | (mac[o + 1] << 16) | (mac[o + 2] << 8) | mac[o + 3];
        return String(bin % 1000000).padStart(6, '0');
      }

      export function verifyTotp(secretB32, code, unixSeconds, window, lastUsedStep) {
        if (typeof code !== 'string' || !/^\\d{6}$/.test(code)) return { ok: false };
        const key = decode(secretB32);
        const current = Math.floor(unixSeconds / 30);
        for (let step = current - window; step <= current + window; step++) {
          if (step <= lastUsedStep) continue;
          if (hotp(key, step) === code) return { ok: true, step };
        }
        return { ok: false };
      }
    `,
    hints: ['Validate the format with `/^\\d{6}$/` before doing any crypto.', 'Skip steps at or before `lastUsedStep` with `continue`.'],
    explanation: 'Returning the matched step lets the caller store it as the new `lastUsedStep`. Rejecting malformed input early (including a leading space) keeps the check strict; the UI can trim input before submitting.',
    skills: ['authentication'],
  }),
  codeEx({
    slug: 'enrollment',
    title: 'Pending, then enabled',
    prompt:
      'Export two pure functions (never mutate the input user):\n\n' +
      "- `startEnrollment(user, secretB32)`: return a copy with `mfa: { status: 'pending', secret: secretB32 }`. If MFA is already `'enabled'`, return `{ error: 'already-enabled' }` instead.\n" +
      "- `confirmEnrollment(user, code, nowSec, checkCode)`: `checkCode(secret, code, nowSec)` returns the matched step or `null`. If `user.mfa?.status !== 'pending'`, return `{ error: 'not-pending' }`. If the code fails, return `{ error: 'bad-code' }` and keep the pending state. On success return `{ user }` where `user.mfa` is `{ status: 'enabled', secret, lastUsedStep: step, enabledAt: nowSec }`.",
    starter: `export function startEnrollment(user, secretB32) {\n  // your code here\n}\n\nexport function confirmEnrollment(user, code, nowSec, checkCode) {\n  // your code here\n}\n`,
    solution: code`
      export function startEnrollment(user, secretB32) {
        if (user.mfa?.status === 'enabled') return { error: 'already-enabled' };
        return { ...user, mfa: { status: 'pending', secret: secretB32 } };
      }

      export function confirmEnrollment(user, code, nowSec, checkCode) {
        if (user.mfa?.status !== 'pending') return { error: 'not-pending' };
        const step = checkCode(user.mfa.secret, code, nowSec);
        if (step === null) return { error: 'bad-code' };
        return { user: { ...user, mfa: { status: 'enabled', secret: user.mfa.secret, lastUsedStep: step, enabledAt: nowSec } } };
      }
    `,
    tests: [
      t('start puts MFA in pending without mutating', `assert.equal(typeof mod.startEnrollment, 'function', 'export startEnrollment');
        const user = { id: 'u1', email: 'ana@x.com' };
        const next = mod.startEnrollment(user, 'JBSWY3DPEHPK3PXP');
        assert.deepStrictEqual(next, { id: 'u1', email: 'ana@x.com', mfa: { status: 'pending', secret: 'JBSWY3DPEHPK3PXP' } });
        assert.equal(user.mfa, undefined);
        assert.deepStrictEqual(mod.startEnrollment({ id: 'u1', mfa: { status: 'enabled', secret: 'X' } }, 'Y'), { error: 'already-enabled' });
        assert.equal(mod.startEnrollment({ id: 'u1', mfa: { status: 'pending', secret: 'OLD' } }, 'NEW').mfa.secret, 'NEW', 'restarting a pending enrollment replaces the secret');`),
      t('confirm enables only with a valid code', `assert.equal(typeof mod.confirmEnrollment, 'function', 'export confirmEnrollment');
        const pending = { id: 'u1', mfa: { status: 'pending', secret: 'S' } };
        const calls = [];
        const checkCode = (secret, code, now) => { calls.push([secret, code, now]); return code === '123456' ? 777 : null; };
        assert.deepStrictEqual(mod.confirmEnrollment(pending, '000000', 100, checkCode), { error: 'bad-code' });
        assert.deepStrictEqual(mod.confirmEnrollment(pending, '123456', 100, checkCode), { user: { id: 'u1', mfa: { status: 'enabled', secret: 'S', lastUsedStep: 777, enabledAt: 100 } } });
        assert.deepStrictEqual(calls, [['S', '000000', 100], ['S', '123456', 100]]);
        assert.deepStrictEqual(pending.mfa, { status: 'pending', secret: 'S' });
        assert.deepStrictEqual(mod.confirmEnrollment({ id: 'u2' }, '123456', 100, checkCode), { error: 'not-pending' });
        assert.deepStrictEqual(mod.confirmEnrollment({ id: 'u3', mfa: { status: 'enabled', secret: 'S' } }, '123456', 100, checkCode), { error: 'not-pending' });`),
      { name: "restarting a pending enrollment, and enabled users", code: "assert.equal(typeof mod.startEnrollment, 'function', 'export startEnrollment');\nassert.equal(typeof mod.confirmEnrollment, 'function', 'export confirmEnrollment');\nconst fresh = Object.freeze({ id: 'u3', email: 'c@x.com' });\nassert.deepStrictEqual(mod.startEnrollment(fresh, 'AAA'), { id: 'u3', email: 'c@x.com', mfa: { status: 'pending', secret: 'AAA' } });\nconst pending = Object.freeze({ id: 'u3', mfa: Object.freeze({ status: 'pending', secret: 'OLD' }) });\nassert.deepStrictEqual(mod.startEnrollment(pending, 'NEW'), { id: 'u3', mfa: { status: 'pending', secret: 'NEW' } });\nconst enabled = Object.freeze({ id: 'u4', mfa: Object.freeze({ status: 'enabled', secret: 'S', lastUsedStep: 1, enabledAt: 1 }) });\nassert.deepStrictEqual(mod.startEnrollment(enabled, 'X'), { error: 'already-enabled' });\nlet called = false;\nassert.deepStrictEqual(mod.confirmEnrollment(enabled, '123456', 5, () => { called = true; return 1; }), { error: 'not-pending' });\nassert.equal(called, false, 'do not check codes for a user who is not pending');" },
    ],
    hints: ['Optional chaining (`user.mfa?.status`) handles users who never started enrollment.', 'Store the confirming step as `lastUsedStep` so that code cannot be replayed at the first login.'],
    explanation: 'A two-phase enrollment means the secret is only trusted after the user proves their app computes it. Recording the confirming step as `lastUsedStep` closes a small gap: the code typed during setup cannot be reused to log in.',
    skills: ['authentication', 'immutability'],
  }),
  fnEx({
    slug: 'format-recovery-codes',
    title: 'Format recovery codes',
    difficulty: 1,
    prompt: 'Export `formatRecoveryCodes(hexList)`. Each entry is 5 random bytes in hex. Encode each as RFC 4648 base32 (exactly 8 characters for 5 bytes) and format it as `XXXX-XXXX`.',
    fn: 'formatRecoveryCodes',
    cases: [
      { args: [['0000000000', 'ffffffffff', '48656c6c6f']], expect: ['0000000000', 'ffffffffff', '48656c6c6f'].map((h) => { const s = base32Encode(Buffer.from(h, 'hex')); return `${s.slice(0, 4)}-${s.slice(4)}`; }) },
      { args: [['0123456789', 'deadbeef00']], expect: ['0123456789', 'deadbeef00'].map((h) => { const s = base32Encode(Buffer.from(h, 'hex')); return `${s.slice(0, 4)}-${s.slice(4)}`; }) },
      { args: [[]], expect: [] },
    ],
    starter: S('formatRecoveryCodes(hexList)'),
    solution: code`
      const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

      function base32(bytes) {
        let bits = 0, value = 0, out = '';
        for (const b of bytes) {
          value = (value << 8) | b;
          bits += 8;
          while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
        }
        if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
        return out;
      }

      export function formatRecoveryCodes(hexList) {
        return hexList.map((hex) => {
          const s = base32(Buffer.from(hex, 'hex'));
          return s.slice(0, 4) + '-' + s.slice(4);
        });
      }
    `,
    hints: ['Encoding is the mirror of decoding: push 8 bits per byte, pop 5 bits per character.', 'Five bytes are 40 bits, exactly eight base32 characters, so no padding is needed.'],
    explanation: 'Forty random bits per code is plenty for a one-time code that is also rate-limited. Base32 avoids lookalike characters, and the dash makes codes easier to read aloud and copy by hand.',
    skills: ['authentication'],
  }),
  codeEx({
    slug: 'use-recovery-code',
    title: 'Redeem a recovery code',
    prompt:
      "Export `useRecoveryCode(user, input)`. `user.recoveryHashes` is an array of SHA-256 hex digests of **normalized** codes (dashes and whitespace removed, upper-case). Normalize `input` the same way and hash it. If it matches one entry, return `{ ok: true, user: <copy without that hash>, remaining: <count> }`. Otherwise return `{ ok: false }`. Never mutate the input user.",
    starter: S('useRecoveryCode(user, input)', "import { createHash } from 'node:crypto';"),
    solution: code`
      import { createHash } from 'node:crypto';

      export function useRecoveryCode(user, input) {
        const normalized = String(input ?? '').replace(/[-\\s]/g, '').toUpperCase();
        if (!normalized) return { ok: false };
        const hash = createHash('sha256').update(normalized).digest('hex');
        const idx = user.recoveryHashes.indexOf(hash);
        if (idx < 0) return { ok: false };
        const recoveryHashes = user.recoveryHashes.filter((_, i) => i !== idx);
        return { ok: true, user: { ...user, recoveryHashes }, remaining: recoveryHashes.length };
      }
    `,
    tests: [
      t('codes work once, in any formatting', `${has('useRecoveryCode')}
        const user = { id: 'u1', recoveryHashes: ${JSON.stringify(REC_CODES.map(recHash))} };
        const r1 = mod.useRecoveryCode(user, 'jklm npqr');
        assert.equal(r1.ok, true); assert.equal(r1.remaining, 2);
        assert.deepStrictEqual(r1.user.recoveryHashes, ${JSON.stringify([REC_CODES[0], REC_CODES[2]].map(recHash))});
        assert.equal(user.recoveryHashes.length, 3, 'input not mutated');
        assert.deepStrictEqual(mod.useRecoveryCode(r1.user, 'JKLM-NPQR'), { ok: false }, 'single use');
        const r2 = mod.useRecoveryCode(r1.user, ' abcd-efgh ');
        assert.equal(r2.ok, true); assert.equal(r2.remaining, 1);`),
      t('wrong and empty input', `${has('useRecoveryCode')}
        const user = { id: 'u1', recoveryHashes: ${JSON.stringify(REC_CODES.map(recHash))} };
        for (const bad of ['ABCD-EFGX', '', '----', undefined, ${JSON.stringify(recHash(REC_CODES[0]))}])
          assert.deepStrictEqual(mod.useRecoveryCode(user, bad), { ok: false });`),
      { name: "whitespace and dashes are normalized; used codes are gone", code: "assert.equal(typeof mod.useRecoveryCode, 'function', 'export a function named useRecoveryCode');\nconst { createHash } = await import('node:crypto');\nconst h = (s) => createHash('sha256').update(s).digest('hex');\nconst user = Object.freeze({ id: 'u1', recoveryHashes: Object.freeze([h('ABCD1234'), h('ZZZZ9999')]) });\nconst r1 = mod.useRecoveryCode(user, ' abcd-1234 ');\nassert.deepStrictEqual(r1, { ok: true, user: { id: 'u1', recoveryHashes: [h('ZZZZ9999')] }, remaining: 1 });\nassert.deepStrictEqual(mod.useRecoveryCode(r1.user, 'ABCD1234'), { ok: false }, 'a used code is gone');\nconst r2 = mod.useRecoveryCode(r1.user, 'zzzz\\t99-99\\n');\nassert.equal(r2.ok, true);\nassert.equal(r2.remaining, 0);\nassert.deepStrictEqual(r2.user.recoveryHashes, []);" },
    ],
    hints: ['Normalize with `replace(/[-\\s]/g, "").toUpperCase()`.', 'Use `filter` with the index to build the copy without the used hash.'],
    explanation: 'Hashing recovery codes means a database leak does not hand out MFA bypasses. Normalizing input accepts the many ways people retype a code, and presenting the stored hash itself fails, which shows the lookup really hashes its input.',
    skills: ['authentication', 'tokens'],
  }),
  parsonsEx({
    slug: 'parsons-login-reducer',
    title: 'The login state machine',
    prompt: 'Arrange the lines into `onPasswordOk(state, event)`: from `anonymous`, a correct password leads to `mfa-pending` for MFA users and to `authenticated` otherwise. Other states ignore the event.',
    lines: [
      'function onPasswordOk(state, event) {',
      "  if (state.stage !== 'anonymous') return state;",
      '  if (event.mfaEnabled) {',
      "    return { stage: 'mfa-pending', userId: event.userId, attempts: 0 };",
      '  }',
      "  return { stage: 'authenticated', userId: event.userId };",
      '}',
    ],
    distractors: ["  return { stage: 'authenticated', userId: event.userId, mfa: 'later' };"],
    hints: ['Guard the starting state first.'],
    explanation: 'The guard keeps the event from doing anything outside its valid state. MFA users stop at `mfa-pending`, which has no session attached; "authenticate now, check MFA later" (the distractor) is how MFA gets bypassed.',
    skills: ['authentication', 'reducers'],
  }),
  spotEx({
    slug: 'spot-replay-check',
    title: 'Codes that work twice',
    prompt: 'A pentester logs in with a code, then immediately logs in **again with the same code** from another machine, and both succeed. Click the buggy line.',
    code: code`
      function verifyCode(key, code, nowSec, lastUsedStep) {
        const current = Math.floor(nowSec / 30);
        for (let step = current - 1; step <= current + 1; step++) {
          if (step < lastUsedStep) continue;
          if (hotp(key, step) === code) return step;
        }
        return null;
      }`,
    bugLines: [4],
    hints: ['After the first login, `lastUsedStep` equals the code\'s step. Is that step skipped?'],
    explanation: 'Line 4 skips only steps strictly before `lastUsedStep`, so the step that was just used is tried again and matches. It must be `step <= lastUsedStep`, which accepts each step at most once.',
    skills: ['debugging', 'authentication'],
  }),
  fnEx({
    slug: 'login-reducer',
    title: 'Model login as a reducer',
    prompt:
      'Export `loginReducer(state, event)` returning the next state:\n\n' +
      "- `{ type: 'password-ok', userId, mfaEnabled }` from `anonymous`: `{ stage: 'mfa-pending', userId, attempts: 0 }` if `mfaEnabled`, else `{ stage: 'authenticated', userId }`.\n" +
      "- `{ type: 'mfa-ok' }` from `mfa-pending`: `{ stage: 'authenticated', userId }`.\n" +
      "- `{ type: 'mfa-fail' }` from `mfa-pending`: increment `attempts`; at 5 attempts return `{ stage: 'locked', userId }`.\n" +
      "- `{ type: 'logout' }` from any stage: `{ stage: 'anonymous' }`.\n" +
      '- Anything else: return `state` unchanged.',
    fn: 'loginReducer',
    cases: [
      { args: [{ stage: 'anonymous' }, { type: 'password-ok', userId: 'u1', mfaEnabled: true }], expect: { stage: 'mfa-pending', userId: 'u1', attempts: 0 } },
      { args: [{ stage: 'anonymous' }, { type: 'password-ok', userId: 'u2', mfaEnabled: false }], expect: { stage: 'authenticated', userId: 'u2' } },
      { args: [{ stage: 'mfa-pending', userId: 'u1', attempts: 2 }, { type: 'mfa-ok' }], expect: { stage: 'authenticated', userId: 'u1' } },
      { args: [{ stage: 'mfa-pending', userId: 'u1', attempts: 2 }, { type: 'mfa-fail' }], expect: { stage: 'mfa-pending', userId: 'u1', attempts: 3 } },
      { args: [{ stage: 'mfa-pending', userId: 'u1', attempts: 4 }, { type: 'mfa-fail' }], expect: { stage: 'locked', userId: 'u1' } },
      { args: [{ stage: 'anonymous' }, { type: 'mfa-ok' }], expect: { stage: 'anonymous' } },
      { args: [{ stage: 'locked', userId: 'u1' }, { type: 'mfa-ok' }], expect: { stage: 'locked', userId: 'u1' } },
      { args: [{ stage: 'authenticated', userId: 'u1' }, { type: 'password-ok', userId: 'u9', mfaEnabled: false }], expect: { stage: 'authenticated', userId: 'u1' } },
      { args: [{ stage: 'mfa-pending', userId: 'u1', attempts: 1 }, { type: 'logout' }], expect: { stage: 'anonymous' } },
    ],
    starter: S('loginReducer(state, event)'),
    solution: code`
      export function loginReducer(state, event) {
        if (event.type === 'logout') return { stage: 'anonymous' };
        if (state.stage === 'anonymous' && event.type === 'password-ok') {
          return event.mfaEnabled
            ? { stage: 'mfa-pending', userId: event.userId, attempts: 0 }
            : { stage: 'authenticated', userId: event.userId };
        }
        if (state.stage === 'mfa-pending') {
          if (event.type === 'mfa-ok') return { stage: 'authenticated', userId: state.userId };
          if (event.type === 'mfa-fail') {
            const attempts = state.attempts + 1;
            return attempts >= 5 ? { stage: 'locked', userId: state.userId } : { ...state, attempts };
          }
        }
        return state;
      }
    `,
    hints: ['Handle `logout` first, since it applies from every stage.', 'Each event is only meaningful in one stage; otherwise return `state`.'],
    explanation: 'Making login an explicit state machine means "authenticated" is reachable only through the allowed paths. The `locked` stage cannot be left by `mfa-ok`, so an attacker who keeps guessing cannot get lucky after the limit.',
    skills: ['authentication', 'reducers'],
  }),
  matchEx({
    slug: 'match-mfa-methods',
    title: 'Second factors and their weak spots',
    prompt: 'Match each second factor with its main weakness or strength.',
    pairs: [
      ['SMS codes', 'SIM-swap and interception risk'],
      ['TOTP app', 'Phishable: a fake page can relay the code'],
      ['WebAuthn / passkeys', 'Phishing-resistant, bound to the real origin'],
      ['Recovery codes', 'Must be stored safely and used once'],
      ['Push approval', 'Fatigue: users tap approve on spam prompts'],
    ],
    hints: ['Only one of these binds the credential to the website\'s origin.'],
    explanation: 'Every factor beats a password alone, but they fail differently. TOTP stops credential stuffing but not a real-time phishing proxy; WebAuthn signs a challenge tied to the site\'s origin, so a lookalike domain gets nothing usable.',
    skills: ['authentication'],
  }),
  fillEx({
    slug: 'fill-mfa-terms',
    title: 'MFA vocabulary',
    mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Accepting the current step and one step on each side tolerates clock ___. Refusing a code whose step is not later than the last accepted one prevents ___ attacks. One-time codes shown at enrollment for when the phone is lost are called ___ codes.',
    blanks: [['drift', 'skew'], ['replay'], ['recovery', 'backup']],
    hints: ['The last blank has two common names.'],
    explanation: 'The window handles drift between phone and server clocks, `lastUsedStep` handles replay, and recovery (backup) codes are the escape hatch when the authenticator is gone.',
    skills: ['authentication'],
  }),
  codeEx({
    slug: 'mfa-verifier',
    title: 'Challenge: the MFA step of login',
    difficulty: 3,
    prompt:
      'Export `createMfaVerifier({ clock, maxAttempts = 5, window = 1 })` (`clock.now()` returns **ms**). Return `{ verify(user, input) }`, a pure step that never mutates `user` and returns a new one. `user` is `{ id, mfa: { secret, lastUsedStep }, recoveryHashes, failed }` (secret in base32; `recoveryHashes` are SHA-256 hex of normalized codes: dashes/whitespace removed, upper-case).\n\n' +
      "1. If `user.failed >= maxAttempts`: return `{ ok: false, error: 'locked', user }`.\n" +
      '2. If `input` is exactly 6 digits: check TOTP (SHA-1, 30 s steps, ±`window`), skipping steps `<= lastUsedStep`. On a match return `{ ok: true, method: \'totp\', user }` with `lastUsedStep` set to the matched step and `failed` reset to 0.\n' +
      "3. Otherwise treat `input` as a recovery code. On a match return `{ ok: true, method: 'recovery', user }` with that hash removed and `failed` reset to 0.\n" +
      "4. Anything else: `{ ok: false, error: 'bad-code', user }` with `failed` incremented.",
    starter: S('createMfaVerifier({ clock, maxAttempts = 5, window = 1 })', "import { createHash, createHmac } from 'node:crypto';"),
    solution: code`
      import { createHash, createHmac } from 'node:crypto';

      const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
      function decode(text) {
        let bits = 0, value = 0;
        const out = [];
        for (const ch of text.replace(/[\\s=]/g, '').toUpperCase()) {
          value = (value << 5) | ALPHABET.indexOf(ch);
          bits += 5;
          if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
        }
        return Buffer.from(out);
      }
      function hotp(key, counter) {
        const buf = Buffer.alloc(8);
        buf.writeBigUInt64BE(BigInt(counter));
        const mac = createHmac('sha1', key).update(buf).digest();
        const o = mac[mac.length - 1] & 0x0f;
        const bin = ((mac[o] & 0x7f) << 24) | (mac[o + 1] << 16) | (mac[o + 2] << 8) | mac[o + 3];
        return String(bin % 1000000).padStart(6, '0');
      }

      export function createMfaVerifier({ clock, maxAttempts = 5, window = 1 }) {
        return {
          verify(user, input) {
            if (user.failed >= maxAttempts) return { ok: false, error: 'locked', user };
            const text = String(input ?? '');
            if (/^\\d{6}$/.test(text)) {
              const key = decode(user.mfa.secret);
              const current = Math.floor(clock.now() / 1000 / 30);
              for (let step = current - window; step <= current + window; step++) {
                if (step <= user.mfa.lastUsedStep) continue;
                if (hotp(key, step) === text)
                  return { ok: true, method: 'totp', user: { ...user, mfa: { ...user.mfa, lastUsedStep: step }, failed: 0 } };
              }
            } else {
              const normalized = text.replace(/[-\\s]/g, '').toUpperCase();
              const hash = createHash('sha256').update(normalized).digest('hex');
              const idx = normalized ? user.recoveryHashes.indexOf(hash) : -1;
              if (idx >= 0)
                return { ok: true, method: 'recovery', user: { ...user, recoveryHashes: user.recoveryHashes.filter((_, i) => i !== idx), failed: 0 } };
            }
            return { ok: false, error: 'bad-code', user: { ...user, failed: user.failed + 1 } };
          },
        };
      }
    `,
    tests: [
      t('TOTP success, replay, and window', `${has('createMfaVerifier')}
        let now = ${NOW * 1000}; const clock = { now: () => now };
        const v = mod.createMfaVerifier({ clock });
        const user = { id: 'u1', mfa: { secret: ${JSON.stringify(DEMO)}, lastUsedStep: -1 }, recoveryHashes: [], failed: 2 };
        const r1 = v.verify(user, ${JSON.stringify(codeAt(STEP))});
        assert.deepStrictEqual(r1, { ok: true, method: 'totp', user: { ...user, mfa: { secret: ${JSON.stringify(DEMO)}, lastUsedStep: ${STEP} }, failed: 0 } });
        assert.equal(user.failed, 2, 'input not mutated');
        const r2 = v.verify(r1.user, ${JSON.stringify(codeAt(STEP))});
        assert.equal(r2.ok, false, 'replay rejected'); assert.equal(r2.error, 'bad-code'); assert.equal(r2.user.failed, 1);
        const r3 = v.verify(r1.user, ${JSON.stringify(codeAt(STEP + 1))});
        assert.equal(r3.ok, true, 'next step accepted early (window)');
        assert.equal(v.verify(user, ${JSON.stringify(codeAt(STEP + 2))}).ok, false, 'outside the window');`),
      t('recovery codes as a fallback', `${has('createMfaVerifier')}
        const v = mod.createMfaVerifier({ clock: { now: () => ${NOW * 1000} } });
        const user = { id: 'u1', mfa: { secret: ${JSON.stringify(DEMO)}, lastUsedStep: -1 }, recoveryHashes: ${JSON.stringify(REC_CODES.map(recHash))}, failed: 1 };
        const r = v.verify(user, 'stuv-wxyz');
        assert.deepStrictEqual(r, { ok: true, method: 'recovery', user: { ...user, recoveryHashes: ${JSON.stringify(REC_CODES.slice(0, 2).map(recHash))}, failed: 0 } });
        assert.deepStrictEqual(v.verify(r.user, 'STUV-WXYZ'), { ok: false, error: 'bad-code', user: { ...r.user, failed: 1 } });`),
      t('lockout after maxAttempts', `${has('createMfaVerifier')}
        const v = mod.createMfaVerifier({ clock: { now: () => ${NOW * 1000} }, maxAttempts: 3 });
        let user = { id: 'u1', mfa: { secret: ${JSON.stringify(DEMO)}, lastUsedStep: -1 }, recoveryHashes: ${JSON.stringify(REC_CODES.map(recHash))}, failed: 0 };
        for (const guess of ['000000', 'nope', '']) { const r = v.verify(user, guess); assert.equal(r.error, 'bad-code'); user = r.user; }
        assert.equal(user.failed, 3);
        assert.deepStrictEqual(v.verify(user, ${JSON.stringify(codeAt(STEP))}), { ok: false, error: 'locked', user });
        assert.deepStrictEqual(v.verify(user, 'ABCD-EFGH'), { ok: false, error: 'locked', user }, 'recovery codes are locked too');`),
    ],
    hints: ['Check the lock first, before any comparison runs.', 'Six digits means TOTP; anything else goes down the recovery-code path.'],
    explanation: 'This step ties the lesson together: windowed TOTP with replay protection, one-time hashed recovery codes, and a shared failure counter. Locking both paths together matters, because otherwise an attacker blocked from guessing TOTP codes could switch to guessing recovery codes.',
    skills: ['authentication'],
  }),
  codeEx({
    slug: 'trusted-device',
    title: '"Remember this device for 30 days"',
    reviewOf: ref(M, 'mfa-flows', 'mfa-verifier'),
    prompt:
      'Many apps skip the MFA prompt on a device that passed it recently. Export:\n\n' +
      '- `trustDevice(userId, deviceId, expSec, secret)` returning `<userId>.<deviceId>.<expSec>.<mac>`, where mac is base64url HMAC-SHA256 of `"trust:" + userId + ":" + deviceId + ":" + expSec`.\n' +
      "- `isTrusted(cookie, userId, nowSec, secret, revoked)` returning `true` only if the cookie has 4 parts, the MAC verifies (constant-time, length-checked), its userId equals `userId` (the user who just passed the password step), `nowSec < expSec`, and the deviceId is not in the `revoked` array.\n\n" +
      'Ids contain only letters, digits, `-` and `_`.',
    starter: `import { createHmac, timingSafeEqual } from 'node:crypto';\n\nexport function trustDevice(userId, deviceId, expSec, secret) {\n  // your code here\n}\n\nexport function isTrusted(cookie, userId, nowSec, secret, revoked) {\n  // your code here\n}\n`,
    solution: code`
      import { createHmac, timingSafeEqual } from 'node:crypto';

      const mac = (secret, u, d, e) => createHmac('sha256', secret).update('trust:' + u + ':' + d + ':' + e).digest('base64url');

      export function trustDevice(userId, deviceId, expSec, secret) {
        return userId + '.' + deviceId + '.' + expSec + '.' + mac(secret, userId, deviceId, expSec);
      }

      export function isTrusted(cookie, userId, nowSec, secret, revoked) {
        const parts = String(cookie ?? '').split('.');
        if (parts.length !== 4) return false;
        const [u, d, e, sig] = parts;
        const expected = Buffer.from(mac(secret, u, d, e));
        const given = Buffer.from(sig);
        if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;
        if (u !== userId) return false;
        if (!(nowSec < Number(e))) return false;
        return !revoked.includes(d);
      }
    `,
    tests: [
      t('issues the documented format', `assert.equal(typeof mod.trustDevice, 'function', 'export trustDevice');
        assert.equal(mod.trustDevice('u1', 'laptop-1', 5000, ${JSON.stringify(TRUST_SECRET)}), ${JSON.stringify(deviceRef('u1', 'laptop-1', 5000))});`),
      t('checks signature, user, expiry, and revocation', `assert.equal(typeof mod.isTrusted, 'function', 'export isTrusted');
        const c = ${JSON.stringify(deviceRef('u1', 'laptop-1', 5000))}; const k = ${JSON.stringify(TRUST_SECRET)};
        assert.equal(mod.isTrusted(c, 'u1', 4999, k, []), true);
        assert.equal(mod.isTrusted(c, 'u1', 5000, k, []), false, 'expired');
        assert.equal(mod.isTrusted(c, 'u2', 100, k, []), false, 'another user cannot borrow the cookie');
        assert.equal(mod.isTrusted(c, 'u1', 100, k, ['laptop-1']), false, 'revoked device');
        assert.equal(mod.isTrusted(c.replace('.5000.', '.9999999999.'), 'u1', 100, k, []), false, 'extended expiry breaks the MAC');
        assert.equal(mod.isTrusted(c, 'u1', 100, 'other-key', []), false);
        assert.equal(mod.isTrusted('u1.laptop-1.5000', 'u1', 100, k, []), false);
        assert.equal(mod.isTrusted(undefined, 'u1', 100, k, []), false);`),
      { name: "round trip, a swapped device id, and a truncated MAC", code: "assert.equal(typeof mod.trustDevice, 'function', 'export trustDevice');\nassert.equal(typeof mod.isTrusted, 'function', 'export isTrusted');\nconst k = 'key-2';\nconst c = mod.trustDevice('user_7', 'phone-a_1', 9000, k);\nassert.equal(c.split('.').length, 4);\nassert.equal(mod.isTrusted(c, 'user_7', 8999, k, []), true);\nassert.equal(mod.isTrusted(c, 'user_7', 100, k, ['other']), true);\nassert.equal(mod.isTrusted(c.replace('phone-a_1', 'phone-b_1'), 'user_7', 100, k, []), false, 'the MAC covers the device id');\nassert.equal(mod.isTrusted(c.slice(0, -2), 'user_7', 100, k, []), false, 'a shortened MAC is rejected without throwing');" },
    ],
    hints: ['The MAC must cover user, device, and expiry, or one of them could be edited.', 'Check that the cookie belongs to the user who just entered their password.'],
    explanation: 'A trusted-device cookie is a signed claim that this browser passed MFA for this user until a given time. Binding it to the user stops a shared computer from skipping MFA for everyone, and a revocation list lets users and support cut off a lost laptop.',
    skills: ['authentication', 'tokens'],
  }),
]);

export default module_(M, 'Multi-Factor Authentication with TOTP', [hotpTotp, mfaFlows]);
