import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, CLOCK, hmacHex } from './_api.mjs';
import { timingSafeSpy } from '../_timing.mjs';

const M = 'webhooks';

const SECRET = 'whsec_test_123';
const OLD_SECRET = 'whsec_old_999';
const TS = 1760000000;
const BODY = '{"id":"evt_1","type":"invoice.paid","data":{"object":{"id":"in_1","amount_paid":4200}}}';
const SIG = hmacHex(SECRET, `${TS}.${BODY}`);
const SIG_OLD = hmacHex(OLD_SECRET, `${TS}.${BODY}`);
const HEADER = `t=${TS},v1=${SIG}`;
const hub = (secret, body) => 'sha256=' + hmacHex(secret, body);

// Test-side signing helper (a fake provider), pasted into test bodies.
const SIGNER = `
const { createHmac } = await import('node:crypto');
const signHeader = (secret, ts, body) => 't=' + ts + ',v1=' + createHmac('sha256', secret).update(ts + '.' + body).digest('hex');
`;

// ---------- Lesson 7: verifying webhook signatures ----------

const signatures = lesson('signatures', 'Verifying webhook signatures', `
## Who is knocking?

A webhook is the provider calling **you**: "invoice paid", "shipment delivered". Your endpoint is a public URL, so anyone can POST to it. Without verification, an attacker can send \`{"type":"invoice.paid"}\` and get goods for free.

Providers sign each delivery with a **shared secret** using HMAC-SHA256. A common scheme (Stripe-like) sends a header such as:

\`\`\`
webhook-signature: t=1760000000,v1=5257a869e7ecebeda32affa62cdca3fa51cad7e77a0e56ff536d0ce8e108d8bd
\`\`\`

where \`v1 = hex(HMAC_SHA256(secret, t + "." + rawBody))\`. Another common scheme (GitHub-like) is \`x-hub-signature-256: sha256=<hex of HMAC over the raw body>\`.

The system-design course on API platforms covers the **provider** side: subscriptions, delivery logs, retries. This lesson is the **consumer** side: proving each delivery is genuine.

## Three rules

1. **Sign the raw bytes.** Compute the HMAC over the exact body you received, before any JSON parsing. \`JSON.stringify(JSON.parse(body))\` can change spacing, key order, or number formatting, and then the signature never matches.
2. **Compare in constant time.** Use \`crypto.timingSafeEqual\`, not \`===\`. An ordinary comparison stops at the first different character, which leaks how much of a guess was right.
3. **Accept any listed signature.** During a secret rotation the header can carry several \`v1\` values, one per active secret.

### Worked example

\`\`\`js
import { createHmac, timingSafeEqual } from 'node:crypto';

function verify(rawBody, header, secret) {
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=')));   // { t, v1 } (first v1 only)
  const expected = createHmac('sha256', secret).update(parts.t + '.' + rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(parts.v1 ?? '');
  return a.length === b.length && timingSafeEqual(a, b);
}
\`\`\`

The signed string joins the timestamp and the raw body with a dot. The length check comes first because \`timingSafeEqual\` throws on buffers of different lengths. (This short version keeps only one \`v1\`. The exercises below handle several.) All HMAC in this course runs for real with \`node:crypto\`, and the "provider" that signs test deliveries is a plain-JS fake.

### Common mistakes

- Verifying \`JSON.stringify(req.body)\` after a JSON body parser has already run.
- Comparing signatures with \`===\`.
- Calling \`timingSafeEqual\` without checking lengths, which throws on a short signature.
- Logging the webhook secret, or using the same secret for every environment.
`, [
  quiz({
    slug: 'quiz-raw-body',
    prompt: 'Your framework parses JSON bodies automatically. Why must webhook verification use the **raw** body instead of `JSON.stringify(req.body)`?',
    options: [
      'Re-serializing can change whitespace, key order, or number formatting, so the bytes differ from what the provider signed',
      'JSON.stringify is too slow for webhooks',
      'The raw body is encrypted with the webhook secret, and it must be decrypted first before the parsed JSON can match the signed bytes',
      'Parsed bodies lose the event id',
    ],
    answer: 0,
    hints: ['An HMAC is computed over exact bytes.'],
    explanation: 'HMAC changes completely if a single byte changes. `{"a": 1}` and `{"a":1}` are the same JSON value but different bytes, so you must keep the raw body for verification and parse it only afterward.',
  }),
  flashcard({
    slug: 'card-hmac-purpose',
    front: 'What does an HMAC signature on a webhook prove?',
    back: 'That the sender knows the shared secret and that the body was not changed in transit. It does **not** stop an attacker from replaying a captured, genuine delivery; that needs a timestamp check and event-id dedupe.',
    explanation: 'Authenticity and freshness are separate properties. The next lesson adds freshness.',
  }),
  outputEx({
    slug: 'output-reserialized',
    title: 'Same JSON, different bytes',
    code: code`
      import { createHmac } from 'node:crypto';
      const secret = 'whsec_demo';
      const raw = '{"id": "evt_1", "amount": 10.50}';
      const sign = (body) => createHmac('sha256', secret).update(body).digest('hex');
      const reserialized = JSON.stringify(JSON.parse(raw));
      console.log(reserialized);
      console.log(sign(raw) === sign(raw));
      console.log(sign(raw) === sign(reserialized));`,
    hints: ['Look at what `JSON.stringify` does to the spaces and to `10.50`.'],
    explanation: 'Parsing and re-serializing drops the spaces and turns `10.50` into `10.5`. The value is the same, but the bytes differ, so the HMAC over the re-serialized string no longer matches the one the provider computed over the raw body.',
  }),
  stepsEx({
    slug: 'worked-verify-signature',
    title: 'Verifying one delivery',
    prompt: 'A delivery arrives with header `webhook-signature: t=1760000000,v1=9f2c...` and a raw body `{"id":"evt_1",...}`. Your secret is `whsec_test_123`. Walk through the check.',
    steps: [
      { text: 'Split the header on commas, then each piece on the first `=`. You get `t = "1760000000"` and one `v1` value.',
        question: 'Which string do you feed into the HMAC?', options: ['`"1760000000." + rawBody`', '`rawBody` only', '`"v1=" + rawBody`'], answer: 0 },
      { text: 'This scheme signs the timestamp and the raw body joined by a dot, which binds the timestamp to the body so it cannot be swapped.',
        question: 'How should you compare your HMAC with the `v1` value?', options: ['Length check, then `timingSafeEqual` on the two buffers', '`expected === v1`', '`expected.includes(v1)`'], answer: 0 },
      { text: 'Compute `createHmac("sha256", secret).update(signedString).digest("hex")`, check both strings have the same length, then compare with `timingSafeEqual`.',
        question: 'The header has two `v1` values because the provider is rotating secrets. What should you do?', options: ['Accept the delivery if any `v1` matches', 'Require both to match', 'Reject it as malformed with a 400 response'], answer: 0 },
      { text: 'During a rotation, the provider signs with the old and the new secret. Accepting any match lets you switch secrets without dropping deliveries. Only after a match do you `JSON.parse` the body and act on it.' },
    ],
    hints: ['Verification happens before parsing, on exact bytes.'],
    explanation: 'Parse the header, rebuild the signed string, HMAC it, and compare in constant time against every candidate. Each step guards against a specific attack: forged bodies, timing leaks, and swapped timestamps.',
  }),
  fnEx({
    slug: 'sign-payload',
    title: 'Compute a webhook signature',
    prompt: "Export `signPayload(secret, timestamp, rawBody)` returning the hex HMAC-SHA256 of `timestamp + '.' + rawBody` with `secret` as the key. Use `createHmac` from `node:crypto`.",
    fn: 'signPayload',
    cases: [
      { args: [SECRET, TS, BODY], expect: SIG },
      { args: ['k', 0, ''], expect: hmacHex('k', '0.') },
      { args: [OLD_SECRET, 1760000300, '{"ok":true}'], expect: hmacHex(OLD_SECRET, '1760000300.{"ok":true}') },
    ],
    starter: S('signPayload(secret, timestamp, rawBody)', "import { createHmac } from 'node:crypto';"),
    solution: code`
      import { createHmac } from 'node:crypto';

      export function signPayload(secret, timestamp, rawBody) {
        return createHmac('sha256', secret).update(timestamp + '.' + rawBody).digest('hex');
      }
    `,
    hints: ['`createHmac(algorithm, key).update(data).digest("hex")`.', "Sign the exact string `timestamp + '.' + rawBody`, so the timestamp is covered by the signature too."],
    explanation: 'This is the computation both sides run. The provider signs; you recompute and compare. Including the timestamp in the signed string means an attacker cannot reuse a signature with a fresher timestamp.',
    skills: ['webhook-security'],
  }),
  fnEx({
    slug: 'parse-signature-header',
    title: 'Parse a signature header',
    prompt: "Export `parseSignatureHeader(header)`. The header is comma-separated `key=value` pairs, like `t=1760000000,v1=abc,v1=def,v0=old`. Return `{ timestamp, signatures }` where `timestamp` is the `t` value as a number and `signatures` lists every `v1` value in order (ignore other keys). Return `null` if the header is missing, `t` is missing or not all digits, or there is no `v1`.",
    fn: 'parseSignatureHeader',
    cases: [
      { args: ['t=1760000000,v1=abc,v1=def,v0=old'], expect: { timestamp: 1760000000, signatures: ['abc', 'def'] } },
      { args: [' t=5 , v1=xyz '], expect: { timestamp: 5, signatures: ['xyz'] } },
      { args: ['v1=abc'], expect: null },
      { args: ['t=12a,v1=abc'], expect: null },
      { args: ['t=12,v0=abc'], expect: null },
      { args: [null], expect: null },
    ],
    starter: S('parseSignatureHeader(header)'),
    solution: code`
      export function parseSignatureHeader(header) {
        if (!header) return null;
        let timestamp = null;
        const signatures = [];
        for (const piece of header.split(',')) {
          const i = piece.indexOf('=');
          if (i === -1) continue;
          const key = piece.slice(0, i).trim();
          const value = piece.slice(i + 1).trim();
          if (key === 't') timestamp = /^[0-9]+$/.test(value) ? Number(value) : NaN;
          else if (key === 'v1') signatures.push(value);
        }
        if (timestamp === null || Number.isNaN(timestamp) || signatures.length === 0) return null;
        return { timestamp, signatures };
      }
    `,
    hints: ['Split each piece at the **first** `=` with `indexOf`.', 'Collect `v1` values into an array, since there can be several.'],
    explanation: 'Splitting at the first `=` keeps values intact even if they contain `=`. Rejecting a non-numeric timestamp early means the freshness check later never compares against `NaN`, which would silently pass or fail depending on how it is written.',
    skills: ['webhook-security'],
  }),
  fnEx({
    slug: 'safe-equal',
    title: 'Constant-time comparison',
    prompt: 'Export `safeEqual(a, b)` for two strings. Return `false` if their UTF-8 byte lengths differ; otherwise return `timingSafeEqual(Buffer.from(a), Buffer.from(b))`.',
    fn: 'safeEqual',
    cases: [
      { args: [SIG, SIG], expect: true },
      { args: [SIG, SIG.slice(0, -1) + (SIG.endsWith('0') ? '1' : '0')], expect: false },
      { args: [SIG, SIG.slice(0, 10)], expect: false },
      { args: ['', ''], expect: true },
    ],
    starter: S('safeEqual(a, b)', "import { timingSafeEqual } from 'node:crypto';"),
    solution: code`
      import { timingSafeEqual } from 'node:crypto';

      export function safeEqual(a, b) {
        const x = Buffer.from(a);
        const y = Buffer.from(b);
        if (x.length !== y.length) return false;
        return timingSafeEqual(x, y);
      }
    `,
    hints: ['`timingSafeEqual` throws when the lengths differ, so check first.', "Compare `Buffer.byteLength(a)` with `Buffer.byteLength(b)`, not `.length`: `'é'` is one character but two bytes."],
    explanation: '`timingSafeEqual` always examines every byte, so its running time does not reveal how many leading characters matched. Checking the length first is safe because signature lengths are public anyway.',
    skills: ['webhook-security'],
  }),
  fnEx({
    slug: 'get-header',
    title: 'Case-insensitive header lookup',
    prompt: "Frameworks hand you headers in different shapes. Export `getHeader(headers, name)` that finds a header regardless of letter case. If the value is an array (repeated header), join it with `', '`. Return `null` when it is missing.",
    fn: 'getHeader',
    cases: [
      { args: [{ 'Webhook-Signature': 't=1,v1=a' }, 'webhook-signature'], expect: 't=1,v1=a' },
      { args: [{ 'x-hub-signature-256': 'sha256=ab' }, 'X-Hub-Signature-256'], expect: 'sha256=ab' },
      { args: [{ via: ['1.1 a', '1.1 b'] }, 'Via'], expect: '1.1 a, 1.1 b' },
      { args: [{ accept: '*/*' }, 'webhook-signature'], expect: null },
    ],
    starter: S('getHeader(headers, name)'),
    solution: code`
      export function getHeader(headers, name) {
        const wanted = name.toLowerCase();
        for (const [key, value] of Object.entries(headers)) {
          if (key.toLowerCase() !== wanted) continue;
          return Array.isArray(value) ? value.join(', ') : value;
        }
        return null;
      }
    `,
    hints: ['Lowercase both sides before comparing.', "Find the key with `Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase())`. Return `null` if there is none, join an array value with `', '`, else return the value."],
    explanation: 'HTTP header names are case-insensitive, but JavaScript object keys are not. A verifier that reads `headers["webhook-signature"]` works in Node and then breaks behind a proxy or framework that preserves the original case.',
    skills: ['http-semantics'],
  }),
  parsonsEx({
    slug: 'parsons-verify',
    title: 'Verify before you trust',
    prompt: 'Arrange the lines into `verifyAndParse(rawBody, header, secret)`, which returns the parsed event only if a `v1` signature matches, else `null`.',
    lines: [
      'function verifyAndParse(rawBody, header, secret) {',
      '  const parsed = parseSignatureHeader(header);',
      '  if (!parsed) return null;',
      "  const expected = signPayload(secret, parsed.timestamp, rawBody);",
      '  if (!parsed.signatures.some((sig) => safeEqual(sig, expected))) return null;',
      '  return JSON.parse(rawBody);',
      '}',
    ],
    distractors: ['  const expected = signPayload(secret, parsed.timestamp, JSON.stringify(JSON.parse(rawBody)));'],
    hints: ['Parsing the body as JSON should happen last.'],
    explanation: 'The header is parsed and checked first, the expected signature is computed over the raw body, and only a verified body is parsed. The distractor re-serializes the body before signing, which changes the bytes and makes genuine deliveries fail.',
    skills: ['webhook-security'],
  }),
  spotEx({
    slug: 'spot-parsed-body',
    title: 'Every genuine webhook is rejected',
    prompt: 'After adding a JSON body parser to the app, every real delivery from the provider fails verification with 400 `bad signature`, while the provider\'s dashboard shows the secret is correct. Click the buggy line.',
    code: code`
      app.post('/webhooks', (req, res) => {
        const header = req.headers['webhook-signature'];
        const parsed = parseSignatureHeader(header);
        const body = JSON.stringify(req.body);
        const expected = signPayload(secret, parsed.timestamp, body);
        if (!parsed.signatures.some((s) => safeEqual(s, expected))) return res.status(400).send('bad signature');
        handle(req.body);
        res.sendStatus(200);
      });`,
    bugLines: [4],
    hints: ['Is `body` byte-for-byte what the provider sent?'],
    explanation: 'Line 4 rebuilds the body from the parsed object, which drops whitespace and may reorder or reformat values, so the HMAC never matches. Capture the raw body (for example with a raw body parser on this route) and sign that instead.',
    skills: ['debugging', 'webhook-security'],
  }),
  fillEx({
    slug: 'fill-hmac-call',
    title: 'The HMAC call',
    prompt: 'Fill the blanks to compute the expected `v1` signature as a hex string.',
    template: "const expected = ___('sha256', secret)\n  .update(timestamp + '___' + rawBody)\n  .___('hex');",
    blanks: [['createHmac'], ['.'], ['digest']],
    hints: ['The signed string joins the timestamp and the body with one character.'],
    explanation: '`createHmac` takes the algorithm and the key, `update` feeds the exact signed string (timestamp, a dot, raw body), and `digest("hex")` produces the lowercase hex string the provider puts in the header.',
  }),
  codeEx({
    slug: 'verify-webhook',
    title: 'Verify a webhook delivery',
    prompt: "Export `verifyWebhook({ rawBody, header, secret })` returning `true` only when `header` parses (format `t=<digits>,v1=<hex>[,v1=...]`) and at least one `v1` equals the hex HMAC-SHA256 of `t + '.' + rawBody`, compared with `timingSafeEqual` after a length check. Return `false` for anything else, including a missing or malformed header. Do not check the timestamp's age yet.",
    starter: S('verifyWebhook({ rawBody, header, secret })', "import { createHmac, timingSafeEqual } from 'node:crypto';"),
    solution: code`
      import { createHmac, timingSafeEqual } from 'node:crypto';

      export function verifyWebhook({ rawBody, header, secret }) {
        if (!header) return false;
        let t = null;
        const sigs = [];
        for (const piece of header.split(',')) {
          const i = piece.indexOf('=');
          if (i === -1) continue;
          const key = piece.slice(0, i).trim();
          const value = piece.slice(i + 1).trim();
          if (key === 't' && /^[0-9]+$/.test(value)) t = value;
          if (key === 'v1') sigs.push(value);
        }
        if (t === null || sigs.length === 0) return false;
        const expected = Buffer.from(createHmac('sha256', secret).update(t + '.' + rawBody).digest('hex'));
        return sigs.some((s) => {
          const given = Buffer.from(s);
          return given.length === expected.length && timingSafeEqual(given, expected);
        });
      }
    `,
    tests: [
      t('accepts a genuine delivery', `${has('verifyWebhook')}
        assert.equal(mod.verifyWebhook({ rawBody: ${JSON.stringify(BODY)}, header: ${JSON.stringify(HEADER)}, secret: ${JSON.stringify(SECRET)} }), true);
        assert.equal(mod.verifyWebhook({ rawBody: ${JSON.stringify(BODY)}, header: ${JSON.stringify(`t=${TS},v1=${SIG_OLD},v1=${SIG}`)}, secret: ${JSON.stringify(SECRET)} }), true, 'any v1 may match');`),
      t('rejects tampering', `${has('verifyWebhook')}
        const body = ${JSON.stringify(BODY)};
        assert.equal(mod.verifyWebhook({ rawBody: body.replace('4200', '1'), header: ${JSON.stringify(HEADER)}, secret: ${JSON.stringify(SECRET)} }), false, 'body changed');
        assert.equal(mod.verifyWebhook({ rawBody: body, header: ${JSON.stringify(`t=${TS + 1},v1=${SIG}`)}, secret: ${JSON.stringify(SECRET)} }), false, 'timestamp changed');
        assert.equal(mod.verifyWebhook({ rawBody: body, header: ${JSON.stringify(HEADER)}, secret: 'wrong' }), false, 'wrong secret');`),
      t('rejects malformed headers without throwing', `${has('verifyWebhook')}
        const body = ${JSON.stringify(BODY)};
        for (const header of [undefined, '', 'v1=${SIG}', 't=${TS}', 't=${TS},v1=abc', 'garbage']) {
          assert.equal(mod.verifyWebhook({ rawBody: body, header, secret: ${JSON.stringify(SECRET)} }), false, String(header));
        }`),
      t('compares signatures with crypto.timingSafeEqual', `${has('verifyWebhook')}
        ${timingSafeSpy(`mod.verifyWebhook({ rawBody: ${JSON.stringify(BODY)}, header: ${JSON.stringify(HEADER)}, secret: ${JSON.stringify(SECRET)} })`, 'true', 'the signature comparison')}`),
    ],
    hints: ['Parse the header, compute one expected signature, then test each candidate.', 'A short candidate must return false, not throw.'],
    explanation: 'Signing the timestamp together with the body means neither can be altered on its own. Checking lengths before `timingSafeEqual` turns short or garbage signatures into a clean `false` instead of an exception that becomes a 500.',
    skills: ['webhook-security'],
  }),
  codeEx({
    slug: 'verify-hub-signature',
    title: 'Challenge: GitHub-style verification with secret rotation',
    difficulty: 3,
    prompt:
      'Export `verifyHubSignature({ headers, rawBody, secrets })`. The signature is in the `x-hub-signature-256` header (any letter case) as `sha256=<64 lowercase hex chars>`, computed as HMAC-SHA256 over the raw body. `rawBody` may be a string or a `Buffer`. `secrets` lists the active secrets during a rotation (newest first). Return:\n\n' +
      "- `{ ok: false, reason: 'missing-signature' }` when the header is absent;\n" +
      "- `{ ok: false, reason: 'malformed' }` when it is not `sha256=` followed by exactly 64 characters from `0-9a-f`;\n" +
      "- `{ ok: true, secretIndex }` for the first secret whose HMAC matches (compare with `timingSafeEqual`);\n" +
      "- `{ ok: false, reason: 'bad-signature' }` otherwise.",
    starter: S('verifyHubSignature({ headers, rawBody, secrets })', "import { createHmac, timingSafeEqual } from 'node:crypto';"),
    solution: code`
      import { createHmac, timingSafeEqual } from 'node:crypto';

      export function verifyHubSignature({ headers, rawBody, secrets }) {
        let value = null;
        for (const [k, v] of Object.entries(headers)) if (k.toLowerCase() === 'x-hub-signature-256') value = v;
        if (value === null || value === undefined) return { ok: false, reason: 'missing-signature' };
        if (!/^sha256=[0-9a-f]{64}$/.test(value)) return { ok: false, reason: 'malformed' };
        const given = Buffer.from(value.slice('sha256='.length), 'hex');
        for (let i = 0; i < secrets.length; i++) {
          const expected = createHmac('sha256', secrets[i]).update(rawBody).digest();
          if (timingSafeEqual(given, expected)) return { ok: true, secretIndex: i };
        }
        return { ok: false, reason: 'bad-signature' };
      }
    `,
    tests: [
      t('matches the current or previous secret', `${has('verifyHubSignature')}
        const body = ${JSON.stringify(BODY)};
        assert.deepStrictEqual(mod.verifyHubSignature({ headers: { 'X-Hub-Signature-256': ${JSON.stringify(hub(SECRET, BODY))} }, rawBody: body, secrets: [${JSON.stringify(SECRET)}, ${JSON.stringify(OLD_SECRET)}] }), { ok: true, secretIndex: 0 });
        assert.deepStrictEqual(mod.verifyHubSignature({ headers: { 'x-hub-signature-256': ${JSON.stringify(hub(OLD_SECRET, BODY))} }, rawBody: body, secrets: [${JSON.stringify(SECRET)}, ${JSON.stringify(OLD_SECRET)}] }), { ok: true, secretIndex: 1 });`),
      t('works with a Buffer body', `${has('verifyHubSignature')}
        const body = Buffer.from(${JSON.stringify(BODY)});
        assert.deepStrictEqual(mod.verifyHubSignature({ headers: { 'x-hub-signature-256': ${JSON.stringify(hub(SECRET, BODY))} }, rawBody: body, secrets: [${JSON.stringify(SECRET)}] }), { ok: true, secretIndex: 0 });`),
      t('missing, malformed, and bad signatures', `${has('verifyHubSignature')}
        const body = ${JSON.stringify(BODY)}; const secrets = [${JSON.stringify(SECRET)}];
        assert.deepStrictEqual(mod.verifyHubSignature({ headers: {}, rawBody: body, secrets }), { ok: false, reason: 'missing-signature' });
        assert.deepStrictEqual(mod.verifyHubSignature({ headers: { 'x-hub-signature-256': 'sha1=abc' }, rawBody: body, secrets }), { ok: false, reason: 'malformed' });
        assert.deepStrictEqual(mod.verifyHubSignature({ headers: { 'x-hub-signature-256': 'sha256=' + 'a'.repeat(63) }, rawBody: body, secrets }), { ok: false, reason: 'malformed' });
        assert.deepStrictEqual(mod.verifyHubSignature({ headers: { 'x-hub-signature-256': ${JSON.stringify(hub(SECRET, BODY).toUpperCase().replace('SHA256=', 'sha256='))} }, rawBody: body, secrets }), { ok: false, reason: 'malformed' });
        assert.deepStrictEqual(mod.verifyHubSignature({ headers: { 'x-hub-signature-256': ${JSON.stringify(hub('nope', BODY))} }, rawBody: body, secrets }), { ok: false, reason: 'bad-signature' });
        assert.deepStrictEqual(mod.verifyHubSignature({ headers: { 'x-hub-signature-256': ${JSON.stringify(hub(SECRET, BODY))} }, rawBody: body + ' ', secrets }), { ok: false, reason: 'bad-signature' });`),
    ],
    hints: ['Validate the format with one regular expression before doing any crypto.', 'Decoding the hex to a Buffer gives a 32-byte value you can compare with `digest()` directly.', 'Try each secret in order and report which one matched.'],
    explanation: 'Strict format validation means every buffer reaching `timingSafeEqual` is exactly 32 bytes, so the comparison can never throw. Reporting `secretIndex` tells you when deliveries stop using the old secret, which is your signal that the rotation is finished and the old secret can be deleted.',
    skills: ['webhook-security', 'http-semantics'],
  }),
  codeEx({
    slug: 'signed-delivery',
    title: 'Build signed test deliveries',
    format: 'test-writing',
    reviewOf: ref(M, 'signatures', 'verify-hub-signature'),
    prompt: "To test your receiver without the provider, you play the provider. Export `buildSignedDelivery({ event, secret, timestamp })` returning `{ headers: { 'content-type': 'application/json', 'webhook-signature': 't=<timestamp>,v1=<hex>' }, body }`, where `body` is `JSON.stringify(event)` and the signature is the hex HMAC-SHA256 of `timestamp + '.' + body`.",
    starter: S('buildSignedDelivery({ event, secret, timestamp })', "import { createHmac } from 'node:crypto';"),
    solution: code`
      import { createHmac } from 'node:crypto';

      export function buildSignedDelivery({ event, secret, timestamp }) {
        const body = JSON.stringify(event);
        const sig = createHmac('sha256', secret).update(timestamp + '.' + body).digest('hex');
        return {
          headers: { 'content-type': 'application/json', 'webhook-signature': 't=' + timestamp + ',v1=' + sig },
          body,
        };
      }
    `,
    tests: [
      t('produces a delivery a correct verifier accepts', `${has('buildSignedDelivery')}
        const { createHmac } = await import('node:crypto');
        const event = { id: 'evt_9', type: 'customer.created', data: { object: { id: 'cus_1' } } };
        const d = mod.buildSignedDelivery({ event, secret: 'whsec_x', timestamp: 1700000000 });
        assert.equal(d.body, JSON.stringify(event));
        assert.equal(d.headers['content-type'], 'application/json');
        const [tPart, vPart] = d.headers['webhook-signature'].split(',');
        assert.equal(tPart, 't=1700000000');
        assert.equal(vPart, 'v1=' + createHmac('sha256', 'whsec_x').update('1700000000.' + d.body).digest('hex'));`),
      t('matches the reference signature', `${has('buildSignedDelivery')}
        const d = mod.buildSignedDelivery({ event: JSON.parse(${JSON.stringify(BODY)}), secret: ${JSON.stringify(SECRET)}, timestamp: ${TS} });
        assert.equal(d.body, ${JSON.stringify(BODY)});
        assert.equal(d.headers['webhook-signature'], ${JSON.stringify(HEADER)});`),
      { name: "unicode bodies are signed exactly as sent", code: "assert.equal(typeof mod.buildSignedDelivery, 'function', 'export a function named buildSignedDelivery');\nconst { createHmac } = await import('node:crypto');\nconst event = { id: 'evt_9', type: 'note', data: { text: 'na\\u00efve \"quotes\" & \\u2713', z: 1, a: 2 } };\nconst d = mod.buildSignedDelivery({ event, secret: 's3cr3t', timestamp: 1700000000 });\nassert.equal(d.body, JSON.stringify(event));\nassert.equal(d.headers['content-type'], 'application/json');\nconst [t, v1] = d.headers['webhook-signature'].split(',');\nassert.equal(t, 't=1700000000');\nassert.equal(v1, 'v1=' + createHmac('sha256', 's3cr3t').update('1700000000.' + d.body).digest('hex'));" },
    ],
    hints: ['Serialize once, then sign exactly the string you return.', "`const body = JSON.stringify(event)`; sign `timestamp + '.' + body` with `createHmac('sha256', secret)` and put `'t=' + timestamp + ',v1=' + hex` in the header."],
    explanation: 'A signing helper lets your tests send genuine, tampered, and stale deliveries to your receiver on demand. Signing the exact string you return as the body is the same raw-bytes rule, seen from the provider\'s side.',
    skills: ['webhook-security', 'testing'],
  }),
]);

// ---------- Lesson 8: replay protection and safe processing ----------

const replayProcessing = lesson('replay-processing', 'Replay protection and safe processing', `
## A valid signature is not enough

An attacker who captures one genuine delivery (from a log, a proxy, or a misconfigured debug endpoint) can **replay** it: send the exact same bytes again. The signature is still valid. If your handler credits an account on \`invoice.paid\`, a replay credits it twice.

Two defenses work together:

1. **Timestamp tolerance.** The signed header includes \`t\`. Reject deliveries whose timestamp is more than a few minutes (commonly 300 seconds) away from your clock. Because \`t\` is inside the signature, an attacker cannot refresh it.
2. **Event-id deduplication.** Providers also retry deliveries legitimately, so the same event can arrive twice even without an attacker. Remember processed event ids and skip repeats.

## Acknowledge fast, process later

Providers wait only a few seconds for your response, and they retry on timeouts and 5xx. So a good endpoint **verifies, records, enqueues, and returns 200** quickly, and a background worker does the slow part. If enqueueing fails, return 503 so the provider retries later.

Webhooks can also arrive **out of order**: \`subscription.updated\` may arrive before \`subscription.created\`. Compare a version or \`updated\` timestamp on the object, or fetch the latest state from the API, instead of trusting arrival order.

### Worked example: the endpoint pipeline

\`\`\`js
async function handle({ headers, rawBody }) {
  const parsed = parseSignatureHeader(headers['webhook-signature']);
  if (!parsed || !signatureMatches(parsed, rawBody)) return { status: 400 };       // forged
  if (Math.abs(clock.now() / 1000 - parsed.timestamp) > 300) return { status: 400 };   // replayed or very late
  const event = JSON.parse(rawBody);
  if (seen.has(event.id)) return { status: 200 };                                    // duplicate: ack, do nothing
  try { await enqueue(event); } catch { return { status: 503 }; }                    // provider will retry
  seen.add(event.id);
  return { status: 200 };
}
\`\`\`

Each check is cheap, and the order matters. Duplicates still get a 200, because a non-2xx would make the provider keep retrying something you already have. The event is marked as seen only **after** it was safely enqueued.

### Common mistakes

- No timestamp check, or checking a timestamp that is not covered by the signature.
- Returning 4xx for duplicates, which triggers endless provider retries.
- Marking the event as processed before the work succeeds, so a crash loses it forever.
- Doing slow work (emails, PDFs, third-party calls) before responding.
`, [
  quiz({
    slug: 'quiz-replay',
    prompt: 'An attacker resends a genuine, correctly signed delivery captured last week. Which check stops it?',
    options: [
      'Rejecting signed timestamps older than a few minutes, plus remembering processed event ids',
      'Verifying the HMAC signature',
      'Checking that the content-type is application/json and that the body parses before doing anything else',
      'Requiring HTTPS',
    ],
    answer: 0,
    hints: ['The signature on a replayed delivery is still valid.'],
    explanation: 'A replay reuses real bytes, so the signature verifies. The signed timestamp shows the delivery is old, and the event-id store catches repeats inside the tolerance window.',
  }),
  flashcard({
    slug: 'card-ack-fast',
    front: 'Why should a webhook endpoint enqueue the work and return 200 quickly instead of processing inline?',
    back: 'Providers time out after a few seconds and retry on timeouts and 5xx. Slow inline work causes duplicate deliveries and retry storms. Verify, enqueue, acknowledge; let a worker do the rest.',
    explanation: 'A fast acknowledgement keeps the provider happy and moves failures into your own retry system, where you control them.',
  }),
  stepsEx({
    slug: 'worked-replay-attack',
    title: 'Stopping a replay',
    prompt: 'Your endpoint has tolerance 300 s and remembers event ids for 24 h. Follow three deliveries of event `evt_7` (signed with `t = 1000`).',
    steps: [
      { text: 'Delivery A arrives at clock time 1005 s. The signature verifies, the timestamp is 5 s old, and `evt_7` is new.',
        question: 'What does the endpoint do?', options: ['Enqueue it, record `evt_7`, return 200', 'Return 400 stale', 'Return 200 without enqueueing the event again'], answer: 0 },
      { text: 'A is enqueued and recorded. The provider did not see the response (a network blip) and retries: delivery B, identical bytes, arrives at 1065 s.',
        question: 'What happens to B?', options: ['200, marked as duplicate, not enqueued again', '400 bad signature', 'Enqueued a second time and processed with a new id'], answer: 0 },
      { text: 'B is inside the tolerance (65 s) but `evt_7` is already recorded, so it is acknowledged without being processed again. A week later an attacker replays the same bytes as delivery C at 605 000 s.',
        question: 'Which check rejects C?', options: ['The timestamp check: it is about 604 000 s old', 'The event-id check', 'The signature check'], answer: 0 },
      { text: 'C fails the timestamp check before the id store is even consulted, which is why the id store only needs to remember ids a bit longer than the tolerance window. Signature, timestamp, and dedupe each cover a gap the others leave.' },
    ],
    hints: ['Identical bytes always pass the signature check.'],
    explanation: 'Legitimate retries are caught by event-id dedupe, and old replays are caught by the timestamp window. Together they bound how long ids must be stored.',
  }),
  fnEx({
    slug: 'is-fresh',
    title: 'Timestamp tolerance',
    prompt: 'Export `isFresh(timestampSec, nowMs, toleranceSec = 300)`. Return `true` when the difference between `nowMs / 1000` and `timestampSec` is at most `toleranceSec` in **either** direction (clocks can be slightly ahead), else `false`.',
    fn: 'isFresh',
    cases: [
      { args: [1000, 1_005_000], expect: true },
      { args: [1000, 1_300_000], expect: true },
      { args: [1000, 1_300_001], expect: false },
      { args: [1000, 700_000], expect: true },
      { args: [1000, 699_000], expect: false },
      { args: [1000, 1_031_000, 30], expect: false },
    ],
    starter: S('isFresh(timestampSec, nowMs, toleranceSec = 300)'),
    solution: code`
      export function isFresh(timestampSec, nowMs, toleranceSec = 300) {
        return Math.abs(nowMs / 1000 - timestampSec) <= toleranceSec;
      }
    `,
    hints: ['Convert the clock to seconds, then use `Math.abs`.', "`Math.abs(nowMs / 1000 - timestampSec) <= toleranceSec` covers both a late and an early timestamp."],
    explanation: 'Timestamps from the future are as suspicious as old ones beyond a small skew, so the check is symmetric. Mixing seconds (header) and milliseconds (clock) is the classic bug here.',
    skills: ['webhook-security', 'timestamps'],
  }),
  codeEx({
    slug: 'event-deduper',
    title: 'Remember event ids for a while',
    prompt: 'Export `createDeduper({ clock, ttlMs })` returning `{ firstTime(id), size() }`. `firstTime(id)` returns `true` the first time it sees `id` (and remembers it with the current time), and `false` for repeats while the record is younger than `ttlMs`. After `ttlMs` has passed, the id counts as new again. Each call must also drop expired records, so `size()` reports only live ones.',
    starter: S('createDeduper({ clock, ttlMs })'),
    solution: code`
      export function createDeduper({ clock, ttlMs }) {
        const seen = new Map();
        function prune() {
          const now = clock.now();
          for (const [id, at] of seen) if (now - at >= ttlMs) seen.delete(id);
        }
        return {
          firstTime(id) {
            prune();
            if (seen.has(id)) return false;
            seen.set(id, clock.now());
            return true;
          },
          size() {
            prune();
            return seen.size;
          },
        };
      }
    `,
    tests: [
      t('repeats inside the window are caught', `${has('createDeduper')}${CLOCK}
        const clock = makeClock(0);
        const d = mod.createDeduper({ clock, ttlMs: 1000 });
        assert.equal(d.firstTime('evt_1'), true);
        assert.equal(d.firstTime('evt_1'), false);
        assert.equal(d.firstTime('evt_2'), true);
        clock.advance(999);
        assert.equal(d.firstTime('evt_1'), false);
        assert.equal(d.size(), 2);`),
      t('records expire', `${has('createDeduper')}${CLOCK}
        const clock = makeClock(0);
        const d = mod.createDeduper({ clock, ttlMs: 1000 });
        d.firstTime('a');
        clock.advance(600);
        d.firstTime('b');
        clock.advance(400);
        assert.equal(d.size(), 1, 'a expired at exactly 1000 ms');
        assert.equal(d.firstTime('a'), true);
        assert.equal(d.firstTime('b'), false);`),
      { name: "expiry at exactly ttlMs; repeats do not refresh", code: "assert.equal(typeof mod.createDeduper, 'function', 'export a function named createDeduper');\nlet now = 0;\nconst d = mod.createDeduper({ clock: { now: () => now }, ttlMs: 100 });\nassert.equal(d.firstTime('a'), true);\nnow = 50;\nassert.equal(d.firstTime('b'), true);\nnow = 99;\nassert.equal(d.firstTime('a'), false);\nnow = 100;\nassert.equal(d.size(), 1, 'a expired at exactly ttlMs');\nassert.equal(d.firstTime('a'), true);\nnow = 149;\nassert.equal(d.firstTime('b'), false);\nassert.equal(d.size(), 2);" },
    ],
    hints: ['Store the time each id was first seen in a `Map`.', 'Prune at the start of every method.'],
    explanation: 'Dedupe memory only needs to cover the window in which a repeat can still pass the timestamp check (plus the provider\'s retry period). Pruning keeps memory bounded. In production this is usually a database table with a unique index or a cache key with a TTL.',
    skills: ['idempotency', 'caching'],
  }),
  codeEx({
    slug: 'webhook-endpoint',
    title: 'A webhook endpoint as a pure handler',
    prompt:
      "Export `async handleWebhook({ headers, rawBody }, { secret, clock, toleranceSec = 300, seen, enqueue })`. `seen` is a `Set` of event ids; `enqueue(event)` is async. Return `{ status, body }`, checking in this order:\n\n" +
      "1. `webhook-signature` header missing or unparseable (`t=<digits>`, at least one `v1`): `400`, `{ error: 'missing-signature' }`.\n" +
      "2. No `v1` matches the HMAC-SHA256 of `t + '.' + rawBody`: `400`, `{ error: 'bad-signature' }`.\n" +
      "3. Timestamp more than `toleranceSec` from `clock.now() / 1000`: `400`, `{ error: 'stale' }`.\n" +
      "4. Parse the body. If `seen` has its `id`: `200`, `{ received: true, duplicate: true }`.\n" +
      "5. `await enqueue(event)`. If it throws: `503`, `{ error: 'try-again' }` and do **not** record the id. Otherwise add the id to `seen` and return `200`, `{ received: true }`.",
    starter: S('handleWebhook({ headers, rawBody }, { secret, clock, toleranceSec = 300, seen, enqueue })', "import { createHmac, timingSafeEqual } from 'node:crypto';").replace('export function', 'export async function'),
    solution: code`
      import { createHmac, timingSafeEqual } from 'node:crypto';

      function parse(header) {
        if (!header) return null;
        let t = null;
        const sigs = [];
        for (const piece of header.split(',')) {
          const i = piece.indexOf('=');
          if (i === -1) continue;
          const k = piece.slice(0, i).trim();
          const v = piece.slice(i + 1).trim();
          if (k === 't' && /^[0-9]+$/.test(v)) t = v;
          if (k === 'v1') sigs.push(v);
        }
        return t !== null && sigs.length ? { t, sigs } : null;
      }

      export async function handleWebhook({ headers, rawBody }, { secret, clock, toleranceSec = 300, seen, enqueue }) {
        const parsed = parse(headers['webhook-signature']);
        if (!parsed) return { status: 400, body: { error: 'missing-signature' } };
        const expected = Buffer.from(createHmac('sha256', secret).update(parsed.t + '.' + rawBody).digest('hex'));
        const ok = parsed.sigs.some((s) => {
          const b = Buffer.from(s);
          return b.length === expected.length && timingSafeEqual(b, expected);
        });
        if (!ok) return { status: 400, body: { error: 'bad-signature' } };
        if (Math.abs(clock.now() / 1000 - Number(parsed.t)) > toleranceSec) return { status: 400, body: { error: 'stale' } };
        const event = JSON.parse(rawBody);
        if (seen.has(event.id)) return { status: 200, body: { received: true, duplicate: true } };
        try {
          await enqueue(event);
        } catch {
          return { status: 503, body: { error: 'try-again' } };
        }
        seen.add(event.id);
        return { status: 200, body: { received: true } };
      }
    `,
    tests: [
      t('accepts, then dedupes', `${has('handleWebhook')}${CLOCK}${SIGNER}
        const clock = makeClock(1_760_000_010_000); const seen = new Set(); const queued = [];
        const body = '{"id":"evt_1","type":"invoice.paid"}';
        const req = { headers: { 'webhook-signature': signHeader('sec', 1760000000, body) }, rawBody: body };
        const deps = { secret: 'sec', clock, seen, enqueue: async (e) => { queued.push(e.id); } };
        assert.deepStrictEqual(await mod.handleWebhook(req, deps), { status: 200, body: { received: true } });
        assert.deepStrictEqual(await mod.handleWebhook(req, deps), { status: 200, body: { received: true, duplicate: true } });
        assert.deepStrictEqual(queued, ['evt_1']);
        assert.ok(seen.has('evt_1'));`),
      t('rejects missing, forged, and stale deliveries', `${has('handleWebhook')}${CLOCK}${SIGNER}
        const clock = makeClock(1_760_000_000_000); const seen = new Set(); const queued = [];
        const deps = { secret: 'sec', clock, seen, enqueue: async (e) => queued.push(e) };
        const body = '{"id":"evt_2"}';
        assert.deepStrictEqual(await mod.handleWebhook({ headers: {}, rawBody: body }, deps), { status: 400, body: { error: 'missing-signature' } });
        assert.deepStrictEqual(await mod.handleWebhook({ headers: { 'webhook-signature': signHeader('other', 1760000000, body) }, rawBody: body }, deps), { status: 400, body: { error: 'bad-signature' } });
        assert.deepStrictEqual(await mod.handleWebhook({ headers: { 'webhook-signature': signHeader('sec', 1759999000, body) }, rawBody: body }, deps), { status: 400, body: { error: 'stale' } });
        assert.deepStrictEqual(await mod.handleWebhook({ headers: { 'webhook-signature': signHeader('sec', 1759999000, body) }, rawBody: body }, { ...deps, toleranceSec: 1000 }), { status: 200, body: { received: true } });
        assert.equal(queued.length, 1);`),
      t('enqueue failure returns 503 and does not record the id', `${has('handleWebhook')}${CLOCK}${SIGNER}
        const clock = makeClock(1_760_000_000_000); const seen = new Set(); let fail = true;
        const body = '{"id":"evt_3"}';
        const req = { headers: { 'webhook-signature': signHeader('sec', 1760000000, body) }, rawBody: body };
        const deps = { secret: 'sec', clock, seen, enqueue: async () => { if (fail) throw new Error('queue down'); } };
        assert.deepStrictEqual(await mod.handleWebhook(req, deps), { status: 503, body: { error: 'try-again' } });
        assert.equal(seen.has('evt_3'), false);
        fail = false;
        assert.deepStrictEqual(await mod.handleWebhook(req, deps), { status: 200, body: { received: true } }, 'the provider retry succeeds');`),
    ],
    hints: ['Reuse your signature parsing and verification from the previous lesson.', 'Record the id only after `enqueue` resolves.'],
    explanation: 'Writing the endpoint as a function of `(request, dependencies)` makes every branch testable with a fake clock and a fake queue. The 503 path is the important one: because the id is not recorded, the provider\'s retry gets a second chance instead of being dropped as a duplicate.',
    skills: ['webhook-security', 'idempotency'],
  }),
  parsonsEx({
    slug: 'parsons-handler-order',
    title: 'The order of webhook checks',
    prompt: 'Arrange the lines of `receive(req)`. `verifiedTimestamp` returns the signed timestamp when the signature is valid, else `null`. Each check must run before anything that depends on it, and an event is only recorded after it is safely queued.',
    lines: [
      'async function receive(req) {',
      "  const ts = verifiedTimestamp(req.rawBody, req.headers['webhook-signature']);",
      '  if (ts === null || !isFresh(ts, clock.now())) return 400;',
      '  const event = JSON.parse(req.rawBody);',
      '  if (seen.has(event.id)) return 200;',
      '  await queue.add(event);',
      '  seen.add(event.id);',
      '  return 200;',
      '}',
    ],
    distractors: ['  if (seen.has(event.id)) return 409;'],
    hints: ['What status makes a provider stop retrying?'],
    explanation: 'Verify the bytes, then the age, then parse and dedupe, then queue, then record. The distractor answers duplicates with 409, a non-2xx status, so the provider would keep retrying an event you already have.',
    skills: ['webhook-security', 'idempotency'],
  }),
  spotEx({
    slug: 'spot-mark-before-process',
    title: 'Lost orders after a crash',
    prompt: 'When the fulfillment service is down, `fulfill(event)` throws. The provider retries the delivery, but those orders are never fulfilled: the retries are acknowledged as duplicates. Click the buggy line.',
    code: code`
      async function onOrderPaid(event) {
        if (await processed.has(event.id)) return { status: 200 };
        await processed.add(event.id);
        try {
          await fulfill(event);
        } catch (err) {
          return { status: 503 };
        }
        return { status: 200 };
      }`,
    bugLines: [3],
    hints: ['When should an event count as processed?'],
    explanation: 'Line 3 records the event before the work succeeds. When `fulfill` throws, the id is already stored, so every retry hits line 2 and is skipped. Record the id after `fulfill` succeeds (or in the same transaction as the work).',
    skills: ['debugging', 'idempotency'],
  }),
  matchEx({
    slug: 'match-webhook-responses',
    title: 'What should the endpoint answer?',
    prompt: 'Match each situation with the right response from your webhook endpoint.',
    pairs: [
      ['Signature does not match', '400: reject, it is not from the provider'],
      ['Signed timestamp is 2 hours old', '400: stale, possible replay'],
      ['Event id already processed', '200: acknowledge, do nothing'],
      ['Queue is down, cannot store the event', '503: ask the provider to retry later'],
      ['Verified and enqueued', '200: received'],
    ],
    hints: ['Any non-2xx makes most providers retry.'],
    explanation: 'Rejections (bad signature, stale) use 4xx. A duplicate must still be a 2xx, or the provider keeps retrying it. A temporary failure on your side uses 503, so the provider\'s retry gives you another chance.',
  }),
  fnEx({
    slug: 'apply-if-newer',
    title: 'Handle out-of-order events',
    prompt: 'Webhooks can arrive out of order. Export `applyEvent(current, event)` where `current` is your stored copy of an object (or `null`) and `event.data.object` is the provider\'s copy, both with a numeric `updated` field. Return the provider\'s object if there is no current copy or its `updated` is **greater** than the current one; otherwise return `current` unchanged.',
    fn: 'applyEvent',
    cases: [
      { args: [null, { type: 'subscription.created', data: { object: { id: 'sub_1', status: 'trialing', updated: 100 } } }], expect: { id: 'sub_1', status: 'trialing', updated: 100 } },
      { args: [{ id: 'sub_1', status: 'trialing', updated: 100 }, { type: 'subscription.updated', data: { object: { id: 'sub_1', status: 'active', updated: 200 } } }], expect: { id: 'sub_1', status: 'active', updated: 200 } },
      { args: [{ id: 'sub_1', status: 'active', updated: 200 }, { type: 'subscription.created', data: { object: { id: 'sub_1', status: 'trialing', updated: 100 } } }], expect: { id: 'sub_1', status: 'active', updated: 200 } },
      { args: [{ id: 'sub_1', status: 'active', updated: 200 }, { type: 'subscription.updated', data: { object: { id: 'sub_1', status: 'past_due', updated: 200 } } }], expect: { id: 'sub_1', status: 'active', updated: 200 } },
    ],
    starter: S('applyEvent(current, event)'),
    solution: code`
      export function applyEvent(current, event) {
        const incoming = event.data.object;
        if (current === null || incoming.updated > current.updated) return incoming;
        return current;
      }
    `,
    hints: ['Compare versions, not arrival order.', "Return `event.data.object` when `current === null` or its `updated` is greater than `current.updated`; an equal `updated` keeps `current`."],
    explanation: 'The late `subscription.created` event carries an older snapshot, so applying it would roll the status back from `active` to `trialing`. Comparing the object\'s own `updated` value makes the result independent of delivery order. Equal timestamps keep the current copy, so a duplicate changes nothing.',
    skills: ['consistency', 'idempotency'],
  }),
  fillEx({
    slug: 'fill-tolerance',
    title: 'The freshness check',
    prompt: 'Fill the blanks so deliveries more than 5 minutes from the clock, in either direction, are rejected. `t` is in seconds; `Date.now()` is in milliseconds.',
    template: 'const ageSeconds = Math.___(Date.now() / ___ - t);\nif (ageSeconds > ___) return { status: 400 };',
    blanks: [['abs'], ['1000'], ['300', '5 * 60', '60 * 5']],
    hints: ['Convert units before comparing, and allow both directions.'],
    explanation: '`Math.abs` handles clocks that are slightly ahead, dividing by 1000 converts milliseconds to seconds, and 300 seconds is the usual tolerance window.',
  }),
  fnEx({
    slug: 'ack-status',
    title: 'Outcome to status code',
    difficulty: 1,
    prompt: "Export `ackStatus(outcome)` mapping a webhook processing outcome to an HTTP status: `'accepted'` and `'duplicate'` → 200; `'ignored-type'` (an event type you do not handle) → 200; `'bad-signature'`, `'stale'`, and `'malformed'` → 400; `'queue-unavailable'` → 503. Anything else → 500.",
    fn: 'ackStatus',
    cases: [
      ['accepted', 200], ['duplicate', 200], ['ignored-type', 200], ['bad-signature', 400], ['stale', 400], ['malformed', 400], ['queue-unavailable', 503], ['surprise', 500],
    ].map(([o, s]) => ({ args: [o], expect: s })),
    starter: S('ackStatus(outcome)'),
    solution: code`
      const STATUS = {
        accepted: 200,
        duplicate: 200,
        'ignored-type': 200,
        'bad-signature': 400,
        stale: 400,
        malformed: 400,
        'queue-unavailable': 503,
      };

      export function ackStatus(outcome) {
        return Object.hasOwn(STATUS, outcome) ? STATUS[outcome] : 500;
      }
    `,
    hints: ['A lookup table is clearer than a long `if` chain.'],
    explanation: 'Event types you do not handle still get a 200: otherwise the provider retries them for days and may disable your endpoint. The table makes the retry behavior of every outcome explicit and easy to review.',
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'webhook-receiver',
    title: 'Challenge: receiver with an inbox and a drain loop',
    difficulty: 3,
    prompt:
      'Export `createWebhookReceiver({ secret, clock, toleranceSec = 300, handlers })` returning `{ receive(req), drain(), pending() }`.\n\n' +
      "- `receive({ headers, rawBody })` (synchronous): verify the `webhook-signature` header (`t=<digits>,v1=<hex>`, any `v1` may match, HMAC-SHA256 of `t + '.' + rawBody`, constant-time compare). Return `{ status: 400 }` for missing/malformed/bad signatures or a timestamp outside the tolerance. If the event id was received before, return `{ status: 200, duplicate: true }`. Otherwise add the event to the inbox and return `{ status: 200 }`.\n" +
      "- `async drain()`: go through the inbox in arrival order. If `handlers[event.type]` is missing, drop the event and list its id under `ignored`. Otherwise `await handler(event)`: on success drop it and list it under `processed`; if it throws, **keep** it in the inbox and list it under `failed`. Return `{ processed, failed, ignored }`.\n" +
      '- `pending()`: number of events in the inbox.',
    starter: S('createWebhookReceiver({ secret, clock, toleranceSec = 300, handlers })', "import { createHmac, timingSafeEqual } from 'node:crypto';"),
    solution: code`
      import { createHmac, timingSafeEqual } from 'node:crypto';

      function parse(header) {
        if (!header) return null;
        let t = null;
        const sigs = [];
        for (const piece of header.split(',')) {
          const i = piece.indexOf('=');
          if (i === -1) continue;
          const k = piece.slice(0, i).trim();
          const v = piece.slice(i + 1).trim();
          if (k === 't' && /^[0-9]+$/.test(v)) t = v;
          if (k === 'v1') sigs.push(v);
        }
        return t !== null && sigs.length ? { t, sigs } : null;
      }

      export function createWebhookReceiver({ secret, clock, toleranceSec = 300, handlers }) {
        const received = new Set();
        let inbox = [];
        return {
          receive({ headers, rawBody }) {
            const p = parse(headers['webhook-signature']);
            if (!p) return { status: 400 };
            const expected = Buffer.from(createHmac('sha256', secret).update(p.t + '.' + rawBody).digest('hex'));
            const ok = p.sigs.some((s) => {
              const b = Buffer.from(s);
              return b.length === expected.length && timingSafeEqual(b, expected);
            });
            if (!ok) return { status: 400 };
            if (Math.abs(clock.now() / 1000 - Number(p.t)) > toleranceSec) return { status: 400 };
            const event = JSON.parse(rawBody);
            if (received.has(event.id)) return { status: 200, duplicate: true };
            received.add(event.id);
            inbox.push(event);
            return { status: 200 };
          },
          async drain() {
            const processed = [];
            const failed = [];
            const ignored = [];
            const keep = [];
            for (const event of inbox) {
              const handler = handlers[event.type];
              if (!handler) {
                ignored.push(event.id);
                continue;
              }
              try {
                await handler(event);
                processed.push(event.id);
              } catch {
                failed.push(event.id);
                keep.push(event);
              }
            }
            inbox = keep;
            return { processed, failed, ignored };
          },
          pending: () => inbox.length,
        };
      }
    `,
    tests: [
      t('receives, dedupes, and drains', `${has('createWebhookReceiver')}${CLOCK}${SIGNER}
        const clock = makeClock(1_760_000_000_000); const done = [];
        const r = mod.createWebhookReceiver({ secret: 's', clock, handlers: { 'invoice.paid': async (e) => done.push(e.id) } });
        const deliver = (event, ts = 1760000000) => { const body = JSON.stringify(event); return r.receive({ headers: { 'webhook-signature': signHeader('s', ts, body) }, rawBody: body }); };
        assert.deepStrictEqual(deliver({ id: 'e1', type: 'invoice.paid' }), { status: 200 });
        assert.deepStrictEqual(deliver({ id: 'e1', type: 'invoice.paid' }), { status: 200, duplicate: true });
        assert.deepStrictEqual(deliver({ id: 'e2', type: 'customer.updated' }), { status: 200 });
        assert.equal(r.pending(), 2);
        assert.deepStrictEqual(await r.drain(), { processed: ['e1'], failed: [], ignored: ['e2'] });
        assert.deepStrictEqual(done, ['e1']);
        assert.equal(r.pending(), 0);`),
      t('rejects bad and stale deliveries', `${has('createWebhookReceiver')}${CLOCK}${SIGNER}
        const clock = makeClock(1_760_000_000_000);
        const r = mod.createWebhookReceiver({ secret: 's', clock, toleranceSec: 60, handlers: {} });
        const body = '{"id":"e9","type":"x"}';
        assert.deepStrictEqual(r.receive({ headers: {}, rawBody: body }), { status: 400 });
        assert.deepStrictEqual(r.receive({ headers: { 'webhook-signature': 't=1760000000,v1=short' }, rawBody: body }), { status: 400 });
        assert.deepStrictEqual(r.receive({ headers: { 'webhook-signature': signHeader('wrong', 1760000000, body) }, rawBody: body }), { status: 400 });
        assert.deepStrictEqual(r.receive({ headers: { 'webhook-signature': signHeader('s', 1759999900, body) }, rawBody: body }), { status: 400 });
        assert.deepStrictEqual(r.receive({ headers: { 'webhook-signature': signHeader('s', 1760000030, body) }, rawBody: body }), { status: 200 });
        assert.equal(r.pending(), 1);`),
      t('failed handlers keep the event for the next drain', `${has('createWebhookReceiver')}${CLOCK}${SIGNER}
        const clock = makeClock(1_760_000_000_000); let down = true; const done = [];
        const r = mod.createWebhookReceiver({ secret: 's', clock, handlers: { 'order.paid': async (e) => { if (down && e.id === 'o2') throw new Error('down'); done.push(e.id); } } });
        for (const id of ['o1', 'o2', 'o3']) { const body = JSON.stringify({ id, type: 'order.paid' }); r.receive({ headers: { 'webhook-signature': signHeader('s', 1760000000, body) }, rawBody: body }); }
        assert.deepStrictEqual(await r.drain(), { processed: ['o1', 'o3'], failed: ['o2'], ignored: [] });
        assert.equal(r.pending(), 1);
        down = false;
        assert.deepStrictEqual(await r.drain(), { processed: ['o2'], failed: [], ignored: [] });
        assert.deepStrictEqual(done, ['o1', 'o3', 'o2']);
        assert.equal(r.pending(), 0);`),
    ],
    hints: ['`receive` only verifies and stores; `drain` does the work.', 'Build a new inbox array of the events to keep while you drain.', 'Mark an id as received when it enters the inbox, so provider retries are acknowledged as duplicates.'],
    explanation: 'Splitting intake from processing is the "acknowledge fast" rule in code: `receive` is cheap and synchronous, so the provider gets an answer immediately, while `drain` can fail and retry on your schedule. Keeping failed events in the inbox means a handler outage delays work instead of losing it.',
    skills: ['webhook-security', 'background-jobs'],
  }),
  codeEx({
    slug: 'thin-event-handler',
    title: 'Thin events: refetch instead of trusting the payload',
    reviewOf: ref(M, 'replay-processing', 'webhook-receiver'),
    prompt:
      'Some providers send "thin" events that carry only an id, and even with full payloads, refetching gives you the latest state regardless of delivery order. Export `createThinEventHandler({ fetchObject, store })` returning `async handle(event)` where `event.data.id` identifies the object. `fetchObject(id)` resolves to the current object `{ id, updated, ... }`, or `null` if it was deleted. `store` has `get(id)`, `set(id, obj)`, and `delete(id)`.\n\n' +
      "- Deleted at the provider: `store.delete(id)` and return `'deleted'`.\n" +
      "- No stored copy, or the fetched `updated` is greater than the stored one: `store.set(id, obj)` and return `'applied'`.\n" +
      "- Otherwise return `'stale'` and change nothing.",
    starter: S('createThinEventHandler({ fetchObject, store })'),
    solution: code`
      export function createThinEventHandler({ fetchObject, store }) {
        return async function handle(event) {
          const id = event.data.id;
          const obj = await fetchObject(id);
          if (obj === null) {
            store.delete(id);
            return 'deleted';
          }
          const current = store.get(id);
          if (!current || obj.updated > current.updated) {
            store.set(id, obj);
            return 'applied';
          }
          return 'stale';
        };
      }
    `,
    tests: [
      t('applies fresh state, ignores stale', `${has('createThinEventHandler')}
        const db = new Map(); const store = { get: (id) => db.get(id), set: (id, o) => db.set(id, o), delete: (id) => db.delete(id) };
        let remote = { id: 'cus_1', email: 'a@x.com', updated: 10 };
        const h = mod.createThinEventHandler({ fetchObject: async () => remote, store });
        assert.equal(await h({ type: 'customer.updated', data: { id: 'cus_1' } }), 'applied');
        assert.deepStrictEqual(db.get('cus_1'), remote);
        assert.equal(await h({ type: 'customer.updated', data: { id: 'cus_1' } }), 'stale');
        remote = { id: 'cus_1', email: 'b@x.com', updated: 11 };
        assert.equal(await h({ type: 'customer.created', data: { id: 'cus_1' } }), 'applied', 'event type order does not matter');
        assert.equal(db.get('cus_1').email, 'b@x.com');`),
      t('deletes when the provider says it is gone', `${has('createThinEventHandler')}
        const db = new Map([['cus_2', { id: 'cus_2', updated: 5 }]]); const store = { get: (id) => db.get(id), set: (id, o) => db.set(id, o), delete: (id) => db.delete(id) };
        const fetched = [];
        const h = mod.createThinEventHandler({ fetchObject: async (id) => { fetched.push(id); return null; }, store });
        assert.equal(await h({ type: 'customer.deleted', data: { id: 'cus_2' } }), 'deleted');
        assert.equal(db.has('cus_2'), false);
        assert.deepStrictEqual(fetched, ['cus_2']);`),
      { name: "equal versions are stale; fetches use the event id", code: "assert.equal(typeof mod.createThinEventHandler, 'function', 'export a function named createThinEventHandler');\nconst db = new Map([['c1', { id: 'c1', updated: 5, v: 'old' }]]);\nconst store = { get: (id) => db.get(id), set: (id, o) => db.set(id, o), delete: (id) => db.delete(id) };\nconst asked = [];\nlet remote = { id: 'c1', updated: 5, v: 'same-version' };\nconst h = mod.createThinEventHandler({ fetchObject: async (id) => { asked.push(id); return remote; }, store });\nassert.equal(await h({ type: 'x', data: { id: 'c1' } }), 'stale', 'equal versions are not newer');\nassert.equal(db.get('c1').v, 'old');\nremote = { id: 'c2', updated: 0, v: 'new' };\nassert.equal(await h({ type: 'x', data: { id: 'c2' } }), 'applied');\nassert.deepStrictEqual(db.get('c2'), { id: 'c2', updated: 0, v: 'new' });\nassert.deepStrictEqual(asked, ['c1', 'c2']);" },
    ],
    hints: ['Fetch first, then compare with what you have.', "`const obj = await fetchObject(event.data.id)`; `null` means delete. Otherwise apply when `store.get(id)` is missing or `obj.updated > stored.updated`, else return `'stale'`."],
    explanation: 'Refetching turns every event into "something about this object changed; go look". Out-of-order and duplicate deliveries become harmless, and a forged event can at worst trigger a read from the real API. The cost is one API call per event, which counts against your rate limit.',
    skills: ['consistency', 'idempotency'],
  }),
]);

export default module_(M, 'Receiving Webhooks', [signatures, replayProcessing]);
