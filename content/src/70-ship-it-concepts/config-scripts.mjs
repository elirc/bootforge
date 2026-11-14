import { lesson, module_, quiz, fnEx, reviewEx, retrieve, code } from '../_lib.mjs';
import { carry, explainBack, step, core, withOptions, reoption, lessonLink, withCases } from './_carry.mjs';

// Module 4: the project's command interface, strict config, one artifact for every environment.
// Real practice: ship-it step 6 (scripts and config) and step 10 (release).

const npmScripts = lesson('npm-scripts', 'npm scripts: the project\'s command interface', `
## One set of commands for people and machines

The \`scripts\` section of \`package.json\` is the project's command interface. A new teammate, the CI workflow and the Dockerfile should all run the **same** commands: \`npm run dev\`, \`npm test\`, \`npm start\`, \`npm run build\`, \`npm run lint\`. When the way to start the server changes, you change one line, not a README, a CI file and three people's habits.

## How npm runs a script

- \`npm run NAME\` runs \`preNAME\` (if defined), then \`NAME\`, then \`postNAME\`, and stops at the first non-zero exit code. \`npm test\` and \`npm start\` are shortcuts for \`npm run test\` and \`npm run start\`.
- While a script runs, \`node_modules/.bin\` is on the \`PATH\`, so \`"lint": "eslint src"\` finds the project's own eslint.
- Arguments after \`--\` go to the script: \`npm test -- --watch\` runs \`node --test --watch\`.
- Scripts run in the system shell (\`cmd.exe\` on Windows), so \`NODE_ENV=production node build.js\` only works on POSIX shells.

### Worked example

\`\`\`json
"scripts": {
  "dev": "node --watch src/server.js",
  "start": "node src/server.js",
  "lint": "eslint .",
  "pretest": "npm run lint",
  "test": "node --test"
}
\`\`\`

\`npm test -- --test-name-pattern=totals\` runs \`npm run lint\` first (the \`pretest\` hook), then \`node --test --test-name-pattern=totals\`. If lint fails, the tests never start, which is what you want in CI, and also why some teams prefer an explicit \`"check": "npm run lint && npm test"\` over hidden hooks.

### Common mistakes

- Telling people to run \`node src/server.js --port 3000\` in a README instead of giving them \`npm run dev\`.
- \`npm test --watch\` without \`--\`: npm swallows the flag.
- Relying on POSIX-only syntax in scripts a Windows teammate must run.
- Hiding slow or surprising work in \`pre\`/\`post\` hooks.
`, [
  retrieve('node-core/workbench/scripts-and-lockfile', quiz({
    slug: 'quiz-ci-commands',
    prompt: 'A CI job checks out the repository. Which pair of commands should it run to install and test the project?',
    options: [
      '`npm ci`, then `npm test`',
      '`npm install`, then `node --test src/`',
      '`npm update`, then `npm test`',
      '`npm install --force`, then `npm run test-ci`',
    ],
    answer: 0,
    hints: ['Install exactly the lockfile, then use the project\'s own test command.'],
    explanation: '`npm ci` installs exactly the committed lockfile, and `npm test` is the project\'s command interface, the same one developers run. Calling the test runner directly bypasses whatever the script sets up, and `npm update` changes the dependency tree on every run.',
    skills: ['npm-scripts'],
  })),
  carry('tooling:scripts-config/npm-scripts', 'quiz-pre-post', {
    options: [
      '`prebuild`, then `build`; `postbuild` is skipped',
      'Only `build`, because hooks run only for `npm install` and `npm publish`',
      'All three, then npm reports the failure at the end',
      '`build`, then `postbuild`, which runs to clean up',
    ],
  }),
  carry('tooling:scripts-config/npm-scripts', 'card-bin-path'),
  reoption(carry('tooling:scripts-config/npm-scripts', 'worked-test-args'), {
    2: ['npm keeps `--watch` for itself; the tests run without it', 'The same thing: npm passes every flag after the script name through', 'It fails, because `--watch` is not a valid flag for npm itself'],
  }, { rewrite: [2] }),
  carry('tooling:scripts-config/npm-scripts', 'spot-windows-env'),
  carry('tooling:scripts-config/npm-scripts', 'fill-scripts'),
  carry('tooling:practice-lab/matching', 'match-hooks'),
  carry('tooling:practice-lab/recall-deck', 'card-pre-post'),
  quiz({
    slug: 'quiz-scripts-for-newcomers',
    prompt: 'A new teammate asks how to run the service locally, its tests and the production server. What is the best answer to put in the README?',
    options: [
      '`npm run dev`, `npm test` and `npm start`, defined in package.json',
      'The exact `node` commands with their flags, copied from your shell history',
      'Whatever the CI workflow file does, which they can read and adapt',
      'A link to the Dockerfile, since it shows how production starts the app',
    ],
    answer: 0,
    hints: ['Which answer stays correct when the command changes?'],
    explanation: 'Scripts give every person and machine one entry point, so a changed flag is updated once in package.json. Copied commands, CI files and Dockerfiles drift from each other the first time someone edits one of them.',
    skills: ['npm-scripts'],
  }),
  core(carry('tooling:scripts-config/npm-scripts', 'script-plan')),
  explainBack({
    slug: 'explain-scripts-interface',
    title: 'Explain: scripts as the command interface',
    prompt: 'In 2–3 sentences, explain why a project should expose `dev`, `test` and `start` as npm scripts, and what `npm run build` actually runs when `prebuild` and `postbuild` exist.',
    solution: 'Scripts are the project\'s command interface: teammates, CI and the Dockerfile run the same npm run dev, npm test and npm start, so a changed command is fixed in one place. npm run build runs prebuild, then build, then postbuild, stopping at the first one that exits non-zero.',
    rubric: [
      { id: 'one-interface-why', label: 'Explains why: people and machines share one set of commands, changed in one place.' },
      { id: 'pre-post', label: 'Gives the pre, main, post order.' },
      { id: 'stops', label: 'Says npm stops at the first non-zero exit code.' },
    ],
    hints: ['Who runs these commands besides you?'],
    explanation: 'Treat scripts as an API: name them by intent, keep them portable, and let CI call the same ones developers use.',
    skills: ['npm-scripts'],
  }),
]);

const PARSE_CONFIG = code`
  const LEVELS = ['debug', 'info', 'warn', 'error'];
  const BOOL = { true: true, false: false, 1: true, 0: false };

  export function parseConfig(env) {
    const errors = [];
    const value = (key) => (env[key] === undefined || env[key] === '' ? undefined : env[key]);
    const smtpUrl = value('SMTP_URL');
    if (smtpUrl === undefined) errors.push('SMTP_URL is required');
    const rawBatch = value('BATCH_SIZE') ?? '50';
    const batchSize = /^[0-9]+$/.test(rawBatch) ? Number(rawBatch) : NaN;
    if (!(batchSize >= 1 && batchSize <= 500)) errors.push('BATCH_SIZE must be an integer from 1 to 500');
    const rawDry = value('DRY_RUN') ?? 'false';
    if (!Object.hasOwn(BOOL, rawDry)) errors.push('DRY_RUN must be true, false, 1 or 0');
    const logLevel = value('LOG_LEVEL') ?? 'info';
    if (!LEVELS.includes(logLevel)) errors.push('LOG_LEVEL must be one of ' + LEVELS.join(', '));
    if (errors.length) return { config: null, errors };
    return { config: { smtpUrl, batchSize, dryRun: BOOL[rawDry], logLevel }, errors: [] };
  }
`;

const URL_OK = 'smtp://mail.internal:25';
const okConfig = (over = {}) => ({ config: { smtpUrl: URL_OK, batchSize: 50, dryRun: false, logLevel: 'info', ...over }, errors: [] });

const strictConfig = lesson('strict-config', 'Config from the environment, strictly', `
${lessonLink('node-core/runtime/process-and-env', 'process.env in Node.js Core')} showed that env values are strings and must be parsed once at startup, and ${lessonLink('errors-modules/errors/validation-patterns', 'validation patterns')} showed how to collect every failure instead of stopping at the first. This lesson applies both to deploy-time configuration.

## What counts as config

**Config** is everything that differs between deploys of the same code: database URLs, credentials, ports, feature switches, log levels. It comes from the **environment**, never from the code. A quick test: could you publish the repository right now without leaking a credential? Routes, SQL and algorithms are code; the URL of *this* database is config.

Locally, a \`.env\` file fills in variables (and is never committed); \`.env.example\`, with fake values, is committed so people know which keys exist. In production the platform sets real variables, and by default they **win** over \`.env\`.

## Strict, all at once, at startup

Parse config in one function at startup and refuse to start when it is wrong:

- **Strict parsing.** \`Boolean("false")\` is \`true\`; \`parseInt("3000abc")\` is \`3000\`; \`Number("")\` is \`0\`. Accept exact forms only (digits for numbers, a fixed word list for booleans, an allowlist for enums).
- **Every problem at once.** An operator fixing a broken deploy should see all three typos in one error, not one per restart.
- **Fail fast.** Exit with a clear message before listening on a port, instead of crashing on the first request that touches the bad value.
- **No defaults for secrets.** A missing \`SESSION_SECRET\` must stop the service, not fall back to \`"dev-secret"\` in production.

### Worked example

\`\`\`text
BATCH_SIZE=5O        (letter O)
DRY_RUN=no
LOG_LEVEL=verbose
\`\`\`

A strict loader reports \`SMTP_URL is required\`, \`BATCH_SIZE must be an integer from 1 to 500\`, \`DRY_RUN must be true, false, 1 or 0\` and \`LOG_LEVEL must be one of debug, info, warn, error\` in one message, and the process exits with code 1. A lax loader would start with \`dryRun: true\` (\`Boolean("no")\`), no SMTP URL and a batch size of \`NaN\`.

### Common mistakes

- Reading \`process.env\` deep inside handlers, so each one parses it differently.
- Using \`||\` for defaults: \`Number(env.PORT) || 3000\` turns a deliberate \`0\` (or a typo) into 3000.
- Committing \`.env\`, or letting \`.env.example\` drift from the keys the code reads.
`, [
  retrieve('node-core/runtime/validated-env-config', carry('tooling:scripts-config/env-config', 'out-env-strings')),
  retrieve('errors-modules/errors/throw-vs-result', carry('tooling:scripts-config/env-config', 'validate-env')),
  carry('ops:config-environments/twelve-factor-config', 'quiz-what-is-config', {
    options: [
      'The database URL for this particular deploy',
      'The list of HTTP routes the app serves to clients',
      'The retry algorithm used for outgoing HTTP calls',
      'The SQL migration that creates the notes table',
    ],
  }),
  carry('tooling:scripts-config/env-config', 'quiz-precedence'),
  carry('ops:config-environments/twelve-factor-config', 'output-string-flags'),
  carry('tooling:scripts-config/env-config', 'spot-boolean-env'),
  carry('tooling:scripts-config/env-config', 'card-env-example'),
  carry('ops:practice-lab/recall-deck', 'card-config-litmus'),
  carry('tooling:scripts-config/env-config', 'match-config-sources'),
  withOptions(carry('tooling:practice-lab/worked-examples', 'worked-config-startup'), { 0: ['`debug,warn` (both values are kept)'] }),
  carry('tooling:scripts-config/env-config', 'parsons-load-config'),
  carry('tooling:scripts-config/env-config', 'example-drift'),
  core(fnEx({
    slug: 'parse-config',
    title: 'A strict config loader',
    prompt: `Export \`parseConfig(env)\` for a mail worker. A value that is missing or \`""\` counts as unset. Rules, checked in this order:

1. \`SMTP_URL\` is required: \`"SMTP_URL is required"\`.
2. \`BATCH_SIZE\` defaults to \`"50"\`. It must be decimal digits only and from 1 to 500: \`"BATCH_SIZE must be an integer from 1 to 500"\` (so \`"5e1"\`, \`"0x10"\` and \`"50abc"\` are errors).
3. \`DRY_RUN\` defaults to \`"false"\`. Only \`"true"\`, \`"false"\`, \`"1"\` and \`"0"\` are allowed: \`"DRY_RUN must be true, false, 1 or 0"\`.
4. \`LOG_LEVEL\` defaults to \`"info"\` and must be one of debug, info, warn, error: \`"LOG_LEVEL must be one of debug, info, warn, error"\`.

Return \`{ config: { smtpUrl, batchSize, dryRun, logLevel }, errors: [] }\` when everything is valid (\`batchSize\` a number, \`dryRun\` a boolean), otherwise \`{ config: null, errors }\` with **every** problem, in rule order.`,
    fn: 'parseConfig',
    starter: 'export function parseConfig(env) {\n  // your code here\n}\n',
    solution: PARSE_CONFIG,
    cases: [
      { args: [{ SMTP_URL: URL_OK }], expect: okConfig() },
      { args: [{ SMTP_URL: URL_OK, BATCH_SIZE: '500', DRY_RUN: 'true', LOG_LEVEL: 'debug' }], expect: okConfig({ batchSize: 500, dryRun: true, logLevel: 'debug' }) },
      { args: [{ SMTP_URL: URL_OK, BATCH_SIZE: '1', DRY_RUN: '0', LOG_LEVEL: 'error' }], expect: okConfig({ batchSize: 1, logLevel: 'error' }) },
      { args: [{ SMTP_URL: URL_OK, DRY_RUN: '1' }], expect: okConfig({ dryRun: true }) },
      { args: [{ SMTP_URL: URL_OK, DRY_RUN: 'false', BATCH_SIZE: '', LOG_LEVEL: '' }], expect: okConfig() },
      { args: [{}], expect: { config: null, errors: ['SMTP_URL is required'] } },
      { args: [{ SMTP_URL: '' , BATCH_SIZE: '5O', DRY_RUN: 'no', LOG_LEVEL: 'verbose' }], expect: { config: null, errors: ['SMTP_URL is required', 'BATCH_SIZE must be an integer from 1 to 500', 'DRY_RUN must be true, false, 1 or 0', 'LOG_LEVEL must be one of debug, info, warn, error'] } },
      { args: [{ SMTP_URL: URL_OK, BATCH_SIZE: '0' }], expect: { config: null, errors: ['BATCH_SIZE must be an integer from 1 to 500'] } },
      { args: [{ SMTP_URL: URL_OK, BATCH_SIZE: '501' }], expect: { config: null, errors: ['BATCH_SIZE must be an integer from 1 to 500'] } },
      { args: [{ SMTP_URL: URL_OK, BATCH_SIZE: '0x10' }], expect: { config: null, errors: ['BATCH_SIZE must be an integer from 1 to 500'] } },
      { args: [{ SMTP_URL: URL_OK, BATCH_SIZE: '50abc' }], expect: { config: null, errors: ['BATCH_SIZE must be an integer from 1 to 500'] } },
      { args: [{ SMTP_URL: URL_OK, BATCH_SIZE: '5e1' }], expect: { config: null, errors: ['BATCH_SIZE must be an integer from 1 to 500'] } },
      { args: [{ SMTP_URL: URL_OK, BATCH_SIZE: ' 50' }], expect: { config: null, errors: ['BATCH_SIZE must be an integer from 1 to 500'] } },
      { args: [{ SMTP_URL: URL_OK, DRY_RUN: 'TRUE' }], expect: { config: null, errors: ['DRY_RUN must be true, false, 1 or 0'] } },
      { args: [{ SMTP_URL: URL_OK, DRY_RUN: 'yes' }], expect: { config: null, errors: ['DRY_RUN must be true, false, 1 or 0'] } },
      { args: [{ SMTP_URL: URL_OK, LOG_LEVEL: 'INFO' }], expect: { config: null, errors: ['LOG_LEVEL must be one of debug, info, warn, error'] } },
      { args: [{ SMTP_URL: URL_OK, DRY_RUN: 'toString' }], expect: { config: null, errors: ['DRY_RUN must be true, false, 1 or 0'] } },
    ],
    hints: [
      'Treat `""` like a missing value before applying defaults.',
      'Test numbers with a digits-only pattern before converting; `Number` alone accepts `"0x10"` and `"5e1"`.',
      'Push each problem onto an array and decide at the end.',
    ],
    explanation: 'Each rule is strict because each lax version has a known incident behind it: `Boolean("no")` is true, `Number("0x10")` is 16, and `parseInt("50abc")` is 50. Collecting every problem before returning means one failed deploy shows the operator the whole list. The caller prints `errors` and exits with code 1 before the worker connects to anything.',
    skills: ['crud-validation', 'deployment'],
  })),
  core(reviewEx({
    slug: 'review-config-module',
    title: 'Review a config module',
    prompt: 'A teammate wrote the config loader for the notes service and one helper that reads it. The service runs in production with `NOTES_READ_ONLY=false`. Flag the problems.',
    code: code`
      // config.js
      export function loadConfig(env = process.env) {
        return {
          port: parseInt(env.PORT) || 3000,
          readOnly: Boolean(env.NOTES_READ_ONLY),
          sessionSecret: env.SESSION_SECRET || 'dev-secret',
          dbFile: env.DB_FILE,
        };
      }

      // notes.js
      export function canWrite() {
        return process.env.NOTES_READ_ONLY !== 'true';
      }
    `,
    issues: [
      { match: 'parseInt(env.PORT)', category: 'bug', note: '`parseInt("3000abc")` is 3000 and `PORT=0` silently becomes 3000. Accept digits only and report a bad value instead of guessing.' },
      { match: 'Boolean(env.NOTES_READ_ONLY)', category: 'bug', note: '`Boolean("false")` is `true`, so production with `NOTES_READ_ONLY=false` runs read-only. Accept a fixed set of words.' },
      { match: "'dev-secret'", category: 'security', note: 'A missing secret falls back to a value anyone can read in the repository, so sessions can be forged. Required secrets have no default: refuse to start.' },
      { match: 'dbFile: env.DB_FILE', category: 'bug', note: 'A missing `DB_FILE` is not reported; the service starts and fails on the first query. Check required keys at startup and list every problem at once.' },
      { match: "process.env.NOTES_READ_ONLY !== 'true'", category: 'bug', note: 'Reads the environment again, with different rules than `loadConfig` (`"1"` means read-only there, writable here). Pass the parsed config instead.' },
    ],
    hints: ['Try each line with the strings "false", "", "0" and "3000abc".'],
    explanation: 'Every one of these passes a happy-path test. Config bugs show up only with the values production actually sets, which is why the loader must be strict, complete and the single place that reads the environment.',
    skills: ['crud-validation', 'deployment'],
  })),
  explainBack({
    slug: 'explain-strict-config',
    title: 'Explain: strict config that fails fast',
    prompt: 'In 2–3 sentences, explain where a service\'s configuration should come from, how it should be parsed, and what should happen when a value is wrong.',
    solution: 'Config is whatever differs between deploys, so it comes from environment variables, not code. One loader parses it at startup strictly (Boolean("false") is true, so accept exact words and digits) and collects every problem; if any is wrong the service prints them all and exits before serving, instead of failing on a later request.',
    rubric: [
      { id: 'from-env', label: 'Says config differs per deploy and comes from the environment.' },
      { id: 'strict', label: 'Says values are parsed strictly in one place, with an example of a lax-parsing trap.' },
      { id: 'fail-fast-why', label: 'Explains fail fast with every problem listed, and why (cheap to notice at startup).' },
    ],
    hints: ['What is `Boolean("false")`?'],
    explanation: 'Misread environment variables cause some of the most embarrassing production incidents. A strict loader moves all of them to the one moment when a person is watching: the deploy.',
    skills: ['deployment'],
  }),
]);

const buildOncePromote = lesson('build-once-promote', 'Build once, promote everywhere', `
## Build, release, run

A delivery pipeline has three stages. **Build** turns a commit into an **artifact**: a container image, a bundle, a tarball. **Release** combines that artifact with one environment's config. **Run** starts it. The artifact is built **once** per commit and promoted unchanged, dev → staging → production; only the config differs.

If you rebuild for production, production gets bytes that staging never tested: a dependency range resolved differently, a different base image, a build flag that differed. Promoting the same artifact means "it passed in staging" is a statement about the thing you ship.

## Name artifacts by content

An image tag like \`:latest\` or even \`:v1.4\` is a movable label. A **digest** (\`sha256:3f1a...\`) is a hash of the content, so it can only ever mean one image. Deploy by digest (or an immutable tag tied to the commit) and record which digest runs where.

### Worked example

\`\`\`text
commit 4f2a1c0 → CI builds image sha256:9b2e... (once)
dev      runs sha256:9b2e...   with DATABASE_URL=dev
staging  runs sha256:9b2e...   with DATABASE_URL=staging   tests pass
prod     runs sha256:9b2e...   with DATABASE_URL=prod
\`\`\`

A config typo in staging is fixed **in staging's config**, and the same digest is redeployed. Nothing is rebuilt, so the artifact that later reaches production is still the tested one.

Frontends need care: a bundler inlines values such as \`VITE_API_URL\` at build time, which bakes one environment into the artifact. Read such values at run time (a small \`/config.json\`) or build per environment knowingly.

### Common mistakes

- \`npm install && npm run build\` separately for each environment.
- Deploying \`:latest\`, so "release 41" means different code an hour later.
- Fixing a config error by rebuilding with the value baked in.

## Now do it for real

${step('package-config', 'package.json scripts and config that fails fast')} makes you write the strict \`loadConfig\` for a real server (including the \`Boolean("false")\` bug and the "every problem at once" rule) and checks it by starting the server with bad config. ${step('release', 'Cut a release: version, changelog and tag')} tags one commit as the release, the identity every later build and promotion refers to.
`, [
  carry('ops:config-environments/artifacts-promotion', 'quiz-rebuild-for-prod', {
    options: [
      'Production can receive bytes that were never tested in staging',
      'The production build will take longer than the staging build did',
      'Environment variables will not be available to the production build',
      'Staging and production will fight over the same build cache folder',
    ],
  }),
  carry('ops:config-environments/artifacts-promotion', 'card-build-release-run'),
  carry('ops:config-environments/artifacts-promotion', 'output-digest-order'),
  reoption(withOptions(carry('ops:config-environments/artifacts-promotion', 'worked-artifact-digest'), { 1: ['Only if both machines run the same Node version'] }), {
    2: ['So content containing the separator cannot fake a different file layout', 'Because sha256 cannot hash strings longer than a few megabytes in Node', 'To make the digest shorter than 64 characters'],
  }),
  carry('ops:config-environments/artifacts-promotion', 'spot-latest-tag'),
  carry('ops:config-environments/artifacts-promotion', 'match-artifact-terms'),
  carry('ops:practice-lab/recall-deck', 'card-build-once'),
  carry('ops:practice-lab/recall-deck', 'card-digest-vs-tag'),
  carry('ops:practice-lab/spot-the-bug', 'spot-unsorted-digest'),
  quiz({
    slug: 'quiz-fix-config-not-artifact',
    prompt: 'Release `sha256:9b2e…` refuses to start in staging because `LOG_LEVEL=verbos` is misspelled there. Production should get this release tomorrow. What do you do?',
    options: [
      'Fix the value in staging\'s config and redeploy the same digest',
      'Rebuild the image with `LOG_LEVEL=info` baked in as a default',
      'Change the code so an unknown log level silently means `info`',
      'Skip staging this time and deploy the digest straight to production',
    ],
    answer: 0,
    hints: ['Which of these keeps the tested artifact unchanged?'],
    explanation: 'The artifact is fine; the environment is wrong, so the fix belongs in config. Rebuilding produces a new, untested artifact, and loosening the parser hides the next typo instead of reporting it.',
    skills: ['deployment'],
  }),
  core(withCases(carry('ops:config-environments/artifacts-promotion', 'find-baked-config', { skills: ['deployment'] }), 'findBakedConfig', [
    // A value of exactly 4 characters counts; 3 does not.
    { args: ['region="eu-1";env="dev"', { REGION: 'eu-1', ENV: 'dev' }], expect: ['REGION'] },
  ])),
  withCases(carry('ops:config-environments/artifacts-promotion', 'promotion-check', { skills: ['deployment'] }), 'promotionCheck', [
    // An unhealthy staging is reported before the missing approval; one approval is enough.
    { args: ['sha256:bb', 'prod', { dev: { digest: 'sha256:bb', healthy: true }, staging: { digest: 'sha256:bb', healthy: false }, prod: null, approvals: 0 }], expect: { ok: false, reason: 'staging is unhealthy' } },
    { args: ['sha256:bb', 'prod', { dev: { digest: 'sha256:bb', healthy: true }, staging: { digest: 'sha256:bb', healthy: true }, prod: { digest: 'sha256:aa', healthy: true }, approvals: 1 }], expect: { ok: true } },
  ]),
  explainBack({
    slug: 'explain-build-once',
    title: 'Explain: build once, promote everywhere',
    prompt: 'In 2–3 sentences, explain what "build once, promote everywhere" means and why a team should not rebuild the artifact for each environment.',
    solution: 'CI builds one artifact per commit, identified by its content digest, and the same artifact is deployed to dev, staging and production with only the config changing. Rebuilding per environment can produce different bytes (other dependency versions, base image or flags), so production would run something staging never tested.',
    rubric: [
      { id: 'one-artifact', label: 'Says one artifact per commit is promoted unchanged, with only config differing.' },
      { id: 'digest', label: 'Mentions identifying the artifact by digest or another immutable id.' },
      { id: 'untested-why', label: 'Explains why: a rebuild can ship bytes that were never tested.' },
    ],
    hints: ['What exactly did staging test?'],
    explanation: 'Promotion only means something if the thing promoted is identical. Digests make that checkable, and config-from-environment makes it possible.',
    skills: ['deployment'],
  }),
]);

export default module_('config-scripts', 'Scripts, Config and Artifacts', [npmScripts, strictConfig, buildOncePromote]);
