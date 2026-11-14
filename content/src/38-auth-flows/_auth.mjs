// Shared helpers for the Authentication Flows course.
// Reference implementations here run at BUILD TIME to compute expected values with the
// same node:crypto the learner uses. Everything that stands in for a browser, an email
// provider, or an OAuth server is a deterministic plain-JS simulation.
import { scryptSync, createHash, createHmac } from 'node:crypto';
import { writtenEx } from '../_lib.mjs';

export const COURSE = 'auth-flows';

/** A code test: name + body (+ optional JSON input for feedback). */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** First assertion of a codeEx test: the export exists. */
export const has = (fn) => `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\n`;

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Starter: optional import line + a commented signature with a hole. */
export const S = (sig, imports = '') => `${imports ? imports + '\n\n' : ''}export function ${sig} {\n  // your code here\n}\n`;

/** makeClock(start): fake clock with now() / advance(ms) / set(ms). */
export const CLOCK =
  'const makeClock = (start = 0) => { let t = start; return { now: () => t, advance: (ms) => { t += ms; }, set: (ms) => { t = ms; } }; };';

/**
 * Explain-back (wave 15 core shape): a short written item, core, difficulty 2.
 * points: [[id, label], ...] (2-3 rubric bullets); answer: model answer of about 200-350 characters.
 */
export function explainBack({ slug, title, prompt, points, answer, explanation, hints = [], skills = ['authentication'] }) {
  if (answer.length < 180 || answer.length > 380) throw new Error(`explain-back ${slug}: model answer is ${answer.length} chars (want about 200-350)`);
  return writtenEx({
    slug, title, prompt: `In 2–3 sentences, ${prompt}`, difficulty: 2, tier: 'core', skills,
    starter: '', solution: answer, rubric: points.map(([id, label]) => ({ id, label })), hints, explanation,
  });
}

export const sha256hex = (s) => createHash('sha256').update(s).digest('hex');
export const sha256b64url = (s) => createHash('sha256').update(s).digest('base64url');
export const hmacB64url = (secret, s) => createHmac('sha256', secret).update(s).digest('base64url');
export const b64urlJson = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');

export function scryptHex(password, saltHex, N, r = 8, p = 1, keylen = 32) {
  return scryptSync(password, Buffer.from(saltHex, 'hex'), keylen, { N, r, p }).toString('hex');
}

/** Encoded record used throughout the course: scrypt$N$r$p$saltHex$hashHex */
export function encodeScrypt(password, saltHex, N = 1024, r = 8, p = 1, keylen = 32) {
  return ['scrypt', N, r, p, saltHex, scryptHex(password, saltHex, N, r, p, keylen)].join('$');
}

export const SALT1 = '0102030405060708090a0b0c0d0e0f10';
export const SALT2 = 'a1a2a3a4a5a6a7a8a9aaabacadaeafb0';
export const SALT3 = 'ffeeddccbbaa99887766554433221100';

// ---- HOTP / TOTP reference ----
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32Encode(buf) {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function base32Decode(str) {
  const clean = str.replace(/[\s=]/g, '').toUpperCase();
  let bits = 0, value = 0; const out = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx < 0) return null;
    value = (value << 5) | idx; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
export function hotpRef(key, counter, digits = 6, alg = 'sha1') {
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buf.writeUInt32BE(counter % 2 ** 32, 4);
  const mac = createHmac(alg, key).update(buf).digest();
  const off = mac[mac.length - 1] & 0x0f;
  const bin = ((mac[off] & 0x7f) << 24) | (mac[off + 1] << 16) | (mac[off + 2] << 8) | mac[off + 3];
  return String(bin % 10 ** digits).padStart(digits, '0');
}
export const totpRef = (key, seconds, digits = 6, alg = 'sha1', period = 30) => hotpRef(key, Math.floor(seconds / period), digits, alg);
