import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Node Toolchain course, reviewed through six teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course. **Answer it in your head, or out loud, before you flip.** Pulling the answer out of memory is the practice; rereading notes builds much weaker memories than retrieval does.

After flipping, rate yourself honestly:

- **Again**: you could not produce the answer, or it was wrong. The card comes back soon.
- **Got it**: you produced it with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What does \`^0.4.2\` allow?*

1. Commit to an answer first, for example: "anything below 1.0.0".
2. Flip: \`>=0.4.2 <0.5.0\`. Below 1.0.0 the caret locks the **minor** number, because 0.x releases may break in a minor.
3. Your answer would have accepted a breaking \`0.5.0\`. That is wrong, so press **Again**. The mistake you just made is exactly the one this card exists to fix, and it will stick better for having been made.

### Common mistakes

- Flipping immediately. Without a committed answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Skipping the explanation after a miss. The explanation is where the correction happens.
`, [
  flashcard({ slug: 'card-dep-sections', front: 'What is the difference between `devDependencies` and `peerDependencies`?', back: '`devDependencies` are only needed while working on the package (tests, build tools) and are skipped for consumers. `peerDependencies` are packages the **host project** must provide, like the framework a plugin extends.', explanation: 'Putting a framework in `dependencies` instead of `peerDependencies` can install a second copy of it.' }),
  flashcard({ slug: 'card-prerelease-order', front: 'Put these in order: `1.0.0`, `1.0.0-rc.1`, `1.0.0-alpha.10`, `1.0.0-alpha.2`.', back: '`1.0.0-alpha.2` < `1.0.0-alpha.10` < `1.0.0-rc.1` < `1.0.0`. Numeric identifiers compare as numbers, text compares as text, and a release beats its prereleases.', explanation: 'String sorting would put `alpha.10` before `alpha.2`; semver compares identifier by identifier.' }),
  flashcard({ slug: 'card-prerelease-ranges', front: 'Does `^1.2.0` match `1.3.0-beta.1`?', back: 'No. A prerelease only matches a range that mentions a prerelease of the **same** `major.minor.patch`, such as `>=1.3.0-beta.0`.', explanation: 'This rule keeps unstable builds out of normal installs unless you opt in.' }),
  flashcard({ slug: 'card-lockfile', front: 'What does a lockfile record that `package.json` does not?', back: 'The exact resolved version of **every** package in the tree, transitive ones included, plus where each tarball came from (`resolved`) and its hash (`integrity`).', explanation: 'Ranges describe what is acceptable; the lockfile records what was chosen, so every install reproduces it.' }),
  flashcard({ slug: 'card-npm-ci', front: 'Why use `npm ci` instead of `npm install` in CI?', back: '`npm ci` installs exactly what the lockfile says, deletes `node_modules` first, and **fails** if the lockfile and `package.json` disagree. `npm install` may rewrite the lockfile instead.', explanation: 'CI should test the tree that was reviewed, or fail loudly.' }),
  flashcard({ slug: 'card-pre-post', front: 'What does `npm run build` run when `prebuild` and `postbuild` exist?', back: '`prebuild`, then `build`, then `postbuild`, stopping at the first non-zero exit code.', explanation: 'Hooks are found purely by name, and a failure skips everything after it.' }),
  flashcard({ slug: 'card-env-precedence', front: 'By default, which wins: a variable in `.env` or the same variable already set in the real environment?', back: 'The real environment. A `.env` loader only fills in missing variables unless you explicitly ask it to override.', explanation: 'That lets a deploy platform override any development default.' }),
  flashcard({ slug: 'card-js-format', front: 'How does Node decide whether a `.js` file is an ES module?', back: 'It reads the `type` field of the **nearest** `package.json`: `"module"` means ESM; `"commonjs"` or no `type` means CommonJS. `.mjs` and `.cjs` always decide on their own.', explanation: 'The nearest `package.json` wins even if it has no `type`.' }),
  flashcard({ slug: 'card-exports-order', front: 'Why must `"default"` be the last key in an `exports` conditions object?', back: 'Node picks the **first** key that matches, and `default` always matches, so any condition after it is unreachable.', explanation: 'Object key order is meaningful in `exports`.' }),
  flashcard({ slug: 'card-affected', front: 'In a monorepo, which packages are "affected" by a change?', back: 'The packages that own a changed file, plus every package that depends on them, directly or transitively.', explanation: 'Building only affected packages, in topological order, keeps CI fast without skipping anything that could break.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. You put them in order. It isolates **structure**: what must happen first, what goes inside a loop, and when to return. Toolchain code is full of order-sensitive logic: compare major before minor, try a file before a folder, parse before you merge, build dependencies before dependents.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: \`productionDeps(pkg)\`. Scrambled:

\`\`\`js
  return [...names].sort();
function productionDeps(pkg) {
  const names = new Set(Object.keys(pkg.dependencies ?? {}));
}
\`\`\`

1. The signature comes first, and the closing brace last.
2. \`names\` must exist before it is returned, so the \`Set\` line comes next.
3. The \`return\` goes last inside the function.

If a distractor such as \`Object.keys(pkg.devDependencies ?? {})\` were offered, you would reject it: a production install skips dev dependencies.

### Common mistakes

- Placing lines by how they look instead of tracing the data. Ask: "what does this line need to exist already?"
- Using a distractor because it looks almost right. Distractors usually contain the exact bug the topic warns about.
- Forgetting that indentation tells you which block a line belongs to.
`, [
  parsonsEx({
    slug: 'parsons-caret',
    title: 'Check a caret range',
    prompt: 'Arrange the lines so `inCaretRange(v, base)` returns whether version `v` satisfies `^base` (versions are `[major, minor, patch]` arrays; `cmp` compares two of them).',
    lines: [
      'function inCaretRange(v, base) {',
      '  const [M, m, p] = base;',
      '  const upper = M > 0 ? [M + 1, 0, 0]',
      '    : m > 0 ? [0, m + 1, 0]',
      '    : [0, 0, p + 1];',
      '  return cmp(v, base) >= 0 && cmp(v, upper) < 0;',
      '}',
    ],
    distractors: ['  return cmp(v, base) >= 0 && cmp(v, upper) <= 0;'],
    hints: ['The upper bound is exclusive.'],
    explanation: 'The upper bound bumps the left-most non-zero part, and the check is "at least base, strictly below upper". The distractor uses `<=`, which would accept `2.0.0` for `^1.2.3`, a breaking release.',
    skills: ['semver'],
  }),
  parsonsEx({
    slug: 'parsons-lock-check',
    title: 'Lockfile sync check',
    prompt: 'Arrange the lines so `lockProblems(deps, lock, satisfies)` reports dependencies that are missing from the lockfile or locked outside their range.',
    lines: [
      'function lockProblems(deps, lock, satisfies) {',
      '  const problems = [];',
      '  for (const [name, range] of Object.entries(deps)) {',
      '    if (!(name in lock)) problems.push(`${name} is missing`);',
      '    else if (!satisfies(lock[name], range)) problems.push(`${name} is out of range`);',
      '  }',
      '  return problems;',
      '}',
    ],
    hints: ['Check for a missing entry before reading its version.'],
    explanation: 'Each declared dependency is checked twice in order: does it exist in the lockfile, and if so, does the locked version still satisfy the range? Checking existence first avoids calling `satisfies` with `undefined`.',
    skills: ['dependency-management'],
  }),
  parsonsEx({
    slug: 'parsons-env-line',
    title: 'Parse one .env line',
    prompt: 'Arrange the lines so `parseLine(line)` returns `[key, value]`, or `null` for blank and comment lines.',
    lines: [
      'function parseLine(line) {',
      '  const text = line.trim();',
      '  if (text === "" || text.startsWith("#")) return null;',
      '  const eq = text.indexOf("=");',
      '  const key = text.slice(0, eq).trim();',
      '  const value = text.slice(eq + 1).trim();',
      '  return [key, value];',
      '}',
    ],
    distractors: ['  const [key, value] = text.split("=");'],
    hints: ['Values such as URLs can contain `=`.'],
    explanation: 'The line is trimmed, skipped if blank or a comment, and split at the **first** `=` only. The distractor splits at every `=`, so `URL=postgres://h/db?ssl=true` would lose `=true`.',
    skills: ['deployment'],
  }),
  parsonsEx({
    slug: 'parsons-cjs-order',
    title: 'CommonJS resolution order',
    prompt: 'Arrange the lines so `resolveCjs(base, has)` tries a path as a file first, then as a folder with an index file.',
    lines: [
      'function resolveCjs(base, has) {',
      '  for (const candidate of [base, base + ".js", base + ".json"]) {',
      '    if (has(candidate)) return candidate;',
      '  }',
      '  for (const candidate of [base + "/index.js", base + "/index.json"]) {',
      '    if (has(candidate)) return candidate;',
      '  }',
      '  throw new Error("Cannot find module");',
      '}',
    ],
    hints: ['Files come before folders; the error comes only after every candidate failed.'],
    explanation: 'CommonJS tries the exact path and added extensions before treating the path as a folder, which is why a stray `lib.js` shadows a `lib/` folder. The error is thrown only after both loops find nothing.',
    skills: ['module-resolution'],
  }),
  parsonsEx({
    slug: 'parsons-lint-rule',
    title: 'An eqeqeq rule',
    prompt: 'Arrange the lines into a rule that reports `==` and `!=` operators from a token list.',
    lines: [
      'function eqeqeq(tokens) {',
      '  return tokens',
      '    .filter((t) => t.type === "punctuator")',
      '    .filter((t) => t.value === "==" || t.value === "!=")',
      '    .map((t) => ({ line: t.line, message: `Use ${t.value}= instead.` }));',
      '}',
    ],
    distractors: ['    .filter((t) => t.value.includes("=="))'],
    hints: ['`"==="` contains `"=="`.'],
    explanation: 'The rule keeps punctuator tokens, then exactly `==` or `!=`, and maps each one to a report. The distractor uses `includes`, which would also flag every correct `===` and `!==`.',
    skills: ['linting'],
  }),
  parsonsEx({
    slug: 'parsons-waves',
    title: 'Build in parallel waves',
    prompt: 'Arrange the lines so `waves(deps)` groups packages into waves, each depending only on earlier waves.',
    lines: [
      'function waves(deps) {',
      '  const done = new Set();',
      '  const result = [];',
      '  while (done.size < Object.keys(deps).length) {',
      '    const ready = Object.keys(deps).filter((p) => !done.has(p) && deps[p].every((d) => done.has(d)));',
      '    if (ready.length === 0) throw new Error("cycle");',
      '    ready.forEach((p) => done.add(p));',
      '    result.push(ready);',
      '  }',
      '  return result;',
      '}',
    ],
    hints: ['Detect a cycle before marking anything as done.'],
    explanation: 'Each round collects every package whose dependencies are all built; those can run in parallel. If nothing is ready while packages remain, they form a cycle. Marking the wave as done only after computing it keeps packages in the same wave independent of each other.',
    skills: ['monorepos'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Fill-in-the-blank exercises give you a working program with a few holes. Each blank is **one decision**: a field name, an operator, a version, a flag. The surrounding code tells you what fits, so read all of it before typing anything.

In toolchain work, most bugs are exactly this size: \`dependencies\` instead of \`devDependencies\`, \`<=\` instead of \`<\`, \`npm install\` instead of \`npm ci\`, \`default\` in the wrong place. Practicing at that scale trains the eye for them.

### Worked example

\`\`\`json
"exports": {
  ".": { "___": "./dist/index.mjs", "require": "./dist/index.cjs", "___": "./dist/index.mjs" }
}
\`\`\`

1. The first target is the ES module build, and the second key already handles CommonJS. The first blank is \`import\`.
2. The last key is a fallback for every other environment. Fallbacks go last, so the second blank is \`default\`.
3. Check the order: \`import\`, \`require\`, \`default\`. Node picks the first match, so the fallback cannot shadow the others.

### Common mistakes

- Typing before reading the whole snippet. Later lines often decide earlier blanks.
- Writing a whole expression where one token is asked for.
- Ignoring case: code blanks are case-sensitive (\`devDependencies\`, not \`devdependencies\`).
`, [
  fillEx({
    slug: 'fill-dep-sections',
    title: 'The right dependency section',
    prompt: 'A React component library needs `clsx` at run time, uses `vitest` only for its tests, and expects the app to provide React. Fill in the section names.',
    template: '{\n  "___": { "clsx": "^2.1.0" },\n  "___": { "vitest": "^1.6.0" },\n  "___": { "react": ">=18" }\n}',
    blanks: [['dependencies'], ['devDependencies'], ['peerDependencies']],
    hints: ['Who provides React: the library or the app?'],
    explanation: 'Run-time code goes in `dependencies`, test tools in `devDependencies`, and the framework the host app owns in `peerDependencies`, so the app and the library share one copy of React.',
  }),
  fillEx({
    slug: 'fill-range-bounds',
    title: 'Range upper bounds',
    prompt: 'Fill in the exclusive upper bound of each range.',
    template: '^1.4.2   means  >=1.4.2 <___\n~1.4.2   means  >=1.4.2 <___\n^0.4.2   means  >=0.4.2 <___\n1.4.x    means  >=1.4.0 <___',
    blanks: [['2.0.0'], ['1.5.0'], ['0.5.0'], ['1.5.0']],
    hints: ['Caret bumps the left-most non-zero part; tilde bumps the minor.'],
    explanation: '`^1.4.2` allows any 1.x; `~1.4.2` and `1.4.x` allow only 1.4.x patches; and below 1.0.0 the caret locks the minor, so `^0.4.2` stops before `0.5.0`.',
  }),
  fillEx({
    slug: 'fill-ci-install',
    title: 'Reproducible installs in CI',
    prompt: 'Fill in the CI steps so the job installs exactly the reviewed lockfile, without dev tools, then checks for known vulnerabilities.',
    template: '$ npm ___ --omit=dev\n$ npm ___ --audit-level=high',
    blanks: [['ci'], ['audit']],
    hints: ['One command never rewrites the lockfile; the other checks advisories.'],
    explanation: '`npm ci` installs exactly what the lockfile says and fails if it is out of sync. `npm audit` compares the locked versions against known advisories, and `--audit-level=high` fails the job only for high or critical findings.',
  }),
  fillEx({
    slug: 'fill-lifecycle',
    title: 'Lifecycle hooks',
    prompt: 'Fill in the hook names: build TypeScript whenever the package is installed from git or packed, and run the tests before any publish.',
    template: '"scripts": {\n  "build": "tsc",\n  "test": "node --test",\n  "___": "npm run build",\n  "___": "npm test"\n}',
    blanks: [['prepare'], ['prepublishOnly']],
    hints: ['One hook runs on install and before packing; the other runs only before `npm publish`.'],
    explanation: '`prepare` runs after a local `npm install` and before `npm pack`/`npm publish`, so the compiled output always exists. `prepublishOnly` runs only on publish, which makes it the right place for a last test run that blocks a broken release.',
  }),
  fillEx({
    slug: 'fill-env-parse',
    title: 'Parsing env values correctly',
    prompt: 'Fill in the blanks so `PORT` becomes a number, `DEBUG` is only true for the text `"true"`, and the real environment wins over the `.env` file.',
    template: "const merged = { ...fileVars, ...___ };\nconst port = ___(merged.PORT ?? '3000');\nconst debug = merged.DEBUG ___ 'true';",
    blanks: [['processEnv', 'process.env'], ['Number', 'parseInt'], ['===', '==']],
    hints: ['With object spread, the last source wins.'],
    explanation: 'Spreading the real environment last gives it precedence. `Number` converts the string to a number. Comparing with `=== "true"` avoids the trap where `Boolean("false")` is `true`.',
  }),
  fillEx({
    slug: 'fill-module-format',
    title: 'Module formats', mode: 'text',
    prompt: 'Fill in one word or extension per blank.',
    template: 'To make every .js file in a package an ES module, set "type" to "___" in package.json. To keep one file as CommonJS inside that package, give it the ___ extension. In an ES module, a relative import must include the file ___.',
    blanks: [['module'], ['.cjs', 'cjs'], ['extension']],
    hints: ['ESM never guesses file names.'],
    explanation: '`"type": "module"` changes the meaning of `.js` for the whole package, `.cjs` opts a single file back into CommonJS, and ESM imports must name the exact file, extension included.',
  }),
  fillEx({
    slug: 'fill-exports-conditions',
    title: 'Conditional exports',
    prompt: 'Fill in the condition names so ES module users get `index.mjs`, `require()` users get `index.cjs`, and everything else falls back to the ESM build.',
    template: '"exports": {\n  ".": {\n    "___": "./dist/index.mjs",\n    "___": "./dist/index.cjs",\n    "___": "./dist/index.mjs"\n  }\n}',
    blanks: [['import'], ['require'], ['default']],
    hints: ['The fallback key always matches, so where must it go?'],
    explanation: 'Node checks the keys in order and takes the first match. `import` and `require` select by how the package is loaded, and `default` must be last because it matches everything.',
  }),
  fillEx({
    slug: 'fill-workspace-protocol',
    title: 'The workspace protocol', mode: 'text',
    prompt: 'The local package `@acme/utils` is at version 1.4.0. Fill in what each spec becomes when a dependent package is published.',
    template: '"workspace:*" becomes ___\n"workspace:^" becomes ___\n"workspace:~" becomes ___',
    blanks: [['1.4.0'], ['^1.4.0'], ['~1.4.0']],
    hints: ['`*` means the exact current version.'],
    explanation: 'Inside the monorepo, `workspace:` always links the local package. On publish it is replaced by a real range built from the local version, so registry users get an installable dependency.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each exercise describes a **symptom**: what went in and what came out wrong. Your job is to click the line that *causes* it. That is not always the line where the symptom shows up.

### Worked example

Symptom: \`sortVersions(["1.9.0", "1.10.0"])\` returns \`["1.10.0", "1.9.0"]\`.

\`\`\`js
function sortVersions(list) {
  return [...list].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}
\`\`\`

1. Reproduce in your head: compare \`"1.10.0"\` and \`"1.9.0"\` with \`<\`.
2. Strings compare character by character. At index 2, \`"1"\` is less than \`"9"\`, so \`"1.10.0"\` sorts first.
3. The comparator is the cause: it compares strings, not numbers. Click line 2. The fix splits each version into numbers and compares major, then minor, then patch.

A good habit for every item here: **trace one concrete input through the code** before guessing. Most toolchain bugs are an off-by-one in a range, a prefix check without a slash, or an order that was supposed to matter.

### Common mistakes

- Clicking the line where the error is thrown instead of the line that produced the bad value.
- Clicking several "suspicious" lines. Only select lines that must change.
- Reading the code without the symptom in mind. The symptom tells you which branch to trace.
`, [
  spotEx({
    slug: 'spot-max-satisfying-first',
    title: 'npm installs an old version',
    prompt: 'For `range = "^1.0.0"` and `versions = ["1.0.0", "1.4.2", "1.2.0"]`, this resolver picks `1.0.0` instead of the newest match, `1.4.2`. Click the buggy line.',
    code: code`
      function maxSatisfying(versions, range) {
        let best = null;
        for (const v of versions) {
          if (!satisfies(v, range)) continue;
          if (best === null || compare(v, best) > 0) best = v;
          return best;
        }
        return best;
      }`,
    bugLines: [6],
    hints: ['How many versions does the loop actually look at?'],
    explanation: 'The `return` inside the loop exits after the first matching version, so later, newer versions are never compared. Removing line 6 lets the loop finish and the final `return best` on line 8 returns the highest match.',
    skills: ['debugging', 'semver'],
  }),
  spotEx({
    slug: 'spot-prerelease-equal',
    title: 'A release candidate counts as the release',
    prompt: '`compareSemver("2.0.0-rc.1", "2.0.0")` returns `0`, so the release check treats the release candidate as if 2.0.0 were already installed. Click the buggy line.',
    code: code`
      function compareSemver(a, b) {
        const pa = parse(a), pb = parse(b);
        for (const k of ['major', 'minor', 'patch']) {
          if (pa[k] !== pb[k]) return pa[k] < pb[k] ? -1 : 1;
        }
        return 0;
      }`,
    bugLines: [6],
    hints: ['What happens when major, minor, and patch all tie?'],
    explanation: 'When the numbers tie, the function returns 0 without looking at the prerelease. A version with a prerelease must sort below the plain release, so line 6 should fall through to a prerelease comparison (`return comparePrerelease(pa.prerelease, pb.prerelease)`).',
    skills: ['debugging', 'semver'],
  }),
  spotEx({
    slug: 'spot-lockdiff-added',
    title: 'New packages show up as "changed from undefined"',
    prompt: 'Adding `chalk@5.3.0` to the lockfile makes this diff report `"chalk: undefined -> 5.3.0"` under `changed`, and nothing under `added`. Click the buggy line.',
    code: code`
      function lockDiff(before, after) {
        const added = [], changed = [];
        for (const [name, v] of Object.entries(after)) {
          if (before[name] !== v) changed.push(name + ': ' + before[name] + ' -> ' + v);
          else if (!(name in before)) added.push(name + '@' + v);
        }
        return { added, changed };
      }`,
    bugLines: [4, 5],
    hints: ['For a new package, which condition is checked first, and is it true?'],
    explanation: 'For a new package, `before[name]` is `undefined`, which is `!== v`, so line 4 catches it as a change. Line 5 can never run for a new package, because a missing name always fails the first check. Both lines must change: test `!(name in before)` first, then `before[name] !== v`.',
    skills: ['debugging', 'dependency-management'],
  }),
  spotEx({
    slug: 'spot-post-after-failure',
    title: 'Deploying a failed build',
    prompt: 'When `build` exits with code 1, this runner still runs `postbuild` (which deploys) and finally reports success with exit code 0. Click the buggy lines.',
    code: code`
      function runPhases(scripts, name, exec) {
        let failed = 0;
        for (const phase of ['pre' + name, name, 'post' + name]) {
          if (!(phase in scripts)) continue;
          const code = exec(scripts[phase]);
          if (code !== 0) failed = code;
        }
        return 0;
      }`,
    bugLines: [6, 8],
    hints: ['What should happen right after a step fails, and what should be returned?'],
    explanation: 'Line 6 records the failure but keeps looping, so `postbuild` still runs. Line 8 then ignores `failed` and reports success. npm stops at the first failure: line 6 should `return code`, and the final return is only reached when everything passed.',
    skills: ['debugging', 'npm-scripts'],
  }),
  spotEx({
    slug: 'spot-dotenv-split',
    title: 'The database URL loses its options',
    prompt: 'With `.env` containing `DATABASE_URL=postgres://u:p@db/app?sslmode=require`, the app connects without SSL: `DATABASE_URL` is read as `postgres://u:p@db/app?sslmode`. Click the buggy line.',
    code: code`
      function parseDotenv(text) {
        const vars = {};
        for (const raw of text.split('\\n')) {
          const line = raw.trim();
          if (!line || line.startsWith('#')) continue;
          const [key, value] = line.split('=');
          vars[key.trim()] = value.trim();
        }
        return vars;
      }`,
    bugLines: [6],
    hints: ['How many pieces does `split("=")` produce for that line?'],
    explanation: '`split("=")` cuts at every `=`, and destructuring keeps only the first two pieces, so `=require` is dropped. Split at the first `=` only: `const eq = line.indexOf("=")`, then slice before and after it.',
    skills: ['debugging', 'deployment'],
  }),
  spotEx({
    slug: 'spot-esm-extension',
    title: 'ERR_MODULE_NOT_FOUND after switching to ESM',
    prompt: 'After setting `"type": "module"`, startup fails with `Error [ERR_MODULE_NOT_FOUND]: Cannot find module \'/app/src/db\' imported from /app/src/server.js`. The file `/app/src/db.js` exists. Click the line to fix.',
    code: code`
      import express from 'express';
      import { readFile } from 'node:fs/promises';
      import { connect } from './db';
      import routes from './routes/index.js';

      const app = express();
      app.use(routes);`,
    bugLines: [3],
    hints: ['Which relative import does not name a complete file?'],
    explanation: 'ESM does not add extensions, so `./db` must be written `./db.js`. Line 4 already names the full file, and lines 1 and 2 are bare and builtin specifiers, which resolve differently.',
    skills: ['debugging', 'module-resolution'],
  }),
  spotEx({
    slug: 'spot-topo-reversed',
    title: 'The web app builds before its UI library',
    prompt: 'For `{ utils: [], ui: ["utils"], web: ["ui"] }`, this function returns `["web", "ui", "utils"]`, so CI builds the web app against a missing UI build. Click the buggy line.',
    code: code`
      function buildOrder(graph) {
        const order = [];
        const visit = (name, seen = new Set()) => {
          if (order.includes(name) || seen.has(name)) return;
          seen.add(name);
          order.push(name);
          for (const dep of graph[name]) visit(dep, seen);
        };
        Object.keys(graph).sort().reverse().forEach((n) => visit(n));
        return order;
      }`,
    bugLines: [6],
    hints: ['Is a package added to the order before or after its dependencies are visited?'],
    explanation: 'Line 6 pushes a package before visiting its dependencies, which produces dependents first. In a depth-first topological sort, push **after** the loop over dependencies, so every package lands after everything it needs.',
    skills: ['debugging', 'monorepos'],
  }),
  spotEx({
    slug: 'spot-files-prefix',
    title: 'A stray file gets published',
    prompt: 'With `"files": ["lib"]`, the published package unexpectedly contains `library-notes.txt`, an internal file at the project root. Click the buggy line.',
    code: code`
      function publishedFiles(pkg, allFiles) {
        return allFiles.filter((f) => {
          if (f === 'package.json') return true;
          return pkg.files.some((entry) => f.startsWith(entry));
        }).sort();
      }`,
    bugLines: [4],
    hints: ['Does `"library-notes.txt"` start with `"lib"`?'],
    explanation: 'A plain prefix check treats `lib` as a prefix of `library-notes.txt`. A folder entry should only match the entry itself or paths under it: `f === entry || f.startsWith(entry + "/")`. It is the same trap as detecting changed packages in a monorepo.',
    skills: ['debugging', 'dependency-management'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the pairs

Matching exercises show a column of items on the left and shuffled answers on the right. They practice **discrimination**: telling apart ideas that are easy to confuse because they live close together, like \`npm ci\` and \`npm install\`, or \`ERR_MODULE_NOT_FOUND\` and \`ERR_PACKAGE_PATH_NOT_EXPORTED\`.

### Worked example

Match each range to what it accepts:

| left | right |
|---|---|
| \`^1.2.3\` | any 1.x at or above 1.2.3 |
| \`~1.2.3\` | 1.2.x at or above 1.2.3 |
| \`1.2.3\` | exactly 1.2.3 |

1. Start with the item you are surest about: a bare version is exact.
2. Between \`^\` and \`~\`, ask which part each one locks. Tilde locks the minor, so it is the narrower "1.2.x" answer.
3. The remaining answer belongs to the caret. Use elimination only as a last step, and double-check it.

### Common mistakes

- Matching on a shared keyword instead of the meaning. Several answers may mention "lockfile" or "module".
- Not revisiting early guesses once later pairs make them impossible.
- Guessing by elimination without checking that the final pair actually makes sense.
`, [
  matchEx({
    slug: 'match-ranges',
    prompt: 'Match each range with the versions it accepts.',
    pairs: [
      ['`^2.3.0`', 'Any 2.x at or above 2.3.0'],
      ['`~2.3.0`', 'Only 2.3.x patches'],
      ['`^0.3.0`', 'Only 0.3.x, since 0.x minors can break'],
      ['`>=2.0.0 <2.5.0`', 'From 2.0.0 up to, not including, 2.5.0'],
      ['`2.x || 3.x`', 'Any 2.x or 3.x release'],
    ],
    hints: ['Remember the special caret rule below 1.0.0.'],
    explanation: 'Caret locks the left-most non-zero part, tilde locks the minor, a space means AND, and `||` means OR. The 0.x caret is the one people most often get wrong.',
  }),
  matchEx({
    slug: 'match-lock-fields',
    prompt: 'Match each lockfile entry field with what it is for.',
    pairs: [
      ['`version`', 'The exact version that was resolved'],
      ['`resolved`', 'The URL the tarball was downloaded from'],
      ['`integrity`', 'A hash that detects altered or corrupted bytes'],
      ['`dependencies`', 'That package\'s own requirements, for rebuilding the tree'],
      ['`dev: true`', 'Marks a package only needed for development'],
    ],
    hints: ['Which field would change if someone tampered with a tarball?'],
    explanation: 'Together these fields let an install reproduce the exact tree without asking the registry to resolve anything: what version, from where, with which bytes, needing what, and whether production installs can skip it.',
  }),
  matchEx({
    slug: 'match-module-errors',
    prompt: 'Match each error with its most likely cause.',
    pairs: [
      ['`ERR_MODULE_NOT_FOUND` for `./util`', 'An ESM import without the file extension'],
      ['`ERR_PACKAGE_PATH_NOT_EXPORTED`', 'Importing a subpath the package exports map hides'],
      ['`ERR_REQUIRE_ASYNC_MODULE`', 'require() of an ES module that uses top-level await'],
      ['`ReferenceError: __dirname is not defined`', 'A CommonJS-only variable used in an ES module'],
      ['`Cannot find package \'zod\'`', 'The dependency is not installed in any node_modules'],
    ],
    hints: ['Sort them into "file not found", "package found but blocked", and "wrong module system".'],
    explanation: 'Each error points at a different stage: resolving a relative path, applying `exports`, loading across module systems, running ESM code with CommonJS assumptions, or finding the package at all. Reading the error code tells you which stage to inspect.',
  }),
  matchEx({
    slug: 'match-hooks',
    prompt: 'Match each npm script name with when it runs.',
    pairs: [
      ['`pretest`', 'Before npm test'],
      ['`prepare`', 'After a local npm install and before packing'],
      ['`prepublishOnly`', 'Only before npm publish'],
      ['`postinstall`', 'After the package is installed, even in consumers\' projects'],
      ['`postbuild`', 'After npm run build succeeds'],
    ],
    hints: ['Which hook runs on other people\'s machines?'],
    explanation: '`pre`/`post` hooks wrap any script by name. `prepare`, `prepublishOnly`, and `postinstall` are tied to npm events; `postinstall` also runs in every project that installs the package, which is why it is a common supply-chain attack vector.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Study a solution, one step at a time

A worked example walks through a complete solution. At each checkpoint you **predict the next step** before revealing it. Predicting turns passive reading into active practice, and a wrong prediction shows you exactly which idea to review.

### Worked example (about this format)

Question at a checkpoint: *the registry has \`2.0.0\`, \`2.3.1\`, \`2.4.0-beta.1\`, and \`3.0.0\`. Which version does \`^2.0.0\` install?*

1. Predict before revealing: list the versions inside \`>=2.0.0 <3.0.0\`.
2. \`2.4.0-beta.1\` is inside the numeric window but is a prerelease, and the range does not mention a prerelease of 2.4.0, so it is excluded.
3. The answer is \`2.3.1\`. If you predicted \`2.4.0-beta.1\`, you now know to review the prerelease rule rather than the caret rule.

### How to get the most out of these

- Cover the next step and commit to an answer, even a rough one.
- When you are wrong, re-read the step that would have told you, not just the answer.
- After the final step, try to rebuild the whole solution from memory.

### Common mistakes

- Clicking through checkpoints by elimination without thinking about the toolchain behavior.
- Reading the final answer first. It feels efficient, but it skips all the prediction practice.
- Treating a lucky guess as understanding. If you could not explain why, review the step anyway.
`, [
  stepsEx({
    slug: 'worked-pick-version',
    title: 'Which version will npm install?',
    prompt: 'The registry has `1.8.0`, `1.9.4`, `1.10.0`, `1.11.0-rc.1`, and `2.0.0` for a package. `package.json` says `"^1.9.0"`, and there is no lockfile yet.',
    steps: [
      { text: 'Expand the range first: `^1.9.0` means `>=1.9.0 <2.0.0`.',
        question: 'Which versions are inside that numeric window?', options: ['`1.9.4`, `1.10.0`, `1.11.0-rc.1`', '`1.9.4` only', 'All of them except `1.8.0`, prereleases too'], answer: 0 },
      { text: '`1.8.0` is too low and `2.0.0` is the excluded upper bound. Three candidates remain, compared numerically: `1.10.0` is higher than `1.9.4`.',
        question: 'Is `1.11.0-rc.1` allowed?', options: ['Yes, it is the newest in the window', 'No, the range mentions no prerelease of 1.11.0'], answer: 1 },
      { text: 'Prereleases only match ranges that opt in for the same `major.minor.patch`. So the candidates are `1.9.4` and `1.10.0`.',
        question: 'Which version is installed and written to the lockfile?', options: ['`1.9.4`', '`1.10.0`', '`1.11.0-rc.1`'], answer: 1 },
      { text: 'npm installs `1.10.0`, the highest matching release, and records it in the lockfile. Until someone runs `npm update` or changes the range, every `npm ci` installs `1.10.0` even after `1.12.0` ships.' },
    ],
    hints: ['Expand, filter numerically, apply the prerelease rule, then take the maximum.'],
    explanation: 'Version selection is "newest release inside the range", with numeric comparison and prereleases excluded by default. The lockfile then freezes that choice so installs stay reproducible.',
    skills: ['semver', 'dependency-management'],
  }),
  stepsEx({
    slug: 'worked-ci-drift',
    title: 'It works locally but fails in CI',
    prompt: 'A teammate added `pino` to `package.json` by hand and pushed. Locally everything works. In CI, `npm ci` fails immediately.',
    steps: [
      { text: 'Start from the CI command. `npm ci` installs exactly what the lockfile says and refuses to modify it.',
        question: 'What does `npm ci` check before installing?', options: ['That the lockfile satisfies every dependency in package.json', 'That node_modules is up to date', 'Nothing, it always installs the newest versions allowed by the ranges'], answer: 0 },
      { text: 'The lockfile has no entry for `pino`, because nobody ran `npm install` after editing `package.json`. `npm ci` reports the lockfile as out of sync and exits.',
        question: 'Why did it work on the teammate\'s machine?', options: ['Their node_modules already had pino from an earlier experiment', 'Local installs ignore package.json', 'pino is a builtin module'], answer: 0 },
      { text: 'Local `node_modules` can contain anything left over from earlier installs, which hides the missing lockfile entry. CI starts clean, so it sees the truth.',
        question: 'What is the right fix?', options: ['Change CI to `npm install`', 'Run `npm install` locally and commit the updated lockfile', 'Delete the lockfile'], answer: 1 },
      { text: 'Running `npm install` resolves `pino`, writes it to the lockfile, and the commit makes CI reproducible again. Switching CI to `npm install` would hide this class of bug instead of fixing it.' },
    ],
    hints: ['Compare what CI starts from with what a developer\'s machine has.'],
    explanation: 'A clean CI install is a feature: it proves the lockfile describes the project. "Works on my machine" usually means leftover state, and the fix is to update the committed lockfile, not to relax CI.',
    skills: ['dependency-management', 'debugging'],
  }),
  stepsEx({
    slug: 'worked-config-startup',
    title: 'Loading config at startup',
    prompt: 'Mode is `production`. Files: `.env` has `PORT=3000` and `LOG_LEVEL=debug`; `.env.production` has `LOG_LEVEL=warn`. The platform sets `PORT=8080`. The schema requires `PORT` (number), `LOG_LEVEL` (enum: debug, info, warn), and `DATABASE_URL` (string, required).',
    steps: [
      { text: 'Layer the files from lowest to highest priority: `.env`, then `.env.production`.',
        question: 'What is `LOG_LEVEL` after layering the files?', options: ['`debug`', '`warn`'], answer: 1 },
      { text: '`.env.production` is more specific than `.env`, so it wins: `LOG_LEVEL=warn`, `PORT=3000` from the files so far.',
        question: 'Now merge with the real environment. What is `PORT`?', options: ['`"3000"`', '`"8080"`', '`3000`'], answer: 1 },
      { text: 'Real environment variables win by default, so `PORT` is the string `"8080"`. Next comes validation, which converts types and checks required keys.',
        question: 'What does validation report?', options: ['Nothing, the config is valid', '`DATABASE_URL is required`', '`PORT must be a number`'], answer: 1 },
      { text: '`PORT` converts to the number `8080` and `LOG_LEVEL` is a valid enum value, but `DATABASE_URL` is missing everywhere. The app prints the error and exits **before** starting the server, instead of crashing on the first database query.' },
    ],
    hints: ['Files first, then the environment, then validation.'],
    explanation: 'A config loader is a pipeline: layer files by specificity, let the real environment override, then validate everything at once. Failing fast at startup with a complete error list is far easier to debug than a crash deep inside a request.',
    skills: ['deployment', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-monorepo-import',
    title: 'Resolving a workspace import',
    prompt: 'In a monorepo, `apps/web/src/main.js` (an ES module) runs `import { Button } from "@acme/ui/button"`. `packages/ui/package.json` is `{ "name": "@acme/ui", "exports": { ".": "./dist/index.js", "./button": { "import": "./dist/button.mjs", "default": "./dist/button.cjs" } } }`, and workspaces linked it to `node_modules/@acme/ui` at the repo root.',
    steps: [
      { text: 'Classify the specifier: it is bare. Split it into the package name `@acme/ui` and the subpath `./button`.',
        question: 'Where does Node look for `@acme/ui` first?', options: ['`apps/web/src/node_modules/@acme/ui`', '`packages/ui` directly', 'The npm registry'], answer: 0 },
      { text: 'Node walks up: `apps/web/src/node_modules`, `apps/web/node_modules`, `apps/node_modules`, then the root `node_modules`, where the workspace link points to `packages/ui`.',
        question: 'The package has an `exports` field. Which key handles the subpath?', options: ['`"."`', '`"./button"`', 'None, so the import fails'], answer: 1 },
      { text: '`"./button"` is an exact key, and its value is a conditions object. The importer is an ES module, so the active conditions include `import`.',
        question: 'Which file is loaded?', options: ['`packages/ui/dist/button.mjs`', '`packages/ui/dist/button.cjs`', '`packages/ui/dist/index.js`'], answer: 0 },
      { text: '`import` is the first matching key, so Node loads `dist/button.mjs` from the linked folder. If someone deep-imported `@acme/ui/dist/secret.js`, the exports map would block it with `ERR_PACKAGE_PATH_NOT_EXPORTED`, even inside the monorepo.' },
    ],
    hints: ['Find the package with the node_modules walk, then apply its exports map.'],
    explanation: 'Workspace packages resolve exactly like registry packages: a `node_modules` walk finds the link, and `exports` with ordered conditions picks the file. That is why monorepo packages should declare `exports` and dependencies properly; the same rules apply after publishing.',
    skills: ['module-resolution', 'monorepos'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
