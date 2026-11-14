import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { withExplain } from './explain.mjs';
import { importEffectItems } from './import-effects.mjs';

// ---------- Lesson: esm-imports-exports ----------

const esmLesson = lesson(
  'esm-imports-exports',
  'ES Modules: import & export',
  `
## One file, one module

Every \`.mjs\`/ESM file is a **module**: its top-level variables are private, and only what you \`export\` is visible outside. Two kinds of exports:

\`\`\`js
// math.js
export const TAU = 6.283185307179586;      // named export
export function double(n) { return n * 2; } // named export
export default function square(n) {         // THE default export (max one)
  return n * n;
}
\`\`\`

\`\`\`js
// app.js
import square, { TAU, double } from './math.js';
import { double as twice } from './math.js';   // rename on import
import * as math from './math.js';             // namespace object
math.double(2);      // 4
math.default(3);     // 9 — the default lives on the namespace as 'default'
\`\`\`

Line by line: named exports are imported inside \`{ }\` **by their exact names**; the default is imported bare, under **any name you like** (it's position, not name, that binds it). \`as\` renames a named import. \`import * as math\` bundles everything into one object — including the default export under the key \`default\`.

Re-exporting lets an \`index.js\` act as a public façade: \`export { double } from './math.js';\`

### How Node decides, and what a module is at run time

- A \`.mjs\` file is always ESM and \`.cjs\` is always CommonJS. A \`.js\` file is ESM when the nearest \`package.json\` says \`"type": "module"\`.
- A module is **evaluated once** per process and cached. Every importer gets the same instance, so a top-level \`const cache = new Map()\` is shared by all of them.
- Imports are **live bindings**: an importer sees the exporter's current value, and cannot assign to it.
- There is no \`__dirname\` in ESM. Locate files next to the module with \`new URL('./data.json', import.meta.url)\`, or \`import.meta.dirname\` (Node 20.11+).

### Importing must not do the work

Because a module body runs the first time anything imports it, **top-level code is a side effect of \`import\`**. A module that connects to a database, reads a file or calls \`app.listen(3000)\` at the top level does that for every test file, script and tool that merely wants one of its functions, and fails when the port or the database is not there:

\`\`\`js
// db.js
let db = null;                     // nothing happens on import
export function getDb() {
  db ??= connect(process.env.DATABASE_URL);   // the first caller connects
  return db;                       // every later caller shares it
}
\`\`\`

Line by line: importing \`db.js\` only defines \`getDb\`. The first call connects, and because the module is evaluated once, every importer that calls \`getDb()\` gets the same connection (a singleton for free). The entry point (\`server.js\`) is the one file allowed to start things: it imports \`createApp\` and calls \`listen\`.

### Loading modules at run time

\`import()\` is an expression that returns a promise of the module namespace, which is how plugins and rarely used heavy dependencies are loaded:

\`\`\`js
import { pathToFileURL } from 'node:url';

async function loadPlugin(file) {
  const ns = await import(pathToFileURL(file).href);   // a URL, not a raw path
  return ns.default;
}
\`\`\`

\`import()\` takes a URL or a specifier, not a file-system path: on Windows, \`import('C:\\\\plugins\\\\a.js')\` fails because \`C:\` looks like a URL scheme. \`pathToFileURL\` turns any absolute path into a \`file://\` URL on every platform.

### Common mistakes

- \`import { square } from './math.js'\` when \`square\` is the *default* export — named imports must match declared names, defaults don't have one.
- Leaving off the extension: \`'./math'\` works in bundlers but not in Node's ESM loader.
- Expecting \`export\` to copy values: imports are **live bindings** to the module's variables, not snapshots.
- Exporting every helper "in case": each export is an API someone may start depending on.
- Starting a server, a timer or a connection at the top level of a library module: every import now does it.
`,
  [
    quiz({
      slug: 'quiz-named-vs-default',
      skills: ['modules'],
      prompt: 'What is the key difference between importing a named export and a default export?',
      options: [
        'Named imports can be renamed with `as`, while default imports cannot be',
        'A named import must use the exported name; a default can use any',
        'Default exports load faster, because the loader needs no name lookup',
        'Named exports only work for functions; values need a default export',
      ],
      answer: 1,
      explanation:
        'Named exports bind by name: `import { double }` fails unless the module exported something called `double`. The default export is anonymous from the importer’s perspective — `import anything from "./math.js"` works, which is also why typos in default-import names go unnoticed.',
    }),
    quiz({
      slug: 'quiz-rename-import',
      prompt: 'Your file already has a local `double`, and you also need `double` from `./math.js`. Which import works?',
      options: [
        "`import { double: twice } from './math.js'`",
        "`import { double as twice } from './math.js'`",
        "`import twice from './math.js'`",
        "`import { twice } from './math.js'`",
      ],
      answer: 1,
      explanation:
        'The `as` keyword renames a named import: `{ double as twice }` binds the module’s `double` to the local name `twice`. The colon syntax is destructuring, not imports; the bare form grabs the default; and `{ twice }` asks for a named export that doesn’t exist.',
    }),
    quiz({
      slug: 'quiz-namespace-import',
      skills: ['modules'],
      prompt: "After `import * as utils from './utils.js'`, where is the module's default export?",
      options: [
        'It is lost — namespace imports skip the default',
        'It is spread into the namespace under its original variable name',
        "On `utils.default`",
        'On `utils[0]`',
      ],
      answer: 2,
      explanation:
        "A namespace import collects every export into one frozen object, keyed by export name — and the default export's name is literally `default`. That's also a reminder of what `export default x` really is: a named export with the reserved name `default`.",
    }),
    quiz({
      slug: 'quiz-reexport',
      skills: ['modules'],
      prompt: "What does `export { slugify } from './strings.js';` do in an `index.js`?",
      options: [
        'It imports slugify for local use inside index.js only',
        'It re-exports slugify as part of index.js\'s API, with no local binding',
        'It copies the source code of slugify into index.js at build time',
        'It makes slugify a global, so every module can use it without an import',
      ],
      answer: 1,
      explanation:
        'Re-export is pass-through: consumers can now `import { slugify } from "./index.js"` while the implementation stays in strings.js. Note it does NOT let index.js itself call `slugify` — no local binding is created unless you also import it.',
    }),
    quiz({
      slug: 'quiz-missing-named',
      prompt: "Module `./a.js` exports only `foo`. What happens on `import { bar } from './a.js'`?",
      options: [
        '`bar` is `undefined`, and the code runs normally until it is used',
        'A SyntaxError when the module graph loads',
        '`bar` is `null`',
        'The import silently falls back to the default export of a.js',
      ],
      answer: 1,
      explanation:
        'Unlike destructuring an object (which would give `undefined`), ESM imports are verified when the module graph loads: requesting a non-existent named export is an immediate error, before any code runs. This early failure is one of ESM’s best features — typos can’t limp into production.',
    }),
    quiz({
      slug: 'quiz-import-path',
      prompt: "In Node ESM, what distinguishes `import express from 'express'` from `import helpers from './helpers.js'`?",
      options: [
        'Nothing: both are looked up in node_modules, in the same order',
        '\'express\' resolves from node_modules; \'./helpers.js\' is a relative file',
        'Relative imports load asynchronously, while bare imports are synchronous',
        'Bare specifiers only work for packages that use a default export',
      ],
      answer: 1,
      explanation:
        "The first character decides the lookup: bare names go through package resolution (node_modules), while your own files need an explicit relative path — and in Node ESM the '.js' extension is mandatory, unlike the bundler-era habit of omitting it. `import helpers from 'helpers.js'` (no ./) would be treated as a package name.",
    }),
    outputEx({
      slug: 'output-module-scope',
      skills: ['modules'],
      code: code`
        const secret = 'module-private';
        export function reveal() {
          return secret.length;
        }
        console.log(typeof secret);
        console.log(reveal());
      `,
      explanation:
        "Top-level module variables like `secret` are real, usable bindings inside the module — but invisible outside it unless exported. `reveal` closes over `secret`, so exporting the function selectively exposes *behavior* without exposing the data: 'string' then 13.",
    }),
    outputEx({
      slug: 'output-export-usage',
      difficulty: 2,
      code: code`
        export const RATE = 0.2;
        export function withTax(cents) {
          return Math.round(cents * (1 + RATE));
        }
        export default function describe(cents) {
          return 'total: ' + withTax(cents);
        }
        console.log(withTax(1000));
        console.log(describe(500));
      `,
      hints: ['Exported functions are still ordinary functions inside their own module.'],
      explanation:
        'Exporting changes nothing about local use: the module calls its own `withTax` and `describe` directly. 1000 × 1.2 = 1200, and 500 × 1.2 = 600 gives "total: 600". The default export is just one more function that happens to fill the default slot.',
    }),
    quiz({
      slug: 'quiz-type-module',
      skills: ['modules'],
      prompt: "A Node project's `src/server.js` uses `import express from 'express'` and crashes with \"Cannot use import statement outside a module\". What is the usual fix?",
      options: [
        'Rename every import to `require`, because Node only supports CommonJS',
        'Add `"type": "module"` to package.json, or rename it to `.mjs`',
        'Install the `esm` package and start Node with `--experimental-modules`',
        'Move the import inside a function, where import statements are allowed',
      ],
      answer: 1,
      hints: ['How does Node decide whether a `.js` file is ESM or CommonJS?'],
      explanation:
        'Node treats `.js` as CommonJS unless the nearest package.json declares `"type": "module"`; `.mjs` is always ESM and `.cjs` always CommonJS. ESM has not needed a flag since Node 12.17, and static `import` statements are only allowed at the top level of a module.',
    }),
    quiz({
      slug: 'quiz-no-dirname',
      skills: ['modules'],
      prompt: 'An ES module needs the path of `schema.sql`, which sits in the same folder as the module. `__dirname` throws a ReferenceError. What do you use?',
      options: [
        "`path.join(process.cwd(), 'schema.sql')`, the folder of the module",
        "`fileURLToPath(new URL('./schema.sql', import.meta.url))`",
        "`require.resolve('./schema.sql')`, which also works in ESM",
        "`'./schema.sql'`, since fs resolves paths relative to the module",
      ],
      answer: 1,
      hints: ['ESM exposes the current module\'s own location on `import.meta`.'],
      explanation:
        '`import.meta.url` is the module\'s own `file://` URL, so resolving `./schema.sql` against it finds the sibling file wherever the process was started; `fileURLToPath` turns it back into a path for `fs`. `process.cwd()` and relative fs paths depend on where Node was launched, and `require` does not exist in ESM. Node 20.11+ also offers `import.meta.dirname`.',
    }),
    codeEx({
      slug: 'load-plugins',
      skills: ['modules', 'async-control-flow'],
      title: 'Load plugins with import()',
      tier: 'core',
      prompt: code`
        Export async \`loadPlugins(files)\`, where \`files\` is an array of absolute file paths to ES modules. Each plugin module default-exports an object with a \`name\`.
        - Import every file with \`import()\`. Convert each path with \`pathToFileURL(file).href\` from \`node:url\` (a raw Windows path is not a valid import specifier).
        - Resolve with an object mapping each plugin's \`name\` to its default export.
        - If a module has no default export, throw \`new Error('no default export: ' + file)\`.

        The tests write real plugin files into a temporary folder.
      `,
      starter: "import { pathToFileURL } from 'node:url';\n\nexport async function loadPlugins(files) {\n  // your code here\n}\n",
      solution: code`
        import { pathToFileURL } from 'node:url';

        export async function loadPlugins(files) {
          const namespaces = await Promise.all(files.map((file) => import(pathToFileURL(file).href)));
          const plugins = {};
          namespaces.forEach((ns, i) => {
            if (ns.default === undefined) throw new Error('no default export: ' + files[i]);
            plugins[ns.default.name] = ns.default;
          });
          return plugins;
        }
      `,
      tests: [
        { name: 'loads each default export by name', code: "assert.equal(typeof mod.loadPlugins, 'function', 'export loadPlugins'); const fs = await import('node:fs'); const os = await import('node:os'); const path = await import('node:path'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-plugins-')); try { const a = path.join(dir, 'audit.mjs'); const b = path.join(dir, 'mailer.mjs'); fs.writeFileSync(a, \"export default { name: 'audit', run: () => 'audited' };\"); fs.writeFileSync(b, \"export default { name: 'mailer', run: () => 'sent' };\"); const plugins = await mod.loadPlugins([a, b]); assert.deepStrictEqual(Object.keys(plugins).sort(), ['audit', 'mailer']); assert.equal(plugins.audit.run(), 'audited'); assert.equal(plugins.mailer.run(), 'sent'); } finally { fs.rmSync(dir, { recursive: true, force: true }); }" },
        { name: 'a module without a default export is rejected by path', code: "const fs = await import('node:fs'); const os = await import('node:os'); const path = await import('node:path'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-plugins-')); try { const bad = path.join(dir, 'named-only.mjs'); fs.writeFileSync(bad, \"export const name = 'oops';\"); await assert.rejects(mod.loadPlugins([bad]), (err) => err.message === 'no default export: ' + bad); } finally { fs.rmSync(dir, { recursive: true, force: true }); }" },
        { name: 'no files, no plugins', code: 'assert.deepStrictEqual(await mod.loadPlugins([]), {});' },
      ],
      hints: [
        '`import(pathToFileURL(file).href)` resolves to the module namespace; the default export is on `.default`.',
        'Start every import with `files.map(...)` and await them together, then build the object.',
      ],
      explanation:
        '`import()` is the run-time twin of the `import` statement: it takes a URL or specifier and resolves to the module namespace, whose default export is the `default` property. Converting with `pathToFileURL` is what makes the same code work on Windows, where `C:\\...` would be read as a URL scheme. Plugin systems, lazy-loaded admin pages and CLI subcommands are all built this way.',
    }),
    ...importEffectItems,
    codeEx({
      slug: 'lazy-load-once',
      skills: ['modules', 'async-control-flow'],
      title: 'Import a heavy dependency once, on first use',
      prompt: code`
        A PDF library takes 300 ms to import, and most requests never need it. Export \`createLazy(load)\`, where \`load()\` is an injected function that performs the dynamic import and returns a promise. \`createLazy\` returns \`get()\`:
        - the first call starts \`load()\`; every call returns the same promise, so concurrent callers share one import;
        - if \`load()\` rejects, forget it, so the next \`get()\` tries again.
      `,
      starter: 'export function createLazy(load) {\n  // your code here\n}\n',
      solution: code`
        export function createLazy(load) {
          let pending = null;
          return function get() {
            if (pending === null) {
              pending = load().catch((err) => {
                pending = null;
                throw err;
              });
            }
            return pending;
          };
        }
      `,
      tests: [
        { name: 'nothing is loaded until the first get()', code: "assert.equal(typeof mod.createLazy, 'function', 'export createLazy'); let calls = 0; mod.createLazy(async () => { calls += 1; return {}; }); assert.equal(calls, 0, 'do not load eagerly');" },
        { name: 'concurrent callers share one import', code: "let calls = 0; const lib = { render: () => 'pdf' }; const get = mod.createLazy(() => { calls += 1; return new Promise((resolve) => setTimeout(() => resolve(lib), 5)); }); const [a, b] = await Promise.all([get(), get()]); assert.equal(calls, 1); assert.equal(a, lib); assert.equal(b, lib); assert.equal(await get(), lib); assert.equal(calls, 1);" },
        { name: 'a failed load is retried on the next call', code: "let calls = 0; const get = mod.createLazy(async () => { calls += 1; if (calls === 1) throw new Error('module not found'); return 'loaded'; }); await assert.rejects(get(), /module not found/); assert.equal(await get(), 'loaded'); assert.equal(calls, 2);" },
      ],
      hints: [
        'Cache the promise, not the value: then a second caller during the load gets the same promise.',
        "Attach a `.catch` that clears the cache and rethrows, so failures are not remembered.",
      ],
      explanation:
        'Caching the promise rather than the resolved module is what makes concurrent first calls share one import. The `.catch` that resets the cache keeps a transient failure from being cached forever. In real code `load` is `() => import(\'pdf-lib\')`; injecting it keeps the test fast and deterministic, and Node itself already caches the module after the first successful import.',
    }),
    codeEx({
      slug: 'live-binding-counter',
      skills: ['modules'],
      title: 'A live-binding counter',
      prompt: code`
        Export \`let count = 0\`, a function \`hit()\` that adds 1 to it, and \`reset()\` that sets it back to 0. The tests read \`count\` through the module namespace after calling your functions, the way another module would after \`import { count, hit } from './counter.js'\`.
      `,
      starter: '// export count, hit and reset\n',
      solution: code`
        export let count = 0;

        export function hit() {
          count += 1;
        }

        export function reset() {
          count = 0;
        }
      `,
      tests: [
        { name: 'importers see the updated value', code: "assert.equal(mod.count, 0, 'export let count = 0'); assert.equal(typeof mod.hit, 'function', 'export hit'); mod.hit(); mod.hit(); assert.equal(mod.count, 2, 'an importer should see the live value');" },
        { name: 'reset is visible too', code: "assert.equal(typeof mod.reset, 'function', 'export reset'); mod.hit(); mod.reset(); assert.equal(mod.count, 0);" },
        { name: 'importers cannot assign the binding', code: "assert.throws(() => { 'use strict'; mod.count = 99; }, TypeError); assert.notEqual(mod.count, 99);" },
        { name: 'count is a number binding, not an object wrapper', code: "assert.equal(typeof mod.count, 'number');" },
      ],
      hints: [
        'Use `export let`, so the exporting module can reassign the binding.',
        'Exporting a getter function is not needed: the namespace already reads the current value.',
      ],
      explanation:
        'An ES module export is a live binding: the namespace property reads the exporting module\'s variable each time, so `mod.count` changes after `hit()` without any getter. Only the exporting module can assign it; from the outside the binding is read-only, which is why the assignment throws. CommonJS `module.exports = { count }` would copy the number instead.',
    }),
    codeEx({
      slug: 'asset-path',
      skills: ['modules'],
      title: 'Find a file next to the module',
      prompt: code`
        Export \`assetPath(name, base)\`, returning the file-system path of \`assets/<name>\` in the folder of the module whose URL is \`base\` (in real code you pass \`import.meta.url\`). Use \`new URL(...)\` and \`fileURLToPath\` from \`node:url\`; do not build the path with string concatenation.
      `,
      starter: "import { fileURLToPath } from 'node:url';\n\nexport function assetPath(name, base) {\n  // your code here\n}\n",
      solution: code`
        import { fileURLToPath } from 'node:url';

        export function assetPath(name, base) {
          return fileURLToPath(new URL('./assets/' + name, base));
        }
      `,
      tests: [
        { name: 'resolves next to the module', code: "assert.equal(typeof mod.assetPath, 'function', 'export assetPath'); const path = await import('node:path'); const os = await import('node:os'); const { pathToFileURL } = await import('node:url'); const moduleFile = path.join(os.tmpdir(), 'app', 'src', 'report.js'); const got = mod.assetPath('logo.png', pathToFileURL(moduleFile).href); assert.equal(got, path.join(os.tmpdir(), 'app', 'src', 'assets', 'logo.png'));" },
        { name: 'a different module folder gives a different path', code: "const path = await import('node:path'); const os = await import('node:os'); const { pathToFileURL } = await import('node:url'); const base = pathToFileURL(path.join(os.tmpdir(), 'x', 'y.js')).href; assert.equal(mod.assetPath('a.txt', base), path.join(os.tmpdir(), 'x', 'assets', 'a.txt'));" },
        { name: 'names with spaces are decoded', code: "const path = await import('node:path'); const os = await import('node:os'); const { pathToFileURL } = await import('node:url'); const base = pathToFileURL(path.join(os.tmpdir(), 'my app', 'm.js')).href; assert.equal(mod.assetPath('report card.pdf', base), path.join(os.tmpdir(), 'my app', 'assets', 'report card.pdf'));" },
        { name: 'returns a path, not a URL', code: "const path = await import('node:path'); const os = await import('node:os'); const { pathToFileURL } = await import('node:url'); const got = mod.assetPath('a.txt', pathToFileURL(path.join(os.tmpdir(), 'm.js')).href); assert.equal(typeof got, 'string'); assert.ok(!got.startsWith('file:'), 'convert the URL back to a path');" },
      ],
      hints: [
        "`new URL('./assets/' + name, base)` resolves relative to the module's own URL.",
        '`fileURLToPath` turns the `file://` URL into a path with the right separators for the platform.',
      ],
      explanation:
        'Resolving against the module\'s own URL finds sibling files no matter where the process was started, which `process.cwd()` and relative fs paths cannot promise. `fileURLToPath` handles the platform details (drive letters, backslashes, percent-encoding) that string concatenation gets wrong on Windows. This replaces CommonJS `path.join(__dirname, ...)`.',
    }),
    ...variants(
      [
        {
          slug: 'export-renamed',
          skills: ['modules'],
          title: 'Export under a different name',
          promptBody: "Declare a function `internalFormat(s)` that returns the string wrapped in `[` and `]` (e.g. `'hi'` → `'[hi]'`), but export it under the PUBLIC name `format` using an export list with `as`. Do NOT export the name `internalFormat`.",
          starter: "function internalFormat(s) {\n  // your code here\n}\n// export it as 'format'\n",
          sol: "function internalFormat(s) {\n  return '[' + s + ']';\n}\n\nexport { internalFormat as format };",
          tests: [
            { name: 'format is exported', code: "assert.equal(typeof mod.format, 'function', 'export the function under the name format'); assert.equal(mod.format('hi'), '[hi]');" },
            { name: 'internalFormat is NOT exported', code: "assert.equal(mod.internalFormat, undefined, 'do not export internalFormat');" },
          ],
          hints: ['Declare normally, then at the bottom: `export { internalFormat as format };`'],
          why: 'The export-list form decouples internal naming from the public API — you can rename inside the module without breaking consumers, or expose a stable name over an implementation that changes. The test for `undefined` confirms the private name stayed private.',
        },
        {
          slug: 'export-helpers-private',
          skills: ['modules'],
          title: 'Public API, private helper',
          promptBody: "Write a module where a helper `cap(s)` (upper-cases the first character) exists but is NOT exported, while `titleize(s)` IS exported and uses it to capitalize every space-separated word: `'hello brave world'` → `'Hello Brave World'` (assume already-lowercase input).",
          starter: "function cap(s) {\n  // not exported\n}\n\nexport function titleize(s) {\n  // uses cap\n}\n",
          sol: code`
            function cap(s) {
              return s[0].toUpperCase() + s.slice(1);
            }

            export function titleize(s) {
              return s.split(' ').map(cap).join(' ');
            }
          `,
          tests: [
            { name: 'titleize works', code: "assert.equal(typeof mod.titleize, 'function', 'export titleize'); assert.equal(mod.titleize('hello brave world'), 'Hello Brave World');" },
            { name: 'single word', code: "assert.equal(mod.titleize('solo'), 'Solo');" },
            { name: 'cap stays private', code: "assert.equal(mod.cap, undefined, 'cap must NOT be exported');" },
          ],
          hints: ['Just omit `export` on the helper — module scope hides it automatically.', 'map can take `cap` directly: `.map(cap)`.'],
          why: 'Module privacy is the default: anything without `export` is invisible outside, no ceremony needed. Small unexported helpers keep the public API minimal — every export is a promise you must maintain, so export deliberately, not reflexively.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.promptBody,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: p.hints,
          explanation: p.why,
        })
    ),
    outputEx({
      slug: 'output-module-singleton',
      skills: ['modules'],
      difficulty: 2,
      code: code`
        const registry = [];
        export function register(name) {
          registry.push(name);
          return registry.length;
        }
        console.log(register('auth'));
        console.log(register('billing'));
        console.log(registry.join(','));
      `,
      hints: ['Top-level module state persists across calls to exported functions.'],
      explanation:
        'Top-level module variables live for the life of the process (modules are evaluated once and cached), so `registry` accumulates: 1, then 2, then both names joined. Exported functions closing over module-level state is exactly how in-memory registries, caches, and connection pools are built.',
    }),
    codeEx({
      slug: 'module-facade',
      reviewOf: 'errors-modules/modules-and-data/esm-imports-exports/stats-module-challenge',
      skills: ['modules'],
      title: 'Shape a public API',
      prompt: code`
        Build a tiny "user formatting" module with exactly this public shape:
        - named export \`displayName(user)\` → returns \`user.name\`, or \`'user #' + user.id\` when name is missing/empty
        - named export \`initials(user)\` → first letter of each space-separated word of \`user.name\`, upper-cased (assume name present, e.g. \`{name: 'ada lovelace'}\` → \`'AL'\`)
        - default export: an object \`{ displayName, initials }\` bundling both
      `,
      starter: 'export function displayName(user) {\n  // ...\n}\n\nexport function initials(user) {\n  // ...\n}\n\n// default export bundle\n',
      solution: code`
        export function displayName(user) {
          if (!user.name || user.name.trim() === '') return 'user #' + user.id;
          return user.name;
        }

        export function initials(user) {
          return user.name
            .split(' ')
            .map((w) => w[0].toUpperCase())
            .join('');
        }

        export default { displayName, initials };
      `,
      tests: [
        { name: 'displayName uses name', code: "assert.equal(typeof mod.displayName, 'function', 'export displayName'); assert.equal(mod.displayName({ id: 1, name: 'Ada' }), 'Ada');" },
        { name: 'displayName falls back to id', code: "assert.equal(mod.displayName({ id: 7, name: '' }), 'user #7'); assert.equal(mod.displayName({ id: 9 }), 'user #9');" },
        { name: 'initials', code: "assert.equal(typeof mod.initials, 'function', 'export initials'); assert.equal(mod.initials({ name: 'ada lovelace' }), 'AL'); assert.equal(mod.initials({ name: 'grace brewster murray hopper' }), 'GBMH');" },
        { name: 'default bundles both', code: "assert.equal(mod.default.displayName, mod.displayName, 'default.displayName should be the same function'); assert.equal(mod.default.initials, mod.initials);" },
      ],
      hints: [
        'Write the two named functions first; the default is just `export default { displayName, initials }`.',
        'The shorthand `{ displayName, initials }` reuses the same function objects — which the test verifies with ===.',
      ],
      explanation:
        'Offering both granular named exports and a bundled default is a common library courtesy: `import { initials } from ...` for tree-shakeable precision, or `import users from ...` for a grab-bag. The identity test (`mod.default.displayName === mod.displayName`) shows exports are references to the same function, never copies.',
    }),
    quiz({
      slug: 'quiz-live-bindings',
      skills: ['modules'],
      prompt: 'Module A does `export let count = 0; export function inc() { count++; }`. Module B imports both, calls `inc()`, then reads `count`. What does B see?',
      difficulty: 2,
      options: [
        '`0`: imports are copies, made when the import statement ran',
        '`1`: imports are live bindings to the exporting module',
        '`undefined`: `let` exports are not allowed',
        'A TypeError: B cannot read an export that A has changed',
      ],
      answer: 1,
      explanation:
        'ESM imports are *live bindings*, not snapshots: B’s `count` is a read-only view of A’s variable, so A’s mutation is visible immediately. (B still can’t assign to `count` itself — imported bindings are read-only from the outside.)',
    }),
    quiz({
      slug: 'quiz-single-eval',
      tier: 'core',
      prompt: 'Three different files all `import "./setup.js"`. How many times does the code in setup.js run?',
      difficulty: 2,
      options: [
        'Three times, once per importing file',
        'Once; modules are evaluated once and cached',
        'Zero: side-effect imports are skipped',
        'It depends on import order',
      ],
      answer: 1,
      explanation:
        'A module is evaluated exactly once per process; every subsequent import receives the same cached module namespace. This is what makes top-level module state (connection pools, registries, counters in a closure) behave like a singleton for free.',
    }),
    codeEx({
      slug: 'stats-module-challenge',
      skills: ['modules'],
      title: 'Challenge: a stats module',
      prompt: code`
        Export named functions \`min(nums)\`, \`max(nums)\`, and \`mean(nums)\` (mean of an empty array is \`0\`; min/max may assume non-empty input), plus a **default** export \`summarize(nums)\` that returns \`{ min, max, mean }\` for the array — computed by calling your three named functions, and returning \`{ min: 0, max: 0, mean: 0 }\` for an empty array.
      `,
      difficulty: 3,
      starter: code`
        export function min(nums) {
          // ...
        }
        export function max(nums) {
          // ...
        }
        export function mean(nums) {
          // ...
        }
        export default function summarize(nums) {
          // ...
        }
      `,
      solution: code`
        export function min(nums) {
          return Math.min(...nums);
        }

        export function max(nums) {
          return Math.max(...nums);
        }

        export function mean(nums) {
          if (nums.length === 0) return 0;
          let sum = 0;
          for (const n of nums) sum += n;
          return sum / nums.length;
        }

        export default function summarize(nums) {
          if (nums.length === 0) return { min: 0, max: 0, mean: 0 };
          return { min: min(nums), max: max(nums), mean: mean(nums) };
        }
      `,
      tests: [
        { name: 'named exports exist', code: "for (const k of ['min', 'max', 'mean']) assert.equal(typeof mod[k], 'function', 'export ' + k);" },
        { name: 'min and max', code: 'assert.equal(mod.min([3, 1, 2]), 1); assert.equal(mod.max([3, 1, 2]), 3);' },
        { name: 'mean with empty-array guard', code: 'assert.equal(mod.mean([2, 4, 6]), 4); assert.equal(mod.mean([]), 0);' },
        { name: 'default summarize', code: "assert.equal(typeof mod.default, 'function', 'export default summarize'); assert.deepStrictEqual(mod.default([1, 2, 3]), { min: 1, max: 3, mean: 2 });" },
        { name: 'summarize empty array', code: 'assert.deepStrictEqual(mod.default([]), { min: 0, max: 0, mean: 0 });' },
      ],
      hints: [
        '`Math.min(...nums)` spreads the array into arguments.',
        'summarize guards the empty case itself — Math.min() with no args is Infinity.',
        'Call your own named exports from summarize; inside the module they are ordinary local functions.',
      ],
      explanation:
        'The default export composes the named ones — a realistic module design where consumers choose granular (`import { mean }`) or holistic (`import summarize`) access. The empty-array guard in `summarize` exists because `Math.min()` of nothing is `Infinity`, one of those silent JavaScript surprises defensive code intercepts.',
    }),
  ]
);

export default module_('modules-and-data', 'Modules', [withExplain(esmLesson)]);
