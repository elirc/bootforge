import { lesson, module_, quiz, reviewEx, retrieve } from '../_lib.mjs';
import { carry, explainBack, step, core, withOptions, reoption, lessonLink } from './_carry.mjs';

// Module 3: package.json, semver judgement, lockfiles. Real practice: ship-it steps 6 (package config),
// 8 and 9 (npm ci in Docker and CI) and 10 (choosing the release bump).

const packageJson = lesson('package-json', 'package.json: dependencies and devDependencies', `
## What the manifest is for

\`package.json\` describes a project to the toolchain: its \`name\` and \`version\`, its entry point, its \`scripts\`, the Node versions it supports (\`engines\`), and its dependencies, in sections that decide **when** each package is installed:

| Section | Meaning | Installed by \`npm ci --omit=dev\`? |
|---|---|---|
| \`dependencies\` | needed at run time | yes |
| \`devDependencies\` | needed to build, test or lint | no |
| \`peerDependencies\` | the host project must provide it (libraries, plugins) | not by this package |
| \`optionalDependencies\` | install if possible, carry on if it fails | yes |

For an application (a server you deploy, not a library you publish), add \`"private": true\` so \`npm publish\` refuses to upload it by accident.

### Worked example: where does each package go?

A notes API imports \`express\` and \`pino\` in \`src/\`. Its tests use \`node:test\` (built in) and \`supertest\`; \`eslint\` lints it; \`nodemon\` restarts it during development.

\`\`\`json
{
  "name": "notes-api",
  "private": true,
  "engines": { "node": ">=22" },
  "scripts": { "start": "node src/server.js", "dev": "nodemon src/server.js", "test": "node --test" },
  "dependencies": { "express": "^4.21.0", "pino": "^9.3.0" },
  "devDependencies": { "supertest": "^7.0.0", "eslint": "^9.9.0", "nodemon": "^3.1.0" }
}
\`\`\`

The rule is "does the running server \`import\` it?". Only \`express\` and \`pino\` qualify. The production image installs with \`npm ci --omit=dev\`, so it carries two packages and their dependencies, not a test framework and a file watcher.

### Common mistakes

- A test runner or \`nodemon\` in \`dependencies\`: bigger images, more packages for the vulnerability scanner to flag.
- A runtime package in \`devDependencies\`: tests pass locally, then the production container crashes with \`Cannot find module\`.
- \`"*"\` or \`"latest"\` as a range, which accepts any future major version.
`, [
  carry('tooling:packages/package-json', 'quiz-test-runner-section'),
  carry('tooling:packages/package-json', 'card-private'),
  reoption(carry('tooling:packages/package-json', 'worked-omit-dev'), {
    2: ['It is the host project\'s job; this package only declares the requirement', 'It is always skipped', 'It is installed as a dev dependency of this package, next to vitest and eslint'],
  }),
  carry('tooling:packages/package-json', 'match-fields'),
  carry('tooling:packages/package-json', 'spot-jest-in-deps'),
  carry('tooling:practice-lab/recall-deck', 'card-dep-sections'),
  carry('tooling:practice-lab/fill-in', 'fill-dep-sections'),
  quiz({
    slug: 'quiz-runtime-in-devdeps',
    prompt: 'Tests pass on every laptop, but the production container (built with `npm ci --omit=dev`) crashes at start with `Cannot find module \'zod\'`. What is the most likely cause?',
    options: [
      'The server imports `zod`, but it is in `devDependencies`',
      '`zod` is listed in `dependencies`, which `--omit=dev` skips',
      'The lockfile pins a version of `zod` that does not exist anymore',
      'The container runs an older Node version without `zod` built in',
    ],
    answer: 0,
    hints: ['Which section does `--omit=dev` leave out?'],
    explanation: 'Laptops run a full install, so a runtime package filed under `devDependencies` is still present there. The production install omits that section, and the first import fails. Move it to `dependencies`. A missing published version would fail the install itself, not the start.',
    skills: ['dependency-management'],
  }),
  core(carry('tooling:packages/package-json', 'production-deps')),
  core(reviewEx({
    slug: 'review-package-json',
    title: 'Review a service\'s package.json',
    prompt: 'This `package.json` belongs to a web service deployed as a container built with `npm ci --omit=dev`. Flag the lines that will cause trouble and tag each one.',
    lang: 'json',
    code: [
      '{',
      '  "name": "pinboard",',
      '  "version": "1.4.0",',
      '  "private": true,',
      '  "scripts": {',
      '    "start": "nodemon src/server.js",',
      '    "test": "node --test",',
      '    "postinstall": "curl -s https://get.example.dev/setup.sh | sh"',
      '  },',
      '  "dependencies": {',
      '    "express": "*",',
      '    "nodemon": "^3.1.0",',
      '    "pino": "^9.3.0"',
      '  },',
      '  "devDependencies": {',
      '    "eslint": "^9.9.0"',
      '  }',
      '}',
    ].join('\n'),
    issues: [
      { match: '"start": "nodemon', category: 'bug', note: 'Production starts a file watcher. `start` should be `node src/server.js`; keep nodemon for a `dev` script.' },
      { match: 'postinstall', category: 'security', note: 'Every install, including CI and the image build, pipes a remote script into a shell. Remove it, or vendor and review what it does.' },
      { match: '"express": "*"', category: 'bug', note: '`*` accepts any future major, so a fresh install can jump to Express 5 with breaking changes. Use a caret range such as `^4.21.0` and rely on the lockfile.' },
      { match: '"nodemon": "^3.1.0"', category: 'performance', note: 'A development tool in `dependencies` is installed into the production image. It belongs in `devDependencies`.' },
    ],
    hints: ['For each line, ask what happens in a production install.'],
    explanation: 'Most package.json problems only show up in production: what `start` runs, what `--omit=dev` keeps, and which versions a fresh install may pick. Reviewing the manifest with that install in mind catches them before deploy.',
    skills: ['dependency-management', 'deployment'],
  })),
  explainBack({
    slug: 'explain-deps-vs-devdeps',
    title: 'Explain: dependencies versus devDependencies',
    prompt: 'In 2–3 sentences, explain how you decide whether a package belongs in `dependencies` or `devDependencies` for a web service, and why it matters for the production image.',
    solution: 'A package belongs in dependencies when the running server imports it, and in devDependencies when only building, testing or linting needs it. The production image installs with npm ci --omit=dev, so dev tools stay out of it: smaller images and fewer vulnerable packages, while a runtime package misfiled as dev crashes the container.',
    rubric: [
      { id: 'rule', label: 'States the rule: imported at run time means dependencies; build/test/lint tools mean devDependencies.' },
      { id: 'omit-dev', label: 'Says production installs omit devDependencies (npm ci --omit=dev).' },
      { id: 'why', label: 'Explains why: smaller, safer images, and the crash when a runtime package is misfiled.' },
    ],
    hints: ['Which install does the production image run?'],
    explanation: 'The two sections are a contract with the production install. Getting them right keeps images small and keeps "works on my machine" crashes out of deploys.',
    skills: ['dependency-management'],
  }),
]);

const semver = lesson('semver', 'Semver ranges and release bumps', `
## MAJOR.MINOR.PATCH

A version like \`2.4.1\` promises something about compatibility. Bump **PATCH** for a backward-compatible bug fix, **MINOR** for a backward-compatible feature (reset patch to 0), and **MAJOR** for anything that breaks callers (reset both). Prereleases such as \`2.0.0-rc.1\` sort **before** \`2.0.0\`.

## Ranges in package.json

- \`^2.4.1\` allows anything that does not change the left-most non-zero part: \`>=2.4.1 <3.0.0\`.
- \`~2.4.1\` allows patch updates only: \`>=2.4.1 <2.5.0\`.
- Below 1.0.0 the caret is narrower, because 0.x versions treat every minor as potentially breaking: \`^0.4.1\` is \`>=0.4.1 <0.5.0\`, and \`^0.0.7\` matches \`0.0.7\` only.
- A range never matches a prerelease unless it names a prerelease of the same \`major.minor.patch\`.

### Worked example: choosing the next version

Your service API is at \`1.4.2\`. Since then:

\`\`\`text
fix: handle an empty search query
feat: add ?sort=updated to GET /notes
docs: explain the sort options
\`\`\`

The fix alone would be \`1.4.3\`. The new query parameter is a backward-compatible feature, so the release is **\`1.5.0\`**. Had one change removed a field from a response, or made an optional parameter required, it would be **\`2.0.0\`**: existing callers break. The question is always "what does this change break *for callers*", not how big the diff is.

### Common mistakes

- Sorting versions as strings: \`"1.10.0" < "1.9.0"\` alphabetically.
- Calling a renamed response field a "small fix" and shipping it as a patch.
- Expecting \`^0.3.1\` to accept \`0.4.0\`.
`, [
  carry('tooling:packages/semver', 'quiz-caret-zero'),
  carry('tooling:packages/semver', 'out-string-sort'),
  carry('tooling:packages/semver', 'card-semver-parts'),
  carry('tooling:packages/semver', 'worked-caret-expand'),
  carry('tooling:packages/semver', 'spot-caret-zero'),
  carry('tooling:practice-lab/matching', 'match-ranges'),
  carry('tooling:practice-lab/recall-deck', 'card-prerelease-ranges'),
  reoption(withOptions(carry('tooling:practice-lab/worked-examples', 'worked-pick-version'), { 1: ['Only if it is the only version in the window'] }), {
    0: ['`1.9.4`, `1.10.0`, `1.11.0-rc.1`', '`1.9.4` only', '`1.9.4` and `1.10.0` only; prereleases are never in the window'],
  }),
  carry('tooling:practice-lab/spot-the-bug', 'spot-max-satisfying-first'),
  quiz({
    slug: 'quiz-bump-renamed-field',
    prompt: 'Your API is at `3.2.0`. The next release renames the `body` field of every note to `content` in responses, and fixes a typo in an error message. Which version should it be?',
    options: ['`4.0.0`', '`3.3.0`', '`3.2.1`', '`3.2.0-rc.1`'],
    answer: 0,
    hints: ['Would a client that reads `note.body` still work?'],
    explanation: 'Clients that read `body` break, so the release is a major bump whatever else it contains. The bump is decided by the most breaking change in the release, not by the size of the diff or the number of fixes.',
    skills: ['semver'],
  }),
  quiz({
    slug: 'quiz-bump-optional-param',
    prompt: 'Your API is at `1.9.3`. The release adds an optional `?limit=` parameter (old requests behave exactly as before) and fixes a crash on empty bodies. Which version should it be?',
    options: ['`1.10.0`', '`2.0.0`', '`1.9.4`', '`1.9.10`'],
    answer: 0,
    hints: ['A new optional feature that breaks nobody is which kind of bump?'],
    explanation: 'An optional parameter is a backward-compatible feature, so the minor goes up and the patch resets: `1.10.0` (versions compare numerically, so this sorts after 1.9.x). The crash fix rides along; a patch bump would hide the new feature from anyone reading the version.',
    skills: ['semver'],
  }),
  core(carry('git:collaboration/commit-messages', 'bump-for', {
    prompt: 'Release tools derive the bump from Conventional Commit messages (`type(scope)!: description`). Export `bumpFor(messages)` returning `"major"` if any message is a breaking conventional commit, else `"minor"` if any has type `feat`, else `"patch"` if any has type `fix` or `perf`, else `"none"`. Messages that are not conventional commits are ignored. (A breaking change is a `!` before the colon or a `BREAKING CHANGE:` footer line.)',
    skills: ['semver', 'version-control'],
  })),
  carry('git:collaboration/commit-messages', 'next-version', {
    prompt: 'Export `nextVersion(version, messages)`. `version` is `"MAJOR.MINOR.PATCH"`; `messages` are commit messages. The bump is `"major"` if any message is a breaking Conventional Commit (`!` before the colon, or a `BREAKING CHANGE:` footer line), else `"minor"` if any has type `feat`, else `"patch"` if any has type `fix` or `perf`, else none (other messages are ignored). Major resets minor and patch to 0, minor resets patch to 0, patch increments patch, and none returns the version unchanged.',
    skills: ['semver', 'version-control'],
  }),
  explainBack({
    slug: 'explain-semver',
    title: 'Explain: ranges and bumps',
    prompt: 'In 2–3 sentences, explain what `^1.4.2`, `~1.4.2` and `^0.4.2` accept, and how you choose the version number for your own next release.',
    solution: '^1.4.2 accepts any 1.x from 1.4.2 up, ~1.4.2 only 1.4.x patches, and ^0.4.2 only 0.4.x, because below 1.0 each minor may break. For a release, pick the bump from what the change breaks for callers: major for anything breaking, minor for compatible features, patch for fixes. Wrong ranges bring surprise upgrades; wrong bumps break consumers.',
    rubric: [
      { id: 'ranges', label: 'Gives the three ranges correctly, including the narrower 0.x caret.' },
      { id: 'bump-rule', label: 'Chooses the bump by what breaks for callers (major/minor/patch).' },
      { id: 'why', label: 'Explains why it matters: surprise upgrades or broken consumers.' },
    ],
    hints: ['What is the left-most non-zero part of each version?'],
    explanation: 'Semver is a promise between you and every caller. Ranges are how consumers trust it, and choosing bumps honestly is how you keep it.',
    skills: ['semver'],
  }),
]);

const lockfiles = lesson('lockfiles', 'Lockfiles and npm ci', `
${lessonLink('node-core/workbench/npm-and-scripts', 'npm and scripts in Node.js Core')} said: commit the lockfile and install with \`npm ci\` in CI. Here is why, and how to read lockfile changes in review.

## Ranges drift; lockfiles do not

\`package.json\` lists **ranges** for your direct dependencies. Each of those has its own dependencies, resolved again on every fresh install to the newest matching version. Without a lockfile, the same commit installs different trees on different days. \`package-lock.json\` records the **exact** resolved version of every package in the tree, transitive ones included, plus where it came from (\`resolved\`) and a hash of its bytes (\`integrity\`).

- \`npm install\` resolves ranges, installs, and updates the lockfile when needed.
- \`npm ci\` deletes \`node_modules\`, installs exactly the lockfile, and **fails** if the lockfile does not satisfy \`package.json\`. It never rewrites the lockfile.

So CI and Docker builds use \`npm ci\`: every build gets the tree that was reviewed.

### Worked example: reviewing a lockfile diff

A pull request titled "fix typo in README" also changes:

\`\`\`text
lodash   4.17.20 -> 4.17.21
chalk    4.1.2   -> 5.3.0
left-pad 1.3.0   -> 1.3.0  (integrity changed)
\`\`\`

The lodash patch is low risk. The chalk **major** has no business in a typo fix (chalk 5 is ESM-only, so \`require("chalk")\` breaks). The left-pad line is the alarming one: a published version's bytes never change, so a new integrity hash means a different source or tampering. Ask for the lockfile changes to be dropped and investigated.

### Common mistakes

- \`.gitignore\`-ing the lockfile "to avoid conflicts".
- Editing \`package.json\` by hand without running \`npm install\`, so \`npm ci\` fails in CI.
- Switching CI to \`npm install\` to make that failure go away.
- Waving through lockfile churn in review because "it is generated".

## Now do it for real

${step('package-config', 'package.json scripts and config that fails fast')} checks the manifest of a real service (private, engines, express in dependencies with a 4.x range, scripts). ${step('dockerfile', 'Fix the Dockerfile')} and ${step('ci-workflow', 'A CI workflow that tests every push')} need \`npm ci\`, and ${step('release', 'Cut a release: version, changelog and tag')} makes you choose the semver bump.
`, [
  retrieve('node-core/workbench/scripts-and-lockfile', carry('tooling:dependencies/lockfiles', 'out-drift')),
  carry('tooling:dependencies/lockfiles', 'quiz-ci-vs-install', {
    options: [
      'Fails: the lockfile is out of sync with package.json',
      'Installs 3.20.0 anyway, because the lockfile always wins over package.json',
      'Installs the newest 3.x and rewrites the lockfile to match',
      'Ignores the lockfile and prints a warning',
    ],
  }),
  carry('tooling:dependencies/dep-trees', 'quiz-why-nested', {
    options: [
      'Express needs a different `debug` version than the one at the top level',
      'Express is a scoped package, so its dependencies are always nested',
      'The top-level copy failed its integrity check and was moved aside',
      'Nested folders install faster because npm can download them in parallel',
    ],
  }),
  carry('tooling:dependencies/dep-trees', 'worked-resolve-by-hand'),
  carry('tooling:dependencies/dep-trees', 'card-transitive'),
  carry('tooling:dependencies/lockfiles', 'card-integrity'),
  reoption(carry('tooling:dependencies/lockfiles', 'worked-lock-review'), {
    1: ['The changelog for breaking changes (chalk 5 is ESM-only)', 'Nothing: a major bump in a lockfile is routine and safe to merge', 'Only the download size, since majors mostly add features'],
    2: ['A published version\'s bytes never change, so the contents differ', 'It is normal: npm recomputes every integrity hash on each install', 'It means the package was deprecated and replaced by its author'],
  }, { rewrite: [2] }),
  carry('tooling:dependencies/lockfiles', 'match-npm-commands'),
  carry('tooling:practice-lab/recall-deck', 'card-npm-ci'),
  carry('tooling:practice-lab/matching', 'match-lock-fields'),
  carry('tooling:practice-lab/fill-in', 'fill-ci-install'),
  core(carry('tooling:dependencies/lockfiles', 'lock-in-sync')),
  explainBack({
    slug: 'explain-lockfile-npm-ci',
    title: 'Explain: lockfile and npm ci',
    prompt: 'In 2–3 sentences, explain what a lockfile records that `package.json` does not, and why CI and Docker builds should install with `npm ci` rather than `npm install`.',
    solution: 'package.json holds ranges for direct dependencies, while the lockfile records the exact version, source and integrity hash of every package in the tree. npm ci installs exactly that tree and fails if it is out of sync, so every CI run and image gets the reviewed dependencies instead of whatever the ranges resolve to that day.',
    rubric: [
      { id: 'exact-tree', label: 'Says the lockfile pins exact versions of the whole tree, transitive ones included.' },
      { id: 'npm-ci', label: 'Says npm ci installs exactly the lockfile and fails when it is out of sync.' },
      { id: 'drift-why', label: 'Explains why: ranges drift over time, so builds would differ from what was tested.' },
    ],
    hints: ['What would two fresh installs a month apart produce without a lockfile?'],
    explanation: 'Reproducible installs are the base of every other delivery guarantee: if the dependency tree can change between test and deploy, nothing else you check is about the code you ship.',
    skills: ['dependency-management'],
  }),
]);

export default module_('packages-deps', 'Packages, Semver and Lockfiles', [packageJson, semver, lockfiles]);
