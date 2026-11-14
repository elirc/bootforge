import { createHash } from 'node:crypto';
import { lesson, module_, quiz, codeEx, estimateEx, branchEx, retrieve, code } from '../_lib.mjs';
import { carry, explainBack, step, core, lessonLink, reoption, withCases } from './_carry.mjs';

// Module 7: running it. Health and readiness, shutdown inside a container, rollout strategies, feature flags,
// logs and incidents. Real practice: ship-it step 7 (ops endpoints). Rollouts and flags are not in the project,
// so this module is their home.

const healthChecks = lesson('health-checks', 'Liveness and readiness checks', `
## Two questions, two endpoints

An orchestrator (Kubernetes, ECS, a load balancer) asks every instance two different questions:

- **Liveness** (\`/livez\`): "Is this process stuck beyond repair?" If it fails, the platform **restarts** the container. It should check only the process itself: the event loop answers. Never a dependency.
- **Readiness** (\`/readyz\`, often \`/healthz\`): "Should I send you traffic right now?" If it fails, the instance is **taken out of rotation** but keeps running. It may check critical dependencies (the database), and it fails while the app warms up and once shutdown starts.

Why the split matters: if liveness pinged the database, a 90-second database failover would fail liveness on *every* instance at once, and the platform would restart the whole fleet, over and over, turning 90 seconds into minutes of outage. With the database only in readiness, instances simply stop receiving traffic and come back when it does.

### Worked example: what should \`/readyz\` check?

An order service uses Postgres (orders live there), Redis (a rebuildable cache) and a recommendations API (one widget). Only Postgres is **critical**: without it nothing works. Redis and recommendations are **non-critical**: report them as \`degraded\` with HTTP 200 so the instance keeps serving, and let monitoring alert. Each check gets a short timeout (say 300 ms), and a slow answer counts as a failure.

\`\`\`text
postgres ok, redis 800 ms (timeout)   → 200 { status: "degraded" }
postgres down                         → 503 { status: "fail" }   (out of rotation, not restarted)
\`\`\`

Load balancers also use **hysteresis**: several failed probes in a row before ejecting, several successes before re-adding, so one slow probe does not flap an instance.

### Common mistakes

- Database checks in liveness.
- Every dependency marked critical, so a broken recommendations widget takes the site down.
- No timeout on a check, so a hung dependency hangs the probe too.
`, [
  carry('ops:health-deploys/health-checks', 'quiz-liveness-db', {
    options: [
      'Every instance fails liveness and is restarted, again and again, slowing recovery',
      'Instances leave the load balancer and rejoin once the database is reachable again',
      'Nothing happens, because liveness probes are designed to ignore dependency errors',
      'One instance restarts at a time, so users barely notice the database failover',
    ],
  }),
  carry('ops:health-deploys/health-checks', 'card-liveness-vs-readiness'),
  carry('ops:health-deploys/health-checks', 'output-hysteresis'),
  reoption(carry('ops:health-deploys/health-checks', 'worked-health-endpoint'), {
    2: ['503: the load balancer stops sending it traffic', 'It gets restarted, because a critical dependency is down', '200 degraded'],
  }),
  carry('ops:health-deploys/health-checks', 'spot-liveness-deps'),
  carry('ops:health-deploys/health-checks', 'parsons-readyz'),
  carry('ops:practice-lab/recall-deck', 'card-hysteresis'),
  carry('ops:practice-lab/spot-the-bug', 'spot-streak-swapped'),
  quiz({
    slug: 'quiz-noncritical-down',
    prompt: 'The recommendations API that fills one widget on the cart page is down. What should every instance\'s readiness endpoint report?',
    options: [
      '200 with status `degraded`, so instances keep serving while monitoring alerts',
      '503 with status `fail`, so the load balancer drains every instance until it recovers',
      'Nothing different: readiness must only ever check the process itself',
      'A liveness failure, so the platform restarts instances until the API answers',
    ],
    answer: 0,
    hints: ['Can a user still place an order without the widget?'],
    explanation: 'A non-critical dependency degrades one feature, not the service, so the instance stays in rotation and reports `degraded`. Failing readiness would remove every instance at once and turn a missing widget into a full outage; restarting fixes nothing about a remote API.',
    skills: ['reliability'],
  }),
  core(withCases(carry('ops:health-deploys/health-checks', 'readiness', { skills: ['reliability'] }), 'readiness', [
    // Shutting down wins over warming up.
    { args: [{ now: 1000, startedAt: 0, warmupMs: 10000, shuttingDown: true, deps: [] }], expect: { ready: false, reason: 'shutting down' } },
  ])),
  core(withCases(carry('ops:health-deploys/health-checks', 'aggregate-health', { skills: ['reliability'] }), 'aggregateHealth', [
    // A check that takes exactly the timeout still passes.
    { args: [[{ name: 'postgres', critical: true, ok: true, ms: 300 }], 300], expect: { status: 'pass', httpStatus: 200, failing: [] } },
    // ...so a failing check that took exactly the timeout failed with an error, not a timeout.
    { args: [[{ name: 'redis', critical: false, ok: false, ms: 300 }], 300], expect: { status: 'degraded', httpStatus: 200, failing: [{ name: 'redis', reason: 'error' }] } },
  ])),
  explainBack({
    slug: 'explain-liveness-readiness',
    title: 'Explain: liveness versus readiness',
    prompt: 'In 2–3 sentences, explain what the platform does when liveness fails and when readiness fails, and which of the two may check the database.',
    solution: 'A failing liveness check makes the platform restart the container, while a failing readiness check only stops traffic to it. Readiness may check critical dependencies such as the database, but liveness must not: during a database blip every instance would fail liveness and the whole fleet would restart, making the outage longer.',
    rubric: [
      { id: 'liveness', label: 'Says failing liveness restarts the container.' },
      { id: 'readiness', label: 'Says failing readiness removes the instance from traffic without a restart.' },
      { id: 'db-why', label: 'Says only readiness checks dependencies, and why: a liveness DB check restarts the fleet during a blip.' },
    ],
    hints: ['What would a two-minute database failover do to a liveness check that pings it?'],
    explanation: 'Restarting is the right cure for a stuck process and the wrong one for a sick dependency. The two endpoints keep those cures apart.',
    skills: ['reliability'],
  }),
]);

const gracefulShutdown = lesson('graceful-shutdown', 'Shutting down inside a container', `
${lessonLink('node-core/node-patterns/graceful-shutdown', 'Graceful shutdown in Node.js Core')} wrote the handler: on \`SIGTERM\`, stop accepting connections, let in-flight requests finish, close resources, then exit. Inside a container, three more things decide whether it works.

## The deploy-time sequence

1. The platform marks the old instance as terminating and sends **SIGTERM** to PID 1.
2. **Readiness flips to failing first**, so the load balancer stops routing new requests while the old ones drain.
3. \`server.close()\` stops new connections; in-flight requests finish; then the database pool closes; the process exits 0.
4. If the process is still alive when the **grace period** ends (30 s by default in Kubernetes), it gets **SIGKILL**: no handler runs, exit code 137 (128 + 9), and every unfinished request is cut off.

For this to work, \`node\` must be PID 1 (exec-form \`CMD ["node", ...]\`, not \`npm start\`), resources must close **after** the requests that use them, and the handler needs its own **timeout** shorter than the grace period, so a stuck request makes the process exit 1 on its own terms instead of being killed.

### Worked example: a shutdown timeline

\`\`\`text
t=1000  SIGTERM; readiness → 503; server.close()
t=1200  r2 finishes
t=6000  grace period (5 s) ends; r3 (due at 9000) is still running → SIGKILL, exit 137
\`\`\`

With a handler timeout of 4 s, the process would log "shutdown timed out with 1 request in flight" and exit 1 at t=5000: same lost request, but a clear log line and a clean exit code.

### Common mistakes

- \`process.exit(0)\` right after \`server.close(...)\`, before the callback runs.
- Closing the database first, so draining requests fail with "pool is closed".
- Readiness that keeps answering 200 during shutdown.
`, [
  retrieve('node-core/node-patterns/graceful-shutdown', carry('ops:practice-lab/spot-the-bug', 'spot-exit-early')),
  carry('ops:containers/images-runtime', 'output-shutdown-timeline'),
  carry('ops:containers/images-runtime', 'card-sigterm-sigkill'),
  carry('ops:practice-lab/recall-deck', 'card-exit-137'),
  core(carry('ops:containers/images-runtime', 'spot-close-db-first')),
  carry('ops:containers/images-runtime', 'parsons-graceful-shutdown'),
  quiz({
    slug: 'quiz-readiness-first',
    prompt: 'On SIGTERM, why should a server make its readiness endpoint return 503 before it waits for in-flight requests?',
    options: [
      'So the load balancer stops routing new requests to it while the old ones finish',
      'So the platform restarts it sooner and the new version starts faster',
      'Because Node refuses to close a server whose readiness still returns 200',
      'So in-flight requests see the 503 and retry on another instance at once',
    ],
    answer: 0,
    hints: ['Who reads the readiness endpoint?'],
    explanation: 'Readiness tells the load balancer where to send traffic. Failing it first means no new requests arrive while the drain runs, so the drain can actually finish. In-flight requests are unaffected (they never see the probe), and readiness has nothing to do with restarts.',
    skills: ['reliability', 'deployment'],
  }),
  core(withCases(carry('ops:containers/images-runtime', 'shutdown-timeline', { skills: ['reliability'] }), 'shutdownTimeline', [
    // A request that finished exactly at SIGTERM is already done.
    { args: [{ termAt: 1000, graceMs: 5000, inflight: [{ id: 'r0', doneAt: 1000 }, { id: 'r1', doneAt: 1500 }] }], expect: { finished: ['r1'], killed: [], exitAt: 1500, exitCode: 0 } },
  ])),
  explainBack({
    slug: 'explain-shutdown-in-container',
    title: 'Explain: graceful shutdown in a container',
    prompt: 'In 2–3 sentences, explain what a Node server should do between receiving SIGTERM in a container and exiting, and what happens if it takes longer than the grace period.',
    solution: 'On SIGTERM it fails readiness so no new traffic arrives, stops accepting connections, lets in-flight requests finish, closes the database after them and exits 0, with its own timeout. If it is still running when the grace period ends, the platform sends SIGKILL: exit 137 and every unfinished request is dropped.',
    rubric: [
      { id: 'order', label: 'Gives the order: readiness off, stop accepting, drain, close resources, exit.' },
      { id: 'sigkill', label: 'Says SIGKILL (exit 137) follows when the grace period ends.' },
      { id: 'why', label: 'Explains why it matters: otherwise every deploy drops requests.' },
    ],
    hints: ['What does the platform do when the grace period runs out?'],
    explanation: 'Every deploy is a shutdown. A service that shuts down gracefully deploys without anyone noticing; one that does not drops requests every single time.',
    skills: ['reliability'],
  }),
]);

const rollouts = lesson('rollouts', 'Rolling, blue-green and canary deploys', `
## Three ways to replace a version

- **Rolling**: replace instances a few at a time. \`maxSurge\` says how many extra instances may exist during the rollout, \`maxUnavailable\` how many may be missing. Cheap; old and new versions run **side by side** for a while; rollback is another rolling deploy.
- **Blue-green**: bring up the full new version (green) next to the old (blue), smoke-test it, then switch the router. Rollback is switching back, so it takes seconds, but you pay for two environments during the switch.
- **Canary**: send a small share of traffic (1%, then 5%, 25%…) to the new version, compare its error rate and latency with the baseline, and promote or roll back **automatically**. The smallest blast radius, but it needs good metrics and enough traffic to judge.

All three mean that two versions can serve at once, and both must work with the same database. That is why schema changes ship as **expand / contract**: add the new column and write both (expand), backfill, switch reads, and only drop the old column in a later release (contract).

### Worked example: judging a canary

Policy: at least 200 canary requests; roll back if the error rate is more than 1 point above baseline or p95 is above 1.2 × baseline.

\`\`\`text
baseline  10,000 req, 0.5% errors, p95 200 ms
canary       600 req, 1.0% errors, p95 250 ms
\`\`\`

Errors: 1.0 - 0.5 = 0.5 points, within policy (a "doubling" on tiny rates is noise). Latency: 250 > 240 ms, a breach. Verdict: **roll back**. Only 5% of users saw slower pages, for a few minutes.

### Common mistakes

- \`maxUnavailable: 0\` but stopping an old instance before the new one is ready.
- Switching blue-green traffic before the smoke tests passed.
- A canary judged on 4xx responses (client errors) instead of 5xx.
- A rename migration in the same release as the code that needs it.
`, [
  retrieve('fullstack-crud/data-layer/versioned-migrations', reoption(carry('ops:practice-lab/worked-examples', 'worked-rename-rollout'), {
    2: ['In a later release, after no running version reads or writes it', 'In v3, since that release no longer reads the old column at all', 'Never'],
  })),
  carry('ops:health-deploys/rollout-strategies', 'quiz-blue-green-rollback', {
    options: [
      'The old version still runs, so rollback is a router switch',
      'Blue-green deploys skip the build step, so the previous artifact never has to be rebuilt',
      'The database automatically reverts to the previous schema when traffic is switched back',
      'Only a small percentage of users ever reach the new version, so there is little to undo',
    ],
  }),
  carry('ops:health-deploys/rollout-strategies', 'card-surge-unavailable'),
  carry('ops:health-deploys/rollout-strategies', 'output-rolling-steps'),
  reoption(carry('ops:health-deploys/rollout-strategies', 'worked-canary-decision'), {
    2: ['Breach: 250 ms is above 240 ms (1.2 × 200)', 'Fine: 250 ms is under the 300 ms latency budget users expect', 'Latency is not part of the policy'],
  }),
  carry('ops:health-deploys/rollout-strategies', 'spot-terminate-first'),
  carry('ops:health-deploys/rollout-strategies', 'match-rollout-strategies'),
  carry('ops:health-deploys/rollout-strategies', 'parsons-switch-traffic'),
  carry('ops:practice-lab/spot-the-bug', 'spot-switch-unverified'),
  carry('ops:practice-lab/recall-deck', 'card-expand-contract'),
  carry('ops:practice-lab/matching', 'match-deploy-controls'),
  quiz({
    slug: 'quiz-canary-or-blue-green',
    prompt: 'A payments service gets steady traffic and good per-version metrics. The team wants the smallest number of affected users if a release is bad. Which strategy fits best?',
    options: [
      'A canary: a few percent of traffic first, with automatic rollback on the metrics',
      'Blue-green: switch all traffic at once, because switching back takes seconds',
      'A rolling deploy with `maxSurge: 1`, because old and new versions overlap',
      'Recreate: stop every old instance, then start the new version cleanly',
    ],
    answer: 0,
    hints: ['Which one limits how many users ever see the new version before it is judged?'],
    explanation: 'Canary limits the blast radius: only the canary share sees a bad release, and good metrics make the automatic rollback trustworthy. Blue-green rolls back fast but exposes everyone first; rolling exposes a growing share with no comparison step; recreate adds downtime.',
    skills: ['deployment'],
  }),
  core(withCases(carry('ops:health-deploys/rollout-strategies', 'canary-verdict', { skills: ['deployment', 'observability'] }), 'canaryVerdict', [
    // Each limit is inclusive: exactly minRequests is enough, and exactly at a limit is not a breach.
    { args: [{ requests: 10000, errors: 50, p95Ms: 200 }, { requests: 200, errors: 1, p95Ms: 200 }, { maxErrorRateIncrease: 0.01, maxLatencyRatio: 1.2, minRequests: 200 }], expect: { verdict: 'promote', reasons: [] } },
    { args: [{ requests: 1000, errors: 0, p95Ms: 200 }, { requests: 400, errors: 100, p95Ms: 200 }, { maxErrorRateIncrease: 0.25, maxLatencyRatio: 1.2, minRequests: 200 }], expect: { verdict: 'promote', reasons: [] } },
    { args: [{ requests: 1000, errors: 0, p95Ms: 200 }, { requests: 400, errors: 0, p95Ms: 300 }, { maxErrorRateIncrease: 0.01, maxLatencyRatio: 1.5, minRequests: 200 }], expect: { verdict: 'promote', reasons: [] } },
  ])),
  carry('ops:health-deploys/rollout-strategies', 'next-canary-weight', { skills: ['deployment'] }),
  carry('ops:health-deploys/rollout-strategies', 'blue-green', { skills: ['deployment'] }),
  carry('ops:health-deploys/rollout-strategies', 'check-migration', { skills: ['deployment', 'schema-design'] }),
  core(estimateEx({
    slug: 'estimate-canary-blast',
    prompt: 'A service handles 6,000 requests a minute. A bad release fails 20% of the requests it serves. As a canary it gets 5% of traffic, and the automatic check rolls it back after 10 minutes. About how many requests fail?',
    unit: 'failed requests',
    answer: 600,
    tolerance: 1.5,
    chain: '- Canary traffic: 6,000 × 5% = 300 requests a minute.\n- Over 10 minutes: 3,000 requests reach the bad version.\n- 20% fail: **about 600 requests**.\n- The same release rolled out to everyone for those 10 minutes: 60,000 × 20% = 12,000 failures, 20 times as many.',
    decides: 'How big the first canary step and the judging window can be: halve the share or the window and you halve the damage, but you also need enough canary requests for the comparison to mean something.',
    hints: ['Only the canary share sees the bad version.'],
    skills: ['deployment'],
  })),
  explainBack({
    slug: 'explain-rollout-blast-radius',
    title: 'Explain: choosing a rollout strategy',
    prompt: 'In 2–3 sentences, compare rolling, blue-green and canary deploys, and say what a canary needs in order to be useful.',
    solution: 'Rolling replaces instances a few at a time and is cheap, blue-green switches all traffic to a verified copy and rolls back in seconds at the cost of a second environment, and canary sends a small share first to limit the blast radius. A canary needs comparison metrics against the baseline, enough traffic, and an automatic rollback.',
    rubric: [
      { id: 'three', label: 'Describes all three strategies by their cost or rollback behaviour.' },
      { id: 'blast-radius', label: 'Says canary trades complexity for the smallest blast radius.' },
      { id: 'canary-needs-why', label: 'Says a canary needs baseline comparison metrics and automatic rollback, and why (otherwise nobody judges it).' },
    ],
    hints: ['What does each strategy cost, and how fast can it be undone?'],
    explanation: 'Rollout choice is a cost versus blast-radius trade. It is also a staple senior interview follow-up, so practise saying it in three sentences.',
    skills: ['deployment'],
  }),
]);

const bucketOf = (flagKey, userId) => createHash('sha256').update(`${flagKey}:${userId}`).digest().readUInt32BE(0) % 100;
const USERS = ['u-1', 'u-2', 'u-3', 'u-42', 'ada'];
const BUCKETS = Object.fromEntries(USERS.map((u) => [u, bucketOf('new-checkout', u)]));
const OTHER = bucketOf('new-search', 'u-1');
if (OTHER === BUCKETS['u-1']) throw new Error('stable-bucket: pick users whose buckets differ between flags');

const STABLE_BUCKET = code`
  import { createHash } from 'node:crypto';

  export function bucket(flagKey, userId) {
    const digest = createHash('sha256').update(flagKey + ':' + userId).digest();
    return digest.readUInt32BE(0) % 100;
  }

  export function inRollout(flagKey, userId, percent) {
    return bucket(flagKey, userId) < percent;
  }
`;

const featureFlags = lesson('feature-flags', 'Feature flags: deploy is not release', `
## Decouple deploy from release

A **deploy** puts new code on the servers. A **release** exposes a feature to users. A **feature flag** separates them: the code ships switched off, and turning the flag on (for staff, then 1%, 10%, 50%, everyone) releases it with no new deploy. If it misbehaves, switching the flag off is the fastest rollback there is.

## Percentage rollouts must be sticky

A user must get the same answer on every request, or the page "keeps changing" on refresh and a cart built in one version is submitted from the other. So rollouts never use \`Math.random()\`. They **hash** a stable id:

\`\`\`js
bucket = hash(flagKey + ':' + userId) % 100     // 0..99, the same every time
on     = bucket < percent
\`\`\`

Raising the percentage from 10 to 50 keeps buckets 0–9 on and adds 10–49. Including the **flag key** in the hash gives each flag a different set of early users, so the same 5% of customers do not hit every new bug first.

### Worked example: an evaluation order

Flags are checked in a fixed order and return a reason: disabled → explicit off-targets → on-targets → rules (for example "email ends with @shop.dev") → percentage bucket → default off. A VIP pinned off stays off even if a rule matches; staff see the feature at 0%; everyone else depends on their bucket. Logging the reason with each decision answers "why do I see the new checkout?" in seconds.

## Flags are temporary

A release flag at 100% for a month is dead code with a branch in it. Remove it (and the old path) after launch; keep only long-lived **ops** flags such as kill switches.

### Common mistakes

- \`Math.random() < percent\` instead of a hash.
- Hashing only the user id.
- Flags that are never removed, until nobody knows which combinations are tested.
`, [
  carry('ops:flags-ops/feature-flags', 'quiz-deploy-vs-release', {
    options: [
      'The code is deployed but not released; turning the flag on releases it without a deploy',
      'The code is released but not deployed; it reaches servers when the flag is turned on',
      'Nothing is in production until the flag is on, because flagged code is stripped at build',
      'Turning the flag on requires rebuilding the artifact with the new page compiled in',
    ],
  }),
  carry('ops:flags-ops/feature-flags', 'card-hash-not-random'),
  carry('ops:flags-ops/feature-flags', 'output-sticky-buckets'),
  carry('ops:flags-ops/feature-flags', 'worked-flag-evaluation'),
  carry('ops:flags-ops/feature-flags', 'spot-random-rollout'),
  carry('ops:practice-lab/spot-the-bug', 'spot-bucket-user-only'),
  carry('ops:flags-ops/feature-flags', 'match-flag-types'),
  carry('ops:practice-lab/recall-deck', 'card-flag-hash-key'),
  core(codeEx({
    slug: 'stable-bucket',
    title: 'Sticky percentage rollouts',
    prompt: `Export two functions for percentage rollouts:

- \`bucket(flagKey, userId)\`: hash the string \`flagKey + ":" + userId\` with SHA-256 (\`createHash\` from \`node:crypto\`), read the first 4 bytes of the digest as an unsigned big-endian integer (\`digest.readUInt32BE(0)\`), and return it modulo 100: a number from 0 to 99.
- \`inRollout(flagKey, userId, percent)\`: \`true\` when the user's bucket is below \`percent\`.`,
    starter: "import { createHash } from 'node:crypto';\n\nexport function bucket(flagKey, userId) {\n  // your code here\n}\n\nexport function inRollout(flagKey, userId, percent) {\n  // your code here\n}\n",
    solution: STABLE_BUCKET,
    tests: [
      { name: 'bucket hashes flagKey:userId', code: `assert.equal(typeof mod.bucket, 'function', 'export a function named bucket');\n${USERS.map((u) => `assert.equal(mod.bucket('new-checkout', ${JSON.stringify(u)}), ${BUCKETS[u]}, 'bucket for ${u}');`).join('\n')}` },
      { name: 'the flag key changes the bucket', code: `assert.equal(typeof mod.bucket, 'function', 'export a function named bucket');\nassert.equal(mod.bucket('new-search', 'u-1'), ${OTHER}, 'hash the flag key too, not only the user id');` },
      { name: 'the same user always gets the same answer', code: `assert.equal(typeof mod.bucket, 'function', 'export a function named bucket');\nconst first = mod.bucket('new-checkout', 'u-42');\nfor (let i = 0; i < 5; i++) assert.equal(mod.bucket('new-checkout', 'u-42'), first, 'buckets must be stable');` },
      { name: 'inRollout compares the bucket with the percentage', code: `assert.equal(typeof mod.inRollout, 'function', 'export a function named inRollout');\n${USERS.map((u) => `assert.equal(mod.inRollout('new-checkout', ${JSON.stringify(u)}, ${BUCKETS[u]}), false, '${u} (bucket ${BUCKETS[u]}) is not in a ${BUCKETS[u]}% rollout');\nassert.equal(mod.inRollout('new-checkout', ${JSON.stringify(u)}, ${BUCKETS[u] + 1}), true, '${u} (bucket ${BUCKETS[u]}) is in a ${BUCKETS[u] + 1}% rollout');`).join('\n')}` },
      { name: '0% is nobody and 100% is everybody', code: `assert.equal(typeof mod.inRollout, 'function', 'export a function named inRollout');\nfor (const u of ${JSON.stringify(USERS)}) {\n  assert.equal(mod.inRollout('new-checkout', u, 0), false, u + ' at 0%');\n  assert.equal(mod.inRollout('new-checkout', u, 100), true, u + ' at 100%');\n}` },
    ],
    hints: ['`createHash("sha256").update(text).digest()` returns a Buffer.', 'Buckets run from 0 to 99, so `bucket < percent` is the whole rule.'],
    explanation: 'A hash is a pure function of its input, so the same user and flag always land in the same bucket, on every server and every request. Raising `percent` only adds buckets, never reshuffles them, which is what keeps a 10% → 50% rollout from flipping existing users back. Including the flag key gives every flag its own early group.',
    skills: ['deployment'],
  })),
  carry('ops:flags-ops/feature-flags', 'stale-flags', { skills: ['deployment'] }),
  explainBack({
    slug: 'explain-flags-decouple',
    title: 'Explain: feature flags and sticky rollouts',
    prompt: 'In 2–3 sentences, explain how a feature flag separates deploy from release, and why percentage rollouts hash a stable user id instead of using a random number.',
    solution: 'The code is deployed switched off and the flag releases it to staff, a percentage, then everyone, with no new deploy, and switching it off is the rollback. Hashing flag key plus user id gives each user the same answer on every request, so pages do not flip, and raising the percentage only adds users. Flags are removed after launch.',
    rubric: [
      { id: 'decouple', label: 'Says the flag releases already-deployed code, and turning it off rolls back without a deploy.' },
      { id: 'hash-why', label: 'Explains why a stable hash: the same user always gets the same answer.' },
      { id: 'cleanup', label: 'Mentions the flag key in the hash or removing flags after launch.' },
    ],
    hints: ['What does a user see on refresh if the rollout uses Math.random()?'],
    explanation: 'Flags are how teams ship daily without big-bang releases. Sticky buckets and prompt clean-up are what keep them from becoming a source of bugs themselves.',
    skills: ['deployment'],
  }),
]);

const logsIncidents = lesson('logs-incidents', 'Logs, deploy markers and incidents', `
${lessonLink('express-api/middleware-and-routing/structured-logs', 'Structured logs in Express & APIs')} wrote one JSON line per request with a request id. In operations, three more fields make those lines answer incident questions.

## Lines you can query at 3 a.m.

\`\`\`json
{"level":"error","msg":"request","requestId":"r-91c2","method":"GET","path":"/notes","status":502,"ms":2310,"version":"v2.5.0","flags":{"fuzzySearch":true}}
\`\`\`

- \`version\` (or commit) on every line, and a **deploy marker** line when a version starts, so errors can be grouped by version and lined up with deploys.
- The same \`requestId\` passed to every downstream call, so one slow request can be followed across services.
- The **flag state** that shaped the request, because many incidents are flag flips, not deploys.

## Mitigate first

${lessonLink('engineering-practice/practice/incidents', 'Incidents in Engineering Practice')} set the rule: separate evidence from hypotheses and stop the impact first. With good logs, the evidence is a query away. When errors jump right after a change, undo the change (roll back the deploy, or flip the flag back), then investigate calmly. Measure the incident from when impact **started**: time to detect, time to mitigate, time to resolve. Write a blameless postmortem: what happened, why the system allowed it, what changes prevent it.

### Worked example: which deploy?

\`\`\`text
v40 09:00   5xx 0.3% → 0.3%
v41 11:30   5xx 0.3% → 0.4%
v42 14:00   5xx 0.4% → 6.1%
\`\`\`

v42 is the suspect, and grouping the error lines by \`version\` confirms it: 97% come from v42 instances. Roll back to v41 first; read the v42 diff after errors recover. Count only **5xx** as errors here: a crawler's burst of 404s says nothing about the release.

### Common mistakes

- Free-text logs that cannot be grouped or filtered.
- Debugging the new version live while users keep failing.
- Blaming the most recent deploy when the change was a flag flip.

## Now do it for real

${step('ops-endpoints', 'Structured logs, a health check and graceful shutdown')} puts this module on a real server: a JSON-line logger with levels, \`/healthz\` that answers 503 when the database is closed, request logs, and a SIGTERM that finishes an in-flight request before exiting 0 (a stuck one is cut after \`SHUTDOWN_TIMEOUT_MS\` with exit 1). Rollout strategies and feature flags are not part of the project; this module is where you practise them.
`, [
  retrieve('express-api/middleware-and-routing/structured-request-logs', quiz({
    slug: 'quiz-follow-one-request',
    prompt: 'A user reports one slow page load. Your services write JSON log lines. Which field lets you find every line, in every service, that belongs to that one request?',
    options: [
      'The `requestId` passed along to each downstream call',
      'The `level` field, filtered to `error` and `warn`',
      'The `ms` duration, sorted from slowest to fastest',
      'The `path` field, matched against the page URL',
    ],
    answer: 0,
    hints: ['Which value is unique per request and travels with it?'],
    explanation: 'A request id generated at the edge and forwarded on every call ties one request\'s lines together across services. Level, duration and path describe many requests at once; they help you find a candidate, and the id lets you follow it.',
    skills: ['observability'],
  })),
  retrieve('engineering-practice/practice/evidence-before-hypothesis', carry('ops:flags-ops/logs-incidents', 'quiz-mitigate-first')),
  carry('ops:flags-ops/logs-incidents', 'card-incident-times'),
  reoption(carry('ops:flags-ops/logs-incidents', 'worked-bad-deploy'), {
    1: ['Errors grouped by version: are they almost all from v42 instances?', 'Re-reading the changelogs of v40 and v41 for changes that could fail late', 'Checking disk space on the CI runners'],
  }),
  carry('ops:flags-ops/logs-incidents', 'spot-4xx-errors'),
  carry('ops:flags-ops/logs-incidents', 'parsons-rollback-decision'),
  carry('ops:practice-lab/matching', 'match-incident-terms'),
  carry('ops:flags-ops/logs-incidents', 'postmortem-v42'),
  core(withCases(carry('ops:flags-ops/logs-incidents', 'deploy-impact', { skills: ['observability', 'deployment'] }), 'deployImpact', [
    // The after window ends before deployAt + windowMs.
    { args: [[{ at: 100, status: 500 }, { at: 150, status: 200 }, { at: 200, status: 500 }], 100, 100], expect: { before: { requests: 0, errors: 0 }, after: { requests: 2, errors: 1 }, verdict: 'ok' } },
    // Exactly twice the old rate is not a regression.
    { args: [[{"at":0,"status":200},{"at":10,"status":200},{"at":20,"status":200},{"at":30,"status":500},{"at":40,"status":200},{"at":50,"status":200},{"at":60,"status":200},{"at":70,"status":200},{"at":80,"status":200},{"at":90,"status":200},{"at":100,"status":503},{"at":104,"status":200},{"at":108,"status":200},{"at":112,"status":200},{"at":116,"status":200},{"at":120,"status":503},{"at":124,"status":200},{"at":128,"status":200},{"at":132,"status":200},{"at":136,"status":200},{"at":140,"status":503},{"at":144,"status":200},{"at":148,"status":200},{"at":152,"status":200},{"at":156,"status":200},{"at":160,"status":503},{"at":164,"status":200},{"at":168,"status":200},{"at":172,"status":200},{"at":176,"status":200},{"at":180,"status":503},{"at":184,"status":200},{"at":188,"status":200},{"at":192,"status":200},{"at":196,"status":200}], 100, 100], expect: { before: { requests: 10, errors: 1 }, after: { requests: 25, errors: 5 }, verdict: 'ok' } },
  ])),
  carry('ops:flags-ops/logs-incidents', 'error-rate-by-version', { skills: ['observability'] }),
  core(branchEx({
    slug: 'branch-slow-after-deploy',
    title: 'Slow after a deploy?',
    prompt: 'You are on call. At 14:06 an alert fires: p95 latency of `GET /notes` jumped from 120 ms to 2.4 s. Version v2.5.0 was deployed at 14:02. Every service writes JSON log lines with `requestId`, `version` and the flag state. Work the incident one move at a time.',
    steps: [
      {
        text: 'The dashboard shows the jump starting around 14:04. Errors are flat; only latency moved.',
        question: 'What is your first move?',
        options: [
          { text: 'Query the `/notes` log lines since 13:45, grouped by `version`', correct: true, result: 'Slow lines come from v2.5.0 **and** v2.4.1 instances that are still running. The deploy marker is at 14:02, but the slowdown hits both versions.' },
          { text: 'Roll back v2.5.0 straight away', result: 'The rollback finishes at 14:15. p95 is still 2.4 s on v2.4.1: the deploy was not the cause, and nine minutes went by.' },
          { text: 'Restart every instance to clear whatever is stuck', result: 'Latency dips for a minute while caches are cold and traffic is low, then climbs back. Nothing was learned.' },
          { text: 'Add more logging to v2.5.0 and redeploy it', result: 'A deploy takes ten minutes, users keep waiting, and the problem is not in v2.5.0 anyway.' },
        ],
      },
      {
        text: 'Both versions are slow, so the cause is shared: a dependency or a runtime change.',
        question: 'How do you find where the time goes?',
        options: [
          { text: 'Follow one slow request\'s `requestId` through every service\'s lines', correct: true, result: 'The trail shows the API waiting 2.3 s on the search service, and that line carries `flags: { fuzzySearch: true }`. Fast requests have `fuzzySearch: false`.' },
          { text: 'Read the v2.5.0 diff for anything that touches `/notes`', result: 'The diff does not touch search or `/notes`, and the old version is slow too.' },
          { text: 'Add instances, since the service is probably overloaded', result: 'CPU is at 30% and each slow request is slow on its own; more instances change nothing.' },
        ],
      },
      {
        text: 'The flag audit log: `fuzzySearch` was raised from 10% to 100% at 14:04.',
        question: 'What is the mitigation?',
        options: [
          { text: 'Set `fuzzySearch` back to 10% (or 0%)', correct: true, result: 'Within a minute p95 is back at 130 ms. Mitigated at 14:11, seven minutes after impact started.' },
          { text: 'Roll back v2.5.0, since it is the most recent deploy', result: 'The flag lives outside the artifact. A rollback leaves it at 100%, and latency stays at 2.4 s.' },
          { text: 'Write a faster fuzzy query and hotfix it', result: 'That is the real fix, but it takes an hour while every user waits. Mitigate first.' },
        ],
      },
    ],
    resolution: 'The cause was a flag flip, not the deploy that happened to land two minutes earlier. Postmortem actions: raise flags in steps with an automatic latency check between them, keep the flag state on every log line (it is what cracked this case), and load-test the fuzzy query at full traffic before the next attempt.',
    hints: ['Before blaming the newest deploy, check whether only the new version is affected.'],
    explanation: 'Version, request id and flag state on every log line turn an incident into three queries: which versions, where the time goes, what changed. The first change in time is not always the cause.',
    skills: ['observability', 'debugging'],
  })),
  explainBack({
    slug: 'explain-logs-for-incidents',
    title: 'Explain: logs that tie incidents to changes',
    prompt: 'In 2–3 sentences, explain which fields operational log lines need so an incident can be tied to a change, and what the on-call engineer does first when errors jump right after one.',
    solution: 'Each JSON line should carry a level, a request id passed to downstream calls, the running version with a deploy marker when it starts, and the flag state, so errors can be grouped by version, lined up with deploys or flips, and followed across services. When errors jump after a change, undo it first, then investigate.',
    rubric: [
      { id: 'fields', label: 'Names request id, version/deploy marker and level (flag state is a plus).' },
      { id: 'why', label: 'Explains why: free-text logs cannot be grouped, filtered or followed across services.' },
      { id: 'mitigate-first', label: 'Says to mitigate first (roll back or flip the flag back), then investigate.' },
    ],
    hints: ['What would you group by to see whether only the new version fails?'],
    explanation: 'Free-text logs cannot be queried at 3 a.m. A handful of consistent fields turns most incidents into a few queries and one undo.',
    skills: ['observability'],
  }),
]);

export default module_('deploys-ops', 'Health, Rollouts, Flags and Incidents', [healthChecks, gracefulShutdown, rollouts, featureFlags, logsIncidents]);
