import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, rcode } from './_kit.mjs';

const C = 'node-tooling/module-resolution';

// A fake project: file paths mapped to file contents. Nothing touches the real disk.
const FILES = {
  '/app/package.json': JSON.stringify({ name: 'app', type: 'module' }),
  '/app/src/index.js': 'import "./util.js";',
  '/app/src/util.js': 'export const x = 1;',
  '/app/src/legacy.cjs': 'module.exports = {};',
  '/app/src/data.json': '{}',
  '/app/scripts/package.json': JSON.stringify({ type: 'commonjs' }),
  '/app/scripts/build.js': 'require("fs");',
  '/app/scripts/esm.mjs': 'export {};',
  '/tools/run.js': 'console.log(1);',
  '/app/src/README.md': '# hi',
};

const CJS_FILES = {
  '/app/src/index.js': '',
  '/app/src/util.js': '',
  '/app/src/config.json': '{}',
  '/app/src/addon.node': '',
  '/app/src/db/index.js': '',
  '/app/src/lib/package.json': JSON.stringify({ main: './dist/main' }),
  '/app/src/lib/dist/main.js': '',
  '/app/src/broken/package.json': JSON.stringify({ main: 'missing.js' }),
  '/app/src/broken/index.js': '',
  '/app/src/views/index.json': '{}',
};

// ---------------------------------------------------------------- Lesson 1

const esmCjs = lesson('esm-cjs', 'ESM vs CommonJS: Which Format Is a File?', `
## Two module systems, one runtime

Node runs two module formats side by side:

- **CommonJS (CJS)**: \`require()\` and \`module.exports\`. Loading is synchronous. It was Node's original system.
- **ES modules (ESM)**: \`import\` and \`export\`. The standard JavaScript format, also used by browsers. Imports are resolved before the code runs, and top-level \`await\` is allowed.

The errors-and-modules course taught *how to write* imports and exports. This lesson is about how Node *decides* which system a file uses, and what happens when the two meet.

### Worked example: deciding a file's format

\`\`\`text
/app/package.json            { "type": "module" }
/app/src/index.js            -> ESM   (.js + nearest package.json says "module")
/app/src/legacy.cjs          -> CJS   (.cjs is always CommonJS)
/app/scripts/package.json    { "type": "commonjs" }
/app/scripts/build.js        -> CJS   (nearest package.json is the scripts one)
/app/scripts/esm.mjs         -> ESM   (.mjs is always ESM)
/tools/run.js                -> CJS   (no package.json found: the default)
\`\`\`

1. \`.mjs\` is always ESM and \`.cjs\` is always CommonJS.
2. For \`.js\`, Node walks **up** from the file's folder to the nearest \`package.json\` and reads its \`type\` field. \`"module"\` means ESM; \`"commonjs"\` or no \`type\` means CommonJS.
3. The search stops at the first \`package.json\`, even one without a \`type\` field.

Recent Node versions can also *detect* ESM syntax in an ambiguous \`.js\` file, but that is a fallback. Setting \`type\` explicitly is faster and clearer.

### When the formats meet

- ESM can \`import\` a CommonJS file. The default import is \`module.exports\`; Node also guesses named exports by scanning the source.
- CommonJS can load ESM with \`await import()\` everywhere. Newer Node versions (22.12+, 20.19+) also allow \`require()\` of an ES module **unless it uses top-level await**.
- ESM has no \`require\`, \`__dirname\`, or \`__filename\`. Use \`import.meta.dirname\`, \`import.meta.filename\`, or \`createRequire(import.meta.url)\`.

### Common mistakes

- Renaming one file to \`.mjs\` instead of fixing \`type\` for the package.
- Using \`__dirname\` in ESM and getting a \`ReferenceError\`.
- Writing \`import x from "./util"\` without the extension. ESM never guesses extensions (next lesson).
`, [
  quiz({
    slug: 'quiz-js-default',
    prompt: 'A file `src/server.js` sits under a `package.json` that has no `type` field. How does Node load it?',
    options: ['As CommonJS', 'As an ES module', 'It depends on the first line of the file', 'Node refuses to load it'],
    answer: 0,
    hints: ['What is the default when `type` is missing?'],
    explanation: 'Without `"type": "module"`, a `.js` file is CommonJS. That default exists for backwards compatibility with the huge amount of older npm code.',
  }),
  outputEx({
    slug: 'out-interop-default',
    prompt: 'This simulates what CommonJS code receives when it loads a module that a compiler converted from ESM. Predict the output.',
    code: code`
      // What a transpiler emits for: export default function greet() {}; export const helper = 1;
      const transpiled = { __esModule: true, default: function greet() { return 'hi'; }, helper: 1 };
      const interopDefault = (m) => (m && m.__esModule ? m.default : m);
      console.log(typeof transpiled);
      console.log(typeof transpiled.default);
      console.log(interopDefault(transpiled)());
      console.log(interopDefault({ answer: 42 }).answer);`,
    hints: ['A required module is always its `module.exports` object.'],
    explanation: 'Requiring the converted module gives back the whole exports object, so calling it directly would throw. The `__esModule` flag tells interop helpers to unwrap `.default`. A plain CommonJS object has no flag, so the helper returns it unchanged.',
  }),
  flashcard({
    slug: 'card-esm-globals',
    front: 'In an ES module, what replaces `__dirname` and `__filename`?',
    back: '`import.meta.dirname` and `import.meta.filename` (Node 20.11+). On older versions, derive them from `import.meta.url` with `fileURLToPath`.',
    explanation: 'ESM has no CommonJS wrapper function, so the old injected variables do not exist.',
  }),
  stepsEx({
    slug: 'worked-format-detect',
    title: 'Which format is each file?',
    prompt: 'Project:\n\n```text\n/repo/package.json        { "type": "module" }\n/repo/lib/a.js\n/repo/lib/b.cjs\n/repo/legacy/package.json { "name": "legacy" }\n/repo/legacy/c.js\n```',
    steps: [
      { text: 'Start with `/repo/lib/a.js`. The extension is `.js`, so look for the nearest `package.json`: `/repo/lib/package.json` does not exist, `/repo/package.json` does.',
        question: 'What format is `a.js`?', options: ['ES module', 'CommonJS'], answer: 0 },
      { text: '`/repo/package.json` says `"type": "module"`, so `a.js` is ESM. Next, `/repo/lib/b.cjs`.',
        question: 'What format is `b.cjs`?', options: ['ES module, because the package type is module', 'CommonJS, because `.cjs` always is'], answer: 1 },
      { text: 'The `.cjs` extension wins over the package type. Finally `/repo/legacy/c.js`: its nearest `package.json` is `/repo/legacy/package.json`, which has no `type`.',
        question: 'What format is `c.js`?', options: ['ES module, inherited from `/repo/package.json`', 'CommonJS'], answer: 1 },
      { text: 'The search stops at the **first** `package.json` found, and that one has no `type`, so `c.js` is CommonJS. A nested `package.json` is a common way to keep an old folder on CommonJS inside an ESM project.' },
    ],
    hints: ['Extensions `.mjs`/`.cjs` decide on their own; `.js` asks the nearest package.json.'],
    explanation: 'Format detection is a two-step rule: explicit extensions first, then the nearest `package.json`. The "nearest wins, even without a type" rule is what makes nested `package.json` files a precise tool.',
  }),
  drill({
    slug: 'module-format', title: 'Format from extension and type', difficulty: 1,
    prompt: 'Export `moduleFormat(file, pkgType)`. `pkgType` is the `type` field of the nearest `package.json` (or `undefined`). Return `"module"` for `.mjs`, `"commonjs"` for `.cjs`, `"json"` for `.json`, `"module"` or `"commonjs"` for `.js` based on `pkgType`, and `null` for anything else.',
    fn: 'moduleFormat', params: 'file, pkgType',
    sol: code`
      export function moduleFormat(file, pkgType) {
        if (file.endsWith('.mjs')) return 'module';
        if (file.endsWith('.cjs')) return 'commonjs';
        if (file.endsWith('.json')) return 'json';
        if (file.endsWith('.js')) return pkgType === 'module' ? 'module' : 'commonjs';
        return null;
      }`,
    cases: [
      [['index.js', 'module'], 'module'],
      [['index.js', undefined], 'commonjs'],
      [['index.js', 'commonjs'], 'commonjs'],
      [['legacy.cjs', 'module'], 'commonjs'],
      [['tool.mjs', 'commonjs'], 'module'],
      [['data.json', 'module'], 'json'],
      [['styles.css', 'module'], null],
    ],
    hints: ['Check the explicit extensions before `.js`.'],
    why: 'The explicit extensions always win, which lets you mix formats file by file. Only `.js` depends on the package, and the default without `type` is CommonJS.',
    skills: ['module-resolution'],
  }),
  tested({
    slug: 'nearest-package-json', title: 'Find the nearest package.json',
    prompt: 'Export `nearestPackageJson(files, filePath)`. `files` maps absolute POSIX paths to contents. Starting in the folder that contains `filePath`, look for `package.json` there and in each parent folder up to `/`. Return the first path found, or `null`.',
    fn: 'nearestPackageJson', params: 'files, filePath',
    pre: `const FILES = ${JSON.stringify(FILES)};`,
    sol: code`
      export function nearestPackageJson(files, filePath) {
        let dir = filePath.slice(0, filePath.lastIndexOf('/'));
        for (;;) {
          const candidate = dir + '/package.json';
          if (Object.hasOwn(files, candidate)) return candidate;
          if (dir === '') return null;
          dir = dir.slice(0, dir.lastIndexOf('/'));
        }
      }`,
    tests: [
      ['walks up from a nested file', `assert.equal(mod.nearestPackageJson(FILES, '/app/src/index.js'), '/app/package.json');`],
      ['nearest wins', `assert.equal(mod.nearestPackageJson(FILES, '/app/scripts/build.js'), '/app/scripts/package.json');`],
      ['no package.json anywhere', `assert.equal(mod.nearestPackageJson(FILES, '/tools/run.js'), null);`],
      ['a root package.json is found', `assert.equal(mod.nearestPackageJson({ '/package.json': '{}' }, '/a/b/c.js'), '/package.json');`],
    ],
    hints: ['Strip the last path segment to get a folder; repeat until the folder is empty (the root).', "Candidate paths are `dir + '/package.json'` (the root is `/package.json`). Check `Object.hasOwn(files, candidate)` at each level and return the first hit, or `null` after the root."],
    why: 'Node runs this walk for every `.js` file it loads (with caching). The root case is easy to get wrong: the folder of `/a.js` is the empty string, and `/package.json` still has to be checked before giving up.',
    skills: ['module-resolution'],
  }),
  tested({
    slug: 'format-of', title: 'Decide the format of a file in a project',
    prompt: 'Export `formatOf(files, filePath)` returning `"module"`, `"commonjs"`, `"json"`, or `null`, using the extension rules and, for `.js`, the `type` field of the **nearest** `package.json` (its content is a JSON string). No `package.json` means CommonJS.',
    fn: 'formatOf', params: 'files, filePath',
    pre: `const FILES = ${JSON.stringify(FILES)};`,
    sol: code`
      export function formatOf(files, filePath) {
        if (filePath.endsWith('.mjs')) return 'module';
        if (filePath.endsWith('.cjs')) return 'commonjs';
        if (filePath.endsWith('.json')) return 'json';
        if (!filePath.endsWith('.js')) return null;
        let dir = filePath.slice(0, filePath.lastIndexOf('/'));
        for (;;) {
          const pj = dir + '/package.json';
          if (Object.hasOwn(files, pj)) return JSON.parse(files[pj]).type === 'module' ? 'module' : 'commonjs';
          if (dir === '') return 'commonjs';
          dir = dir.slice(0, dir.lastIndexOf('/'));
        }
      }`,
    tests: [
      ['type module applies to .js', `assert.equal(mod.formatOf(FILES, '/app/src/index.js'), 'module');`],
      ['explicit extensions win', `assert.equal(mod.formatOf(FILES, '/app/src/legacy.cjs'), 'commonjs'); assert.equal(mod.formatOf(FILES, '/app/scripts/esm.mjs'), 'module'); assert.equal(mod.formatOf(FILES, '/app/src/data.json'), 'json');`],
      ['a nested package.json overrides', `assert.equal(mod.formatOf(FILES, '/app/scripts/build.js'), 'commonjs');`],
      ['defaults and unknown extensions', `assert.equal(mod.formatOf(FILES, '/tools/run.js'), 'commonjs'); assert.equal(mod.formatOf(FILES, '/app/src/README.md'), null);`],
      ['a package.json without type stops the search', `assert.equal(mod.formatOf({ '/r/package.json': '{"type":"module"}', '/r/old/package.json': '{"name":"old"}', '/r/old/x.js': '' }, '/r/old/x.js'), 'commonjs');`],
    ],
    hints: ['Handle extensions first; only `.js` needs the walk.', '`JSON.parse(files[path]).type` reads the type.'],
    why: 'Combining the two rules gives Node\'s real decision for every file. The last test is the subtle one: the nearest `package.json` decides even when it has no `type`, so the outer `"module"` never applies.',
    skills: ['module-resolution', 'modules'],
  }),
  drill({
    slug: 'import-outcome', title: 'What happens when the formats meet?',
    prompt: [
      'Export `importOutcome({ from, kind, target, tla })`. `from` and `target` are `"module"` or `"commonjs"`, `kind` is `"import"` (static), `"require"`, or `"dynamic"` (`import()`), and `tla` says whether the target uses top-level await. Return, for modern Node (22.12+):',
      '- `"ok"` for `import()` anywhere;',
      '- a static `import` is `"ok"` in an ES module and `"SyntaxError"` in CommonJS;',
      '- `require` in an ES module is `"ReferenceError"`; in CommonJS it is `"ERR_REQUIRE_ASYNC_MODULE"` when the target is an ES module with top-level await, otherwise `"ok"`.',
    ].join('\n'),
    fn: 'importOutcome', params: '{ from, kind, target, tla }',
    sol: code`
      export function importOutcome({ from, kind, target, tla }) {
        if (kind === 'dynamic') return 'ok';
        if (kind === 'import') return from === 'module' ? 'ok' : 'SyntaxError';
        if (from === 'module') return 'ReferenceError';
        return target === 'module' && tla ? 'ERR_REQUIRE_ASYNC_MODULE' : 'ok';
      }`,
    cases: [
      [[{ from: 'module', kind: 'import', target: 'commonjs', tla: false }], 'ok'],
      [[{ from: 'commonjs', kind: 'import', target: 'module', tla: false }], 'SyntaxError'],
      [[{ from: 'module', kind: 'require', target: 'commonjs', tla: false }], 'ReferenceError'],
      [[{ from: 'commonjs', kind: 'require', target: 'module', tla: false }], 'ok'],
      [[{ from: 'commonjs', kind: 'require', target: 'module', tla: true }], 'ERR_REQUIRE_ASYNC_MODULE'],
      [[{ from: 'commonjs', kind: 'dynamic', target: 'module', tla: true }], 'ok'],
      [[{ from: 'commonjs', kind: 'require', target: 'commonjs', tla: false }], 'ok'],
    ],
    hints: ['Handle `dynamic` first; it always works.', 'Ask: which syntax exists in which format?'],
    why: '`import()` returns a promise, so it can wait for anything, which is why it works in both formats. `require()` is synchronous, so it cannot wait for a module that uses top-level await. Older Node versions (before 22.12 and 20.19) threw `ERR_REQUIRE_ESM` for any ES module, which is why many packages still ship both formats.',
    skills: ['modules', 'module-resolution'],
  }),
  drill({
    slug: 'cjs-named-exports', title: 'Detect CommonJS named exports',
    prompt: [
      'When ESM imports a CommonJS file, Node scans its source to guess the named exports. Export `cjsNamedExports(source)` returning the sorted, unique names found by these patterns:',
      '- `exports.NAME =` and `module.exports.NAME =`;',
      '- `exports["NAME"] =` (single or double quotes);',
      '- `module.exports = { ... }`: the top-level keys of that object literal (`a`, `b: 1`, `c() {}`, `"d": 2`), skipping `...spread` entries. Nested objects inside values do not count.',
    ].join('\n'),
    fn: 'cjsNamedExports', params: 'source',
    sol: rcode`
      export function cjsNamedExports(source) {
        const names = new Set();
        for (const m of source.matchAll(/\bexports\.([A-Za-z_$][\w$]*)\s*=/g)) names.add(m[1]);
        for (const m of source.matchAll(/\bexports\[(['"])([^'"]+)\1\]\s*=/g)) names.add(m[2]);
        const start = source.search(/module\.exports\s*=\s*\{/);
        if (start !== -1) {
          let i = source.indexOf('{', start) + 1;
          let depth = 0, entry = '';
          const entries = [];
          for (; i < source.length; i++) {
            const ch = source[i];
            if ('{[('.includes(ch)) depth++;
            if ('}])'.includes(ch)) { if (depth === 0) break; depth--; }
            if (ch === ',' && depth === 0) { entries.push(entry); entry = ''; } else entry += ch;
          }
          entries.push(entry);
          for (const e of entries) {
            const m = /^\s*(?:(['"])([^'"]+)\1|([A-Za-z_$][\w$]*))/.exec(e);
            if (m && !e.trim().startsWith('...')) names.add(m[2] ?? m[3]);
          }
        }
        return [...names].sort();
      }`,
    cases: [
      [['exports.add = (a, b) => a + b;\nexports.sub = function () {};\nmodule.exports.VERSION = "1";'], ['VERSION', 'add', 'sub']],
      [['exports["kebab-name"] = 1;\nexports[\'x\'] = 2;'], ['kebab-name', 'x']],
      [['function a() {}\nmodule.exports = { a, b: 1, c() { return { hidden: 1 }; }, "d": [1, 2], ...extra };'], ['a', 'b', 'c', 'd']],
      [['module.exports = createApp;'], []],
      [['const config = { notExported: 1 };\nexports.a = 1; exports.a = 2;'], ['a']],
    ],
    hints: ['`matchAll` with a global regex finds every `exports.NAME =`.', 'For the object literal, walk characters and track bracket depth, splitting on commas only at depth 0.'],
    why: 'This mirrors `cjs-module-lexer`, the static scanner Node uses so that `import { add } from "./math.cjs"` works without running the file first. Because it is static, anything computed at run time (like `module.exports = createApp()`) cannot be detected, and only the default import works.',
    skills: ['modules', 'module-resolution'],
  }),
  parsonsEx({
    slug: 'parsons-format-of', title: 'Format detection',
    prompt: 'Arrange the lines so `formatOf(file, nearestType)` follows Node\'s rules.',
    lines: [
      'function formatOf(file, nearestType) {',
      '  if (file.endsWith(".mjs")) return "module";',
      '  if (file.endsWith(".cjs")) return "commonjs";',
      '  if (!file.endsWith(".js")) return null;',
      '  return nearestType === "module" ? "module" : "commonjs";',
      '}',
    ],
    distractors: ['  return nearestType === "commonjs" ? "commonjs" : "module";'],
    hints: ['What happens when `type` is missing?'],
    explanation: 'Explicit extensions return early, anything that is not JavaScript returns `null`, and `.js` follows the package type. The distractor makes ESM the default when `type` is missing, but Node\'s default is CommonJS.',
    skills: ['module-resolution'],
  }),
  spotEx({
    slug: 'spot-dirname-esm', title: 'ReferenceError at startup',
    prompt: 'After adding `"type": "module"` to `package.json`, the server crashes on startup with `ReferenceError: __dirname is not defined in ES module scope`. Click the line to fix.',
    code: code`
      import express from 'express';
      import path from 'node:path';

      const app = express();
      const publicDir = path.join(__dirname, 'public');
      app.use(express.static(publicDir));
      app.listen(3000);`,
    bugLines: [5],
    hints: ['Which CommonJS-only variable does this file use?'],
    explanation: 'The file is now an ES module, and `__dirname` only exists in CommonJS. Replace it with `import.meta.dirname` (or compute it from `import.meta.url`). The imports on lines 1 and 2 are valid ESM and need no change.',
    skills: ['debugging', 'modules'],
  }),
  fillEx({
    slug: 'fill-esm-helpers', title: 'CommonJS helpers in an ES module',
    prompt: 'Fill in the blanks so this ES module can read a file next to itself and load a CommonJS-only JSON config with `require`.',
    template: "import { readFileSync } from 'node:fs';\nimport { join } from 'node:path';\nimport { ___ } from 'node:module';\n\nconst here = import.meta.___;\nconst template = readFileSync(join(here, 'template.html'), 'utf8');\nconst require = createRequire(import.meta.___);\nconst legacy = require('./legacy-config.json');",
    blanks: [['createRequire'], ['dirname'], ['url']],
    hints: ['`createRequire` needs a file URL or path to resolve relative specifiers from.'],
    explanation: '`import.meta.dirname` replaces `__dirname`. `createRequire(import.meta.url)` builds a `require` function that resolves relative paths from this file, which is the escape hatch when you need CommonJS loading from ESM.',
  }),
  tested({
    slug: 'convert-requires', title: 'Challenge: convert CommonJS lines to ESM', difficulty: 3,
    prompt: [
      'Export `convertRequires(source)`, a tiny codemod. Process the source line by line; a line must match a whole pattern **from its first character** (an optional trailing `;` is allowed), otherwise it is left unchanged:',
      '- `const|let|var NAME = require(\'SPEC\')` → `import NAME from \'SPEC\';`',
      '- `const|let|var { a, b: c } = require(\'SPEC\')` → `import { a, b as c } from \'SPEC\';`',
      '- `require(\'SPEC\')` → `import \'SPEC\';`',
      '- `exports.NAME = EXPR` or `module.exports.NAME = EXPR` → `export const NAME = EXPR;`',
      '- `module.exports = EXPR` → `export default EXPR;`',
      'Keep the quote style. A relative SPEC (`./` or `../`) whose last segment has no extension gets `.js` appended. Finally, replace `__dirname` and `__filename` anywhere with `import.meta.dirname` and `import.meta.filename`.',
    ].join('\n'),
    fn: 'convertRequires', params: 'source',
    sol: rcode`
      const fixSpec = (spec) => (/^\.\.?\//.test(spec) && !spec.split('/').pop().includes('.') ? spec + '.js' : spec);
      function convertLine(line) {
        let m;
        if ((m = /^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*require\((['"])(.+?)\2\);?$/.exec(line)))
          return 'import ' + m[1] + ' from ' + m[2] + fixSpec(m[3]) + m[2] + ';';
        if ((m = /^(?:const|let|var)\s+\{([^}]*)\}\s*=\s*require\((['"])(.+?)\2\);?$/.exec(line))) {
          const names = m[1].split(',').map((s) => s.trim()).filter(Boolean).map((s) => s.replace(/^([\w$]+)\s*:\s*([\w$]+)$/, '$1 as $2'));
          return 'import { ' + names.join(', ') + ' } from ' + m[2] + fixSpec(m[3]) + m[2] + ';';
        }
        if ((m = /^require\((['"])(.+?)\1\);?$/.exec(line))) return 'import ' + m[1] + fixSpec(m[2]) + m[1] + ';';
        if ((m = /^(?:module\.)?exports\.([A-Za-z_$][\w$]*)\s*=\s*(.+?);?$/.exec(line))) return 'export const ' + m[1] + ' = ' + m[2] + ';';
        if ((m = /^module\.exports\s*=\s*(.+?);?$/.exec(line))) return 'export default ' + m[1] + ';';
        return line;
      }
      export function convertRequires(source) {
        return source.split('\n').map(convertLine).join('\n')
          .replace(/\b__dirname\b/g, 'import.meta.dirname')
          .replace(/\b__filename\b/g, 'import.meta.filename');
      }`,
    tests: [
      ['requires become imports', `assert.equal(mod.convertRequires("const fs = require('node:fs');\\nconst { join, resolve: r } = require(\\"node:path\\");\\nrequire('./polyfill');"), "import fs from 'node:fs';\\nimport { join, resolve as r } from \\"node:path\\";\\nimport './polyfill.js';");`],
      ['relative specifiers get .js only when needed', `assert.equal(mod.convertRequires("const util = require('./util');\\nconst cfg = require('../config.json');\\nlet db = require('../lib/db')"), "import util from './util.js';\\nimport cfg from '../config.json';\\nimport db from '../lib/db.js';");`],
      ['exports become export statements', `assert.equal(mod.convertRequires("exports.add = (a, b) => a + b;\\nmodule.exports.VERSION = '1.0';\\nmodule.exports = createApp;"), "export const add = (a, b) => a + b;\\nexport const VERSION = '1.0';\\nexport default createApp;");`],
      ['__dirname and untouched lines', `assert.equal(mod.convertRequires("const here = __dirname;\\nconst file = __filename + '.bak';\\n  const inner = require('x');\\nif (x) module.exports = y;"), "const here = import.meta.dirname;\\nconst file = import.meta.filename + '.bak';\\n  const inner = require('x');\\nif (x) module.exports = y;");`],
    ],
    hints: ['Write one regex per pattern, anchored with `^` and `$`, and try them in order.', 'Capture the quote character so you can reuse it: `([\'"])(.+?)\\2`.', 'Leave anything that does not match exactly alone; a codemod should never guess.'],
    why: 'Real codemods (like the ones used to migrate packages to ESM) follow the same discipline: transform only patterns you fully understand, leave everything else for a human. Appending `.js` to relative specifiers matters because ESM never guesses extensions, which is the next lesson\'s topic.',
    skills: ['modules', 'regex-basics'],
  }),
  drill({
    slug: 'esm-exports-list', title: 'List the exports of an ES module',
    prompt: [
      'The opposite direction from detecting CommonJS exports. Export `esmExportNames(source)` returning the sorted, unique export names of an ES module, from lines that **start with** `export`:',
      '- `export const|let|var|function|class NAME` (also `export async function NAME`) → `NAME`;',
      '- `export default ...` → `"default"`;',
      '- `export { a, b as c }` (optionally followed by `from \'...\'`) → `a`, `c`.',
    ].join('\n'),
    fn: 'esmExportNames', params: 'source',
    sol: rcode`
      export function esmExportNames(source) {
        const names = new Set();
        for (const raw of source.split('\n')) {
          const line = raw.trim();
          let m;
          if ((m = /^export\s+(?:async\s+)?(?:const|let|var|function\*?|class)\s+([A-Za-z_$][\w$]*)/.exec(line))) names.add(m[1]);
          else if (/^export\s+default\b/.test(line)) names.add('default');
          else if ((m = /^export\s*\{([^}]*)\}/.exec(line))) {
            for (const part of m[1].split(',').map((s) => s.trim()).filter(Boolean)) names.add(part.split(/\s+as\s+/).pop());
          }
        }
        return [...names].sort();
      }`,
    cases: [
      [['export const a = 1;\nexport function b() {}\nexport async function c() {}\nexport class D {}'], ['D', 'a', 'b', 'c']],
      [['const x = 1, y = 2;\nexport { x, y as why };\nexport default x;'], ['default', 'why', 'x']],
      [["export { parse as parseSemver, compare } from './semver.js';\n// export const hidden = 1;"], ['compare', 'parseSemver']],
      [['const notExported = 1;'], []],
    ],
    hints: ['Check each line against three patterns: declaration, default, and braces.', 'For `a as b`, the exported name is the part after `as`.'],
    why: 'ES module exports are static syntax, so a line-level scan is reliable for normal code, unlike CommonJS where `module.exports` can be built at run time. Bundlers rely on this to tree-shake unused exports. This is the same static-analysis skill as the codemod challenge, applied to reading ESM instead of rewriting CommonJS.',
    skills: ['modules', 'regex-basics'],
    reviewOf: `${C}/esm-cjs/convert-requires`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const resolution = lesson('resolution', 'How Node Resolves a Specifier', `
## From a string to a file

The string after \`from\` or inside \`require()\` is a **specifier**. Node turns it into a file in a few steps that depend on the specifier's kind:

| kind | example | how it resolves |
|---|---|---|
| relative | \`./util.js\`, \`../lib\` | against the importing file's folder |
| absolute | \`/srv/app/x.js\` | used as-is |
| builtin | \`node:fs\`, \`path\` | Node's own modules |
| bare | \`express\`, \`@acme/ui/button\` | searched in \`node_modules\` folders |

### Worked example: CommonJS \`require("./lib")\` from \`/app/src/index.js\`

1. Resolve the path against the folder: \`/app/src/lib\`.
2. Try it as a file: \`/app/src/lib\`, then \`lib.js\`, \`lib.json\`, \`lib.node\`.
3. Try it as a folder: read \`/app/src/lib/package.json\`; if it has \`main\`, resolve that with the same file rules (and \`main/index.js\`).
4. Otherwise try \`/app/src/lib/index.js\`, \`index.json\`, \`index.node\`.
5. Nothing found: \`Error: Cannot find module './lib'\`.

**ESM is strict.** \`import "./lib"\` does none of this guessing. The specifier must name the exact file, including its extension: \`./lib/index.js\`. Directory imports are errors.

### Bare specifiers and the exports field

For \`import "@acme/ui/button"\`, Node splits the package name (\`@acme/ui\`) from the subpath (\`./button\`), walks up looking in each \`node_modules\` folder for \`@acme/ui\`, then reads its \`package.json\`:

\`\`\`json
"exports": {
  ".": { "import": "./dist/index.mjs", "require": "./dist/index.cjs" },
  "./button": "./dist/button.js",
  "./icons/*": "./dist/icons/*.js",
  "./internal/*": null
}
\`\`\`

- Only listed subpaths can be imported. \`@acme/ui/dist/secret.js\` fails with \`ERR_PACKAGE_PATH_NOT_EXPORTED\`.
- **Conditions** pick a target based on how the package is loaded: \`import\`, \`require\`, \`node\`, \`browser\`, \`default\`. The **first matching key in object order** wins, so \`default\` must come last.
- \`*\` patterns map whole families of files; \`null\` blocks a subpath.

### Common mistakes

- Leaving off extensions in ESM imports.
- Putting \`default\` before \`import\` in a conditions object, so the \`import\` branch is never reached.
- Deep-importing a package's internal files. With \`exports\`, those paths are blocked; without it, they break on the next release.
`, [
  quiz({
    slug: 'quiz-esm-extension',
    prompt: 'In an ES module, `import { x } from "./util"` fails although `util.js` exists in the same folder. Why?',
    options: ['ESM requires the full file name, including the extension', 'Named imports need curly braces removed', 'The file must be named `util.mjs`', 'Relative imports are not allowed in ESM without an import map'],
    answer: 0,
    hints: ['Which module system tries extensions for you?'],
    explanation: 'ESM resolution matches URLs exactly, as browsers do. CommonJS tried `.js`, `.json`, and `index.js` for you, but ESM does not, so you write `./util.js`.',
  }),
  flashcard({
    slug: 'card-bare-specifier',
    front: 'What is a bare specifier, and where does Node look for it?',
    back: 'A specifier that is not relative, absolute, or a URL, like `express` or `@acme/ui/button`. Node looks for the package in `node_modules` folders, starting next to the importing file and walking up.',
    explanation: 'Bare specifiers are how you import packages. Import maps or bundler aliases can remap them, but plain Node only uses `node_modules`.',
  }),
  stepsEx({
    slug: 'worked-cjs-resolve',
    title: 'Resolving require("./lib")',
    prompt: 'Files:\n\n```text\n/app/src/index.js\n/app/src/lib/package.json   { "main": "./dist/main" }\n/app/src/lib/dist/main.js\n/app/src/lib/index.js\n```\n\n`/app/src/index.js` calls `require("./lib")`.',
    steps: [
      { text: 'Resolve the specifier against the folder of `index.js`: `/app/src/lib`. First try it as a file: `/app/src/lib`, `lib.js`, `lib.json`, `lib.node`.',
        question: 'Do any of those exist?', options: ['Yes, `/app/src/lib.js`', 'No, so Node tries `lib` as a folder'], answer: 1 },
      { text: 'None exist, so Node treats `/app/src/lib` as a folder and reads `/app/src/lib/package.json`.',
        question: 'The `main` field is `./dist/main`. Which file does Node load?', options: ['`/app/src/lib/dist/index.js`', '`/app/src/lib/dist/main.js`', '`/app/src/lib/dist/main`'], answer: 1 },
      { text: '`main` is resolved with the same file rules: `dist/main` does not exist, but `dist/main.js` does, so that wins.',
        question: 'When would `/app/src/lib/index.js` be used instead?', options: ['Never', 'If there were no `main` field, or `main` pointed at nothing'], answer: 1 },
      { text: '`index.js` is the fallback when the folder has no usable `main`. In ESM, none of this happens: you would have to write `import "./lib/dist/main.js"` exactly.' },
    ],
    hints: ['File first, then folder.'],
    explanation: 'CommonJS resolution is a sequence of guesses: exact file, added extensions, `package.json` main, then `index`. Knowing the order explains surprises like a stray `lib.js` file shadowing a whole `lib/` folder.',
  }),
  drill({
    slug: 'specifier-kind', title: 'Classify a specifier', difficulty: 1,
    prompt: 'Export `specifierKind(spec)` returning `"relative"` (starts with `./` or `../`), `"absolute"` (starts with `/`), `"builtin"` (starts with `node:`, or its first segment is one of `fs path http https crypto url os events stream util child_process zlib assert buffer`), `"url"` (any other `scheme:` prefix, like `file:` or `data:`), or `"bare"`.',
    fn: 'specifierKind', params: 'spec',
    sol: code`
      const BUILTINS = ['fs', 'path', 'http', 'https', 'crypto', 'url', 'os', 'events', 'stream', 'util', 'child_process', 'zlib', 'assert', 'buffer'];
      export function specifierKind(spec) {
        if (spec.startsWith('./') || spec.startsWith('../')) return 'relative';
        if (spec.startsWith('/')) return 'absolute';
        if (spec.startsWith('node:') || BUILTINS.includes(spec.split('/')[0])) return 'builtin';
        if (/^[a-z][a-z0-9+.-]*:/i.test(spec)) return 'url';
        return 'bare';
      }`,
    cases: [
      [['./util.js'], 'relative'],
      [['../lib'], 'relative'],
      [['/srv/app/x.js'], 'absolute'],
      [['node:fs'], 'builtin'],
      [['fs/promises'], 'builtin'],
      [['file:///srv/x.js'], 'url'],
      [['express'], 'bare'],
      [['@acme/ui/button'], 'bare'],
      [['.hidden'], 'bare'],
    ],
    hints: ['Check the prefixes in a fixed order; `node:` must be checked before the general `scheme:` rule.'],
    why: 'The kind decides the whole algorithm: relative and absolute go straight to the file system, builtins never touch it, and bare specifiers trigger the `node_modules` search. Note that `.hidden` is not relative: only `./` and `../` are.',
    skills: ['module-resolution'],
  }),
  drill({
    slug: 'parse-bare', title: 'Split a package name from its subpath',
    prompt: 'Export `parseBareSpecifier(spec)` returning `{ name, subpath }`. The name is the first segment, or the first two for scoped packages (`@scope/pkg`). The subpath is `"."` if nothing follows, else `"./"` plus the rest.',
    fn: 'parseBareSpecifier', params: 'spec',
    sol: code`
      export function parseBareSpecifier(spec) {
        const parts = spec.split('/');
        const n = spec.startsWith('@') ? 2 : 1;
        const rest = parts.slice(n);
        return { name: parts.slice(0, n).join('/'), subpath: rest.length ? './' + rest.join('/') : '.' };
      }`,
    cases: [
      [['react'], { name: 'react', subpath: '.' }],
      [['lodash/fp/map'], { name: 'lodash', subpath: './fp/map' }],
      [['@acme/ui'], { name: '@acme/ui', subpath: '.' }],
      [['@acme/ui/icons/star'], { name: '@acme/ui', subpath: './icons/star' }],
    ],
    hints: ['Count how many segments belong to the name: 1, or 2 when it starts with `@`.', "`parts = spec.split('/')`, `n = spec.startsWith('@') ? 2 : 1`. The name is `parts.slice(0, n).join('/')`; the subpath is `'.'` when nothing is left, else `'./' + parts.slice(n).join('/')`."],
    why: 'The subpath is matched against the package\'s `exports` keys, which all start with `.`, so producing `"./fp/map"` (not `"fp/map"`) lets you look it up directly.',
    skills: ['module-resolution'],
  }),
  drill({
    slug: 'join-path', title: 'Resolve a relative specifier to a path',
    prompt: 'Export `joinPath(fromFile, spec)`. `fromFile` is an absolute POSIX path, `spec` a relative specifier. Return the absolute path it points to, handling `.` and `..` segments (going above `/` stays at `/`). Do not use `node:path`.',
    fn: 'joinPath', params: 'fromFile, spec',
    sol: code`
      export function joinPath(fromFile, spec) {
        const segs = fromFile.split('/').slice(0, -1);
        for (const s of spec.split('/')) {
          if (s === '' || s === '.') continue;
          if (s === '..') { if (segs.length > 1) segs.pop(); }
          else segs.push(s);
        }
        return segs.join('/') || '/';
      }`,
    cases: [
      [['/app/src/index.js', './util.js'], '/app/src/util.js'],
      [['/app/src/index.js', '../lib/db.js'], '/app/lib/db.js'],
      [['/app/src/index.js', './a/./b/../c.js'], '/app/src/a/c.js'],
      [['/a/b.js', '../../../x.js'], '/x.js'],
      [['/app/index.js', './'], '/app'],
    ],
    hints: ['Start from the segments of the folder (drop the file name).', 'Push normal segments, pop on `..`, skip `.` and empty ones.'],
    why: 'Relative specifiers are relative to the **file** doing the import, not to the current working directory. That is why a module can be moved along with its neighbors without breaking, and why `process.cwd()` has nothing to do with imports.',
    skills: ['module-resolution'],
  }),
  tested({
    slug: 'resolve-cjs-relative', title: 'CommonJS resolution of a relative require',
    prompt: [
      'Export `resolveCjs(files, fromFile, spec)`. `files` maps absolute paths to contents (`package.json` contents are JSON strings). Resolve a relative `spec` the CommonJS way and return the path:',
      '1. As a file: the path, then with `.js`, `.json`, `.node` appended.',
      '2. As a folder: if `DIR/package.json` has a `main`, resolve `DIR/main` with the file rules, then as `DIR/main/index.js`; if that finds nothing, fall through.',
      '3. `DIR/index.js`, `DIR/index.json`, `DIR/index.node`.',
      'If nothing exists, throw `Error("Cannot find module \'SPEC\'")`.',
    ].join('\n'),
    fn: 'resolveCjs', params: 'files, fromFile, spec',
    pre: `const FILES = ${JSON.stringify(CJS_FILES)};`,
    sol: code`
      function join(fromFile, spec) {
        const segs = fromFile.split('/').slice(0, -1);
        for (const s of spec.split('/')) {
          if (s === '' || s === '.') continue;
          if (s === '..') { if (segs.length > 1) segs.pop(); } else segs.push(s);
        }
        return segs.join('/') || '/';
      }
      export function resolveCjs(files, fromFile, spec) {
        const has = (p) => Object.hasOwn(files, p);
        const asFile = (p) => [p, p + '.js', p + '.json', p + '.node'].find(has);
        const asIndex = (d) => [d + '/index.js', d + '/index.json', d + '/index.node'].find(has);
        const base = join(fromFile, spec);
        const file = asFile(base);
        if (file) return file;
        const pj = base + '/package.json';
        if (has(pj)) {
          const main = JSON.parse(files[pj]).main;
          if (main) {
            const target = join(pj, main);
            const hit = asFile(target) ?? asIndex(target);
            if (hit) return hit;
          }
        }
        const index = asIndex(base);
        if (index) return index;
        throw new Error("Cannot find module '" + spec + "'");
      }`,
    tests: [
      ['exact files and added extensions', `assert.equal(mod.resolveCjs(FILES, '/app/src/index.js', './util'), '/app/src/util.js'); assert.equal(mod.resolveCjs(FILES, '/app/src/index.js', './util.js'), '/app/src/util.js'); assert.equal(mod.resolveCjs(FILES, '/app/src/index.js', './config'), '/app/src/config.json'); assert.equal(mod.resolveCjs(FILES, '/app/src/index.js', './addon'), '/app/src/addon.node');`],
      ['folders with index files', `assert.equal(mod.resolveCjs(FILES, '/app/src/index.js', './db'), '/app/src/db/index.js'); assert.equal(mod.resolveCjs(FILES, '/app/src/index.js', './views'), '/app/src/views/index.json');`],
      ['package.json main', `assert.equal(mod.resolveCjs(FILES, '/app/src/index.js', './lib'), '/app/src/lib/dist/main.js');`],
      ['a broken main falls back to index.js', `assert.equal(mod.resolveCjs(FILES, '/app/src/index.js', './broken'), '/app/src/broken/index.js');`],
      ['relative to the importing file', `assert.equal(mod.resolveCjs(FILES, '/app/src/db/index.js', '../util'), '/app/src/util.js');`],
      ['not found', `assert.throws(() => mod.resolveCjs(FILES, '/app/src/index.js', './nope'), /Cannot find module '\\.\\/nope'/);`],
    ],
    hints: ['Write small helpers: `asFile(path)` and `asIndex(dir)`, each returning the first existing candidate.', 'Resolve `main` relative to the package folder.'],
    why: 'This is the algorithm from the Node documentation (`LOAD_AS_FILE`, then `LOAD_AS_DIRECTORY`), minus caching. Every extra guess is a file-system check, which is one reason ESM dropped the guessing: it is faster and unambiguous.',
    skills: ['module-resolution'],
  }),
  tested({
    slug: 'resolve-esm-relative', title: 'ESM resolution with helpful errors',
    prompt: [
      'Export `resolveEsm(files, fromFile, spec)` for a relative `spec`. ESM only accepts the exact path. Compute the target path and:',
      '- return it if it exists in `files`;',
      '- else, if some file lives inside it as a folder (a key starts with `TARGET/`), throw `Error("Directory import \'TARGET\' is not supported")`;',
      '- else, if `TARGET` plus one of `.js`, `.mjs`, `.cjs`, `.json` exists (checked in that order), throw `Error("Cannot find module \'TARGET\'. Did you mean \'SPEC.EXT\'?")`;',
      '- else throw `Error("Cannot find module \'TARGET\'")`.',
    ].join('\n'),
    fn: 'resolveEsm', params: 'files, fromFile, spec',
    pre: `const FILES = ${JSON.stringify(CJS_FILES)};`,
    sol: code`
      export function resolveEsm(files, fromFile, spec) {
        const segs = fromFile.split('/').slice(0, -1);
        for (const s of spec.split('/')) {
          if (s === '' || s === '.') continue;
          if (s === '..') { if (segs.length > 1) segs.pop(); } else segs.push(s);
        }
        const target = segs.join('/') || '/';
        if (Object.hasOwn(files, target)) return target;
        if (Object.keys(files).some((f) => f.startsWith(target + '/'))) throw new Error("Directory import '" + target + "' is not supported");
        for (const ext of ['.js', '.mjs', '.cjs', '.json']) {
          if (Object.hasOwn(files, target + ext)) throw new Error("Cannot find module '" + target + "'. Did you mean '" + spec + ext + "'?");
        }
        throw new Error("Cannot find module '" + target + "'");
      }`,
    tests: [
      ['exact paths resolve', `assert.equal(mod.resolveEsm(FILES, '/app/src/index.js', './util.js'), '/app/src/util.js'); assert.equal(mod.resolveEsm(FILES, '/app/src/db/index.js', '../config.json'), '/app/src/config.json');`],
      ['missing extension gets a suggestion', `assert.throws(() => mod.resolveEsm(FILES, '/app/src/index.js', './util'), { message: "Cannot find module '/app/src/util'. Did you mean './util.js'?" });`],
      ['directory imports are rejected', `assert.throws(() => mod.resolveEsm(FILES, '/app/src/index.js', './db'), { message: "Directory import '/app/src/db' is not supported" });`],
      ['plain not found', `assert.throws(() => mod.resolveEsm(FILES, '/app/src/index.js', './nothing.js'), { message: "Cannot find module '/app/src/nothing.js'" });`],
      ['a prefix is not a folder', `assert.throws(() => mod.resolveEsm({ '/a/dbx/x.js': '' }, '/a/i.js', './db'), { message: "Cannot find module '/a/db'" });`],
    ],
    hints: ['Resolve the path first, then test the cases in order.', 'Check `target + "/"` as a prefix so `/a/dbx` is not mistaken for `/a/db`.'],
    why: 'ESM resolution is exact, but good tools still explain *why* something failed. Node itself adds a "Did you mean" hint for a missing extension. The trailing slash in the folder check is the same prefix trap seen with `files` whitelists: `db` must not match `dbx`.',
    skills: ['module-resolution', 'error-handling'],
  }),
  drill({
    slug: 'node-modules-dirs', title: 'Where Node looks for packages',
    prompt: 'Export `nodeModulesDirs(fromFile)` returning the `node_modules` folders Node searches for a bare specifier imported by `fromFile`: start in the file\'s folder and walk up to `/`, nearest first. Skip any folder whose own name is `node_modules` (Node never looks in `node_modules/node_modules`).',
    fn: 'nodeModulesDirs', params: 'fromFile',
    sol: code`
      export function nodeModulesDirs(fromFile) {
        const parts = fromFile.split('/').slice(1, -1);
        const out = [];
        for (let i = parts.length; i >= 0; i--) {
          if (i > 0 && parts[i - 1] === 'node_modules') continue;
          out.push('/' + parts.slice(0, i).map((p) => p + '/').join('') + 'node_modules');
        }
        return out;
      }`,
    cases: [
      [['/app/src/index.js'], ['/app/src/node_modules', '/app/node_modules', '/node_modules']],
      [['/app/node_modules/express/lib/router.js'], ['/app/node_modules/express/lib/node_modules', '/app/node_modules/express/node_modules', '/app/node_modules', '/node_modules']],
      [['/index.js'], ['/node_modules']],
    ],
    hints: ['Take the folder segments and build a path for each prefix, longest first.', "Drop the file name, then for `i` from the number of folder segments down to 0 build `'/' + segs.slice(0, i).join('/')` and append `/node_modules`. Skip a prefix whose last segment is `node_modules`, and make sure the root gives `/node_modules`."],
    why: 'This list explains the whole nesting design of `node_modules`: a package nested under `express` is found first from inside express, and the top-level folder is the shared fallback for everyone.',
    skills: ['module-resolution'],
  }),
  parsonsEx({
    slug: 'parsons-find-package', title: 'Find a package folder',
    prompt: 'Arrange the lines so `findPackageDir(files, fromFile, name)` returns the first `node_modules/NAME` folder that has a `package.json`, or `null`.',
    lines: [
      'function findPackageDir(files, fromFile, name) {',
      '  for (const dir of nodeModulesDirs(fromFile)) {',
      '    const candidate = dir + "/" + name;',
      '    if (candidate + "/package.json" in files) {',
      '      return candidate;',
      '    }',
      '  }',
      '  return null;',
      '}',
    ],
    distractors: ['  return candidate;'],
    hints: ['Return `null` only after every folder has been checked.'],
    explanation: 'The loop checks the folders nearest first and returns as soon as a package is found, which is what makes nested copies shadow hoisted ones. The distractor returns outside the loop, where `candidate` does not exist.',
    skills: ['module-resolution'],
  }),
  spotEx({
    slug: 'spot-default-first', title: 'ESM users get the CommonJS build',
    prompt: 'Users report that `import { thing } from "acme-lib"` loads `dist/index.cjs` instead of the ES module build, which breaks tree-shaking. Click the line that causes it.',
    code: code`
      {
        "name": "acme-lib",
        "version": "2.0.0",
        "exports": {
          ".": {
            "types": "./dist/index.d.ts",
            "default": "./dist/index.cjs",
            "import": "./dist/index.mjs"
          }
        }
      }`,
    bugLines: [7],
    hints: ['Conditions are checked in object order, and `default` always matches.'],
    explanation: 'Node picks the first condition key that matches, and `default` matches everything, so `import` on line 8 is never reached. `default` must be the last key (use `require` for the CommonJS build, then `default`). Line 8 is correct but unreachable; the misplaced line 7 is the cause.',
    skills: ['debugging', 'module-resolution'],
  }),
  matchEx({
    slug: 'match-specifiers',
    prompt: 'Match each import (from an ES module) with what happens.',
    pairs: [
      ['`import "./util.js"`', 'Loads the file next to the importer'],
      ['`import "./util"`', 'Fails: ESM does not add extensions'],
      ['`import "node:fs"`', 'Loads a Node builtin, no disk lookup'],
      ['`import "@acme/ui/button"`', 'Looks up @acme/ui in node_modules, then its exports'],
      ['`import "@acme/ui/dist/x.js"` (not exported)', 'Fails with ERR_PACKAGE_PATH_NOT_EXPORTED'],
    ],
    hints: ['Sort them by specifier kind first.'],
    explanation: 'Relative specifiers must be exact, builtins skip the file system, and bare specifiers go through `node_modules` and the package\'s `exports` map, which blocks anything it does not list.',
  }),
  tested({
    slug: 'resolve-exports', title: 'Challenge: resolve the exports field', difficulty: 3,
    prompt: [
      'Export `resolveExports(exportsField, subpath, conditions)`. `subpath` is `"."` or `"./x"`; `conditions` is an array such as `["node", "import"]` (`"default"` always matches). Return the target string, or `null` if the subpath is not exported.',
      '- `exportsField` may be a string (the target for `"."` only), a **conditions object** (no key starts with `.`; it applies to `"."`), or a **subpath map** (every key starts with `.`).',
      '- An exact subpath key wins. Otherwise use pattern keys containing one `*`: a key matches when the subpath starts with the part before `*` and ends with the part after it; with several matches, the longest prefix before `*` wins. Replace every `*` in the target with the matched text.',
      '- A target is a string, `null` (explicitly blocked: return `null`), or a conditions object: walk its keys **in order** and use the first key that is `"default"` or in `conditions`. If that key\'s value is a nested conditions object with no match, continue with the next key.',
    ].join('\n'),
    fn: 'resolveExports', params: 'exportsField, subpath, conditions',
    sol: code`
      export function resolveExports(exportsField, subpath, conditions) {
        const isConditions = (o) => o !== null && typeof o === 'object' && Object.keys(o).every((k) => !k.startsWith('.'));
        const map = typeof exportsField === 'string' || isConditions(exportsField) ? { '.': exportsField } : exportsField;
        // Returns a string, null (blocked), or undefined (no condition matched).
        const pick = (target, star) => {
          if (target === null) return null;
          if (typeof target === 'string') return star === undefined ? target : target.replaceAll('*', star);
          for (const [key, value] of Object.entries(target)) {
            if (key !== 'default' && !conditions.includes(key)) continue;
            const result = pick(value, star);
            if (result !== undefined) return result;
          }
          return undefined;
        };
        if (Object.hasOwn(map, subpath) && !subpath.includes('*')) return pick(map[subpath]) ?? null;
        let best = null;
        for (const key of Object.keys(map)) {
          const i = key.indexOf('*');
          if (i === -1) continue;
          const pre = key.slice(0, i), post = key.slice(i + 1);
          if (subpath.length >= pre.length + post.length && subpath.startsWith(pre) && subpath.endsWith(post)) {
            if (!best || pre.length > best.pre.length) best = { key, pre, star: subpath.slice(pre.length, subpath.length - post.length) };
          }
        }
        return best ? pick(map[best.key], best.star) ?? null : null;
      }`,
    tests: [
      ['string shorthand', `assert.equal(mod.resolveExports('./index.js', '.', ['import']), './index.js'); assert.equal(mod.resolveExports('./index.js', './x', ['import']), null);`],
      ['top-level conditions', `const e = { import: './esm/index.js', require: './cjs/index.cjs' };
assert.equal(mod.resolveExports(e, '.', ['node', 'import']), './esm/index.js'); assert.equal(mod.resolveExports(e, '.', ['node', 'require']), './cjs/index.cjs'); assert.equal(mod.resolveExports(e, '.', ['browser']), null);`],
      ['nested conditions fall through', `const e = { '.': { types: './index.d.ts', node: { import: './node.mjs', require: './node.cjs' }, default: './browser.js' } };
assert.equal(mod.resolveExports(e, '.', ['node', 'import']), './node.mjs'); assert.equal(mod.resolveExports(e, '.', ['browser', 'import']), './browser.js'); assert.equal(mod.resolveExports(e, '.', ['node', 'module']), './browser.js');`],
      ['subpaths and patterns', `const e = { '.': './index.js', './utils': './src/utils.js', './features/*': './src/features/*.js', './features/private/*': null, './*.css': './styles/*.css' };
assert.equal(mod.resolveExports(e, './utils', []), './src/utils.js'); assert.equal(mod.resolveExports(e, './features/a/b', []), './src/features/a/b.js'); assert.equal(mod.resolveExports(e, './features/private/x', []), null); assert.equal(mod.resolveExports(e, './theme.css', []), './styles/theme.css'); assert.equal(mod.resolveExports(e, './secret', []), null);`],
      ['order of conditions matters', `assert.equal(mod.resolveExports({ default: './a.js', import: './b.mjs' }, '.', ['import']), './a.js');`],
    ],
    hints: ['Normalize first: turn a string or a conditions object into `{ ".": value }`.', 'Write a recursive `pick(target, star)` that returns a string, `null`, or `undefined` for "no condition matched".', 'For patterns, check prefix and suffix, and keep the match with the longest prefix.'],
    why: 'This is the core of Node\'s `PACKAGE_EXPORTS_RESOLVE`. The three outcomes of `pick` matter: `undefined` means "try the next condition", while `null` means "deliberately blocked, stop". Ordered conditions are why `default` goes last, and longest-prefix pattern matching lets a package expose a folder while blocking one subfolder.',
    skills: ['module-resolution', 'recursion'],
  }),
  tested({
    slug: 'resolve-bare-legacy', title: 'Resolve a package without an exports field',
    prompt: [
      'Older packages have no `exports`. Export `resolveBare(files, fromFile, spec)` for a bare `spec`:',
      '1. Split it into package name and subpath (scoped names have two segments).',
      '2. Walk the `node_modules` folders from `fromFile` upward (skipping folders named `node_modules`), and use the first `DIR/NAME` that has a `package.json`. If none, throw `Error("Cannot find package \'NAME\'")`.',
      '3. For the root subpath, resolve `main` (default `index.js`) relative to the package with the CommonJS file rules: exact, `.js`, `.json`, then `/index.js`. For a deeper subpath, apply the same rules to `PKG/SUBPATH`.',
      '4. If no file is found, throw `Error("Cannot find module \'SPEC\'")`.',
    ].join('\n'),
    fn: 'resolveBare', params: 'files, fromFile, spec',
    pre: `const FILES = {
  '/app/node_modules/lodash/package.json': '{"main":"lodash.js"}', '/app/node_modules/lodash/lodash.js': '', '/app/node_modules/lodash/fp/map.js': '',
  '/app/node_modules/@acme/ui/package.json': '{}', '/app/node_modules/@acme/ui/index.js': '', '/app/node_modules/@acme/ui/button/index.js': '',
  '/app/node_modules/express/package.json': '{"main":"./lib/express"}', '/app/node_modules/express/lib/express.js': '',
  '/app/node_modules/express/node_modules/debug/package.json': '{"main":"src/index"}', '/app/node_modules/express/node_modules/debug/src/index.js': '',
  '/app/node_modules/debug/package.json': '{"main":"main.js"}', '/app/node_modules/debug/main.js': '',
  '/app/src/index.js': '',
};`,
    sol: code`
      export function resolveBare(files, fromFile, spec) {
        const has = (p) => Object.hasOwn(files, p);
        const parts = spec.split('/');
        const n = spec.startsWith('@') ? 2 : 1;
        const name = parts.slice(0, n).join('/');
        const sub = parts.slice(n).join('/');
        const dirs = fromFile.split('/').slice(1, -1);
        let pkgDir = null;
        for (let i = dirs.length; i >= 0 && !pkgDir; i--) {
          if (i > 0 && dirs[i - 1] === 'node_modules') continue;
          const candidate = '/' + dirs.slice(0, i).map((d) => d + '/').join('') + 'node_modules/' + name;
          if (has(candidate + '/package.json')) pkgDir = candidate;
        }
        if (!pkgDir) throw new Error("Cannot find package '" + name + "'");
        const rel = sub || JSON.parse(files[pkgDir + '/package.json']).main || 'index.js';
        const base = pkgDir + '/' + rel.replace(/^\\.\\//, '');
        const hit = [base, base + '.js', base + '.json', base + '/index.js'].find(has);
        if (!hit) throw new Error("Cannot find module '" + spec + "'");
        return hit;
      }`,
    tests: [
      ['main and the default index.js', `assert.equal(mod.resolveBare(FILES, '/app/src/index.js', 'lodash'), '/app/node_modules/lodash/lodash.js'); assert.equal(mod.resolveBare(FILES, '/app/src/index.js', '@acme/ui'), '/app/node_modules/@acme/ui/index.js'); assert.equal(mod.resolveBare(FILES, '/app/src/index.js', 'express'), '/app/node_modules/express/lib/express.js');`],
      ['deep subpaths', `assert.equal(mod.resolveBare(FILES, '/app/src/index.js', 'lodash/fp/map'), '/app/node_modules/lodash/fp/map.js'); assert.equal(mod.resolveBare(FILES, '/app/src/index.js', '@acme/ui/button'), '/app/node_modules/@acme/ui/button/index.js');`],
      ['nested copies win from inside the parent', `assert.equal(mod.resolveBare(FILES, '/app/node_modules/express/lib/express.js', 'debug'), '/app/node_modules/express/node_modules/debug/src/index.js'); assert.equal(mod.resolveBare(FILES, '/app/src/index.js', 'debug'), '/app/node_modules/debug/main.js');`],
      ['errors', `assert.throws(() => mod.resolveBare(FILES, '/app/src/index.js', 'react'), /Cannot find package 'react'/); assert.throws(() => mod.resolveBare(FILES, '/app/src/index.js', 'lodash/nope'), /Cannot find module 'lodash\\/nope'/);`],
    ],
    hints: ['Reuse the ideas from earlier drills: split the specifier, list `node_modules` folders, then apply file rules.', 'Stop at the first folder that has `NAME/package.json`.'],
    why: 'Without `exports`, every file in a package is importable and `main` is just the default entry, which is why deep imports like `lodash/fp/map` worked for years. The nested-copy test shows resolution and layout working together: from inside express, the private `debug` is found before the hoisted one.',
    skills: ['module-resolution'],
    reviewOf: `${C}/resolution/resolve-exports`,
  }),
]);

export default module_('module-resolution', 'ESM, CommonJS & Module Resolution', [esmCjs, resolution]);
