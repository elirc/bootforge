import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';

// Practice Lab for Observability: the whole course through recall, Parsons problems, completion,
// spot-the-bug, matching and worked examples.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use this deck

The cards cover the whole course: structured logs, redaction, request ids, metric kinds, rates, percentiles, cardinality, trace context, sampling, SLOs, burn rates and health checks. **Answer before you flip**, out loud or typed. Pulling the answer out of memory is what makes it stick; reading it does not.

### Worked example

Card: *Why do you graph the rate of a counter instead of its value?*

1. Commit: "the value only ever goes up".
2. Flip: a counter's raw value only shows that it grew (and drops to zero on every restart); its per-second rate shows how much is happening now and is comparable across instances.
3. You had the first half. Rate honestly: Got it, not Easy, because you missed the restart part.

### Common mistakes

- Flipping without committing to an answer.
- Remembering the term but not the failure it prevents. For each card, add the incident it would have saved you from: an empty error log, a fleet restart, a metrics backend out of memory.
- Rating recognition as recall.
`, [
  typedFlashcard({ slug: 'card-stringify-error', front: 'What does `JSON.stringify(new Error("boom"))` return?', back: "`'{}'`: `message` and `stack` are not enumerable, so serialize errors explicitly.", accept: ['{}', "'{}'", '"{}"', 'an empty object'], explanation: 'This is why error logs so often read `"err":{}`.' }),
  typedFlashcard({ slug: 'card-als', front: 'Which Node class keeps a value (such as a request id) per asynchronous call chain?', back: '`AsyncLocalStorage`, from `node:async_hooks`.', accept: ['AsyncLocalStorage', 'async local storage'], explanation: 'A module-level variable is shared by every concurrent request; an AsyncLocalStorage store follows each request through its awaits.' }),
  typedFlashcard({ slug: 'card-counter-reset', front: 'A counter goes 130, then 10. What increase does `increase()` count for that step?', back: '`10`: a drop means the process restarted and the counter began again at 0.', accept: ['10'], explanation: 'Treating it as -120 would make every deploy look like negative traffic.' }),
  typedFlashcard({ slug: 'card-budget-999', front: 'About how many minutes of full outage does a 99.9% SLO allow in 30 days?', back: '**43.2 minutes** (0.1% of 43,200).', accept: ['43', '43.2', '43 minutes', '43.2 minutes'], explanation: 'Each extra nine divides it by ten: 99.99% is about 4.3 minutes.' }),
  typedFlashcard({ slug: 'card-burn-page', front: 'Which burn rate is the common fast-burn paging threshold for a 30-day SLO (1-hour and 5-minute windows)?', back: '**14.4**, which spends about 2% of the budget per hour.', accept: ['14.4'], explanation: 'At 14.4 a 30-day budget lasts about 50 hours.' }),
  flashcard({ slug: 'card-liveness-vs-readiness', front: 'Liveness or readiness: which one may check the database, and why?', back: 'Readiness. Failing readiness only takes the instance out of rotation; failing liveness restarts it, and a shared database blip would restart the whole fleet.', explanation: 'Keep liveness cheap and dependency-free.' }),
  flashcard({ slug: 'card-signals', front: 'Metrics, traces or logs: which signal do you use to count, which to explain timing, which for details?', back: 'Metrics count and alert; traces explain where the time went in one request; logs hold the detailed events. Ids join them.', explanation: 'Do not count from sampled traces, and do not put unbounded ids in metric labels.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## How to solve Parsons problems here

Find the skeleton first (the function signature and the closing line), then the guard clauses that must run before any work, then the main loop, then the return. Observability code has a typical shape: **read** inputs (headers, samples, spans), **normalise** them (parse, filter, sort a copy), **compute**, then **emit** (write a line, return a status).

### Worked example

Lines for a readiness handler: \`res.status(ok ? 200 : 503).json(...)\`, \`const results = await Promise.all(...)\`, \`app.get('/readyz', async (req, res) => {\`, \`const ok = results.every((r) => r.ok);\`, \`});\`.

1. Skeleton: \`app.get\` first, \`});\` last.
2. \`results\` must exist before \`ok\` can be computed from it.
3. The response is sent last.

### Common mistakes

- Sending the response before every check has finished.
- Keeping the distractor that sorts the caller's array in place.
- Ignoring indentation, which shows which lines are inside a loop.
`, [
  parsonsEx({
    slug: 'parsons-percentile',
    prompt: 'Arrange the lines into a nearest-rank `percentile` that never modifies its input.',
    lines: [
      'export function percentile(values, p) {',
      '  if (values.length === 0) return null;',
      '  const sorted = [...values].sort((a, b) => a - b);',
      '  const rank = Math.ceil((p / 100) * sorted.length);',
      '  return sorted[rank - 1];',
      '}',
    ],
    distractors: ['  const sorted = values.sort();'],
    hints: ['The distractor makes two separate mistakes.'],
    explanation: 'The copy keeps the caller\'s array intact and the comparator sorts numerically; the distractor sorts in place and as strings.',
  }),
  parsonsEx({
    slug: 'parsons-readyz',
    prompt: 'Arrange the readiness handler.',
    lines: [
      "app.get('/readyz', async (req, res) => {",
      '  const results = await Promise.all(checks.map(runWithTimeout));',
      '  const ok = results.every((r) => r.ok);',
      '  res.status(ok ? 200 : 503).json({ ok, checks: results });',
      '});',
    ],
    hints: ['Compute `ok` from the results before sending the response.'],
    explanation: 'Checks run in parallel, `ok` summarises them, and the status code is chosen from `ok`, so load balancers get a clear 503 when a dependency is down.',
  }),
  parsonsEx({
    slug: 'parsons-burn',
    prompt: 'Arrange the fast-burn paging rule.',
    lines: [
      'export function fastBurnPage(windows, slo) {',
      "  const burn = (w) => (w.total === 0 ? 0 : (w.bad / w.total) / (1 - slo));",
      "  return burn(windows['1h']) >= 14.4 && burn(windows['5m']) >= 14.4;",
      '}',
    ],
    distractors: ["  return burn(windows['5m']) >= 14.4;"],
    hints: ['Both windows must be over the threshold.'],
    explanation: 'Checking only the short window pages on every five-minute blip; the long window confirms the burn is serious.',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## How to use completion problems

Read the whole snippet first and say what it does when finished. Then fill the blank the rest depends on. Check numeric blanks by plugging in a small example, and check names by asking which standard (W3C, Prometheus, HTTP) they come from.

### Worked example

\`const burnRate = errorRatio / (1 - ___);\`

1. The finished line computes how fast the budget is spent.
2. \`1 - x\` must be the allowed error ratio, so \`x\` is the SLO.
3. Check: errorRatio 0.005 with SLO 0.999 gives 5. Plausible.

### Common mistakes

- Filling numbers from memory without a sanity check.
- Confusing the trace id (whole request) with the parent id (the caller's span).
- Writing \`>\` where an inclusive threshold (\`>=\`) is meant.
`, [
  fillEx({ slug: 'fill-burn-formula', prompt: 'Complete the burn-rate formula.', template: 'const burnRate = (bad / total) / (1 - ___);', blanks: [['slo', 'SLO']], hints: ['`1 - x` is the allowed error ratio.'], explanation: 'Burn rate divides the observed error ratio by the allowed one, `1 - slo`.', skills: ['error-budgets'] }),
  fillEx({ slug: 'fill-outgoing-header', prompt: 'Complete the outgoing traceparent so the next service continues this trace under your span.', template: "const header = `00-${ctx.___}-${span.___}-${ctx.sampled ? '01' : '00'}`;", blanks: [['traceId'], ['id']], hints: ['Which id travels unchanged, and which one is yours?'], explanation: 'The trace id is kept and the parent id becomes your own span id.', skills: ['distributed-tracing'] }),
  fillEx({ slug: 'fill-als-run', prompt: 'Complete the middleware so later handlers see the request id.', template: "app.use((req, res, next) => {\n  const requestId = pickRequestId(req.headers, randomUUID());\n  als.___({ requestId }, ___);\n});", blanks: [['run'], ['next']], hints: ['`run(store, fn)` calls `fn` with the store active.'], explanation: 'Calling `next` through `als.run` puts every later middleware and handler inside the request\'s store.', skills: ['structured-logging'] }),
  fillEx({ slug: 'fill-label-choice', mode: 'text', prompt: 'Complete the rule of thumb.', template: 'Put bounded values such as route and status in metric ___; put unbounded values such as user ids in logs and ___.', blanks: [['labels', 'label'], ['traces', 'trace', 'spans']], hints: ['Each label value creates a new series.'], explanation: 'Unbounded label values explode cardinality; logs and traces are built to carry per-request detail.', skills: ['observability'] }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## How to hunt observability bugs

Observability bugs rarely crash anything: they make the signal lie. For each snippet, ask what the dashboard, log search or alert will show afterwards, and compare it with what really happened. The bug is the line where the two diverge.

### Worked example

~~~js
total += next - prev;   // inside a counter-increase loop
~~~

What the graph shows after a deploy: a deep negative spike. What happened: the process restarted and the counter reset. The line does not handle resets; it should add \`next\` when \`next < prev\`.

### Common mistakes

- Looking for exceptions: these snippets run fine and produce misleading numbers.
- Clicking where the symptom appears (the dashboard query) rather than the code that produced the data.
- Missing that a line logs, labels or samples too much rather than too little.
`, [
  spotEx({
    slug: 'spot-counter-reset',
    prompt: 'After every deploy, the requests-per-second graph dips below zero for one interval. Which line is wrong?',
    code: code`
      export function increase(samples) {
        let total = 0;
        for (let i = 1; i < samples.length; i++) {
          const prev = samples[i - 1][1];
          const next = samples[i][1];
          total += next - prev;
        }
        return total;
      }
    `,
    bugLines: [6],
    hints: ['What happens to a counter when the process restarts?'],
    explanation: 'A restart resets the counter, so `next - prev` is hugely negative. Line 6 must add `next` itself when `next < prev`.',
    skills: ['observability'],
  }),
  spotEx({
    slug: 'spot-random-sampling',
    prompt: 'Most traces in the UI are missing their database and payment spans, though every service samples at 10%. Which line causes it?',
    code: code`
      export function shouldRecord(ctx) {
        if (ctx && ctx.sampled !== undefined) return ctx.sampled;
        return Math.random() < 0.1;
      }

      export function onIncomingRequest(req) {
        const ctx = parseTraceparent(req.headers.traceparent);
        const keep = Math.random() < 0.1;
        return startSpan('handle', ctx, { record: keep });
      }
    `,
    bugLines: [8],
    hints: ['Which line ignores the decision the caller already made?'],
    explanation: 'Line 8 makes a fresh random decision in every service instead of using `shouldRecord(ctx)`, which follows the incoming sampled flag. Each service then keeps a different 10% of requests, and few traces are complete.',
    skills: ['distributed-tracing'],
  }),
  spotEx({
    slug: 'spot-log-headers',
    prompt: 'A security review finds bearer tokens in the log index. Which line put them there?',
    code: code`
      app.use((req, res, next) => {
        const start = Date.now();
        res.on('finish', () => {
          log.info('request', {
            method: req.method,
            route: req.route?.path,
            status: res.statusCode,
            ms: Date.now() - start,
            headers: req.headers,
          });
        });
        next();
      });
    `,
    bugLines: [9],
    hints: ['Which field contains the Authorization header?'],
    explanation: 'Line 9 logs every request header, including `authorization` and `cookie`. Log only the fields you need, or pass the object through `redact` first.',
    skills: ['secrets-management'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## How to use matching drills

Read all the right-hand items first and group them (metric kinds, trace fields, SLO terms). Match the pairs you are sure of, then use elimination only for what is left, and check the last pair on its own merits.

### Worked example

Left: "share of good requests", "target for that share", "room left to fail". Right: SLO, error budget, SLI.

1. The measured ratio is the indicator: SLI.
2. The target is the objective: SLO.
3. That leaves the error budget for "room left to fail", which matches its definition (1 - SLO).

### Common mistakes

- Matching on a shared word ("error" appears in several items).
- Not checking the last pair after elimination.
- Skipping the explanation after a correct answer.
`, [
  matchEx({
    slug: 'match-terms',
    prompt: 'Match each term with its meaning.',
    pairs: [
      ['SLI', 'measured share of good events'],
      ['SLO', 'target for that share over a window'],
      ['error budget', 'how many events may still go wrong'],
      ['burn rate', 'how fast the budget is being spent'],
      ['exemplar', 'a trace id attached to a metric sample'],
    ],
    hints: ['Indicator, objective, budget, speed, link.'],
    explanation: 'These five terms are the vocabulary of SLO-based alerting; exemplars are how a latency graph links to an example trace.',
  }),
  matchEx({
    slug: 'match-incident-tool',
    prompt: 'Match each incident question with the first place to look.',
    pairs: [
      ['Are users affected right now?', 'the SLO and RED dashboard'],
      ['Which service is slow for this request?', 'the trace waterfall'],
      ['What error did the payment provider return?', 'logs filtered by request id'],
      ['Which instance is out of memory?', 'USE panels per instance'],
    ],
    hints: ['Start broad (users), then narrow (one request, one instance).'],
    explanation: 'Good incident response moves from user impact (SLOs, RED) to the specific request (traces, logs) to the specific resource (USE).',
  }),
  matchEx({
    slug: 'match-bug-cause',
    prompt: 'Match each symptom with its cause.',
    pairs: [
      ['negative request rates after deploys', 'counter resets not handled'],
      ['metrics backend out of memory', 'a user id label'],
      ['error logs that read `"err":{}`', 'raw Error objects in JSON'],
      ['traces split into unrelated pieces', 'a new trace id per service'],
      ['whole fleet restarts during a database blip', 'a database check in liveness'],
    ],
    hints: ['Each symptom was a spot-the-bug exercise in this course.'],
    explanation: 'Recognising these signatures quickly is most of debugging an observability setup.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## How to study a worked example

At each checkpoint, **predict before revealing**. Write the number or the choice down. If your prediction was wrong, work out why before moving on; that correction is where the learning happens.

### Worked example (of a worked example)

Step: "A 99.9% SLO; 10,000,000 requests this month; 6,000 failed. What fraction of the budget is left?"

1. Predict: the budget is 0.1% of 10,000,000 = 10,000 failures; 6,000 are used, so 40% is left.
2. Reveal and compare.
3. If you said 60%, you computed the spent share. Note it and carry the correction forward.

### Common mistakes

- Reading the next step before predicting.
- Moving on after a wrong prediction without finding the mistake.
- Skipping the arithmetic: SLO math is where intuition fails most.
`, [
  stepsEx({
    slug: 'steps-budget-decision',
    prompt: 'Decide what the team should do with its error budget.',
    steps: [
      { text: 'SLO 99.9% over 30 days. 12 days in, 10,000,000 requests served and 7,000 failed.', question: 'How much of the budget is spent?', options: ['70%', '7%', '0.07%', '30%'], answer: 0 },
      { text: 'The budget so far is 0.1% of 10,000,000 = 10,000 failures; 7,000 are spent, so 70% is gone after 40% of the window.', question: 'What is the reasonable decision?', options: ['Slow risky launches; fix the top errors', 'Ship faster, since 30% of the budget is still left', 'Raise the SLO to 99.99%', 'Stop measuring until next month'], answer: 0 },
      { text: 'Spending 70% of the budget in 40% of the window means the month will end over budget at this pace. Prioritise the biggest error source and slow risky changes until the burn drops.' },
    ],
    hints: ['Compare the share of budget spent with the share of the window elapsed.'],
    explanation: 'The error budget turns "is reliability good enough?" into arithmetic both product and engineering can agree on before the argument starts.',
    skills: ['error-budgets'],
  }),
  stepsEx({
    slug: 'steps-cardinality-fix',
    prompt: 'Fix a metric that is exploding.',
    steps: [
      { text: '`http_requests_total` has labels `route`, `status` and `path` (the raw URL). The backend reports 2 million series for it.', question: 'Which label is most likely responsible?', options: ['the raw `path` label', 'the `route` label', 'the `status` label', 'the metric name itself'], answer: 0 },
      { text: 'Raw paths contain ids (`/orders/48213`), so every order creates new series.', question: 'What is the fix?', options: ['Drop `path`; keep the route pattern', 'Add a `user` label to split it', 'Sample the metric at 10%', 'Increase the memory of the metrics backend'], answer: 0 },
      { text: 'Drop `path` (the route pattern already carries the useful part); if the specific id matters, it belongs in the request\'s log line or trace.' },
    ],
    hints: ['Which label has as many values as there are records?'],
    explanation: 'Cardinality problems are fixed by removing unbounded labels, not by adding hardware. Ids go to logs and traces.',
    skills: ['observability'],
  }),
  stepsEx({
    slug: 'steps-trace-propagation',
    prompt: 'Follow one request across two services.',
    steps: [
      { text: 'The API receives `traceparent: 00-aaaa...aaaa-1111111111111111-01` and starts span `2222222222222222`.', question: 'Which parent id does the API send to the stock service?', options: ['`2222222222222222`', '`1111111111111111`', 'A new random id', 'No parent id'], answer: 0 },
      { text: 'It sends `00-aaaa...aaaa-2222222222222222-01`: same trace id, its own span as the parent.', question: 'In the UI, where does the stock service\'s span appear?', options: ['Under the API span', 'Beside the API span', 'In a separate trace', 'Above the API span'], answer: 0 },
      { text: 'Under the API\'s span, because its parent id is the API\'s span id. Had the API forwarded `1111...`, the stock span would sit beside the API span as a sibling, which misleads anyone reading the waterfall.' },
    ],
    hints: ['The parent id is always the id of the caller\'s own span.'],
    explanation: 'Propagation is two rules: keep the trace id, replace the parent id with your span id. Every tracing library implements exactly this.',
    skills: ['distributed-tracing'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
