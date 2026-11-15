import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested } from './_kit.mjs';

const C = 'node-tooling/packages';

// Reference semver helpers reused inside several solutions (each solution must stand alone,
// so they are pasted into the solution text rather than imported).
const PARSE = code`
  function parse(v) {
    const m = /^v?(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-([0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?(?:\\+[0-9A-Za-z.-]+)?$/.exec(String(v).trim());
    if (!m) return null;
    const prerelease = m[4] ? m[4].split('.').map((id) => (/^\\d+$/.test(id) ? Number(id) : id)) : [];
    return { major: +m[1], minor: +m[2], patch: +m[3], prerelease };
  }`;

const CMP = code`
  function cmpPre(a, b) {
    if (!a.length && !b.length) return 0;
    if (!a.length) return 1; // a release is greater than a prerelease
    if (!b.length) return -1;
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (i >= a.length) return -1;
      if (i >= b.length) return 1;
      const x = a[i], y = b[i];
      if (x === y) continue;
      if (typeof x === 'number' && typeof y === 'number') return x < y ? -1 : 1;
      if (typeof x === 'number') return -1;
      if (typeof y === 'number') return 1;
      return x < y ? -1 : 1;
    }
    return 0;
  }
  function cmp(a, b) {
    for (const k of ['major', 'minor', 'patch']) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
    return cmpPre(a.prerelease, b.prerelease);
  }`;

// ---------------------------------------------------------------- Lesson 1

const packageJson = lesson('package-json', 'package.json Anatomy', `
## The file every Node project starts with

\`package.json\` is the contract between your project and the toolchain. npm, Node itself, bundlers, test runners, and CI all read it. Node core courses showed you how to *read* JSON config; here you learn what each field *means* to the tools.

### Worked example

\`\`\`json
{
  "name": "@acme/invoice-kit",
  "version": "2.4.1",
  "type": "module",
  "exports": { ".": "./dist/index.js" },
  "bin": { "invoice": "./dist/cli.js" },
  "files": ["dist"],
  "scripts": { "build": "tsc", "test": "node --test" },
  "dependencies": { "decimal.js": "^10.4.3" },
  "devDependencies": { "typescript": "~5.4.0" },
  "peerDependencies": { "react": ">=18" },
  "engines": { "node": ">=20" }
}
\`\`\`

1. \`name\` and \`version\` identify the package. A name may have a **scope** (\`@acme/\`). Names are lowercase and URL-safe.
2. \`type: "module"\` makes \`.js\` files ES modules (module 4 covers the rules).
3. \`exports\` is the public entry map. It replaces the older \`main\` field and hides every file it does not list.
4. \`bin\` puts a command named \`invoice\` on the PATH of anyone who installs the package.
5. \`files\` is a whitelist of what gets published. \`package.json\`, the README, and the LICENSE are always included.
6. \`dependencies\` are installed for anyone who uses the package. \`devDependencies\` are only installed when you work *on* the package (tests, build tools). \`peerDependencies\` are packages the *host app* must provide, such as a plugin's framework.
7. \`engines\` declares which Node versions are supported.

### Common mistakes

- Putting build or test tools in \`dependencies\`. Every user of your library now downloads TypeScript.
- Putting a framework your plugin extends in \`dependencies\` instead of \`peerDependencies\`, which can install a second copy of it.
- Forgetting \`files\`, so tests, fixtures, and secrets in the folder get published.
- Forgetting \`"private": true\` on an app that should never be published.
`, [
  quiz({
    slug: 'quiz-test-runner-section',
    prompt: 'Your library uses a test runner only while you develop it. Which section of `package.json` should list it?',
    options: ['devDependencies', 'dependencies', 'peerDependencies', 'optionalDependencies'],
    answer: 0,
    hints: ['Do users of the library ever run its tests?'],
    explanation: 'Tools you need only while working on the package belong in `devDependencies`. They are skipped when someone installs your package as a dependency, and when you install with `--omit=dev` for production.',
  }),
  flashcard({
    slug: 'card-private',
    front: 'What does `"private": true` do in `package.json`?',
    back: 'It makes `npm publish` refuse to publish the package. Use it for apps and monorepo roots that should never reach the registry.',
    explanation: 'An accidental publish can leak source code or secrets. One field prevents it.',
  }),
  stepsEx({
    slug: 'worked-omit-dev',
    title: 'What does a production install contain?',
    prompt: 'Work out which packages `npm install --omit=dev` installs for this manifest:\n\n```json\n{\n  "dependencies": { "express": "^4.19.0", "pino": "^9.0.0" },\n  "devDependencies": { "vitest": "^1.6.0", "eslint": "^9.0.0" },\n  "peerDependencies": { "typescript": ">=5" },\n  "optionalDependencies": { "fsevents": "^2.3.3" }\n}\n```',
    steps: [
      { text: '`dependencies` are what the code needs at run time. `express` and `pino` are always installed.',
        question: 'What happens to `vitest` and `eslint`?', options: ['They are installed too', 'They are skipped', 'Only `eslint` is installed'], answer: 1 },
      { text: '`--omit=dev` skips `devDependencies`. Tests and linters are not needed to run the server, so the production image stays smaller.',
        question: 'What about `fsevents` in `optionalDependencies`?', options: ['Installed if it can be; a failure is ignored', 'Never installed', 'Installed only when `--include=optional` is passed'], answer: 0 },
      { text: 'Optional dependencies are installed like normal dependencies, but if one fails (for example `fsevents` on Linux, where it cannot build), npm carries on instead of failing the install.',
        question: 'And `typescript` in `peerDependencies`?', options: ['It is always skipped', 'It is the host project\'s job; this package only declares the requirement', 'It is installed as a dev dependency'], answer: 1 },
      { text: 'A peer dependency says "the project that installs me must also have this". Modern npm installs missing peers automatically when it can, but conceptually the host owns that package. Final answer for this project: `express`, `pino`, and `fsevents` where possible.' },
    ],
    hints: ['Ask for each section: is it needed when the code runs?'],
    explanation: 'Each dependency section answers a different question: needed at run time, needed only for development, nice to have, or required from the host. Getting the section right controls install size and prevents duplicate copies of shared frameworks.',
  }),
  drill({
    slug: 'valid-package-name', title: 'Is this a valid package name?',
    prompt: [
      'Export `isValidPackageName(name)` returning `true` or `false` using these npm rules:',
      '- 1 to 214 characters long (counting the scope);',
      '- may start with a scope `@scope/`, where the scope follows the same character rules;',
      '- the name part (and scope) use only lowercase letters, digits, and `-`, `.`, `_`, `~`;',
      '- the name part must not start with `.` or `_`.',
    ].join('\n'),
    fn: 'isValidPackageName', params: 'name',
    sol: code`
      export function isValidPackageName(name) {
        if (typeof name !== 'string' || name.length < 1 || name.length > 214) return false;
        const ok = (part) => /^[a-z0-9._~-]+$/.test(part) && !/^[._]/.test(part);
        if (name.startsWith('@')) {
          const parts = name.slice(1).split('/');
          return parts.length === 2 && parts[0] !== '' && /^[a-z0-9._~-]+$/.test(parts[0]) && parts[1] !== '' && ok(parts[1]);
        }
        return !name.includes('/') && ok(name);
      }`,
    cases: [
      [['express'], true],
      [['@acme/invoice-kit'], true],
      [['lodash.merge'], true],
      [['Express'], false],
      [['my package'], false],
      [['.hidden'], false],
      [['_private'], false],
      [['@acme/'], false],
      [['a/b'], false],
      [['x'.repeat(215)], false],
      [[''], false],
    ],
    hints: ['Handle the scoped and unscoped cases separately.', 'A regex like `/^[a-z0-9._~-]+$/` checks the allowed characters; check the first character on its own.'],
    why: 'Package names become URLs and folder names, so npm restricts them to lowercase URL-safe characters. Splitting off the scope first lets the same character rule apply to both parts, with the extra "no leading dot or underscore" rule on the name itself.',
    skills: ['crud-validation'],
  }),
  drill({
    slug: 'dep-section', title: 'Which section lists this dependency?',
    prompt: 'Export `depSection(pkg, name)`. Look for `name` in `dependencies`, `devDependencies`, `peerDependencies`, then `optionalDependencies` (in that order) and return the first section name that contains it, or `null`. Sections may be missing.',
    fn: 'depSection', params: 'pkg, name',
    sol: code`
      export function depSection(pkg, name) {
        for (const section of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
          if (pkg[section] && Object.hasOwn(pkg[section], name)) return section;
        }
        return null;
      }`,
    cases: [
      [[{ dependencies: { express: '^4.0.0' } }, 'express'], 'dependencies'],
      [[{ dependencies: { a: '1' }, devDependencies: { vitest: '^1.0.0' } }, 'vitest'], 'devDependencies'],
      [[{ peerDependencies: { react: '>=18' } }, 'react'], 'peerDependencies'],
      [[{ optionalDependencies: { fsevents: '^2.0.0' } }, 'fsevents'], 'optionalDependencies'],
      [[{ dependencies: { react: '^18.0.0' }, peerDependencies: { react: '>=18' } }, 'react'], 'dependencies'],
      [[{}, 'express'], null],
      [[{ dependencies: {} }, 'toString'], null],
    ],
    hints: ['Loop over the section names in order.', 'Use `Object.hasOwn` so names like `toString` are not found on the prototype.'],
    why: 'Tools ask this question constantly: is a package a runtime need or a dev tool? Checking own properties only matters because dependency maps are plain objects, and `"toString" in {}` is true.',
    skills: ['dependency-management'],
  }),
  drill({
    slug: 'production-deps', title: 'Packages for a production install',
    prompt: 'Export `productionDeps(pkg)` returning the sorted names that `npm install --omit=dev` would install directly: everything in `dependencies` and `optionalDependencies`, without duplicates. Ignore `devDependencies` and `peerDependencies`.',
    fn: 'productionDeps', params: 'pkg',
    sol: code`
      export function productionDeps(pkg) {
        const names = new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.optionalDependencies ?? {})]);
        return [...names].sort();
      }`,
    cases: [
      [[{ dependencies: { pino: '9', express: '4' }, devDependencies: { vitest: '1' } }], ['express', 'pino']],
      [[{ dependencies: { a: '1' }, optionalDependencies: { fsevents: '2', a: '1' } }], ['a', 'fsevents']],
      [[{ peerDependencies: { react: '18' } }], []],
      [[{}], []],
    ],
    hints: ['Collect keys from the two sections into a `Set`, then sort.', "Either section may be missing, so read `Object.keys(pkg.dependencies ?? {})` and the same for `optionalDependencies`. `[...new Set([...a, ...b])].sort()` removes a name listed in both."],
    why: 'A production install only needs what the code imports at run time. Optional dependencies are part of it; dev tools and peers are not. Sorting gives a stable answer regardless of key order in the file.',
    skills: ['dependency-management', 'data-transformation'],
  }),
  drill({
    slug: 'entry-point', title: 'Find the main entry point',
    prompt: [
      'Export `entryPoint(pkg)` returning the file that `import "pkg-name"` loads, without a leading `./`:',
      '- if `exports` is a string, use it;',
      '- else if `exports` is an object whose `"."` key is a string, use that;',
      '- else use `main`;',
      '- else `"index.js"`.',
    ].join('\n'),
    fn: 'entryPoint', params: 'pkg',
    sol: code`
      export function entryPoint(pkg) {
        let target;
        if (typeof pkg.exports === 'string') target = pkg.exports;
        else if (pkg.exports && typeof pkg.exports['.'] === 'string') target = pkg.exports['.'];
        else target = pkg.main ?? 'index.js';
        return target.replace(/^\\.\\//, '');
      }`,
    cases: [
      [[{ exports: './dist/index.js', main: 'old.js' }], 'dist/index.js'],
      [[{ exports: { '.': './lib/main.mjs', './utils': './lib/utils.mjs' } }], 'lib/main.mjs'],
      [[{ main: 'server.js' }], 'server.js'],
      [[{ main: './src/app.js' }], 'src/app.js'],
      [[{}], 'index.js'],
    ],
    hints: ['Pick the target first, then strip `./` once at the end.', "Check in order: `typeof pkg.exports === 'string'`, then `typeof pkg.exports?.['.'] === 'string'`, then `pkg.main`, then `'index.js'`. Finish with `target.replace(/^\\.\\//, '')`."],
    why: '`exports` wins over `main` when both exist, which is how packages can keep `main` for very old tools while modern Node uses `exports`. The fallback to `index.js` is why a package with neither field still works. Module 4 handles conditional exports in full.',
    skills: ['module-resolution'],
  }),
  drill({
    slug: 'bin-commands', title: 'Commands from the bin field',
    prompt: 'Export `binCommands(pkg)` returning an object that maps command names to file paths. If `bin` is a string, the command is the package name **without its scope**. If `bin` is an object, return a copy of it. If there is no `bin`, return `{}`.',
    fn: 'binCommands', params: 'pkg',
    sol: code`
      export function binCommands(pkg) {
        if (typeof pkg.bin === 'string') return { [pkg.name.replace(/^@[^/]+\\//, '')]: pkg.bin };
        return { ...(pkg.bin ?? {}) };
      }`,
    cases: [
      [[{ name: 'eslint', bin: './bin/eslint.js' }], { eslint: './bin/eslint.js' }],
      [[{ name: '@acme/deploy', bin: 'cli.js' }], { deploy: 'cli.js' }],
      [[{ name: 'tools', bin: { lint: 'a.js', fmt: 'b.js' } }], { lint: 'a.js', fmt: 'b.js' }],
      [[{ name: 'lib' }], {}],
    ],
    hints: ["There are three shapes of `bin`: a string (one command named after the package), an object (copy it with `{ ...pkg.bin }`), or missing (`{}`).", 'A regex like `/^@[^/]+\\//` removes a leading scope.'],
    why: 'npm links each `bin` entry into `node_modules/.bin`, which is how `npm run` finds commands like `eslint`. A string `bin` is shorthand for one command named after the package, and scopes are dropped because `@acme/deploy` is not a usable command name.',
    skills: ['dependency-management'],
  }),
  drill({
    slug: 'published-files', title: 'What does npm publish?',
    prompt: [
      'Export `publishedFiles(pkg, allFiles)`. `allFiles` lists project paths like `"dist/index.js"`. Return the sorted list of files that would be published:',
      '- `package.json`, and any top-level file whose name starts with `README` or `LICENSE` (case-insensitive), are always included;',
      '- if `pkg.files` exists, also include each file equal to an entry or inside an entry treated as a folder (`"dist"` covers `"dist/a/b.js"`);',
      '- if there is no `files` field, include everything except paths starting with `node_modules/` or `.git/`.',
    ].join('\n'),
    fn: 'publishedFiles', params: 'pkg, allFiles',
    sol: code`
      export function publishedFiles(pkg, allFiles) {
        const always = (f) => f === 'package.json' || (!f.includes('/') && /^(readme|license)/i.test(f));
        const listed = (f) => !pkg.files
          ? !f.startsWith('node_modules/') && !f.startsWith('.git/')
          : pkg.files.some((entry) => f === entry || f.startsWith(entry.replace(/\\/$/, '') + '/'));
        return allFiles.filter((f) => always(f) || listed(f)).sort();
      }`,
    cases: [
      [[{ files: ['dist'] }, ['package.json', 'README.md', 'src/index.ts', 'dist/index.js', 'dist/cli/run.js', 'test/a.test.js']], ['README.md', 'dist/cli/run.js', 'dist/index.js', 'package.json']],
      [[{ files: ['lib/', 'types.d.ts'] }, ['license', 'lib/a.js', 'library.js', 'types.d.ts', 'package.json']], ['lib/a.js', 'license', 'package.json', 'types.d.ts']],
      [[{}, ['package.json', 'index.js', 'node_modules/x/index.js', '.git/HEAD', '.env']], ['.env', 'index.js', 'package.json']],
      [[{ files: [] }, ['docs/README.md', 'index.js', 'package.json']], ['package.json']],
    ],
    hints: ['Write two small predicates: "always included" and "listed".', 'A folder entry matches a file when the file starts with `entry + "/"`; `library.js` must not match `lib`.'],
    why: 'The `files` whitelist is the safest way to control what you publish: anything not listed stays private, including `.env` files. The third case shows the danger of no whitelist: a `.env` file gets published. Matching on `entry + "/"` avoids the classic prefix bug where `lib` also matches `library.js`.',
    skills: ['dependency-management'],
  }),
  matchEx({
    slug: 'match-fields',
    prompt: 'Match each `package.json` field with what the toolchain uses it for.',
    pairs: [
      ['`exports`', 'Public entry points; hides unlisted files'],
      ['`bin`', 'Commands linked into node_modules/.bin'],
      ['`engines`', 'Supported Node.js versions'],
      ['`files`', 'Whitelist of what gets published'],
      ['`peerDependencies`', 'Packages the host project must provide'],
      ['`private`', 'Blocks npm publish'],
    ],
    hints: ['Think about which tool reads each field: Node, npm install, or npm publish.'],
    explanation: '`exports` is read by Node when resolving imports, `bin` and dependency sections by `npm install`, and `files` and `private` by `npm publish`. `engines` is advisory by default: npm warns but installs anyway unless `engine-strict` is set.',
  }),
  parsonsEx({
    slug: 'parsons-production-deps', title: 'Collect runtime dependencies',
    prompt: 'Arrange the lines into `productionDeps(pkg)`, which returns the sorted names a production install needs.',
    lines: [
      'function productionDeps(pkg) {',
      '  const names = new Set();',
      '  for (const section of [pkg.dependencies, pkg.optionalDependencies]) {',
      '    for (const name of Object.keys(section ?? {})) names.add(name);',
      '  }',
      '  return [...names].sort();',
      '}',
    ],
    distractors: ['  for (const section of [pkg.dependencies, pkg.devDependencies]) {'],
    hints: ['Dev dependencies are not installed in production.'],
    explanation: 'The outer loop walks the two runtime sections, the inner loop collects names into a `Set` so duplicates disappear, and the result is sorted for a stable order. The distractor includes `devDependencies`, which a production install skips.',
    skills: ['dependency-management'],
  }),
  spotEx({
    slug: 'spot-jest-in-deps', title: 'A bloated production image',
    prompt: 'The production Docker image runs `npm ci --omit=dev`, yet it still contains the whole test framework and its hundreds of dependencies. Click the line that causes it.',
    code: code`
      {
        "name": "orders-service",
        "private": true,
        "scripts": { "start": "node src/server.js", "test": "jest" },
        "dependencies": {
          "express": "^4.19.2",
          "jest": "^29.7.0",
          "pg": "^8.11.0"
        },
        "devDependencies": {
          "eslint": "^9.2.0"
        }
      }`,
    bugLines: [7],
    hints: ['Which listed package is only used by `npm test`?'],
    explanation: '`jest` is listed under `dependencies`, so `--omit=dev` still installs it. Moving it to `devDependencies` removes it, and everything it pulls in, from the production install. The `test` script on line 4 is fine; it only runs during development and CI.',
    skills: ['debugging', 'dependency-management'],
  }),
  tested({
    slug: 'validate-manifest', title: 'Challenge: validate a manifest', difficulty: 3,
    prompt: [
      'Export `validateManifest(pkg)` returning an array of error strings, in this order (return `[]` when valid):',
      '1. `"name is required"` if `name` is missing, or `"name is invalid"` if it breaks the rules: at most 214 chars; optional `@scope/` prefix; scope and name use only `a-z 0-9 - . _ ~`; the name part must not start with `.` or `_`.',
      '2. `"version is required"` if missing, or `"version is not valid semver"` unless it looks like `MAJOR.MINOR.PATCH` with optional `-prerelease` (numbers without leading zeros).',
      '3. For each of `dependencies`, `devDependencies`, `peerDependencies`, `optionalDependencies` (in that order) that is present but not a plain object (arrays and `null` are not): `"<field> must be an object"`.',
      '4. For each name in both `dependencies` and `devDependencies`, sorted: `"<name> is in both dependencies and devDependencies"` (only check when both are objects).',
      '5. For each script whose value is not a string, in key order: `"script <key> must be a string"`.',
      '6. If `type` is present but not `"module"` or `"commonjs"`: `\'type must be "module" or "commonjs"\'`.',
    ].join('\n'),
    fn: 'validateManifest', params: 'pkg',
    sol: code`
      export function validateManifest(pkg) {
        const errors = [];
        const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
        const part = /^[a-z0-9._~-]+$/;
        const validName = (n) => {
          if (typeof n !== 'string' || n.length > 214) return false;
          let name = n;
          if (n.startsWith('@')) {
            const [scope, rest, extra] = n.slice(1).split('/');
            if (extra !== undefined || !scope || !part.test(scope) || rest === undefined) return false;
            name = rest;
          } else if (n.includes('/')) return false;
          return part.test(name) && !/^[._]/.test(name);
        };
        if (pkg.name === undefined) errors.push('name is required');
        else if (!validName(pkg.name)) errors.push('name is invalid');
        if (pkg.version === undefined) errors.push('version is required');
        else if (!/^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(-[0-9A-Za-z.-]+)?$/.test(String(pkg.version))) errors.push('version is not valid semver');
        for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
          if (pkg[field] !== undefined && !isObj(pkg[field])) errors.push(field + ' must be an object');
        }
        if (isObj(pkg.dependencies) && isObj(pkg.devDependencies)) {
          const both = Object.keys(pkg.dependencies).filter((n) => Object.hasOwn(pkg.devDependencies, n)).sort();
          for (const n of both) errors.push(n + ' is in both dependencies and devDependencies');
        }
        for (const [key, value] of Object.entries(pkg.scripts ?? {})) {
          if (typeof value !== 'string') errors.push('script ' + key + ' must be a string');
        }
        if (pkg.type !== undefined && pkg.type !== 'module' && pkg.type !== 'commonjs') errors.push('type must be "module" or "commonjs"');
        return errors;
      }`,
    tests: [
      ['a valid manifest has no errors', `assert.deepStrictEqual(mod.validateManifest({ name: '@acme/kit', version: '1.0.0-beta.1', type: 'module', dependencies: { a: '1' }, devDependencies: { b: '2' }, scripts: { test: 'node --test' } }), []);`],
      ['name and version checks', `assert.deepStrictEqual(mod.validateManifest({}), ['name is required', 'version is required']);
assert.deepStrictEqual(mod.validateManifest({ name: 'My App', version: '1.0' }), ['name is invalid', 'version is not valid semver']);
assert.deepStrictEqual(mod.validateManifest({ name: '_x', version: '01.0.0' }), ['name is invalid', 'version is not valid semver']);
assert.deepStrictEqual(mod.validateManifest({ name: '@scope/ok', version: '0.0.1' }), []);`],
      ['dependency sections must be objects', `assert.deepStrictEqual(mod.validateManifest({ name: 'a', version: '1.0.0', dependencies: ['x'], peerDependencies: null, devDependencies: 'y' }), ['dependencies must be an object', 'devDependencies must be an object', 'peerDependencies must be an object']);`],
      ['duplicates across sections, sorted', `assert.deepStrictEqual(mod.validateManifest({ name: 'a', version: '1.0.0', dependencies: { zod: '3', axios: '1', pg: '8' }, devDependencies: { zod: '3', axios: '1' } }), ['axios is in both dependencies and devDependencies', 'zod is in both dependencies and devDependencies']);`],
      ['scripts and type', `assert.deepStrictEqual(mod.validateManifest({ name: 'a', version: '1.0.0', scripts: { build: 'tsc', test: ['jest'], lint: 3 }, type: 'esm' }), ['script test must be a string', 'script lint must be a string', 'type must be "module" or "commonjs"']);`],
    ],
    hints: ['Push errors into one array, check by check, in the order listed.', 'A plain object check: `typeof v === "object" && v !== null && !Array.isArray(v)`.', 'Split a scoped name on `/` and validate each part.'],
    why: 'Validating a manifest before publishing catches mistakes that otherwise surface later as confusing install failures. Collecting every error in a fixed order, instead of stopping at the first, gives users one complete report, and a stable order makes the output testable.',
    skills: ['crud-validation', 'dependency-management'],
  }),
  tested({
    slug: 'publish-readiness', title: 'Is this package ready to publish?',
    prompt: [
      'A different check, run right before `npm publish`. Export `publishProblems(pkg)` returning an array of strings in this order:',
      '1. `"package is private"` if `private` is `true`;',
      '2. `"missing license"` if there is no `license`;',
      '3. `"no files whitelist"` if there is no `files` array;',
      '4. `"no entry point"` if there is neither `main` nor `exports`;',
      '5. for each entry of `dependencies` (key order) whose spec starts with `file:`, `link:`, or `workspace:`: `"dependency <name> uses local spec <spec>"`.',
    ].join('\n'),
    fn: 'publishProblems', params: 'pkg',
    sol: code`
      export function publishProblems(pkg) {
        const out = [];
        if (pkg.private === true) out.push('package is private');
        if (!pkg.license) out.push('missing license');
        if (!Array.isArray(pkg.files)) out.push('no files whitelist');
        if (pkg.main === undefined && pkg.exports === undefined) out.push('no entry point');
        for (const [name, spec] of Object.entries(pkg.dependencies ?? {})) {
          if (/^(file|link|workspace):/.test(spec)) out.push('dependency ' + name + ' uses local spec ' + spec);
        }
        return out;
      }`,
    tests: [
      ['a ready package', `assert.deepStrictEqual(mod.publishProblems({ name: 'a', license: 'MIT', files: ['dist'], exports: './dist/index.js', dependencies: { zod: '^3.0.0' } }), []);`],
      ['everything wrong', `assert.deepStrictEqual(mod.publishProblems({ private: true, dependencies: { core: 'workspace:*', ui: 'file:../ui', zod: '^3', x: 'link:../x' } }), ['package is private', 'missing license', 'no files whitelist', 'no entry point', 'dependency core uses local spec workspace:*', 'dependency ui uses local spec file:../ui', 'dependency x uses local spec link:../x']);`],
      ['main alone is an entry point', `assert.deepStrictEqual(mod.publishProblems({ license: 'ISC', files: [], main: 'index.js' }), []);`],
    ],
    hints: ['Check each rule in order and push a message when it fails.', 'A regex like `/^(file|link|workspace):/` catches local specs.'],
    why: 'Local specs such as `file:../ui` work on your machine but point to nothing for anyone who installs from the registry, so they must be replaced before publishing. This pre-publish check looks at the manifest from the consumer\'s side, while the challenge validated its basic shape.',
    skills: ['dependency-management', 'crud-validation'],
    reviewOf: `${C}/package-json/validate-manifest`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const semver = lesson('semver', 'Semantic Versioning', `
## Version numbers with a promise

A semver version is \`MAJOR.MINOR.PATCH\`, optionally followed by a **prerelease** tag: \`2.4.1\`, \`3.0.0-beta.2\`.

- **PATCH**: bug fixes only. Safe to take.
- **MINOR**: new features that do not break existing code.
- **MAJOR**: breaking changes. Read the changelog first.
- **Prerelease** (\`-alpha.1\`, \`-rc.0\`): comes *before* the release it names, so \`3.0.0-rc.1 < 3.0.0\`.

Ranges in \`package.json\` say which versions you accept:

| range | means | for \`1.2.3\` |
|---|---|---|
| \`^1.2.3\` | same major | \`>=1.2.3 <2.0.0\` |
| \`~1.2.3\` | same minor | \`>=1.2.3 <1.3.0\` |
| \`1.2.x\` | any patch | \`>=1.2.0 <1.3.0\` |
| \`>=1.2.3 <1.5.0\` | both comparators | (space means AND) |
| \`^1.0.0 \\|\\| ^2.0.0\` | either set | (\`\\|\\|\` means OR) |

Below 1.0.0, the caret is stricter, because 0.x releases may break in a minor: \`^0.2.3\` means \`<0.3.0\`, and \`^0.0.3\` means \`<0.0.4\`.

### Worked example: comparing versions

\`\`\`js
compare('1.10.0', '1.9.0');        // 1: compare numbers, not strings
compare('2.0.0-rc.1', '2.0.0');    // -1: a prerelease is lower
compare('1.0.0-alpha.2', '1.0.0-alpha.10'); // -1: numeric identifiers compare as numbers
compare('1.0.0-alpha', '1.0.0-beta');       // -1: text identifiers compare as strings
\`\`\`

1. Compare \`major\`, then \`minor\`, then \`patch\` **as numbers**. The first difference decides.
2. If they tie, a version *without* a prerelease is greater.
3. Otherwise compare prerelease identifiers left to right: numbers numerically, text by ASCII order, a number is lower than text, and a shorter list is lower if all shared parts tie.

### Common mistakes

- Sorting versions as strings: \`"1.10.0" < "1.9.0"\` alphabetically.
- Forgetting the 0.x caret rule and accepting a breaking \`0.3.0\`.
- Assuming a range like \`^1.2.3\` matches \`1.3.0-beta.1\`. By default, prereleases only match ranges that mention a prerelease of the same \`major.minor.patch\`.
`, [
  quiz({
    slug: 'quiz-caret-zero',
    prompt: 'Which version does the range `^0.4.2` accept?',
    options: ['0.4.9', '0.5.0', '1.0.0', '0.4.1'],
    answer: 0,
    hints: ['Below 1.0.0, the caret locks the minor number.'],
    explanation: 'For 0.x versions the minor number acts like a major, so `^0.4.2` means `>=0.4.2 <0.5.0`. Only `0.4.9` is in that window; `0.4.1` is below the lower bound.',
  }),
  outputEx({
    slug: 'out-string-sort',
    prompt: 'This code sorts version strings with the default `sort()`. Predict what it prints.',
    code: code`
      const versions = ['1.9.0', '1.10.0', '1.2.0', '10.0.0', '2.0.0'];
      console.log(versions.sort().join(' '));
      const numeric = [...versions].sort((a, b) => {
        const pa = a.split('.').map(Number);
        const pb = b.split('.').map(Number);
        return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2];
      });
      console.log(numeric.join(' '));`,
    hints: ['The default sort compares strings character by character.'],
    explanation: 'String sorting compares character by character, so `"10.0.0"` sorts before `"2.0.0"` and `"1.10.0"` before `"1.2.0"`. Splitting into numbers and comparing major, then minor, then patch gives the true order.',
  }),
  flashcard({
    slug: 'card-semver-parts',
    front: 'In `MAJOR.MINOR.PATCH`, which part do you bump for a backwards-compatible new feature?',
    back: '**MINOR** (and reset PATCH to 0). PATCH is for bug fixes, MAJOR for breaking changes.',
    explanation: 'The whole range system depends on publishers bumping the right number: `^` ranges trust that minor releases do not break you.',
  }),
  stepsEx({
    slug: 'worked-caret-expand',
    title: 'Expanding caret ranges',
    prompt: 'Turn caret ranges into explicit comparator pairs, one case at a time.',
    steps: [
      { text: 'Rule: `^X.Y.Z` allows changes that do not modify the **left-most non-zero** part. For `^2.4.1`, that part is the major `2`.',
        question: 'What does `^2.4.1` expand to?', options: ['`>=2.4.1 <3.0.0`', '`>=2.4.1 <2.5.0`', '`>=2.0.0 <3.0.0`'], answer: 0 },
      { text: '`^2.4.1` becomes `>=2.4.1 <3.0.0`: any 2.x at or above 2.4.1. Now `^0.4.1`: the major is zero, so the left-most non-zero part is the minor `4`.',
        question: 'What does `^0.4.1` expand to?', options: ['`>=0.4.1 <1.0.0`', '`>=0.4.1 <0.5.0`', '`>=0.4.1 <0.4.2`'], answer: 1 },
      { text: '`^0.4.1` becomes `>=0.4.1 <0.5.0`. Now `^0.0.7`: both major and minor are zero, so the patch is the left-most non-zero part.',
        question: 'What does `^0.0.7` expand to?', options: ['`>=0.0.7 <0.1.0`', '`>=0.0.7 <1.0.0`', '`>=0.0.7 <0.0.8`'], answer: 2 },
      { text: '`^0.0.7` becomes `>=0.0.7 <0.0.8`, which only matches `0.0.7` itself. In code:\n\n```js\nconst upper = major > 0 ? `${major + 1}.0.0`\n  : minor > 0 ? `0.${minor + 1}.0`\n  : `0.0.${patch + 1}`;\n```' },
    ],
    hints: ['Find the first part, from the left, that is not zero.'],
    explanation: 'The caret trusts the publisher not to break you within the part that signals breaking changes. For 1.0.0 and later that is the major; for 0.x it shifts right, because early packages often break in minor releases.',
  }),
  drill({
    slug: 'parse-semver', title: 'Parse a version',
    prompt: [
      'Export `parseSemver(v)`. Return `{ major, minor, patch, prerelease }` or `null` if `v` is not valid.',
      '- An optional leading `v` is allowed; surrounding spaces are trimmed.',
      '- Numbers have no leading zeros (`01.0.0` is invalid).',
      '- `prerelease` is an array of the dot-separated identifiers after `-`; purely numeric identifiers become numbers. It is `[]` if there is none.',
      '- Build metadata after `+` is allowed and ignored.',
    ].join('\n'),
    fn: 'parseSemver', params: 'v',
    sol: code`
      export function parseSemver(v) {
        const m = /^v?(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-([0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?(?:\\+[0-9A-Za-z.-]+)?$/.exec(String(v).trim());
        if (!m) return null;
        const prerelease = m[4] ? m[4].split('.').map((id) => (/^\\d+$/.test(id) ? Number(id) : id)) : [];
        return { major: +m[1], minor: +m[2], patch: +m[3], prerelease };
      }`,
    cases: [
      [['1.2.3'], { major: 1, minor: 2, patch: 3, prerelease: [] }],
      [['v10.0.1'], { major: 10, minor: 0, patch: 1, prerelease: [] }],
      [['2.0.0-rc.1'], { major: 2, minor: 0, patch: 0, prerelease: ['rc', 1] }],
      [['1.0.0-alpha.beta+build.5'], { major: 1, minor: 0, patch: 0, prerelease: ['alpha', 'beta'] }],
      [[' 0.0.4 '], { major: 0, minor: 0, patch: 4, prerelease: [] }],
      [['1.2'], null],
      [['01.2.3'], null],
      [['1.2.3.4'], null],
      [['latest'], null],
    ],
    hints: ['One regex with capture groups for the three numbers and the prerelease does most of the work.', '`(0|[1-9]\\d*)` matches a number without leading zeros.'],
    why: 'Parsing once into numbers is what makes everything else correct: compare numbers, not strings. Converting numeric prerelease identifiers up front means `alpha.10` can later compare as greater than `alpha.2`.',
    skills: ['semver'],
  }),
  drill({
    slug: 'compare-semver', title: 'Compare two versions',
    prompt: 'Export `compareSemver(a, b)` returning `-1`, `0`, or `1`. Compare major, minor, patch numerically. On a tie, a release is greater than a prerelease; two prereleases compare identifier by identifier (numbers numerically and lower than text, text by ASCII order, shorter list lower when the shared parts tie). Build metadata is ignored. Inputs are valid versions.',
    fn: 'compareSemver', params: 'a, b',
    sol: PARSE + '\n' + CMP + '\n' + code`
      export function compareSemver(a, b) {
        return cmp(parse(a), parse(b));
      }`,
    cases: [
      [['1.10.0', '1.9.0'], 1],
      [['1.2.3', '1.2.3'], 0],
      [['0.9.9', '1.0.0'], -1],
      [['2.0.0-rc.1', '2.0.0'], -1],
      [['1.0.0-alpha.2', '1.0.0-alpha.10'], -1],
      [['1.0.0-alpha', '1.0.0-beta'], -1],
      [['1.0.0-alpha', '1.0.0-alpha.1'], -1],
      [['1.0.0-1', '1.0.0-alpha'], -1],
      [['1.0.0+build.9', '1.0.0+build.1'], 0],
      [['3.0.0', '2.99.99'], 1],
    ],
    hints: ['Parse both into numbers first.', 'Loop over `major`, `minor`, `patch`; return at the first difference.', 'Handle "one has a prerelease, the other does not" before comparing identifiers.'],
    why: 'Every other semver operation (sorting, range checks, picking the newest) is built on this comparison. The prerelease rules make `1.0.0-alpha < 1.0.0-alpha.1 < 1.0.0-beta < 1.0.0-rc.1 < 1.0.0`, which is the order release candidates are meant to go in.',
    skills: ['semver'],
  }),
  drill({
    slug: 'sort-versions', title: 'Sort versions, newest last',
    prompt: 'Export `sortVersions(list)` returning a new array of the valid versions in ascending semver order. Drop strings that are not valid `MAJOR.MINOR.PATCH[-prerelease]` versions. Do not mutate the input.',
    fn: 'sortVersions', params: 'list',
    sol: PARSE + '\n' + CMP + '\n' + code`
      export function sortVersions(list) {
        return list.filter((v) => parse(v)).sort((a, b) => cmp(parse(a), parse(b)));
      }`,
    cases: [
      [[['1.10.0', '1.2.0', '1.9.0']], ['1.2.0', '1.9.0', '1.10.0']],
      [[['2.0.0', '2.0.0-rc.1', '2.0.0-beta.3', '1.5.0']], ['1.5.0', '2.0.0-beta.3', '2.0.0-rc.1', '2.0.0']],
      [[['latest', '0.1.0', '1.x', '0.0.9']], ['0.0.9', '0.1.0']],
      [[[]], []],
    ],
    hints: ['Filter with your parser, then sort with your comparator.', '`filter` returns a new array, so sorting it does not touch the input.'],
    why: 'A comparator that returns negative, zero, or positive plugs straight into `Array.prototype.sort`. Filtering first creates the new array, so the in-place sort does not mutate the caller\'s list, and dist-tags like `latest` or ranges like `1.x` are excluded.',
    skills: ['semver'],
  }),
  drill({
    slug: 'bump-version', title: 'Bump a version like npm version',
    prompt: [
      'Export `bumpVersion(v, kind)` where `kind` is `"major"`, `"minor"`, or `"patch"`. Return the new version string, following npm\'s rules for prereleases:',
      '- `patch`: if `v` has a prerelease, drop it (`1.2.3-rc.1` → `1.2.3`); otherwise patch + 1.',
      '- `minor`: if patch is 0 and there is a prerelease, drop it (`1.3.0-rc.1` → `1.3.0`); otherwise minor + 1 and patch 0.',
      '- `major`: if minor and patch are 0 and there is a prerelease, drop it; otherwise major + 1, minor and patch 0.',
    ].join('\n'),
    fn: 'bumpVersion', params: 'v, kind',
    sol: code`
      export function bumpVersion(v, kind) {
        const [core, pre] = v.split('-');
        let [major, minor, patch] = core.split('.').map(Number);
        const hasPre = pre !== undefined;
        if (kind === 'patch') { if (!hasPre) patch += 1; }
        else if (kind === 'minor') { if (!(hasPre && patch === 0)) { minor += 1; patch = 0; } }
        else if (kind === 'major') { if (!(hasPre && minor === 0 && patch === 0)) { major += 1; minor = 0; patch = 0; } }
        return major + '.' + minor + '.' + patch;
      }`,
    cases: [
      [['1.2.3', 'patch'], '1.2.4'],
      [['1.2.3', 'minor'], '1.3.0'],
      [['1.2.3', 'major'], '2.0.0'],
      [['1.2.3-rc.1', 'patch'], '1.2.3'],
      [['1.3.0-rc.1', 'minor'], '1.3.0'],
      [['1.2.3-rc.1', 'minor'], '1.3.0'],
      [['2.0.0-beta.4', 'major'], '2.0.0'],
      [['2.1.0-beta', 'major'], '3.0.0'],
      [['0.9.9', 'minor'], '0.10.0'],
    ],
    hints: ['Split off the prerelease first.', 'A prerelease of exactly the target version is finished by dropping the tag.'],
    why: 'A prerelease such as `2.0.0-beta.4` is a preview *of* `2.0.0`, so "bump major" means "release it", not "go to 3.0.0". Only when the prerelease is for a version below the target does the number increase. Getting this wrong skips a version users were waiting for.',
    skills: ['semver'],
  }),
  drill({
    slug: 'expand-shorthand', title: 'Expand ^ and ~ ranges',
    prompt: 'Export `expandRange(range)` for a caret (`^X.Y.Z`) or tilde (`~X.Y.Z`) range on a release version. Return the explicit form `">=X.Y.Z <UPPER"`. Caret: bump the left-most non-zero part (all zeros → bump patch). Tilde: bump the minor.',
    fn: 'expandRange', params: 'range',
    sol: code`
      export function expandRange(range) {
        const op = range[0];
        const [major, minor, patch] = range.slice(1).split('.').map(Number);
        let upper;
        if (op === '~') upper = major + '.' + (minor + 1) + '.0';
        else if (major > 0) upper = (major + 1) + '.0.0';
        else if (minor > 0) upper = '0.' + (minor + 1) + '.0';
        else upper = '0.0.' + (patch + 1);
        return '>=' + major + '.' + minor + '.' + patch + ' <' + upper;
      }`,
    cases: [
      [['^1.2.3'], '>=1.2.3 <2.0.0'],
      [['^0.2.3'], '>=0.2.3 <0.3.0'],
      [['^0.0.3'], '>=0.0.3 <0.0.4'],
      [['~1.2.3'], '>=1.2.3 <1.3.0'],
      [['~0.0.3'], '>=0.0.3 <0.1.0'],
      [['^10.0.0'], '>=10.0.0 <11.0.0'],
    ],
    hints: ['Read the operator from the first character.', 'For a caret, check `major > 0`, then `minor > 0`, then fall back to the patch.'],
    why: 'Expanding shorthand into plain comparators reduces every range to one simple check: "is the version at least this and below that?". Note that tilde does not have the zero rule: `~0.0.3` still allows any `0.0.x` at or above 3.',
    skills: ['semver'],
  }),
  tested({
    slug: 'satisfies', title: 'Does a version satisfy a range?',
    prompt: [
      'Export `satisfies(version, range)` returning a boolean. `range` is one or more space-separated parts, all of which must hold:',
      '- comparators `>=V`, `>V`, `<=V`, `<V`, `=V`;',
      '- a bare version `V` (means `=V`);',
      '- `^V` and `~V` (expand them as in the previous exercise).',
      'All versions in this exercise are releases (`MAJOR.MINOR.PATCH`).',
    ].join('\n'),
    fn: 'satisfies', params: 'version, range',
    sol: code`
      const nums = (v) => v.split('.').map(Number);
      const cmp = (a, b) => {
        const x = nums(a), y = nums(b);
        for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
        return 0;
      };
      function expand(part) {
        if (part[0] === '^' || part[0] === '~') {
          const v = part.slice(1);
          const [M, m, p] = nums(v);
          const upper = part[0] === '~' ? M + '.' + (m + 1) + '.0' : M > 0 ? (M + 1) + '.0.0' : m > 0 ? '0.' + (m + 1) + '.0' : '0.0.' + (p + 1);
          return [['>=', v], ['<', upper]];
        }
        const [, op = '=', v] = /^(>=|<=|>|<|=)?(.+)$/.exec(part);
        return [[op, v]];
      }
      const ok = { '>=': (c) => c >= 0, '>': (c) => c > 0, '<=': (c) => c <= 0, '<': (c) => c < 0, '=': (c) => c === 0 };
      export function satisfies(version, range) {
        return range.trim().split(/\\s+/).flatMap(expand).every(([op, v]) => ok[op](cmp(version, v)));
      }`,
    tests: [
      ['caret and tilde', `assert.equal(mod.satisfies('1.4.0', '^1.2.3'), true); assert.equal(mod.satisfies('2.0.0', '^1.2.3'), false); assert.equal(mod.satisfies('0.2.9', '^0.2.3'), true); assert.equal(mod.satisfies('0.3.0', '^0.2.3'), false); assert.equal(mod.satisfies('1.2.9', '~1.2.3'), true); assert.equal(mod.satisfies('1.3.0', '~1.2.3'), false);`],
      ['comparator sets are AND', `assert.equal(mod.satisfies('1.5.0', '>=1.2.0 <2.0.0'), true); assert.equal(mod.satisfies('2.0.0', '>=1.2.0 <2.0.0'), false); assert.equal(mod.satisfies('1.2.0', '>1.2.0'), false); assert.equal(mod.satisfies('1.2.0', '<=1.2.0'), true);`],
      ['exact versions', `assert.equal(mod.satisfies('1.2.3', '1.2.3'), true); assert.equal(mod.satisfies('1.2.4', '=1.2.3'), false);`],
      ['numbers, not strings', `assert.equal(mod.satisfies('1.10.0', '>1.9.0'), true); assert.equal(mod.satisfies('10.0.0', '<9.0.0'), false);`],
    ],
    hints: ['Turn every part into a list of `[operator, version]` pairs first.', 'Then every pair must pass: compare and check the sign.'],
    why: 'Reducing every range syntax to `[operator, version]` comparators means one tiny comparison table decides everything. npm\'s real `semver` package works the same way: it "desugars" `^`, `~`, x-ranges, and hyphens into comparator sets before testing.',
    skills: ['semver'],
  }),
  parsonsEx({
    slug: 'parsons-compare-core', title: 'Compare the numeric parts',
    prompt: 'Arrange the lines so `compareCore(a, b)` compares two parsed versions by major, then minor, then patch, returning -1, 0, or 1.',
    lines: [
      'function compareCore(a, b) {',
      '  for (const key of ["major", "minor", "patch"]) {',
      '    if (a[key] !== b[key]) {',
      '      return a[key] < b[key] ? -1 : 1;',
      '    }',
      '  }',
      '  return 0;',
      '}',
    ],
    distractors: ['  return String(a) < String(b) ? -1 : 1;'],
    hints: ['Return only at the first difference; 0 only after the loop finishes.'],
    explanation: 'The loop checks the parts in order of importance and returns at the first difference, so a major difference outranks everything after it. Only if all three tie does the function return 0. The distractor compares strings, which is exactly the bug that puts `1.10.0` before `1.9.0`.',
    skills: ['semver'],
  }),
  spotEx({
    slug: 'spot-caret-zero', title: 'A breaking 0.x upgrade slipped in',
    prompt: 'A project depends on `"left-tools": "^0.3.1"`. The resolver below accepted `0.4.0`, which contains breaking changes, as satisfying the range. Click the buggy line.',
    code: code`
      function caretUpper(version) {
        const [major, minor, patch] = version.split('.').map(Number);
        if (major > 0) return \`\${major + 1}.0.0\`;
        if (minor >= 0) return \`\${major + 1}.0.0\`;
        return \`0.0.\${patch + 1}\`;
      }
      function satisfiesCaret(v, base) {
        return compare(v, base) >= 0 && compare(v, caretUpper(base)) < 0;
      }`,
    bugLines: [4],
    hints: ['For `0.3.1`, which branch runs and what upper bound does it return?'],
    explanation: 'For `0.3.1`, line 4 runs and returns `1.0.0`, so anything up to `0.99.x` is accepted. The 0.x rule needs `if (minor > 0)` returning `0.${minor + 1}.0`. The condition is also wrong (`>= 0` is always true, which makes line 5 unreachable), but the fix is on that one line.',
    skills: ['debugging', 'semver'],
  }),
  fillEx({
    slug: 'fill-semver-meaning', title: 'What each bump promises', mode: 'text',
    prompt: 'Fill in the blanks with one word each.',
    template: 'A ___ release fixes bugs without changing the API. A ___ release adds features in a backwards-compatible way. A ___ release may break existing code. A version like 3.0.0-rc.1 is a ___, and it sorts before 3.0.0.',
    blanks: [['patch'], ['minor'], ['major'], ['prerelease', 'pre-release']],
    hints: ['The three numbers are, in order, MAJOR.MINOR.PATCH.'],
    explanation: 'Semver is a promise about compatibility: patch is safe, minor is additive, major can break. Prereleases let you publish previews that ranges like `^2.0.0` will not install by accident.',
  }),
  tested({
    slug: 'satisfies-full', title: 'Challenge: full range support', difficulty: 3,
    prompt: [
      'Export `satisfiesFull(version, range)`. Support everything from `satisfies`, plus:',
      '- `||` between comparator sets (OR); an empty set or `*` matches any release;',
      '- x-ranges: `1`, `1.x`, `1.2`, `1.2.x`, `1.2.*` (`x`, `X`, `*`, or missing parts are wildcards): `1.2.x` means `>=1.2.0 <1.3.0`, `1.x` means `>=1.0.0 <2.0.0`;',
      '- hyphen ranges `A - B`: `>=A` and `<=B`; if `B` is partial, like `2.3`, use `<2.4.0` instead;',
      '- prerelease versions: besides passing every comparator, a prerelease version only matches a set if some comparator in that set uses a prerelease with the same `major.minor.patch`.',
      'Return `false` for an invalid version. `^` and `~` are always followed by a full version.',
    ].join('\n'),
    fn: 'satisfiesFull', params: 'version, range',
    sol: PARSE + '\n' + CMP + '\n' + code`
      const isWild = (p) => p === undefined || p === 'x' || p === 'X' || p === '*';
      // Bounds for a possibly partial version: { min, max } (max exclusive) or { exact }.
      function xRange(text) {
        const parts = text.split('.');
        const full = parse(text);
        if (full) return { exact: full };
        const [M, m] = parts;
        const v = (a, b, c) => ({ major: a, minor: b, patch: c, prerelease: [] });
        if (isWild(M) || M === '') return {};
        if (isWild(m)) return { min: v(+M, 0, 0), max: v(+M + 1, 0, 0) };
        return { min: v(+M, +m, 0), max: v(+M, +m + 1, 0) };
      }
      function one(token) {
        if (token[0] === '^' || token[0] === '~') {
          const b = parse(token.slice(1));
          const upper = token[0] === '~' ? { major: b.major, minor: b.minor + 1, patch: 0 }
            : b.major > 0 ? { major: b.major + 1, minor: 0, patch: 0 }
            : b.minor > 0 ? { major: 0, minor: b.minor + 1, patch: 0 }
            : { major: 0, minor: 0, patch: b.patch + 1 };
          return [['>=', b], ['<', { ...upper, prerelease: [] }]];
        }
        const m = /^(>=|<=|>|<|=)(.+)$/.exec(token);
        if (m) return [[m[1], parse(m[2])]];
        const r = xRange(token);
        if (r.exact) return [['=', r.exact]];
        return [...(r.min ? [['>=', r.min]] : []), ...(r.max ? [['<', r.max]] : [])];
      }
      function toSet(text) {
        const hy = /^(\\S+)\\s+-\\s+(\\S+)$/.exec(text);
        if (hy) {
          const lo = xRange(hy[1]), hi = xRange(hy[2]);
          const out = [];
          if (lo.exact || lo.min) out.push(['>=', lo.exact ?? lo.min]);
          if (hi.exact) out.push(['<=', hi.exact]); else if (hi.max) out.push(['<', hi.max]);
          return out;
        }
        return text === '' ? [] : text.split(/\\s+/).flatMap(one);
      }
      const ok = { '>=': (c) => c >= 0, '>': (c) => c > 0, '<=': (c) => c <= 0, '<': (c) => c < 0, '=': (c) => c === 0 };
      export function satisfiesFull(version, range) {
        const v = parse(version);
        if (!v) return false;
        return range.split('||').some((setText) => {
          const set = toSet(setText.trim());
          if (!set.every(([op, c]) => ok[op](cmp(v, c)))) return false;
          if (v.prerelease.length === 0) return true;
          return set.some(([, c]) => c.prerelease.length > 0 && c.major === v.major && c.minor === v.minor && c.patch === v.patch);
        });
      }`,
    tests: [
      ['caret, tilde, comparators', `for (const [v, r, want] of [['1.2.5', '^1.2.3', true], ['2.0.0', '^1.2.3', false], ['0.2.9', '^0.2.3', true], ['0.0.4', '^0.0.3', false], ['1.2.9', '~1.2.3', true], ['1.3.0', '~1.2.3', false], ['1.5.0', '>1.2.0 <=1.5.0', true], ['1.5.0', '=1.5.0', true]]) assert.equal(mod.satisfiesFull(v, r), want, v + ' vs ' + r);`],
      ['x-ranges and stars', `for (const [v, r, want] of [['1.9.9', '1.x', true], ['2.0.0', '1.x', false], ['1.2.7', '1.2', true], ['1.3.0', '1.2.X', false], ['1.0.0', '1', true], ['3.4.5', '*', true], ['0.0.1', '', true], ['1.2.0', '1.2.*', true]]) assert.equal(mod.satisfiesFull(v, r), want, v + ' vs ' + r);`],
      ['hyphen ranges', `for (const [v, r, want] of [['2.3.9', '1.2.3 - 2.3', true], ['2.4.0', '1.2.3 - 2.3', false], ['1.2.2', '1.2.3 - 2.3', false], ['2.3.4', '1.2.3 - 2.3.4', true], ['2.3.5', '1.2.3 - 2.3.4', false], ['1.0.0', '1 - 2', true], ['2.9.9', '1 - 2', true], ['3.0.0', '1 - 2', false]]) assert.equal(mod.satisfiesFull(v, r), want, v + ' vs ' + r);`],
      ['OR between sets', `assert.equal(mod.satisfiesFull('3.1.0', '^1.0.0 || ^3.0.0'), true); assert.equal(mod.satisfiesFull('2.1.0', '^1.0.0 || ^3.0.0'), false); assert.equal(mod.satisfiesFull('1.0.0', '<0.5.0 || 1.x'), true);`],
      ['prerelease rules', `assert.equal(mod.satisfiesFull('1.2.4-beta.1', '^1.2.3'), false); assert.equal(mod.satisfiesFull('1.2.3-beta.2', '>=1.2.3-beta.1 <1.3.0'), true); assert.equal(mod.satisfiesFull('1.2.4-beta', '>=1.2.3-beta.1'), false); assert.equal(mod.satisfiesFull('2.0.0-rc.1', '^1.0.0'), false); assert.equal(mod.satisfiesFull('1.2.3-beta.1', '>=1.2.3-beta.2'), false);`],
      ['invalid versions never match', `assert.equal(mod.satisfiesFull('latest', '*'), false); assert.equal(mod.satisfiesFull('1.2', '1.x'), false);`],
    ],
    hints: ['Split on `||` first; each piece is an independent comparator set.', 'Write a helper that turns a partial version into `{ min, max }` bounds; x-ranges and hyphen ranges both use it.', 'Check the prerelease rule only after the comparators pass.'],
    why: 'This is the same "desugar, then compare" design the real `semver` package uses: every syntax becomes plain comparators, and one comparison function decides. The prerelease rule protects you from unstable builds: `^1.2.3` should never quietly install `1.3.0-beta`, but a range that names `1.2.3-beta.1` has opted in to prereleases of `1.2.3`.',
    skills: ['semver'],
  }),
  tested({
    slug: 'max-satisfying', title: 'Pick the newest matching version',
    prompt: [
      'This is the question `npm install` asks for every dependency. Export `maxSatisfying(versions, range)` returning the highest version in `versions` that satisfies `range`, or `null`.',
      'Support the range forms from `satisfies` (comparators, bare versions, `^`, `~`, space = AND). **Skip prerelease versions entirely.** `versions` may be in any order.',
    ].join('\n'),
    fn: 'maxSatisfying', params: 'versions, range',
    sol: code`
      const nums = (v) => v.split('.').map(Number);
      const cmp = (a, b) => {
        const x = nums(a), y = nums(b);
        for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
        return 0;
      };
      function expand(part) {
        if (part[0] === '^' || part[0] === '~') {
          const v = part.slice(1);
          const [M, m, p] = nums(v);
          const upper = part[0] === '~' ? M + '.' + (m + 1) + '.0' : M > 0 ? (M + 1) + '.0.0' : m > 0 ? '0.' + (m + 1) + '.0' : '0.0.' + (p + 1);
          return [['>=', v], ['<', upper]];
        }
        const [, op = '=', v] = /^(>=|<=|>|<|=)?(.+)$/.exec(part);
        return [[op, v]];
      }
      const ok = { '>=': (c) => c >= 0, '>': (c) => c > 0, '<=': (c) => c <= 0, '<': (c) => c < 0, '=': (c) => c === 0 };
      export function maxSatisfying(versions, range) {
        const comps = range.trim().split(/\\s+/).flatMap(expand);
        let best = null;
        for (const v of versions) {
          if (v.includes('-')) continue;
          if (!comps.every(([op, c]) => ok[op](cmp(v, c)))) continue;
          if (best === null || cmp(v, best) > 0) best = v;
        }
        return best;
      }`,
    tests: [
      ['picks the highest in range', `assert.equal(mod.maxSatisfying(['1.2.0', '1.9.3', '1.10.1', '2.0.0'], '^1.2.0'), '1.10.1');`],
      ['tilde and 0.x caret', `assert.equal(mod.maxSatisfying(['1.2.3', '1.2.9', '1.3.0'], '~1.2.0'), '1.2.9'); assert.equal(mod.maxSatisfying(['0.4.0', '0.4.7', '0.5.0'], '^0.4.0'), '0.4.7');`],
      ['skips prereleases', `assert.equal(mod.maxSatisfying(['2.0.0', '2.1.0-beta.1'], '^2.0.0'), '2.0.0');`],
      ['null when nothing matches', `assert.equal(mod.maxSatisfying(['1.0.0', '1.1.0'], '>=2.0.0'), null); assert.equal(mod.maxSatisfying([], '^1.0.0'), null);`],
      ['comparator sets', `assert.equal(mod.maxSatisfying(['3.0.0', '3.4.0', '3.5.0'], '>=3.0.0 <3.5.0'), '3.4.0');`],
    ],
    hints: ['Reuse your `satisfies` logic as a filter.', 'Track the best version seen so far with your comparator.'],
    why: 'Resolving a dependency means "newest version the range allows". That is why a fresh install without a lockfile can pick a different version than yesterday: a new release inside the range wins. Lockfiles (next module) exist to freeze this choice.',
    skills: ['semver', 'dependency-management'],
    reviewOf: `${C}/semver/satisfies-full`,
  }),
]);

export default module_('packages', 'package.json & Semver', [packageJson, semver]);
