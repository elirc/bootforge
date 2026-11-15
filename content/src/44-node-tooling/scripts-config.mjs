import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, rcode } from './_kit.mjs';

const C = 'node-tooling/scripts-config';

// ---------------------------------------------------------------- Lesson 1

const npmScripts = lesson('npm-scripts', 'npm Scripts and Lifecycle Hooks', `
## The project's command menu

The \`scripts\` field turns long commands into short names that work the same for everyone:

\`\`\`json
"scripts": {
  "clean": "rimraf dist",
  "prebuild": "npm run clean",
  "build": "tsc -p .",
  "postbuild": "node scripts/copy-assets.js",
  "test": "node --test",
  "lint": "eslint src"
}
\`\`\`

### Worked example: what \`npm run build\` does

1. npm looks up \`build\`. If it does not exist, it fails with *Missing script: "build"*.
2. It runs \`prebuild\` first if it exists. Here that runs \`npm run clean\`, which itself runs \`rimraf dist\`.
3. It runs \`build\` (\`tsc -p .\`).
4. It runs \`postbuild\` if it exists.
5. If any step exits with a non-zero code, npm stops and exits with that code. CI then marks the job as failed.

Two details make scripts portable:

- **\`node_modules/.bin\` is on the PATH.** While a script runs, npm prepends the \`.bin\` folder of the project and of every parent folder. That is why \`eslint\` works in a script even though it is not installed globally.
- **Arguments go after \`--\`.** \`npm test -- --watch\` runs \`node --test --watch\`. Flags before \`--\` are read by npm itself.

\`test\`, \`start\`, \`stop\`, and \`restart\` have shortcuts: \`npm test\` instead of \`npm run test\`.

### Lifecycle scripts

Some names run automatically on npm events. \`prepare\` runs after \`npm install\` and before packing. \`prepublishOnly\` runs before \`npm publish\`. \`postinstall\` runs after a package is installed, including **inside your users' installs**, which is why many teams disable install scripts for security.

### Common mistakes

- Writing shell-specific syntax: \`NODE_ENV=production node app.js\` and \`rm -rf\` fail on Windows \`cmd\`. Use tools like \`cross-env\` and \`rimraf\`, or a small Node script.
- Forgetting \`--\` and wondering why npm swallowed your flag.
- Long \`&&\` chains that hide which step failed. Split them into named scripts.
`, [
  quiz({
    slug: 'quiz-pre-post',
    prompt: '`scripts` contains `prebuild`, `build`, and `postbuild`. You run `npm run build` and `build` exits with code 1. What runs?',
    options: ['`prebuild`, then `build`; `postbuild` is skipped', 'Only `build`', 'All three, then npm reports the failure', '`build`, then `postbuild`'],
    answer: 0,
    hints: ['npm stops at the first failing step.'],
    explanation: 'The pre script runs first, then the script itself. A non-zero exit stops the chain, so the post script never runs and npm exits with the same code.',
  }),
  flashcard({
    slug: 'card-bin-path',
    front: 'Why can a script call `eslint` when typing `eslint` in your terminal says "command not found"?',
    back: 'While running a script, npm adds `node_modules/.bin` (of the project and its parent folders) to the front of `PATH`. Your terminal does not. Use `npx eslint` there.',
    explanation: 'Local tools are versioned with the project, so everyone runs the same eslint without a global install.',
  }),
  stepsEx({
    slug: 'worked-test-args',
    title: 'Following npm test -- --watch',
    prompt: 'Scripts: `{ "pretest": "npm run lint", "lint": "eslint src", "test": "node --test" }`. You run `npm test -- --watch`.',
    steps: [
      { text: '`npm test` is a shortcut for `npm run test`. Before running `test`, npm checks for a `pretest` script.',
        question: 'What runs first?', options: ['`node --test --watch`, as the script says', '`npm run lint`, which runs `eslint src`', '`eslint src --watch`'], answer: 1 },
      { text: '`pretest` runs `npm run lint`, so `eslint src` runs first. If it fails, the tests never start.',
        question: 'Which command does the `test` script finally run?', options: ['`node --test`', '`node --test --watch`', '`node --test -- --watch`'], answer: 1 },
      { text: 'Everything after `--` is appended to the script\'s command, so `test` runs `node --test --watch`. Note that the extra argument is **not** passed to `pretest`.',
        question: 'What would `npm test --watch` (no `--`) do?', options: ['The same thing', 'npm treats `--watch` as its own config flag, so `node --test` runs without it', 'It fails with an error'], answer: 1 },
      { text: 'Without `--`, npm reads `--watch` as one of its own settings, and the test runner never sees it. The `--` separator is how you say "the rest is for the script".' },
    ],
    hints: ['Look for pre/post scripts first, then think about where arguments go.'],
    explanation: 'Pre scripts are a simple way to enforce order (lint before test). The `--` separator is the boundary between npm\'s flags and the script\'s, and arguments only reach the main script.',
  }),
  drill({
    slug: 'script-plan', title: 'Plan a script run', difficulty: 1,
    prompt: 'Export `scriptPlan(scripts, name)` returning the script names npm runs for `npm run NAME`, in order: `preNAME` (if present), `NAME`, `postNAME` (if present). Return `null` if `NAME` is not defined.',
    fn: 'scriptPlan', params: 'scripts, name',
    sol: code`
      export function scriptPlan(scripts, name) {
        if (!Object.hasOwn(scripts, name)) return null;
        return ['pre' + name, name, 'post' + name].filter((s) => Object.hasOwn(scripts, s));
      }`,
    cases: [
      [[{ prebuild: 'npm run clean', build: 'tsc', postbuild: 'node copy.js' }, 'build'], ['prebuild', 'build', 'postbuild']],
      [[{ test: 'node --test', posttest: 'echo ok' }, 'test'], ['test', 'posttest']],
      [[{ lint: 'eslint .' }, 'lint'], ['lint']],
      [[{ pretest: 'npm run lint' }, 'test'], null],
      [[{}, 'constructor'], null],
    ],
    hints: ['Build the three candidate names and keep those that exist.'],
    why: 'Pre and post hooks are found purely by name, which is simple and also a trap: a script called `prettier` would be run before a script called `ttier`. The last case shows why `Object.hasOwn` matters: `"constructor" in {}` is true.',
    skills: ['npm-scripts'],
  }),
  drill({
    slug: 'parse-npm-args', title: 'Parse an npm command line',
    prompt: [
      'Export `parseNpmArgs(argv)` (the words after `npm`). Return `{ script, args }` or `null`:',
      '- `run NAME ...` or `run-script NAME ...` runs `NAME`; `test`, `start`, `stop`, `restart` run themselves;',
      '- anything else, or `run` with no name, returns `null`;',
      '- before a `--`, words starting with `-` are npm flags and are dropped; other words are passed to the script;',
      '- everything after the first `--` is passed as-is.',
    ].join('\n'),
    fn: 'parseNpmArgs', params: 'argv',
    sol: code`
      export function parseNpmArgs(argv) {
        const [cmd, ...rest] = argv;
        let script, tail;
        if (cmd === 'run' || cmd === 'run-script') { script = rest[0]; tail = rest.slice(1); }
        else if (['test', 'start', 'stop', 'restart'].includes(cmd)) { script = cmd; tail = rest; }
        if (!script) return null;
        const args = [];
        let i = 0;
        for (; i < tail.length && tail[i] !== '--'; i++) if (!tail[i].startsWith('-')) args.push(tail[i]);
        return { script, args: [...args, ...tail.slice(i + 1)] };
      }`,
    cases: [
      [[['run', 'build']], { script: 'build', args: [] }],
      [[['test', '--', '--watch']], { script: 'test', args: ['--watch'] }],
      [[['run-script', 'lint', '--silent', 'src', '--', '--fix', '--', 'x']], { script: 'lint', args: ['src', '--fix', '--', 'x'] }],
      [[['start', '--port']], { script: 'start', args: [] }],
      [[['install', 'zod']], null],
      [[['run']], null],
    ],
    hints: ['Find the script name first, then walk the remaining words until `--`.', 'Only the first `--` is special.'],
    why: 'This is why `npm test -- --watch` works and `npm test --watch` does not: before `--`, npm owns the flags. Positional words are passed through, and after the separator everything is forwarded untouched, even another `--`.',
    skills: ['npm-scripts'],
  }),
  drill({
    slug: 'bin-dirs', title: 'Where scripts find commands',
    prompt: 'Export `scriptPathDirs(dir)`. `dir` is an absolute POSIX-style path like `"/home/ada/app/packages/web"`. Return the `node_modules/.bin` folders npm puts on `PATH` for scripts run there: one for `dir` and for each parent, nearest first, ending with `"/node_modules/.bin"`.',
    fn: 'scriptPathDirs', params: 'dir',
    sol: code`
      export function scriptPathDirs(dir) {
        const parts = dir.split('/').filter(Boolean);
        const out = [];
        for (let i = parts.length; i >= 0; i--) {
          out.push('/' + parts.slice(0, i).map((p) => p + '/').join('') + 'node_modules/.bin');
        }
        return out;
      }`,
    cases: [
      [['/home/ada/app'], ['/home/ada/app/node_modules/.bin', '/home/ada/node_modules/.bin', '/home/node_modules/.bin', '/node_modules/.bin']],
      [['/repo/packages/web/'], ['/repo/packages/web/node_modules/.bin', '/repo/packages/node_modules/.bin', '/repo/node_modules/.bin', '/node_modules/.bin']],
      [['/'], ['/node_modules/.bin']],
    ],
    hints: ['Split on `/` and drop empty parts.', 'Loop from the full path down to zero parts.'],
    why: 'Adding every ancestor\'s `.bin` is what lets a package inside a monorepo use tools installed once at the repository root. Nearest first means a package can still override a tool version locally.',
    skills: ['npm-scripts', 'monorepos'],
  }),
  drill({
    slug: 'package-env', title: 'npm_package_* variables',
    prompt: [
      'While a script runs, npm exposes parts of `package.json` as environment variables. Export `npmPackageEnv(pkg)` returning:',
      '- `npm_package_name` and `npm_package_version` (when present);',
      '- `npm_package_config_KEY` for each key of `pkg.config`;',
      '- `npm_package_engines_KEY` for each key of `pkg.engines`.',
      'In variable names, replace every character outside `A-Z a-z 0-9 _` with `_`. All values are strings.',
    ].join('\n'),
    fn: 'npmPackageEnv', params: 'pkg',
    sol: code`
      export function npmPackageEnv(pkg) {
        const env = {};
        const clean = (k) => k.replace(/[^A-Za-z0-9_]/g, '_');
        if (pkg.name !== undefined) env.npm_package_name = String(pkg.name);
        if (pkg.version !== undefined) env.npm_package_version = String(pkg.version);
        for (const [k, v] of Object.entries(pkg.config ?? {})) env['npm_package_config_' + clean(k)] = String(v);
        for (const [k, v] of Object.entries(pkg.engines ?? {})) env['npm_package_engines_' + clean(k)] = String(v);
        return env;
      }`,
    cases: [
      [[{ name: 'api', version: '1.2.0', config: { port: 8080, 'log-level': 'info' } }], { npm_package_name: 'api', npm_package_version: '1.2.0', npm_package_config_port: '8080', npm_package_config_log_level: 'info' }],
      [[{ name: '@acme/web', engines: { node: '>=20' } }], { npm_package_name: '@acme/web', npm_package_engines_node: '>=20' }],
      [[{}], {}],
    ],
    hints: ['Build the object field by field; `String(v)` makes numbers into strings.', "Write a small `key(s)` helper that replaces every character outside `[A-Za-z0-9_]` with `_`, and use it for each config and engines key. Skip name and version when they are missing."],
    why: 'Environment variables are always strings, so the number `8080` arrives as `"8080"`. The `config` field gives scripts overridable defaults: a script can read `process.env.npm_package_config_port` instead of hard-coding a port.',
    skills: ['npm-scripts'],
  }),
  drill({
    slug: 'portable-script', title: 'Make a script cross-platform',
    prompt: [
      'Export `portableScript(cmd)`. Split `cmd` on `&&` (trim each part) and rewrite each part:',
      '- if it starts with one or more `NAME=value` assignments (NAME is uppercase letters, digits, `_`), prefix it with `cross-env `;',
      '- if it starts with `rm -rf `, replace that with `rimraf `.',
      'Join the parts back with ` && `.',
    ].join('\n'),
    fn: 'portableScript', params: 'cmd',
    sol: code`
      export function portableScript(cmd) {
        return cmd.split('&&').map((part) => {
          const p = part.trim();
          if (/^[A-Z0-9_]+=\\S*\\s/.test(p)) return 'cross-env ' + p;
          if (p.startsWith('rm -rf ')) return 'rimraf ' + p.slice('rm -rf '.length);
          return p;
        }).join(' && ');
      }`,
    cases: [
      [['NODE_ENV=production webpack'], 'cross-env NODE_ENV=production webpack'],
      [['rm -rf dist && tsc'], 'rimraf dist && tsc'],
      [['rm -rf build&&NODE_ENV=test DEBUG=app:* node --test'], 'rimraf build && cross-env NODE_ENV=test DEBUG=app:* node --test'],
      [['eslint src && node --test'], 'eslint src && node --test'],
      [['node -e "x=1"'], 'node -e "x=1"'],
    ],
    hints: ['A regex like `/^[A-Z0-9_]+=\\S*\\s/` detects a leading assignment.', 'Handle each `&&` part on its own.'],
    why: '`VAR=value cmd` is POSIX shell syntax, and Windows `cmd.exe` runs npm scripts by default, so the script breaks there. `cross-env` sets variables portably, and `rimraf` replaces `rm -rf`. Checking only the start of each part avoids rewriting an `=` that appears in an argument, as in the last case.',
    skills: ['npm-scripts'],
  }),
  parsonsEx({
    slug: 'parsons-run-plan', title: 'Run pre, main, post',
    prompt: 'Arrange the lines so `runPhases(scripts, name, exec)` runs the pre, main, and post scripts, stopping at the first failure and returning its exit code.',
    lines: [
      'function runPhases(scripts, name, exec) {',
      '  const phases = ["pre" + name, name, "post" + name];',
      '  for (const phase of phases.filter((p) => p in scripts)) {',
      '    const code = exec(scripts[phase]);',
      '    if (code !== 0) return code;',
      '  }',
      '  return 0;',
      '}',
    ],
    distractors: ['    if (code !== 0) continue;'],
    hints: ['A failing step must stop the chain.'],
    explanation: 'The phases are filtered to those that exist and run in order. Returning the first non-zero code stops the chain, exactly as npm does, and only a full run returns 0. The distractor would keep going after a failure, so `postbuild` could deploy a broken build.',
    skills: ['npm-scripts'],
  }),
  spotEx({
    slug: 'spot-windows-env', title: 'Works on Mac, fails on Windows',
    prompt: 'On Windows, `npm run build` fails with `\'NODE_ENV\' is not recognized as an internal or external command`. On macOS it works. Click the line that causes it.',
    code: code`
      {
        "scripts": {
          "clean": "rimraf dist",
          "prebuild": "npm run clean",
          "build": "NODE_ENV=production node scripts/build.js",
          "test": "node --test"
        },
        "devDependencies": { "rimraf": "^5.0.0" }
      }`,
    bugLines: [5],
    hints: ['Which syntax belongs to POSIX shells only?'],
    explanation: 'The inline `NODE_ENV=production` assignment is POSIX shell syntax. Windows runs scripts with `cmd.exe`, which tries to run a program called `NODE_ENV`. Use `cross-env NODE_ENV=production node scripts/build.js`, or set the value inside the build script. Line 3 is fine because `rimraf` is a cross-platform Node tool.',
    skills: ['debugging', 'npm-scripts'],
  }),
  fillEx({
    slug: 'fill-scripts', title: 'Script names and arguments',
    prompt: 'Fill in the blanks so linting runs automatically before the tests, and `--watch` reaches the test runner.',
    template: '"scripts": {\n  "lint": "eslint src",\n  "___": "npm run lint",\n  "test": "node --test"\n}\n\n$ npm test ___ --watch',
    blanks: [['pretest'], ['--']],
    hints: ['A hook runs before a script when it has the same name plus a prefix.'],
    explanation: '`pretest` runs before `test` automatically. The `--` separator tells npm that `--watch` belongs to the script, so the runner gets `node --test --watch`.',
  }),
  tested({
    slug: 'run-script', title: 'Challenge: an npm run simulator', difficulty: 3,
    prompt: [
      'Export `runScript(scripts, name, exec)`. `exec(command)` runs a shell command and returns its exit code. Return `{ code, ran }` where `ran` lists every command passed to `exec`, in order.',
      '- Running a script runs `preNAME` (if present), `NAME`, then `postNAME` (if present). Pre and post scripts do not get their own hooks.',
      '- Each script body is split on `&&`; parts are trimmed and run in order.',
      '- A part of the form `npm run OTHER` runs that script recursively (with its own hooks) instead of calling `exec`.',
      '- Stop everything at the first non-zero code and return it; otherwise `code` is 0.',
      '- If a script is missing, throw `Error(\'Missing script: "NAME"\')`. If a script runs itself again (directly or indirectly), throw `Error("Script cycle: a -> b -> a")` listing the chain.',
    ].join('\n'),
    fn: 'runScript', params: 'scripts, name, exec',
    sol: code`
      export function runScript(scripts, name, exec) {
        const ran = [];
        const run = (script, stack) => {
          if (!Object.hasOwn(scripts, script)) throw new Error('Missing script: "' + script + '"');
          if (stack.includes(script)) throw new Error('Script cycle: ' + [...stack, script].join(' -> '));
          const next = [...stack, script];
          const phases = ['pre' + script, script, 'post' + script].filter((s) => s === script || Object.hasOwn(scripts, s));
          for (const phase of phases) {
            for (const part of scripts[phase].split('&&').map((p) => p.trim())) {
              const m = /^npm run (\\S+)$/.exec(part);
              let code;
              if (m) code = run(m[1], next);
              else { ran.push(part); code = exec(part); }
              if (code !== 0) return code;
            }
          }
          return 0;
        };
        const code = run(name, []);
        return { code, ran };
      }`,
    tests: [
      ['hooks and nested scripts run in order', `const scripts = { prebuild: 'npm run clean', build: 'tsc && npm run bundle', postbuild: 'echo done', clean: 'rimraf dist', bundle: 'esbuild src/index.ts', prebundle: 'node gen.js' };
assert.deepStrictEqual(mod.runScript(scripts, 'build', () => 0), { code: 0, ran: ['rimraf dist', 'tsc', 'node gen.js', 'esbuild src/index.ts', 'echo done'] });`],
      ['stops at the first failure', `const scripts = { prebuild: 'npm run clean', build: 'tsc && npm run bundle', postbuild: 'echo done', clean: 'rimraf dist', bundle: 'esbuild src/index.ts' };
assert.deepStrictEqual(mod.runScript(scripts, 'build', (c) => (c === 'tsc' ? 2 : 0)), { code: 2, ran: ['rimraf dist', 'tsc'] });
assert.deepStrictEqual(mod.runScript(scripts, 'build', (c) => (c === 'rimraf dist' ? 1 : 0)), { code: 1, ran: ['rimraf dist'] });`],
      ['missing scripts throw', `assert.throws(() => mod.runScript({}, 'build', () => 0), /Missing script: "build"/); assert.throws(() => mod.runScript({ ci: 'npm run lint && npm run test', lint: 'eslint .' }, 'ci', () => 0), /Missing script: "test"/);`],
      ['cycles are detected', `assert.throws(() => mod.runScript({ a: 'npm run b', b: 'lint && npm run a' }, 'a', () => 0), /Script cycle: a -> b -> a/); assert.throws(() => mod.runScript({ prebuild: 'npm run build', build: 'tsc' }, 'build', () => 0), /Script cycle: build -> build/);`],
      ['running a script twice in sequence is not a cycle', `const r = mod.runScript({ ci: 'npm run lint && npm run lint', lint: 'eslint .' }, 'ci', () => 0); assert.deepStrictEqual(r.ran, ['eslint .', 'eslint .']);`],
    ],
    hints: ['Write a recursive `run(script, stack)` that returns an exit code.', 'Pass a new array (`[...stack, script]`) down so siblings do not see each other on the stack.', 'Propagate a non-zero code straight up: `if (code !== 0) return code`.'],
    why: 'This is the real control flow of `npm run`: hooks by name, `&&` short-circuiting, nested `npm run` calls, and exit codes that bubble up to CI. Tracking the current call chain (not every script ever run) is what separates a genuine cycle from a script that is legitimately run twice.',
    skills: ['npm-scripts', 'recursion'],
  }),
  tested({
    slug: 'lifecycle-run', title: 'Lifecycle hooks for install, pack, and publish',
    prompt: [
      'npm runs some scripts automatically. Export `lifecycleRun(command, scripts, exec)` that runs the hooks for `command` in this order, skipping any that are not defined:',
      '- `install`: `preinstall`, `install`, `postinstall`, `prepublish`, `preprepare`, `prepare`, `postprepare`',
      '- `pack`: `prepack`, `prepare`, `postpack`',
      '- `publish`: `prepublishOnly`, `prepack`, `prepare`, `postpack`, `publish`, `postpublish`',
      '`exec(body)` returns an exit code. Return `{ code, ran }` where `ran` lists the hook **names** run. Stop at the first non-zero code. Throw `Error("Unknown lifecycle command: X")` for any other command.',
    ].join('\n'),
    fn: 'lifecycleRun', params: 'command, scripts, exec',
    sol: code`
      const EVENTS = {
        install: ['preinstall', 'install', 'postinstall', 'prepublish', 'preprepare', 'prepare', 'postprepare'],
        pack: ['prepack', 'prepare', 'postpack'],
        publish: ['prepublishOnly', 'prepack', 'prepare', 'postpack', 'publish', 'postpublish'],
      };
      export function lifecycleRun(command, scripts, exec) {
        if (!Object.hasOwn(EVENTS, command)) throw new Error('Unknown lifecycle command: ' + command);
        const ran = [];
        for (const hook of EVENTS[command]) {
          if (!Object.hasOwn(scripts, hook)) continue;
          ran.push(hook);
          const code = exec(scripts[hook]);
          if (code !== 0) return { code, ran };
        }
        return { code: 0, ran };
      }`,
    tests: [
      ['publish runs its hooks in order', `const scripts = { prepare: 'tsc', prepublishOnly: 'npm test', postpublish: 'echo published', build: 'tsc' };
assert.deepStrictEqual(mod.lifecycleRun('publish', scripts, () => 0), { code: 0, ran: ['prepublishOnly', 'prepare', 'postpublish'] });`],
      ['install includes prepare', `assert.deepStrictEqual(mod.lifecycleRun('install', { postinstall: 'node setup.js', prepare: 'husky' }, () => 0).ran, ['postinstall', 'prepare']);`],
      ['a failing test blocks the publish', `const seen = []; const r = mod.lifecycleRun('publish', { prepublishOnly: 'npm test', prepare: 'tsc', publish: 'x' }, (body) => { seen.push(body); return body === 'npm test' ? 1 : 0; });
assert.deepStrictEqual(r, { code: 1, ran: ['prepublishOnly'] }); assert.deepStrictEqual(seen, ['npm test']);`],
      ['unknown commands throw', `assert.throws(() => mod.lifecycleRun('deploy', {}, () => 0), /Unknown lifecycle command: deploy/); assert.throws(() => mod.lifecycleRun('toString', {}, () => 0), /Unknown lifecycle command/);`],
    ],
    hints: ['A lookup table from command to hook list keeps the logic tiny.', 'Record the hook name before calling `exec`, so a failing hook still appears in `ran`.'],
    why: 'Lifecycle hooks are the same "run in order, stop on failure" idea as the challenge, but triggered by npm events instead of your own script names. `prepublishOnly` is a common safety net: if the tests fail, the publish never happens. `postinstall` is also the hook attackers abuse, because it runs on every machine that installs the package.',
    skills: ['npm-scripts'],
    reviewOf: `${C}/npm-scripts/run-script`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const envConfig = lesson('env-config', 'Loading and Validating Env Config', `
## Configuration lives outside the code

Ports, database URLs, and API keys change between your laptop, CI, and production, so they come from **environment variables**. During development a \`.env\` file fills them in:

\`\`\`text
# .env (never committed)
PORT=3000
DATABASE_URL="postgres://localhost/app_dev"
API_KEY=sk_test_123   # test key
GREETING="Hello\\nWorld"
\`\`\`

Node core showed you how to read single variables. This lesson builds the **loader** around them: parsing the file, layering several files, expanding references, and validating everything at startup.

### Worked example: parsing a .env file

A dotenv parser reads line by line:

1. Skip blank lines and lines starting with \`#\`.
2. Allow an optional \`export \` prefix, so the same file can be \`source\`d by a shell.
3. Split at the **first** \`=\`: the key is on the left, the value on the right. \`URL=a=b\` has the value \`a=b\`.
4. Quoted values keep their spaces and \`#\` characters. Double quotes also turn \`\\n\` into a newline; single quotes are literal.
5. In an unquoted value, a \` #\` starts a comment, so \`sk_test_123   # test key\` becomes \`sk_test_123\`.

Then the loader applies **precedence**: by default a variable already set in the real environment wins over the file, so a deploy platform can override anything.

Finally, **validate once at startup**: convert types, apply defaults, and report every problem together. Remember that every env value is a string: \`"false"\` is truthy, and \`"3000" + 1\` is \`"30001"\`.

### Common mistakes

- Committing \`.env\`. Commit a \`.env.example\` with the keys and fake values instead.
- Reading \`process.env.X\` all over the code. Validate into one typed config object.
- \`Boolean(process.env.DEBUG)\`: true for \`"false"\` and \`"0"\`.
- Letting the \`.env\` file override real environment variables in production.
`, [
  quiz({
    slug: 'quiz-precedence',
    prompt: 'Your `.env` has `PORT=3000`, and the hosting platform sets `PORT=8080` in the real environment. With default dotenv behavior, what does the app see?',
    options: ['8080', '3000', 'undefined', '"3000,8080"'],
    answer: 0,
    hints: ['dotenv does not override variables that are already set.'],
    explanation: 'By default, a `.env` loader only fills in variables that are missing. The platform\'s value wins, which is what lets the same code run with different settings in each environment.',
  }),
  outputEx({
    slug: 'out-env-strings',
    prompt: 'Environment values are always strings. Predict the output.',
    code: code`
      const env = { PORT: '3000', DEBUG: 'false', RETRIES: '' };
      console.log(env.PORT + 1);
      console.log(Boolean(env.DEBUG));
      console.log(Number(env.RETRIES));
      console.log(env.DEBUG === 'true');`,
    hints: ['A non-empty string is truthy, and `Number("")` is a surprise too.'],
    explanation: '`"3000" + 1` concatenates to `30001`. `"false"` is a non-empty string, so `Boolean` gives `true`. `Number("")` is `0`, not `NaN`, so an empty variable silently becomes zero. Only an explicit comparison like `=== "true"` parses a boolean correctly.',
  }),
  flashcard({
    slug: 'card-env-example',
    front: 'What goes in `.env.example`, and why commit it when `.env` is ignored?',
    back: 'Every config key with a fake or empty value (and a comment if useful). It documents what the app needs, so a new developer copies it to `.env` and fills in real values.',
    explanation: 'The real `.env` holds secrets and stays out of git; the example file keeps the list of keys reviewable and in sync with the code.',
  }),
  stepsEx({
    slug: 'worked-parse-env',
    title: 'Parsing a .env file by hand',
    prompt: 'Parse this file:\n\n```text\n# database\nexport DB_HOST=localhost\nDB_URL=postgres://u:p@h/db?ssl=true\nNAME="Ada Lovelace"   # quoted\nTOKEN=abc #comment\n```',
    steps: [
      { text: 'Line 1 starts with `#`, so it is skipped. Line 2 has an `export ` prefix, which is removed.',
        question: 'What is the value of `DB_URL`?', options: ['`postgres://u:p@h/db?ssl` (cut at the =)', '`postgres://u:p@h/db?ssl=true`', 'The line is invalid'], answer: 1 },
      { text: 'Split only at the **first** `=`. The rest of the line, including `?ssl=true`, is the value.',
        question: 'What is the value of `NAME`?', options: ['`"Ada Lovelace"` with the quotes', '`Ada Lovelace`', '`Ada`'], answer: 1 },
      { text: 'Quotes are removed and the space inside is kept. The comment after the closing quote is ignored.',
        question: 'What is the value of `TOKEN`?', options: ['`abc #comment`', '`abc`', '`abc `'], answer: 1 },
      { text: 'In an unquoted value, whitespace followed by `#` starts a comment, and the result is trimmed: `abc`. Result: `{ DB_HOST: "localhost", DB_URL: "postgres://u:p@h/db?ssl=true", NAME: "Ada Lovelace", TOKEN: "abc" }`.' },
    ],
    hints: ['Handle the prefix, then the first `=`, then quotes or comments.'],
    explanation: 'Each rule exists for a real reason: `export` for shell compatibility, first-`=` splitting for URLs and base64, quotes for spaces and `#`, and inline comments for documentation. A parser that skips any of them corrupts real-world values.',
  }),
  drill({
    slug: 'parse-dotenv', title: 'A dotenv parser',
    prompt: [
      'Export `parseDotenv(text)` returning an object of variables:',
      '- lines are separated by `\\n` or `\\r\\n`; skip blank lines and lines whose first non-space character is `#`;',
      '- remove an optional `export ` prefix; split at the first `=` and trim the key; skip lines without `=` or with a key that does not match `/^[A-Za-z_][A-Za-z0-9_]*$/`;',
      '- trim the value; if it is wrapped in double quotes, remove them and turn each `\\n` (backslash, n) into a newline; if wrapped in single quotes, remove them and keep the inside literally;',
      '- otherwise cut the value at the first whitespace followed by `#`, and trim;',
      '- a later duplicate key overrides an earlier one.',
    ].join('\n'),
    fn: 'parseDotenv', params: 'text',
    sol: rcode`
      export function parseDotenv(text) {
        const out = {};
        for (const raw of text.split(/\r?\n/)) {
          let line = raw.trim();
          if (line === '' || line.startsWith('#')) continue;
          if (line.startsWith('export ')) line = line.slice(7);
          const eq = line.indexOf('=');
          if (eq === -1) continue;
          const key = line.slice(0, eq).trim();
          if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
          let value = line.slice(eq + 1).trim();
          const q = value[0];
          if (value.length >= 2 && (q === '"' || q === "'") && value.endsWith(q)) {
            value = value.slice(1, -1);
            if (q === '"') value = value.replace(/\\n/g, '\n');
          } else {
            value = value.replace(/\s+#.*$/, '').trim();
          }
          out[key] = value;
        }
        return out;
      }`,
    cases: [
      [['PORT=3000\nHOST=localhost'], { PORT: '3000', HOST: 'localhost' }],
      [['# comment\n\n  export API_KEY = abc123  \n'], { API_KEY: 'abc123' }],
      [['URL=postgres://u:p@h/db?ssl=true'], { URL: 'postgres://u:p@h/db?ssl=true' }],
      [['NAME="Ada Lovelace"\nRAW=\'a\\nb\'\nMSG="a\\nb"'], { NAME: 'Ada Lovelace', RAW: 'a\\nb', MSG: 'a\nb' }],
      [['TOKEN=abc #comment\nHASH=a#b\nEMPTY='], { TOKEN: 'abc', HASH: 'a#b', EMPTY: '' }],
      [['A=1\r\nA=2\r\nnot a line\n1BAD=x'], { A: '2' }],
    ],
    hints: ['Handle the line in stages: skip, prefix, split, key check, value.', 'Check for matching quotes at both ends before treating a value as quoted.', 'For unquoted values, `/\\s+#.*$/` finds an inline comment.'],
    why: 'Splitting at the first `=` keeps URLs intact, quotes protect spaces and `#`, and the inline-comment rule only fires after whitespace so `a#b` survives. Double quotes interpret `\\n` so multi-line values like PEM keys fit on one line, while single quotes stay literal.',
    skills: ['deployment'],
  }),
  drill({
    slug: 'merge-env', title: 'Who wins: the file or the environment?',
    prompt: 'Export `mergeEnv(processEnv, fileVars, override)` returning a **new** object containing everything from `processEnv`, plus each file variable. A file variable only replaces an existing `processEnv` key when `override` is `true`. Do not mutate the inputs.',
    fn: 'mergeEnv', params: 'processEnv, fileVars, override',
    sol: code`
      export function mergeEnv(processEnv, fileVars, override) {
        return override ? { ...processEnv, ...fileVars } : { ...fileVars, ...processEnv };
      }`,
    cases: [
      [[{ PORT: '8080' }, { PORT: '3000', DEBUG: 'true' }, false], { PORT: '8080', DEBUG: 'true' }],
      [[{ PORT: '8080' }, { PORT: '3000', DEBUG: 'true' }, true], { PORT: '3000', DEBUG: 'true' }],
      [[{ HOME: '/home/ada' }, {}, false], { HOME: '/home/ada' }],
      [[{ EMPTY: '' }, { EMPTY: 'filled' }, false], { EMPTY: '' }],
    ],
    hints: ['With object spread, the later source wins.', "`override ? { ...processEnv, ...fileVars } : { ...fileVars, ...processEnv }`: the order of the spreads decides who wins, and both produce a new object."],
    why: 'Spreading in the right order expresses precedence in one line. The default lets the deploy platform win, and the last case shows a subtle point: a variable set to an empty string is still *set*, so the file does not replace it.',
    skills: ['deployment', 'immutability'],
  }),
  drill({
    slug: 'env-files-for', title: 'Which .env files load, and in what order?',
    prompt: 'Many tools (Vite, Next.js, dotenv-flow) load several files. Export `envFilesFor(mode)` returning the file names from **highest** to lowest priority: `.env.MODE.local`, `.env.local`, `.env.MODE`, `.env`. In `test` mode, skip `.env.local` so tests do not depend on one developer\'s machine.',
    fn: 'envFilesFor', params: 'mode',
    sol: code`
      export function envFilesFor(mode) {
        const files = ['.env.' + mode + '.local', '.env.local', '.env.' + mode, '.env'];
        return mode === 'test' ? files.filter((f) => f !== '.env.local') : files;
      }`,
    cases: [
      [['development'], ['.env.development.local', '.env.local', '.env.development', '.env']],
      [['production'], ['.env.production.local', '.env.local', '.env.production', '.env']],
      [['test'], ['.env.test.local', '.env.test', '.env']],
    ],
    hints: ['Build the four names, then drop one in test mode.', "Build `['.env.' + mode + '.local', '.env.local', '.env.' + mode, '.env']`, then `filter((name) => !(mode === 'test' && name === '.env.local'))`."],
    why: 'The convention is "more specific wins": mode-specific beats general, and `.local` (never committed) beats shared files. Skipping `.env.local` in tests keeps test runs reproducible across machines and CI.',
    skills: ['deployment'],
  }),
  drill({
    slug: 'load-layered', title: 'Layer several env files',
    prompt: 'Export `loadLayered(files, mode)`. `files` maps file names to already-parsed variable objects (missing files are absent). Using the priority order from the previous exercise (`.env.MODE.local`, `.env.local` except in test mode, `.env.MODE`, `.env`), return one merged object where a higher-priority file wins for each key.',
    fn: 'loadLayered', params: 'files, mode',
    sol: code`
      export function loadLayered(files, mode) {
        const order = ['.env.' + mode + '.local', ...(mode === 'test' ? [] : ['.env.local']), '.env.' + mode, '.env'];
        const out = {};
        for (const name of [...order].reverse()) Object.assign(out, files[name] ?? {});
        return out;
      }`,
    cases: [
      [[{ '.env': { PORT: '3000', DB: 'dev' }, '.env.production': { DB: 'prod' }, '.env.local': { SECRET: 'mine' } }, 'production'], { PORT: '3000', DB: 'prod', SECRET: 'mine' }],
      [[{ '.env': { A: '1' }, '.env.local': { A: '2' }, '.env.test': { B: 't' } }, 'test'], { A: '1', B: 't' }],
      [[{ '.env.development.local': { A: 'top' }, '.env.local': { A: 'local' }, '.env': { A: 'base' } }, 'development'], { A: 'top' }],
      [[{}, 'development'], {}],
    ],
    hints: ['Apply files from lowest to highest priority, so later assignments win.', "Take the priority list from `envFilesFor(mode)`, reverse it, and spread each file that exists in `files` into the result: `out = { ...out, ...files[name] }`."],
    why: 'Applying layers from the bottom up is the simplest way to implement "higher priority wins": each layer overwrites the ones below it. The test-mode case shows `.env.local` being ignored entirely.',
    skills: ['deployment', 'data-transformation'],
  }),
  drill({
    slug: 'expand-vars', title: 'Expand ${VAR} references',
    prompt: [
      'Export `expandVars(vars, base)`. Process `vars` in key order and replace references in each value:',
      '- `${NAME}` and `$NAME` (NAME matches `[A-Za-z_][A-Za-z0-9_]*`) become the value from `base` (the real environment) if present there, otherwise from an **earlier, already expanded** key of `vars`, otherwise `""`;',
      '- `\\$` (backslash, dollar) becomes a literal `$`.',
      'Return a new object.',
    ].join('\n'),
    fn: 'expandVars', params: 'vars, base',
    sol: rcode`
      export function expandVars(vars, base) {
        const out = {};
        for (const [key, raw] of Object.entries(vars)) {
          out[key] = raw.replace(/\\\$|\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*)/g, (m, braced, bare) => {
            if (m === '\\$') return '$';
            const name = braced ?? bare;
            return Object.hasOwn(base, name) ? base[name] : Object.hasOwn(out, name) ? out[name] : '';
          });
        }
        return out;
      }`,
    cases: [
      [[{ HOST: 'localhost', PORT: '5432', URL: 'postgres://${HOST}:$PORT/app' }, {}], { HOST: 'localhost', PORT: '5432', URL: 'postgres://localhost:5432/app' }],
      [[{ HOST: 'localhost', URL: 'http://${HOST}' }, { HOST: 'db.internal' }], { HOST: 'localhost', URL: 'http://db.internal' }],
      [[{ PRICE: '\\$5 for ${ITEM}', ITEM: 'tea' }, {}], { PRICE: '$5 for ', ITEM: 'tea' }],
      [[{ HOME_DIR: '$HOME/app' }, { HOME: '/home/ada' }], { HOME_DIR: '/home/ada/app' }],
    ],
    hints: ['One regex with three alternatives: an escaped dollar, `${NAME}`, and `$NAME`.', 'Only keys that came earlier are in `out` yet, so later references resolve to `""`.'],
    why: 'Expansion lets one value be built from others, like a database URL from host and port. Real environment values win so a platform override flows into derived values too. The third case shows the ordering rule: `ITEM` is defined after `PRICE`, so it is not available yet.',
    skills: ['deployment', 'regex-basics'],
  }),
  tested({
    slug: 'validate-env', title: 'Validate config against a schema',
    prompt: [
      'Export `validateEnv(env, schema)`. `schema` maps keys to `{ type, required?, default?, values? }` with type `string`, `number`, `boolean`, or `enum`. Check keys in schema order:',
      '- a value that is missing or `""` uses `default` (as-is) if one is given; otherwise add `"KEY is required"` when `required`, or leave the key out;',
      '- `number`: must convert with `Number` to a finite number, else `"KEY must be a number"`;',
      '- `boolean`: `true/1/yes` → `true`, `false/0/no` → `false` (any case), else `"KEY must be a boolean"`;',
      '- `enum`: must be one of `values`, else `"KEY must be one of a, b, c"`;',
      '- `string`: kept as-is.',
      'Return `{ ok: true, config }` or `{ ok: false, errors }` with **all** errors.',
    ].join('\n'),
    fn: 'validateEnv', params: 'env, schema',
    sol: code`
      export function validateEnv(env, schema) {
        const config = {};
        const errors = [];
        for (const [key, rule] of Object.entries(schema)) {
          const raw = env[key];
          if (raw === undefined || raw === '') {
            if (rule.default !== undefined) config[key] = rule.default;
            else if (rule.required) errors.push(key + ' is required');
            continue;
          }
          if (rule.type === 'number') {
            const n = Number(raw);
            if (!Number.isFinite(n)) errors.push(key + ' must be a number'); else config[key] = n;
          } else if (rule.type === 'boolean') {
            const v = raw.toLowerCase();
            if (['true', '1', 'yes'].includes(v)) config[key] = true;
            else if (['false', '0', 'no'].includes(v)) config[key] = false;
            else errors.push(key + ' must be a boolean');
          } else if (rule.type === 'enum') {
            if (rule.values.includes(raw)) config[key] = raw; else errors.push(key + ' must be one of ' + rule.values.join(', '));
          } else {
            config[key] = raw;
          }
        }
        return errors.length ? { ok: false, errors } : { ok: true, config };
      }`,
    tests: [
      ['converts and applies defaults', `const schema = { PORT: { type: 'number', default: 3000 }, DEBUG: { type: 'boolean', default: false }, NODE_ENV: { type: 'enum', values: ['development', 'production', 'test'], required: true }, DATABASE_URL: { type: 'string', required: true }, SENTRY_DSN: { type: 'string' } };
assert.deepStrictEqual(mod.validateEnv({ PORT: '8080', DEBUG: 'YES', NODE_ENV: 'production', DATABASE_URL: 'postgres://db' }, schema), { ok: true, config: { PORT: 8080, DEBUG: true, NODE_ENV: 'production', DATABASE_URL: 'postgres://db' } });
assert.deepStrictEqual(mod.validateEnv({ NODE_ENV: 'test', DATABASE_URL: 'x', DEBUG: '' }, schema).config, { PORT: 3000, DEBUG: false, NODE_ENV: 'test', DATABASE_URL: 'x' });`],
      ['reports every error', `const schema = { PORT: { type: 'number' }, DEBUG: { type: 'boolean' }, NODE_ENV: { type: 'enum', values: ['development', 'production'] }, API_KEY: { type: 'string', required: true } };
assert.deepStrictEqual(mod.validateEnv({ PORT: 'eighty', DEBUG: 'maybe', NODE_ENV: 'prod' }, schema), { ok: false, errors: ['PORT must be a number', 'DEBUG must be a boolean', 'NODE_ENV must be one of development, production', 'API_KEY is required'] });`],
      ['falsy strings parse correctly', `assert.deepStrictEqual(mod.validateEnv({ A: 'false', B: '0', C: 'No' }, { A: { type: 'boolean' }, B: { type: 'boolean' }, C: { type: 'boolean' } }), { ok: true, config: { A: false, B: false, C: false } });`],
      ['empty string counts as missing', `assert.deepStrictEqual(mod.validateEnv({ KEY: '' }, { KEY: { type: 'string', required: true } }), { ok: false, errors: ['KEY is required'] });`],
    ],
    hints: ['Handle "missing" first, then switch on `rule.type`.', 'Collect errors in an array instead of throwing at the first one.'],
    why: 'Validating every variable once at startup turns a vague crash an hour later ("cannot read properties of undefined") into an immediate, complete list of what is wrong. Converting here means the rest of the app reads `config.PORT` as a real number and `config.DEBUG` as a real boolean.',
    skills: ['crud-validation', 'deployment'],
  }),
  drill({
    slug: 'example-drift', title: 'Is .env in sync with .env.example?',
    prompt: 'Export `envDrift(exampleText, env)`. Read the keys from the `.env.example` text (lines `KEY=...`, ignoring blank lines, `#` comments, and an `export ` prefix). Return `{ missing, extra }`: example keys absent from the `env` object, and `env` keys not in the example, each sorted.',
    fn: 'envDrift', params: 'exampleText, env',
    sol: rcode`
      export function envDrift(exampleText, env) {
        const keys = new Set();
        for (const raw of exampleText.split(/\r?\n/)) {
          const line = raw.trim().replace(/^export\s+/, '');
          if (!line || line.startsWith('#') || !line.includes('=')) continue;
          keys.add(line.slice(0, line.indexOf('=')).trim());
        }
        const missing = [...keys].filter((k) => !Object.hasOwn(env, k)).sort();
        const extra = Object.keys(env).filter((k) => !keys.has(k)).sort();
        return { missing, extra };
      }`,
    cases: [
      [['# required\nDATABASE_URL=\nAPI_KEY=changeme\nexport PORT=3000\n', { DATABASE_URL: 'x', PORT: '1', OLD_FLAG: 'y' }], { missing: ['API_KEY'], extra: ['OLD_FLAG'] }],
      [['A=\nB=', { A: '1', B: '2' }], { missing: [], extra: [] }],
      [['', { Z: '1', A: '2' }], { missing: [], extra: ['A', 'Z'] }],
    ],
    hints: ['Collect the example keys into a `Set` first.', "For each line, trim it, skip blanks and lines starting with `#`, remove a leading `export `, and keep the text before the first `=`. Then `missing` filters the example keys against `env`, and `extra` filters `Object.keys(env)` against the Set."],
    why: 'Drift between the example file and real config is a classic onboarding failure: the app needs a new key, but nobody added it to the example. A check like this, run in CI or at startup in development, keeps the documentation honest.',
    skills: ['deployment', 'data-transformation'],
  }),
  matchEx({
    slug: 'match-config-sources',
    prompt: 'Match each config source with its typical role.',
    pairs: [
      ['Real environment variables', 'Set by the platform; override everything'],
      ['`.env.local`', 'Personal secrets on one machine, never committed'],
      ['`.env.production`', 'Shared non-secret defaults for one mode'],
      ['`.env.example`', 'Committed list of required keys with fake values'],
      ['Schema defaults', 'Fallbacks applied during validation'],
    ],
    hints: ['Which of these is committed to git, and which never is?'],
    explanation: 'Layering works because each source has one job: the platform has the final say, local files hold personal secrets, mode files hold shared defaults, the example documents the keys, and the schema fills in safe fallbacks.',
  }),
  spotEx({
    slug: 'spot-boolean-env', title: 'Debug logging that will not turn off',
    prompt: 'Production sets `DEBUG=false`, yet the server still prints verbose debug logs on every request. Click the buggy line.',
    code: code`
      function loadConfig(env) {
        const port = Number(env.PORT ?? 3000);
        const debug = Boolean(env.DEBUG);
        const logLevel = env.LOG_LEVEL ?? 'info';
        return { port, debug, logLevel };
      }
      const config = loadConfig(process.env);
      if (config.debug) enableVerboseLogs();`,
    bugLines: [3],
    hints: ['What is `Boolean("false")`?'],
    explanation: 'Any non-empty string is truthy, so `Boolean("false")` is `true`. Line 3 should parse the text, for example `env.DEBUG === "true"` or a helper that accepts `true/1/yes`. The symptom shows up on line 8, but the wrong conversion is on line 3.',
    skills: ['debugging', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-load-config', title: 'Startup config loading',
    prompt: 'Arrange the lines into a startup routine that parses `.env`, lets the real environment win, validates, and exits on errors.',
    lines: [
      'function loadConfig(fileText, processEnv, schema) {',
      '  const fileVars = parseDotenv(fileText);',
      '  const merged = { ...fileVars, ...processEnv };',
      '  const result = validateEnv(merged, schema);',
      '  if (!result.ok) {',
      '    console.log("Invalid config:\\n" + result.errors.join("\\n"));',
      '    process.exit(1);',
      '  }',
      '  return result.config;',
      '}',
    ],
    distractors: ['  const merged = { ...processEnv, ...fileVars };'],
    hints: ['Parse, merge, validate, then decide.'],
    explanation: 'The file is parsed first, merged so real environment variables win (they are spread last), validated as a whole, and the process exits with every error listed before any server starts. The distractor spreads the file last, letting a stale `.env` override production settings.',
    skills: ['deployment', 'crud-validation'],
  }),
  tested({
    slug: 'parse-dotenv-strict', title: 'Challenge: a strict dotenv parser', difficulty: 3,
    prompt: [
      'Export `parseDotenvStrict(text)` returning `{ vars, errors }`. Line numbers start at 1. Rules:',
      '- Blank lines and `#` comment lines are skipped; an optional `export ` prefix is removed.',
      '- A non-comment line without `=` adds `"line N: missing ="`. A key not matching `/^[A-Za-z_][A-Za-z0-9_]*$/` adds `\'line N: invalid key "KEY"\'`.',
      '- **Double-quoted** values may span lines: keep reading lines (joined with a newline) until an unescaped `"`. Inside, `\\n` → newline, `\\t` → tab, `\\"` → `"`, `\\\\` → `\\`; any other escaped character stays as that character.',
      '- **Single-quoted** values are literal and must close on the same line.',
      '- After a closing quote, only whitespace or a `#` comment may follow, else `"line N: unexpected text after quote"`.',
      '- A quote that never closes adds `"line N: unterminated quote"` (N is the line where it opened). An unterminated double quote consumes the rest of the file; an unterminated single quote only its own line.',
      '- Unquoted values are trimmed and cut at whitespace followed by `#`. Lines with errors set no variable. Later keys override earlier ones.',
    ].join('\n'),
    fn: 'parseDotenvStrict', params: 'text',
    sol: rcode`
      export function parseDotenvStrict(text) {
        const lines = text.split(/\r?\n/);
        const vars = {};
        const errors = [];
        for (let i = 0; i < lines.length; i++) {
          const n = i + 1;
          let line = lines[i].trim();
          if (line === '' || line.startsWith('#')) continue;
          if (line.startsWith('export ')) line = line.slice(7).trimStart();
          const eq = line.indexOf('=');
          if (eq === -1) { errors.push('line ' + n + ': missing ='); continue; }
          const key = line.slice(0, eq).trim();
          if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) { errors.push('line ' + n + ': invalid key "' + key + '"'); continue; }
          const rest = line.slice(eq + 1).trimStart();
          const q = rest[0];
          if (q !== '"' && q !== "'") { vars[key] = rest.replace(/\s+#.*$/, '').trim(); continue; }
          let body = rest.slice(1);
          let value = '';
          let closed = false;
          let after = '';
          let j = i;
          for (;;) {
            for (let k = 0; k < body.length; k++) {
              const ch = body[k];
              if (q === '"' && ch === '\\' && k + 1 < body.length) {
                const esc = body[++k];
                value += esc === 'n' ? '\n' : esc === 't' ? '\t' : esc;
                continue;
              }
              if (ch === q) { closed = true; after = body.slice(k + 1); break; }
              value += ch;
            }
            if (closed || q === "'" || j + 1 >= lines.length) break;
            j++;
            value += '\n';
            body = lines[j];
          }
          if (!closed) { errors.push('line ' + n + ': unterminated quote'); if (q === '"') i = j; continue; }
          i = j;
          const tail = after.trim();
          if (tail !== '' && !tail.startsWith('#')) { errors.push('line ' + n + ': unexpected text after quote'); continue; }
          vars[key] = value;
        }
        return { vars, errors };
      }`,
    tests: [
      ['the basics still work', `assert.deepStrictEqual(mod.parseDotenvStrict('# c\\nexport PORT=3000\\nURL=a=b # note\\nNAME="Ada L"\\nRAW=\\'x\\\\ny\\''), { vars: { PORT: '3000', URL: 'a=b', NAME: 'Ada L', RAW: 'x\\\\ny' }, errors: [] });`],
      ['multi-line double-quoted values', `const text = 'KEY="-----BEGIN-----\\nabc\\n-----END-----"\\nNEXT=1';
assert.deepStrictEqual(mod.parseDotenvStrict(text), { vars: { KEY: '-----BEGIN-----\\nabc\\n-----END-----', NEXT: '1' }, errors: [] });`],
      ['escapes inside double quotes', `assert.deepStrictEqual(mod.parseDotenvStrict('A="say \\\\"hi\\\\""\\nB="tab\\\\there"\\nC="back\\\\\\\\slash"\\nD="\\\\q"').vars, { A: 'say "hi"', B: 'tab\\there', C: 'back\\\\slash', D: 'q' });`],
      ['syntax errors are reported by line', `const r = mod.parseDotenvStrict('GOOD=1\\njust words\\n1BAD=x\\nQ="ok" trailing\\nS=\\'open\\nAFTER=2');
assert.deepStrictEqual(r, { vars: { GOOD: '1', AFTER: '2' }, errors: ['line 2: missing =', 'line 3: invalid key "1BAD"', 'line 4: unexpected text after quote', 'line 5: unterminated quote'] });`],
      ['an unterminated double quote consumes the rest', `assert.deepStrictEqual(mod.parseDotenvStrict('A=1\\nB="never closed\\nC=3\\nD=4'), { vars: { A: '1' }, errors: ['line 2: unterminated quote'] });`],
      ['comments after quotes and duplicates', `assert.deepStrictEqual(mod.parseDotenvStrict('X="a # not a comment" # real comment\\nX=override\\r\\nY=\\'#hash\\''), { vars: { X: 'override', Y: '#hash' }, errors: [] });`],
    ],
    hints: ['Scan quoted values character by character so you can handle escapes and find the real closing quote.', 'For double quotes, if the line ends before the closing quote, append a newline and continue with the next line.', 'Remember which line the quote opened on for error messages, and skip the lines you consumed.'],
    why: 'Real `.env` files contain PEM keys, JSON blobs, and passwords with `#` and quotes in them, so a line-by-line split is not enough. A character scanner can tell an escaped quote from a closing one, and reporting errors by line, instead of silently skipping, turns a mysterious missing variable into a clear fix.',
    skills: ['deployment', 'crud-validation'],
  }),
  tested({
    slug: 'serialize-dotenv', title: 'Write a .env file safely',
    prompt: [
      'The reverse job, used by setup scripts that generate a `.env`. Export `serializeDotenv(vars)` returning the file text: one `KEY=value` line per entry in key order, each ending with `\\n`.',
      '- If the value contains only `A-Z a-z 0-9` and `_ . / : @ , + -` (or is empty), write it as-is.',
      '- Otherwise wrap it in double quotes, escaping `\\` as `\\\\`, `"` as `\\"`, and newlines as `\\n`.',
      'Throw `Error("invalid key: KEY")` for a key not matching `/^[A-Za-z_][A-Za-z0-9_]*$/`.',
    ].join('\n'),
    fn: 'serializeDotenv', params: 'vars',
    sol: rcode`
      export function serializeDotenv(vars) {
        let out = '';
        for (const [key, value] of Object.entries(vars)) {
          if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) throw new Error('invalid key: ' + key);
          const safe = /^[A-Za-z0-9_./:@,+-]*$/.test(value);
          const text = safe ? value : '"' + value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
          out += key + '=' + text + '\n';
        }
        return out;
      }`,
    tests: [
      ['plain values stay bare', `assert.equal(mod.serializeDotenv({ PORT: '3000', URL: 'postgres://u@h:5432/db', EMPTY: '' }), 'PORT=3000\\nURL=postgres://u@h:5432/db\\nEMPTY=\\n');`],
      ['values that need quoting', `assert.equal(mod.serializeDotenv({ NAME: 'Ada Lovelace', PASS: 'p#ss"word', KEY: 'line1\\nline2', WIN: 'C:\\\\tmp' }), 'NAME="Ada Lovelace"\\nPASS="p#ss\\\\"word"\\nKEY="line1\\\\nline2"\\nWIN="C:\\\\\\\\tmp"\\n');`],
      ['invalid keys throw', `assert.throws(() => mod.serializeDotenv({ 'MY-KEY': 'x' }), /invalid key: MY-KEY/);`],
    ],
    hints: ['Decide per value: safe characters only, or quote.', 'Escape backslashes **first**, otherwise you double-escape the backslashes you add for quotes.'],
    why: 'Writing is the mirror image of the strict parser: anything with spaces, `#`, quotes, or newlines must be quoted and escaped so that parsing it again gives back the same value. Escaping backslashes before anything else is the classic ordering trap in every escaper.',
    skills: ['deployment'],
    reviewOf: `${C}/env-config/parse-dotenv-strict`,
  }),
]);

export default module_('scripts-config', 'npm Scripts & Env Config', [npmScripts, envConfig]);
