// Shared helpers for the Files, Uploads & Streams course.
// Everything runs in memory: Readable/Writable/Transform streams from node:stream,
// Buffers built in the tests, and hashes from node:crypto. No real file system access.

export const COURSE = 'files-streams';

/** A code test: name + body. */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** First assertion of a codeEx test: the export exists. */
export const has = (fn) => `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\n`;

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Starter: optional import line + a commented signature with a hole. */
export const S = (sig, imports = '') => `${imports ? imports + '\n\n' : ''}export function ${sig} {\n  // your code here\n}\n`;

/** Async starter. */
export const SA = (sig, imports = '') => `${imports ? imports + '\n\n' : ''}export async function ${sig} {\n  // your code here\n}\n`;

/**
 * Raw dedenting template tag. Unlike `code`, backslash escapes stay as typed,
 * so '\n' inside a solution string stays a two-character escape in the output.
 */
export function R(strings, ...vals) {
  const raw = strings.raw.reduce((acc, s, i) => acc + s + (i < vals.length ? String(vals[i]) : ''), '');
  const lines = raw.replace(/^\r?\n/, '').trimEnd().split('\n');
  const indents = lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length);
  const min = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(min)).join('\n');
}

/** Test preamble with stream helpers. */
export const PRE = `
const { Readable, Writable, Transform, PassThrough } = await import('node:stream');
const { pipeline } = await import('node:stream/promises');
const { once } = await import('node:events');
const collect = async (r) => { const out = []; for await (const c of r) out.push(c); return out; };
const text = async (r) => { const out = []; for await (const c of r) out.push(Buffer.isBuffer(c) ? c : Buffer.from(String(c))); return Buffer.concat(out).toString('utf8'); };
const sink = (opts = {}) => { const chunks = []; const { delay, ...rest } = opts; const w = new Writable({ ...rest, write(c, e, cb) { chunks.push(c); if (delay) setTimeout(cb, delay); else cb(); } }); w.chunks = chunks; return w; };
`;

export const J = (v) => JSON.stringify(v);

/** Test helper: mp(boundary, parts) builds a multipart/form-data body as a Buffer. */
export const MP = R`
const mp = (boundary, parts, { preamble = '' } = {}) => {
  const out = [Buffer.from(preamble)];
  for (const p of parts) {
    out.push(Buffer.from('--' + boundary + '\r\n'));
    let h = 'Content-Disposition: form-data; name="' + p.name + '"';
    if (p.filename !== undefined) h += '; filename="' + p.filename + '"';
    out.push(Buffer.from(h + '\r\n'));
    if (p.type) out.push(Buffer.from('Content-Type: ' + p.type + '\r\n'));
    out.push(Buffer.from('\r\n'));
    out.push(Buffer.isBuffer(p.data) ? p.data : Buffer.from(p.data));
    out.push(Buffer.from('\r\n'));
  }
  out.push(Buffer.from('--' + boundary + '--\r\n'));
  return Buffer.concat(out);
};
`;
