// Passkeys / WebAuthn lesson (wave 15, B-12): concept first, then the server-side checks of an assertion.
// Real WebAuthn encodes clientDataJSON and authenticatorData as bytes (CBOR/COSE for keys); here they are a JSON
// string and hex so the checks stay readable. Ed25519 signatures are deterministic, so every fixture is fixed.
import { lesson, quiz, fnEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { explainBack } from './_auth.mjs';
import { createPrivateKey, createPublicKey, sign, createHash } from 'node:crypto';

const ed25519 = (seedByte) => createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), Buffer.alloc(32, seedByte)]), format: 'der', type: 'pkcs8' });
const KEY = ed25519(7);
const OTHER = ed25519(9);
const PUB_PEM = createPublicKey(KEY).export({ type: 'spki', format: 'pem' });
const RP_ID = 'app.test';
const ORIGIN = 'https://app.test';
const sha256 = (x) => createHash('sha256').update(x).digest();
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const authData = (rpId, flags, count) => Buffer.concat([sha256(rpId), Buffer.from([flags]), u32(count)]);

/** An assertion as the browser would hand it to your server (simplified encoding). */
function assertion({ challenge = 'ch-7Qx', origin = ORIGIN, type = 'webauthn.get', rpId = RP_ID, flags = 0x05, signCount = 8, key = KEY, sentCount } = {}) {
  const clientDataJSON = JSON.stringify({ type, challenge, origin });
  const signedAuth = authData(rpId, flags, signCount);
  const signature = sign(null, Buffer.concat([signedAuth, sha256(clientDataJSON)]), key).toString('base64url');
  const sent = sentCount === undefined ? signedAuth : authData(rpId, flags, sentCount);
  return { clientDataJSON, authenticatorData: sent.toString('hex'), signature };
}
const CRED = { id: 'cred-1', publicKeyPem: PUB_PEM, signCount: 7 };
const EXPECTED = { challenge: 'ch-7Qx', origin: ORIGIN, rpId: RP_ID };
const RP_HASH = sha256(RP_ID).toString('hex');

export default lesson('passkeys', 'Passkeys and WebAuthn', `
## A credential that cannot be phished

A **passkey** is a key pair. The private key never leaves the user's authenticator (a phone, a laptop's secure chip, a security key, or a password manager that syncs it). Your server stores only the **public key**. Logging in means signing a fresh server challenge, so there is no shared secret to steal, guess, or type into the wrong site.

The phishing resistance comes from the browser, not the user. Every credential is scoped to a **relying party id** (\`rpId\`, your domain). On \`app-test.example\` the browser simply does not offer the passkey for \`app.test\`, and every signature covers the **origin** the browser actually saw. A relayed TOTP code works on a phishing page; a relayed passkey assertion does not.

### The two ceremonies

- **Registration**: the server sends a random challenge, its rpId and a user handle. The authenticator creates a key pair for that rpId and returns a credential id and the public key. Store \`{ credentialId, publicKey, signCount, userId }\`.
- **Authentication**: the server sends a new single-use challenge. The authenticator returns \`clientDataJSON\` (type, challenge, origin), \`authenticatorData\` (a SHA-256 of the rpId, flag bits, a signature counter) and a signature over \`authenticatorData || sha256(clientDataJSON)\`.

### Worked example: the server's checks

\`\`\`js
const client = JSON.parse(a.clientDataJSON);
if (client.type !== 'webauthn.get') return fail('wrong-type');
if (client.challenge !== expected.challenge) return fail('challenge');
if (client.origin !== expected.origin) return fail('origin');
const auth = Buffer.from(a.authenticatorData, 'hex');
if (!auth.subarray(0, 32).equals(sha256(expected.rpId))) return fail('rp-id');
if (!(auth[32] & 0x01)) return fail('user-presence');      // UP: someone touched it
if (!(auth[32] & 0x04)) return fail('user-verification');  // UV: PIN or biometric
const signed = Buffer.concat([auth, sha256(a.clientDataJSON)]);
if (!verify(null, signed, publicKey, signature)) return fail('bad-signature');
\`\`\`

Exact comparisons on the challenge and origin, a hash comparison on the rpId, two flag bits, then the signature with the **stored** public key. Last comes the signature counter: when either the stored or the new count is nonzero, the new one must be larger, or the credential may have been cloned. Synced passkeys often always report 0.

In production, use a maintained library (for example \`@simplewebauthn/server\`) for the CBOR and COSE decoding and attestation. This lesson uses a simplified encoding (a JSON string and hex) and Ed25519 keys so the checks themselves are visible and deterministic.

### Common mistakes

- Reusing a challenge, or never deleting it after use, which lets a captured assertion be replayed.
- Comparing the origin with \`endsWith\` or \`includes\` instead of exact equality.
- Treating passkeys as a second factor bolted onto a weak password reset. Account recovery is now the weakest path; protect it like a login.
`, [
  quiz({
    slug: 'quiz-passkey-phishing',
    prompt: 'A phishing site relays everything between the victim and your login page in real time. Why does this work against TOTP but not against passkeys?',
    options: [
      'The browser binds every signed assertion to the real origin and the rpId',
      'Passkeys rotate every 30 seconds, so a relayed one expires before use',
      'The private key is kept on your server, which only signs for the real site',
      'Passkeys need a 6-digit code as well, and phishing pages cannot read it',
    ],
    answer: 0,
    hints: ['Who checks which site is asking: the user, or the browser?'],
    skills: ['authentication'],
    explanation: 'A TOTP code is just six digits; whoever holds them can type them anywhere within 30 seconds. A passkey signature covers the origin the browser saw and an rpId hash, and the browser will not even offer the credential to a different site, so a relay has nothing usable to forward.',
  }),
  stepsEx({
    slug: 'worked-passkey-ceremonies',
    title: 'Registering and using a passkey',
    prompt: 'Ana adds a passkey to her account on `app.test`, then logs in with it. Follow the data.',
    tier: 'core',
    steps: [
      { text: 'Registration: the server sends a random challenge, `rpId: "app.test"` and Ana\'s user handle. Her phone creates a new key pair scoped to app.test and returns a credential id and the public key.',
        question: 'What should the server store?', options: ['A hash of the passkey, the way it hashes a password', 'The credential id, public key and signCount', 'The private key, encrypted with a server-side key'], answer: 1 },
      { text: 'Store the credential id, public key, signature counter and the user it belongs to. There is nothing secret in that row. Next week a phishing page at `app-test.example` proxies her login.',
        question: 'What happens on the phishing page?', options: ['The browser offers no app.test passkey on that origin', 'Her phone signs normally; only Ana can notice the fake URL', 'The phone signs with the phishing site\'s key, which the server rejects'], answer: 0 },
      { text: 'Credentials are scoped to their rpId, and the browser enforces it. On the real site she logs in: the server checks type, the single-use challenge, origin, rpId hash, the UP and UV flags, the signature with the stored public key, then the counter.',
        question: 'Your table of passkey public keys leaks. What can an attacker do with it?', options: ['Log in as any user by replaying a stored public key', 'Crack the keys offline, like a table of password hashes', 'Nothing useful: a public key cannot sign'], answer: 2 },
      { text: 'A public key only verifies. That is the deep difference from passwords: the server holds nothing worth stealing for login, so the weakest remaining path is **account recovery**, which needs the same care as login.' },
    ],
    hints: ['Which half of a key pair can produce a signature?'],
    explanation: 'Passkeys move the secret to the user\'s device and let the browser check the site. The server stores public data and verifies fresh signatures, so phishing and database leaks stop being login threats.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'parse-auth-data',
    title: 'Read the authenticator data',
    prompt: 'Export `parseAuthData(hex)`. The first 37 bytes of authenticator data are: 32 bytes `rpIdHash`, 1 byte of flags, then a 4-byte big-endian `signCount`. Return `{ rpIdHash, up, uv, signCount }` where `rpIdHash` is lowercase hex, `up` is flag bit `0x01` and `uv` is flag bit `0x04` (booleans). Return `null` when the input is not even-length hex or is shorter than 37 bytes.',
    fn: 'parseAuthData',
    cases: [
      { args: [authData(RP_ID, 0x05, 8).toString('hex')], expect: { rpIdHash: RP_HASH, up: true, uv: true, signCount: 8 } },
      { args: [authData(RP_ID, 0x01, 0x01020304).toString('hex')], expect: { rpIdHash: RP_HASH, up: true, uv: false, signCount: 16909060 } },
      { args: [authData('evil.test', 0x04, 0).toString('hex')], expect: { rpIdHash: sha256('evil.test').toString('hex'), up: false, uv: true, signCount: 0 } },
      { args: [authData(RP_ID, 0x45, 3).toString('hex') + 'a1b2'], expect: { rpIdHash: RP_HASH, up: true, uv: true, signCount: 3 } },
      { args: [authData(RP_ID, 0x05, 8).toString('hex').slice(0, 72)], expect: null },
      { args: ['zz'.repeat(37)], expect: null },
    ],
    starter: 'export function parseAuthData(hex) {\n  // your code here\n}\n',
    solution: code`
      export function parseAuthData(hex) {
        if (typeof hex !== 'string' || !/^(?:[0-9a-f]{2})+$/i.test(hex)) return null;
        const bytes = Buffer.from(hex, 'hex');
        if (bytes.length < 37) return null;
        const flags = bytes[32];
        return {
          rpIdHash: bytes.subarray(0, 32).toString('hex'),
          up: (flags & 0x01) !== 0,
          uv: (flags & 0x04) !== 0,
          signCount: bytes.readUInt32BE(33),
        };
      }
    `,
    hints: ['`Buffer.from(hex, "hex")` silently stops at the first bad pair, so validate the text first.', 'Flags are bit masks: `(flags & 0x04) !== 0`. `readUInt32BE(33)` reads the counter.'],
    explanation: 'Authenticator data is a fixed binary layout, so parsing is slicing. Extensions and attested credential data may follow the first 37 bytes (the fourth case), which a parser must tolerate. Other flag bits, such as 0x40, do not change UP or UV.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'verify-assertion',
    title: 'Verify a passkey assertion',
    prompt:
      'Export `verifyAssertion(credential, assertion, expected)`. `credential` is `{ id, publicKeyPem, signCount }` (an Ed25519 public key in PEM), `assertion` is `{ clientDataJSON, authenticatorData, signature }` (a JSON string, hex, base64url) and `expected` is `{ challenge, origin, rpId }`.\n\n' +
      'Return `{ ok: true, signCount }` or `{ ok: false, reason }`, checking in this order:\n\n' +
      "1. `'malformed'`: clientDataJSON is not JSON, or authenticatorData is under 37 bytes;\n" +
      "2. `'wrong-type'`: client `type` is not `'webauthn.get'`;\n" +
      "3. `'challenge'` / `'origin'`: not exactly equal to the expected values;\n" +
      "4. `'rp-id'`: the first 32 bytes are not `sha256(expected.rpId)`;\n" +
      "5. `'user-presence'` (flag `0x01` clear), then `'user-verification'` (flag `0x04` clear);\n" +
      "6. `'bad-signature'`: `crypto.verify(null, authenticatorData || sha256(clientDataJSON), publicKey, signature)` fails;\n" +
      "7. `'cloned'`: the stored or the new counter is nonzero, and the new counter is not greater than the stored one.",
    fn: 'verifyAssertion',
    cases: [
      { args: [CRED, assertion(), EXPECTED], expect: { ok: true, signCount: 8 } },
      { args: [CRED, assertion({ challenge: 'ch-old' }), EXPECTED], expect: { ok: false, reason: 'challenge' } },
      { args: [CRED, assertion({ origin: 'https://app.test.evil.example' }), EXPECTED], expect: { ok: false, reason: 'origin' } },
      { args: [CRED, assertion({ origin: 'https://app.test.evil.example', key: OTHER }), EXPECTED], expect: { ok: false, reason: 'origin' } },
      { args: [CRED, assertion({ type: 'webauthn.create' }), EXPECTED], expect: { ok: false, reason: 'wrong-type' } },
      { args: [CRED, assertion({ rpId: 'evil.test' }), EXPECTED], expect: { ok: false, reason: 'rp-id' } },
      { args: [CRED, assertion({ flags: 0x04 }), EXPECTED], expect: { ok: false, reason: 'user-presence' } },
      { args: [CRED, assertion({ flags: 0x01 }), EXPECTED], expect: { ok: false, reason: 'user-verification' } },
      { args: [CRED, assertion({ key: OTHER }), EXPECTED], expect: { ok: false, reason: 'bad-signature' } },
      { args: [CRED, assertion({ signCount: 8, sentCount: 9 }), EXPECTED], expect: { ok: false, reason: 'bad-signature' } },
      { args: [CRED, assertion({ signCount: 5 }), EXPECTED], expect: { ok: false, reason: 'cloned' } },
      { args: [CRED, assertion({ signCount: 7 }), EXPECTED], expect: { ok: false, reason: 'cloned' } },
      { args: [{ ...CRED, signCount: 0 }, assertion({ signCount: 0 }), EXPECTED], expect: { ok: true, signCount: 0 } },
      { args: [CRED, { ...assertion(), clientDataJSON: '{not json' }, EXPECTED], expect: { ok: false, reason: 'malformed' } },
      { args: [CRED, { ...assertion(), authenticatorData: 'abcd' }, EXPECTED], expect: { ok: false, reason: 'malformed' } },
    ],
    starter: "import { createHash, createPublicKey, verify } from 'node:crypto';\n\nexport function verifyAssertion(credential, assertion, expected) {\n  // your code here\n}\n",
    solution: code`
      import { createHash, createPublicKey, verify } from 'node:crypto';

      const sha256 = (x) => createHash('sha256').update(x).digest();
      const fail = (reason) => ({ ok: false, reason });

      export function verifyAssertion(credential, assertion, expected) {
        let client;
        try { client = JSON.parse(assertion.clientDataJSON); } catch { return fail('malformed'); }
        const auth = Buffer.from(String(assertion.authenticatorData), 'hex');
        if (auth.length < 37) return fail('malformed');
        if (client.type !== 'webauthn.get') return fail('wrong-type');
        if (client.challenge !== expected.challenge) return fail('challenge');
        if (client.origin !== expected.origin) return fail('origin');
        if (!auth.subarray(0, 32).equals(sha256(expected.rpId))) return fail('rp-id');
        if (!(auth[32] & 0x01)) return fail('user-presence');
        if (!(auth[32] & 0x04)) return fail('user-verification');
        const signed = Buffer.concat([auth, sha256(assertion.clientDataJSON)]);
        const key = createPublicKey(credential.publicKeyPem);
        if (!verify(null, signed, key, Buffer.from(assertion.signature, 'base64url'))) return fail('bad-signature');
        const signCount = auth.readUInt32BE(33);
        if ((signCount !== 0 || credential.signCount !== 0) && signCount <= credential.signCount) return fail('cloned');
        return { ok: true, signCount };
      }
    `,
    hints: ['Ed25519 takes `null` as the algorithm: `verify(null, data, publicKey, signatureBuffer)`.', 'The signed bytes are the authenticator data followed by the SHA-256 of the clientDataJSON string.', 'A counter equal to the stored one is also a clone signal; only `0` and `0` together are fine.'],
    explanation: 'The order mirrors the WebAuthn spec: cheap exact checks on what the browser saw, then the rpId hash and flags, then the signature with the public key you stored at registration, then the counter. Editing the counter after signing (case 10) breaks the signature, which is why the counter can be trusted at all.',
    skills: ['authentication'],
  }),
  spotEx({
    slug: 'spot-challenge-reuse',
    title: 'The replayed passkey login',
    prompt: 'A security review captured one passkey login (a synced passkey that always reports `signCount` 0) and replayed the same assertion an hour later from another machine. **It logged in.** `verifyAssertion` is correct. Click the line that has to change.',
    code: code`
      function finishLogin(session, credential, assertion) {
        const challenge = session.passkeyChallenge;
        if (!challenge) return { ok: false };
        const result = verifyAssertion(credential, assertion, { challenge, origin: ORIGIN, rpId: RP_ID });
        if (!result.ok) return { ok: false };
        credential.signCount = result.signCount;
        return { ok: true, userId: credential.userId };
      }`,
    bugLines: [2],
    hints: ['How many times can one challenge be used here?'],
    explanation: 'Line 2 reads the challenge but never removes it, so the session keeps accepting signatures over the same challenge, and a counter stuck at 0 cannot catch the replay. Read and delete it in one step (`const challenge = session.passkeyChallenge; delete session.passkeyChallenge;`) so every assertion needs a fresh challenge.',
    skills: ['debugging', 'authentication'],
  }),
  explainBack({
    slug: 'explain-passkeys',
    title: 'Explain it: why passkeys resist phishing',
    prompt: 'explain why a passkey login cannot be relayed by a phishing site the way a TOTP code can, and why a leaked table of passkey public keys does not let anyone log in.',
    points: [
      ['origin-bound', 'The browser scopes the credential to the rpId and the signature covers the origin it saw, so a relay has nothing usable.'],
      ['public-only', 'The server stores only public keys, which verify but cannot sign.'],
    ],
    answer: 'A TOTP code is six digits anyone can retype within 30 seconds. A passkey signs a fresh challenge plus the origin the browser saw, and the browser only offers it on its own rpId, so a phishing relay gets nothing it can use. The server keeps only public keys, which can verify a signature but never make one.',
    explanation: 'Phishing resistance and leak resistance both come from asymmetric keys plus browser-enforced scoping. Recovery flows become the weakest path.',
  }),
]);
