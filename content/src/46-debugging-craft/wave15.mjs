import { lesson, quiz, fnEx, writtenEx, branchEx, estimateEx, retrieve, code } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';

// Wave 15 core shape for Debugging Craft (c13a): tickets stay the core code, the stack-frame parsers become extras,
// one core `branch` debugging session per module, an incident replay lesson (JSON logs, deploy marker, request-id
// trail, the flag that changed, roll back) with an SLO burn-rate estimate, one explain-back per core lesson, the
// retrievals of ideas earlier courses own, and extra tests for the mutation survivors.

const explain = ({ slug, title, prompt, solution, rubric, hints = [], explanation, skills = ['debugging'] }) =>
  writtenEx({ slug, title, prompt, solution, rubric: rubric.map(([id, label]) => ({ id, label })), hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

const CSV = code`
  export function parseCsvLine(line) {
    const fields = [];
    let field = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') { field += '"'; i++; }
        else if (ch === '"') quoted = false;
        else field += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',') { fields.push(field); field = ''; }
      else field += ch;
    }
    fields.push(field);
    return fields;
  }
`;

// ---------------------------------------------------------------- the incident replay lesson

const LOGS = [
  '{"ts":"14:03:10","msg":"request","reqId":"r-8790","route":"/search","status":200,"durationMs":118,"flags":{"newSearch":false}}',
  '{"ts":"14:04:51","msg":"deploy","version":"4.13.0","by":"ci"}',
  '{"ts":"14:05:02","msg":"request","reqId":"r-8812","route":"/search","status":200,"durationMs":2390,"flags":{"newSearch":true}}',
  '{"ts":"14:05:02","msg":"db.query","reqId":"r-8812","sql":"SELECT id, title FROM items WHERE title LIKE ?","durationMs":2310}',
  '{"ts":"14:05:03","msg":"request","reqId":"r-8813","route":"/search","status":200,"durationMs":18,"flags":{"newSearch":false}}',
];

export const incidentLesson = lesson(
  'incident-replay',
  'Incident replay: slow after a deploy',
  `
## Retrieve first: one JSON line per request

[Express API: structured logs and request ids](/lesson/express-api/middleware-and-routing/structured-logs) set up the raw material: one JSON line per finished request with a request id, route, status and duration, and the same id on every line that request writes. In an incident, those lines are the evidence.

## The replay: symptom, change, trail, cause, mitigation

An alert says the service is slow. The order of moves matters more than any single tool:

1. **Symptom, with a time.** When did it start, which route, which metric (p95 latency, error rate)?
2. **What changed at that time?** A deploy writes a marker line, so the logs answer it: \`{"msg":"deploy","version":"4.13.0"}\` seconds before the jump is the first suspect. Feature-flag changes and config pushes should log a marker too.
3. **Follow one slow request** by its id through every line it wrote: which step took the time?
4. **Compare slow and fast.** Group requests since the deploy by what differs (route, tenant, a flag value). A difference that lines up with the latency is the cause.
5. **Stop the impact first.** Turn the flag off or roll back, watch the metric recover, and only then fix the code properly. (You will practise rollouts and flags again in [Ship It: logs and incidents](/lesson/ship-it-concepts/deploys-ops/logs-incidents).)

~~~text
${LOGS.join('\n')}
~~~

Request \`r-8812\` spent 2,310 of its 2,390 ms in one query, and it ran with \`newSearch: true\`; \`r-8813\`, with the flag off, took 18 ms.

### SLOs and burn rate

System design owns SLOs and error budgets ([SLOs and availability](/lesson/system-design-fundamentals/reliability/slos-availability)) and paging on burn rate ([traces and alerts](/lesson/system-design-fundamentals/observability/traces-alerts)); here you only turn an incident's numbers into urgency. An SLO such as "99.9% of searches answer in under 500 ms over 30 days" leaves an **error budget** of 0.1% of requests. The **burn rate** is how fast you are spending it: the bad fraction you observe divided by the budget fraction. A burn rate of 1 spends the budget exactly over 30 days; 14.4 spends 2% of it in one hour, a common threshold for paging someone now.

### Common mistakes

- Scaling up or restarting before looking at what changed.
- Reading the whole release diff instead of following one request.
- Shipping a hotfix under pressure when a flag or a rollback stops the damage in a minute.
`,
  [
    retrieve('express-api/middleware-and-routing/structured-request-logs', quiz({
      slug: 'quiz-log-line-fields',
      title: 'What every request line needs',
      tier: 'core',
      prompt: 'p95 latency jumped. Which fields must every request log line carry so you can find and follow one slow request?',
      options: [
        'The full request body and headers, so the request can be replayed exactly',
        'A request id, route, status and duration',
        'The server hostname and the process memory, so you can spot a bad machine',
        'Only a message and a level, because the timestamp gives the order anyway',
      ],
      answer: 1,
      skills: ['debugging', 'observability'],
      hints: ['Which field joins all the lines one request wrote?'],
      explanation: 'The request id joins every line one request wrote; route, status and duration let you filter for the slow ones. Full bodies and headers leak tokens and personal data, and a message with a level cannot be grouped or followed. ([Express API: structured logs](/lesson/express-api/middleware-and-routing/structured-logs))',
    })),
    quiz({
      slug: 'quiz-deploy-marker',
      title: 'Why log the deploy?',
      prompt: 'The deploy pipeline writes `{"msg":"deploy","version":"4.13.0"}` to the service log when a release starts serving. What is that line for?',
      options: [
        'It tells the load balancer which version gets traffic',
        'It lets you line up a change in metrics with the release that caused it',
        'node --test needs it to pick the right snapshot files',
        'It makes the logger rotate files for each version',
      ],
      answer: 1,
      skills: ['debugging', 'operations'],
      hints: ['What is the first question of the incident replay?'],
      explanation: '"What changed at that time?" is the fastest question in an incident, and a marker in the same log stream answers it without opening another tool. Flag flips and config pushes deserve markers for the same reason.',
    }),
    retrieve('engineering-practice/practice/evidence-before-hypothesis', quiz({
      slug: 'quiz-flag-off-first',
      title: 'The first action',
      prompt: 'You have found it: since 4.13.0, requests with the `newSearch` flag on take 2 s, the rest take 90 ms. The flag is on for 10% of users. What do you do first?',
      options: [
        'Write the proper fix for the new query and ship it as 4.13.1 within the hour',
        'Turn the flag off and watch p95 recover',
        'Raise the alert threshold to 3 s so the pager stops while you investigate further',
        'Turn the flag on for everyone, so all users see the same behaviour while you debug',
      ],
      answer: 1,
      skills: ['debugging', 'operations'],
      hints: ['Which option stops the impact in a minute without new code?'],
      explanation: 'A flag is the cheapest rollback: one switch, no build, no deploy. Mitigate first, then fix without time pressure. A hotfix under pressure risks a second incident, raising thresholds hides the impact, and widening the flag spreads it. ([Engineering Practice: incidents](/lesson/engineering-practice/practice/incidents))',
    })),
    fnEx({
      slug: 'latency-by-flag',
      title: 'Compare latency by flag since the deploy',
      tier: 'core',
      fn: 'latencyByFlag',
      skills: ['debugging', 'observability'],
      prompt: code`
        Export \`latencyByFlag(lines, flag)\`. \`lines\` are JSON log lines (strings) in time order. Use only the lines **after the last** deploy marker (\`msg === "deploy"\`), or all lines when there is none, and only request lines (\`msg === "request"\`). Split their \`durationMs\` by \`flags[flag] === true\`, and return \`{ on, off, onCount, offCount }\`, where \`on\` and \`off\` are the median durations (nearest rank: sort ascending, take the value at index \`Math.ceil(n / 2) - 1\`) or \`null\` when a group is empty. A request without \`flags\` counts as off.
      `,
      starter: 'export function latencyByFlag(lines, flag) {\n  // parse, keep the lines after the last deploy, split by flag, take medians\n}\n',
      solution: code`
        const median = (values) => {
          if (values.length === 0) return null;
          const sorted = [...values].sort((a, b) => a - b);
          return sorted[Math.ceil(sorted.length / 2) - 1];
        };

        export function latencyByFlag(lines, flag) {
          const events = lines.map((line) => JSON.parse(line));
          let start = 0;
          events.forEach((e, i) => { if (e.msg === 'deploy') start = i + 1; });
          const on = [];
          const off = [];
          for (const e of events.slice(start)) {
            if (e.msg !== 'request') continue;
            (e.flags?.[flag] === true ? on : off).push(e.durationMs);
          }
          return { on: median(on), off: median(off), onCount: on.length, offCount: off.length };
        }
      `,
      cases: [
        { args: [[...LOGS], 'newSearch'], expect: { on: 2390, off: 18, onCount: 1, offCount: 1 } },
        {
          args: [[
            '{"msg":"request","durationMs":90,"flags":{"newSearch":false}}',
            '{"msg":"deploy","version":"4.12.0"}',
            '{"msg":"request","durationMs":2000,"flags":{"newSearch":true}}',
            '{"msg":"deploy","version":"4.13.0"}',
            '{"msg":"request","durationMs":2400,"flags":{"newSearch":true}}',
            '{"msg":"request","durationMs":2100,"flags":{"newSearch":true}}',
            '{"msg":"request","durationMs":2200,"flags":{"newSearch":true}}',
            '{"msg":"request","durationMs":80}',
            '{"msg":"db.query","durationMs":5000}',
          ], 'newSearch'],
          expect: { on: 2200, off: 80, onCount: 3, offCount: 1 },
        },
        { args: [['{"msg":"request","durationMs":30,"flags":{}}', '{"msg":"request","durationMs":10,"flags":{}}'], 'newSearch'], expect: { on: null, off: 10, onCount: 0, offCount: 2 } },
        { args: [[], 'newSearch'], expect: { on: null, off: null, onCount: 0, offCount: 0 } },
      ],
      hints: [
        'Find the index of the last deploy line first, then work on the lines after it.',
        '`e.flags?.[flag] === true` treats a missing flags object as off.',
        'Sort a copy with a numeric comparator before taking the median.',
      ],
      explanation: 'This is step 4 of the replay as code: since the last deploy, split the requests by the one thing that differs and compare a robust statistic. A median ignores the odd slow outlier, so a 25× gap between flag on and off is a cause, not noise. Only request lines count; a slow `db.query` line belongs to a request that is already counted.',
    }),
    branchEx({
      slug: 'branch-slow-after-deploy',
      title: 'Incident replay: search is slow after a deploy',
      tier: 'core',
      skills: ['debugging', 'operations', 'observability'],
      prompt: '**14:20.** The p95 latency alert for the ship-it service fires: `GET /search` went from 120 ms to 2.4 s. Nobody touched the database. You are on call.',
      steps: [
        {
          text: 'The dashboard: p95 jumped at **14:05**. The error rate is normal. CPU on the four app servers is at 40%.',
          question: 'Where do you look first?',
          options: [
            { text: 'Scale the app servers from 4 to 8', result: 'Cost doubles and p95 stays at 2.4 s. CPU was at 40%: the servers were never the limit.' },
            { text: 'The logs around 14:05 for a deploy marker', correct: true, result: '`{"ts":"14:04:51","msg":"deploy","version":"4.13.0","by":"ci"}`. A release started serving 11 seconds before the jump.' },
            { text: 'Restart the database to clear any stuck queries', result: 'Every request fails for 40 seconds during the restart, and then p95 is back at 2.4 s. You made it worse and learned nothing.' },
          ],
        },
        {
          text: 'Release 4.13.0 has 30 commits. The logs have one JSON line per request (`reqId`, `route`, `status`, `durationMs`, `flags`), and each request\'s other lines carry its `reqId`.',
          question: 'How do you narrow it down?',
          options: [
            { text: 'Read all 30 commits in the release diff', result: 'An hour later you have three suspects and no evidence for any of them, while search stays slow.' },
            { text: 'Bisect the 30 commits on staging', result: 'Staging answers in 100 ms for every commit: it has 200 rows, production has 2 million. Bisect needs a reproduction first.' },
            { text: 'Follow one slow request id through the logs', correct: true, result: '`r-8812` (2,390 ms) spent 2,310 ms in one `db.query`: `SELECT id, title FROM items WHERE title LIKE ?`. Its request line shows `"flags":{"newSearch":true}`.' },
          ],
        },
        {
          text: 'A fast request from the same minute, `r-8813` (18 ms), has `"newSearch": false`. The search team says 4.13.0 added a new query path "behind a flag".',
          question: 'What do you check next?',
          options: [
            { text: 'Compare latency with the flag on and off since the deploy', correct: true, result: 'Since 14:05: `newSearch` on, p50 2,280 ms (10% of users); off, p50 95 ms. The new query path, rolled out to 10% with 4.13.0, is the change.' },
            { text: 'Add an index on items.title in production right now', result: 'Building an index on 2 million rows blocks writes for minutes, and a `LIKE \'%term%\'` search cannot use it anyway. The slow searches continue.' },
            { text: 'Ask the team to explain every change in 4.13.0', result: 'A long thread starts. Useful later, but the logs can answer whether the flag explains the latency right now.' },
          ],
        },
        {
          text: 'The slow path is `newSearch: true`, on for 10% of users.',
          question: 'What is the first action?',
          options: [
            { text: 'Hotfix the query and deploy 4.13.1', result: 'The build and deploy take 25 minutes while 10% of searches keep taking 2 s, and an untested query ships under pressure.' },
            { text: 'Turn the flag off (or roll back 4.13.0), then watch p95', correct: true, result: 'Within a minute p95 is back to 125 ms. The impact has stopped, and the fix can now be done properly.' },
            { text: 'Add a cache in front of search to hide the slow query', result: 'Cache misses still take 2 s, and you have stacked a second change on the first in the middle of an incident.' },
          ],
        },
      ],
      resolution: 'Flag off at 14:31; p95 back to normal. The follow-up: the new path used `LIKE \'%term%\'`, which no ordinary index serves. The fix moved it to full-text search, tested against production-sized data, shipped behind the same flag at 1%, and the canary check now compares p95 with the flag on and off.',
      explanation: 'Symptom with a time, the change at that time (the deploy marker), one request followed by its id, slow versus fast compared on the one thing that differs (the flag), and mitigation before the fix. Each wrong move here is common in real incidents: scaling, restarting, reading diffs and hotfixing all feel productive and leave users waiting.',
    }),
    estimateEx({
      slug: 'est-burn-rate',
      title: 'Estimate: how fast is the error budget burning?',
      tier: 'core',
      skills: ['observability', 'operations'],
      prompt: 'The SLO: **99.9%** of `/search` requests answer in under 500 ms, over 30 days. In the last hour, **1.5%** of requests took longer than 500 ms. **What is the burn rate**, the number of times faster than allowed the error budget is being spent?',
      unit: '×',
      answer: 15,
      tolerance: { factor: 1.5 },
      chain: '- Error budget: 1 − 0.999 = **0.1%** of requests may be slow\n- Observed slow fraction this hour: **1.5%**\n- Burn rate = 1.5% / 0.1% = **15×**\n- At 15×, a 30-day budget lasts 30 / 15 = **2 days**',
      decides: 'It is above the common 14.4× fast-burn threshold (2% of a 30-day budget gone in one hour), so this pages someone now instead of opening a ticket.',
      explanation: 'Burn rate turns "1.5% slow" into urgency: the same 1.5% would be tolerable against a 99% SLO (1.5×) and an emergency against 99.99% (150×).',
    }),
    explain({
      slug: 'explain-incident-replay',
      title: 'Explain: the incident replay',
      prompt: 'In 2–3 sentences, explain the order of moves when a service gets slow right after a deploy, and why mitigation comes before the fix.',
      solution: 'Pin the symptom to a time, find what changed then (a deploy or flag marker in the logs), follow one slow request id, and compare slow with fast requests on what differs, such as a flag. Turn the flag off or roll back first, because that stops the impact in a minute; the proper fix can then be built and tested without users waiting.',
      rubric: [
        ['order', 'Names the order: symptom and time, what changed, one request trail, slow versus fast comparison.'],
        ['mitigate', 'Says to mitigate first with a flag off or a rollback.'],
        ['why', 'Says why: mitigation stops user impact fast, and fixing under pressure risks a second incident.'],
      ],
      hints: ['What did the hotfix option cost in the replay?'],
      explanation: 'Incidents reward a fixed routine. Evidence from the logs beats intuition, and the cheapest reversible action beats the cleverest fix.',
      skills: ['debugging', 'operations'],
    }),
  ]
);

// ---------------------------------------------------------------- new items per existing lesson

const ADDED = {
  'debugging-loop/scientific-method': [
    retrieve('engineering-practice/practice/evidence-before-hypothesis', quiz({
      slug: 'quiz-evidence-first',
      title: 'Evidence or hypothesis?',
      prompt: 'Checkout errors started 20 minutes ago. Which of these is **evidence** rather than a hypothesis?',
      options: [
        'The new coupon code is probably breaking the totals',
        'The database is likely overloaded by lunchtime traffic',
        'Errors began at 14:02, minutes after release 4.12',
        'Someone must have changed the payment provider config',
      ],
      answer: 2,
      skills: ['debugging'],
      hints: ['Which statement could you show someone in a log or a chart?'],
      explanation: 'A timestamp lined up with a deploy is an observation anyone can check. The other three are guesses; each becomes useful only when it predicts something you can test. Write the evidence down first, then rank the hypotheses against it. ([Engineering Practice: incidents](/lesson/engineering-practice/practice/incidents))',
    })),
    branchEx({
      slug: 'branch-wrong-totals',
      title: 'Debugging session: invoices one cent short',
      tier: 'core',
      skills: ['debugging'],
      prompt: 'Support forwards three invoices whose total is **one cent less** than the sum of their lines. Most invoices are fine. The code: `Math.floor(lines.reduce((s, l) => s + l.price * l.qty, 0) * 100) / 100`, with prices in dollars.',
      steps: [
        {
          text: 'You have the three invoices and their lines.',
          question: 'What do you do first?',
          options: [
            { text: 'Rewrite the totals module with a money library', result: 'Two days later the rewrite is half done, the customers are still overcharged, and you still do not know the cause.' },
            { text: 'Reproduce it with one invoice\'s exact lines', correct: true, result: '`invoiceTotal([{ price: 19.99, qty: 3 }, { price: 0.1, qty: 1 }])` returns 60.06; the hand sum is 60.07. A one-call reproduction.' },
            { text: 'Add logging to the invoice job and wait for the next report', result: 'A week passes without a new report, and the logs show totals, not why they are wrong.' },
          ],
        },
        {
          text: 'The reproduction returns 60.06 instead of 60.07.',
          question: 'Which hypothesis and experiment come next?',
          options: [
            { text: 'Quantities are strings: check `typeof qty`', result: '`typeof qty` is "number" on every line. Wrong hypothesis, but it cost one minute, which is what a cheap experiment is for.' },
            { text: 'The PDF renderer rounds wrongly: compare it with the API', result: 'The API also returns 60.06. The renderer is innocent.' },
            { text: 'Float error then floor: print the raw sum', correct: true, result: 'The raw sum prints 60.06999999999999. 19.99 has no exact binary form, and `Math.floor` turns the tiny error into a lost cent. Prediction confirmed.' },
          ],
        },
        {
          text: 'The raw float sum is 60.06999999999999.',
          question: 'What is the fix?',
          options: [
            { text: 'Add 0.001 before flooring', result: 'This invoice now passes, and another whose float sum lands just above a cent is overcharged. A fudge factor moves the bug.' },
            { text: 'Integer cents, plus a test with these lines', correct: true, result: 'Prices become 1999 and 10 cents and the total is exactly 6007. The test with the ticket\'s lines failed before the fix and passes after.' },
            { text: 'Swap Math.floor for Math.round and close it', result: 'This invoice shows 60.07, but sums of floats still drift on long invoices, and nothing guards against the bug coming back.' },
          ],
        },
      ],
      resolution: 'Money moved to integer cents end to end, dollars appear only when formatting, and the ticket\'s exact lines became a regression test.',
      explanation: 'The loop in one bug: reproduce with the exact input, state a hypothesis that predicts something (the raw sum), run the cheapest experiment, then fix the cause and keep the reproduction as a test. Every wrong move either skipped the evidence or patched the symptom.',
    }),
    explain({
      slug: 'explain-hypothesis-loop',
      title: 'Explain: the debugging loop',
      prompt: 'In 2–3 sentences, explain the steps of the scientific debugging loop and why each experiment should change only one thing.',
      solution: 'Reproduce the failure, state one hypothesis, predict what an experiment will show if it is true, run it, and keep or drop the hypothesis by the result; then fix the cause and rerun the repro. Changing one thing at a time means the result points at that change, while shotgun edits hide which one mattered.',
      rubric: [
        ['steps', 'Names reproduce, hypothesis, prediction, experiment, conclude (fix and rerun).'],
        ['one-change', 'Says each experiment changes or measures one thing.'],
        ['why', 'Says why: otherwise you cannot tell which change explains the result.'],
      ],
      hints: ['What did printing the raw sum prove that rewriting the module would not?'],
      explanation: 'The loop is slower than guessing only on the first try. It is much faster on the bugs that matter, because every step adds evidence instead of noise.',
    }),
  ],
  'debugging-loop/minimal-repro': [
    retrieve('engineering-practice/practice/reproduce-then-fix', quiz({
      slug: 'quiz-repro-before-fix',
      title: 'Before the fix',
      prompt: 'A teammate has found the cause of a bug and wants to push the fix now. What should exist before the fix is merged?',
      options: [
        'A comment above the fixed line explaining what went wrong and who reported it',
        'A test that fails on the old code',
        'A new major version number, because a fixed bug changes the behaviour',
        'A second reviewer who reproduced the bug by hand in the browser',
      ],
      answer: 1,
      skills: ['debugging', 'testing'],
      hints: ['What proves the fix works, and keeps proving it next year?'],
      explanation: 'A failing test first proves you understand the bug (it fails for the right reason), then proves the fix (it passes), then stops the bug from returning. Comments and manual checks prove nothing next month. ([Engineering Practice: debugging](/lesson/engineering-practice/practice/debugging))',
    })),
    testEx({
      slug: 'test-regression-from-repro',
      title: 'Turn the minimal repro into regression tests',
      tier: 'core',
      skills: ['debugging', 'testing'],
      subject: 'csv.js',
      implementation: CSV,
      bugs: [
        { name: 'the shipped bug: splits on commas inside quotes', source: "export function parseCsvLine(line) {\n  return line.split(',').map((f) => f.replace(/^\"|\"$/g, ''));\n}\n" },
        { name: 'drops an empty last field', replace: ['  fields.push(field);\n  return fields;', "  if (field !== '') fields.push(field);\n  return fields;"] },
        { name: 'keeps a doubled quote doubled', replace: ["{ field += '\"'; i++; }", "{ field += '\"\"'; i++; }"] },
      ],
      prompt: 'Ticket #509: importing `customers.csv` (4,000 rows) crashed. You shrank it to one line, `"Smith, Jane",42`, which gave three fields instead of two. The fixed `parseCsvLine` is below. Write the regression tests: the minimal repro itself (it must fail against the shipped parser), plus the neighbours a fix could break: an empty last field (`a,b,` is three fields) and a doubled quote inside quotes (`""` means one `"`).',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { parseCsvLine } from './csv.js';

        test('keeps a comma inside quotes (ticket #509)', () => {
          assert.deepStrictEqual(parseCsvLine('"Smith, Jane",42'), ['Smith, Jane', '42']);
        });
        test('keeps an empty last field', () => {
          assert.deepStrictEqual(parseCsvLine('a,b,'), ['a', 'b', '']);
        });
        test('turns a doubled quote into one quote', () => {
          assert.deepStrictEqual(parseCsvLine('"say ""hi""",x'), ['say "hi"', 'x']);
        });
      `,
      hints: ['The first test is the one-line repro from the ticket, asserted exactly.', 'Fixes to parsers often break the edges next to the bug: empty fields and escaped quotes.'],
      explanation: 'The minimal repro is already the best test: one line that failed for exactly the reported reason. Kept in the suite, it stops the bug from returning, and two more tests on its neighbours stop the fix from breaking what was right before.',
    }),
    explain({
      slug: 'explain-repro-becomes-test',
      title: 'Explain: why shrink the repro',
      prompt: 'In 2–3 sentences, explain why you shrink a failure to a minimal reproduction before fixing it, and what happens to the repro afterwards.',
      solution: 'A minimal repro is the smallest input and code that still fail, so the cause has nowhere to hide and each experiment runs in a second. It must fail every time, so remove time and randomness. After the fix it becomes the regression test, which proves the fix and stops the bug from coming back.',
      rubric: [
        ['smallest', 'Says a minimal repro is the smallest failing input and code, which makes the cause visible and experiments fast.'],
        ['deterministic', 'Says it must fail every time (no real time or randomness).'],
        ['why-test', 'Says it becomes the regression test, so the bug cannot quietly return.'],
      ],
      hints: ['What did the 4,000-row file become?'],
      explanation: 'Shrinking feels like a detour and is usually the fastest route: most causes become obvious once the input is one line.',
    }),
  ],
  'errors-traces/error-anatomy': [
    retrieve('errors-modules/errors/wrap-with-cause', quiz({
      slug: 'quiz-follow-the-cause',
      title: 'Where is the original error?',
      prompt: '`loadConfig` catches a JSON `SyntaxError` and rethrows `new Error("config unreadable", { cause: err })`. The log shows only "Error: config unreadable". Where is the position of the bad JSON?',
      options: [
        'Lost: rethrowing replaces it',
        'In `error.cause`, the original SyntaxError',
        'At the end of `error.stack`',
        'In `process.lastError`',
      ],
      answer: 1,
      skills: ['debugging', 'error-handling'],
      hints: ['What does the `{ cause }` option keep?'],
      explanation: '`{ cause: err }` keeps the original error (with its message, such as the JSON position, and its own stack) on the new one. A logger that prints only `message` throws that away; log the cause chain. ([Errors & Modules: error causes](/lesson/errors-modules/errors/error-causes))',
    })),
    explain({
      slug: 'explain-read-whole-error',
      title: 'Explain: read the whole error',
      prompt: 'In 2–3 sentences, explain what to read in an error before changing any code, and why "Cannot read properties of undefined" usually points one step upstream.',
      solution: 'Read the type, the full message, the first stack frame in your own code and every cause in the chain. In "reading \'city\'", the value before .city was undefined, so the bug is wherever that value should have been set, usually one step earlier. Most mystery bugs are explained by the half of the message nobody reads.',
      rubric: [
        ['parts', 'Names the type, message, first app frame and the cause chain.'],
        ['upstream', 'Says the undefined value was produced earlier, so look where it should have been set.'],
        ['why', 'Says reading it fully saves the time spent guessing at the crash line.'],
      ],
      hints: ['Which value was undefined in `user.profile.address.city`?'],
      explanation: 'Errors are the cheapest evidence you get. Reading them completely, causes included, is the first experiment of every debugging session.',
    }),
  ],
  'errors-traces/stack-traces': [
    branchEx({
      slug: 'branch-read-the-trace',
      title: 'Debugging session: a TypeError in production',
      tier: 'core',
      skills: ['debugging'],
      prompt: 'Since this morning, about 1% of `POST /orders` requests fail with **500**. The error tracker shows this trace for all of them:\n\n```\nTypeError: Cannot read properties of undefined (reading \'email\')\n    at sendReceipt (/app/src/mail.js:14:27)\n    at placeOrder (/app/src/orders.js:41:9)\n    at async /app/node_modules/express/lib/router/layer.js:95:5\n```',
      steps: [
        {
          text: 'The trace has two frames in your code and one in express.',
          question: 'Which frame do you open first, and what does it tell you?',
          options: [
            { text: 'The express frame: the router must be passing a bad request', result: 'Express calls every handler the same way. Its frame says where the request came in, not why `email` is missing.' },
            { text: '`sendReceipt` at mail.js:14, where the read failed', correct: true, result: 'Line 14 is `to: order.customer.email`. So `order.customer` was undefined when the receipt was sent.' },
            { text: 'None: add try/catch around sendReceipt so the order still succeeds', result: 'The 500s stop, and 1% of customers silently get no receipt. The bug is still there, now invisible.' },
          ],
        },
        {
          text: '`order.customer` was undefined in `sendReceipt`.',
          question: 'Where do you look next?',
          options: [
            { text: 'Rewrite `sendReceipt` to accept a missing customer', result: 'You make the crash site tolerant without learning why an order exists without a customer.' },
            { text: 'Upstream: where `placeOrder` builds the order', correct: true, result: 'orders.js:38: `const customer = customers.get(body.customerId)`. A `Map` keyed by numbers, and `body.customerId` arrives as the string "42" for orders from the new mobile app.' },
            { text: 'The Node version, in case property access changed', result: 'Node did not change, and property access did not either. The trace already points at your code.' },
          ],
        },
        {
          text: 'The mobile app sends `"customerId": "42"`; the map key is the number 42, so `get` returns undefined.',
          question: 'What is the fix?',
          options: [
            { text: 'Validate and convert customerId at the API edge, 400 if unknown', correct: true, result: 'The handler parses the id to an integer, answers 400 for an unknown customer instead of creating a broken order, and a test sends "42" as a string.' },
            { text: 'Look the customer up by both the number and the string', result: 'It works until the next caller sends " 42" or 42.0. The boundary still accepts anything.' },
            { text: 'Ask the mobile team to send numbers and close the ticket', result: 'Worth asking, but the API still crashes for any client that sends a string, and old app versions keep doing it.' },
          ],
        },
      ],
      resolution: 'customerId is parsed and checked at the edge (400 for an unknown customer), the lookup uses the parsed number, and a test posts the id as a string.',
      explanation: 'Read the first frame in your own code to find where the missing value was used, then walk upstream to where it should have been set. The crash line is rarely the cause; the boundary that let a bad value in usually is.',
    }),
    explain({
      slug: 'explain-first-app-frame',
      title: 'Explain: reading a stack trace',
      prompt: 'In 2–3 sentences, explain which frame of a stack trace to open first, why the cause is often in a caller, and how async traces and causes fit in.',
      solution: 'Open the first frame in your own code, skipping node: and node_modules frames: it shows where the bad value was used. The cause is usually in a caller that produced that value, so walk down the trace. Async traces are cut at awaits, so the error\'s cause chain and the request id reconnect what the trace lost.',
      rubric: [
        ['first-frame', 'Says to open the first frame in your own code (not library or node: frames).'],
        ['upstream', 'Says the cause is often in a caller that produced the value.'],
        ['why-async', 'Says async traces are cut at awaits, and causes or request ids reconnect them.'],
      ],
      hints: ['Which frame told you `order.customer` was undefined, and which one explained why?'],
      explanation: 'A stack trace is a list of suspects in order. Starting at your first frame and walking upstream is almost always faster than starting at the top or the bottom.',
    }),
  ],
  'logging-bisection/logging-strategies': [
    quiz({
      slug: 'quiz-redact-where',
      title: 'Where redaction belongs',
      prompt: 'A security review found an access token in the logs. Forty call sites log request objects. Where should the token be removed?',
      options: [
        'At each of the forty call sites, by deleting the header before logging',
        'In the logger itself, so every line is redacted',
        'In the log storage, with a nightly job that scrubs tokens from old files',
        'Nowhere: the logs are internal, so only engineers can read the token',
      ],
      answer: 1,
      skills: ['debugging', 'security'],
      hints: ['Which option still works when someone adds call site number forty-one?'],
      explanation: 'Redaction in the logger (a list of secret keys checked at any depth) protects every current and future call site. Forty manual deletions miss the forty-first, a nightly scrub leaves the secret readable all day, and "internal" logs are copied to dashboards, vendors and laptops.',
    }),
    explain({
      slug: 'explain-log-decisions',
      title: 'Explain: what a useful log line contains',
      prompt: 'In 2–3 sentences, explain where to put log lines, what each line should carry, and what must never be logged.',
      solution: 'Log at decision points (the branch taken, the input that decided it) as structured JSON with a level, a specific message, the ids involved and the request id, not "here 1". Redact passwords, tokens and personal data in the logger itself, because a leak at one call site is enough to breach the logs.',
      rubric: [
        ['where', 'Says to log at decision points with the input or branch taken.'],
        ['fields', 'Says lines are structured with level, message, ids and the request id.'],
        ['why-redact', 'Says secrets and personal data are redacted centrally, in the logger, because logs leak.'],
      ],
      hints: ['Which line from the quiz could you search for?'],
      explanation: 'Good logs are how you debug production without a debugger. Two rules carry most of the value: context on every line and nothing secret in any line.',
    }),
  ],
  'logging-bisection/bisection': [
    explain({
      slug: 'explain-bisect',
      title: 'Explain: bisecting to the first bad change',
      prompt: 'In 2–3 sentences, explain how bisection finds the first bad change, what it needs to work, and what else besides commits can be bisected.',
      solution: 'Bisection tests the middle of a range whose start is known good and whose end is known bad, and keeps the half that still contains the change, so about log2(n) tests find it: 10 for 1,000 commits. It needs a reliable test and small changes. Inputs, config flags and data rows can be bisected the same way.',
      rubric: [
        ['halving', 'Says each test halves the range between known good and known bad (about log2(n) tests).'],
        ['needs', 'Says it needs a reliable pass/fail test (and small changes).'],
        ['why-anything', 'Says it works on inputs, flags or data as well as commits.'],
      ],
      hints: ['How many tests for 1,000 commits?'],
      explanation: 'Bisection turns "it broke sometime" into one change with a handful of tests, as long as each test gives an honest answer.',
    }),
  ],
  'async-bugs/races-ordering': [
    branchEx({
      slug: 'branch-flaky-race',
      title: 'Debugging session: a test that fails one run in twenty',
      tier: 'core',
      skills: ['debugging', 'async-control-flow', 'testing'],
      prompt: 'CI fails about one run in twenty on `"likes counts two concurrent likes"`: expected 2, got 1. Locally it always passes. The code: `async function like(postId) { const n = await db.getLikes(postId); await db.setLikes(postId, n + 1); }`, and the test runs two `like()` calls with `Promise.all`.',
      steps: [
        {
          text: 'The failure is rare and only shows up in CI.',
          question: 'What is the first move?',
          options: [
            { text: 'Add retries: 3 to the test runner for this file', result: 'CI turns green. Production, where two users like a post at the same moment, keeps losing likes, and now nothing reports it.' },
            { text: 'Make it fail every time by controlling the timing', correct: true, result: 'A fake db whose `getLikes` returns deferred promises you resolve by hand lets the test run both reads before either write. It now fails on every run: 1 instead of 2.' },
            { text: 'Add `await sleep(50)` between the two like() calls', result: 'The test passes, because the calls no longer overlap. You hid the race instead of testing it.' },
          ],
        },
        {
          text: 'With both reads resolved first, both calls read 0 and both write 1.',
          question: 'What is the cause?',
          options: [
            { text: 'Promise.all runs the calls in parallel threads', result: 'JavaScript runs one thing at a time. The calls interleave at their awaits, which is the actual problem.' },
            { text: 'Read, await, then write: an interleaving loses one', correct: true, result: 'Each call reads the count, yields at the await, then writes its own n + 1. The second write overwrites the first: a lost update.' },
            { text: 'The fake db is too fast compared with the real one', result: 'Speed only changes how often the interleaving happens. The deterministic test shows it happens whenever two calls overlap.' },
          ],
        },
        {
          text: 'You need two concurrent likes to always count as 2.',
          question: 'What is the fix?',
          options: [
            { text: 'Make the increment one atomic step in the database', correct: true, result: '`UPDATE posts SET likes = likes + 1 WHERE id = ?` cannot be interleaved. The deterministic test passes on every run, and so does CI.' },
            { text: 'Wait 100 ms before the write so the other call can finish', result: 'Under load the calls still overlap, just less often. Delays move races; they do not remove them.' },
            { text: 'Catch the wrong count and run like() again', result: 'Nothing can tell that the count is wrong at that point. The lost update looks like success.' },
          ],
        },
      ],
      resolution: 'The like count is incremented atomically in the database, and the test that resolves both reads before either write stays in the suite.',
      explanation: 'A flaky test is often a real race. Reproduce it deterministically by controlling the order (deferred promises or fake timers), name the interleaving, and fix the order itself (an atomic update, a queue, a version check), never with a delay or a retry.',
    }),
    explain({
      slug: 'explain-races',
      title: 'Explain: races across awaits',
      prompt: 'In 2–3 sentences, explain how a race happens in single-threaded JavaScript, how to reproduce it reliably, and how to fix it.',
      solution: 'Each await lets other code run, so two calls that read, await and then write can interleave, and one update is lost. Reproduce it by controlling the order with deferred promises or fake timers instead of hoping for bad timing. Fix the order itself with an atomic update, a queue or a version check, never with a sleep.',
      rubric: [
        ['interleave', 'Says awaits let calls interleave, losing updates or applying stale responses.'],
        ['reproduce', 'Says to reproduce by controlling timing (deferred promises, fake timers).'],
        ['why-not-sleep', 'Says sleeps and retries hide races instead of fixing them.'],
      ],
      hints: ['What did the deterministic test do that the flaky one did not?'],
      explanation: 'Races are the classic "works on my machine" bug. Making them deterministic is what turns them from luck into an ordinary failing test.',
      skills: ['debugging', 'async-control-flow'],
    }),
  ],
  'async-bugs/rejections-hangs': [
    explain({
      slug: 'explain-hangs',
      title: 'Explain: hangs and lost rejections',
      prompt: 'In 2–3 sentences, explain the usual causes of a request that never answers and of an error that disappears, and how you find them.',
      solution: 'A hang is usually a promise that never settles, such as a wrapper that never calls reject or a missing return or await, so nothing ever finishes. A floating promise loses its rejection, which Node reports as unhandled. Find them with a timeout that names the stuck step, then fix the path that never settles.',
      rubric: [
        ['hang', 'Says a hang is a promise that never settles (a missing reject, return or await).'],
        ['lost', 'Says an unawaited promise loses its rejection (unhandled rejection).'],
        ['why-timeout', 'Says a timeout or pending tracker shows which step is stuck.'],
      ],
      hints: ['What did the renderPdf wrapper forget to call?'],
      explanation: 'Silent failures are the hardest to debug because nothing points at them. A timeout with a name turns "it hangs" into a stack trace.',
      skills: ['debugging', 'async-control-flow'],
    }),
  ],
  'perf-reports/perf-memory': [
    branchEx({
      slug: 'branch-slow-endpoint',
      title: 'Debugging session: GET /orders takes 4 seconds',
      tier: 'core',
      skills: ['debugging', 'performance'],
      prompt: '`GET /orders?limit=200` takes **4 s** for large customers and 80 ms for small ones. A teammate is sure "JSON serialization is slow" and wants to switch libraries.',
      steps: [
        {
          text: 'You have a request that reproduces it on staging with a large customer.',
          question: 'What do you do first?',
          options: [
            { text: 'Switch the JSON library as suggested', result: 'Serialization gets 10% faster and the request still takes 3.9 s. It was never the bottleneck.' },
            { text: 'Profile or trace that one request before changing code', correct: true, result: 'The trace: 201 `db.query` spans, 19 ms each, 3.8 s in total; serialization takes 30 ms.' },
            { text: 'Add an in-memory cache for the whole response', result: 'The first request is still 4 s, the cache serves stale orders after every update, and you still do not know what is slow.' },
          ],
        },
        {
          text: 'One query loads the 200 orders, then one query per order loads its customer.',
          question: 'What is the pattern?',
          options: [
            { text: 'The database server is undersized for this customer', result: 'Each query takes 19 ms, which is normal. The problem is that there are 201 of them.' },
            { text: 'An N+1 query: one per row, inside a loop', correct: true, result: 'The handler maps over orders and awaits `getCustomer(order.customerId)` for each one.' },
            { text: 'A missing index on orders.created_at', result: 'The first query (the list) takes 22 ms. An index would not remove the 200 follow-up queries.' },
          ],
        },
        {
          text: 'The 200 orders belong to 3 customers.',
          question: 'What is the fix?',
          options: [
            { text: 'Load the customers in one query by their distinct ids', correct: true, result: '`SELECT * FROM customers WHERE id IN (?, ?, ?)`, then a Map by id. 2 queries instead of 201; the request takes 70 ms, and a test counts the queries.' },
            { text: 'Run the 200 customer queries in parallel with Promise.all', result: 'It drops to 600 ms and puts 200 concurrent queries on the database for every request. Still N+1, now with a load spike.' },
            { text: 'Cache each customer in memory forever', result: 'Faster after warm-up, but the cache grows without bound and serves stale names. A slow endpoint became a memory leak.' },
          ],
        },
      ],
      resolution: 'Customers are loaded in one IN query and joined in memory; a test asserts the handler runs 2 queries for 200 orders, so the N+1 cannot return.',
      explanation: 'Profile before optimizing: the trace pointed at query count, not at the code anyone suspected. In CRUD backends, check the number of queries, missing indexes and synchronous I/O before micro-optimizing JavaScript.',
    }),
    explain({
      slug: 'explain-profile-first',
      title: 'Explain: profile before optimizing',
      prompt: 'In 2–3 sentences, explain why you profile before optimizing, what you check first in a slow CRUD endpoint, and how a memory leak shows up.',
      solution: 'Profile or trace one slow request first, because the real cost is rarely where anyone guesses. In CRUD backends check the query count (N+1), missing indexes and synchronous I/O before tuning JavaScript. A leak shows as heap that keeps growing across identical batches, from caches, listeners or timers that are never released.',
      rubric: [
        ['profile', 'Says to profile or trace before changing code.'],
        ['database-first', 'Names query count (N+1), indexes or sync I/O as the first suspects.'],
        ['why-leak', 'Says a leak is steady heap growth from retained caches, listeners or timers.'],
      ],
      hints: ['What did the trace show that the JSON theory missed?'],
      explanation: 'Measurement beats intuition in performance work more than anywhere else. Most slow endpoints are database-bound, and most leaks are something that was added and never removed.',
      skills: ['debugging', 'performance'],
    }),
  ],
  'perf-reports/bug-reports': [
    explain({
      slug: 'explain-bug-report',
      title: 'Explain: a bug report someone can act on',
      prompt: 'In 2–3 sentences, explain what an actionable bug report contains and why each part matters to the person who picks it up.',
      solution: 'A specific title, numbered steps that reproduce it, expected and actual results stated separately, the environment (version, browser, data), and the smallest repro or log line. Each part lets someone else reproduce the bug without asking you, which is what decides whether it gets fixed this week or bounced back.',
      rubric: [
        ['parts', 'Names title, steps, expected vs actual, environment and a minimal repro or evidence.'],
        ['why', 'Says the parts let someone else reproduce it without a round trip.'],
      ],
      hints: ['Which title from the quiz could a stranger act on?'],
      explanation: 'A bug report is a reproduction handed to someone else. Every missing part costs a round trip; every precise one saves an hour.',
    }),
  ],
};

/** Slugs marked core, per lesson (on top of the core items above). */
const CORE = {
  'debugging-loop/scientific-method': ['slugify-fix'],
  'debugging-loop/minimal-repro': ['token-status-fix'],
  'errors-traces/error-anatomy': ['get-user-name-fix', 'error-chain'],
  'errors-traces/stack-traces': ['first-app-frame'],
  'logging-bisection/logging-strategies': ['trace-request', 'redact-fix'],
  'logging-bisection/bisection': ['bisect-versions'],
  'async-bugs/races-ordering': ['quiz-foreach-async', 'save-all-fix'],
  'async-bugs/rejections-hangs': ['read-config-fix', 'pending-tracker'],
  'perf-reports/perf-memory': ['widget-listener-fix'],
  'perf-reports/bug-reports': ['lint-bug-report'],
};

/** Existing items that retrieve an idea an earlier course owns (they move to the top of their lesson). */
const RETRIEVE = {
  'async-bugs/races-ordering': { 'quiz-foreach-async': 'async-js/patterns/floating-promises' },
  'async-bugs/rejections-hangs': {
    'spot-floating-promise': 'async-js/patterns/floating-promises',
    'with-timeout': 'async-js/patterns/timeout-retry-backoff',
  },
  'perf-reports/perf-memory': { 'memo-cache-fix': 'functions-deep/higher-order/closure-per-instance-state' },
  'logging-bisection/incident-replay': { 'est-burn-rate': 'system-design-fundamentals/observability/alert-on-symptoms' },
};

/** Extra tests for mutation survivors (impl/mutants/debugging-craft.json). */
const EXTRA_TESTS = {
  'async-bugs/races-ordering/seat-service-fix': [
    { name: 'a reservation resolves only after its write is stored', code: "const rows = new Map([['1A', {}]]);\nconst wait = (ms) => new Promise((r) => setTimeout(r, ms));\nconst db = { async get(id) { await wait(1); return { ...rows.get(id) }; }, async set(id, v) { await wait(10); rows.set(id, v); } };\nconst svc = mod.createSeatService(db);\nawait svc.reserve('1A', 'ann');\nassert.equal(rows.get('1A').owner, 'ann', 'reserve must not resolve before db.set finishes');\nawait assert.rejects(() => svc.reserve('1A', 'bob'), { message: 'seat 1A is taken' });" },
  ],
  'perf-reports/bug-reports/triage': [
    { name: 'exactly 1000 users without a workaround is P1', code: "assert.equal(mod.triage({ dataLoss: false, security: false, crash: false, frequency: 'rare', usersAffected: 1000, workaround: false }), 'P1');" },
    { name: 'exactly 100 users is P2', code: "assert.equal(mod.triage({ dataLoss: false, security: false, crash: false, frequency: 'rare', usersAffected: 100, workaround: true }), 'P2');" },
    { name: 'data loss wins over an always-crashing bug', code: "assert.equal(mod.triage({ dataLoss: true, security: false, crash: true, frequency: 'always', usersAffected: 5, workaround: false }), 'P0');" },
  ],
  'perf-reports/bug-reports/lint-bug-report': [
    { name: 'a title of exactly 15 characters is not vague', code: "assert.deepStrictEqual(mod.lintBugReport({ title: 'Login fails now', steps: ['Open /login'], expected: 'Signed in', actual: 'Error 500', environment: 'v2' }), []);" },
  ],
  'perf-reports/perf-memory/detect-leak': [
    { name: 'growth exactly at minGrowth counts as a leak', code: "assert.deepStrictEqual(mod.detectLeak([100, 105, 110, 115], 4, 5), { leaking: true, perStep: 5 });" },
  ],
  'perf-reports/bug-reports/format-bug-report': [
    { name: 'an empty logs array adds no Logs section', code: "const base = { title: 'T', environment: 'v1', steps: ['a'], expected: 'x', actual: 'y' };\nassert.equal(mod.formatBugReport({ ...base, logs: [] }), mod.formatBugReport(base));\nassert.ok(!mod.formatBugReport({ ...base, logs: [] }).includes('### Logs'));" },
  ],
  'debugging-loop/minimal-repro/reduce-list': [
    { name: 'works on a frozen input', code: "const input = Object.freeze([5, 1, 4, 2]);\nassert.deepStrictEqual(mod.reduceList(input, (l) => l.includes(4)), [4]);\nassert.deepStrictEqual(input, [5, 1, 4, 2]);" },
  ],
  'debugging-loop/minimal-repro/ddmin': [
    { name: 'works on a frozen input', code: "const items = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8]);\nassert.deepStrictEqual(mod.ddmin(items, (l) => l.includes(6)), [6]);\nassert.equal(items.length, 8);" },
  ],
  'errors-traces/stack-traces/symbolicate': [
    { name: 'a frame without a map comes back as a copy', code: "const frame = Object.freeze({ fn: 'x', file: '/a.js', line: 1, column: 2 });\nconst [out] = mod.symbolicate([frame], {});\nassert.notStrictEqual(out, frame);\nassert.deepStrictEqual(out, { fn: 'x', file: '/a.js', line: 1, column: 2 });" },
  ],
  'logging-bisection/logging-strategies/redact-fix': [
    { name: 'leaves frozen arrays and objects untouched', code: "const entry = Object.freeze({ items: Object.freeze([Object.freeze({ token: 'x', id: 1 })]) });\nassert.deepStrictEqual(mod.redact(entry), { items: [{ token: '[REDACTED]', id: 1 }] });\nassert.equal(entry.items[0].token, 'x');" },
  ],
  'errors-traces/stack-traces/group-by-top-frame': [
    { name: 'skips frames without a file position', code: "assert.deepStrictEqual(mod.groupByTopFrame(['Error: x\\n    at new Promise (<anonymous>)\\n    at run (/app/a.js:3:9)']), [{ signature: 'Error at run (/app/a.js:3)', count: 1 }]);" },
  ],
};

export function applyWave15(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    if (ADDED[key]) l.exercises = [...l.exercises, ...ADDED[key]];
    const wraps = RETRIEVE[key] ?? {};
    l.exercises = l.exercises.map((e) => (wraps[e.id] ? retrieve(wraps[e.id], e) : e));
    for (const slug of CORE[key] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`debugging-craft: no exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`${key}/${ex.id}`); }
    }
    // Retrieval items open the lesson (owner rule).
    l.exercises = [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)];
  }
  const unused = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (unused.length) throw new Error(`debugging-craft: EXTRA_TESTS for unknown exercises: ${unused.join(', ')}`);
  const missing = [...Object.keys(ADDED), ...Object.keys(CORE), ...Object.keys(RETRIEVE)].filter((k) => !course.modules.some((mm) => mm.lessons.some((ll) => `${mm.id}/${ll.id}` === k)));
  if (missing.length) throw new Error(`debugging-craft: unknown lessons ${missing.join(', ')}`);
  return course;
}
