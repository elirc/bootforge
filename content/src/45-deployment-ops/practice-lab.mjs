import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Deployment & Operations course, reviewed through six teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course. **Answer it in your head, or out loud, before you flip.** Pulling the answer out of memory is the exercise. Rereading notes feels productive, but retrieval builds much stronger memories.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong.
- **Got it**: you produced it with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why does editing one source file make \`RUN npm ci\` rebuild when \`COPY . .\` comes before it?*

1. Commit to an answer first, for example "because Docker always reruns RUN steps".
2. Flip: the \`COPY . .\` checksum includes every file, so its cache key changes, and every later key is built from its parent's key, so the install misses too.
3. Your answer named the wrong reason, so press **Again**. Seeing the correction right after a wrong guess is one of the strongest ways to learn it.

### Common mistakes

- Flipping immediately. Without committing to an answer, there was no retrieval.
- Rating "Got it" when you only recognized the answer after flipping. Recognition is not recall.
- Skipping the cards that feel obvious. Details like "exit code 137" or "4xx is not a server error" are exactly what you need during an incident.
`, [
  flashcard({ slug: 'card-config-litmus', front: 'What is a quick test for whether config is properly separated from code?', back: 'Ask whether you could publish the repository right now without leaking any credentials. If not, config is mixed into the code.', explanation: 'Config is whatever varies between deploys; it belongs in the environment, not in source files.' }),
  flashcard({ slug: 'card-build-once', front: 'What does "build once, promote everywhere" mean?', back: 'Build one artifact per commit and deploy that exact artifact (same digest) to dev, staging, and production. Only the config changes between environments.', explanation: 'Rebuilding per environment ships bytes that were never tested.' }),
  flashcard({ slug: 'card-digest-vs-tag', front: 'Why deploy an image by digest instead of by tag?', back: 'A tag such as `:latest` or `:v1.4` can be moved to a different image. A digest is a hash of the content, so it always means the same bytes.', explanation: 'Two deploys of the same tag can run different code; two deploys of the same digest cannot.' }),
  flashcard({ slug: 'card-cache-cascade', front: 'Why does one cache miss in a Dockerfile rebuild every later step?', back: 'Each step\'s cache key includes its parent layer\'s key. When one key changes, every key after it changes too.', explanation: 'That is why rarely changing steps go near the top and frequently changing ones near the bottom.', skills: ['caching'] }),
  flashcard({ slug: 'card-multi-stage', front: 'What ends up in the final image of a multi-stage build?', back: 'Only the last stage: its base image, its own steps, and files explicitly copied in with `COPY --from`. Compilers, sources, and dev dependencies from earlier stages stay behind.', explanation: 'Smaller images pull faster and carry fewer vulnerable packages.' }),
  flashcard({ slug: 'card-exit-137', front: 'A container in your deploy logs exited with code 137. What does that usually mean?', back: 'It was killed with SIGKILL (128 + 9). The two usual causes: the kernel OOM killer stopped it for exceeding its memory limit (Kubernetes reports `OOMKilled`), or it did not finish shutting down within the grace period after SIGTERM, so in-flight work was cut off.', explanation: 'Check the container status reason and memory metrics to tell them apart: an OOM kill means raise the limit or fix the leak, an overrun grace period means shut down faster or lengthen the period. A clean graceful shutdown exits with code 0 before the deadline.', skills: ['reliability'] }),
  flashcard({ slug: 'card-critical-path', front: 'With unlimited runners, what decides how long a CI pipeline takes?', back: 'The critical path: the chain of dependent jobs with the largest total duration. Speeding up jobs off that path does not shorten the pipeline.', explanation: 'Measure the critical path before optimizing a slow job.' }),
  flashcard({ slug: 'card-hysteresis', front: 'Why do load balancers require several consecutive failed probes before ejecting an instance?', back: 'So a single slow or dropped probe does not pull a healthy instance out of rotation. Consecutive thresholds (often different for ejecting and recovering) prevent flapping.', explanation: 'A streak resets whenever a probe result agrees with the current state.', skills: ['reliability'] }),
  flashcard({ slug: 'card-expand-contract', front: 'How do you rename a database column safely during a rolling deploy?', back: '**Expand**: add the new column and deploy code that works with both. Backfill. **Contract**: drop the old column only after no running version uses it.', explanation: 'Rolling, blue-green, and canary deploys all run two versions at once, so the schema must suit both.', skills: ['schema-design'] }),
  flashcard({ slug: 'card-flag-hash-key', front: 'Why include the flag key in the string you hash for a percentage rollout?', back: 'So each flag selects a different set of users. Hashing only the user id would put the same users in the first 10% of every rollout.', explanation: 'Stable per flag, independent across flags.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. You put them in order. It isolates **structure**: what must happen first, which check guards which action, and where a value is returned, without recalling syntax from scratch.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: one rolling-deploy step that never drops capacity. Scrambled:

\`\`\`js
  await pool.terminate(pool.oldestOld());
async function replaceOne(pool, version) {
  const fresh = await pool.start(version);
}
  await fresh.waitUntilReady();
  return fresh;
\`\`\`

Reasoning: the signature comes first and the brace last. You cannot wait on \`fresh\` before it exists, so \`start\` comes before \`waitUntilReady\`. The old instance may only stop **after** the new one is ready; that is the whole point of a surge. \`return fresh\` goes last.

### Common mistakes

- Ignoring indentation. Deeper lines live inside blocks.
- Putting a destructive action (terminate, drop, delete) before the check that should guard it.
- Choosing a distractor that differs by one word, such as \`some\` instead of \`every\` or \`min\` instead of \`max\`. In this course those single words decide whether a deploy waits for its dependencies.
`, [
  parsonsEx({
    slug: 'parsons-parse-bool', title: 'Parse a boolean env var', difficulty: 1,
    prompt: 'Arrange the lines into `parseBool(raw, fallback)`: return `fallback` when the variable is missing, throw for words that are not booleans, and otherwise return whether the word means true. (`BOOL_WORDS` is a Set of the six accepted words.)',
    lines: [
      'function parseBool(raw, fallback) {',
      '  if (raw === undefined) return fallback;',
      '  const v = raw.trim().toLowerCase();',
      "  if (!BOOL_WORDS.has(v)) throw new Error('not a boolean: ' + raw);",
      "  return v === 'true' || v === '1' || v === 'yes';",
      '}',
    ],
    distractors: ['  return Boolean(raw);'],
    hints: ['You cannot call `.trim()` on `undefined`.', 'What is `Boolean("false")`?'],
    explanation: 'The missing check must come before `trim`, the normalized word must exist before it is validated, and validation comes before the final answer. `Boolean(raw)` (the distractor) is true for the string "false".',
    skills: ['deployment', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-chain-keys', title: 'Chained cache keys',
    prompt: 'Arrange the lines into `chainKeys(steps, hash)`: each step\'s key is the hash of the previous key (or `""` for the first), a newline, and the step text.',
    lines: [
      'function chainKeys(steps, hash) {',
      '  const keys = [];',
      '  for (const step of steps) {',
      "    const parent = keys.length ? keys[keys.length - 1] : '';",
      "    keys.push(hash(parent + '\\n' + step));",
      '  }',
      '  return keys;',
      '}',
    ],
    distractors: ["    const parent = keys[0] ?? '';"],
    hints: ['The parent is the most recent key, not the first one.'],
    explanation: 'Each key folds in the key just before it, which is what makes a change cascade to every later step. Using `keys[0]` (the distractor) would link every step to the first one, so a change in the middle would not invalidate the steps after it.',
    skills: ['caching'],
  }),
  parsonsEx({
    slug: 'parsons-finish-time', title: 'Finish time in a pipeline',
    prompt: 'Arrange the lines into `finishTime(name, jobs, memo)`: a job starts when its slowest need finishes (time 0 with no needs) and ends after its duration. Memoize results.',
    lines: [
      'function finishTime(name, jobs, memo = {}) {',
      '  if (name in memo) return memo[name];',
      '  const job = jobs[name];',
      '  const start = Math.max(0, ...job.needs.map((n) => finishTime(n, jobs, memo)));',
      '  memo[name] = start + job.duration;',
      '  return memo[name];',
      '}',
    ],
    distractors: ['  const start = Math.min(0, ...job.needs.map((n) => finishTime(n, jobs, memo)));'],
    hints: ['A job waits for all of its needs.'],
    explanation: 'The memo check comes first so shared dependencies are computed once. A job starts after its latest need finishes, so the start is a maximum. `Math.min(0, ...)` would always be 0 and ignore dependencies entirely.',
    skills: ['deployment', 'memoization'],
  }),
  parsonsEx({
    slug: 'parsons-canary', title: 'A canary verdict',
    prompt: 'Arrange the lines into `verdict(base, canary, minRequests)`: wait for enough canary requests, roll back if the canary\'s error rate is more than 1 percentage point above the baseline, otherwise promote.',
    lines: [
      'function verdict(base, canary, minRequests) {',
      "  if (canary.requests < minRequests) return 'wait';",
      '  const delta = canary.errors / canary.requests - base.errors / base.requests;',
      "  if (delta > 0.01) return 'rollback';",
      "  return 'promote';",
      '}',
    ],
    hints: ['Check the sample size before computing any rate.'],
    explanation: 'Judging a canary on too few requests is guessing, so the sample-size check returns first. The difference in error rates is compared with an absolute threshold, and promotion is the fall-through when nothing is wrong.',
    skills: ['deployment', 'observability'],
  }),
  parsonsEx({
    slug: 'parsons-replace-one', title: 'Replace one instance safely',
    prompt: 'Arrange the lines into `replaceOne(pool, version)`: start a new instance, wait until it is ready, then stop the oldest old instance, and return the new one.',
    lines: [
      'async function replaceOne(pool, version) {',
      '  const fresh = await pool.start(version);',
      '  await fresh.waitUntilReady();',
      '  await pool.terminate(pool.oldestOld());',
      '  return fresh;',
      '}',
    ],
    hints: ['When may an old instance stop without losing capacity?'],
    explanation: 'The old instance stops only after its replacement is ready, so capacity never dips below the desired count. Terminating first would leave the pool one short for the whole boot time.',
  }),
  parsonsEx({
    slug: 'parsons-evaluate-flag', title: 'Flag evaluation order',
    prompt: 'Arrange the lines into `evaluate(flag, user)`. A disabled flag must report `"disabled"` even for targeted users; an off-target beats an on-target; otherwise use the hashed percentage.',
    lines: [
      'function evaluate(flag, user) {',
      "  if (!flag.enabled) return { on: false, reason: 'disabled' };",
      "  if (flag.off.includes(user.id)) return { on: false, reason: 'target-off' };",
      "  if (flag.on.includes(user.id)) return { on: true, reason: 'target-on' };",
      "  const on = fnv1a(flag.key + ':' + user.id) % 100 < flag.percent;",
      "  return { on, reason: on ? 'rollout' : 'default' };",
      '}',
    ],
    distractors: ["  const on = Math.random() * 100 < flag.percent;"],
    hints: ['Most general override first, chance last.', 'The same user must get the same answer on every request.'],
    explanation: 'The kill switch (disabled) wins over everything, explicit "off" wins over explicit "on", and the stable hash decides the rest. A random number would give users a different answer on each request.',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program or paragraph with a few blanks. They sit between reading and writing: you focus on the single decision each blank represents.

Type exactly what belongs in each blank. Extra spaces do not matter. Code blanks are case-sensitive; text blanks are not.

### Worked example

\`\`\`js
const remove = Math.min(old, old + fresh - (replicas - ___));
\`\`\`

The line computes how many old instances can stop while keeping enough available. "Enough" is the desired count minus the number you are allowed to lose, and the setting for that is \`maxUnavailable\`. \`maxSurge\` limits how many *extra* instances may exist, which is the other formula.

### Common mistakes

- Typing a whole expression when the blank is one token.
- Mixing up pairs that sound alike: \`maxSurge\` and \`maxUnavailable\`, liveness and readiness, \`>=\` and \`>\`.
- Forgetting case: Docker instructions are conventionally uppercase (\`COPY\`, \`AS\`), and JavaScript method names are exact (\`flatMap\`, not \`flatmap\`).
`, [
  fillEx({
    slug: 'fill-build-release-run', title: 'Build, release, run', mode: 'text',
    prompt: 'Fill in the three stages of the twelve-factor delivery process.',
    template: 'The ___ stage turns a commit into an artifact. The ___ stage combines that artifact with one environment\'s config and gives it a number. The ___ stage starts processes from it.',
    blanks: [['build'], ['release'], ['run']],
    hints: ['Commit to artifact, artifact plus config, processes.'],
    explanation: 'Separating the stages means config changes create new releases without rebuilding, and rollbacks redeploy an earlier release.',
  }),
  fillEx({
    slug: 'fill-env-path', title: 'From env var to path',
    prompt: 'Complete `envKeyToPath` so `APP_DB__HOST` with prefix `APP_` becomes `["db", "host"]`.',
    template: 'function envKeyToPath(key, prefix) {\n  if (!key.startsWith(___)) return null;\n  return key.slice(prefix.___).split(___).map((s) => s.toLowerCase());\n}',
    blanks: [['prefix'], ['length'], ["'__'", '"__"']],
    hints: ['What separates nesting levels in env var names?'],
    explanation: 'Foreign keys are rejected, the prefix is sliced off by its length, and the double underscore splits nesting levels.',
  }),
  fillEx({
    slug: 'fill-multi-stage', title: 'Copy from a build stage',
    prompt: 'Fill the blanks so the runtime stage copies only the compiled output from the stage named `build`.',
    template: 'FROM node:22 ___ build\nWORKDIR /src\nCOPY . .\nRUN npm ci && npm run build\n\nFROM node:22-slim\nWORKDIR /app\nCOPY ___=build /src/dist ./dist\nCMD ["node", "dist/server.js"]',
    blanks: [['AS', 'as'], ['--from']],
    hints: ['One keyword names a stage; one flag copies out of it.'],
    explanation: '`AS build` names the first stage, and `COPY --from=build` pulls files from it. Everything else in that stage, including sources and dev dependencies, stays out of the final image.',
  }),
  fillEx({
    slug: 'fill-matrix-flatmap', title: 'Expand a matrix',
    prompt: 'Complete the matrix expansion so each key multiplies the existing combinations by its values.',
    template: 'let combos = [{}];\nfor (const [key, values] of Object.entries(matrix)) {\n  combos = combos.___((c) => values.___((v) => ({ ...c, [key]: v })));\n}',
    blanks: [['flatMap'], ['map']],
    hints: ['The inner call returns one array per combination; the outer call must flatten them.'],
    explanation: '`values.map` creates one new combination per value, and `flatMap` merges those lists so `combos` stays a flat array of objects.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-check-race', title: 'Race a check against a timer',
    prompt: 'Complete the health check so whichever settles first, the check or the timer, decides the result.',
    template: 'const timeout = sleep(ms).then(() => ({ ok: false, reason: "timeout" }));\nconst run = Promise.resolve().then(check).then((value) => ({ ok: true, value }));\nreturn Promise.___([run, timeout]);',
    blanks: [['race']],
    hints: ['Which Promise combinator settles with the first promise to settle?'],
    explanation: '`Promise.race` resolves as soon as either the check or the timer does, which caps how long a health endpoint can hang on a slow dependency.',
    skills: ['async-control-flow', 'reliability'],
  }),
  fillEx({
    slug: 'fill-rolling-formulas', title: 'Rolling deploy limits',
    prompt: 'Fill in the two rollout settings.',
    template: 'const add = Math.min(replicas - fresh, replicas + ___ - (old + fresh));\nfresh += add;\nconst remove = Math.min(old, old + fresh - (replicas - ___));\nold -= remove;',
    blanks: [['maxSurge'], ['maxUnavailable']],
    hints: ['One setting caps the total, the other sets the floor.'],
    explanation: 'The total may grow to `replicas + maxSurge`, and available instances may drop to `replicas - maxUnavailable`. Those two bounds define a rolling update.',
  }),
  fillEx({
    slug: 'fill-expand-contract', title: 'Expand and contract', mode: 'text',
    prompt: 'Fill in the names of the two migration phases.',
    template: 'To rename a column during rolling deploys, first ___ the schema by adding the new column while the old one stays. Later, once no running version reads the old column, ___ the schema by dropping it.',
    blanks: [['expand'], ['contract']],
    hints: ['Grow, then shrink.'],
    explanation: 'Splitting the change across releases keeps every schema compatible with every version that can be running at the same time.',
    skills: ['schema-design'],
  }),
  fillEx({
    slug: 'fill-5xx-window', title: 'Count server errors after a deploy',
    prompt: 'Complete the filter so it counts server errors that happened at or after the deploy.',
    template: 'const deployAt = Date.___(deploy.at);\nconst errors = records.filter((r) => r.at ___ deployAt && r.status ___ 500).length;',
    blanks: [['parse'], ['>='], ['>=']],
    hints: ['Deploy markers are ISO strings.', 'A request at exactly the deploy time belongs to the after window; 500 itself is a server error.'],
    explanation: '`Date.parse` turns the ISO marker into milliseconds. Both comparisons are inclusive: a request at the deploy instant counts as after, and status 500 counts as a server error.',
    skills: ['observability'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet has a symptom described in the prompt: what an operator, a customer, or a dashboard saw. Your job is to click the line (or lines) where the fault is **caused**, which is not always where it shows up.

### Worked example

Symptom: *"After one test sets PORT=9000, every later test sees port 9000 even with an empty environment."*

\`\`\`js
function loadConfig(defaults, env) {
  const config = defaults;
  if (env.PORT) config.port = Number(env.PORT);
  return config;
}
\`\`\`

The value surfaces on line 3, where the port is assigned, but the cause is line 2: \`config\` is not a copy, it **is** the shared defaults object, so the assignment changes the defaults for everyone afterwards. The fix is \`const config = structuredClone(defaults);\`.

### Common mistakes

- Clicking the line where the wrong value appears instead of the line that created it.
- Picking a line that is merely unusual. Each bug here explains the exact symptom in the prompt.
- Stopping at one line when the symptom needs two changes. Some problems say so.
`, [
  spotEx({
    slug: 'spot-shared-defaults', title: 'Config leaks between tests',
    prompt: 'In the test suite, after one test loads config with `PORT=9000`, every later test sees port 9000 even when its environment is empty. Click the line that causes it.',
    code: code`
      function loadConfig(defaults, env) {
        const config = defaults;
        if (env.PORT) config.port = Number(env.PORT);
        if (env.DB_HOST) config.db.host = env.DB_HOST;
        return config;
      }`,
    bugLines: [2],
    hints: ['Is `config` a new object?'],
    explanation: '`config` is the same object as `defaults`, so every assignment edits the shared defaults. Copy first, for example `const config = structuredClone(defaults);`, so each load starts clean.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-unsorted-digest', title: 'Digest mismatch between builders',
    prompt: 'Two CI machines build the same commit with identical files, but their artifact digests differ, so the promotion check refuses to treat them as the same artifact. One machine writes files in a different order. Click the line that causes it.',
    code: code`
      function artifactDigest(files) {
        const lines = Object.keys(files).map((p) => p + '\\0' + sha(files[p]));
        return 'sha256:' + sha(lines.join('\\n'));
      }`,
    bugLines: [2],
    hints: ['What order does `Object.keys` return?'],
    explanation: '`Object.keys` follows insertion order, so the line order depends on how the files were written. Sort the paths (`Object.keys(files).sort()`) so the digest depends only on content.',
    skills: ['debugging', 'deployment'],
  }),
  spotEx({
    slug: 'spot-env-secret', title: 'A token in the published image',
    prompt: 'A security scan found a working npm token in the layers of the public image, even though the team believed it was only used at build time. Click the line that causes the leak.',
    code: code`
      FROM node:22-slim
      WORKDIR /app
      COPY package.json package-lock.json ./
      ENV NPM_TOKEN=npm_9f8e7d6c
      RUN npm ci --omit=dev
      COPY . .
      CMD ["node", "server.js"]`,
    bugLines: [4],
    hints: ['Which instructions are stored in the image for anyone to read?'],
    explanation: '`ENV` values are saved in the image configuration and inherited by every layer, so anyone who pulls the image can read the token. Pass build secrets with a secret mount or a build-only mechanism instead.',
    skills: ['debugging', 'deployment'],
  }),
  spotEx({
    slug: 'spot-exit-early', title: 'Requests cut off on every deploy',
    prompt: 'The grace period is 30 seconds and requests take under one second, yet every deploy cuts off the requests that were in flight when SIGTERM arrived. Click the line that causes it.',
    code: code`
      function onSigterm(server, db) {
        server.ready = false;
        server.close(async () => {
          await db.close();
        });
        process.exit(0);
      }`,
    bugLines: [6],
    hints: ['When does `server.close` call its callback, and when does line 6 run?'],
    explanation: '`process.exit(0)` runs immediately, before the server finishes draining. Move the exit into the close callback, after `db.close()`, so the process leaves only when in-flight requests are done.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-missing-need', title: 'Deployed with failing tests',
    prompt: 'A commit whose tests failed was still deployed to staging. The `build` job succeeded. Click the line that causes it.',
    code: code`
      jobs:
        test:
          runs-on: ubuntu-latest
        build:
          runs-on: ubuntu-latest
        deploy:
          needs: [build]
          if: github.ref == 'refs/heads/main'`,
    bugLines: [7],
    hints: ['What does `deploy` wait for?'],
    explanation: '`deploy` only needs `build`, so it starts as soon as the build succeeds, regardless of tests. Use `needs: [build, test]` so a test failure skips the deploy.',
    skills: ['debugging', 'deployment'],
  }),
  spotEx({
    slug: 'spot-streak-swapped', title: 'Instances never get ejected',
    reviewOf: 'deployment-ops/health-deploys/health-checks/health-tracker',
    prompt: 'An instance failed 50 probes in a row and was never removed from the load balancer; a healthy instance that had one blip was. Click the **two** lines that cause it.',
    code: code`
      function record(state, ok, unhealthyAfter, healthyAfter) {
        if (ok === state.healthy) {
          state.streak += 1;
        } else {
          state.streak = 0;
          if (state.streak >= (state.healthy ? unhealthyAfter : healthyAfter)) {
            state.healthy = !state.healthy;
          }
        }
      }`,
    bugLines: [3, 5],
    hints: ['Which results should build the streak: ones that agree with the current state or ones that disagree?'],
    explanation: 'The two updates are swapped. Agreeing results should reset the streak (line 3 should be `state.streak = 0`), and disagreeing results should increment it (line 5 should be `state.streak += 1`). As written, failures always reset to 0 and never reach the threshold.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-switch-unverified', title: 'Traffic sent to an untested build',
    prompt: 'A green environment whose smoke tests had not run yet (stage `"staged"`) received all production traffic when someone pressed "switch". Click the line that causes it.',
    code: code`
      function switchTraffic(router, env) {
        if (env.stage === 'failed') {
          throw new Error('smoke tests failed');
        }
        const previous = router.live;
        router.live = env.idle;
        env.idle = previous;
      }`,
    bugLines: [2],
    hints: ['Which stages does this check let through?'],
    explanation: 'The guard only blocks `"failed"`, so `"staged"` (untested) passes. Allow-list the one safe state instead: `if (env.stage !== "verified")`.',
    skills: ['debugging', 'deployment'],
  }),
  spotEx({
    slug: 'spot-bucket-user-only', title: 'The same users get every rollout',
    prompt: 'Support notices that the same small group of customers is in the first 5% of every new feature rollout, so they hit every early bug. Click the line that causes it.',
    code: code`
      function bucket(flagKey, userId) {
        const h = fnv1a(userId);
        return h % 100;
      }`,
    bugLines: [2],
    hints: ['What does the hash input have in common across flags?'],
    explanation: 'The hash ignores the flag key, so a user\'s bucket is identical for every flag. Hash `flagKey + ":" + userId` so each flag selects an independent set of users.',
    skills: ['debugging', 'deployment'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Match the pairs

Matching problems check that you can tell related ideas apart. Each left item has exactly one partner on the right, and the right column is shuffled.

A good strategy: read every right-hand option first, then start with the left items you are surest about. Each confident match removes an option and makes the rest easier.

### Worked example

Left: *liveness probe*, *readiness probe*. Right: *"restart the container"*, *"stop routing traffic to it"*.

Ask what action each probe triggers. Liveness answers "is the process stuck?", and the fix for a stuck process is a restart. Readiness answers "can it serve right now?", and the fix is to send traffic elsewhere until it can. Liveness goes with restart; readiness goes with routing.

### Common mistakes

- Matching on a shared word instead of meaning, for example pairing "cache key" with anything that says "cache".
- Guessing the first pair and never revisiting it when later pairs do not fit.
- Mixing up terms that operate at different times: build time (\`RUN\`, layers) versus run time (\`CMD\`, probes).
`, [
  matchEx({
    slug: 'match-config-terms',
    prompt: 'Match each configuration idea with its description.',
    pairs: [
      ['Twelve-factor config', 'Settings that vary between deploys, read from environment variables'],
      ['Provenance', 'A record of which layer supplied each final setting'],
      ['Redaction', 'Hiding secret values before config is logged'],
      ['Config drift', 'Unintended differences between environments that should match'],
    ],
    explanation: 'Together these make config safe to change and easy to debug: values live outside the code, every value is traceable, secrets stay out of logs, and staging keeps matching production.',
  }),
  matchEx({
    slug: 'match-docker-concepts',
    prompt: 'Match each container concept with what it is for.',
    pairs: [
      ['Layer cache', 'Reuses unchanged build steps based on chained keys'],
      ['`.dockerignore`', 'Keeps files out of the build context entirely'],
      ['Multi-stage build', 'Builds in one stage and ships only results from it'],
      ['`USER` instruction', 'Runs the process without root privileges'],
      ['Grace period', 'Time between SIGTERM and SIGKILL for a clean exit'],
    ],
    explanation: 'Cache and ignore files make builds fast; multi-stage builds and non-root users make images small and safe; the grace period makes replacing containers safe.',
  }),
  matchEx({
    slug: 'match-deploy-controls',
    prompt: 'Match each deploy control with its effect.',
    pairs: [
      ['`maxSurge`', 'How many extra instances may exist during a rollout'],
      ['`maxUnavailable`', 'How far below the desired count capacity may drop'],
      ['Startup probe', 'Extra boot time before liveness checks begin'],
      ['Canary weight', 'The share of traffic sent to the new version'],
      ['Path filter', 'Runs a CI job only when matching files changed'],
    ],
    explanation: 'Each control limits risk in a different place: capacity during rollouts, patience during boot, exposure during a canary, and wasted work in CI.',
  }),
  matchEx({
    slug: 'match-incident-terms',
    prompt: 'Match each operations term with its meaning.',
    pairs: [
      ['Time to detect', 'From the start of impact until someone knew'],
      ['Time to mitigate', 'From the start of impact until users stopped being hurt'],
      ['Deploy marker', 'A recorded time and version for each deploy'],
      ['Kill switch', 'A permanent flag that turns off a risky feature fast'],
      ['Blameless postmortem', 'A review of how the system allowed a failure, with action items'],
    ],
    explanation: 'Markers and kill switches shorten incidents; the timing metrics and postmortems make the next one shorter still.',
    skills: ['observability'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a worked solution

A worked example walks through a solution one step at a time. At each checkpoint, **predict what comes next before you reveal it**. Predicting turns passive reading into active practice, and a wrong prediction shows you exactly where your mental model differs from reality.

These examples are longer scenarios that combine several modules of the course, the way real deploys do.

### Worked example

Scenario: a deploy fails at startup with \`port: expected a number, got "80a"; db.password is required\`.

- Prediction: one error or two? The message lists **two**, joined with \`; \`, because the resolver collects every problem before throwing.
- Next step: which variables to check? \`APP_PORT\` (a typo in the value) and \`APP_DB__PASSWORD\` (missing or empty).
- Fix both, redeploy once. A resolver that stopped at the first error would have needed two deploys.

### Common mistakes

- Revealing the next step without committing to a prediction.
- Reading the final answer first, which removes the chance to notice your own reasoning gaps.
- Skipping the explanation of *why* each step happens. The why is what transfers to your own incidents.
`, [
  stepsEx({
    slug: 'worked-config-incident',
    title: 'A config mistake caught at startup',
    prompt: 'A new release refuses to start in staging. Work through the diagnosis.',
    steps: [
      { text: 'The release log shows: `Error: features.search: expected a boolean, got "ture"; db.poolSize: expected a number, got "2O"`. Staging sets `APP_FEATURES__SEARCH=ture` and `APP_DB__POOL_SIZE=2O`.',
        question: 'Are these code bugs or environment mistakes?', options: ['Environment mistakes: a misspelled word and a letter O typed instead of a zero', 'Bugs in the config resolver', 'A corrupted artifact'], answer: 0 },
      { text: '"ture" is not one of the accepted boolean words, and "2O" ends in the letter O, so `Number("2O")` is `NaN`. The resolver did its job: both problems are typos in the staging environment, not code bugs.',
        question: 'What is the safest fix?', options: ['Correct both values in staging config and redeploy the same artifact', 'Rebuild the artifact with the right values baked in', 'Change the defaults in code so the values are not needed, then rebuild and redeploy'], answer: 0 },
      { text: 'Config errors are fixed in config. The artifact stays the same digest, so the release that reaches production is still the one that was tested.',
        question: 'How could this have been caught before staging?', options: ['A config drift check comparing staging and production variables', 'Running the tests twice', 'Using Math.random in the resolver'], answer: 0 },
      { text: 'A drift report would have shown `APP_FEATURES__SEARCH` differing from production\'s `true`, and a startup check in CI that runs the resolver against each environment\'s variables would have failed fast. The resolver reporting **all** problems at once meant one fix-and-redeploy instead of two.' },
    ],
    hints: ['Separate "the code is wrong" from "the environment is wrong".'],
    explanation: 'Strict, all-at-once config validation turns typos into clear startup errors, and fixing config without rebuilding keeps build-once-promote-everywhere intact.',
  }),
  stepsEx({
    slug: 'worked-faster-pipeline',
    title: 'Cutting a 19-minute pipeline',
    prompt: 'Make a slow pipeline faster using its critical path and caches.',
    steps: [
      { text: 'Jobs: `install` (4 min), `lint` (1, needs install), `unit` (6, needs install), `build-image` (8, needs install), `e2e` (5, needs build-image), `deploy` (1, needs unit, e2e). Unlimited runners.',
        question: 'What is the wall time?', options: ['18 minutes', '25 minutes', '11 minutes'], answer: 0 },
      { text: 'Critical path: install (4) → build-image (12) → e2e (17) → deploy (18). `unit` finishes at 10, long before e2e, so it is not on the path.',
        question: 'Which change shortens the pipeline?', options: ['Make build-image faster', 'Make the unit job faster', 'Make lint faster'], answer: 0 },
      { text: 'Only the critical path matters. The image build copies all sources before `npm ci`, so every commit reinstalls dependencies inside the image. Reordering the Dockerfile (manifests, install, then sources) brings build-image to 3 minutes for source-only commits.',
        question: 'With build-image at 3 minutes, what is the new critical path?', options: ['install → unit → deploy, 11 minutes', 'install → build-image → e2e → deploy, 13 minutes', 'Still 18 minutes'], answer: 0 },
      { text: 'Now install → build-image → e2e → deploy takes 4 + 3 + 5 + 1 = 13, while install → unit → deploy takes 4 + 6 + 1 = 11. The critical path is 13 minutes. Next target: a lockfile-keyed dependency cache for `install`, which would remove most of its 4 minutes from every path at once.' },
    ],
    hints: ['Compute finish times job by job.'],
    explanation: 'Measure the critical path, fix the step on it, and re-measure, because the path can move. Caching shared early steps (like install) helps every path at once.',
    skills: ['deployment', 'caching'],
  }),
  stepsEx({
    slug: 'worked-rename-rollout',
    title: 'Renaming a column without downtime',
    prompt: 'Plan the releases for renaming `users.name` to `users.full_name` with rolling deploys.',
    steps: [
      { text: 'Current: v1 reads and writes `name`. A teammate proposes one release, v2, that renames the column and switches the code to `full_name`.',
        question: 'What breaks during v2\'s rolling deploy?', options: ['v1 instances still running fail because name no longer exists', 'Nothing; rolling deploys stop all old instances first', 'Only the new instances fail'], answer: 0 },
      { text: 'During the rollout v1 and v2 run together. After the rename, every v1 instance fails on `name`. Plan instead: **expand**. Release v2 adds `full_name`, writes both columns, and still reads `name`. A backfill copies old values.',
        question: 'What does release v3 do?', options: ['Reads full_name (and keeps writing both)', 'Drops name', 'Renames full_name back to name for old readers'], answer: 0 },
      { text: 'v3 switches reads to `full_name`. While v2 and v3 overlap, both columns are still written, so both versions see correct data. Only when no v2 instance remains is it safe to stop writing `name`.',
        question: 'When may the `name` column be dropped?', options: ['In a later release, after no running version reads or writes it', 'In v3, since it no longer reads name', 'Never'], answer: 0 },
      { text: 'v4 stops writing `name`, and once v4 is fully rolled out, a migration drops it (**contract**). Four small releases replace one risky one, and at every moment each running version finds the columns it needs. The migration checker from the course would flag the one-release plan immediately.' },
    ],
    hints: ['At every step, list which versions can be running at once.'],
    explanation: 'Zero-downtime schema changes are about overlap: every pair of versions that can run together must agree on the schema. Expand and contract trades a few extra releases for never breaking that rule.',
    skills: ['deployment', 'schema-design'],
  }),
  stepsEx({
    slug: 'worked-flag-incident',
    title: 'From rollout to kill switch to postmortem',
    prompt: 'Follow a feature flag rollout that goes wrong.',
    steps: [
      { text: '`new-search` is at 10% for a week with healthy numbers. On Monday at 10:00 it is raised to 50%. Search errors are tagged with the flag state. At 10:06, 5xx on search rises from 0.2% to 3%, all from requests with `new-search=on`.',
        question: 'Who started seeing the new search at 10:00?', options: ['Users with buckets 10 to 49; the original 10% stayed in', 'A fresh random 50% of users', 'Everyone'], answer: 0 },
      { text: 'Hashed buckets are stable, so raising the percentage only adds buckets 10 to 49. The original 10% had been fine for a week, so the problem appears with more load or with the new group, not with the code path itself.',
        question: 'What is the fastest mitigation?', options: ['Lower the flag back to 10% (or 0%)', 'Roll back the last deploy', 'Restart the search service to clear its cache'], answer: 0 },
      { text: 'The change was a flag flip, not a deploy, so the flip is what to undo. Lowering to 10% at 10:09 removes exactly the users who were added, and errors drop within a minute. Time to detect: 6 minutes. Time to mitigate: 9 minutes.',
        question: 'Which action item best prevents a repeat?', options: ['Raise rollouts in smaller steps with an automatic error-rate check between steps', 'Never use feature flags', 'Ask engineers to be more careful'], answer: 0 },
      { text: 'The postmortem finds the new search issues 5× more queries per request, which saturated the index at 50%. Action items: load-test the new path at full traffic, step rollouts 10 → 20 → 35 → 50 with a canary-style error check between steps, and keep the kill switch until 100% has been stable for two weeks. No blame: the 50% jump followed the documented process, so the process changes.' },
    ],
    hints: ['What changed at 10:00, a deploy or a flag?'],
    explanation: 'Flags make releases reversible in seconds, and stable buckets make their effect predictable. The postmortem turns the incident into better rollout steps instead of blame.',
    skills: ['deployment', 'observability'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
