import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_ops.mjs';

const M = 'ci-pipelines';

const TOPO = code`
  function topoOrder(jobs) {
    const done = new Set();
    const order = [];
    while (order.length < jobs.length) {
      const next = jobs.find((j) => !done.has(j.name) && j.needs.every((n) => done.has(n)));
      if (!next) return null;
      done.add(next.name);
      order.push(next.name);
    }
    return order;
  }
`;

const EXPAND = code`
  function expandMatrix(matrix, exclude = [], include = []) {
    let combos = [{}];
    for (const [key, values] of Object.entries(matrix)) {
      combos = combos.flatMap((c) => values.map((v) => ({ ...c, [key]: v })));
    }
    combos = combos.filter((c) => !exclude.some((ex) => Object.entries(ex).every(([k, v]) => c[k] === v)));
    return [...combos, ...include.map((i) => ({ ...i }))];
  }
`;

// ---------- Lesson 1: pipelines as dependency graphs ----------

const dag = lesson('pipeline-dag', 'Pipelines as dependency graphs', `
## Jobs and needs

A CI pipeline is a set of **jobs**: lint, unit tests, build an image, run integration tests, deploy to staging. Some jobs depend on others; you cannot deploy an image before it is built. Most CI systems let each job declare \`needs\` (GitHub Actions, GitLab) or \`depends_on\`. Jobs plus needs form a **directed acyclic graph** (DAG): arrows from each job to the jobs that wait for it, and no cycles, because a cycle would mean nothing in it could ever start.

Thinking in graphs answers practical questions:

- **Order**: a *topological order* lists every job after the jobs it needs.
- **Parallelism**: jobs with no path between them can run at the same time on different runners.
- **Wall time**: with enough runners, the pipeline takes as long as its **critical path**, the chain of dependent jobs with the largest total duration. Speeding up anything off that path does not make the pipeline faster.
- **Failure**: when a job fails, the jobs that need it are skipped, unless they are marked to run anyway (cleanup, notifications).

### Worked example: a topological order

\`\`\`js
function topoOrder(jobs) {
  const done = new Set();
  const order = [];
  while (order.length < jobs.length) {
    const next = jobs.find((j) => !done.has(j.name) && j.needs.every((n) => done.has(n)));
    if (!next) return null;        // nothing is ready: there is a cycle
    done.add(next.name);
    order.push(next.name);
  }
  return order;
}
\`\`\`

Each round picks the first job, in the order they were written, whose needs are all done. With \`deploy\` (needs build and test), \`test\` (needs build), \`build\`, and \`lint\`, the rounds pick \`build\`, then \`test\`, then \`deploy\`, then \`lint\`. If a round finds nothing ready while jobs remain, they must be waiting on each other: a cycle. All code in this lesson simulates pipelines as plain data with durations in minutes; nothing runs on a real CI service.

### Common mistakes

- Adding \`needs\` "just in case", which serializes jobs that could run in parallel and lengthens the critical path.
- Optimizing a slow job that is not on the critical path.
- Forgetting that a skipped job is not a successful job. Downstream jobs that require success must be skipped too.
`, [
  quiz({
    slug: 'quiz-pipeline-wall-time',
    prompt: 'Jobs: `lint` (1 min), `test` (5 min), `build` (3 min, needs lint), `deploy` (2 min, needs test and build). With enough runners for everything to run in parallel, how long does the pipeline take?',
    options: ['7 minutes', '11 minutes', '5 minutes', '6 minutes'],
    answer: 0,
    hints: ['When can deploy start?', 'lint then build finishes at 4; test finishes at 5.'],
    explanation: '`deploy` waits for both `test` (done at 5) and `build` (done at 1 + 3 = 4), so it starts at 5 and ends at 7. The critical path is test then deploy. Making `build` faster would not change the total at all.',
  }),
  flashcard({
    slug: 'card-pipeline-cycle',
    front: 'Why must a CI pipeline\'s `needs` graph have no cycles?',
    back: 'A job starts only after all the jobs it needs finish. In a cycle every job waits on another job in the cycle, so none of them can ever start.',
    explanation: 'CI systems reject cyclic pipelines up front for this reason. A topological sort that cannot make progress detects the cycle.',
  }),
  stepsEx({
    slug: 'worked-topo-order',
    title: 'Ordering jobs by their needs',
    prompt: 'Apply the "first ready job in written order" rule to a small pipeline.',
    steps: [
      { text: 'Jobs in written order: `e2e` (needs deploy-preview), `deploy-preview` (needs build), `build` (needs lint), `lint`, `unit`. Nothing is done yet.',
        question: 'Which job is picked first?', options: ['lint', 'e2e', 'unit'], answer: 0 },
      { text: 'Scanning in order: `e2e`, `deploy-preview`, and `build` all have unfinished needs. `lint` needs nothing, so it is picked. Done: {lint}.',
        question: 'Which job is picked second?', options: ['build', 'unit', 'deploy-preview'], answer: 0 },
      { text: 'Scanning again from the top: `e2e` and `deploy-preview` still wait, but `build` now has all its needs done, and it comes before `unit` in written order. Done: {lint, build}.',
        question: 'What is the full order?', options: ['lint, build, deploy-preview, e2e, unit', 'lint, unit, build, deploy-preview, e2e', 'unit, lint, build, deploy-preview, e2e'], answer: 0 },
      { text: 'Next `deploy-preview` becomes ready (it is scanned before `unit`), then `e2e`, and finally `unit`. Order: lint, build, deploy-preview, e2e, unit. Every job appears after everything it needs. A real runner would start `unit` right away in parallel; the order is only about dependencies.' },
    ],
    hints: ['Rescan from the top of the list every round.'],
    explanation: 'A deterministic tie-break (written order) makes the result reproducible, which matters for tests and for logs people compare. Any order where needs come first is valid; the rule just picks one.',
  }),
  fnEx({
    slug: 'validate-pipeline',
    title: 'Validate a pipeline definition',
    difficulty: 1,
    prompt:
      'Export `validatePipeline(jobs)` for jobs shaped `{ name, needs }`. Return a sorted list of error strings:\n\n' +
      '- `"duplicate job: <name>"` once for each name used more than once,\n' +
      '- `"<job> needs itself"` for a self-dependency,\n' +
      '- `"<job> needs unknown job <need>"` for a need that names no job.\n\n' +
      'Return `[]` for a valid definition.',
    fn: 'validatePipeline',
    cases: [
      { args: [[{ name: 'lint', needs: [] }, { name: 'build', needs: ['lint'] }, { name: 'deploy', needs: ['build', 'tests'] }]], expect: ['deploy needs unknown job tests'] },
      { args: [[{ name: 'a', needs: ['a'] }, { name: 'b', needs: [] }, { name: 'b', needs: [] }, { name: 'b', needs: ['zz'] }]], expect: ['a needs itself', 'b needs unknown job zz', 'duplicate job: b'] },
      { args: [[{ name: 'lint', needs: [] }, { name: 'test', needs: ['lint'] }]], expect: [] },
    ],
    starter: S('validatePipeline(jobs)'),
    solution: code`
      export function validatePipeline(jobs) {
        const errors = [];
        const counts = {};
        for (const j of jobs) counts[j.name] = (counts[j.name] ?? 0) + 1;
        for (const [name, n] of Object.entries(counts)) if (n > 1) errors.push('duplicate job: ' + name);
        for (const j of jobs) {
          for (const need of j.needs) {
            if (need === j.name) errors.push(j.name + ' needs itself');
            else if (!(need in counts)) errors.push(j.name + ' needs unknown job ' + need);
          }
        }
        return errors.sort();
      }
    `,
    hints: ['Count names first; that also gives you a set of known names.', 'Check the self-dependency before the unknown-job case.'],
    explanation: 'Catching typos in `needs` before anything runs saves a full pipeline cycle. Real CI systems do the same validation when you push a config change.',
    skills: ['deployment'],
  }),
  fnEx({
    slug: 'topo-order',
    title: 'Topological order with a cycle check',
    prompt:
      'Export `topoOrder(jobs)`. Repeatedly pick the **first job in input order** that is not done and whose `needs` are all done, until every job is placed. Return the list of names. If no job is ready while some remain (a cycle), return `null`.',
    fn: 'topoOrder',
    cases: [
      { args: [[{ name: 'deploy', needs: ['build', 'test'] }, { name: 'test', needs: ['build'] }, { name: 'build', needs: [] }, { name: 'lint', needs: [] }]], expect: ['build', 'test', 'deploy', 'lint'] },
      { args: [[{ name: 'lint', needs: [] }, { name: 'unit', needs: [] }]], expect: ['lint', 'unit'] },
      { args: [[{ name: 'a', needs: ['c'] }, { name: 'b', needs: ['a'] }, { name: 'c', needs: ['b'] }, { name: 'd', needs: [] }]], expect: null },
      { args: [[]], expect: [] },
    ],
    starter: S('topoOrder(jobs)'),
    solution: TOPO.replace('function topoOrder', 'export function topoOrder'),
    hints: ['Keep a `Set` of finished names.', '`jobs.find(...)` scans in input order and returns the first match.'],
    explanation: 'This is a simple form of Kahn\'s algorithm with a deterministic tie-break. When a round finds nothing ready, the remaining jobs must depend on each other, which is exactly a cycle.',
  }),
  fnEx({
    slug: 'pipeline-stages',
    title: 'Group jobs into stages',
    prompt:
      'Export `pipelineStages(jobs)` for a valid DAG. A job\'s level is 0 if it needs nothing, otherwise 1 + the **largest** level among its needs. Return an array of stages, where stage `i` lists the names at level `i` in input order.',
    fn: 'pipelineStages',
    cases: [
      { args: [[{ name: 'lint', needs: [] }, { name: 'test', needs: ['lint'] }, { name: 'build', needs: [] }, { name: 'deploy', needs: ['test', 'build'] }]], expect: [['lint', 'build'], ['test'], ['deploy']] },
      { args: [[{ name: 'e2e', needs: ['deploy'] }, { name: 'deploy', needs: ['build'] }, { name: 'build', needs: [] }, { name: 'notify', needs: ['build'] }]], expect: [['build'], ['deploy', 'notify'], ['e2e']] },
      { args: [[{ name: 'only', needs: [] }]], expect: [['only']] },
    ],
    starter: S('pipelineStages(jobs)'),
    solution: code`
      export function pipelineStages(jobs) {
        const byName = Object.fromEntries(jobs.map((j) => [j.name, j]));
        const memo = {};
        const level = (name) => {
          if (memo[name] === undefined) {
            const needs = byName[name].needs;
            memo[name] = needs.length === 0 ? 0 : 1 + Math.max(...needs.map(level));
          }
          return memo[name];
        };
        const stages = [];
        for (const j of jobs) {
          const l = level(j.name);
          while (stages.length <= l) stages.push([]);
          stages[l].push(j.name);
        }
        return stages;
      }
    `,
    hints: ['Compute levels recursively with memoization.', 'A job must come after its slowest-to-reach need, hence the maximum.'],
    explanation: 'Stages show what can run together: everything in a stage depends only on earlier stages. Older CI systems made you write stages by hand; with `needs`, they fall out of the graph.',
    skills: ['deployment', 'memoization'],
  }),
  spotEx({
    slug: 'spot-stage-level',
    title: 'Deploy lands in the wrong stage',
    prompt: '`deploy` needs `lint` (level 0) and `integration` (level 2). The stage view shows `deploy` in stage 1, running at the same time as jobs it should wait for. Click the line that causes it.',
    code: code`
      function level(job, byName) {
        if (job.needs.length === 0) return 0;
        const parents = job.needs.map((n) => level(byName[n], byName));
        return 1 + Math.min(...parents);
      }`,
    bugLines: [4],
    hints: ['A job must wait for **all** of its needs.'],
    explanation: '`Math.min` places a job right after its quickest-to-reach need, so `deploy` lands after `lint` and before `integration` finishes. A job can only start after its deepest need, so it must be `Math.max`.',
    skills: ['debugging', 'deployment'],
  }),
  fnEx({
    slug: 'critical-path',
    title: 'Find the critical path',
    prompt:
      'Export `criticalPath(jobs)` for jobs `{ name, needs, duration }` with unlimited runners. A job finishes at its duration plus the latest finish among its needs (0 if none). Return `{ duration, path }`: the latest finish time in the pipeline, and the chain of job names leading to it, from first to last.\n\n' +
      'Tie-breaks: the last job is the first in input order with the latest finish; walking back, follow the need with the latest finish, choosing the first in the `needs` list on ties.',
    fn: 'criticalPath',
    cases: [
      { args: [[{ name: 'lint', needs: [], duration: 1 }, { name: 'test', needs: [], duration: 5 }, { name: 'build', needs: ['lint'], duration: 3 }, { name: 'deploy', needs: ['test', 'build'], duration: 2 }]], expect: { duration: 7, path: ['test', 'deploy'] } },
      { args: [[{ name: 'install', needs: [], duration: 2 }, { name: 'unit', needs: ['install'], duration: 4 }, { name: 'build', needs: ['install'], duration: 4 }, { name: 'e2e', needs: ['build', 'unit'], duration: 6 }]], expect: { duration: 12, path: ['install', 'build', 'e2e'] } },
      { args: [[{ name: 'a', needs: [], duration: 3 }, { name: 'b', needs: [], duration: 3 }]], expect: { duration: 3, path: ['a'] } },
    ],
    starter: S('criticalPath(jobs)'),
    solution: code`
      export function criticalPath(jobs) {
        const byName = Object.fromEntries(jobs.map((j) => [j.name, j]));
        const memo = {};
        const finish = (name) => {
          if (memo[name] === undefined) {
            const j = byName[name];
            memo[name] = j.duration + Math.max(0, ...j.needs.map(finish));
          }
          return memo[name];
        };
        let end = jobs[0].name;
        for (const j of jobs) if (finish(j.name) > finish(end)) end = j.name;
        const path = [end];
        let cur = byName[end];
        while (cur.needs.length) {
          let best = cur.needs[0];
          for (const n of cur.needs) if (finish(n) > finish(best)) best = n;
          path.unshift(best);
          cur = byName[best];
        }
        return { duration: finish(end), path };
      }
    `,
    hints: ['Memoize each job\'s finish time.', 'Walk backwards from the last job, always following the need that finishes latest.'],
    explanation: 'Only jobs on the critical path decide the wall time. In the second case, splitting `e2e` or speeding up `build` helps; speeding up `unit` does nothing until it becomes the longer branch.',
    skills: ['deployment', 'memoization'],
  }),
  parsonsEx({
    slug: 'parsons-ready-jobs',
    title: 'Which jobs can start now?',
    prompt: 'Arrange the lines into `readyJobs(jobs, done, running)`: return the names of jobs that are not done, not running, and have every need in `done` (both are Sets).',
    lines: [
      'function readyJobs(jobs, done, running) {',
      '  return jobs',
      '    .filter((j) => !done.has(j.name) && !running.has(j.name))',
      '    .filter((j) => j.needs.every((n) => done.has(n)))',
      '    .map((j) => j.name);',
      '}',
    ],
    distractors: ['    .filter((j) => j.needs.some((n) => done.has(n)))'],
    hints: ['A job needs **all** of its needs finished.', 'Map to names last, after the filters that look at whole jobs.'],
    explanation: 'The first filter drops jobs already handled, the second keeps only jobs whose needs are all finished, and the map produces names. `some` (the distractor) would start a deploy as soon as one of its needs finished.',
    skills: ['deployment', 'data-transformation'],
  }),
  matchEx({
    slug: 'match-pipeline-terms',
    prompt: 'Match each CI term with its meaning.',
    pairs: [
      ['`needs`', 'Jobs that must finish before this one starts'],
      ['Runner', 'A machine or container that executes one job at a time'],
      ['Critical path', 'The longest chain of dependent jobs; it sets the wall time'],
      ['`allow_failure`', 'A failed result that does not fail the pipeline'],
      ['Fan-in', 'A job that waits for several parallel jobs'],
      ['Job artifact', 'Files one job produces and a later job downloads'],
    ],
    hints: ['Think about which item is a property of the whole graph.'],
    explanation: 'These terms describe the same graph from different angles: edges (`needs`), resources (runners), timing (critical path), and failure policy (`allow_failure`).',
  }),
  codeEx({
    slug: 'schedule-runners',
    title: 'Schedule jobs on limited runners',
    prompt:
      'Export `schedulePipeline(jobs, runners)` for jobs `{ name, needs, duration }`. Simulate time starting at 0:\n\n' +
      '1. Start every ready job (needs all finished, not started) in **input order** while fewer than `runners` jobs are running.\n' +
      '2. Advance time to the earliest finish among running jobs and mark every job finishing then as done.\n' +
      '3. Repeat until all jobs finish.\n\n' +
      'Return `{ starts, finishAt }`, where `starts` maps names to start times and `finishAt` is when the last job ends. If nothing is running and nothing can start, throw an `Error` (a cycle). `runners` may be `Infinity`.',
    starter: S('schedulePipeline(jobs, runners)'),
    solution: code`
      export function schedulePipeline(jobs, runners) {
        let time = 0;
        const starts = {};
        const done = new Set();
        let running = [];
        while (done.size < jobs.length) {
          for (const j of jobs) {
            if (running.length >= runners) break;
            if (j.name in starts) continue;
            if (!j.needs.every((n) => done.has(n))) continue;
            starts[j.name] = time;
            running.push({ name: j.name, end: time + j.duration });
          }
          if (running.length === 0) throw new Error('pipeline is stuck: cycle');
          time = Math.min(...running.map((r) => r.end));
          for (const r of running) if (r.end === time) done.add(r.name);
          running = running.filter((r) => r.end !== time);
        }
        return { starts, finishAt: time };
      }
    `,
    tests: [
      t('unlimited runners follow the critical path', `${has('schedulePipeline')}
        const jobs = [{ name: 'lint', needs: [], duration: 1 }, { name: 'test', needs: [], duration: 5 }, { name: 'build', needs: ['lint'], duration: 3 }, { name: 'deploy', needs: ['test', 'build'], duration: 2 }];
        assert.deepStrictEqual(mod.schedulePipeline(jobs, Infinity), { starts: { lint: 0, test: 0, build: 1, deploy: 5 }, finishAt: 7 });`),
      t('one runner runs jobs back to back in ready order', `${has('schedulePipeline')}
        const jobs = [{ name: 'lint', needs: [], duration: 1 }, { name: 'test', needs: [], duration: 5 }, { name: 'build', needs: ['lint'], duration: 3 }, { name: 'deploy', needs: ['test', 'build'], duration: 2 }];
        assert.deepStrictEqual(mod.schedulePipeline(jobs, 1), { starts: { lint: 0, test: 1, build: 6, deploy: 9 }, finishAt: 11 });`),
      t('two runners and zero-length jobs', `${has('schedulePipeline')}
        const jobs = [{ name: 'a', needs: [], duration: 4 }, { name: 'b', needs: [], duration: 2 }, { name: 'c', needs: [], duration: 2 }, { name: 'gate', needs: ['b'], duration: 0 }, { name: 'd', needs: ['gate', 'c'], duration: 1 }];
        assert.deepStrictEqual(mod.schedulePipeline(jobs, 2), { starts: { a: 0, b: 0, c: 2, gate: 4, d: 4 }, finishAt: 5 });
        assert.throws(() => mod.schedulePipeline([{ name: 'x', needs: ['y'], duration: 1 }, { name: 'y', needs: ['x'], duration: 1 }], 2));`),
    ],
    hints: ['Keep a list of running jobs with their end times.', 'After advancing time, remove every job that ends at that moment before starting new ones.', 'A zero-duration job finishes at the same time it starts, so the loop handles it on the next pass.'],
    explanation: 'With one runner, the pipeline takes the sum of all durations; with unlimited runners, it takes the critical path. Real pipelines sit in between, and this kind of simulation shows whether buying more runners would actually help.',
    skills: ['deployment'],
  }),
  codeEx({
    slug: 'run-pipeline',
    title: 'Challenge: failures, skips, and cleanup jobs',
    difficulty: 3,
    prompt:
      'Export `runPipeline(jobs, outcomes)`. Jobs are `{ name, needs, allowFailure?, when? }` with `when` one of `"on_success"` (default), `"always"`, or `"on_failure"`. `outcomes[name]` is `"success"` or `"failed"`: what the job produces **if it runs** (missing means `"success"`).\n\n' +
      'Process jobs in topological order (first ready job in input order; throw an `Error` on a cycle). A need is **ok** if its status is `"success"`, or `"failed"` with `allowFailure` on that need. Then:\n\n' +
      '- `on_success` runs only if every need is ok.\n' +
      '- `always` runs regardless.\n' +
      '- `on_failure` runs only if at least one need is not ok.\n\n' +
      'A job that runs gets its outcome; one that does not run is `"skipped"`. Return `{ statuses, result }`, where `result` is `"failed"` if any job without `allowFailure` failed, else `"success"`.',
    starter: S('runPipeline(jobs, outcomes)'),
    solution: TOPO + '\n\n' + code`
      export function runPipeline(jobs, outcomes) {
        const order = topoOrder(jobs);
        if (!order) throw new Error('cycle in pipeline');
        const byName = Object.fromEntries(jobs.map((j) => [j.name, j]));
        const statuses = {};
        for (const name of order) {
          const job = byName[name];
          const ok = job.needs.every((n) => statuses[n] === 'success' || (statuses[n] === 'failed' && byName[n].allowFailure));
          const when = job.when ?? 'on_success';
          const runs = when === 'always' || (when === 'on_success' && ok) || (when === 'on_failure' && !ok);
          statuses[name] = runs ? outcomes[name] ?? 'success' : 'skipped';
        }
        const result = jobs.some((j) => statuses[j.name] === 'failed' && !j.allowFailure) ? 'failed' : 'success';
        return { statuses, result };
      }
    `,
    tests: [
      t('a failure skips downstream jobs but not cleanup', `${has('runPipeline')}
        const jobs = [
          { name: 'build', needs: [] },
          { name: 'test', needs: ['build'] },
          { name: 'deploy', needs: ['test'] },
          { name: 'smoke', needs: ['deploy'] },
          { name: 'cleanup', needs: ['test'], when: 'always' },
          { name: 'page-oncall', needs: ['test'], when: 'on_failure' },
        ];
        assert.deepStrictEqual(mod.runPipeline(jobs, { test: 'failed' }), {
          statuses: { build: 'success', test: 'failed', deploy: 'skipped', smoke: 'skipped', cleanup: 'success', 'page-oncall': 'success' },
          result: 'failed',
        });
        const green = mod.runPipeline(jobs, {});
        assert.equal(green.result, 'success');
        assert.equal(green.statuses['page-oncall'], 'skipped');
        assert.equal(green.statuses.cleanup, 'success');`),
      t('allowFailure needs still count as ok', `${has('runPipeline')}
        const jobs = [
          { name: 'audit', needs: [], allowFailure: true },
          { name: 'unit', needs: [] },
          { name: 'release', needs: ['audit', 'unit'] },
        ];
        assert.deepStrictEqual(mod.runPipeline(jobs, { audit: 'failed' }), { statuses: { audit: 'failed', unit: 'success', release: 'success' }, result: 'success' });`),
      t('a skipped need is not ok, and cycles throw', `${has('runPipeline')}
        const jobs = [
          { name: 'a', needs: [] },
          { name: 'b', needs: ['a'] },
          { name: 'c', needs: ['b'], when: 'on_failure' },
          { name: 'd', needs: ['c'] },
        ];
        assert.deepStrictEqual(mod.runPipeline(jobs, { a: 'failed' }).statuses, { a: 'failed', b: 'skipped', c: 'success', d: 'success' });
        assert.deepStrictEqual(mod.runPipeline(jobs, {}).statuses, { a: 'success', b: 'success', c: 'skipped', d: 'skipped' });
        assert.throws(() => mod.runPipeline([{ name: 'x', needs: ['x'] }], {}));`),
    ],
    hints: ['Reuse your topological order, then decide each job\'s status from its needs\' statuses.', 'Write the "is this need ok?" rule once and use it for both `on_success` and `on_failure`.'],
    explanation: 'Skips propagate because a skipped job did not produce what its dependents need. `always` jobs exist for cleanup that must happen no matter what (tear down a preview environment), and `on_failure` jobs handle alerting. `allowFailure` lets informational checks like a dependency audit report problems without blocking a release.',
  }),
  fnEx({
    slug: 'retry-plan',
    title: 'What does "retry failed jobs" rerun?',
    reviewOf: ref(M, 'pipeline-dag', 'run-pipeline'),
    prompt:
      'Export `retryPlan(jobs, statuses)`. Retrying a pipeline reruns every job whose status is `"failed"`, plus every job that (directly or indirectly) needs one of them. Return those names in topological order (first ready job in input order, considering **all** jobs).',
    fn: 'retryPlan',
    cases: [
      { args: [[{ name: 'build', needs: [] }, { name: 'test', needs: ['build'] }, { name: 'deploy', needs: ['test'] }, { name: 'lint', needs: [] }, { name: 'docs', needs: ['build'] }], { build: 'success', test: 'failed', deploy: 'skipped', lint: 'success', docs: 'success' }], expect: ['test', 'deploy'] },
      { args: [[{ name: 'e2e', needs: ['deploy'] }, { name: 'deploy', needs: ['build'] }, { name: 'build', needs: [] }, { name: 'lint', needs: [] }], { e2e: 'skipped', deploy: 'skipped', build: 'failed', lint: 'failed' }], expect: ['build', 'deploy', 'e2e', 'lint'] },
      { args: [[{ name: 'a', needs: [] }], { a: 'success' }], expect: [] },
    ],
    starter: S('retryPlan(jobs, statuses)'),
    solution: TOPO + '\n\n' + code`
      export function retryPlan(jobs, statuses) {
        const rerun = new Set(jobs.filter((j) => statuses[j.name] === 'failed').map((j) => j.name));
        let grew = true;
        while (grew) {
          grew = false;
          for (const j of jobs) {
            if (!rerun.has(j.name) && j.needs.some((n) => rerun.has(n))) {
              rerun.add(j.name);
              grew = true;
            }
          }
        }
        return topoOrder(jobs).filter((name) => rerun.has(name));
      }
    `,
    hints: ['Start with the failed jobs, then keep adding jobs that need something already in the set until nothing changes.', 'Filter a full topological order down to the selected names.'],
    explanation: 'Retrying only failed jobs and their dependents reuses everything that already succeeded, which keeps retries cheap. It also shows why job outputs should be stored as artifacts: the retried `deploy` needs the build from the earlier attempt.',
    skills: ['deployment'],
  }),
]);

// ---------- Lesson 2: fast, trustworthy pipelines ----------

const practices = lesson('pipeline-practices', 'Fast, trustworthy pipelines', `
## Speed and trust

A pipeline is only useful if people wait for it and believe it. Slow pipelines get skipped; flaky ones get ignored. A few techniques address both:

- **Dependency caches.** Restoring \`node_modules\` or the npm cache saves minutes. The cache **key** must change exactly when the dependencies change, so it is built from a hash of the lockfile (plus OS and runtime major version). A **restore key** prefix allows falling back to the newest cache for the same OS and runtime when there is no exact match.
- **Path filters.** In a monorepo, a docs-only change should not run the API's integration tests. Jobs declare which paths they care about.
- **Matrix builds.** One job definition expands into a combination per Node version and OS, with explicit excludes for combinations you do not support.
- **Branch rules.** Pull requests run checks and a preview; pushes to \`main\` deploy to staging; version tags deploy to production.
- **Flaky test handling.** A test that both passes and fails on the same commit is flaky. Track it, quarantine it, and fix it; do not rerun until green.

### Worked example: expanding a matrix

\`\`\`js
function expandMatrix(matrix, exclude = []) {
  let combos = [{}];
  for (const [key, values] of Object.entries(matrix)) {
    combos = combos.flatMap((c) => values.map((v) => ({ ...c, [key]: v })));
  }
  return combos.filter((c) => !exclude.some((ex) => Object.entries(ex).every(([k, v]) => c[k] === v)));
}
\`\`\`

Start with one empty combination. For each key, every existing combination is copied once per value, so \`{ node: [20, 22], os: ['linux', 'windows'] }\` gives four combinations, with the first key changing slowest. An exclude entry is a partial combination: \`{ os: 'windows', node: 20 }\` removes any combination matching all of its fields.

### Common mistakes

- Cache keys built from \`package.json\` instead of the lockfile, so transitive updates restore stale dependencies.
- Path filters that skip a job other jobs \`need\`, leaving the pipeline unable to run them.
- Rerunning flaky tests until they pass, which hides real race conditions.
- Deploying from any branch because the rule was written as "not a pull request".
`, [
  quiz({
    slug: 'quiz-flaky-test',
    prompt: 'A test on `main` fails about 1 run in 20 with no code change. What is the best response?',
    options: [
      'Quarantine it (run it but do not block on it), open a ticket, and fix the underlying race',
      'Add an automatic retry so the pipeline goes green',
      'Delete the test because it is unreliable',
      'Ignore it; one failure in 20 is acceptable',
    ],
    answer: 0,
    hints: ['Which option keeps the signal while unblocking the team?'],
    explanation: 'Quarantining keeps the pipeline trustworthy without losing the test, and the ticket makes sure the cause gets fixed. Flakiness often points at real timing bugs that users will also hit. Silent retries hide that signal.',
    skills: ['testing'],
  }),
  outputEx({
    slug: 'output-matrix-exclude',
    prompt: 'Predict what this matrix expansion prints.',
    code: code`
      const matrix = { node: [20, 22], os: ['linux', 'windows', 'mac'] };
      let combos = [{}];
      for (const [key, values] of Object.entries(matrix)) {
        combos = combos.flatMap((c) => values.map((v) => ({ ...c, [key]: v })));
      }
      combos = combos.filter((c) => !(c.os === 'windows' && c.node === 20));
      console.log(combos.length);
      console.log(combos.map((c) => c.os + '/' + c.node).join(' '));
    `,
    hints: ['2 × 3 combinations, minus the excluded one.', 'The first key (node) changes slowest.'],
    explanation: 'Six combinations are generated with `node` as the outer loop, and the filter removes `windows/20`, leaving five. A matrix is a compact way to say "every combination of these values, except these".',
  }),
  flashcard({
    slug: 'card-cache-key-lockfile',
    front: 'Why should a dependency cache key include a hash of the lockfile rather than `package.json`?',
    back: 'The lockfile records every exact version, including transitive ones. A transitive update changes only the lockfile, so a `package.json`-based key would keep restoring stale dependencies.',
    explanation: 'A cache key should change exactly when the cached content would change.',
    skills: ['caching'],
  }),
  stepsEx({
    slug: 'worked-path-filters',
    title: 'Path filters in a monorepo',
    prompt: 'Decide which jobs run for a change in a repository with `api/`, `web/`, and `docs/`.',
    steps: [
      { text: 'Jobs: `api-test` (paths `api/`, `shared/`), `web-test` (paths `web/`, `shared/`), `docs-build` (paths `docs/`), `deploy-api` (needs api-test, paths `api/`), `lint` (no paths: always runs). The change touches `docs/intro.md` only.',
        question: 'Which jobs run?', options: ['lint and docs-build', 'Every job', 'Only docs-build and deploy'], answer: 0 },
      { text: '`docs-build` matches `docs/`. `lint` has no filter, so it always runs. Nothing else matches. Next change: `shared/format.js`.',
        question: 'Which jobs run now?', options: ['lint, api-test, web-test', 'lint and shared-test', 'lint, api-test, web-test, deploy-api'], answer: 0 },
      { text: 'Both test jobs list `shared/`, so they run with `lint`. `deploy-api` only lists `api/`, so it does not. Third change: `api/routes.js`.',
        question: 'Which jobs run for `api/routes.js`?', options: ['lint, api-test, deploy-api', 'lint and api-test only', 'Every job'], answer: 0 },
      { text: 'For `api/routes.js`, `api-test` and `deploy-api` both match, plus `lint`. The rule to watch: if a job runs, everything it `needs` must run too. A filter that skipped `api-test` while running `deploy-api` would break the pipeline, so planners either pull needs in or drop the dependent job.' },
    ],
    hints: ['Jobs without a filter always run.'],
    explanation: 'Path filters trade a little configuration for a lot of saved CI time in monorepos. The dependency rule (a job runs only with its needs) is where filters most often go wrong.',
  }),
  fnEx({
    slug: 'expand-matrix',
    title: 'Expand a build matrix',
    prompt:
      'Export `expandMatrix(matrix, exclude = [], include = [])`. Produce every combination of the matrix values with the **first key changing slowest**. Remove combinations that match every field of any `exclude` entry. Then append copies of the `include` entries at the end.',
    fn: 'expandMatrix',
    cases: [
      { args: [{ node: [20, 22], os: ['linux', 'windows'] }], expect: [{ node: 20, os: 'linux' }, { node: 20, os: 'windows' }, { node: 22, os: 'linux' }, { node: 22, os: 'windows' }] },
      { args: [{ node: [20, 22], os: ['linux', 'windows'] }, [{ os: 'windows', node: 20 }], [{ node: 23, os: 'linux', experimental: true }]], expect: [{ node: 20, os: 'linux' }, { node: 22, os: 'linux' }, { node: 22, os: 'windows' }, { node: 23, os: 'linux', experimental: true }] },
      { args: [{ db: ['sqlite', 'postgres'], shard: [1, 2] }, [{ db: 'sqlite' }]], expect: [{ db: 'postgres', shard: 1 }, { db: 'postgres', shard: 2 }] },
      { args: [{}], expect: [{}] },
    ],
    starter: S('expandMatrix(matrix, exclude = [], include = [])'),
    solution: EXPAND.replace('function expandMatrix', 'export function expandMatrix'),
    hints: ['Start from `[{}]` and use `flatMap` once per key.', 'An exclude matches when `Object.entries(ex).every(...)` agrees with the combination.'],
    explanation: 'Generating combinations from a small description keeps the config readable as the matrix grows. Excludes handle unsupported pairs, and includes add one-off jobs such as an experimental runtime.',
    skills: ['deployment', 'data-transformation'],
  }),
  codeEx({
    slug: 'cache-key',
    title: 'A dependency cache key',
    prompt:
      'Export `cacheKey({ os, nodeVersion, lockfile })`. The major version is the first number in `nodeVersion` (`"v22.16.0"` and `"22.4.1"` both give `22`). Use sha256 hex of `lockfile` from `node:crypto`. Return:\n\n' +
      '`{ key: "<os>-node<major>-<first 12 hex chars>", restoreKeys: ["<os>-node<major>-"] }`',
    starter: S('cacheKey({ os, nodeVersion, lockfile })', "import { createHash } from 'node:crypto';"),
    solution: code`
      import { createHash } from 'node:crypto';

      export function cacheKey({ os, nodeVersion, lockfile }) {
        const major = nodeVersion.replace(/^v/, '').split('.')[0];
        const prefix = os + '-node' + major + '-';
        const hash = createHash('sha256').update(lockfile).digest('hex').slice(0, 12);
        return { key: prefix + hash, restoreKeys: [prefix] };
      }
    `,
    tests: [
      t('builds the key from os, major version, and lockfile hash', `${has('cacheKey')}
        const { createHash } = await import('node:crypto');
        const h = (s) => createHash('sha256').update(s).digest('hex').slice(0, 12);
        const lock = '{"lockfileVersion":3,"packages":{"node_modules/express":{"version":"4.21.0"}}}';
        assert.deepStrictEqual(mod.cacheKey({ os: 'linux', nodeVersion: 'v22.16.0', lockfile: lock }), { key: 'linux-node22-' + h(lock), restoreKeys: ['linux-node22-'] });
        assert.deepStrictEqual(mod.cacheKey({ os: 'windows', nodeVersion: '20.11.1', lockfile: 'x' }), { key: 'windows-node20-' + h('x'), restoreKeys: ['windows-node20-'] });`),
      t('changes exactly when inputs change', `${has('cacheKey')}
        const k = (lockfile, nodeVersion = 'v22.1.0') => mod.cacheKey({ os: 'linux', nodeVersion, lockfile }).key;
        assert.equal(k('a'), k('a'));
        assert.equal(k('a', 'v22.1.0'), k('a', 'v22.9.3'), 'minor versions share a cache');
        assert.notEqual(k('a'), k('b'), 'lockfile change');
        assert.notEqual(k('a', 'v20.1.0'), k('a', 'v22.1.0'), 'major version change');`),
      t("only the major version and the lockfile matter", "const { createHash } = await import('node:crypto'); const a = mod.cacheKey({ os: 'linux', nodeVersion: 'v20.1.0', lockfile: 'x' }); assert.equal(a.key, 'linux-node20-' + createHash('sha256').update('x').digest('hex').slice(0, 12)); assert.deepStrictEqual(a.restoreKeys, ['linux-node20-']); assert.equal(mod.cacheKey({ os: 'linux', nodeVersion: '20.9.9', lockfile: 'x' }).key, a.key, 'minor and patch must not change the key'); assert.notEqual(mod.cacheKey({ os: 'linux', nodeVersion: 'v20.1.0', lockfile: 'y' }).key, a.key);"),
    ],
    hints: ['Strip a leading `v`, then split on `.`.', 'Build the prefix once and reuse it for both fields.'],
    explanation: 'Native modules compiled for one OS or Node major version break on another, so those go in the key. Minor versions are compatible, so they share a cache. The lockfile hash makes the key change exactly when dependencies do.',
    skills: ['caching', 'deployment'],
  }),
  fnEx({
    slug: 'pick-cache',
    title: 'Restore the best cache',
    prompt:
      'Export `pickCache(available, { key, restoreKeys })`. `available` lists saved caches `{ key, createdAt }`. Return the key to restore:\n\n' +
      '1. An exact match for `key`, if one exists.\n' +
      '2. Otherwise, for each prefix in `restoreKeys` in order, the **newest** (largest `createdAt`) cache whose key starts with that prefix.\n' +
      '3. Otherwise `null`.',
    fn: 'pickCache',
    cases: [
      { args: [[{ key: 'linux-node22-aaa', createdAt: 10 }, { key: 'linux-node22-bbb', createdAt: 30 }, { key: 'linux-node20-ccc', createdAt: 50 }], { key: 'linux-node22-aaa', restoreKeys: ['linux-node22-'] }], expect: 'linux-node22-aaa' },
      { args: [[{ key: 'linux-node22-aaa', createdAt: 10 }, { key: 'linux-node22-bbb', createdAt: 30 }, { key: 'linux-node20-ccc', createdAt: 50 }], { key: 'linux-node22-zzz', restoreKeys: ['linux-node22-'] }], expect: 'linux-node22-bbb' },
      { args: [[{ key: 'linux-node20-ccc', createdAt: 50 }, { key: 'linux-x', createdAt: 5 }], { key: 'linux-node22-zzz', restoreKeys: ['linux-node22-', 'linux-'] }], expect: 'linux-node20-ccc' },
      { args: [[], { key: 'k', restoreKeys: ['k'] }], expect: null },
    ],
    starter: S('pickCache(available, { key, restoreKeys })'),
    solution: code`
      export function pickCache(available, { key, restoreKeys }) {
        if (available.some((c) => c.key === key)) return key;
        for (const prefix of restoreKeys) {
          let best = null;
          for (const c of available) if (c.key.startsWith(prefix) && (!best || c.createdAt > best.createdAt)) best = c;
          if (best) return best.key;
        }
        return null;
      }
    `,
    hints: ['Check for the exact key before looking at prefixes.', 'Stop at the first prefix that finds anything.'],
    explanation: 'A near-miss cache is still valuable: restoring last week\'s `node_modules` and letting `npm ci` fix the differences is much faster than starting empty. Restore keys go from specific to general for that reason.',
    skills: ['caching'],
  }),
  fnEx({
    slug: 'jobs-for-change',
    title: 'Path filters with needs',
    prompt:
      'Export `jobsForChange(jobs, changedFiles)`. A job without `paths` always runs. A job with `paths` runs when any changed file matches any pattern: `"**"` matches everything, a pattern ending in `/` matches files under that directory, and any other pattern must equal the file path. Every job that runs also pulls in the jobs it `needs`, transitively. Return names in input order.',
    fn: 'jobsForChange',
    cases: [
      { args: [[{ name: 'lint', needs: [] }, { name: 'api-test', needs: [], paths: ['api/', 'shared/'] }, { name: 'web-test', needs: [], paths: ['web/', 'shared/'] }, { name: 'docs', needs: [], paths: ['docs/'] }], ['docs/intro.md']], expect: ['lint', 'docs'] },
      { args: [[{ name: 'lint', needs: [] }, { name: 'api-test', needs: [], paths: ['api/', 'shared/'] }, { name: 'web-test', needs: [], paths: ['web/', 'shared/'] }, { name: 'docs', needs: [], paths: ['docs/'] }], ['shared/format.js', 'README.md']], expect: ['lint', 'api-test', 'web-test'] },
      { args: [[{ name: 'build', needs: [], paths: ['src/'] }, { name: 'test', needs: ['build'], paths: ['src/'] }, { name: 'deploy', needs: ['test'], paths: ['deploy.yml'] }], ['deploy.yml']], expect: ['build', 'test', 'deploy'] },
      { args: [[{ name: 'all', needs: [], paths: ['**'] }, { name: 'none', needs: [], paths: ['nothing/'] }], ['x.js']], expect: ['all'] },
    ],
    starter: S('jobsForChange(jobs, changedFiles)'),
    solution: code`
      const matches = (pattern, file) => pattern === '**' || (pattern.endsWith('/') ? file.startsWith(pattern) : file === pattern);

      export function jobsForChange(jobs, changedFiles) {
        const byName = Object.fromEntries(jobs.map((j) => [j.name, j]));
        const run = new Set();
        const add = (name) => {
          if (run.has(name)) return;
          run.add(name);
          byName[name].needs.forEach(add);
        };
        for (const j of jobs) {
          if (!j.paths || changedFiles.some((f) => j.paths.some((p) => matches(p, f)))) add(j.name);
        }
        return jobs.filter((j) => j.name in byName && run.has(j.name)).map((j) => j.name);
      }
    `,
    hints: ['Write the pattern matcher first.', 'A recursive `add(name)` that also adds needs handles the transitive part.'],
    explanation: 'Pulling in needs keeps the pipeline runnable: a change to `deploy.yml` must still build and test before deploying. Without that rule, a filtered pipeline either fails to start or deploys something untested.',
  }),
  fnEx({
    slug: 'jobs-for-event',
    title: 'Branch and tag rules',
    difficulty: 1,
    prompt:
      'Export `jobsForEvent(event)` where `event` is `{ type, branch?, tag? }`. Every event runs `["lint", "test"]`. Then add:\n\n' +
      '- `type: "push"` to branch `main`: `"build"`, `"deploy-staging"`.\n' +
      '- `type: "tag"` whose tag looks like `v1.2.3` (a `v` and three dot-separated numbers, nothing else): `"build"`, `"deploy-prod"`.\n' +
      '- `type: "pull_request"`: `"preview"`.\n\n' +
      'Anything else adds nothing.',
    fn: 'jobsForEvent',
    cases: [
      { args: [{ type: 'push', branch: 'main' }], expect: ['lint', 'test', 'build', 'deploy-staging'] },
      { args: [{ type: 'push', branch: 'feature/login' }], expect: ['lint', 'test'] },
      { args: [{ type: 'tag', tag: 'v2.10.0' }], expect: ['lint', 'test', 'build', 'deploy-prod'] },
      { args: [{ type: 'tag', tag: 'v2.10' }], expect: ['lint', 'test'] },
      { args: [{ type: 'tag', tag: 'v2.10.0-rc.1' }], expect: ['lint', 'test'] },
      { args: [{ type: 'pull_request', branch: 'main' }], expect: ['lint', 'test', 'preview'] },
    ],
    starter: S('jobsForEvent(event)'),
    solution: code`
      export function jobsForEvent(event) {
        const jobs = ['lint', 'test'];
        if (event.type === 'push' && event.branch === 'main') jobs.push('build', 'deploy-staging');
        else if (event.type === 'tag' && /^v\\d+\\.\\d+\\.\\d+$/.test(event.tag ?? '')) jobs.push('build', 'deploy-prod');
        else if (event.type === 'pull_request') jobs.push('preview');
        return jobs;
      }
    `,
    hints: ['Anchor the tag regex at both ends with `^` and `$`.', 'A pull request targeting main is not a push to main.'],
    explanation: 'Writing deploy rules as explicit allow-lists ("push to main", "release tag") is safer than exclusions like "anything except pull requests", which would deploy every feature branch. Anchored tag patterns keep release candidates out of production.',
    skills: ['deployment', 'regex-basics'],
  }),
  fnEx({
    slug: 'flaky-tests',
    title: 'Find flaky tests',
    prompt:
      'Export `flakyTests(runs)`. Each run is `{ commit, results }` where `results` maps test names to `"pass"` or `"fail"`. A test is flaky on a commit if it both passed and failed on that commit across runs. Return `[{ name, commits }]` for every test that was flaky on at least one commit, where `commits` counts such commits. Sort by `commits` descending, then name ascending.',
    fn: 'flakyTests',
    cases: [
      { args: [[
        { commit: 'a1', results: { 'cart total': 'pass', 'login redirect': 'fail', 'search empty': 'pass' } },
        { commit: 'a1', results: { 'cart total': 'pass', 'login redirect': 'pass', 'search empty': 'pass' } },
        { commit: 'b2', results: { 'cart total': 'fail', 'login redirect': 'pass', 'search empty': 'fail' } },
        { commit: 'b2', results: { 'cart total': 'fail', 'login redirect': 'fail', 'search empty': 'pass' } },
      ]], expect: [{ name: 'login redirect', commits: 2 }, { name: 'search empty', commits: 1 }] },
      { args: [[{ commit: 'c', results: { x: 'fail' } }, { commit: 'd', results: { x: 'pass' } }]], expect: [] },
      { args: [[]], expect: [] },
    ],
    starter: S('flakyTests(runs)'),
    solution: code`
      export function flakyTests(runs) {
        const seen = {};
        for (const { commit, results } of runs) {
          for (const [name, result] of Object.entries(results)) {
            const key = name + '\\u0000' + commit;
            (seen[key] ??= { name, set: new Set() }).set.add(result);
          }
        }
        const counts = {};
        for (const { name, set } of Object.values(seen)) if (set.size > 1) counts[name] = (counts[name] ?? 0) + 1;
        return Object.entries(counts)
          .map(([name, commits]) => ({ name, commits }))
          .sort((a, b) => b.commits - a.commits || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
      }
    `,
    hints: ['Group results by test and commit together.', 'A consistent failure across runs of one commit is a real failure, not flakiness.'],
    explanation: 'Same code, different result is the definition of flaky. A test that always fails on commit `b2` (like `cart total`) is a real regression, while `login redirect` flips on two commits and deserves a quarantine and a ticket.',
    skills: ['testing', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-cancel-superseded',
    title: 'Cancel superseded runs',
    prompt: 'Arrange the lines into `startRun(active, run)`. `active` is a Map from concurrency group (such as a branch) to its latest run. Starting a run cancels an older run in the same group that is still running, then records the new run.',
    lines: [
      'function startRun(active, run) {',
      '  const prev = active.get(run.group);',
      "  if (prev && prev.status === 'running') {",
      "    prev.status = 'cancelled';",
      '  }',
      '  active.set(run.group, run);',
      '  return run;',
      '}',
    ],
    distractors: ['  active.set(run.group, prev);'],
    hints: ['Look up the previous run before you overwrite the map entry.'],
    explanation: 'Reading `prev` before `active.set` is the key ordering; afterwards the old run would be gone from the map. Cancelling a superseded run on the same branch saves runners for the commit people actually care about. Production deploy groups often queue instead of cancelling, so a half-finished deploy is never interrupted.',
  }),
  spotEx({
    slug: 'spot-cache-key-manifest',
    title: 'Stale dependencies after an update',
    prompt: 'A security fix bumped a transitive dependency; only `package-lock.json` changed. CI kept restoring the old `node_modules` from cache, so tests ran against the vulnerable version for a week. Click the line that causes it.',
    code: code`
      function depsCacheKey(os, nodeMajor, files) {
        const digest = sha256(files['package.json']).slice(0, 12);
        const prefix = os + '-node' + nodeMajor + '-';
        return { key: prefix + digest, restoreKeys: [prefix] };
      }`,
    bugLines: [2],
    hints: ['Which file changed in this update?'],
    explanation: 'The key hashes `package.json`, which did not change, so the exact key matched the stale cache. Hashing `package-lock.json` makes the key change whenever any resolved version changes.',
    skills: ['debugging', 'caching'],
  }),
  fillEx({
    slug: 'fill-workflow-yaml',
    title: 'Complete a workflow file',
    prompt: 'Fill the blanks in this GitHub Actions style workflow: test on two Node versions, and deploy only after tests pass on pushes to `main`.',
    template: 'jobs:\n  test:\n    runs-on: ubuntu-latest\n    strategy:\n      ___:\n        node: [20, 22]\n  deploy:\n    ___: [test]\n    if: github.ref == \'refs/heads/___\'',
    blanks: [['matrix'], ['needs'], ['main']],
    hints: ['One keyword expands a job into combinations; another declares dependencies.'],
    explanation: '`strategy.matrix` expands `test` into one job per Node version. `needs: [test]` makes `deploy` wait for every matrix job, and the `if` condition limits deploys to pushes on `main`.',
  }),
  codeEx({
    slug: 'plan-ci-run',
    title: 'Challenge: plan a CI run',
    difficulty: 3,
    prompt:
      'Export `planRun(jobs, event)` that turns a pipeline definition into the concrete jobs for one push. Jobs are `{ name, needs, branches?, paths?, matrix? }`; `event` is `{ branch, changedFiles }`.\n\n' +
      '1. **Filter**: keep a job if (no `branches` or it includes `event.branch`) and (no `paths` or some changed file matches some pattern, using the rules from `jobsForChange`: `"**"`, `dir/`, or exact).\n' +
      '2. **Prune**: repeatedly drop kept jobs that need a job no longer kept, until nothing changes.\n' +
      '3. **Expand**: a job with `matrix` becomes one job per combination (first key slowest), named `"<name> (k1=v1, k2=v2)"`. Jobs without `matrix` keep their name.\n\n' +
      'Return `[{ name, needs }]` in input order (expansions in matrix order), where each `needs` lists the **expanded** names of its needs.',
    starter: S('planRun(jobs, event)'),
    solution: EXPAND + '\n\n' + code`
      const matches = (pattern, file) => pattern === '**' || (pattern.endsWith('/') ? file.startsWith(pattern) : file === pattern);

      export function planRun(jobs, event) {
        let kept = jobs.filter((j) =>
          (!j.branches || j.branches.includes(event.branch)) &&
          (!j.paths || event.changedFiles.some((f) => j.paths.some((p) => matches(p, f)))));
        let changed = true;
        while (changed) {
          const names = new Set(kept.map((j) => j.name));
          const next = kept.filter((j) => j.needs.every((n) => names.has(n)));
          changed = next.length !== kept.length;
          kept = next;
        }
        const expanded = {};
        for (const j of kept) {
          expanded[j.name] = j.matrix
            ? expandMatrix(j.matrix).map((c) => j.name + ' (' + Object.entries(c).map(([k, v]) => k + '=' + v).join(', ') + ')')
            : [j.name];
        }
        return kept.flatMap((j) => expanded[j.name].map((name) => ({ name, needs: j.needs.flatMap((n) => expanded[n]) })));
      }
    `,
    tests: [
      t('expands matrices and wires needs to every expansion', `${has('planRun')}
        const jobs = [
          { name: 'lint', needs: [] },
          { name: 'test', needs: ['lint'], matrix: { node: [20, 22], os: ['linux'] } },
          { name: 'deploy', needs: ['test'], branches: ['main'] },
        ];
        assert.deepStrictEqual(mod.planRun(jobs, { branch: 'main', changedFiles: ['src/a.js'] }), [
          { name: 'lint', needs: [] },
          { name: 'test (node=20, os=linux)', needs: ['lint'] },
          { name: 'test (node=22, os=linux)', needs: ['lint'] },
          { name: 'deploy', needs: ['test (node=20, os=linux)', 'test (node=22, os=linux)'] },
        ]);
        assert.deepStrictEqual(mod.planRun(jobs, { branch: 'feature/x', changedFiles: ['src/a.js'] }).map((j) => j.name), ['lint', 'test (node=20, os=linux)', 'test (node=22, os=linux)']);`),
      t('pruning removes jobs whose needs were filtered out', `${has('planRun')}
        const jobs = [
          { name: 'api-test', needs: [], paths: ['api/'] },
          { name: 'api-deploy', needs: ['api-test'], branches: ['main'] },
          { name: 'api-smoke', needs: ['api-deploy'] },
          { name: 'docs', needs: [], paths: ['docs/'] },
        ];
        assert.deepStrictEqual(mod.planRun(jobs, { branch: 'main', changedFiles: ['docs/a.md'] }), [{ name: 'docs', needs: [] }]);
        assert.deepStrictEqual(mod.planRun(jobs, { branch: 'main', changedFiles: ['api/x.js'] }).map((j) => j.name), ['api-test', 'api-deploy', 'api-smoke']);
        assert.deepStrictEqual(mod.planRun(jobs, { branch: 'dev', changedFiles: ['api/x.js', 'docs/b.md'] }).map((j) => j.name), ['api-test', 'docs']);`),
      t("branch and path filters, then pruning of orphaned needs", "const jobs = [{ name: 'lint', needs: [] }, { name: 'deploy', needs: ['test'], branches: ['main'] }, { name: 'test', needs: ['lint'], paths: ['src/'] }]; assert.deepStrictEqual(mod.planRun(jobs, { branch: 'dev', changedFiles: ['docs/a.md'] }), [{ name: 'lint', needs: [] }]); assert.deepStrictEqual(mod.planRun(jobs, { branch: 'main', changedFiles: ['src/x.js'] }), [{ name: 'lint', needs: [] }, { name: 'deploy', needs: ['test'] }, { name: 'test', needs: ['lint'] }]); assert.deepStrictEqual(mod.planRun(jobs, { branch: 'main', changedFiles: ['README.md'] }), [{ name: 'lint', needs: [] }], 'deploy needs a job that was filtered out');"),
    ],
    hints: ['Do the three steps in order: filter, prune until stable, expand.', 'Build a map from each kept job name to its expanded names, then use it for both the output names and the needs.'],
    explanation: 'This is roughly what a CI service does when it reads your workflow file for a push: evaluate rules, drop what cannot run, and expand matrices into concrete jobs. Wiring needs to every expansion is what makes `deploy` wait for all Node versions, not just the first to finish.',
    skills: ['deployment', 'data-transformation'],
  }),
  fnEx({
    slug: 'prune-pipeline',
    title: 'Explain which jobs were dropped',
    reviewOf: ref(M, 'pipeline-practices', 'plan-ci-run'),
    prompt:
      'When rules remove a job, people want to know why its dependents disappeared too. Export `prunePipeline(jobs, keep)` where `keep` is the list of names that passed the rules. Work in rounds: in each round, drop every remaining job that needs a job not in the remaining set, recording `missing` as those needs. Repeat until a round drops nothing. Return `{ kept, dropped }`: `kept` lists surviving names in input order; `dropped` lists `{ name, missing }` in input order.',
    fn: 'prunePipeline',
    cases: [
      { args: [[{ name: 'test', needs: [] }, { name: 'deploy', needs: ['test', 'build'] }, { name: 'smoke', needs: ['deploy'] }, { name: 'lint', needs: [] }], ['test', 'deploy', 'smoke', 'lint']],
        expect: { kept: ['test', 'lint'], dropped: [{ name: 'deploy', missing: ['build'] }, { name: 'smoke', missing: ['deploy'] }] } },
      { args: [[{ name: 'a', needs: [] }, { name: 'b', needs: ['a'] }], ['b']], expect: { kept: [], dropped: [{ name: 'b', missing: ['a'] }] } },
      { args: [[{ name: 'a', needs: [] }, { name: 'b', needs: ['a'] }], ['a', 'b']], expect: { kept: ['a', 'b'], dropped: [] } },
    ],
    starter: S('prunePipeline(jobs, keep)'),
    solution: code`
      export function prunePipeline(jobs, keep) {
        let remaining = jobs.filter((j) => keep.includes(j.name));
        const missingFor = {};
        for (;;) {
          const names = new Set(remaining.map((j) => j.name));
          const drop = remaining.filter((j) => j.needs.some((n) => !names.has(n)));
          if (drop.length === 0) break;
          for (const j of drop) missingFor[j.name] = j.needs.filter((n) => !names.has(n));
          remaining = remaining.filter((j) => !(j.name in missingFor));
        }
        return {
          kept: remaining.map((j) => j.name),
          dropped: jobs.filter((j) => j.name in missingFor).map((j) => ({ name: j.name, missing: missingFor[j.name] })),
        };
      }
    `,
    hints: ['Compute the set of remaining names at the start of each round.', 'Record the missing needs for each job at the moment it is dropped.'],
    explanation: 'A pipeline view that says "smoke skipped: needs deploy, which needs build (filtered out)" saves a lot of head scratching. Working in rounds gives each dropped job the reason that actually applied to it.',
    skills: ['deployment'],
  }),
]);

export default module_(M, 'CI Pipelines', [dag, practices]);
