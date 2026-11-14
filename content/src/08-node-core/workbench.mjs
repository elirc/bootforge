import { lesson, module_, quiz, outputEx, matchEx, fillEx, writtenEx, branchEx, code } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';

// The Workbench (wave 15, A-07/A-08): the tools around the code that a junior uses every day:
// npm and package.json scripts, .env files and the dev loop (--watch, --inspect), node --test, and git as concepts.
// The real-git practice is the ship-it project (/projects/ship-it); these lessons give the mental model it builds on.

// ---------- Lesson: npm-and-scripts ----------

const npmLesson = lesson(
  'npm-and-scripts',
  'npm, package.json and scripts',
  `
## The file every Node project starts from

\`package.json\` is the project's manifest. npm reads it to install dependencies and to run the project's commands. Here is a small API's file, walked through below:

\`\`\`json
{
  "name": "task-api",
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "dev": "node --watch --env-file=.env src/server.js",
    "start": "node src/server.js",
    "test": "node --test",
    "pretest": "node scripts/check-env.js"
  },
  "dependencies": { "express": "^4.21.2" },
  "devDependencies": { "supertest": "^7.0.0" }
}
\`\`\`

Line by line:

- **\`"type": "module"\`** makes every \`.js\` file an ES module, so \`import\`/\`export\` work without the \`.mjs\` extension.
- **\`engines\`** documents the Node version the code needs. Hosting platforms read it.
- **\`scripts\`** are named shell commands. \`npm run dev\` runs the \`dev\` line. \`npm test\` and \`npm start\` are shortcuts that need no \`run\`. A script called \`pretest\` runs automatically before \`test\` (and \`posttest\` after it).
- Inside a script, \`node_modules/.bin\` is on the PATH, so \`"lint": "eslint ."\` finds the locally installed eslint. Outside scripts, \`npx eslint .\` does the same.
- **\`dependencies\`** are needed at run time; **\`devDependencies\`** only to develop and test. A production install (\`npm ci --omit=dev\`) skips the second group.
- **\`^4.21.2\`** is a semver range: any 4.x.y at or above 4.21.2, never 5.0.0. For 0.x versions the caret is stricter: \`^0.3.1\` allows 0.3.x only, because a 0.x minor bump may break things.

### install vs ci

\`npm install\` resolves ranges and may update \`package-lock.json\`. \`npm ci\` deletes \`node_modules\` and installs exactly what the lockfile says, failing if the lockfile and package.json disagree. Commit the lockfile; use \`npm ci\` in CI and Docker builds so every machine gets the same tree.

### Common mistakes

- Putting test tools in \`dependencies\`: production images grow and pull in code that never runs there.
- Not committing \`package-lock.json\`: two machines resolve \`^\` ranges to different versions, and "works on my machine" begins.
- Writing \`"test": "node --test"\` and then calling \`npm run tests\`: npm answers \`Missing script: "tests"\`.

You practise this for real in the [ship-it project](/projects/ship-it), step 6 ("package.json scripts and config that fails fast").
`,
  [
    quiz({
      slug: 'quiz-npm-ci',
      prompt: 'Your CI job runs `npm install` and sometimes tests a newer patch of a dependency than your laptop does. What should it run instead?',
      options: [
        "`npm install --save-exact`, so ranges are pinned",
        "`npm ci`, which installs exactly what the lockfile records",
        "`npm update`, so CI tests the newest allowed versions",
        "`npm install --force`",
      ],
      answer: 1,
      skills: ['deployment'],
      hints: ['One command treats package-lock.json as the source of truth and refuses to change it.'],
      explanation:
        '`npm ci` removes node_modules and installs the exact tree in package-lock.json, failing if the lockfile does not match package.json. That makes CI reproducible. `--save-exact` only changes how new installs are written, `npm update` deliberately moves versions, and `--force` skips safety checks without making the result reproducible.',
    }),
    quiz({
      slug: 'quiz-caret-range',
      prompt: 'package.json says `"left-pad": "^1.4.2"` and `"tiny-lib": "^0.3.1"`. Which pair of versions can `npm install` pick?',
      options: [
        "left-pad 2.0.0 and tiny-lib 0.4.0, the newest",
        "left-pad 1.9.0 and tiny-lib 0.3.7",
        "left-pad 1.4.1 and tiny-lib 0.3.0, the oldest",
        "left-pad 1.9.0 and tiny-lib 0.9.2",
      ],
      answer: 1,
      skills: ['deployment'],
      hints: ['The caret keeps the leftmost non-zero part fixed.', 'For 0.x versions that part is the minor number.'],
      explanation:
        '`^1.4.2` allows >=1.4.2 <2.0.0, so 1.9.0 is fine but 2.0.0 and 1.4.1 are not. For 0.x versions the caret pins the minor: `^0.3.1` means >=0.3.1 <0.4.0, so 0.3.7 is allowed and 0.4.0 or 0.9.2 are not. Library authors use 0.x minors for breaking changes, which is why the rule is stricter there.',
    }),
    quiz({
      slug: 'quiz-dev-dependency',
      prompt: 'Which of these belongs in `devDependencies` of an Express API?',
      options: [
        '`express`, because the server only needs it while you develop it',
        '`pg`, the Postgres driver the repository module imports',
        '`supertest`, used only by the test files',
        '`zod`, which validates request bodies in the route handlers',
      ],
      answer: 2,
      skills: ['deployment'],
      hints: ['Ask: does the running production server ever import it?'],
      explanation:
        'Anything the running server imports (express, pg, zod) is a run-time dependency. supertest is only imported by tests, so it is a dev dependency, and `npm ci --omit=dev` leaves it out of the production image.',
    }),
    matchEx({
      slug: 'match-npm-commands',
      prompt: 'Match each command with what it does.',
      pairs: [
        ['`npm ci`', 'Clean install exactly from the lockfile'],
        ['`npm install zod`', 'Add a run-time dependency and update the lockfile'],
        ['`npm install -D vitest`', 'Add a tool used only while developing'],
        ['`npm run dev`', 'Run the command named dev in scripts'],
        ['`npm test`', 'Run the test script (pretest first, if defined)'],
        ['`npx eslint .`', 'Run a locally installed binary outside a script'],
      ],
      difficulty: 2,
      skills: ['deployment'],
      hints: ['Two commands add packages; the flag decides which section they land in.'],
      explanation:
        'These six commands cover most days on a Node project. The two install forms differ only in where the package is recorded. `npm test` is a shortcut for `npm run test`, and it runs a `pretest` script first if one exists. npx finds binaries in node_modules/.bin, the same folder npm adds to the PATH inside scripts.',
    }),
    fillEx({
      slug: 'fill-scripts',
      prompt: 'Complete the scripts so that `npm run dev` restarts the server on every file change and loads `.env`, and `npm test` runs the built-in test runner.',
      template: code`
        {
          "type": "module",
          "scripts": {
            "dev": "node ___ --env-file=.env src/server.js",
            "start": "node src/server.js",
            "test": "node ___"
          }
        }
      `,
      blanks: [['--watch'], ['--test']],
      difficulty: 2,
      skills: ['deployment'],
      hints: ['Both are flags of the node binary itself; no extra package is needed on Node 22.'],
      explanation:
        '`node --watch` restarts the process when an imported file changes (it replaced nodemon for most projects), and `node --test` finds and runs test files with the built-in runner. Keeping these in scripts means every teammate and CI run the same commands.',
    }),
    writtenEx({
      slug: 'explain-lockfile',
      title: 'Explain: why commit the lockfile',
      prompt: 'In 2–3 sentences, explain why a team commits `package-lock.json` and runs `npm ci` in CI, when package.json already lists every dependency.',
      starter: '',
      solution:
        'package.json lists ranges like ^4.21.2, so two installs on different days can resolve different versions. The lockfile records the exact tree that was tested, and npm ci installs exactly that tree (failing if it disagrees with package.json), so CI, teammates and production run the same code.',
      rubric: [
        { id: 'ranges-drift', label: 'Says package.json holds ranges, so fresh installs can resolve different versions over time.' },
        { id: 'exact-tree', label: 'Says the lockfile pins the exact resolved versions and npm ci installs exactly those.' },
        { id: 'reproducible', label: 'Connects it to reproducibility: CI, teammates and production get the same dependency tree.' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['deployment'],
      hints: ['What does `^` allow to change between today and next month?'],
      explanation:
        'The lockfile turns "any compatible version" into "this exact version". That is why a dependency released yesterday cannot break a build that passed this morning, as long as CI uses npm ci.',
    }),
  ]
);

// ---------- Lesson: dev-loop ----------

const devLoopLesson = lesson(
  'dev-loop',
  'The dev loop: .env, --watch and --inspect',
  `
## Run, change, rerun, inspect

Three Node flags make the edit-run loop fast on any machine, with no extra packages.

### 1. \`.env\` files with \`--env-file\`

Secrets and per-machine settings live in environment variables (lesson "Process, argv, and env"). For local development you keep them in a \`.env\` file:

\`\`\`text
# .env (never committed)
PORT=3000
DATABASE_URL=postgres://localhost/tasks_dev
SESSION_SECRET=dev-only-secret
\`\`\`

\`node --env-file=.env src/server.js\` loads that file into \`process.env\` before your code runs. Walk through what happens: Node reads each \`KEY=value\` line; a variable that **already exists in the real environment wins** over the file, so \`PORT=4000 node --env-file=.env ...\` still listens on 4000; your code then reads \`process.env.PORT\` as the string \`'3000'\` or \`'4000'\` and parses it. Commit a \`.env.example\` with the keys and fake values, and add \`.env\` to \`.gitignore\`. Code can also call \`process.loadEnvFile('.env')\`.

### 2. \`node --watch\`

\`node --watch src/server.js\` restarts the process whenever a file it imported changes. Put it in the \`dev\` script.

### 3. \`node --inspect\` and the debugger

\`node --inspect src/server.js\` opens a debugging port. Open \`chrome://inspect\` in Chrome (or use VS Code's "Attach"), set a breakpoint, send a request, and the process pauses on that line with every variable visible. \`--inspect-brk\` also pauses on the first line, which you need for scripts that finish too fast to attach to. A \`debugger;\` statement acts as a breakpoint while a debugger is attached.

\`\`\`js
app.post('/orders', (req, res) => {
  const total = req.body.qty * req.body.price;
  debugger; // pauses here under --inspect: hover qty and price
  res.status(201).json({ total });
});
\`\`\`

### Common mistakes

- Committing \`.env\`. Once pushed, treat every secret in it as leaked and rotate it.
- Expecting the \`.env\` value to override a variable already set in the shell or CI.
- Debugging with dozens of \`console.log\` lines when one breakpoint shows every variable at once.
`,
  [
    quiz({
      slug: 'quiz-env-file-precedence',
      prompt: 'Your `.env` has `PORT=3000`. You start the server with `PORT=4000 node --env-file=.env src/server.js`. What is `process.env.PORT`?',
      options: [
        "`'3000'`, because the file is loaded after the shell variables",
        "`'4000'`, because a variable already in the environment wins",
        "`4000`, because --env-file converts numeric values to numbers",
        'Node exits with an error because PORT is defined twice',
      ],
      answer: 1,
      skills: ['crud-validation'],
      hints: ['Think about CI: it sets real environment variables and should not be overridden by a stray file.'],
      explanation:
        'Node only fills in variables that are not already set, so the real environment wins and the value is the string `\'4000\'`. Environment values are always strings; --env-file does no type conversion. This precedence is what lets CI and hosting platforms override a developer\'s file.',
    }),
    quiz({
      slug: 'quiz-inspect-brk',
      prompt: 'A one-off migration script finishes in 200 ms, before you can attach Chrome DevTools to `node --inspect migrate.js`. What do you run instead?',
      options: [
        "`node --watch migrate.js`, so it stays alive",
        "`node --inspect-brk migrate.js`",
        "`node --inspect=0 migrate.js`, which waits for a debugger",
        "`node --trace-warnings migrate.js`, which prints each line",
      ],
      answer: 1,
      hints: ['One flag waits for the debugger before running any of your code.'],
      explanation:
        '`--inspect-brk` starts the inspector and stops on the first line until a debugger attaches, so short scripts can be stepped through. `--watch` restarts on changes but does not wait, `--inspect=0` only picks a random port, and `--trace-warnings` prints stack traces for warnings.',
    }),
    outputEx({
      slug: 'output-env-strings-again',
      prompt: 'The process was started with `--env-file=.env` and this `.env`. Predict what the code prints.\n\n```text\nPORT=3000\nDEBUG=false\nWORKERS=\n```',
      code: code`
        // What --env-file put into process.env for the .env above:
        const env = { PORT: '3000', DEBUG: 'false', WORKERS: '' };
        console.log(typeof env.PORT, env.PORT + 1);
        console.log(env.DEBUG ? 'debug on' : 'debug off');
        console.log(Number(env.WORKERS) || 4);
      `,
      difficulty: 2,
      skills: ['crud-validation'],
      hints: ['Every value is a string, including the empty one.'],
      explanation:
        "`'3000' + 1` concatenates to `'30001'`. The string `'false'` is non-empty, so it is truthy and the code prints 'debug on': parse booleans explicitly. `Number('')` is 0, which is falsy, so the default 4 is used; that is fine here, but `Number(env.WORKERS) || 4` would also turn a deliberate `WORKERS=0` into 4.",
    }),
    branchEx({
      slug: 'debug-order-total',
      prompt: 'A customer reports that the order list shows a total of `"105"` for an order of 2 items at 5 with 5 shipping (expected 15). You can reproduce it locally with `GET /orders`.',
      steps: [
        {
          text: 'The list handler computes `const total = order.price * order.qty + order.shipping;`. The code looks right to you.',
          question: 'What is your next move?',
          options: [
            { text: 'Start with `node --inspect`, set a breakpoint on that line, and call the endpoint', correct: true, result: 'The debugger pauses on the line: `order.price * order.qty` is `10` (a number) and `order.shipping` is `"5"`, a string.' },
            { text: 'Add `console.log` lines to every handler and redeploy to staging', result: 'Twenty minutes later the staging logs print `10 5` for each order, which hides that one of them is a string.' },
            { text: 'Rewrite the list handler from scratch', result: 'The new handler has the same bug, because the stored shipping value is still a string.' },
          ],
        },
        {
          text: 'So `10 + "5"` concatenates to `"105"`. Stepping into the create handler shows `shipping: req.query.shipping`, stored without conversion.',
          question: 'Where should the fix go?',
          options: [
            { text: 'Parse and validate shipping as a number in the create handler, before it is stored', correct: true, result: 'Bad input is rejected at the edge and stored orders hold numbers.' },
            { text: 'Wrap the sum in `Number(...)` in the list handler only', result: 'The list looks right, but the stored data is still wrong and the next report will come from the CSV export.' },
            { text: 'Add a try/catch around the sum', result: 'Nothing throws: string concatenation is not an error, so the catch never runs.' },
          ],
        },
      ],
      resolution: 'The create handler now converts shipping with a strict number check and answers 400 for junk; a test sends `shipping=abc` and expects the 400, and a one-off script fixes the stored strings. One breakpoint showed the type that a page of logs hid.',
      skills: ['debugging'],
      hints: ['See the actual values before changing code.'],
      explanation: 'A breakpoint shows every variable with its type at the moment of the bug, which is faster than guessing with logs. Fix the data where it enters the system, not where the symptom appears.',
    }),
    writtenEx({
      slug: 'explain-env-file',
      title: 'Explain: what goes in .env and git',
      prompt: 'In 2–3 sentences, explain what you keep in `.env`, what you commit instead, and what you must do if a `.env` with a real secret was pushed.',
      starter: '',
      solution:
        'A .env file holds per-machine settings and secrets such as DATABASE_URL and SESSION_SECRET; it stays in .gitignore. The repo gets a .env.example with the same keys and fake values. If a real secret was pushed, rotate it at once (removing the file from history is not enough, because clones may have it).',
      rubric: [
        { id: 'secrets-local', label: 'Says .env holds secrets/per-machine settings and is git-ignored.' },
        { id: 'example-file', label: 'Says a .env.example (keys with fake values) is committed instead.' },
        { id: 'rotate', label: 'Says a pushed secret must be rotated, not just deleted from the repo.' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['secrets-management'],
      hints: ['Who might already have cloned the repository?'],
      explanation:
        'Git history is copied to every clone and fork, so deleting a committed secret does not un-leak it. The safe habit is .env ignored, .env.example committed, and rotation whenever a real value escapes.',
    }),
  ]
);

// ---------- Lesson: node-test ----------

const nodeTestLesson = lesson(
  'node-test',
  'Testing with node --test',
  `
## A test runner that ships with Node

Node 22 includes a test runner. You write tests with \`node:test\` and \`node:assert/strict\`, and \`node --test\` finds and runs them. No package to install.

\`\`\`js
// test/port.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePort } from '../src/port.js';

test('accepts a port in range', () => {
  assert.equal(parsePort('8080'), 8080);
});

test('rejects 0 and 65536', () => {
  assert.throws(() => parsePort('0'), /invalid port/);
  assert.throws(() => parsePort('65536'), /invalid port/);
});
\`\`\`

Walk through it: \`test(name, fn)\` registers one test; the runner calls \`fn\` and marks it failed if it throws or returns a rejected promise. \`assert.equal\` uses \`===\` in strict mode; \`assert.deepEqual\` compares structure; \`assert.throws(fn, /pattern/)\` passes only if \`fn\` throws a matching error; \`await assert.rejects(promise)\` is the async version. Each test checks one behaviour, and its name says which. The second test checks **both edges** of the range: a test that only tries \`'8080'\` would pass for a function that accepts anything.

### Running

- \`node --test\` runs files named \`*.test.js\`, \`*-test.js\`, \`*_test.js\`, \`test-*.js\` and files in a \`test/\` folder (skipping node_modules). Put \`"test": "node --test"\` in scripts.
- \`node --test --watch\` reruns on change.
- \`describe\`/\`it\` group tests; \`beforeEach\`/\`afterEach\` set up and clean up, for example a temp directory from \`fs.mkdtemp\` that \`afterEach\` removes.

### What makes a test catch bugs

A test earns its place when some plausible wrong implementation fails it. Before writing one, ask: "what would a teammate get wrong here?" Off-by-one at a boundary, a missing case, a swallowed error, a mutated input. Then pick inputs that make each of those visible.

### Common mistakes

- An async test without \`await\`: the assertion runs after the test already passed.
- \`assert.throws(parsePort('0'))\`: this calls the function first; pass a function, \`() => parsePort('0')\`.
- Only testing the happy path, so the suite passes for broken code.
`,
  [
    quiz({
      slug: 'quiz-test-discovery',
      prompt: 'You run `node --test` in a project with these files. Which one does it NOT run by default?',
      options: [
        "`src/port.test.js`",
        "`test/unit/store.js`",
        "`src/helpers.spec.js`",
        "`scripts/test-db-reset.js`",
      ],
      answer: 2,
      skills: ['testing'],
      hints: ['The default patterns use "test" in the name or a test folder.'],
      explanation:
        'The default patterns are `*.test.js`, `*-test.js`, `*_test.js`, `test-*.js`, `test.js` and anything under a `test/` directory. `.spec.js` is a Jest/Mocha convention that node --test only runs if you pass the file or a glob explicitly.',
    }),
    quiz({
      slug: 'quiz-async-assert',
      prompt: 'This test passes even though `loadUser(99)` rejects with "not found". Why?\n\n```js\ntest(\'missing user rejects\', () => {\n  assert.rejects(loadUser(99), /not found/);\n});\n```',
      options: [
        'assert.rejects only checks errors thrown synchronously',
        'Nothing awaits or returns the assert.rejects promise',
        'The regular expression must be a string in node:test',
        'node:test retries a failing test once and keeps the pass',
      ],
      answer: 1,
      skills: ['testing', 'async-control-flow'],
      hints: ['What does `assert.rejects` return?'],
      explanation:
        '`assert.rejects` returns a promise that rejects when the check fails. The test function returns undefined, so the runner marks it passed before that promise settles. Write `await assert.rejects(...)` inside an async test, or return the promise.',
    }),
    testEx({
      slug: 'test-parse-port',
      title: 'Write the tests for parsePort',
      subject: 'port.js',
      implementation: code`
        export function parsePort(text) {
          if (!/^\\d+$/.test(text)) throw new Error('invalid port: ' + text);
          const n = Number(text);
          if (n < 1 || n > 65535) throw new Error('invalid port: ' + text);
          return n;
        }
      `,
      bugs: [
        { name: 'accepts port 0', replace: ['n < 1', 'n < 0'] },
        { name: 'accepts 65536', replace: ['n > 65535', 'n > 65536'] },
        { name: 'accepts trailing junk like "80abc"', replace: ['/^\\d+$/', '/^\\d+/'] },
        { name: 'returns the string instead of a number', replace: ['return n;', 'return text;'] },
      ],
      prompt: '`parsePort` turns the `PORT` setting into a number between 1 and 65535 and throws `invalid port: <text>` for anything else. Four plausible regressions have hit code like this. Write a test file that passes against the correct version and fails against each of them.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { parsePort } from './port.js';

        test('returns a number for a valid port', () => {
          assert.equal(parsePort('8080'), 8080);
        });

        test('accepts both edges of the range', () => {
          assert.equal(parsePort('1'), 1);
          assert.equal(parsePort('65535'), 65535);
        });

        test('rejects values just outside the range', () => {
          assert.throws(() => parsePort('0'), /invalid port/);
          assert.throws(() => parsePort('65536'), /invalid port/);
        });

        test('rejects text that only starts with digits', () => {
          assert.throws(() => parsePort('80abc'), /invalid port/);
        });
      `,
      difficulty: 2,
      tier: 'core',
      hints: ['Each bug moves a boundary or a check. Test the value on each side of each boundary.', '`assert.equal` with a number fails if the function returns the string "8080".'],
      explanation:
        'Boundary bugs only show at the boundary: 1 and 65535 must pass, 0 and 65536 must fail, so a test with only 8080 catches none of them. `assert.equal` in strict mode compares with `===`, which is what catches the string return. Naming each test after the behaviour it pins makes the failing one tell you what broke.',
    }),
    testEx({
      slug: 'test-read-json',
      title: 'Test a function that reads files',
      subject: 'read-json.js',
      implementation: code`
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
      bugs: [
        { name: 'hides broken JSON behind the fallback', replace: ["if (err.code === 'ENOENT') return fallback;", 'return fallback;'] },
        { name: 'ignores the fallback for a missing file', replace: ["if (err.code === 'ENOENT') return fallback;", ''] },
        { name: 'returns the raw text', replace: ["return JSON.parse(await readFile(file, 'utf8'));", "return await readFile(file, 'utf8');"] },
      ],
      prompt: '`readJson(file, fallback)` returns the parsed JSON in `file`, returns `fallback` when the file does not exist, and rejects for anything else (such as broken JSON). Write tests against real files: create a temp directory with `mkdtemp(join(tmpdir(), "bf-"))` from `node:fs/promises`, `node:os` and `node:path`, and remove it afterwards with `rm(dir, { recursive: true, force: true })`.',
      solution: code`
        import { test, afterEach } from 'node:test';
        import assert from 'node:assert/strict';
        import { mkdtemp, writeFile, rm } from 'node:fs/promises';
        import { tmpdir } from 'node:os';
        import { join } from 'node:path';
        import { readJson } from './read-json.js';

        const dirs = [];
        async function tempDir() {
          const dir = await mkdtemp(join(tmpdir(), 'bf-'));
          dirs.push(dir);
          return dir;
        }
        afterEach(async () => {
          for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
        });

        test('parses the file', async () => {
          const dir = await tempDir();
          await writeFile(join(dir, 'a.json'), '{"todos":[1,2]}');
          assert.deepEqual(await readJson(join(dir, 'a.json'), null), { todos: [1, 2] });
        });

        test('returns the fallback when the file is missing', async () => {
          const dir = await tempDir();
          assert.deepEqual(await readJson(join(dir, 'missing.json'), []), []);
        });

        test('rejects broken JSON instead of hiding it', async () => {
          const dir = await tempDir();
          await writeFile(join(dir, 'bad.json'), '{"todos": [');
          await assert.rejects(readJson(join(dir, 'bad.json'), []), SyntaxError);
        });
      `,
      difficulty: 2,
      tier: 'core',
      perTestMs: 4000,
      hints: ['Three behaviours, three tests: present, missing, broken.', 'Remember to `await assert.rejects(...)`.'],
      explanation:
        'Testing file code against real temporary files is cheap and catches what mocks miss, as long as each test makes its own directory and cleanup always runs. The broken-JSON test is the important one: a catch-all `return fallback` silently replaces a corrupted store with an empty one, and only a test that writes broken JSON notices.',
    }),
    writtenEx({
      slug: 'explain-good-test',
      title: 'Explain: what makes a test useful',
      prompt: 'In 2–3 sentences, explain why `test("parsePort works", () => assert.equal(parsePort("8080"), 8080))` is a weak test, and how you choose inputs for a stronger one.',
      starter: '',
      solution:
        'It only checks one value in the middle of the range, so off-by-one bugs at 0, 1, 65535 or 65536 and junk like "80abc" all still pass. A strong test picks inputs where plausible wrong implementations behave differently: both sides of each boundary, malformed input, and the exact return type.',
      rubric: [
        { id: 'happy-path-only', label: 'Says one middle value passes for many wrong implementations.' },
        { id: 'boundaries', label: 'Names boundary values on both sides as the inputs to add.' },
        { id: 'bug-driven', label: 'Says inputs are chosen by asking which plausible bugs they would expose (junk input, wrong type).' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['testing'],
      hints: ['Which of the four parsePort bugs would this test catch?'],
      explanation:
        'A test is only as good as the wrong implementations it rejects. Thinking in "which bug would this catch?" is the habit that the mutation testing in the task-api project (step 9) measures.',
    }),
  ]
);

// ---------- Lesson: git-basics ----------

const gitLesson = lesson(
  'git-basics',
  'Git basics: the model behind the commands',
  `
## Three places your code lives

Git commands make sense once you know where they move changes:

1. **Working tree**: the files on disk you edit.
2. **Staging area** (the index): the snapshot you are preparing. \`git add file\` copies the file's current content here.
3. **Repository**: commits. \`git commit\` saves the staged snapshot as a new commit whose parent is the current one.

\`\`\`text
$ git status                # what differs between the three places
$ git diff                  # working tree vs staging area (unstaged edits)
$ git diff --staged         # staging area vs last commit (what you are about to commit)
$ git add src/store.js      # stage this file's current content
$ git commit -m "Write the store atomically"
$ git log --oneline -3      # the last three commits
\`\`\`

Walk through a day: you edit \`store.js\` and \`server.js\`; \`git status\` lists both as modified. You \`git add store.js\` only; now \`git diff --staged\` shows the store change, \`git diff\` shows the server change, and \`git commit\` records just the store. Small commits with one purpose are easier to review and to revert.

### Branches are pointers

A branch is a name pointing at a commit. \`git switch -c fix-login\` makes a new pointer at the current commit; committing moves only that pointer. Merging joins two lines of history; when both changed the same lines, git stops with **conflict markers** (\`<<<<<<<\`, \`=======\`, \`>>>>>>>\`) for you to resolve, stage and commit. \`git pull\` is \`git fetch\` (download) plus a merge (or rebase) into your branch.

### .gitignore

\`node_modules/\`, \`.env\`, build output and logs go in \`.gitignore\`. Ignoring only affects **untracked** files: a file that was already committed stays tracked until \`git rm --cached <file>\`.

### Common mistakes

- \`git add .\` with a \`.env\` that is not ignored yet.
- One giant commit, "stuff", mixing a refactor with a bug fix.
- Resolving a conflict by deleting the other side's change without reading it.

You practise all of this on a real repository in the [ship-it project](/projects/ship-it): commit hygiene, a merge conflict, a rebase and the reflog (steps 1–4).
`,
  [
    quiz({
      slug: 'quiz-staging-area',
      prompt: 'You edited `store.js` and `server.js`, then ran `git add store.js`. What does `git diff --staged` show?',
      options: [
        "The changes in both files",
        "Only the store.js changes that the next commit will record",
        "Only the server.js changes, because those are not staged yet",
        "Nothing: --staged only lists file names",
      ],
      answer: 1,
      skills: ['version-control'],
      hints: ['--staged compares the staging area with the last commit.'],
      explanation:
        '`git diff --staged` compares the staging area with HEAD, so it shows exactly what `git commit` would record: the store.js change. Plain `git diff` compares the working tree with the staging area and would show the server.js edit.',
    }),
    quiz({
      slug: 'quiz-gitignore-tracked',
      prompt: '`.env` was committed last week. Today you add `.env` to `.gitignore`, edit `.env`, and run `git status`. What do you see?',
      options: [
        '.env does not appear, because it now matches .gitignore',
        '.env shows as modified, because it is still tracked',
        '.env shows as deleted, because ignoring removes it from the repo',
        'git refuses to run until .env is removed from the folder',
      ],
      answer: 1,
      skills: ['version-control', 'secrets-management'],
      hints: ['.gitignore is about files git is not tracking yet.'],
      explanation:
        'Ignore rules apply to untracked files only. A committed file stays tracked, so its edits still show. Run `git rm --cached .env` and commit to stop tracking it, and rotate any secret it held, because it is still in history.',
    }),
    matchEx({
      slug: 'match-git-commands',
      prompt: 'Match each situation with the command you would run.',
      pairs: [
        ['See which files changed and which are staged', '`git status`'],
        ['Review exactly what the next commit will record', '`git diff --staged`'],
        ['Start work on a fix without touching main', '`git switch -c fix-login`'],
        ['Download teammates\' commits and merge them into your branch', '`git pull`'],
        ['Throw away unstaged edits to one file', '`git restore src/app.js`'],
        ['Stop tracking a committed file but keep it on disk', '`git rm --cached .env`'],
      ],
      difficulty: 2,
      skills: ['version-control'],
      hints: ['Two of these only read; four change something.'],
      explanation:
        'These six cover most daily git. `git restore` discards working-tree edits (it cannot be undone, so read the diff first). `git rm --cached` removes a file from the index while leaving it on disk, which is how you stop tracking something that should have been ignored.',
    }),
    branchEx({
      slug: 'branch-pushed-secret',
      prompt: 'You pushed a commit to the shared repository five minutes ago. A teammate points out that it contains `.env` with the production `STRIPE_KEY`.',
      steps: [
        {
          text: 'The commit is on main and CI has already pulled it.',
          question: 'What do you do first?',
          options: [
            { text: 'Revoke the key in the Stripe dashboard and issue a new one', correct: true, result: 'The leaked key stops working within a minute. Production is updated with the new key from the secrets store.' },
            { text: 'Delete .env, commit "remove secret" and push', result: 'The key is still in the previous commit, and anyone who fetched has it. It also still works.' },
            { text: 'Force-push main to drop the commit', result: 'CI and two teammates already fetched it, and the key still works for whoever has a copy.' },
          ],
        },
        {
          text: 'The old key is revoked. The file is still tracked.',
          question: 'What prevents a repeat?',
          options: [
            { text: 'Add .env to .gitignore, `git rm --cached .env`, commit a .env.example', correct: true, result: 'The file stays on your disk, git stops tracking it, and new clones get the example file.' },
            { text: 'Add .env to .gitignore only', result: 'The file is still tracked, so the next edit shows up in `git status` again and can be committed.' },
            { text: 'Ask everyone to be more careful with `git add .`', result: 'Next month someone else does the same thing.' },
          ],
        },
      ],
      resolution: 'Rotate first, then fix the repo: a secret that reached a shared remote is compromised no matter how quickly the commit is removed. Ignoring plus `git rm --cached` plus an example file stops the repeat.',
      skills: ['version-control', 'secrets-management'],
      hints: ['Who can already use the key, right now?'],
      explanation: 'Removing a secret from git history does not revoke it. The order matters: make the leaked value useless, then clean up the repository and the habit that caused it.',
    }),
    writtenEx({
      slug: 'explain-staging',
      title: 'Explain: why git has a staging area',
      prompt: 'In 2–3 sentences, explain what the staging area is for, using a day where you changed two unrelated things.',
      starter: '',
      solution:
        'The staging area holds the snapshot the next commit will record, separate from the files on disk. If I fixed a bug in store.js and also tweaked logging in server.js, I can stage only store.js, check it with git diff --staged, and commit the fix alone, then commit the logging change separately.',
      rubric: [
        { id: 'snapshot', label: 'Says the staging area is the snapshot the next commit records, separate from the working tree.' },
        { id: 'split-commits', label: 'Uses it to split unrelated changes into separate, focused commits.' },
        { id: 'review', label: 'Mentions checking the staged change (git diff --staged) before committing.' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['version-control'],
      hints: ['What would one commit with both changes make harder later?'],
      explanation:
        'Focused commits make review, revert and bisect work: if the logging change breaks something, you can revert it without losing the bug fix. The staging area is the tool that lets you build those commits from a messy working tree.',
    }),
  ]
);

export default module_('workbench', 'The Workbench', [npmLesson, devLoopLesson, nodeTestLesson, gitLesson]);
