import { lesson, module_, quiz, codeEx, fnEx, reviewEx, retrieve, code } from '../_lib.mjs';
import { carry, explainBack, step, core, withOptions } from './_carry.mjs';

// Module 5: which module format a file is, linting and formatting in CI, and workspaces.

const moduleFormats = lesson('module-formats', 'ES modules and CommonJS in Node', `
## Which format is this file?

Node decides per file:

- \`.mjs\` is always an ES module, \`.cjs\` always CommonJS.
- \`.js\` follows the \`"type"\` field of the **nearest** \`package.json\` walking up from the file: \`"module"\` means ESM; \`"commonjs"\` or no field means CommonJS. The search stops at the first \`package.json\` it finds, even one without a \`type\`.

## What each format can load

- ESM \`import\` can load ES modules and CommonJS (the CommonJS \`module.exports\` becomes the default import; named imports work only when Node can detect them).
- CommonJS \`require()\` can load CommonJS, and on Node 22.12+ also synchronous ES modules; an ES module that uses top-level \`await\` fails with \`ERR_REQUIRE_ASYNC_MODULE\`. \`await import()\` works everywhere.
- ESM needs **full relative paths** with extensions (\`./db.js\`, not \`./db\`), has no \`__dirname\` (use \`import.meta.dirname\`), and no \`require\` unless you create one.

### Worked example: switching a server to ESM

You add \`"type": "module"\` to \`package.json\`. On startup:

\`\`\`text
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '/app/src/db' imported from /app/src/server.js
\`\`\`

\`import { connect } from './db'\` worked under CommonJS because \`require\` tries extensions; ESM does not. Change it to \`'./db.js'\`. Next, \`ReferenceError: __dirname is not defined in ES module scope\`: replace \`__dirname\` with \`import.meta.dirname\`. A test helper folder that must stay CommonJS can get its own \`package.json\` with \`"type": "commonjs"\`, or use \`.cjs\` files.

### Common mistakes

- Expecting the first line of a file (\`import\` vs \`require\`) to decide the format.
- Leaving off extensions in ESM imports.
- A library's \`exports\` map with \`"default"\` before \`"import"\`: Node takes the first matching condition, and \`default\` always matches.
`, [
  retrieve('errors-modules/modules-and-data/small-public-api', carry('tooling:module-resolution/resolution', 'quiz-esm-extension', {
    options: [
      'ESM requires the full file name, including the extension',
      'Named imports from relative files need a default export too',
      'The file must be renamed to `util.mjs` before it can be imported',
      'Relative imports are only allowed inside a `"type": "module"` package',
    ],
  })),
  carry('tooling:module-resolution/esm-cjs', 'quiz-js-default'),
  carry('tooling:module-resolution/esm-cjs', 'out-interop-default'),
  withOptions(carry('tooling:module-resolution/esm-cjs', 'worked-format-detect'), {
    0: ['It depends on whether the file starts with `import`'],
    1: ['It fails: `.cjs` files are not allowed in a module package'],
    2: ['It depends on whether the file starts with `require`'],
  }),
  carry('tooling:module-resolution/esm-cjs', 'spot-dirname-esm'),
  carry('tooling:practice-lab/spot-the-bug', 'spot-esm-extension'),
  carry('tooling:module-resolution/esm-cjs', 'card-esm-globals'),
  carry('tooling:module-resolution/resolution', 'card-bare-specifier'),
  withOptions(carry('tooling:module-resolution/resolution', 'worked-cjs-resolve'), { 0: ['Yes, `/app/src/lib/index.js` counts as a file match'], 2: ['Only for `import`, never for `require`'] }),
  carry('tooling:module-resolution/resolution', 'spot-default-first'),
  carry('tooling:module-resolution/resolution', 'match-specifiers'),
  carry('tooling:practice-lab/matching', 'match-module-errors'),
  carry('tooling:practice-lab/recall-deck', 'card-exports-order'),
  carry('tooling:module-resolution/esm-cjs', 'fill-esm-helpers'),
  core(carry('tooling:module-resolution/esm-cjs', 'module-format', { skills: ['modules'] })),
  core(carry('tooling:module-resolution/esm-cjs', 'import-outcome', { skills: ['modules'] })),
  explainBack({
    slug: 'explain-module-format',
    title: 'Explain: how Node picks a module format',
    prompt: 'In 2–3 sentences, explain how Node decides whether a `.js` file is an ES module or CommonJS, and what changes when you switch a server to ESM.',
    solution: '.mjs and .cjs decide by themselves; a .js file follows the type field of the nearest package.json, where "module" means ESM and anything else CommonJS. After switching to ESM, relative imports need full file names with extensions and __dirname becomes import.meta.dirname, which is why the switch often fails on the first start.',
    rubric: [
      { id: 'extension', label: 'Says .mjs/.cjs decide by extension.' },
      { id: 'nearest-type', label: 'Says .js follows the nearest package.json "type".' },
      { id: 'switch-why', label: 'Names what breaks on switching (extensions, __dirname) and why the error appears.' },
    ],
    hints: ['Which package.json does Node read for a given file?'],
    explanation: 'Module-format errors look mysterious until you know the two rules. Then each one maps to a one-line fix.',
    skills: ['modules'],
  }),
]);

const ESLINT_SOLUTION = code`
  export default [
    { ignores: ['dist/**', 'coverage/**'] },
    {
      files: ['**/*.js'],
      languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
      rules: {
        eqeqeq: 'error',
        'no-unused-vars': 'error',
        'no-console': 'warn',
      },
    },
  ];
`;

const ESLINT_PRE = code`
  const config = mod.default;
  const blocks = Array.isArray(config) ? config : [];
  const level = (v) => (Array.isArray(v) ? v[0] : v);
  const isError = (v) => level(v) === 'error' || level(v) === 2;
  const jsBlock = blocks.find((b) => b && Array.isArray(b.files) && b.files.includes('**/*.js'));
`;

const lintAndFormat = lesson('lint-and-format', 'Linting and formatting in CI', `
## Two different tools

A **formatter** (Prettier, \`biome format\`) rewrites layout: quotes, indentation, line breaks. It has almost no options, on purpose: the point is that nobody argues about style again. A **linter** (ESLint, \`biome lint\`) finds *patterns that are likely bugs*: \`==\` instead of \`===\`, unused variables, a missing \`await\`, a \`console.log\` left in. Formatters change code; linters report (and sometimes offer safe fixes).

## Where they run

1. In the editor, on save, for fast feedback.
2. As npm scripts: \`"lint": "eslint ."\`, \`"format:check": "prettier --check ."\`.
3. **In CI, in check mode**, on every push and pull request. CI must *fail* when code is unformatted or a rule is broken. Running \`--fix\` or \`--write\` in CI "fixes" files in a throwaway checkout and passes, while the repository keeps the problem.

Then review time goes to behaviour, not to commas.

### Worked example: a flat config

ESLint 9 reads \`eslint.config.js\`, an array of config objects applied in order:

\`\`\`js
export default [
  { ignores: ['dist/**'] },                  // an object with only ignores: global ignores
  {
    files: ['**/*.js'],
    languageOptions: { sourceType: 'module' },
    rules: { eqeqeq: 'error', 'no-unused-vars': 'error' },
  },
];
\`\`\`

Rule levels are \`"off"\`, \`"warn"\` and \`"error"\` (or 0, 1, 2); only errors fail \`eslint\`'s exit code. A rule you really must silence on one line gets \`// eslint-disable-next-line <rule> -- reason\`, never a file-wide disable.

### Common mistakes

- \`eslint . || true\` in CI, so lint never fails the build.
- Disabling a whole file to get one change through.
- Formatting rules in ESLint fighting the formatter: let the formatter own layout.
`, [
  carry('tooling:quality-monorepos/linting', 'quiz-linter-vs-formatter'),
  carry('tooling:quality-monorepos/linting', 'card-disable-next-line'),
  withOptions(carry('tooling:quality-monorepos/linting', 'worked-rule-run'), {
    0: ['Yes, but only as a warning'],
    1: ['Only when the string is longer than one word'],
    2: ['`Unexpected string comparison.`'],
  }),
  carry('tooling:quality-monorepos/linting', 'spot-eqeqeq-includes'),
  carry('tooling:quality-monorepos/linting', 'match-quality-tools'),
  quiz({
    slug: 'quiz-lint-in-ci',
    prompt: 'Which CI step enforces formatting correctly?',
    options: [
      '`npx prettier --check .`, which fails the job when a file is not formatted',
      '`npx prettier --write .`, which formats every file before the tests run',
      '`npx prettier --write . && git add .`, so the formatted files are staged',
      '`npx prettier --check . || true`, so a style issue never blocks a merge',
    ],
    answer: 0,
    hints: ['Which one can make the job fail?'],
    explanation: 'CI should check, not fix: `--check` exits non-zero when anything is unformatted, so the author runs the formatter locally and commits the result. Writing files in CI changes a throwaway checkout and passes, and `|| true` turns the check off.',
    skills: ['linting'],
  }),
  core(codeEx({
    slug: 'eslint-flat-config',
    title: 'Write the ESLint config',
    prompt: `Write an \`eslint.config.js\` (ESLint 9 flat config) as your module's **default export**: an array of config objects.

- One object ignores \`dist/**\` (an object whose only key is \`ignores\`, which makes it a global ignore).
- One object applies to \`files: ['**/*.js']\`, sets \`languageOptions.sourceType\` to \`'module'\`, and turns on these rules: \`eqeqeq\` and \`no-unused-vars\` at error level, \`no-console\` as a warning.

No imports are needed.`,
    starter: 'export default [\n  // your config objects here\n];\n',
    solution: ESLINT_SOLUTION,
    tests: [
      { name: 'the default export is an array of config objects', code: `${ESLINT_PRE}\nassert.ok(Array.isArray(config), 'export default an array (a flat config)');\nassert.ok(blocks.length >= 2, 'the config needs at least two objects');` },
      { name: 'dist is globally ignored', code: `${ESLINT_PRE}\nconst ignore = blocks.find((b) => b && Object.keys(b).length === 1 && Array.isArray(b.ignores));\nassert.ok(ignore, 'add an object whose only key is ignores');\nassert.ok(ignore.ignores.includes('dist/**'), 'ignore dist/**');` },
      { name: 'a block for **/*.js uses ES modules', code: `${ESLINT_PRE}\nassert.ok(jsBlock, "add an object with files: ['**/*.js']");\nassert.equal(jsBlock.languageOptions?.sourceType, 'module', "set languageOptions.sourceType to 'module'");` },
      { name: 'eqeqeq and no-unused-vars are errors', code: `${ESLINT_PRE}\nassert.ok(jsBlock && jsBlock.rules, 'the **/*.js block needs rules');\nassert.ok(isError(jsBlock.rules.eqeqeq), 'eqeqeq must be at error level');\nassert.ok(isError(jsBlock.rules['no-unused-vars']), 'no-unused-vars must be at error level');` },
      { name: 'no-console is a warning, not an error', code: `${ESLINT_PRE}\nassert.ok(jsBlock && jsBlock.rules, 'the **/*.js block needs rules');\nconst v = level(jsBlock.rules['no-console']);\nassert.ok(v === 'warn' || v === 1, 'no-console should be "warn" (1)');` },
    ],
    hints: ['A flat config is just `export default [ {...}, {...} ]`.', 'Rule levels are "off", "warn", "error" (or 0, 1, 2).'],
    explanation: 'The config is data: ESLint applies the objects in order to the files they match. A global ignore keeps build output out of the lint run, and choosing the level matters because only `error` makes `eslint` exit non-zero in CI; a stray `console.log` is worth a warning, a loose `==` is worth failing the build.',
    skills: ['linting'],
  })),
  core(reviewEx({
    slug: 'review-lint-change',
    title: 'Review a "make CI green" change',
    prompt: 'The lint job kept failing, so a teammate changed the workflow and one source file. Flag the problems. The `@@` lines name the files.',
    diff: [
      '@@ .github/workflows/ci.yml @@',
      '       - run: npm ci',
      '-      - run: npm run lint',
      '+      - run: npx eslint . --fix',
      '+      - run: npx prettier --write .',
      '       - run: npm test',
      '@@ src/notes.js @@',
      '+/* eslint-disable */',
      ' export function findNote(notes, id) {',
      '-  return notes.find((n) => n.id === id);',
      '+  return notes.find((n) => n.id == id);',
      ' }',
    ].join('\n'),
    lang: 'yaml',
    issues: [
      { match: 'eslint . --fix', category: 'bug', note: '`--fix` rewrites files in CI\'s throwaway checkout, so the job passes while the repository keeps the problems (and unfixable errors are still the only failures). CI should run the check: `npm run lint`.' },
      { match: 'prettier --write', category: 'bug', note: 'Same problem for formatting: use `prettier --check` so unformatted code fails the job.' },
      { match: 'eslint-disable */', category: 'bug', note: 'A file-wide disable hides every rule, including the one that would catch the change below. Fix the code, or disable one rule on one line with a reason.' },
      { match: 'n.id == id', category: 'bug', note: 'Loose equality: `"1" == 1` is true, so a string id from the URL now matches. This is exactly what `eqeqeq` reports.' },
    ],
    hints: ['Which of these lines can still make the job fail?'],
    explanation: 'Every change here makes CI greener and the code worse. Lint and format checks exist to fail; when they fail, the fix is in the code, not in the pipeline.',
    skills: ['linting'],
  })),
  explainBack({
    slug: 'explain-lint-in-ci',
    title: 'Explain: formatter, linter and CI',
    prompt: 'In 2–3 sentences, explain the different jobs of a formatter and a linter, and how they should run in CI.',
    solution: 'A formatter rewrites layout so nobody argues about style, while a linter reports patterns that are likely bugs, such as == or an unused variable. Both run in CI in check mode on every push, failing the job instead of fixing files, so review time goes to behaviour rather than to commas and obvious mistakes.',
    rubric: [
      { id: 'formatter', label: 'Says a formatter owns layout and ends style debates.' },
      { id: 'linter', label: 'Says a linter catches likely bugs, with an example.' },
      { id: 'ci-why', label: 'Says both run in CI in check mode (fail, not fix), and why: reviewers focus on behaviour.' },
    ],
    hints: ['Which of the two would flag `==`?'],
    explanation: 'Automating style and bug patterns is the cheapest review there is. It only works if the automation is allowed to say no.',
    skills: ['linting'],
  }),
]);

const AFFECTED = code`
  export function affectedPackages(graph, changed) {
    const dependents = {};
    for (const [name, deps] of Object.entries(graph)) {
      for (const dep of deps) (dependents[dep] ??= []).push(name);
    }
    const seen = new Set();
    const stack = [...changed];
    while (stack.length) {
      const name = stack.pop();
      if (seen.has(name)) continue;
      seen.add(name);
      stack.push(...(dependents[name] ?? []));
    }
    return [...seen].sort();
  }
`;

const GRAPH = { utils: [], ui: ['utils'], 'ui-kit': ['ui'], api: ['utils'], web: ['ui', 'utils'], docs: [] };

const workspaces = lesson('workspaces', 'Workspaces and monorepos', `
## One repository, several packages

Many full-stack teams keep the web app, the API and shared packages in one repository. **npm workspaces** make that work: the root \`package.json\` lists \`"workspaces": ["apps/*", "packages/*"]\`, and one \`npm install\` at the root installs every package's dependencies into a single \`node_modules\` with **one lockfile**, and links each workspace package there. \`apps/web\` importing \`@acme/ui\` gets the local \`packages/ui\` source, not a published copy.

Consequences:

- A change to \`packages/ui\` is immediately used by \`apps/web\`, so it must be **tested with its dependents** in the same pull request.
- One lockfile means one version of each external dependency across the repository, unless a package truly needs another.
- \`npm run test --workspaces\` runs a script in every package; \`npm run dev -w apps/web\` runs one.

### Worked example: what does CI need to test?

\`\`\`text
utils   (packages/utils)
ui      (packages/ui)       depends on utils
ui-kit  (packages/ui-kit)   depends on ui
api     (apps/api)          depends on utils
web     (apps/web)          depends on ui, utils
\`\`\`

A pull request changes \`packages/ui/src/button.js\`. The owning package is \`ui\` (its folder is a prefix of the path *followed by a slash*, so \`packages/ui-kit\` does not own it). Then walk the graph backwards: \`ui-kit\` and \`web\` depend on \`ui\`. The **affected** set is \`ui\`, \`ui-kit\`, \`web\`; \`utils\` and \`api\` cannot be broken by this change. CI builds \`ui\` first, then the other two in parallel.

### Common mistakes

- Prefix matching paths without the slash, so \`packages/ui\` claims \`packages/ui-kit\`'s files.
- Walking the graph forwards (testing \`utils\`) instead of towards dependents.
- A \`package-lock.json\` inside each workspace instead of one at the root.
`, [
  carry('tooling:quality-monorepos/monorepos', 'quiz-workspaces', {
    options: [
      'The local `packages/ui` source, linked into `node_modules`',
      'The latest `@acme/ui` from the npm registry, pinned in the lockfile',
      'Nothing until `@acme/ui` is published to a registry the app can reach',
      'A copy of `packages/ui` made at install time',
    ],
  }),
  carry('tooling:quality-monorepos/monorepos', 'out-waves'),
  carry('tooling:quality-monorepos/monorepos', 'card-workspace-protocol'),
  withOptions(carry('tooling:quality-monorepos/monorepos', 'worked-affected'), { 0: ['Both, since every package under `packages/` shares the file'] }),
  carry('tooling:quality-monorepos/monorepos', 'spot-prefix-affected'),
  carry('tooling:practice-lab/recall-deck', 'card-affected'),
  carry('tooling:quality-monorepos/monorepos', 'fill-workspaces'),
  core(fnEx({
    slug: 'affected-packages',
    title: 'Which workspaces does a change affect?',
    prompt: 'Export `affectedPackages(graph, changed)`. `graph` maps every workspace package name to the names of the workspace packages it depends on. `changed` lists the packages whose files changed. Return, sorted, the changed packages plus every package that depends on one of them directly or transitively: everything CI must rebuild and test.',
    fn: 'affectedPackages',
    starter: 'export function affectedPackages(graph, changed) {\n  // your code here\n}\n',
    solution: AFFECTED,
    cases: [
      { args: [GRAPH, ['ui']], expect: ['ui', 'ui-kit', 'web'] },
      { args: [GRAPH, ['utils']], expect: ['api', 'ui', 'ui-kit', 'utils', 'web'] },
      { args: [GRAPH, ['web']], expect: ['web'] },
      { args: [GRAPH, ['docs', 'ui-kit']], expect: ['docs', 'ui-kit'] },
      { args: [GRAPH, []], expect: [] },
      { args: [{ a: ['b'], b: ['c'], c: [], d: ['a', 'c'] }, ['c']], expect: ['a', 'b', 'c', 'd'] },
    ],
    hints: ['Invert the graph first: for each package, who depends on it?', 'Then walk from the changed packages with a stack and a `seen` set.'],
    explanation: 'Dependencies point from a package to what it uses, but breakage travels the other way: from a changed package to everything that uses it. Inverting the graph once and walking it from the changed set gives the affected set, and the `seen` set keeps diamonds (web depends on ui and utils) from being visited twice.',
    skills: ['monorepos'],
  })),
  explainBack({
    slug: 'explain-workspaces',
    title: 'Explain: workspaces and affected packages',
    prompt: 'In 2–3 sentences, explain what npm workspaces do in a monorepo and which packages a pull request that changes a shared package must test.',
    solution: 'Workspaces install every package of the repository with one root install and one lockfile, linking local packages so apps import the shared source directly. A change to a shared package can break everything that depends on it, so CI tests that package plus all its direct and transitive dependents, and can skip the rest.',
    rubric: [
      { id: 'one-lockfile', label: 'Says workspaces share one install and one lockfile and link local packages.' },
      { id: 'dependents', label: 'Says the changed package and all its (transitive) dependents must be tested.' },
      { id: 'why', label: 'Explains why: dependents use the local source immediately, so they can break.' },
    ],
    hints: ['Which direction does breakage travel in the dependency graph?'],
    explanation: 'The link that makes a monorepo convenient (instant use of local changes) is also what makes testing only the changed package unsafe.',
    skills: ['monorepos'],
  }),
]);

// The pointer to the project lives in the module's last lesson.
workspaces.explanation += `
## Now do it for real

${step('ci-workflow', 'A CI workflow that tests every push')} has you write a real workflow file; add the lint and format checks there in check mode, after \`npm ci\`. ${step('package-config', 'package.json scripts and config that fails fast')} is where the \`lint\` and \`test\` scripts live.
`;

export default module_('modules-quality', 'Module Formats, Linting and Workspaces', [moduleFormats, lintAndFormat, workspaces]);
