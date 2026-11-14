import { lesson, codeEx, quiz, outputEx, spotEx, writtenEx, branchEx, code } from '../_lib.mjs';

// Real Node I/O (wave 15, A-08): fs/promises with an atomic write, http.createServer before Express, and SIGTERM
// graceful shutdown. Tests use real files in os.tmpdir() subfolders (created and removed by each test) and real
// loopback HTTP through the grader's `http` helper. Signals are delivered through an injected EventEmitter, so the
// exercises are deterministic and Windows-safe.

/** Test prelude: a fresh temp directory `dir` plus fs/path helpers. Wrap the body in try/finally with CLEANUP. */
const TMP = "const fs = await import('node:fs/promises'); const path = await import('node:path'); const os = await import('node:os'); const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bf-node-'));";
const tmpTest = (body) => `${TMP}\ntry {\n${body}\n} finally { await fs.rm(dir, { recursive: true, force: true }); }`;

// ---------- Lesson: files-and-json ----------

export const filesLesson = lesson(
  'files-and-json',
  'Files: a JSON store with fs/promises',
  `
**Retrieve from course 5:** when you rethrow with more context, wrap the original error: \`throw new Error('cannot load ' + file, { cause: err })\` keeps its type, message and stack ([Error causes](/lesson/errors-modules/errors/error-causes)). The first item checks that before this lesson uses it for files.

## Reading and writing files without blocking

\`node:fs/promises\` has the async file API: \`readFile\`, \`writeFile\`, \`mkdir\`, \`rename\`, \`rm\`, \`readdir\`, \`mkdtemp\`. Each returns a promise, so a server keeps answering other requests while the disk works. (\`readFileSync\` is fine in a startup script and wrong inside a request handler.)

A small app can keep its data in one JSON file. The two hard parts are a file that does not exist yet and a crash in the middle of a write.

\`\`\`js
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

export async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback; // first run: no file yet
    throw err;                                  // broken JSON, permissions: a real problem
  }
}

export async function writeJsonAtomic(file, data) {
  const text = JSON.stringify(data, null, 2) + '\\n';
  await mkdir(dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  await writeFile(tmp, text, 'utf8');
  await rename(tmp, file);
}
\`\`\`

Walk through it:

- \`readFile(file, 'utf8')\` returns a string (without the encoding it returns a Buffer). A missing file rejects with an error whose \`code\` is \`'ENOENT'\`. Only that case means "no data yet", so only that case returns the fallback. A \`SyntaxError\` from \`JSON.parse\` means the file is corrupted: hiding it behind the fallback would make the next save **overwrite real data with an empty list**.
- \`writeFile(file, ...)\` truncates the file first and then writes. If the process dies in between (a deploy, a crash, a full disk), the file is left empty or half-written. So the data goes to a **temp file in the same directory** and \`rename\` moves it over the original. A rename within one file system replaces the target in a single step: readers see the old file or the new one, never half of each.
- The temp file must be on the same drive as the target. \`os.tmpdir()\` can be another volume, where \`rename\` fails with \`EXDEV\`. Production code also makes the temp name unique (\`file + '.' + process.pid + '.tmp'\`) so two processes do not share it.
- \`mkdir(dir, { recursive: true })\` creates missing parents and is a no-op when the folder exists.

### Common mistakes

- \`catch { return fallback }\` for every error, which turns a corrupted file into silent data loss.
- \`writeFile\` straight onto the real file.
- Forgetting \`await\`: the function returns before the data is on disk, and the next read sees old data.
- Two requests doing read-modify-write at the same time: both read the old list, and the second save loses the first one's change. The challenge below fixes that with a queue.
`,
  [
    quiz({
      slug: 'quiz-atomic-rename',
      prompt: 'Why does `writeJsonAtomic` write to `todos.json.tmp` and then `rename` it, instead of calling `writeFile("todos.json", ...)` directly?',
      options: [
        "writeFile cannot replace an existing file on Windows",
        "A crash mid-write leaves the old file intact",
        "rename compresses the file, so the store uses less disk space",
        "Writing to a .tmp name bypasses the write cache",
      ],
      answer: 1,
      skills: ['error-handling'],
      hints: ['What does todos.json contain if the process dies halfway through writeFile?'],
      explanation:
        'writeFile truncates the target and then writes, so a crash in between leaves an empty or partial file, and the next start fails with a SyntaxError. Writing a temp file and renaming it over the target replaces the file in one step: readers see the complete old version or the complete new one.',
    }),
    quiz({
      slug: 'quiz-temp-same-dir',
      prompt: 'A teammate changes the temp path to `path.join(os.tmpdir(), "todos.tmp")`. On the production server the data lives on a mounted volume `/data`. What happens on save?',
      options: [
        "It works the same: rename moves files anywhere",
        "rename fails with EXDEV",
        "The save succeeds, but the temp file is left behind in /tmp every time",
        "Node falls back to a copy, which is just as atomic",
      ],
      answer: 1,
      skills: ['error-handling'],
      hints: ['rename is a directory-entry operation within one file system.'],
      explanation:
        '`rename` only moves a directory entry, which is why it is atomic, and that only works within one file system. Across devices it fails with `EXDEV`, and a copy-then-delete fallback would not be atomic. Keep the temp file next to the target.',
    }),
    outputEx({
      slug: 'output-enoent',
      code: code`
        import { readFile } from 'node:fs/promises';
        import { join } from 'node:path';
        import { tmpdir } from 'node:os';

        const file = join(tmpdir(), 'bootforge-no-such-dir', 'todos.json');
        try {
          await readFile(file, 'utf8');
          console.log('read it');
        } catch (err) {
          console.log(err.code);
          console.log(err instanceof SyntaxError);
        }
        try {
          JSON.parse('{"todos": [');
        } catch (err) {
          console.log(err.code, err instanceof SyntaxError);
        }
      `,
      difficulty: 2,
      skills: ['error-handling'],
      hints: ['File-system errors carry a string `code`; JSON.parse errors do not.'],
      explanation:
        'A missing file rejects with a system error whose code is `ENOENT` (it is not a SyntaxError). `JSON.parse` throws a `SyntaxError` that has no `code` at all, so `err.code` is `undefined`. That difference is exactly how readJson tells "no file yet" from "corrupted file".',
    }),
    codeEx({
      slug: 'read-json',
      title: 'readJson with a fallback',
      prompt: 'Export `async function readJson(file, fallback)`: return the parsed JSON in `file`; if the file does not exist (error code `ENOENT`), return `fallback`; for any other error (broken JSON, a directory instead of a file) reject with that error. Use `node:fs/promises`.',
      starter: code`
        import { readFile } from 'node:fs/promises';

        export async function readJson(file, fallback) {
          // your code here
        }
      `,
      solution: code`
        import { readFile } from 'node:fs/promises';

        export async function readJson(file, fallback) {
          try {
            return JSON.parse(await readFile(file, 'utf8'));
          } catch (err) {
            if (err.code === 'ENOENT') return fallback;
            throw err;
          }
        }
      `,
      tests: [
        { name: 'parses an existing file', code: tmpTest("assert.equal(typeof mod.readJson, 'function', 'export readJson');\nconst file = path.join(dir, 'todos.json');\nawait fs.writeFile(file, JSON.stringify({ todos: [{ id: 1 }] }));\nassert.deepStrictEqual(await mod.readJson(file, null), { todos: [{ id: 1 }] });") },
        { name: 'returns the fallback for a missing file', code: tmpTest("const fallback = { todos: [] };\nassert.equal(await mod.readJson(path.join(dir, 'missing.json'), fallback), fallback);") },
        { name: 'rejects broken JSON instead of returning the fallback', code: tmpTest("const file = path.join(dir, 'bad.json');\nawait fs.writeFile(file, '{\"todos\": [');\nawait assert.rejects(mod.readJson(file, []), SyntaxError);") },
        { name: 'rejects when the path is a directory', code: tmpTest("await assert.rejects(mod.readJson(dir, []), (err) => err.code === 'EISDIR' || err.code === 'EPERM' || err.code === 'EACCES');") },
        { name: 'parses a top-level array', code: tmpTest("const file = path.join(dir, 'list.json');\nawait fs.writeFile(file, '[1,2,3]');\nassert.deepStrictEqual(await mod.readJson(file, 'fallback'), [1, 2, 3]);") },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['error-handling'],
      hints: ['Put the await inside try so a rejection becomes a catchable error.', 'Check `err.code === "ENOENT"` and rethrow everything else.'],
      explanation:
        'The await inside `try` turns both a missing file and a parse error into exceptions; the `code` check separates them. Only ENOENT means "no data yet". A broken file or a directory is a real fault, and rethrowing it lets the server fail loudly at startup instead of starting empty and overwriting the corrupted data on its first save.',
    }),
    codeEx({
      slug: 'write-json-atomic',
      title: 'writeJsonAtomic',
      prompt: 'Export `async function writeJsonAtomic(file, data)`: write `JSON.stringify(data, null, 2) + "\\n"` to `file` atomically. Create the parent directory if it is missing, write the text to `file + ".tmp"` first, then `rename` it over `file`. If writing the temp file fails, reject and leave the existing `file` untouched.',
      starter: code`
        import { writeFile, rename, mkdir } from 'node:fs/promises';
        import { dirname } from 'node:path';

        export async function writeJsonAtomic(file, data) {
          // your code here
        }
      `,
      solution: code`
        import { writeFile, rename, mkdir } from 'node:fs/promises';
        import { dirname } from 'node:path';

        export async function writeJsonAtomic(file, data) {
          const text = JSON.stringify(data, null, 2) + '\\n';
          await mkdir(dirname(file), { recursive: true });
          const tmp = file + '.tmp';
          await writeFile(tmp, text, 'utf8');
          await rename(tmp, file);
        }
      `,
      tests: [
        { name: 'writes pretty JSON with a trailing newline', code: tmpTest("assert.equal(typeof mod.writeJsonAtomic, 'function', 'export writeJsonAtomic');\nconst file = path.join(dir, 'todos.json');\nawait mod.writeJsonAtomic(file, { todos: [{ id: 1, title: 'milk' }] });\nassert.equal(await fs.readFile(file, 'utf8'), JSON.stringify({ todos: [{ id: 1, title: 'milk' }] }, null, 2) + '\\n');") },
        { name: 'replaces an existing file and leaves no temp file behind', code: tmpTest("const file = path.join(dir, 'todos.json');\nawait fs.writeFile(file, 'OLD');\nawait mod.writeJsonAtomic(file, [1]);\nassert.equal(await fs.readFile(file, 'utf8'), '[\\n  1\\n]\\n');\nassert.deepStrictEqual(await fs.readdir(dir), ['todos.json']);") },
        { name: 'creates a missing parent directory', code: tmpTest("const file = path.join(dir, 'data', 'nested', 'todos.json');\nawait mod.writeJsonAtomic(file, []);\nassert.equal(await fs.readFile(file, 'utf8'), '[]\\n');") },
        { name: 'a failed temp write rejects and keeps the original file', code: tmpTest("const file = path.join(dir, 'todos.json');\nawait fs.writeFile(file, 'ORIGINAL');\n// make the temp write fail: a directory sits where the temp file should go\nawait fs.mkdir(file + '.tmp');\nawait assert.rejects(mod.writeJsonAtomic(file, [1, 2]), 'the write should fail');\nassert.equal(await fs.readFile(file, 'utf8'), 'ORIGINAL', 'the original must be untouched');") },
        { name: 'the promise resolves only after the data is on disk', code: tmpTest("const file = path.join(dir, 'todos.json');\nconst p = mod.writeJsonAtomic(file, { n: 1 });\nassert.ok(p && typeof p.then === 'function', 'return a promise (an async function)');\nawait p;\nassert.deepStrictEqual(JSON.parse(await fs.readFile(file, 'utf8')), { n: 1 });") },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['error-handling'],
      hints: ['Four awaited steps: stringify, mkdir(dirname(file), { recursive: true }), writeFile(tmp), rename(tmp, file).', 'If writeFile(tmp) throws, rename never runs, so the original is untouched.'],
      explanation:
        'The order is the whole design: nothing touches `file` until the complete text is safely in the temp file, and the rename swaps it in one step. The failure test proves it: a direct `writeFile(file)` would succeed and overwrite the original, while the atomic version rejects at the temp write and leaves "ORIGINAL" alone. Production versions also pick a unique temp name per process and may `fsync` before renaming for power-loss safety.',
    }),
    spotEx({
      slug: 'spot-write-in-place',
      prompt: 'After a deploy restarted the server in the middle of a save, `todos.json` was empty and the server crashed at startup with `SyntaxError: Unexpected end of JSON input`. Click the line that made this possible.',
      code: code`
        import { readFile, writeFile } from 'node:fs/promises';

        export async function saveTodos(file, todos) {
          const text = JSON.stringify(todos, null, 2);
          await writeFile(file, text, 'utf8');
          return todos.length;
        }

        export async function loadTodos(file) {
          return JSON.parse(await readFile(file, 'utf8'));
        }
      `,
      bugLines: [5],
      skills: ['error-handling'],
      hints: ['Which call truncates the real file before the new data is written?'],
      explanation:
        'Line 5 writes straight onto the real file: writeFile truncates it first, so a restart mid-write leaves it empty. The fix is the temp-file-then-rename pattern. `loadTodos` is where the error surfaced, but it only read what the save left behind.',
    }),
    codeEx({
      slug: 'json-store',
      title: 'A todo store on one JSON file',
      prompt: code`
        Export \`createStore(file)\`, a todo store kept in one JSON file (an array of \`{ id, title, done }\`). It returns:
        - \`all()\`: resolves to the array (\`[]\` when the file does not exist yet; broken JSON rejects).
        - \`add(title)\`: appends \`{ id, title, done: false }\` where \`id\` is one more than the largest id in the file (1 for an empty store), saves, and resolves to the new todo.
        - \`remove(id)\`: deletes that todo and saves, resolving to \`true\`; resolves to \`false\` (and writes nothing) when the id is not there.
        Every call reads the file and every change is written atomically (temp file in the same folder, then \`rename\`), so a second store on the same file sees the data.
      `,
      starter: code`
        import { readFile, writeFile, rename } from 'node:fs/promises';

        export function createStore(file) {
          // load(): read and parse, [] for ENOENT
          // save(items): write file + '.tmp', then rename
          return {
            async all() {},
            async add(title) {},
            async remove(id) {},
          };
        }
      `,
      solution: code`
        import { readFile, writeFile, rename } from 'node:fs/promises';

        export function createStore(file) {
          async function load() {
            try {
              return JSON.parse(await readFile(file, 'utf8'));
            } catch (err) {
              if (err.code === 'ENOENT') return [];
              throw err;
            }
          }
          async function save(items) {
            const tmp = file + '.tmp';
            await writeFile(tmp, JSON.stringify(items, null, 2) + '\\n', 'utf8');
            await rename(tmp, file);
          }
          return {
            all: load,
            async add(title) {
              const items = await load();
              const id = items.reduce((max, t) => Math.max(max, t.id), 0) + 1;
              const todo = { id, title, done: false };
              items.push(todo);
              await save(items);
              return todo;
            },
            async remove(id) {
              const items = await load();
              const next = items.filter((t) => t.id !== id);
              if (next.length === items.length) return false;
              await save(next);
              return true;
            },
          };
        }
      `,
      tests: [
        { name: 'add saves to disk; a second store on the file sees it; no temp file left', code: tmpTest("assert.equal(typeof mod.createStore, 'function', 'export createStore');\nconst file = path.join(dir, 'todos.json');\nconst store = mod.createStore(file);\nassert.deepStrictEqual(await store.all(), [], 'empty before the file exists');\nassert.deepStrictEqual(await store.add('milk'), { id: 1, title: 'milk', done: false });\nassert.deepStrictEqual(await store.add('eggs'), { id: 2, title: 'eggs', done: false });\nassert.deepStrictEqual(JSON.parse(await fs.readFile(file, 'utf8')).map((t) => t.title), ['milk', 'eggs']);\nassert.deepStrictEqual((await mod.createStore(file).all()).map((t) => t.id), [1, 2]);\nassert.deepStrictEqual(await fs.readdir(dir), ['todos.json'], 'no temp file left behind');") },
        { name: 'ids continue after the largest existing id', code: tmpTest("const file = path.join(dir, 'todos.json');\nawait fs.writeFile(file, JSON.stringify([{ id: 7, title: 'a', done: true }, { id: 3, title: 'b', done: false }]));\nassert.equal((await mod.createStore(file).add('c')).id, 8);") },
        { name: 'remove deletes and reports whether it found the id', code: tmpTest("const file = path.join(dir, 'todos.json');\nawait fs.writeFile(file, JSON.stringify([{ id: 1, title: 'a', done: false }, { id: 2, title: 'b', done: false }]));\nconst store = mod.createStore(file);\nassert.equal(await store.remove(1), true);\nassert.deepStrictEqual((await mod.createStore(file).all()).map((t) => t.id), [2]);\nawait fs.utimes(file, new Date(2000, 0, 1), new Date(2000, 0, 1));\nassert.equal(await store.remove(1), false);\nassert.equal((await fs.stat(file)).mtime.getFullYear(), 2000, 'a remove that finds nothing must not rewrite the file');") },
        { name: 'broken JSON rejects instead of starting empty', code: tmpTest("const file = path.join(dir, 'todos.json');\nawait fs.writeFile(file, '[{\"id\": 1,');\nawait assert.rejects(mod.createStore(file).all(), SyntaxError);\nawait assert.rejects(mod.createStore(file).add('x'), SyntaxError);\nassert.equal(await fs.readFile(file, 'utf8'), '[{\"id\": 1,', 'the corrupted file must be left for a human to inspect');") },
      ],
      difficulty: 2,
      skills: ['error-handling', 'crud-validation'],
      hints: ['Write two private helpers, load() and save(items), and build the three methods from them.', 'Next id: the max id + 1, not length + 1 (ids can have gaps after a remove).'],
      explanation:
        'Each method is read, change, write, so the file is always the source of truth and two stores on one file agree. `max + 1` keeps ids unique after removals (length + 1 would reuse id 2 after deleting id 1 from [1, 2]). The broken-JSON test matters most: a store that treats corruption as "empty" would overwrite the damaged file on the next add and destroy the evidence and the data.',
    }),
    codeEx({
      slug: 'store-queue-challenge',
      title: 'Challenge: a store that survives concurrent writes',
      prompt: code`
        Two requests that call \`add\` at the same time both read the old file, and the second save erases the first one's todo. Export \`createStore(file)\` with the same \`all\`, \`add(title)\` and \`remove(id)\` as the previous exercise, but **serialize** every operation: each one starts only after the previous one has finished, so \`await Promise.all([store.add('a'), store.add('b'), store.add('c')])\` stores all three with ids 1, 2 and 3 (in call order). A failed operation must not block the ones after it.
      `,
      starter: code`
        import { readFile, writeFile, rename } from 'node:fs/promises';

        export function createStore(file) {
          // keep a promise chain: each operation runs after the previous one settles
        }
      `,
      solution: code`
        import { readFile, writeFile, rename } from 'node:fs/promises';

        export function createStore(file) {
          let queue = Promise.resolve();
          function serial(task) {
            const run = queue.then(task);
            queue = run.catch(() => {});
            return run;
          }
          async function load() {
            try {
              return JSON.parse(await readFile(file, 'utf8'));
            } catch (err) {
              if (err.code === 'ENOENT') return [];
              throw err;
            }
          }
          async function save(items) {
            const tmp = file + '.tmp';
            await writeFile(tmp, JSON.stringify(items, null, 2) + '\\n', 'utf8');
            await rename(tmp, file);
          }
          return {
            all: () => serial(load),
            add: (title) => serial(async () => {
              const items = await load();
              const id = items.reduce((max, t) => Math.max(max, t.id), 0) + 1;
              const todo = { id, title, done: false };
              items.push(todo);
              await save(items);
              return todo;
            }),
            remove: (id) => serial(async () => {
              const items = await load();
              const next = items.filter((t) => t.id !== id);
              if (next.length === items.length) return false;
              await save(next);
              return true;
            }),
          };
        }
      `,
      tests: [
        { name: 'concurrent adds all persist with distinct ids', code: tmpTest("assert.equal(typeof mod.createStore, 'function', 'export createStore');\nconst file = path.join(dir, 'todos.json');\nconst store = mod.createStore(file);\nconst made = await Promise.all([store.add('a'), store.add('b'), store.add('c')]);\nassert.deepStrictEqual(made.map((t) => t.id), [1, 2, 3]);\nassert.deepStrictEqual(JSON.parse(await fs.readFile(file, 'utf8')).map((t) => t.title), ['a', 'b', 'c']);") },
        { name: 'a remove issued between adds sees the earlier add', code: tmpTest("const store = mod.createStore(path.join(dir, 'todos.json'));\nconst [, removed] = await Promise.all([store.add('a'), store.remove(1), store.add('b')]);\nassert.equal(removed, true);\nassert.deepStrictEqual((await store.all()).map((t) => t.title), ['b']);") },
        { name: 'all() waits for pending writes', code: tmpTest("const store = mod.createStore(path.join(dir, 'todos.json'));\nconst pending = store.add('a');\nconst list = await store.all();\nawait pending;\nassert.deepStrictEqual(list.map((t) => t.title), ['a']);") },
        { name: 'a failed operation does not block the queue', code: tmpTest("const file = path.join(dir, 'todos.json');\nawait fs.writeFile(file, 'not json');\nconst store = mod.createStore(file);\nconst failed = store.add('x');\nconst fixed = (async () => { await failed.catch(() => {}); await fs.writeFile(file, '[]'); return store.add('y'); })();\nawait assert.rejects(failed, SyntaxError);\nassert.equal((await fixed).id, 1);") },
      ],
      difficulty: 3,
      skills: ['async-control-flow', 'error-handling'],
      hints: [
        'Keep `let queue = Promise.resolve()` in the closure and chain every operation onto it.',
        'Store `run.catch(() => {})` back into the queue so one rejection does not reject everything after it, but return `run` itself to the caller.',
      ],
      explanation:
        'Read-modify-write is only safe when one operation finishes before the next reads. A promise chain is the smallest lock in JavaScript: `queue.then(task)` runs the task after everything queued earlier, in call order. Swallowing the error in the stored chain (but not in the returned promise) keeps the queue alive after a failure while the caller still sees it. This only protects one process; two server processes on one file need a database or a file lock.',
    }),
    writtenEx({
      slug: 'explain-atomic-write',
      title: 'Explain: why write a temp file and rename',
      prompt: 'In 2–3 sentences, explain what can go wrong when a server saves `todos.json` with `writeFile` directly, and how writing a temp file and renaming it prevents it.',
      starter: '',
      solution:
        'writeFile truncates the real file and then writes, so a crash or restart in between leaves it empty or half-written, and the next start fails or loses data. Writing the full text to a temp file in the same folder and then renaming it over the original replaces the file in one step, so readers only ever see the old or the new version.',
      rubric: [
        { id: 'truncate-crash', label: 'Says a crash during a direct write leaves an empty or partial file.' },
        { id: 'rename-atomic', label: 'Says rename swaps the complete new file in at once, so readers see old or new.' },
        { id: 'same-folder', label: 'Mentions the temp file must be in the same folder (same file system) for rename to work.' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['error-handling'],
      hints: ['Describe the file at the moment the process dies.'],
      explanation:
        'Databases solve the same problem with a write-ahead log. For a file store, temp-plus-rename is the standard move, and it is exactly what the task-api project\'s storage would need if it kept data in JSON.',
    }),
  ]
);

// ---------- Lesson: http-server ----------

export const httpServerLesson = lesson(
  'http-server',
  'http.createServer: a server without Express',
  `
## What Express is built on

Every Node web framework sits on \`node:http\`. Writing one small server by hand shows what a framework does for you.

\`\`\`js
import http from 'node:http';

export function buildServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/health') {
      return sendJson(res, 200, { ok: true });
    }
    if (req.method === 'POST' && url.pathname === '/echo') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const text = Buffer.concat(chunks).toString('utf8');
      return sendJson(res, 200, { got: text });
    }
    sendJson(res, 404, { error: 'not found' });
  });
}

function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) });
  res.end(text);
}

// in server.js:  buildServer().listen(3000, '127.0.0.1');
\`\`\`

Walk through it:

- \`createServer\` calls the handler once per request with \`req\` (a readable stream plus \`method\`, \`url\` and lowercase \`headers\`) and \`res\` (a writable stream).
- \`req.url\` is only the path and query, \`'/todos?done=true'\`. \`new URL(req.url, 'http://localhost')\` parses it; the base is required because the URL is relative.
- The body is not parsed for you. \`req\` is a stream of Buffer chunks: collect them with \`for await\`, join with \`Buffer.concat\`, decode, then \`JSON.parse\` inside a try (bad JSON is the client's fault: 400).
- \`res.writeHead(status, headers)\` sets the status line and headers; \`res.end(body)\` sends the body and finishes. **Every path must end the response**, or the client waits until it times out.
- \`content-length\` is in bytes, so use \`Buffer.byteLength\`, not \`text.length\` (\`'é'\` is 2 bytes).

Express adds routing with params, middleware, \`req.body\` parsing, \`res.json\`, and error handling, all on top of exactly these calls.

### Common mistakes

- Comparing \`req.url === '/todos'\` and missing \`/todos?done=true\`.
- Forgetting \`return\` after sending, so the code goes on to send a 404 too (\`ERR_HTTP_HEADERS_SENT\`).
- Reading the body with \`req.on('data')\` and responding before \`'end'\`.
`,
  [
    quiz({
      slug: 'quiz-req-url',
      prompt: 'A browser requests `http://localhost:3000/todos?done=true#top`. What is `req.url` inside the `http.createServer` handler?',
      options: [
        "`'http://localhost:3000/todos?done=true'`",
        "`'/todos?done=true'`",
        "`'/todos'`, with the query in `req.query`",
        "`'/todos?done=true#top'`",
      ],
      answer: 1,
      skills: ['http-semantics'],
      hints: ['The request line carries the path and query. The fragment never leaves the browser.'],
      explanation:
        'The HTTP request line is `GET /todos?done=true HTTP/1.1`, and req.url is that target: path plus query. The host is in `req.headers.host`, the fragment is never sent, and `req.query` is an Express addition. Parse it with `new URL(req.url, "http://localhost")`.',
    }),
    quiz({
      slug: 'quiz-no-end',
      prompt: 'A handler sets `res.statusCode = 204` for `DELETE /todos/1` but never calls `res.end()`. What does the client see?',
      options: [
        'A 204 right away, because a 204 response has no body anyway',
        'Nothing until it times out: the response is never finished',
        'A 500, because Node detects the unfinished response',
        'A 200, because the status is only applied by res.end()',
      ],
      answer: 1,
      skills: ['http-semantics'],
      hints: ['Who tells Node that the response is complete?'],
      explanation:
        'Setting statusCode only stores it. Headers are sent on the first write or on end(), and the response finishes only on end(). Without it the client waits until its timeout, and the socket stays busy. Every branch of a handler must end the response exactly once.',
    }),
    outputEx({
      slug: 'output-parse-req-url',
      code: code`
        const reqUrl = '/todos?done=true&tag=home&tag=work';
        const url = new URL(reqUrl, 'http://localhost');
        console.log(url.pathname);
        console.log(url.searchParams.get('done'), typeof url.searchParams.get('done'));
        console.log(url.searchParams.getAll('tag').join(','));
        console.log(url.searchParams.get('tag'));
        console.log(url.searchParams.get('page'));
      `,
      skills: ['http-semantics'],
      hints: ['Query values are strings; a missing key gives null.'],
      explanation:
        "pathname is `/todos` without the query. Query values are always strings, so `done` is `'true'`, not a boolean. `getAll` returns every repeated value while `get` returns only the first, and a missing parameter is `null`, not undefined.",
    }),
    codeEx({
      slug: 'health-server',
      title: 'A health check with node:http',
      prompt: code`
        Export \`buildServer()\` that returns an \`http.Server\` (from \`node:http\`, no Express):
        - \`GET /health\` → 200 with JSON \`{ "ok": true }\` and \`content-type: application/json\`.
        - Any other method on \`/health\` → 405 with an \`allow: GET\` header and JSON \`{ "error": "method not allowed" }\`.
        - Any other path → 404 with JSON \`{ "error": "not found" }\`.
        A query string (\`/health?verbose=1\`) still counts as \`/health\`. Do not call \`listen\`; the tests do.
      `,
      starter: code`
        import http from 'node:http';

        export function buildServer() {
          return http.createServer((req, res) => {
            // your code here
          });
        }
      `,
      solution: code`
        import http from 'node:http';

        function sendJson(res, status, body, headers = {}) {
          const text = JSON.stringify(body);
          res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text), ...headers });
          res.end(text);
        }

        export function buildServer() {
          return http.createServer((req, res) => {
            const { pathname } = new URL(req.url, 'http://localhost');
            if (pathname === '/health') {
              if (req.method === 'GET') return sendJson(res, 200, { ok: true });
              return sendJson(res, 405, { error: 'method not allowed' }, { allow: 'GET' });
            }
            sendJson(res, 404, { error: 'not found' });
          });
        }
      `,
      tests: [
        { name: 'GET /health answers 200 JSON', code: "assert.equal(typeof mod.buildServer, 'function', 'export buildServer');\nawait http.serve(mod.buildServer(), async (client) => {\n  const res = await client.get('/health');\n  assert.equal(res.status, 200);\n  assert.match(String(res.headers['content-type']), /application\\/json/);\n  assert.deepStrictEqual(res.json, { ok: true });\n});" },
        { name: 'a query string still matches /health', code: "await http.serve(mod.buildServer(), async (client) => {\n  const res = await client.get('/health?verbose=1');\n  assert.equal(res.status, 200);\n  assert.deepStrictEqual(res.json, { ok: true });\n});" },
        { name: 'POST /health is 405 with an Allow header', code: "await http.serve(mod.buildServer(), async (client) => {\n  const res = await client.post('/health', { json: {} });\n  assert.equal(res.status, 405);\n  assert.equal(res.headers.allow, 'GET');\n  assert.deepStrictEqual(res.json, { error: 'method not allowed' });\n});" },
        { name: 'unknown paths are 404 JSON', code: "await http.serve(mod.buildServer(), async (client) => {\n  for (const p of ['/', '/healthz', '/health/extra']) {\n    const res = await client.get(p);\n    assert.equal(res.status, 404, p);\n    assert.deepStrictEqual(res.json, { error: 'not found' }, p);\n  }\n});" },
        { name: 'returns an http.Server, not a listening one', code: "const nodeHttp = await import('node:http');\nconst server = mod.buildServer();\nassert.ok(server instanceof nodeHttp.Server, 'return http.createServer(...)');\nassert.equal(server.listening, false, 'do not call listen() inside buildServer');" },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['http-semantics'],
      hints: ['Parse `new URL(req.url, "http://localhost").pathname` so the query does not matter.', 'Check the path first, then the method: a known path with the wrong method is 405, an unknown path is 404.'],
      explanation:
        'Routing by hand is a pathname check followed by a method check. The order gives the right status: 405 says "this exists, but not with that method" (with Allow listing what does work), 404 says it does not exist at all. Returning the server without listening lets tests and the entry point choose the port, which is the same seam Express apps use with `app.listen`.',
    }),
    codeEx({
      slug: 'todo-server',
      title: 'Todos over node:http',
      prompt: code`
        Export \`buildServer({ todos = [] } = {})\` returning an \`http.Server\` that keeps todos in memory (start from a copy of \`todos\`, each \`{ id, title, done }\`). All responses are JSON.
        - \`GET /todos\` → 200 and the array. With \`?done=true\` or \`?done=false\`, only the matching todos.
        - \`GET /todos/:id\` → 200 and the todo, or 404 \`{ "error": "not found" }\`.
        - \`POST /todos\` with a JSON body \`{ "title": "..." }\` → 201, a \`location: /todos/<id>\` header and the new todo \`{ id, title, done: false }\` (id = largest id + 1). A body that is not valid JSON → 400 \`{ "error": "invalid JSON" }\`. A missing or blank \`title\` → 400 \`{ "error": "title is required" }\`. The title is stored trimmed.
        - Anything else → 404 \`{ "error": "not found" }\`.
      `,
      starter: code`
        import http from 'node:http';

        export function buildServer({ todos = [] } = {}) {
          const items = todos.map((t) => ({ ...t }));
          return http.createServer(async (req, res) => {
            // your code here
          });
        }
      `,
      solution: code`
        import http from 'node:http';

        function sendJson(res, status, body, headers = {}) {
          const text = JSON.stringify(body);
          res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text), ...headers });
          res.end(text);
        }

        async function readBody(req) {
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          return Buffer.concat(chunks).toString('utf8');
        }

        export function buildServer({ todos = [] } = {}) {
          const items = todos.map((t) => ({ ...t }));
          return http.createServer(async (req, res) => {
            const url = new URL(req.url, 'http://localhost');
            const match = url.pathname.match(/^\\/todos\\/(\\d+)$/);
            if (req.method === 'GET' && url.pathname === '/todos') {
              const done = url.searchParams.get('done');
              const list = done === 'true' || done === 'false' ? items.filter((t) => t.done === (done === 'true')) : items;
              return sendJson(res, 200, list);
            }
            if (req.method === 'GET' && match) {
              const todo = items.find((t) => t.id === Number(match[1]));
              return todo ? sendJson(res, 200, todo) : sendJson(res, 404, { error: 'not found' });
            }
            if (req.method === 'POST' && url.pathname === '/todos') {
              let body;
              try {
                body = JSON.parse(await readBody(req));
              } catch {
                return sendJson(res, 400, { error: 'invalid JSON' });
              }
              const title = typeof body?.title === 'string' ? body.title.trim() : '';
              if (!title) return sendJson(res, 400, { error: 'title is required' });
              const id = items.reduce((max, t) => Math.max(max, t.id), 0) + 1;
              const todo = { id, title, done: false };
              items.push(todo);
              return sendJson(res, 201, todo, { location: '/todos/' + id });
            }
            sendJson(res, 404, { error: 'not found' });
          });
        }
      `,
      tests: [
        { name: 'GET /todos lists and filters by done', code: "assert.equal(typeof mod.buildServer, 'function', 'export buildServer');\nconst todos = [{ id: 1, title: 'a', done: true }, { id: 2, title: 'b', done: false }, { id: 3, title: 'c', done: true }];\nawait http.serve(mod.buildServer({ todos }), async (client) => {\n  assert.deepStrictEqual((await client.get('/todos')).json, todos);\n  assert.deepStrictEqual((await client.get('/todos?done=true')).json.map((t) => t.id), [1, 3]);\n  assert.deepStrictEqual((await client.get('/todos?done=false')).json.map((t) => t.id), [2]);\n});" },
        { name: 'GET /todos/:id finds one or answers 404', code: "await http.serve(mod.buildServer({ todos: [{ id: 4, title: 'x', done: false }] }), async (client) => {\n  const ok = await client.get('/todos/4');\n  assert.equal(ok.status, 200);\n  assert.deepStrictEqual(ok.json, { id: 4, title: 'x', done: false });\n  const missing = await client.get('/todos/5');\n  assert.equal(missing.status, 404);\n  assert.deepStrictEqual(missing.json, { error: 'not found' });\n});" },
        { name: 'POST creates with 201, Location and the next id', code: "await http.serve(mod.buildServer({ todos: [{ id: 2, title: 'old', done: true }] }), async (client) => {\n  const res = await client.post('/todos', { json: { title: '  milk  ' } });\n  assert.equal(res.status, 201);\n  assert.equal(res.headers.location, '/todos/3');\n  assert.deepStrictEqual(res.json, { id: 3, title: 'milk', done: false });\n  assert.equal((await client.get('/todos')).json.length, 2);\n});" },
        { name: 'invalid JSON is 400 and nothing is created', code: "await http.serve(mod.buildServer(), async (client) => {\n  const res = await client.post('/todos', { body: '{\"title\": ', headers: { 'content-type': 'application/json' } });\n  assert.equal(res.status, 400);\n  assert.deepStrictEqual(res.json, { error: 'invalid JSON' });\n  assert.deepStrictEqual((await client.get('/todos')).json, []);\n});" },
        { name: 'a missing or blank title is 400', code: "await http.serve(mod.buildServer(), async (client) => {\n  for (const json of [{}, { title: '   ' }, { title: 7 }, null]) {\n    const res = await client.post('/todos', { json });\n    assert.equal(res.status, 400, JSON.stringify(json));\n    assert.deepStrictEqual(res.json, { error: 'title is required' });\n  }\n  assert.deepStrictEqual((await client.get('/todos')).json, []);\n});" },
        { name: "the caller's array is not modified", code: "const todos = Object.freeze([Object.freeze({ id: 1, title: 'a', done: false })]);\nawait http.serve(mod.buildServer({ todos }), async (client) => {\n  assert.equal((await client.post('/todos', { json: { title: 'b' } })).status, 201);\n});\nassert.equal(todos.length, 1);" },
        { name: 'unknown routes are 404', code: "await http.serve(mod.buildServer(), async (client) => {\n  for (const [m, p] of [['GET', '/'], ['DELETE', '/todos/1'], ['GET', '/todos/abc']]) {\n    const res = await client.request(m, p);\n    assert.equal(res.status, 404, m + ' ' + p);\n  }\n});" },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['http-semantics', 'crud-validation'],
      hints: [
        'Parse the URL once; match `/todos/:id` with a regex such as `/^\\/todos\\/(\\d+)$/`.',
        'Read the body with `for await (const chunk of req)`, then JSON.parse inside try/catch.',
        'Return after every send so a request never gets two responses.',
      ],
      explanation:
        'This is what Express routing, body parsing and `res.status().json()` replace: one URL parse, a list of method-and-path checks, a body read, and a JSON helper that sets content-type and length. Separating "invalid JSON" from "missing title" gives clients a fixable message, and 201 plus Location is the REST convention for a created resource. Copying the seed array keeps the caller\'s data unchanged, which the frozen test checks.',
    }),
    codeEx({
      slug: 'body-limit-challenge',
      title: 'Challenge: a body reader with limits',
      prompt: code`
        Export \`buildServer({ limit = 1024 } = {})\` with one route, \`POST /echo\`, that answers 200 with the parsed JSON body as \`{ "got": <body> }\`. Read the body yourself (no Express) and enforce, in this order:
        1. A \`content-type\` that is not \`application/json\` (a \`; charset=utf-8\` suffix is fine) → 415 \`{ "error": "expected application/json" }\`.
        2. More than \`limit\` bytes → 413 \`{ "error": "body too large" }\`. Count bytes as chunks arrive and stop keeping them once over the limit (keep reading to the end so the response can be sent).
        3. Invalid JSON → 400 \`{ "error": "invalid JSON" }\`.
        Any other method or path → 404 \`{ "error": "not found" }\`.
      `,
      starter: code`
        import http from 'node:http';

        export function buildServer({ limit = 1024 } = {}) {
          return http.createServer(async (req, res) => {
            // your code here
          });
        }
      `,
      solution: code`
        import http from 'node:http';

        function sendJson(res, status, body) {
          const text = JSON.stringify(body);
          res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) });
          res.end(text);
        }

        async function readLimited(req, limit) {
          const chunks = [];
          let bytes = 0;
          for await (const chunk of req) {
            bytes += chunk.length;
            if (bytes <= limit) chunks.push(chunk);
          }
          return bytes > limit ? null : Buffer.concat(chunks).toString('utf8');
        }

        export function buildServer({ limit = 1024 } = {}) {
          return http.createServer(async (req, res) => {
            const { pathname } = new URL(req.url, 'http://localhost');
            if (req.method !== 'POST' || pathname !== '/echo') return sendJson(res, 404, { error: 'not found' });
            const type = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
            if (type !== 'application/json') {
              req.resume();
              return sendJson(res, 415, { error: 'expected application/json' });
            }
            const text = await readLimited(req, limit);
            if (text === null) return sendJson(res, 413, { error: 'body too large' });
            let body;
            try {
              body = JSON.parse(text);
            } catch {
              return sendJson(res, 400, { error: 'invalid JSON' });
            }
            sendJson(res, 200, { got: body });
          });
        }
      `,
      tests: [
        { name: 'echoes a valid JSON body', code: "assert.equal(typeof mod.buildServer, 'function', 'export buildServer');\nawait http.serve(mod.buildServer(), async (client) => {\n  const res = await client.post('/echo', { json: { title: 'milk', tags: ['a'] } });\n  assert.equal(res.status, 200);\n  assert.deepStrictEqual(res.json, { got: { title: 'milk', tags: ['a'] } });\n});" },
        { name: 'a charset suffix is accepted', code: "await http.serve(mod.buildServer(), async (client) => {\n  const res = await client.post('/echo', { body: '[1]', headers: { 'content-type': 'application/json; charset=utf-8' } });\n  assert.equal(res.status, 200);\n  assert.deepStrictEqual(res.json, { got: [1] });\n});" },
        { name: 'a non-JSON content type is 415', code: "await http.serve(mod.buildServer(), async (client) => {\n  const res = await client.post('/echo', { body: 'title=milk', headers: { 'content-type': 'application/x-www-form-urlencoded' } });\n  assert.equal(res.status, 415);\n  assert.deepStrictEqual(res.json, { error: 'expected application/json' });\n  const none = await client.post('/echo', { body: '{}' });\n  assert.equal(none.status, 415, 'a missing content-type is not JSON');\n});" },
        { name: 'a body over the limit is 413, exactly at the limit is fine', code: "await http.serve(mod.buildServer({ limit: 20 }), async (client) => {\n  const over = await client.post('/echo', { body: JSON.stringify({ t: 'x'.repeat(5000) }), headers: { 'content-type': 'application/json' } });\n  assert.equal(over.status, 413);\n  assert.deepStrictEqual(over.json, { error: 'body too large' });\n  const exact = '{\"t\":\"' + 'x'.repeat(12) + '\"}';\n  assert.equal(Buffer.byteLength(exact), 20);\n  const ok = await client.post('/echo', { body: exact, headers: { 'content-type': 'application/json' } });\n  assert.equal(ok.status, 200);\n  const oneMore = await client.post('/echo', { body: '{\"t\":\"' + 'x'.repeat(13) + '\"}', headers: { 'content-type': 'application/json' } });\n  assert.equal(oneMore.status, 413);\n});" },
        { name: 'the limit counts bytes, not characters', code: "await http.serve(mod.buildServer({ limit: 10 }), async (client) => {\n  const body = '\"' + 'é'.repeat(4) + '\"';\n  assert.equal(body.length, 6);\n  const res = await client.post('/echo', { body, headers: { 'content-type': 'application/json' } });\n  assert.equal(res.status, 200, '6 characters but 10 bytes: exactly at the limit');\n  const res2 = await client.post('/echo', { body: '\"' + 'é'.repeat(5) + '\"', headers: { 'content-type': 'application/json' } });\n  assert.equal(res2.status, 413, '7 characters but 12 bytes: over the limit');\n});" },
        { name: 'invalid JSON is 400', code: "await http.serve(mod.buildServer(), async (client) => {\n  const res = await client.post('/echo', { body: '{oops', headers: { 'content-type': 'application/json' } });\n  assert.equal(res.status, 400);\n  assert.deepStrictEqual(res.json, { error: 'invalid JSON' });\n});" },
        { name: 'other routes are 404', code: "await http.serve(mod.buildServer(), async (client) => {\n  assert.equal((await client.get('/echo')).status, 404);\n  assert.equal((await client.post('/other', { json: {} })).status, 404);\n});" },
      ],
      difficulty: 3,
      skills: ['http-semantics', 'crud-validation'],
      hints: [
        'Check the content type before reading anything; compare only the part before ";".',
        'Count `chunk.length` (bytes, since chunks are Buffers) as they arrive.',
        'Keep consuming the stream after the limit is passed, but stop pushing chunks.',
      ],
      explanation:
        'A body parser is a stream consumer with three checks. The order matters: the type check needs no body, the size check must happen while reading (a 2 GB upload must never be buffered), and JSON.parse runs last. Counting Buffer lengths counts bytes, which is what the limit is about; `é` is 2 bytes. Express\'s `express.json({ limit })` does exactly this, and now you know what its 413 and 400 errors mean.',
    }),
    writtenEx({
      slug: 'explain-what-express-adds',
      title: 'Explain: what Express adds to node:http',
      prompt: 'In 2–3 sentences, explain what you had to write by hand in the node:http todo server that Express gives you, and why it still helps to know the raw version.',
      starter: '',
      solution:
        'By hand I parsed req.url with URL, matched paths with regexes, read the body stream and JSON.parse-d it, and set status, content-type and content-length before res.end. Express adds routing with params, body-parsing middleware, res.json and error handling. Knowing the raw layer explains errors like a hung request or "headers already sent".',
      rubric: [
        { id: 'manual-parts', label: 'Names at least two manual jobs: URL/route parsing, body reading, JSON response headers.' },
        { id: 'express-equivalents', label: 'Names the Express features that replace them (routing/params, json middleware, res.json).' },
        { id: 'why-know', label: 'Gives a concrete reason the raw layer matters (debugging hangs, headers already sent, limits).' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['http-semantics'],
      hints: ['List what your handler did before it could even look at the title.'],
      explanation:
        'Frameworks are layers over the same req and res objects. When something goes wrong below the framework, such as a response that is never ended or a body that is too large, the raw model is what lets you read the error.',
    }),
  ]
);

// ---------- Lesson: graceful-shutdown ----------

export const shutdownLesson = lesson(
  'graceful-shutdown',
  'Graceful shutdown on SIGTERM',
  `
## Deploys stop your process on purpose

Every deploy, restart and scale-down ends the old process. Platforms (Docker, Kubernetes, most hosts) send **SIGTERM**, wait a grace period (often 10–30 s), then send **SIGKILL**, which cannot be caught. Without a handler, Node exits immediately on SIGTERM: requests in flight are cut off and clients see 502s or reset connections.

A graceful shutdown does four things in order:

\`\`\`js
export function installShutdown({ proc, server, db, exit, graceMs = 10_000 }) {
  let stopping = false;
  async function shutdown(signal) {
    if (stopping) return;              // a second Ctrl+C must not run it twice
    stopping = true;
    const timer = setTimeout(() => exit(1), graceMs);   // never hang forever
    try {
      await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
      await db.close();                // after the last request used it
      clearTimeout(timer);
      exit(0);
    } catch {
      clearTimeout(timer);
      exit(1);
    }
  }
  proc.on('SIGTERM', shutdown);
  proc.on('SIGINT', shutdown);         // Ctrl+C in a terminal
}
// in server.js: installShutdown({ proc: process, server, db, exit: process.exit });
\`\`\`

Walk through it:

1. **Stop accepting**: \`server.close(cb)\` stops taking new connections and calls \`cb\` once every open request has finished. Since Node 19 it also closes idle keep-alive connections.
2. **Finish in-flight work**: the requests already running complete normally.
3. **Release resources** *after* that: close the database pool, flush logs. Closing the database first breaks the very requests you are waiting for.
4. **Exit** with 0, or with 1 when something failed or the deadline passed.

\`proc\` and \`exit\` are parameters for the same reason \`env\` was in the first lesson: a test can pass an \`EventEmitter\` and a recording function instead of killing the test process. (On Windows, SIGTERM is not delivered by the OS; Ctrl+C sends SIGINT, which is why both are handled.)

### Common mistakes

- \`process.on('SIGTERM', () => process.exit(0))\`: this is worse than no handler, because it looks handled.
- Closing the database before the server finishes.
- No deadline: one stuck request keeps a "terminated" process alive until SIGKILL.
- Health checks that keep saying "ok" while draining, so the load balancer keeps sending traffic.

The ship-it project's step 7 ("Structured logs, a health check and graceful shutdown") asks for this in a real repository.
`,
  [
    quiz({
      slug: 'quiz-sigterm',
      prompt: 'During a deploy the platform sends your Node API `SIGTERM`, and 30 seconds later `SIGKILL`. Your code has no signal handlers. What happens to requests in flight?',
      options: [
        "Node finishes them first, because SIGTERM waits for the event loop",
        "They are cut off: by default SIGTERM ends the process at once",
        "They finish within the 30 seconds, then SIGKILL ends it",
        "Node turns SIGTERM into an exception",
      ],
      answer: 1,
      skills: ['deployment'],
      hints: ['What does a signal do when nobody listens for it?'],
      explanation:
        'Without a listener, SIGTERM terminates the process immediately; the event loop does not drain. Clients with requests in flight get errors (often 502 from the proxy). The 30-second grace period only helps if your code uses it: listen for SIGTERM, close the server, finish, exit.',
    }),
    quiz({
      slug: 'quiz-server-close',
      prompt: 'What does `server.close(callback)` do on a Node `http.Server` that is serving two slow requests?',
      options: [
        "Destroys both sockets now, then calls back",
        "Stops new connections; calls back after both finish",
        "Waits for both, and keeps accepting until the callback returns",
        "Sends a 503 to both so clients retry elsewhere",
      ],
      answer: 1,
      skills: ['deployment'],
      hints: ['close is the polite version; there are separate methods for forcing it.'],
      explanation:
        '`close` stops the listening socket so no new connections arrive, lets in-flight requests complete, and calls the callback when the last connection ends (since Node 19 idle keep-alive connections are closed for you). `server.closeAllConnections()` is the forceful variant, for when the deadline passes.',
    }),
    outputEx({
      slug: 'output-shutdown-order',
      code: code`
        const steps = [];
        const server = {
          close(cb) {
            steps.push('stop accepting');
            setTimeout(() => { steps.push('in-flight done'); cb(); }, 10);
          },
        };
        const db = { async close() { steps.push('db closed'); } };

        async function shutdown() {
          await new Promise((resolve) => server.close(resolve));
          await db.close();
          steps.push('exit 0');
        }

        shutdown().then(() => console.log(steps.join(' -> ')));
        steps.push('signal handler returned');
      `,
      difficulty: 2,
      skills: ['async-control-flow', 'deployment'],
      hints: ['shutdown() runs synchronously until its first await.'],
      explanation:
        "Calling shutdown() runs synchronously into server.close, which logs 'stop accepting' and schedules a timer, then the first `await` returns control and 'signal handler returned' is pushed. Ten milliseconds later the in-flight work finishes, the close callback resolves the promise, the database closes, and only then 'exit 0'. The database is closed strictly after the requests that use it.",
    }),
    codeEx({
      slug: 'shutdown-handler',
      title: 'installShutdown',
      prompt: code`
        Export \`installShutdown({ proc, server, closeDb, exit, graceMs = 10000 })\`. On the first \`'SIGTERM'\` or \`'SIGINT'\` event from \`proc\` (an EventEmitter; the real one is \`process\`):
        1. call \`server.close(cb)\` and wait for \`cb\` (an error passed to \`cb\` counts as a failure);
        2. then \`await closeDb()\`;
        3. then call \`exit(0)\`.
        If any step fails, call \`exit(1)\`. If it is not done within \`graceMs\` milliseconds, call \`exit(1)\`. Call \`exit\` exactly once, and ignore further signals once shutdown has started. Nothing may happen before a signal arrives.
      `,
      starter: code`
        export function installShutdown({ proc, server, closeDb, exit, graceMs = 10000 }) {
          // your code here
        }
      `,
      solution: code`
        export function installShutdown({ proc, server, closeDb, exit, graceMs = 10000 }) {
          let stopping = false;
          async function shutdown() {
            if (stopping) return;
            stopping = true;
            let finished = false;
            const finish = (code) => {
              if (finished) return;
              finished = true;
              clearTimeout(timer);
              exit(code);
            };
            const timer = setTimeout(() => finish(1), graceMs);
            try {
              await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
              await closeDb();
              finish(0);
            } catch {
              finish(1);
            }
          }
          proc.on('SIGTERM', shutdown);
          proc.on('SIGINT', shutdown);
        }
      `,
      tests: [
        { name: 'SIGTERM closes the server, then the db, then exits 0', code: "assert.equal(typeof mod.installShutdown, 'function', 'export installShutdown');\nconst { EventEmitter } = await import('node:events');\nconst proc = new EventEmitter();\nconst log = [];\nconst server = { close(cb) { log.push('close'); setTimeout(() => { log.push('closed'); cb(); }, 5); } };\nconst exited = new Promise((resolve) => mod.installShutdown({ proc, server, closeDb: async () => { log.push('db'); }, exit: (code) => { log.push('exit ' + code); resolve(); }, graceMs: 1000 }));\nassert.deepStrictEqual(log, [], 'nothing happens before a signal');\nproc.emit('SIGTERM');\nawait exited;\nassert.deepStrictEqual(log, ['close', 'closed', 'db', 'exit 0']);" },
        { name: 'SIGINT triggers the same shutdown', code: "const { EventEmitter } = await import('node:events');\nconst proc = new EventEmitter();\nlet code = null;\nconst exited = new Promise((resolve) => mod.installShutdown({ proc, server: { close(cb) { setImmediate(cb); } }, closeDb: async () => {}, exit: (c) => { code = c; resolve(); } }));\nproc.emit('SIGINT');\nawait exited;\nassert.equal(code, 0);" },
        { name: 'a second signal does not close twice; exit is called once', code: "const { EventEmitter } = await import('node:events');\nconst proc = new EventEmitter();\nlet closes = 0; const codes = [];\nmod.installShutdown({ proc, server: { close(cb) { closes++; setTimeout(cb, 5); } }, closeDb: async () => {}, exit: (c) => codes.push(c), graceMs: 40 });\nproc.emit('SIGTERM'); proc.emit('SIGTERM'); proc.emit('SIGINT');\nawait new Promise((r) => setTimeout(r, 90));\nassert.equal(closes, 1);\nassert.deepStrictEqual(codes, [0], 'exit(0) once, and the deadline timer must not fire afterwards');" },
        { name: 'a stuck server exits 1 after graceMs', code: "const { EventEmitter } = await import('node:events');\nconst proc = new EventEmitter();\nconst codes = []; let dbClosed = false;\nmod.installShutdown({ proc, server: { close() {} }, closeDb: async () => { dbClosed = true; }, exit: (c) => codes.push(c), graceMs: 30 });\nproc.emit('SIGTERM');\nawait new Promise((r) => setTimeout(r, 10));\nassert.deepStrictEqual(codes, [], 'not before the deadline');\nawait new Promise((r) => setTimeout(r, 60));\nassert.deepStrictEqual(codes, [1]);\nassert.equal(dbClosed, false, 'the db closes only after the server finished');" },
        { name: 'a failing step exits 1', code: "const { EventEmitter } = await import('node:events');\nfor (const [server, closeDb] of [[{ close(cb) { setImmediate(() => cb(new Error('not running'))); } }, async () => {}], [{ close(cb) { setImmediate(cb); } }, async () => { throw new Error('pool busy'); }]]) {\n  const proc = new EventEmitter();\n  const codes = [];\n  const exited = new Promise((resolve) => mod.installShutdown({ proc, server, closeDb, exit: (c) => { codes.push(c); resolve(); }, graceMs: 500 }));\n  proc.emit('SIGTERM');\n  await exited;\n  await new Promise((r) => setTimeout(r, 10));\n  assert.deepStrictEqual(codes, [1]);\n}" },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['deployment', 'async-control-flow'],
      hints: [
        'Wrap `server.close(cb)` in a promise so you can await it and get its error.',
        'A `stopping` flag ignores repeat signals; a `finish(code)` helper that clears the timer guarantees exit runs once.',
      ],
      explanation:
        'The handler is a small state machine: idle, stopping, finished. Wrapping the callback API in a promise makes the order (server, then database, then exit) read top to bottom. The deadline is what makes it safe to deploy: one stuck request cannot hold the process past the platform\'s grace period, and clearing the timer on success stops it from firing a second exit later.',
    }),
    codeEx({
      slug: 'drain-in-flight',
      title: 'Drain in-flight requests before closing the db',
      prompt: code`
        Export \`createApp({ db, gate })\` returning \`{ server, shutdown }\`:
        - \`server\` is an \`http.Server\` (do not call \`listen\`). \`GET /slow\` waits for the promise \`gate\`, then calls \`await db.query()\` and answers 200 with the text it returns (content-type \`text/plain\`). If \`db.query()\` throws, answer 500 with the text \`db unavailable\`. Other routes → 404.
        - \`shutdown()\` stops accepting connections, waits until requests in flight have finished, then calls \`await db.close()\`, and resolves.
        The test starts a slow request, calls \`shutdown()\` while it is waiting, and checks that the request still succeeds and that the database closes only afterwards.
      `,
      starter: code`
        import http from 'node:http';

        export function createApp({ db, gate }) {
          const server = http.createServer(async (req, res) => {
            // GET /slow: await gate, then await db.query()
          });
          async function shutdown() {
            // close the server (wait for in-flight requests), then the db
          }
          return { server, shutdown };
        }
      `,
      solution: code`
        import http from 'node:http';

        export function createApp({ db, gate }) {
          const server = http.createServer(async (req, res) => {
            if (req.method !== 'GET' || req.url !== '/slow') {
              res.writeHead(404, { 'content-type': 'text/plain' });
              return res.end('not found');
            }
            await gate;
            try {
              const text = await db.query();
              res.writeHead(200, { 'content-type': 'text/plain' });
              res.end(text);
            } catch {
              res.writeHead(500, { 'content-type': 'text/plain' });
              res.end('db unavailable');
            }
          });
          async function shutdown() {
            await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
            await db.close();
          }
          return { server, shutdown };
        }
      `,
      tests: [
        { name: 'the in-flight request succeeds and the db closes after it', code: "assert.equal(typeof mod.createApp, 'function', 'export createApp');\nconst log = [];\nconst db = { open: true, async query() { if (!this.open) throw new Error('closed'); log.push('query'); return 'done'; }, async close() { this.open = false; log.push('db closed'); } };\nlet release; const gate = new Promise((r) => { release = r; });\nconst app = mod.createApp({ db, gate });\nconst client = await http.listen(app.server);\nconst arrived = new Promise((r) => app.server.once('request', r));\nconst slow = client.get('/slow');\nawait arrived;\nlet finished = false;\nconst stopping = app.shutdown().then(() => { finished = true; });\nawait new Promise((r) => setTimeout(r, 30));\nassert.equal(finished, false, 'shutdown must wait for the request in flight');\nassert.deepStrictEqual(log, [], 'the db must stay open while a request is in flight');\nrelease();\nconst res = await slow;\nassert.equal(res.status, 200);\nassert.equal(res.text, 'done');\nawait stopping;\nassert.deepStrictEqual(log, ['query', 'db closed']);" },
        { name: 'no new connections after shutdown', code: "const db = { async query() { return 'ok'; }, async close() {} };\nconst app = mod.createApp({ db, gate: Promise.resolve() });\nconst client = await http.listen(app.server);\nassert.equal((await client.get('/slow')).text, 'ok');\nawait app.shutdown();\nassert.equal(app.server.listening, false);\nawait assert.rejects(http.request(client.port, 'GET', '/slow', { timeout: 1000 }));" },
        { name: 'shutdown with nothing in flight closes the db, and resolves only after it closed', code: "let closed = 0;\nconst app = mod.createApp({ db: { async query() { return 'x'; }, async close() { await new Promise((r) => setTimeout(r, 20)); closed++; } }, gate: Promise.resolve() });\nawait http.listen(app.server);\nawait app.shutdown();\nassert.equal(closed, 1, 'await db.close() before shutdown resolves');" },
        { name: 'a db error is a 500, other routes are 404', code: "const app = mod.createApp({ db: { async query() { throw new Error('down'); }, async close() {} }, gate: Promise.resolve() });\nawait http.serve(app.server, async (client) => {\n  const res = await client.get('/slow');\n  assert.equal(res.status, 500);\n  assert.equal(res.text, 'db unavailable');\n  assert.equal((await client.get('/other')).status, 404);\n});" },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['deployment', 'async-control-flow'],
      hints: ['`server.close(cb)` calls back only when the last open request has finished.', 'Await that first, then close the db: the order is the whole exercise.'],
      explanation:
        'server.close is the drain: the listening socket closes at once, but the callback waits for the request still parked on `gate`. Closing the database only after that callback is what keeps the in-flight request from failing with "db unavailable", which is exactly what the first test would catch if the order were reversed. Real servers add the deadline from the previous exercise around this.',
    }),
    branchEx({
      slug: 'debug-deploy-502s',
      prompt: 'Every deploy of the orders API is followed by about 10 seconds of 502 errors at the load balancer (2% of requests). Between deploys the error rate is zero.',
      steps: [
        {
          text: 'The 502s line up exactly with the moment old instances are told to stop.',
          question: 'What do you check first?',
          options: [
            { text: 'How the process reacts to SIGTERM: search the code for signal handlers', correct: true, result: '`server.js` has `process.on("SIGTERM", () => process.exit(0))`.' },
            { text: 'Database CPU during deploys', result: 'Flat at 20%. The database is not involved.' },
            { text: 'Increase the number of instances from 4 to 8', result: 'The next deploy still shows 10 seconds of 502s, now spread over more instances.' },
          ],
        },
        {
          text: 'The handler exits immediately, cutting off requests in flight.',
          question: 'What do you change?',
          options: [
            { text: 'On SIGTERM, call server.close, wait for in-flight requests, close the pool, then exit, with a deadline', correct: true, result: 'Requests in flight now finish. The 502s drop, but a few remain right after SIGTERM.' },
            { text: 'Remove the handler so Node handles SIGTERM itself', result: 'The default action also exits at once; nothing changes.' },
            { text: 'Catch errors in every route handler', result: 'The routes were not throwing; they were killed mid-request.' },
          ],
        },
        {
          text: 'The remaining 502s are new requests the load balancer sent in the first second after SIGTERM, before it removed the instance.',
          question: 'What closes the last gap?',
          options: [
            { text: 'Fail the readiness check (503) as soon as draining starts, and wait a moment before closing the server', correct: true, result: 'The load balancer stops routing to the instance before it stops accepting. Deploys show zero 502s.' },
            { text: 'Retry every request in the client SDK', result: 'Errors are hidden for some clients, and POSTs without idempotency keys are now sent twice.' },
            { text: 'Lower the grace period from 30 to 5 seconds', result: 'Slow requests are now cut off by SIGKILL instead.' },
          ],
        },
      ],
      resolution: 'Graceful shutdown has two halves: stop receiving traffic (fail readiness, let the balancer notice), then drain (server.close, finish requests, close resources, exit within the deadline).',
      skills: ['deployment', 'debugging'],
      hints: ['When exactly do the errors start?'],
      explanation: 'Errors that line up with deploys point at the stop sequence, not at load or code paths. A handler that exits immediately is as bad as none.',
    }),
    writtenEx({
      slug: 'explain-graceful-shutdown',
      title: 'Explain: the shutdown order',
      prompt: 'In 2–3 sentences, explain the order of a graceful shutdown on SIGTERM and why closing the database first would be a bug.',
      starter: '',
      solution:
        'On SIGTERM the server stops accepting new connections (server.close), waits for the requests already in flight to finish, then closes the database pool and exits, all within a deadline. Closing the database first makes the in-flight requests that still need it fail, which is the error the shutdown was meant to avoid.',
      rubric: [
        { id: 'stop-accepting', label: 'Starts with stop accepting new connections (server.close).' },
        { id: 'drain-then-release', label: 'Waits for in-flight requests, then closes resources such as the database, then exits.' },
        { id: 'db-first-bug', label: 'Says closing the db first breaks requests still running; mentions a deadline or exit code.' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['deployment'],
      hints: ['Who is still using the database when SIGTERM arrives?'],
      explanation:
        'The order follows the dependencies: traffic depends on the server, requests depend on the database. Shut down from the outside in, and give the whole thing a deadline shorter than the platform\'s grace period.',
    }),
  ]
);
