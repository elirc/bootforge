// Wave 16 key-idea carriers: reading-errors (real Node 22 traces, paths normalised) and async-error-handling.
import { codeEx, outputEx, fillEx, code } from '../_lib.mjs';
import { fixEx } from '../_reading.mjs';

// ---------------------------------------------------------------- runtime/process-and-env (reading-errors)
const DATADIR_TRACE = code`
  node:path:478
        validateString(arg, 'path');
        ^

  TypeError [ERR_INVALID_ARG_TYPE]: The "path" argument must be of type string. Received undefined
      at Object.join (node:path:478:7)
      at dbFile (file:///app/src/db-path.mjs:6:15)
      at file:///app/src/db-path.mjs:9:13
      at ModuleJob.run (node:internal/modules/esm/module_job:274:25)
      at async onImport.tracePromise.__proto__ (node:internal/modules/esm/loader:644:26)
      at async asyncRunEntryPointWithESMLoader (node:internal/modules/run_main:117:5) {
    code: 'ERR_INVALID_ARG_TYPE'
  }
`;

export const processEnvExtras = [
  fillEx({
    slug: 'fill-read-env-trace',
    title: 'Read the trace: a missing environment variable',
    skills: ['reading-errors'],
    mode: 'text',
    difficulty: 2,
    prompt:
      'The server crashed at startup on a fresh machine. Here is `db-path.mjs` and what Node printed. The top two lines of the trace are inside Node itself; find the first frame in your own file, then follow the undefined value back to where it came from.\n\n' +
      '```js\n' +
      "1  import path from 'node:path';\n" +
      '2\n' +
      '3  const config = { dataDir: process.env.DATA_DIR, port: Number(process.env.PORT ?? 3000) };\n' +
      '4\n' +
      '5  function dbFile(cfg) {\n' +
      "6    return path.join(cfg.dataDir, 'app.db');\n" +
      '7  }\n' +
      '8\n' +
      '9  console.log(dbFile(config));\n' +
      '```\n\n' +
      '```text\n' + DATADIR_TRACE + '\n```',
    template:
      'The error code is ___. The first frame in our own code is the function ___ on line ___. The value that was undefined is the argument cfg.dataDir, which was copied on line ___ from the environment variable ___, which is not set on this machine.',
    blanks: [['ERR_INVALID_ARG_TYPE'], ['dbFile', 'dbFile()'], ['6'], ['3'], ['DATA_DIR', 'process.env.DATA_DIR']],
    hints: [
      '`Object.join (node:path:478:7)` is Node\'s own code; the next frame down names a function in `db-path.mjs`.',
      '"Received undefined" describes the first argument passed to `path.join` on that line. Where does that property get its value?',
    ],
    explanation:
      'The message says `path.join` received undefined where it needed a string, and the first frame in our file is `dbFile` at line 6, column 15. That argument is `cfg.dataDir`, filled on line 3 from `process.env.DATA_DIR`, which is undefined when the variable is not set. The real fix is at startup, not on line 6: validate required environment variables when the config is built, so the process fails with "DATA_DIR is required" instead of a type error deep in a helper.',
  }),
];

// ---------------------------------------------------------------- node-patterns/json-config (reading-errors)
const JSON_TRACE = code`
  <anonymous_script>:1
  undefined
  ^

  SyntaxError: "undefined" is not valid JSON
      at JSON.parse (<anonymous>)
      at parseBody (file:///app/src/handler.mjs:2:15)
      at handleRequest (file:///app/src/handler.mjs:6:16)
      at file:///app/src/handler.mjs:10:13
      at ModuleJob.run (node:internal/modules/esm/module_job:274:25)
`;

export const jsonConfigExtras = [
  fillEx({
    slug: 'fill-read-json-trace',
    title: 'Read the trace: JSON.parse of a missing body',
    skills: ['reading-errors'],
    mode: 'text',
    difficulty: 2,
    prompt:
      'A request handler crashed with a `SyntaxError`. Read the message and the frames from the top, skipping the built-in `JSON.parse` frame.\n\n' +
      '```js\n' +
      ' 1  function parseBody(raw) {\n' +
      ' 2    return JSON.parse(raw);\n' +
      ' 3  }\n' +
      ' 4\n' +
      ' 5  function handleRequest(req) {\n' +
      ' 6    const body = parseBody(String(req.body));\n' +
      ' 7    return body.title;\n' +
      ' 8  }\n' +
      ' 9\n' +
      "10  console.log(handleRequest({ method: 'POST', url: '/todos' }));\n" +
      '```\n\n' +
      '```text\n' + JSON_TRACE + '\n```',
    template:
      'JSON.parse was given the nine-character string "___". The first frame in our code is ___ on line 2, and it was called by ___ on line ___. ' +
      'The text became that string because req.body was ___ and String() turned it into text; JSON.parse never saw a real body.',
    blanks: [['undefined'], ['parseBody', 'parseBody()'], ['handleRequest', 'handleRequest()'], ['6'], ['undefined', 'missing', 'not set']],
    hints: [
      'The message quotes the exact text JSON.parse received.',
      'Line 10 builds the request object: which property does it leave out?',
    ],
    explanation:
      'The message quotes the input, `"undefined" is not valid JSON`, so the parser received the text undefined, not a JSON document. `JSON.parse (<anonymous>)` is built-in; the first frame of ours is `parseBody` at line 2, called from `handleRequest` at line 6, which wrapped a missing `req.body` in `String()`. Coercing first hid the real problem; checking `typeof req.body === \'string\'` (and answering 400) at the boundary would have named it.',
  }),
  outputEx({
    slug: 'output-read-stack-frames',
    title: 'Predict the output: what the stack says',
    skills: ['reading-errors'],
    difficulty: 2,
    code: code`
      function readPort(config) {
        return config.server.port;
      }

      function startupLine(config) {
        return 'listening on ' + readPort(config);
      }

      const config = JSON.parse('{"Server": {"port": 8080}}');
      try {
        console.log(startupLine(config));
      } catch (err) {
        console.log(err.name + ': ' + err.message);
        const frames = err.stack.split('\\n').slice(1, 3).map((line) => line.trim().split(' ')[1]);
        console.log('thrown in ' + frames[0] + ', called from ' + frames[1]);
      }
    `,
    hints: [
      'JSON keys are case-sensitive: what is `config.server`?',
      'Each stack line after the message looks like `at functionName (file:line:column)`, innermost call first.',
    ],
    explanation:
      'The config has a `Server` key, so `config.server` is undefined and reading `.port` from it throws a TypeError whose message names the property being read, `port`. The first frame of the stack is the function that threw, `readPort`, and the next is its caller, `startupLine`. Reading those three facts (the error type, the property, the innermost frame in your own code) locates the bug before you open the file.',
  }),
];

// ---------------------------------------------------------------- node-patterns/async-node (async-error-handling)
const SAVE_BUGGY = code`
  export async function handleCreate(req, repo) {
    try {
      const id = repo.save(req.body);
      return { status: 201, body: { id } };
    } catch (err) {
      return { status: 500, body: { error: err.message } };
    }
  }
`;
const SAVE_FIXED = code`
  export async function handleCreate(req, repo) {
    try {
      const id = await repo.save(req.body);
      return { status: 201, body: { id } };
    } catch (err) {
      return { status: 500, body: { error: err.message } };
    }
  }
`;

export const asyncNodeExtras = [
  fixEx({
    slug: 'fix-missing-await-save',
    title: 'Fix the save that always reports success',
    skills: ['async-error-handling'],
    prompt: code`
      \`handleCreate(req, repo)\` answers 201 even when the database write fails, the failure then crashes the process as an unhandled rejection, and the response body's \`id\` is \`{}\` instead of the new id. \`repo.save(body)\` is async: it resolves to the new id or rejects.

      Fix the handler so it answers \`{ status: 201, body: { id } }\` with the real id after the save succeeds, and \`{ status: 500, body: { error: message } }\` when it rejects, with no unhandled rejection.
    `,
    buggy: SAVE_BUGGY,
    fixed: SAVE_FIXED,
    tests: [
      {
        name: 'a successful save returns the new id',
        code: `
          assert.equal(typeof mod.handleCreate, 'function', 'export handleCreate');
          const r = await mod.handleCreate({ body: { title: 'a' } }, { save: async () => 42 });
          assert.deepStrictEqual(r, { status: 201, body: { id: 42 } });
        `,
      },
      {
        name: 'edge: a failed save answers 500, not 201',
        code: `
          const leaked = [];
          const onRejection = (e) => leaked.push(e);
          process.on('unhandledRejection', onRejection);
          const r = await mod.handleCreate({ body: {} }, { save: async () => { throw new Error('SQLITE_CONSTRAINT: NOT NULL'); } });
          await new Promise((res) => setTimeout(res, 10));
          process.off('unhandledRejection', onRejection);
          assert.deepStrictEqual(r, { status: 500, body: { error: 'SQLITE_CONSTRAINT: NOT NULL' } });
          assert.equal(leaked.length, 0, 'the rejection must be caught, not left unhandled');
        `,
      },
      {
        name: 'edge: a slow save is waited for',
        code: `
          let done = false;
          const repo = { save: () => new Promise((res) => setTimeout(() => { done = true; res(7); }, 20)) };
          const r = await mod.handleCreate({ body: {} }, repo);
          assert.equal(done, true, 'answer only after the write has finished');
          assert.deepStrictEqual(r, { status: 201, body: { id: 7 } });
        `,
      },
    ],
    hints: [
      'What is the type of the value `repo.save(...)` returns, and when does the `catch` block get a chance to run?',
      'A try/catch only catches a rejection you `await` inside it.',
    ],
    explanation:
      'Without `await`, `repo.save` returns a pending promise immediately, so the handler builds a 201 with the promise as its `id` (which serializes as `{}`) and leaves the try block before anything has failed. When the write later rejects, no code is waiting on it, so the catch never runs and Node reports an unhandled rejection, which crashes the process by default. One `await` makes the handler wait for the outcome and routes the rejection into the catch.',
  }),
  codeEx({
    slug: 'import-all-settled',
    title: 'Bulk import: report every outcome',
    skills: ['async-error-handling'],
    prompt: code`
      A CSV import saves each row with \`saveRow(row)\`, which returns a promise of the new id or rejects with a validation error. The rows are independent, so start all saves at once.

      Export \`async importRows(rows, saveRow)\` that resolves (never rejects) to \`{ saved, failed }\`:
      - \`saved\`: \`[{ line, id }]\` for the rows that were saved,
      - \`failed\`: \`[{ line, message }]\` for the rows whose save rejected, with the error's message,
      - \`line\` is the row's 1-based position in \`rows\`, and both lists are in line order.
      The function must only resolve after every save has settled.
    `,
    starter: code`
      export async function importRows(rows, saveRow) {
        // your code here
      }
    `,
    solution: code`
      export async function importRows(rows, saveRow) {
        const results = await Promise.allSettled(rows.map((row) => saveRow(row)));
        const saved = [];
        const failed = [];
        results.forEach((r, i) => {
          if (r.status === 'fulfilled') saved.push({ line: i + 1, id: r.value });
          else failed.push({ line: i + 1, message: r.reason.message });
        });
        return { saved, failed };
      }
    `,
    tests: [
      {
        name: 'all rows saved',
        code: `
          assert.equal(typeof mod.importRows, 'function', 'export importRows');
          const r = await mod.importRows([{ n: 'a' }, { n: 'b' }], async (row) => 'id-' + row.n);
          assert.deepStrictEqual(r, { saved: [{ line: 1, id: 'id-a' }, { line: 2, id: 'id-b' }], failed: [] });
        `,
      },
      {
        name: 'edge: one bad row does not hide the others',
        code: `
          const wait = (ms) => new Promise((res) => setTimeout(res, ms));
          const saveRow = async (row) => { await wait(row.ms); if (!row.email) throw new Error('email is required'); return row.ms; };
          const r = await mod.importRows([{ ms: 30, email: 'a@x' }, { ms: 5 }, { ms: 15, email: 'c@x' }, { ms: 1 }], saveRow);
          assert.deepStrictEqual(r, { saved: [{ line: 1, id: 30 }, { line: 3, id: 15 }], failed: [{ line: 2, message: 'email is required' }, { line: 4, message: 'email is required' }] });
        `,
      },
      {
        name: 'edge: saves run in parallel and all settle before resolving',
        code: `
          let running = 0, peak = 0, finished = 0;
          const saveRow = async (row) => { running++; peak = Math.max(peak, running); await new Promise((res) => setTimeout(res, 10)); running--; finished++; if (row.bad) throw new Error('bad'); return row.id; };
          const r = await mod.importRows([{ id: 1, bad: true }, { id: 2 }, { id: 3 }], saveRow);
          assert.equal(finished, 3, 'resolve only after every save settled');
          assert.equal(peak, 3, 'start all saves at once');
          assert.deepStrictEqual(r.failed, [{ line: 1, message: 'bad' }]);
          assert.deepStrictEqual(await mod.importRows([], saveRow), { saved: [], failed: [] });
        `,
      },
    ],
    hints: [
      '`Promise.all` rejects at the first failure and throws away the other results; which combinator waits for every outcome?',
      '`Promise.allSettled` keeps input order: use the index for `line` and read `value` or `reason.message`.',
    ],
    explanation:
      'Promise.allSettled waits for every promise and reports each one as fulfilled or rejected, in input order, so an import can tell the user exactly which lines failed and which were saved. With Promise.all the first bad row rejects the whole call while the other saves keep running, so the caller gets one error and no idea which rows were written. Awaiting each row in a loop would also work but serializes independent saves, which the parallel test catches.',
  }),
];
