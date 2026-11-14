import { lesson, module_, quiz, codeEx, reviewEx, estimateEx, code } from '../_lib.mjs';
import { carry, explainBack, step, core, reoption } from './_carry.mjs';

// Module 6: reading and fixing a Dockerfile, well-behaved images, CI as a dependency graph.
// Real practice: ship-it step 8 (Dockerfile) and step 9 (CI workflow).

const dockerfileLayers = lesson('dockerfile-layers', 'Dockerfile layers and the build cache', `
## An image is a stack of layers

A Dockerfile is a list of instructions. \`FROM\` picks a base image; \`RUN\` executes a command; \`COPY\` adds files from the build context; \`WORKDIR\`, \`ENV\`, \`USER\`, \`EXPOSE\` and \`CMD\` set metadata. Each instruction produces a **layer**, and the image is the stack.

Docker reuses a cached layer when three things are unchanged: the layer below it, the instruction text, and (for \`COPY\`/\`ADD\`) the contents of the copied files. Because every step depends on the one below, **one cache miss rebuilds every later step**. Hence the rule: order steps from least to most often changed.

### Worked example: reading a Node Dockerfile

\`\`\`dockerfile
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
CMD ["node", "src/server.js"]
\`\`\`

You edit \`src/routes.js\` and rebuild. Steps 1–2: same text, same parent, cached. Step 3 copies only the manifests, which did not change: cached. Step 4 (\`npm ci\`, the slow one) has the same parent and text: cached. Step 5 copies the changed file: **miss**, and step 6 rebuilds after it. The build takes seconds.

Swap steps 3 and 5 into a single \`COPY . .\` before \`RUN npm ci\`, and every source edit invalidates the install: minutes per build, on every commit. Adding a dependency still (correctly) misses at step 3, because the manifests changed.

### Common mistakes

- \`COPY . .\` before installing dependencies.
- Editing the text of an early \`RUN\` line (even whitespace) and wondering why everything rebuilds.
- Assuming \`RUN apt-get update\` reruns each time; it is cached until something above it changes.
`, [
  carry('ops:containers/dockerfile-layers', 'quiz-which-steps-rebuild', {
    options: [
      '`COPY . .`, `RUN npm ci`, and `CMD`',
      'Only `COPY . .`, because later steps reuse their cached layers',
      'Every step, starting with `FROM`',
      'Only `RUN npm ci`, the one step that depends on the files',
    ],
  }),
  carry('ops:containers/dockerfile-layers', 'card-layer-cache-rule'),
  reoption(carry('ops:containers/dockerfile-layers', 'worked-reorder-dockerfile'), {
    0: ['`COPY . .` above it saw a changed file, so its key changed', '`RUN` steps are never cached, so every build reruns the install', 'The base image is pulled again on every build'],
    1: ['Only package.json and package-lock.json', 'The src directory, since that is what changes most often', 'Nothing; run npm ci first'],
    2: ['COPY package.json package-lock.json ./', 'COPY . .', 'RUN npm ci', 'RUN npm ci, since only the install depends on the manifests'],
  }),
  carry('ops:containers/dockerfile-layers', 'spot-copy-before-install'),
  carry('ops:containers/dockerfile-layers', 'parsons-node-dockerfile'),
  carry('ops:containers/dockerfile-layers', 'fill-dockerfile-cache'),
  carry('ops:practice-lab/recall-deck', 'card-cache-cascade'),
  carry('ops:practice-lab/matching', 'match-docker-concepts'),
  quiz({
    slug: 'quiz-first-miss',
    prompt: 'The Dockerfile is `FROM node:22-slim` / `WORKDIR /app` / `COPY package*.json ./` / `RUN npm ci --omit=dev` / `COPY . .` / `CMD ["node", "src/server.js"]`. A commit adds the `zod` package (both manifests change). Which is the first step that misses the cache?',
    options: [
      '`COPY package*.json ./`',
      '`RUN npm ci --omit=dev`',
      '`COPY . .`',
      '`FROM node:22-slim`',
    ],
    answer: 0,
    hints: ['Which step copies the files that changed?'],
    explanation: 'The manifest `COPY` checksums `package.json` and `package-lock.json`, which changed, so it misses first; `npm ci` then reruns, correctly, because the dependencies really changed. Source-only commits keep hitting the cache at both steps.',
    skills: ['deployment', 'caching'],
  }),
  core(carry('ops:containers/dockerfile-layers', 'wasted-rebuilds', {
    prompt: `Export \`wastedRebuilds(instructions, changedFiles)\`. \`instructions\` is a parsed Dockerfile, \`[{ op, args }]\`. Find the first \`COPY\`/\`ADD\` without a \`--from\` flag whose sources match any changed file, and return the \`args\` of every \`RUN\` step **after** it, in order: the commands this change makes Docker run again. If no copy matches, return \`[]\`.

- The sources are the argument tokens (split on whitespace) that do not start with \`--\`, minus the last token (the destination).
- Normalize a source by removing a leading \`./\` and trailing slashes. It matches a file when it is \`.\` (or empty), equals the path, or names a directory the file is inside (\`src\` matches \`src/app.js\`, not \`srcmap.js\`).`,
    skills: ['deployment', 'caching'],
  })),
  core(estimateEx({
    slug: 'estimate-cache-savings',
    prompt: 'A team\'s Dockerfile runs `COPY . .` before `RUN npm ci`, so every one of its 40 builds a day reinstalls dependencies, which takes 3 min 40 s. After moving `COPY package*.json ./` and `RUN npm ci` above `COPY . .`, only the builds that change the lockfile (about 2 a day) reinstall. About how many minutes of build time does the reorder save per day?',
    unit: 'minutes/day',
    answer: 140,
    tolerance: 1.5,
    chain: '- Before: 40 builds × 220 s = 8,800 s of installs a day.\n- After: 2 builds × 220 s = 440 s.\n- Saved: 8,360 s ≈ **140 minutes a day**, more than two hours of CI time and of people waiting for it.',
    decides: 'Whether the reorder is worth a pull request today. Two hours a day for a four-line change is an easy yes, and it also makes every feedback loop on the team faster.',
    hints: ['Count only the installs that no longer happen.'],
    skills: ['deployment', 'caching'],
  })),
  explainBack({
    slug: 'explain-layer-order',
    title: 'Explain: layer order and the cache',
    prompt: 'In 2–3 sentences, explain how Docker decides to reuse a cached layer, and why a Node Dockerfile copies the package files and runs `npm ci` before copying the source.',
    solution: 'Docker reuses a layer when the layer below, the instruction text and any copied files are unchanged, and one miss rebuilds every later step. Copying only package.json and the lockfile, then npm ci, then the source keeps the slow install cached for code-only commits, so rebuilds take seconds instead of minutes.',
    rubric: [
      { id: 'cache-key', label: 'Names what the cache depends on (parent layer, instruction, copied files).' },
      { id: 'cascade', label: 'Says a miss invalidates every later step.' },
      { id: 'order-why', label: 'Explains why manifests and npm ci come before the source: code edits keep the install cached.' },
    ],
    hints: ['Which files does `npm ci` actually depend on?'],
    explanation: 'Slow CI builds are mostly a layer-order problem. Order steps by how often their inputs change and copy exactly what each slow step needs right before it.',
    skills: ['deployment', 'caching'],
  }),
]);

const DOCKERFILE_SOLUTION = code`
  export const DOCKERFILE = \`FROM node:22-slim
  ENV NODE_ENV=production
  WORKDIR /app
  COPY package.json package-lock.json ./
  RUN npm ci --omit=dev
  COPY . .
  USER node
  EXPOSE 3000
  CMD ["node", "src/server.js"]
  \`;
`;

const DOCKERFILE_STARTER = code`
  // The current Dockerfile of the worker service. Fix it in place.
  export const DOCKERFILE = \`FROM node:latest
  WORKDIR /app
  COPY . .
  RUN npm install
  ENV NPM_TOKEN=npm_live_8d1e
  CMD npm start
  \`;
`;

// Parses the learner's Dockerfile text into [{ op, args }] (no continuations: one instruction per line).
const PARSE = String.raw`
const text = String(mod.DOCKERFILE ?? '');
const ins = text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => {
  const i = l.search(/\s/);
  return { op: (i < 0 ? l : l.slice(0, i)).toUpperCase(), args: i < 0 ? '' : l.slice(i + 1).trim() };
});
const at = (pred) => ins.findIndex(pred);
const install = at((x) => x.op === 'RUN' && /\bnpm (ci|install|i)\b/.test(x.args));
`;

const wellBehavedImages = lesson('well-behaved-images', 'Well-behaved images', `
## Four habits of a production image

1. **Small and reproducible.** Pin the base image (\`node:22-slim\`, not \`node:latest\`), install with \`npm ci --omit=dev\` from the lockfile, and set \`NODE_ENV=production\`. For code that needs a build step (TypeScript, a bundler), use a **multi-stage** build: compile in a \`build\` stage, then \`COPY --from=build\` only the output into a slim final stage.
2. **Not root.** Official Node images ship a \`node\` user. \`USER node\` before \`CMD\` limits what an exploited process can do.
3. **Signals reach node.** Use the *exec form* \`CMD ["node", "src/server.js"]\`. The shell form \`CMD npm start\` runs \`/bin/sh -c\`, and then npm, as PID 1; the \`SIGTERM\` a platform sends on deploy may never reach your server, so it cannot shut down gracefully and is killed (exit 137) when the grace period ends.
4. **No secrets inside.** Anything set with \`ENV\` or \`ARG\`, or copied in, is readable in the image layers by anyone who can pull it. Secrets arrive at run time as environment variables (or build secrets mounted for one step). A \`.dockerignore\` keeps \`.env\`, \`.git\`, \`node_modules\` and logs out of the build context.

### Worked example: before and after

\`\`\`dockerfile
# before                         # after
FROM node:latest                 FROM node:22-slim
WORKDIR /app                     ENV NODE_ENV=production
COPY . .                         WORKDIR /app
RUN npm install                  COPY package*.json ./
ENV NPM_TOKEN=npm_live_8d1e      RUN npm ci --omit=dev
CMD npm start                    COPY . .
                                 USER node
                                 CMD ["node", "src/server.js"]
\`\`\`

Every change on the right maps to a real incident: an unpinned base that changed under you, dev tools and a token shipped to production, a container that ignored \`SIGTERM\` and dropped requests on every deploy.

### Common mistakes

- Removing a secret in a later layer: it is still in the earlier one.
- \`EXPOSE\` treated as security: it only documents the port.
- Copying \`.env\` into the image because there was no \`.dockerignore\`.
`, [
  carry('ops:containers/images-runtime', 'quiz-multi-stage', {
    options: [
      'The final image holds only what is needed to run: no compilers, sources or dev tools',
      'Each stage runs on its own machine in parallel, so the build finishes much faster',
      'The final image includes every stage, so you can step into the build later to debug',
      'It lets one container run several long-lived processes at once, one per stage',
    ],
  }),
  carry('ops:containers/images-runtime', 'worked-multi-stage'),
  carry('ops:practice-lab/recall-deck', 'card-multi-stage'),
  carry('ops:practice-lab/spot-the-bug', 'spot-env-secret'),
  carry('ops:practice-lab/fill-in', 'fill-multi-stage'),
  carry('ops:containers/images-runtime', 'match-dockerfile-instructions'),
  quiz({
    slug: 'quiz-shell-form-cmd',
    prompt: 'A container\'s last line is `CMD npm start`. On every deploy, requests in flight are cut off and the container exits with code 137 after the 30-second grace period, although the server has a SIGTERM handler. What is the most likely cause?',
    options: [
      'With the shell form, SIGTERM goes to `sh`, not to node',
      'Exit code 137 means the server crashed while it handled the SIGTERM',
      'A 30-second grace period is too short for any Node server to drain',
      'The handler must listen for SIGKILL as well as for SIGTERM',
    ],
    answer: 0,
    hints: ['Which process receives the signal the platform sends?'],
    explanation: 'Docker sends SIGTERM to PID 1. With the shell form that is `/bin/sh -c "npm start"`, which does not forward it, so node never starts its shutdown and is SIGKILLed when the grace period ends (128 + 9 = 137). The exec form `CMD ["node", "src/server.js"]` makes node PID 1. SIGKILL cannot be handled at all.',
    skills: ['deployment', 'reliability'],
  }),
  core(codeEx({
    slug: 'fix-dockerfile',
    title: 'Fix the worker\'s Dockerfile',
    prompt: `The worker service's Dockerfile is exported as the string \`DOCKERFILE\` (one instruction per line). Rewrite it so that it:

1. starts \`FROM\` a pinned Node 22 image (\`node:22\` or a variant such as \`node:22-slim\`; never \`latest\`);
2. sets \`ENV NODE_ENV=production\`;
3. copies \`package.json\` and \`package-lock.json\` (or \`package*.json\`) **before** a \`RUN npm ci --omit=dev\`, and copies the rest of the source **after** it;
4. switches to \`USER node\` before \`CMD\`;
5. starts with the exec form \`CMD ["node", "src/server.js"]\`;
6. contains no \`ENV\` or \`ARG\` whose name includes TOKEN, SECRET or PASSWORD.`,
    starter: DOCKERFILE_STARTER,
    solution: DOCKERFILE_SOLUTION,
    tests: [
      { name: 'the base image is a pinned Node 22', code: String.raw`assert.equal(typeof mod.DOCKERFILE, 'string', 'export the Dockerfile text as DOCKERFILE');${PARSE}
const from = ins.find((x) => x.op === 'FROM');
assert.ok(from, 'add a FROM line');
assert.match(from.args, /^node:22(\.\d+)*(-[a-z0-9.]+)?(@sha256:[a-f0-9]+)?$/, 'FROM should be node:22 or a node:22-* variant, got ' + from.args);` },
      { name: 'NODE_ENV is production', code: String.raw`${PARSE}
assert.ok(ins.some((x) => x.op === 'ENV' && /^NODE_ENV[ =]production$/.test(x.args)), 'add ENV NODE_ENV=production');` },
      { name: 'dependencies install with npm ci --omit=dev from the lockfile', code: String.raw`${PARSE}
assert.ok(install >= 0, 'add a RUN step that installs dependencies');
assert.match(ins[install].args, /^npm ci\b/, 'install with npm ci (the lockfile), not npm install');
assert.match(ins[install].args, /--omit=dev/, 'leave dev dependencies out with --omit=dev');` },
      { name: 'manifests are copied before the install and the source after it', code: String.raw`${PARSE}
const manifests = at((x) => x.op === 'COPY' && /package(\*|\.json)/.test(x.args) && !/^\.\s/.test(x.args));
const source = at((x) => x.op === 'COPY' && /^\.\s+\S/.test(x.args));
assert.ok(manifests >= 0 && manifests < install, 'COPY package.json and package-lock.json (or package*.json) before RUN npm ci');
assert.ok(source > install, 'COPY . . after RUN npm ci, so source edits keep the install cached');
assert.ok(!ins.slice(0, install).some((x) => x.op === 'COPY' && /^\.\s/.test(x.args)), 'nothing copies the whole context before the install');` },
      { name: 'the process runs as the node user', code: String.raw`${PARSE}
const user = ins.map((x, i) => [x, i]).filter(([x]) => x.op === 'USER').pop();
const cmd = at((x) => x.op === 'CMD');
assert.ok(user && user[0].args === 'node', 'switch to USER node');
assert.ok(cmd > user[1], 'USER node must come before CMD');` },
      { name: 'CMD uses the exec form and starts node directly', code: String.raw`${PARSE}
const cmd = ins.find((x) => x.op === 'CMD');
assert.ok(cmd, 'add a CMD line');
let parsed = null;
try { parsed = JSON.parse(cmd.args); } catch {}
assert.ok(Array.isArray(parsed), 'use the exec form: CMD ["node", "src/server.js"]');
assert.deepEqual(parsed, ['node', 'src/server.js'], 'start node directly, so SIGTERM reaches it');` },
      { name: 'no secrets are baked into the image', code: String.raw`${PARSE}
const leaked = ins.filter((x) => (x.op === 'ENV' || x.op === 'ARG') && /TOKEN|SECRET|PASSWORD/i.test(x.args.split(/[ =]/)[0]));
assert.deepEqual(leaked.map((x) => x.op + ' ' + x.args), [], 'secrets come from the runtime environment, never ENV or ARG');` },
    ],
    hints: ['Fix it line by line against the six rules; the order of the COPY and RUN lines matters most.', 'The exec form is a JSON array: `CMD ["node", "src/server.js"]`.'],
    explanation: 'Each rule closes a real failure: `latest` changes under you, `npm install` ignores the lockfile, `COPY . .` first rebuilds the install on every commit, root widens any exploit, the shell form swallows SIGTERM, and an `ENV` token is readable by anyone who pulls the image. The checks read the text the way a reviewer would.',
    skills: ['deployment', 'secrets-management'],
  })),
  core(reviewEx({
    slug: 'review-dockerfile',
    title: 'Review a Dockerfile change',
    prompt: 'A teammate "simplified" the Dockerfile in a pull request. Flag the problems the change introduces.',
    lang: 'dockerfile',
    before: [
      'FROM node:22-slim',
      'ENV NODE_ENV=production',
      'WORKDIR /app',
      'COPY package*.json ./',
      'RUN npm ci --omit=dev',
      'COPY . .',
      'USER node',
      'CMD ["node", "src/server.js"]',
    ].join('\n'),
    after: [
      'FROM node:22-slim',
      'ENV NODE_ENV=production',
      'WORKDIR /app',
      'ARG NPM_TOKEN=npm_live_4c2f9a',
      'COPY . .',
      'RUN npm install',
      'USER node',
      'CMD npm start',
    ].join('\n'),
    issues: [
      { match: 'ARG NPM_TOKEN', category: 'security', note: 'A build argument with a real default is recorded in the image history, readable by anyone who can pull the image. Use a build secret mounted for one step, or a runtime variable.' },
      { match: 'COPY package*.json', category: 'performance', note: 'Dropping the manifest copy moves the install below `COPY . .`, so every code change reinstalls all dependencies. Copy the manifests, run the install, then copy the source.' },
      { match: 'npm install', category: 'bug', note: '`npm install` ignores a lockfile that is out of sync and installs dev dependencies; the image no longer matches what was tested. Use `npm ci --omit=dev`.' },
      { match: 'CMD npm start', category: 'bug', note: 'The shell form makes `sh` and npm PID 1, so SIGTERM never reaches node: no graceful shutdown, exit 137 on every deploy. Keep the exec form.' },
    ],
    hints: ['Check each changed line against the four habits: small and reproducible, not root, signals, no secrets.'],
    explanation: 'The new file is shorter and builds, which is why changes like this get approved. Reading it for cache order, lockfile use, signals and secrets is what a Dockerfile review is for.',
    skills: ['deployment', 'secrets-management'],
  })),
  explainBack({
    slug: 'explain-well-behaved-container',
    title: 'Explain: a well-behaved container',
    prompt: 'In 2–3 sentences, explain what makes a production Node container well behaved, and why the exec form of `CMD` matters.',
    solution: 'It is built from a pinned slim base with npm ci --omit=dev, runs as the non-root node user, carries no secrets in ENV, ARG or copied files, and keeps junk out with .dockerignore. CMD must use the exec form so node is PID 1 and receives SIGTERM; otherwise it is killed mid-request on every deploy.',
    rubric: [
      { id: 'habits', label: 'Names at least two habits: pinned base and npm ci, non-root user, no baked secrets, .dockerignore.' },
      { id: 'exec-form', label: 'Says the exec form makes node PID 1 so it receives SIGTERM.' },
      { id: 'why', label: 'Explains why: each habit prevents a real incident (dropped requests, leaked secrets, wider exploits).' },
    ],
    hints: ['What happens to SIGTERM with `CMD npm start`?'],
    explanation: 'Each habit maps to a real incident or a security finding, which is why reviewers and scanners check exactly these lines.',
    skills: ['deployment'],
  }),
]);

const ciPipelines = lesson('ci-pipelines', 'CI pipelines as a dependency graph', `
## Jobs, needs and the critical path

A CI pipeline is a set of **jobs** connected by \`needs\`: a job starts when everything it needs has finished successfully. That makes the pipeline a dependency graph (it must have no cycles). With enough runners, independent jobs run in parallel, and the wall time is the **critical path**: the longest chain of dependent jobs. Speeding up a job off that path changes nothing.

Good pipelines follow a few rules:

- **Fast checks first**, in parallel: lint and unit tests fail in a minute, before slow jobs start.
- **Deploy only after the tests pass on the same commit**: the deploy job \`needs\` the test job.
- **Reproducible installs**: \`npm ci\`, with a dependency cache keyed on a hash of the **lockfile**.
- **Least privilege**: \`permissions: contents: read\` by default; secrets only in the jobs that need them, never echoed.
- **Pinned actions**: \`actions/checkout@v4\` (or a full commit SHA), never a moving branch like \`@main\`.
- **A time limit** (\`timeout-minutes\`) so a hung job does not hold a runner for six hours.

### Worked example: where does the time go?

\`\`\`text
install 4 min
lint 1 (needs install)      unit 6 (needs install)
build-image 8 (needs install) → e2e 5 → deploy 1 (needs unit, e2e)
\`\`\`

The critical path is install → build-image → e2e → deploy: 4 + 8 + 5 + 1 = **18 minutes**. \`unit\` ends at minute 10, so making it faster gains nothing. Fixing the Dockerfile layer order so \`build-image\` takes 3 minutes brings the path to 4 + 3 + 5 + 1 = 13.

### Common mistakes

- A deploy job that needs \`build\` but not \`test\`, so failing tests still deploy.
- Retrying flaky tests until green instead of quarantining and fixing them.
- \`permissions: write-all\` "to make it work".
`, [
  carry('ops:ci-pipelines/pipeline-dag', 'quiz-pipeline-wall-time'),
  carry('ops:ci-pipelines/pipeline-dag', 'card-pipeline-cycle'),
  carry('ops:ci-pipelines/pipeline-dag', 'worked-topo-order'),
  carry('ops:ci-pipelines/pipeline-practices', 'quiz-flaky-test', {
    options: [
      'Quarantine it, open a ticket, and fix the race behind it',
      'Add an automatic retry so the pipeline goes green and nobody is blocked',
      'Delete the test, since a test that fails at random proves nothing',
      'Ignore it: one failure in 20 runs is within normal noise for CI',
    ],
  }),
  carry('ops:ci-pipelines/pipeline-practices', 'output-matrix-exclude'),
  carry('ops:ci-pipelines/pipeline-practices', 'card-cache-key-lockfile'),
  carry('ops:ci-pipelines/pipeline-practices', 'worked-path-filters'),
  carry('ops:ci-pipelines/pipeline-practices', 'spot-cache-key-manifest'),
  carry('ops:practice-lab/spot-the-bug', 'spot-missing-need'),
  carry('ops:ci-pipelines/pipeline-practices', 'fill-workflow-yaml'),
  carry('ops:ci-pipelines/pipeline-dag', 'match-pipeline-terms'),
  carry('ops:practice-lab/recall-deck', 'card-critical-path'),
  (() => {
    // The archived item marked the 11-minute path correct in its last checkpoint; the step text (and the
    // arithmetic) say 13 minutes through e2e, so the answer is fixed here.
    const ex = carry('ops:practice-lab/worked-examples', 'worked-faster-pipeline');
    const steps = ex.steps.map((s, i) => (i === 2 ? { ...s, answerIndex: s.options.findIndex((o) => o.includes('13 minutes')) } : s));
    if (steps[2].answerIndex < 0) throw new Error('worked-faster-pipeline: option changed');
    return { ...ex, steps };
  })(),
  core(carry('ops:ci-pipelines/pipeline-dag', 'critical-path', { skills: ['deployment'] })),
  core(reviewEx({
    slug: 'review-ci-workflow',
    title: 'Review a CI workflow',
    prompt: 'This GitHub Actions workflow tests the service and builds its image. Flag the problems.',
    lang: 'yaml',
    code: [
      'name: ci',
      'on: [push, pull_request]',
      'permissions: write-all',
      'jobs:',
      '  test:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - uses: actions/checkout@main',
      '      - uses: actions/setup-node@v4',
      '        with: { node-version: 22, cache: npm }',
      '      - run: npm install',
      '      - run: npm test',
      '  image:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - uses: actions/checkout@v4',
      '      - run: echo "${{ secrets.REGISTRY_TOKEN }}" && docker build -t pinboard .',
    ].join('\n'),
    issues: [
      { match: 'write-all', category: 'security', note: 'Every job gets a token that can push code and change settings. Default to `permissions: contents: read` and grant more per job.' },
      { match: 'checkout@main', category: 'security', note: 'A moving branch ref runs whatever that repository pushes next. Pin a release tag (`@v4`) or a commit SHA.' },
      { match: 'npm install', category: 'bug', note: 'CI should install exactly the lockfile with `npm ci`, which also fails when the lockfile is out of sync.' },
      { match: '  image:', category: 'bug', note: 'The image job has no `needs: test`, so it runs in parallel and builds (and could push) an image even when the tests fail.' },
      { match: 'echo "${{ secrets', category: 'security', note: 'Echoing a secret prints it to the job log, and interpolating `${{ }}` into a shell line is also an injection path. Pass it through `env:` and never print it.' },
    ],
    hints: ['Read it once for permissions and pinning, once for ordering, once for secrets.'],
    explanation: 'A workflow is both a speed tool and a supply-chain surface: it runs third-party code with tokens to your repository. Least privilege, pinned actions, `npm ci`, explicit `needs` and secrets that never reach the log are the baseline checks.',
    skills: ['deployment', 'secrets-management'],
  })),
  explainBack({
    slug: 'explain-ci-dag',
    title: 'Explain: CI as a dependency graph',
    prompt: 'In 2–3 sentences, explain what decides how long a CI pipeline takes, and which rules keep a pipeline both fast and safe.',
    solution: 'Jobs form a graph through needs, so with enough runners the wall time is the critical path, the longest chain of dependent jobs. Run fast checks first and in parallel, deploy only after tests pass on the same commit, install with npm ci, pin actions and keep the token read-only, because a pipeline is a speed risk and a supply-chain risk.',
    rubric: [
      { id: 'critical-path', label: 'Says wall time is the critical path of dependent jobs.' },
      { id: 'rules', label: 'Names at least two rules: fast checks first, deploy needs tests, npm ci, pinned actions, least privilege.' },
      { id: 'why', label: 'Explains why: speed (only the critical path matters) and safety (supply chain, deploying untested code).' },
    ],
    hints: ['Which jobs can make the pipeline shorter if you speed them up?'],
    explanation: 'Treating CI as a graph tells you where to spend optimisation effort, and treating it as code with privileges tells you what to review.',
    skills: ['deployment'],
  }),
]);

ciPipelines.explanation += `
## Now do it for real

${step('dockerfile', 'Fix the Dockerfile')} gives you a teammate's flawed Dockerfile and \`.dockerignore\` to fix; the check reads them the way this module did (layer order, \`npm ci\`, \`NODE_ENV\`, non-root user, exec-form \`CMD\`, no baked secrets). ${step('ci-workflow', 'A CI workflow that tests every push')} has you write the GitHub Actions workflow: triggers, a read-only token, \`npm ci\` before \`npm test\` with a cache and a timeout, pinned actions, and an image job that needs the tests.
`;

export default module_('containers-ci', 'Containers and CI', [dockerfileLayers, wellBehavedImages, ciPipelines]);
