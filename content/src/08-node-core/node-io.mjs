// Wave 17: real Node I/O APIs. fs/promises exercises receive an injected stand-in with the same method signatures
// (no user files are touched); stream exercises use real node:stream in memory; the node:http handler is driven by
// the grader's `inject`; the fetch client receives an injected fetch so no network is used.
import { lesson, module_, codeEx, quiz, fillEx, spotEx, code } from '../_lib.mjs';

const C = 'node-core/node-io';
const t = (name, body) => ({ name, code: body });
const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');\n`;
// An in-memory stand-in for node:fs/promises: files in a Map, errors carry `code` like the real ones.
const FAKE_FS = `
const enoent = (p) => Object.assign(new Error("ENOENT: no such file or directory, open '" + p + "'"), { code: 'ENOENT' });
const makeFs = (files = {}) => {
  const data = new Map(Object.entries(files));
  const log = [];
  return { data, log,
    async readFile(p, enc) { log.push(['readFile', p, enc]); if (!data.has(p)) throw enoent(p); const v = data.get(p); if (v instanceof Error) throw v; return v; },
    async writeFile(p, text) { log.push(['writeFile', p]); data.set(p, String(text)); },
    async rename(from, to) { log.push(['rename', from, to]); if (!data.has(from)) throw enoent(from); data.set(to, data.get(from)); data.delete(from); },
    async mkdir(p, opts) { log.push(['mkdir', p, !!(opts && opts.recursive)]); },
    async rm(p) { log.push(['rm', p]); data.delete(p); },
  };
};
`;
const STREAMS = "const { Readable, Writable } = await import('node:stream');\nconst { pipeline } = await import('node:stream/promises');\nconst sink = () => { const out = []; return { out, stream: new Writable({ write(chunk, enc, cb) { out.push(String(chunk)); cb(); } }) }; };\n";

// ---------------------------------------------------------------- Lesson 1: fs/promises
const files = lesson('fs-promises', 'Files with fs/promises', `
## Promise-based file I/O

\`node:fs/promises\` has the same operations as \`fs\`, returning promises instead of taking callbacks. Use it in servers: the synchronous versions (\`readFileSync\`) block the event loop, so every other request waits while the disk works.

~~~js
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import path from 'node:path';

export async function readJsonOr(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));   // 1. text, then parse
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;        // 2. missing file is expected
    throw err;                                         // 3. anything else is a real error
  }
}

export async function writeJsonAtomic(file, value) {
  await mkdir(path.dirname(file), { recursive: true }); // 4. ok if it already exists
  const tmp = file + '.tmp';
  await writeFile(tmp, JSON.stringify(value, null, 2) + '\\n');
  await rename(tmp, file);                              // 5. readers never see half a file
}
~~~

Line 1 passes \`'utf8'\` so \`readFile\` returns a string instead of a Buffer. Line 2 checks the error's **\`code\`** (\`ENOENT\`, \`EACCES\`, \`EEXIST\`): messages are for humans and include the path. Line 3 rethrows everything else, including a \`SyntaxError\` from a corrupt file, so it is noticed instead of silently replaced. Line 4's \`recursive: true\` creates missing parents and does not fail when the folder exists. Line 5 is the **atomic write**: a crash during \`writeFile\` leaves only a stray temp file, never a truncated config, because \`rename\` replaces the target in one step on the same file system.

The exercises receive the file functions as an argument (an in-memory stand-in with the same signatures), so tests never touch your disk.

### Common mistakes

- \`readFileSync\` inside a request handler.
- Comparing \`err.message\` instead of \`err.code\`.
- Catching every error and returning the fallback, which hides permission problems and corrupt files.
- Writing a config in place, so a crash mid-write leaves invalid JSON.
`, [
  quiz({
    slug: 'quiz-fs-sync-in-server',
    prompt: 'A request handler calls `fs.readFileSync` on a 50 MB report. While it reads, what happens to the other requests the server is handling?',
    options: [
      'They wait: the synchronous read blocks the single JavaScript thread',
      'They keep running, because Node reads files on a background thread',
      'They are rejected with 503 until the read is finished and returns',
      'They run normally, but their responses are sent after the read ends',
    ],
    answer: 0,
    explanation: 'A synchronous fs call runs on the main thread and returns only when the data is in memory, so no other JavaScript runs meanwhile: every request stalls. `fs/promises` hands the work to libuv\'s thread pool and lets the event loop keep serving requests until the promise settles.',
    skills: ['async-control-flow'],
  }),
  codeEx({
    slug: 'read-json-or',
    title: 'Read JSON, or a default when the file is missing',
    difficulty: 2,
    prompt:
      'Export `async readJsonOr(fs, file, fallback)`. `fs` has the same `readFile(path, encoding)` as `node:fs/promises` (the tests pass an in-memory stand-in).\n\n' +
      "- Read `file` as `'utf8'` text and return `JSON.parse` of it.\n" +
      "- If the error's `code` is `'ENOENT'` (no such file), return `fallback`.\n" +
      '- Rethrow every other error, including a `SyntaxError` from invalid JSON.',
    starter: 'export async function readJsonOr(fs, file, fallback) {\n  // your code here\n}\n',
    solution: code`
      export async function readJsonOr(fs, file, fallback) {
        let text;
        try {
          text = await fs.readFile(file, 'utf8');
        } catch (err) {
          if (err && err.code === 'ENOENT') return fallback;
          throw err;
        }
        return JSON.parse(text);
      }
    `,
    tests: [
      t('reads and parses an existing file as utf8', has('readJsonOr') + FAKE_FS + "const fs = makeFs({ '/app/config.json': '{\"port\": 8080}' });\nassert.deepStrictEqual(await mod.readJsonOr(fs, '/app/config.json', {}), { port: 8080 });\nassert.deepStrictEqual(fs.log[0], ['readFile', '/app/config.json', 'utf8']);"),
      t('a missing file gives the fallback', FAKE_FS + "const fs = makeFs({});\nconst fallback = { port: 3000 };\nassert.equal(await mod.readJsonOr(fs, '/nope.json', fallback), fallback);"),
      t('other errors are not swallowed', FAKE_FS + "const denied = Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' });\nconst fs = makeFs({ '/secret.json': denied, '/bad.json': '{ not json' });\nawait assert.rejects(mod.readJsonOr(fs, '/secret.json', {}), (e) => e.code === 'EACCES');\nawait assert.rejects(mod.readJsonOr(fs, '/bad.json', {}), SyntaxError);"),
      t('the error code decides, not the message', FAKE_FS + "const odd = Object.assign(new Error('something ENOENT-looking happened'), { code: 'EIO' });\nconst fs = makeFs({ '/x.json': odd });\nawait assert.rejects(mod.readJsonOr(fs, '/x.json', {}), (e) => e.code === 'EIO');"),
    ],
    hints: [
      'Wrap only the read in try/catch, so a parse error is not mistaken for a missing file.',
      "In the catch: if (err.code === 'ENOENT') return fallback; otherwise throw err. Parse after the try.",
    ],
    explanation: 'A missing file is a normal situation (first run, optional config), so it maps to a default; every other failure means something is wrong and must surface. Checking `err.code` is reliable, while messages vary between platforms and include the path. Keeping `JSON.parse` outside the `try` makes the separation explicit: corrupt data throws a `SyntaxError` the caller sees.',
    skills: ['error-handling', 'async-control-flow'],
  }),
  codeEx({
    slug: 'write-json-atomic',
    title: 'An atomic JSON write',
    difficulty: 2,
    prompt:
      'Export `async writeJsonAtomic(fs, file, value)`. `fs` has `mkdir`, `writeFile` and `rename` like `node:fs/promises`; import `path` from `node:path` for `path.posix.dirname`.\n\n' +
      '1. `await fs.mkdir(dirname(file), { recursive: true })`.\n' +
      "2. Write `JSON.stringify(value, null, 2) + '\\n'` to `file + '.tmp'`.\n" +
      '3. `await fs.rename(file + \'.tmp\', file)`.\n\n' +
      'If writing fails, the error propagates and `rename` is never called, so the old file stays intact.',
    starter: "import path from 'node:path';\n\nexport async function writeJsonAtomic(fs, file, value) {\n  // your code here\n}\n",
    solution: code`
      import path from 'node:path';

      export async function writeJsonAtomic(fs, file, value) {
        await fs.mkdir(path.posix.dirname(file), { recursive: true });
        const tmp = file + '.tmp';
        await fs.writeFile(tmp, JSON.stringify(value, null, 2) + '\\n');
        await fs.rename(tmp, file);
      }
    `,
    tests: [
      t('writes a temp file, then renames it over the target', has('writeJsonAtomic') + FAKE_FS + "const fs = makeFs({ '/data/app/state.json': '{}' });\nawait mod.writeJsonAtomic(fs, '/data/app/state.json', { n: 1 });\nassert.deepStrictEqual(fs.log, [['mkdir', '/data/app', true], ['writeFile', '/data/app/state.json.tmp'], ['rename', '/data/app/state.json.tmp', '/data/app/state.json']]);\nassert.equal(fs.data.get('/data/app/state.json'), '{\\n  \"n\": 1\\n}\\n');\nassert.equal(fs.data.has('/data/app/state.json.tmp'), false);"),
      t('a failed write leaves the old file and never renames', FAKE_FS + "const fs = makeFs({ '/c.json': 'OLD' });\nfs.writeFile = async () => { fs.log.push(['writeFile-failed']); throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' }); };\nawait assert.rejects(mod.writeJsonAtomic(fs, '/c.json', { a: 1 }), (e) => e.code === 'ENOSPC');\nassert.equal(fs.data.get('/c.json'), 'OLD');\nassert.ok(!fs.log.some((e) => e[0] === 'rename'), 'rename must not run after a failed write');"),
      t('each step is awaited before the next starts', FAKE_FS + "const fs = makeFs({});\nconst order = [];\nfs.writeFile = async (p, text) => { await new Promise((r) => setTimeout(r, 10)); order.push('write done'); fs.data.set(p, text); };\nconst realRename = fs.rename;\nfs.rename = async (a, b) => { order.push('rename'); return realRename(a, b); };\nawait mod.writeJsonAtomic(fs, '/slow.json', [1, 2]);\nassert.deepStrictEqual(order, ['write done', 'rename']);\nassert.equal(fs.data.get('/slow.json'), '[\\n  1,\\n  2\\n]\\n');"),
    ],
    hints: [
      'Three awaited calls in order: mkdir with recursive: true, writeFile to the temp name, rename onto the real name.',
      "path.posix.dirname('/data/app/state.json') is '/data/app'; the temp name is file + '.tmp'.",
    ],
    explanation: 'Readers only ever see the old file or the complete new one, because `rename` swaps the name in a single step; a crash mid-write leaves just a stray `.tmp`. Awaiting every step matters: renaming before the write has finished would publish a partial file. `recursive: true` makes `mkdir` succeed whether or not the folder already exists.',
    skills: ['async-control-flow', 'error-handling'],
  }),
  fillEx({
    slug: 'fill-fs-promises',
    title: 'Import and read with fs/promises',
    difficulty: 1,
    prompt: 'Complete the import and the call so `text` is a string, and missing files are recognized reliably.',
    template: "import { readFile } from 'node:fs/___';\n\ntry {\n  const text = await readFile(file, '___');\n} catch (err) {\n  if (err.___ === 'ENOENT') useDefaults();\n  else throw err;\n}",
    blanks: [['promises'], ['utf8', 'utf-8'], ['code']],
    hints: ['Without an encoding, readFile resolves to a Buffer.'],
    explanation: '`node:fs/promises` is the promise API. Passing `\'utf8\'` decodes the bytes into a string. Node file errors carry a stable `code` such as `ENOENT`, which is what code should compare.',
    skills: ['error-handling'],
  }),
  spotEx({
    slug: 'spot-enoent-message',
    title: 'Spot the bug: the default that never applies',
    difficulty: 2,
    prompt: 'On a fresh install there is no `settings.json`, and the app should start with defaults. Instead it crashes with `ENOENT: no such file or directory, open \'settings.json\'`. Which line is wrong?',
    code: code`
      import { readFile } from 'node:fs/promises';

      export async function loadSettings() {
        try {
          return JSON.parse(await readFile('settings.json', 'utf8'));
        } catch (err) {
          if (err.message === 'ENOENT') return { theme: 'light' };
          throw err;
        }
      }
    `,
    bugLines: [7],
    hints: ['Print err.message for a missing file: is it exactly "ENOENT"?'],
    explanation: "Line 7 compares the message, which is the whole sentence `ENOENT: no such file or directory, open 'settings.json'`, so the comparison is false and the error is rethrown. Compare the error code: `if (err.code === 'ENOENT')`.",
    skills: ['error-handling'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: streams with pipeline
const streams = lesson('stream-pipeline', 'Streams with pipeline', `
## Connect streams so errors and backpressure are handled

The streams lesson modelled chunks and backpressure as plain data. Real code uses \`node:stream\`: a **Readable** produces chunks, a **Transform** changes them, a **Writable** consumes them. Connect them with **\`pipeline\`** from \`node:stream/promises\`, not \`.pipe()\`:

~~~js
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const upper = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, String(chunk).toUpperCase());    // 1. pass the changed chunk on
  },
});

await pipeline(Readable.from(['ab', 'c']), upper, destination); // 2. resolves when all data is written
~~~

Line 1 hands the transformed chunk to \`callback\` (the first argument is an error, or \`null\`). Line 2 wires the three streams with backpressure, resolves when the destination has finished, and **rejects if any stream fails**, destroying the others so file handles and sockets are released. \`a.pipe(b).pipe(c)\` does none of that error handling: an error in \`a\` leaves \`c\` open, and an unhandled \`'error'\` event can crash the process.

Chunks arrive split at arbitrary points. A line-based transform keeps the unfinished tail of each chunk and implements \`flush(callback)\` to emit the last line when the input ends without a newline.

\`Readable.from(iterable)\` turns an array or async generator into a stream, which is how the exercises build sources in memory.

### Common mistakes

- \`.pipe()\` chains without error handling.
- Forgetting \`await\` on \`pipeline\`, so the function returns before the data is written.
- Splitting each chunk on \`'\\n'\` without keeping the partial line between chunks.
- No \`flush\`, so the final line without a trailing newline is lost.
`, [
  quiz({
    slug: 'quiz-pipe-vs-pipeline',
    prompt: 'An export runs `source.pipe(gzip).pipe(file)`. Halfway through, `source` emits an error. What does `pipeline(source, gzip, file)` do differently?',
    options: [
      'It rejects and destroys all three streams, so nothing is left open',
      'It retries the source from the start, then completes the export',
      'Nothing; pipe and pipeline both ignore errors from the source',
      'It skips the bad chunk and keeps writing the rest into the file',
    ],
    answer: 0,
    explanation: '`.pipe()` forwards data and backpressure but not errors: the failing source does not close `gzip` or `file`, and an `\'error\'` event without a listener can crash the process. `pipeline` listens on every stream, destroys all of them on the first failure, and reports it through one rejected promise.',
    skills: ['streams', 'error-handling'],
  }),
  codeEx({
    slug: 'upper-transform',
    title: 'A Transform stream',
    difficulty: 2,
    prompt: "Export `makeUpper()` returning a new `Transform` (from `node:stream`) that turns each chunk into a string and uppercases it. The tests connect it with `pipeline(Readable.from([...]), mod.makeUpper(), sink)`.",
    starter: "import { Transform } from 'node:stream';\n\nexport function makeUpper() {\n  // return new Transform({ transform(chunk, encoding, callback) { ... } })\n}\n",
    solution: code`
      import { Transform } from 'node:stream';

      export function makeUpper() {
        return new Transform({
          transform(chunk, encoding, callback) {
            callback(null, String(chunk).toUpperCase());
          },
        });
      }
    `,
    tests: [
      t('uppercases every chunk through pipeline', has('makeUpper') + STREAMS + "const s = sink();\nawait pipeline(Readable.from(['ab', 'c', 'de']), mod.makeUpper(), s.stream);\nassert.equal(s.out.join(''), 'ABCDE');"),
      t('handles Buffer chunks and many of them', STREAMS + "const s = sink();\nconst chunks = Array.from({ length: 200 }, (_, i) => Buffer.from('x' + i));\nawait pipeline(Readable.from(chunks), mod.makeUpper(), s.stream);\nassert.equal(s.out.join(''), chunks.map((b) => String(b).toUpperCase()).join(''));"),
      t('each call returns a fresh stream', STREAMS + "const a = mod.makeUpper();\nconst b = mod.makeUpper();\nassert.notStrictEqual(a, b);\nconst s1 = sink(); const s2 = sink();\nawait pipeline(Readable.from(['q']), a, s1.stream);\nawait pipeline(Readable.from(['w']), b, s2.stream);\nassert.deepStrictEqual([s1.out.join(''), s2.out.join('')], ['Q', 'W']);"),
    ],
    hints: [
      'A Transform needs one method, transform(chunk, encoding, callback); call callback(null, output) for each chunk.',
      'String(chunk) works for both strings and Buffers; uppercase it and pass it to the callback.',
    ],
    explanation: "A Transform is both writable and readable: `pipeline` writes each chunk into it, and whatever you pass to `callback` comes out the other side, with backpressure handled for you. A stream can only be consumed once, which is why the factory returns a new one per call.",
    reviewOf: `${C}/stream-pipeline/csv-to-ndjson`,
    skills: ['streams'],
  }),
  codeEx({
    slug: 'csv-to-ndjson',
    title: 'Challenge: CSV lines to NDJSON with pipeline',
    difficulty: 3,
    prompt:
      'Export `async csvToNdjson(source, destination)`. `source` is a Readable of text chunks of a CSV file with a header line; `destination` is a Writable. Use `pipeline` from `node:stream/promises` with a `Transform` you write:\n\n' +
      '- Lines are separated by `\\n` (ignore a trailing `\\r`); chunks may split lines, and even the header, anywhere.\n' +
      '- The first line is the header: column names separated by `,` (no quoting in this exercise).\n' +
      '- Every following non-empty line becomes one JSON object `{ column: value }`, written as `JSON.stringify(obj) + \'\\n\'`.\n' +
      '- The last line may have no trailing newline (use `flush`).\n' +
      '- Resolve when everything is written; if the source fails, the returned promise rejects with its error.',
    starter: "import { Transform } from 'node:stream';\nimport { pipeline } from 'node:stream/promises';\n\nexport async function csvToNdjson(source, destination) {\n  // your code here\n}\n",
    solution: code`
      import { Transform } from 'node:stream';
      import { pipeline } from 'node:stream/promises';

      export async function csvToNdjson(source, destination) {
        let rest = '';
        let header = null;
        const emit = (stream, rawLine) => {
          const line = rawLine.endsWith('\\r') ? rawLine.slice(0, -1) : rawLine;
          if (header === null) { header = line.split(','); return; }
          if (line === '') return;
          const values = line.split(',');
          const row = Object.fromEntries(header.map((name, i) => [name, values[i] ?? '']));
          stream.push(JSON.stringify(row) + '\\n');
        };
        const toJson = new Transform({
          transform(chunk, encoding, callback) {
            const lines = (rest + String(chunk)).split('\\n');
            rest = lines.pop();
            for (const line of lines) emit(this, line);
            callback();
          },
          flush(callback) {
            if (rest !== '') emit(this, rest);
            callback();
          },
        });
        await pipeline(source, toJson, destination);
      }
    `,
    tests: [
      t('converts rows split across chunks, including a final line without newline', has('csvToNdjson') + STREAMS + "const s = sink();\nawait mod.csvToNdjson(Readable.from(['id,na', 'me\\n1,Ada\\n2,Gr', 'ace\\n3,Linus']), s.stream);\nassert.equal(s.out.join(''), '{\"id\":\"1\",\"name\":\"Ada\"}\\n{\"id\":\"2\",\"name\":\"Grace\"}\\n{\"id\":\"3\",\"name\":\"Linus\"}\\n');"),
      t('CRLF line endings and blank lines', STREAMS + "const s = sink();\nawait mod.csvToNdjson(Readable.from(['sku,qty\\r\\n', 'a1,2\\r\\n\\r\\n', 'b2,5\\r\\n']), s.stream);\nassert.equal(s.out.join(''), '{\"sku\":\"a1\",\"qty\":\"2\"}\\n{\"sku\":\"b2\",\"qty\":\"5\"}\\n');"),
      t('one character per chunk still works', STREAMS + "const s = sink();\nawait mod.csvToNdjson(Readable.from([...'k,v\\nx,1\\ny,2\\n']), s.stream);\nassert.equal(s.out.join(''), '{\"k\":\"x\",\"v\":\"1\"}\\n{\"k\":\"y\",\"v\":\"2\"}\\n');"),
      t('a failing source rejects the returned promise', STREAMS + "const s = sink();\nasync function* broken() { yield 'a,b\\n1,2\\n'; throw new Error('disk read failed'); }\nawait assert.rejects(mod.csvToNdjson(Readable.from(broken()), s.stream), /disk read failed/);"),
      t('the promise resolves only after the destination has every row', STREAMS + "const out = [];\nconst slow = new Writable({ write(chunk, enc, cb) { setTimeout(() => { out.push(String(chunk)); cb(); }, 5); } });\nawait mod.csvToNdjson(Readable.from(['a\\n1\\n2\\n3\\n']), slow);\nassert.equal(out.length, 3, 'await pipeline so the function resolves after the last write');"),
    ],
    hints: [
      'Keep the unfinished tail between chunks: split (rest + chunk) on newline, keep the last piece as the new rest, and process the complete lines.',
      'The first complete line is the header; implement flush(callback) to process a final rest that had no newline.',
      'Inside transform use this.push(JSON.stringify(row) + newline), call callback() once per chunk, and await pipeline(source, transform, destination).',
    ],
    explanation: 'Text streams cut lines at arbitrary byte positions, so a line parser must carry the partial line from one chunk to the next, and `flush` handles the input ending mid-line. `pipeline` does the rest: it applies backpressure (a slow destination slows the source), resolves only after the destination finished, and turns a failure anywhere into one rejection while destroying the other streams. Real CSV has quoting rules; production code would use a parser library for those.',
    skills: ['streams', 'async-control-flow'],
  }),
  fillEx({
    slug: 'fill-pipeline',
    title: 'Await a pipeline',
    difficulty: 1,
    prompt: 'Complete the code so all three streams are connected with error handling and the function waits until writing is done.',
    template: "import { ___ } from 'node:stream/promises';\n\nexport async function compress(source, gzip, destination) {\n  ___ pipeline(source, gzip, destination);\n}",
    blanks: [['pipeline'], ['await', 'return', 'return await']],
    hints: ['The promise version of pipeline lives in node:stream/promises.'],
    explanation: '`pipeline` from `node:stream/promises` returns a promise that settles when the destination finishes or any stream fails. Awaiting (or returning) it makes the caller wait for the result and see the error.',
    skills: ['streams'],
  }),
  spotEx({
    slug: 'spot-pipe-chain',
    title: 'Spot the bug: the export that never finishes',
    difficulty: 2,
    prompt: 'When the database cursor fails mid-export, the process crashes with an unhandled `\'error\'` event and the half-written file handle stays open. Which line should be replaced with `await pipeline(rows, toCsv, file)`?',
    code: code`
      export async function exportRows(db, path) {
        const rows = db.streamRows('SELECT * FROM orders');
        const toCsv = makeCsvTransform();
        const file = createWriteStream(path);
        rows.pipe(toCsv).pipe(file);
        return path;
      }
    `,
    bugLines: [5],
    hints: ['Which line connects the streams, and what does that method do with errors?'],
    explanation: '`.pipe()` on line 5 moves data and backpressure but does not forward errors or close the other streams when one fails, and the function returns before anything is written. `await pipeline(rows, toCsv, file)` waits for the end and rejects (destroying all three streams) on the first failure.',
    skills: ['streams'],
  }),
]);

// ---------------------------------------------------------------- Lesson 3: node:http and fetch
const http = lesson('http-and-fetch', 'node:http and a Careful fetch Client', `
## The layer under Express

Express is built on \`node:http\`. A plain handler receives an \`IncomingMessage\` (\`req\`: method, url, headers, and the body as a readable stream) and a \`ServerResponse\` (\`res\`):

~~~js
import { createServer } from 'node:http';

export async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');          // 1. req.url is only the path
  if (req.method === 'POST' && url.pathname === '/echo') {
    let body = '';
    for await (const chunk of req) body += chunk;              // 2. the body is a stream
    res.statusCode = 201;
    res.setHeader('content-type', 'application/json');
    return res.end(body);                                      // 3. end() sends it
  }
  res.statusCode = 404;                                        // writeHead(404, headers) does both at once
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ error: 'not found' }));
}
// createServer(handler).listen(3000);
~~~

Line 1 parses the path and query (\`req.url\` has no host). Line 2 reads the body: there is no \`req.body\` without a parser. Line 3 ends the response; forgetting \`end()\` leaves the client waiting.

## Calling other services with fetch

\`fetch\` is built into Node 18+. Two rules make it safe:

- **\`fetch\` resolves for 404 and 500.** It only rejects on network failure, so check **\`response.ok\`** (status 200 to 299) before reading the body.
- **It has no default timeout.** Pass \`signal\` from an \`AbortController\` and abort after a deadline; clear the timer when the request finishes.

~~~js
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(new Error('timeout')), 2000);
try {
  const res = await fetch(url, { signal: controller.signal });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return await res.json();
} finally {
  clearTimeout(timer);
}
~~~

\`AbortSignal.timeout(ms)\` is a shorter way to get a signal that aborts by itself.

### Common mistakes

- Reading \`res.json()\` from a 500 response and treating the error page as data.
- No timeout, so one stuck dependency ties up a request (and a socket) forever.
- Forgetting \`res.end()\` in a plain \`node:http\` handler.
`, [
  quiz({
    slug: 'quiz-fetch-404',
    prompt: '`const res = await fetch(\'https://api.example.com/users/9\')` and the API answers 404. What does the `await` do?',
    options: [
      'It resolves with a Response whose ok is false and status is 404',
      'It rejects with a TypeError, as for every non-2xx HTTP status',
      'It resolves with null, since there is no user to return here',
      'It retries the request once before it resolves with the answer',
    ],
    answer: 0,
    explanation: '`fetch` only rejects when no HTTP response arrives (DNS failure, refused connection, abort). Any status, including 404 and 500, resolves with a `Response`, so callers must check `res.ok` or `res.status` before treating the body as the data they asked for.',
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'http-handler',
    title: 'A plain node:http handler',
    difficulty: 2,
    prompt:
      'Export `async handler(req, res)` for `node:http` (no Express). The tests drive it with the grader\'s `inject`, which uses a real `IncomingMessage` and `ServerResponse`.\n\n' +
      "- `GET /health` → `200`, header `content-type: application/json`, body `{\"ok\":true}`.\n" +
      '- `POST /echo` → read the whole body from the request stream, `JSON.parse` it, and answer `201` with `JSON.stringify(parsed)` and the JSON content type. Invalid JSON → `400` with `{"error":"invalid JSON"}`.\n' +
      '- Anything else → `404` with `{"error":"not found"}`.\n\n' +
      'Parse `req.url` with `new URL(req.url, \'http://localhost\')`, so a query string does not break the path match. Set the status with `res.statusCode = ...` and headers with `res.setHeader(...)` (the tests read headers back with `res.getHeaders()`, which does not see a header object passed to `writeHead`).',
    starter: 'export async function handler(req, res) {\n  // your code here\n}\n',
    solution: code`
      const send = (res, status, body) => {
        res.statusCode = status;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(body));
      };

      export async function handler(req, res) {
        const { pathname } = new URL(req.url, 'http://localhost');
        if (req.method === 'GET' && pathname === '/health') return send(res, 200, { ok: true });
        if (req.method === 'POST' && pathname === '/echo') {
          let text = '';
          for await (const chunk of req) text += chunk;
          let parsed;
          try {
            parsed = JSON.parse(text);
          } catch {
            return send(res, 400, { error: 'invalid JSON' });
          }
          return send(res, 201, parsed);
        }
        send(res, 404, { error: 'not found' });
      }
    `,
    tests: [
      t('health check', has('handler') + "const r = await inject(mod.handler, { method: 'GET', url: '/health?probe=1' });\nassert.equal(r.status, 200);\nassert.match(r.headers['content-type'] || '', /application\\/json/);\nassert.deepStrictEqual(r.json, { ok: true });"),
      t('echo reads the streamed body', "const r = await inject(mod.handler, { method: 'POST', url: '/echo', body: { name: 'Ada', tags: ['x', 'y'] } });\nassert.equal(r.status, 201);\nassert.deepStrictEqual(r.json, { name: 'Ada', tags: ['x', 'y'] });"),
      t('invalid JSON is a 400', "const r = await inject(mod.handler, { method: 'POST', url: '/echo', headers: { 'content-type': 'application/json' }, body: '{\"name\": ' });\nassert.equal(r.status, 400);\nassert.deepStrictEqual(r.json, { error: 'invalid JSON' });"),
      t('other routes and methods are 404', "for (const [method, url] of [['GET', '/echo'], ['POST', '/health'], ['GET', '/nope']]) {\n  const r = await inject(mod.handler, { method, url });\n  assert.equal(r.status, 404, method + ' ' + url);\n  assert.deepStrictEqual(r.json, { error: 'not found' });\n}"),
    ],
    hints: [
      "const { pathname } = new URL(req.url, 'http://localhost'); then branch on req.method and pathname.",
      'Collect the body with for await (const chunk of req) text += chunk; parse inside try/catch; answer with res.statusCode = status, res.setHeader(\'content-type\', \'application/json\') and res.end(text).',
    ],
    explanation: "Without a framework, the request body is just a stream: `for await` collects its chunks, and nothing parses JSON for you. Every response needs a status, headers and `end()`, which is what Express's `res.json()` does on top of the same objects. Parsing the URL separates the path from the query, so `/health?probe=1` still matches.",
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'get-json-timeout',
    title: 'fetch with response.ok and a timeout',
    difficulty: 2,
    prompt:
      'Export `async getJson(url, { fetchImpl = fetch, timeoutMs = 5000 } = {})`.\n\n' +
      "1. Create an `AbortController`, and after `timeoutMs` call `controller.abort(new Error('timeout after ' + timeoutMs + ' ms'))`.\n" +
      "2. `await fetchImpl(url, { signal: controller.signal, headers: { accept: 'application/json' } })`.\n" +
      "3. If `res.ok` is false, throw an `Error` with message `'HTTP ' + res.status` and a `status` property.\n" +
      '4. Otherwise return `await res.json()`.\n' +
      '5. Clear the timer in every case (`finally`).\n\n' +
      'The tests pass a fake `fetchImpl` that, like the real one, rejects with `signal.reason` when aborted.',
    starter: "export async function getJson(url, { fetchImpl = fetch, timeoutMs = 5000 } = {}) {\n  // your code here\n}\n",
    solution: code`
      export async function getJson(url, { fetchImpl = fetch, timeoutMs = 5000 } = {}) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(new Error('timeout after ' + timeoutMs + ' ms')), timeoutMs);
        try {
          const res = await fetchImpl(url, { signal: controller.signal, headers: { accept: 'application/json' } });
          if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { status: res.status });
          return await res.json();
        } finally {
          clearTimeout(timer);
        }
      }
    `,
    tests: [
      t('returns the parsed body of a 2xx response', has('getJson') + "const calls = [];\nconst fetchImpl = async (u, init) => { calls.push([u, init.headers && init.headers.accept, init.signal instanceof AbortSignal]); return { ok: true, status: 200, json: async () => ({ id: 9 }) }; };\nassert.deepStrictEqual(await mod.getJson('https://api.test/users/9', { fetchImpl }), { id: 9 });\nassert.deepStrictEqual(calls, [['https://api.test/users/9', 'application/json', true]]);"),
      t('a non-ok status throws with the status, without reading the body', "let read = false;\nconst fetchImpl = async () => ({ ok: false, status: 503, json: async () => { read = true; return { oops: 1 }; } });\nawait assert.rejects(mod.getJson('https://api.test/x', { fetchImpl }), (e) => e.message === 'HTTP 503' && e.status === 503);\nassert.equal(read, false);\nconst nf = async () => ({ ok: false, status: 404, json: async () => ({}) });\nawait assert.rejects(mod.getJson('https://api.test/y', { fetchImpl: nf }), (e) => e.status === 404);"),
      t('a stuck request is aborted at the deadline', "const fetchImpl = (u, { signal }) => new Promise((_, reject) => { signal.addEventListener('abort', () => reject(signal.reason)); });\nconst started = Date.now();\nawait assert.rejects(mod.getJson('https://api.test/slow', { fetchImpl, timeoutMs: 30 }), /timeout after 30 ms/);\nassert.ok(Date.now() - started < 1000);"),
      t('the timer is cleared when the request finishes', "const real = globalThis.clearTimeout;\nlet cleared = 0;\nglobalThis.clearTimeout = (id) => { cleared++; return real(id); };\ntry {\n  await mod.getJson('https://api.test/fast', { fetchImpl: async () => ({ ok: true, status: 200, json: async () => 1 }), timeoutMs: 60000 });\n  await assert.rejects(mod.getJson('https://api.test/bad', { fetchImpl: async () => ({ ok: false, status: 500, json: async () => 1 }), timeoutMs: 60000 }));\n  assert.equal(cleared, 2, 'clear the timer after success and after failure');\n} finally { globalThis.clearTimeout = real; }"),
    ],
    hints: [
      'setTimeout(() => controller.abort(new Error(...)), timeoutMs) arms the deadline; pass controller.signal in the fetch options.',
      "Check res.ok before res.json(); throw Object.assign(new Error('HTTP ' + res.status), { status: res.status }). Put clearTimeout(timer) in a finally block.",
    ],
    explanation: '`fetch` treats every HTTP status as a successful exchange, so the client must turn non-2xx answers into errors itself, before trusting the body. The abort signal is the only way to put a deadline on a request; aborting with a reason makes the rejection say why. Clearing the timer in `finally` covers success, HTTP errors and network errors alike, so finished requests leave no timers keeping the process busy.',
    skills: ['async-control-flow', 'reliability'],
  }),
  fillEx({
    slug: 'fill-fetch-checks',
    title: 'Check the response and add a deadline',
    difficulty: 1,
    prompt: 'Complete the client: give up after 2 seconds, and treat any non-2xx status as an error.',
    template: "const res = await fetch(url, { signal: AbortSignal.___(2000) });\nif (!res.___) throw new Error('HTTP ' + res.status);\nreturn res.json();",
    blanks: [['timeout'], ['ok']],
    hints: ['AbortSignal has a static helper that aborts by itself after a delay.'],
    explanation: '`AbortSignal.timeout(2000)` returns a signal that aborts after two seconds, and `res.ok` is true only for statuses 200 to 299. Both are needed because `fetch` has no default timeout and resolves for error statuses.',
    skills: ['http-semantics'],
  }),
]);

export default module_('node-io', 'Real Node I/O: Files, Streams, HTTP and fetch', [files, streams, http]);
