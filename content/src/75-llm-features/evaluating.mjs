import { lesson, module_, codeEx, fnEx, quiz, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';
import { ref, t, has, S, SA } from './_local.mjs';

const M = 'evaluating';

// ---------------------------------------------------------------- Lesson 1: golden sets
const golden = lesson('golden-sets', 'Golden Sets and Regression Checks', `
## "It looked fine when I tried it" is not a test

An LLM feature changes behaviour whenever you edit a prompt, switch models, change retrieval or the provider updates a model. You need a way to know, before shipping, whether it got better or worse. That is an **evaluation**:

- A **golden set**: a fixed list of realistic inputs with known-good expectations, ideally sampled from real (anonymised) traffic, including the awkward cases: empty tickets, two languages, injection attempts, very long inputs.
- **Checks** per case. For classification the check is exact ("expected \`billing\`"). For generated text it is a set of properties: must mention the order number, must not invent a refund amount, must be valid JSON, must stay under 600 characters, must contain no email addresses.
- A **baseline**: the results of the version in production, so every change is compared, case by case, against what you have today.

### Two kinds of run

1. **Deterministic tests in CI** use a fake client with recorded responses (as every exercise in this course does). They check your code: parsing, validation, retries, tenant scoping. They never call a provider, so they are fast, free and stable.
2. **Evaluation runs** call the real model on the golden set, offline or nightly. They measure the model-plus-prompt, and they are what you compare against the baseline before shipping a prompt or model change.

### Worked example: comparing two prompt versions

~~~js
const baseline  = { t1: true, t2: true, t3: false, t4: true };   // v7 in production
const candidate = { t1: true, t2: false, t3: true, t4: true };   // v8, new prompt
// pass rate: 3/4 -> 3/4, delta 0 points
// fixes: t3          regressions: t2
// t2 is tagged critical (a refund request classified as 'other') -> block v8
~~~

Line by line: the overall pass rate did not move, which is exactly why a single number is not enough. Comparing per case shows one fix and one regression, and the regression is on a case the team marked **critical**. The verdict blocks the change even though the average looks flat. A case that disappeared from the candidate run (crashed, timed out) also blocks: an incomplete run is not a passing one.

### Common mistakes

- Eyeballing five outputs after a prompt change and calling it tested.
- A golden set of easy cases only, so every version scores 100%.
- Comparing only the overall pass rate, so a fix and a regression cancel out.
- CI tests that call the real provider: flaky, slow and paid, and they still do not measure quality systematically.
- Never adding production failures to the golden set, so the same bug comes back.
`, [
  quiz({
    slug: 'quiz-why-eval',
    prompt: 'You changed the triage prompt. What tells you whether it is better than the version in production?',
    options: [
      'Trying five tickets by hand and comparing the replies',
      'Running a fixed golden set and comparing per case',
      'Checking that the prompt still reads clearly to you',
      'Shipping it and waiting for complaints from users',
    ],
    answer: 1,
    hints: ['Which option compares the two versions on the same inputs, including hard ones?'],
    explanation: 'A golden set gives both versions the same inputs and records pass or fail per case, so you can see fixes and regressions instead of an impression. Five hand-picked tries are too few and biased towards easy cases; complaints arrive after the damage.',
    skills: ['testing'],
  }),
  typedFlashcard({
    slug: 'card-golden-set',
    front: 'What do you call a fixed list of realistic inputs with known-good expectations, run before every prompt or model change?',
    back: 'A **golden set** (also called an eval set or golden dataset).',
    accept: ['golden set', 'a golden set', 'golden dataset', 'eval set', 'evaluation set', 'golden data set'],
    explanation: 'Its value comes from staying fixed: the same cases, compared with a baseline, every time.',
  }),
  stepsEx({
    slug: 'worked-prompt-change',
    title: 'Worked example: should v8 ship?',
    reviewOf: ref(M, 'golden-sets', 'compare-runs'),
    prompt: 'The team tries prompt v8 for ticket triage. Read the evaluation one step at a time.',
    steps: [
      {
        text: 'Golden set: 200 tickets. v7 (production) passes 172 (86%). v8 passes 176 (88%).',
        question: 'Is a 2-point higher pass rate enough to ship v8?',
        options: [
          'Yes, a higher pass rate means it is better',
          'Not yet: check which cases changed',
          'No, since 2 points is within normal noise',
          'Yes, if the prompt is also shorter',
        ],
        answer: 1,
      },
      {
        text: 'Per case: v8 **fixes** 9 cases and **regresses** 5. Net +4, but the regressions need a look. One of them, `t-118`, is tagged critical: a customer asking for a chargeback is now classified `other` instead of `billing`, so it would miss the billing queue\'s SLA.',
        question: 'What should the verdict be?',
        options: [
          'Ship, since the net change is positive',
          'Block until the critical regression is fixed',
          'Ship, then fix t-118 in a later version',
          'Remove t-118 from the golden set and ship',
        ],
        answer: 1,
      },
      {
        text: 'A critical regression blocks regardless of the average. Removing the case would hide exactly the failure it exists to catch. The team adds two more chargeback phrasings to the golden set, adjusts the prompt, and re-runs: v8.1 fixes 9 cases, regresses 3 non-critical ones, and its pass rate is 89%.',
        question: 'Three non-critical regressions remain, and the team allows a maximum drop of 2 points. Can v8.1 ship?',
        options: [
          'No, any regression at all blocks a release',
          'Yes: nothing critical regressed and the rate rose',
          'No, since the golden set changed between runs',
          'Only after every regression has its own ticket',
        ],
        answer: 1,
      },
      {
        text: 'Ship v8.1: no critical case regressed and the pass rate went up, not down by more than 2 points. The three regressions are logged and reviewed (some may be mislabelled golden cases). Note the comparison is between v7 and v8.1 on the **same, updated** golden set: re-run the baseline whenever the set changes.',
      },
    ],
    hints: ['Averages hide which cases moved.'],
    explanation: 'Per-case comparison plus a critical tag turns "it seems better" into a decision rule: block on critical regressions, block on a large drop, otherwise ship and review the rest. Growing the golden set from the failure you just found is how evaluations get stronger over time.',
    skills: ['testing'],
  }),
  parsonsEx({
    slug: 'parsons-eval-loop',
    title: 'An evaluation loop',
    prompt: 'Arrange a minimal evaluation loop that runs each golden case through `classify` in order and reports the pass rate.',
    lines: [
      'async function evaluate(goldenCases, classify) {',
      '  const results = [];',
      '  for (const c of goldenCases) {',
      '    const got = await classify(c.input);',
      '    results.push({ id: c.id, pass: got === c.expected });',
      '  }',
      '  const passed = results.filter((r) => r.pass).length;',
      '  return { results, passRate: passed / results.length };',
      '}',
    ],
    distractors: ['    results.push({ id: c.id, pass: got === c.input });'],
    hints: ['Each case is classified, then compared with its expectation.', 'The pass count can only be computed after the loop.'],
    explanation: 'The loop records a per-case result, which is what makes case-by-case comparison with a baseline possible later. The distractor compares the output with the input instead of the expected label, a slip that makes every case fail.',
  }),
  fnEx({
    slug: 'score-classification',
    title: 'Score a classification run',
    difficulty: 1,
    prompt: 'Export `scoreRun(runs)`. Each run is `{ id, expected, got }`. Return `{ total, correct, accuracy, byLabel }`: `accuracy` is `correct / total` rounded to 3 decimals (0 when there are no runs), and `byLabel` maps each **expected** label to `{ total, correct }`.',
    fn: 'scoreRun',
    starter: S('scoreRun(runs)'),
    solution: `export function scoreRun(runs) {
  const byLabel = {};
  let correct = 0;
  for (const r of runs) {
    const slot = byLabel[r.expected] ?? (byLabel[r.expected] = { total: 0, correct: 0 });
    slot.total++;
    if (r.got === r.expected) {
      slot.correct++;
      correct++;
    }
  }
  const accuracy = runs.length ? Math.round((correct / runs.length) * 1000) / 1000 : 0;
  return { total: runs.length, correct, accuracy, byLabel };
}`,
    cases: [
      { args: [[{ id: 't1', expected: 'bug', got: 'bug' }, { id: 't2', expected: 'billing', got: 'other' }]], expect: { total: 2, correct: 1, accuracy: 0.5, byLabel: { bug: { total: 1, correct: 1 }, billing: { total: 1, correct: 0 } } } },
      { args: [[{ id: 't1', expected: 'bug', got: 'bug' }, { id: 't2', expected: 'bug', got: 'bug' }, { id: 't3', expected: 'bug', got: 'billing' }]], expect: { total: 3, correct: 2, accuracy: 0.667, byLabel: { bug: { total: 3, correct: 2 } } } },
      { args: [[]], expect: { total: 0, correct: 0, accuracy: 0, byLabel: {} }, label: 'edge: no runs' },
      { args: [[{ id: 't1', expected: 'other', got: 'bug' }]], expect: { total: 1, correct: 0, accuracy: 0, byLabel: { other: { total: 1, correct: 0 } } }, label: 'a wrong label is counted under the expected one' },
    ],
    hints: ['Create each label\'s counter the first time you see it as an expected label.'],
    explanation: 'Per-label counts show what an overall accuracy hides: a model can be 95% accurate overall and still misroute most billing tickets if billing is rare. Grouping by the expected label answers "how often do we get this kind of ticket right?".',
    skills: ['testing', 'data-transformation'],
  }),
  fnEx({
    slug: 'check-generation',
    title: 'Property checks for generated text',
    prompt: 'Export `checkGeneration(output, rules)`. Return a list of failed checks, in this order:\n\n1. for each string in `rules.mustInclude` (if any) that `output` does not contain, ignoring case: `"missing: <string>"`;\n2. for each string in `rules.mustNotInclude` that it does contain, ignoring case: `"forbidden: <string>"`;\n3. if `rules.maxChars` is set and `output` is longer: `"too long"`;\n4. if `rules.json` is `true` and `JSON.parse(output)` throws: `"not json"`;\n5. if `rules.noEmails` is `true` and the output contains an email address (`/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/`): `"contains email"`.',
    fn: 'checkGeneration',
    starter: S('checkGeneration(output, rules)'),
    solution: `export function checkGeneration(output, rules) {
  const failed = [];
  const lower = output.toLowerCase();
  for (const s of rules.mustInclude ?? []) if (!lower.includes(s.toLowerCase())) failed.push('missing: ' + s);
  for (const s of rules.mustNotInclude ?? []) if (lower.includes(s.toLowerCase())) failed.push('forbidden: ' + s);
  if (rules.maxChars !== undefined && output.length > rules.maxChars) failed.push('too long');
  if (rules.json === true) {
    try {
      JSON.parse(output);
    } catch {
      failed.push('not json');
    }
  }
  if (rules.noEmails === true && /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/.test(output)) failed.push('contains email');
  return failed;
}`,
    cases: [
      { args: ['Your order #4411 ships Friday.', { mustInclude: ['#4411'], mustNotInclude: ['refund'], maxChars: 100 }], expect: [] },
      { args: ['We will REFUND you, write to dana@acme.test', { mustInclude: ['#4411', 'friday'], mustNotInclude: ['refund'], noEmails: true }], expect: ['missing: #4411', 'missing: friday', 'forbidden: refund', 'contains email'] },
      { args: ['Ships FRIDAY', { mustInclude: ['friday'] }], expect: [], label: 'includes ignore case' },
      { args: ['ships friday, refund pending', { mustInclude: ['FRIDAY'], mustNotInclude: ['Refund'] }], expect: ['forbidden: Refund'], label: 'rules written in capitals still ignore case' },
      { args: ['x'.repeat(41), { maxChars: 40 }], expect: ['too long'], label: 'boundary: one over' },
      { args: ['x'.repeat(40), { maxChars: 40 }], expect: [], label: 'boundary: exactly at the limit' },
      { args: ['{"category": "bug"', { json: true }], expect: ['not json'], label: 'cut-off JSON' },
      { args: ['{"category": "bug"}', { json: true, noEmails: true }], expect: [], label: 'valid JSON, no email' },
      { args: ['', {}], expect: [], label: 'edge: no rules' },
    ],
    hints: ['Lower-case both sides once for the include checks.', 'Wrap only `JSON.parse` in `try`, and check each rule only when it is set.'],
    explanation: 'Generated text rarely has one right answer, but it has properties that must hold: the facts it must mention, the promises it must not make, a length budget, a format and a privacy rule. Checks like these are deterministic, cheap and explainable, which is why they come before any model-based judging.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'run-golden-set',
    title: 'Run a golden set',
    prompt: 'Export `async runGoldenSet(cases, classify)`. `cases` is `[{ id, input, expected }]`; `classify(input)` is async and returns a label.\n\n- Run the cases **one at a time, in order** (the provider has rate limits).\n- Record `{ id, pass, got }` per case. If `classify` throws, record `{ id, pass: false, got: "error" }` and continue.\n- Return `{ results, passed, failed, passRate }`, with `passRate = passed / cases.length` rounded to 3 decimals (0 for an empty set).',
    starter: SA('runGoldenSet(cases, classify)'),
    solution: code`
      export async function runGoldenSet(cases, classify) {
        const results = [];
        for (const c of cases) {
          try {
            const got = await classify(c.input);
            results.push({ id: c.id, pass: got === c.expected, got });
          } catch {
            results.push({ id: c.id, pass: false, got: 'error' });
          }
        }
        const passed = results.filter((r) => r.pass).length;
        const passRate = cases.length ? Math.round((passed / cases.length) * 1000) / 1000 : 0;
        return { results, passed, failed: results.length - passed, passRate };
      }
    `,
    tests: (() => {
      const P = "const cases = [{ id: 't1', input: 'card declined', expected: 'billing' }, { id: 't2', input: 'page crashes', expected: 'bug' }, { id: 't3', input: 'hello', expected: 'other' }];\nconst table = { 'card declined': 'billing', 'page crashes': 'bug', hello: 'billing' };\n";
      return [
        t('records a result per case', P + has('runGoldenSet') + "const r = await mod.runGoldenSet(cases, async (input) => table[input]); assert.deepEqual(r, { results: [{ id: 't1', pass: true, got: 'billing' }, { id: 't2', pass: true, got: 'bug' }, { id: 't3', pass: false, got: 'billing' }], passed: 2, failed: 1, passRate: 0.667 });"),
        t('a throwing case fails without stopping the run', P + "const r = await mod.runGoldenSet(cases, async (input) => { if (input === 'page crashes') throw new Error('503'); return table[input]; }); assert.deepEqual(r.results[1], { id: 't2', pass: false, got: 'error' }); assert.equal(r.results.length, 3); assert.equal(r.passed, 1);"),
        t('cases run one at a time, in order', P + "const order = []; let active = 0; let maxActive = 0; await mod.runGoldenSet(cases, async (input) => { active++; maxActive = Math.max(maxActive, active); order.push(input); await new Promise((r) => setTimeout(r, 5)); active--; return table[input]; }); assert.equal(maxActive, 1, 'do not run cases concurrently'); assert.deepEqual(order, ['card declined', 'page crashes', 'hello']);"),
        t('an empty set has pass rate 0', P + "assert.deepEqual(await mod.runGoldenSet([], async () => 'x'), { results: [], passed: 0, failed: 0, passRate: 0 });"),
      ];
    })(),
    hints: ['A `for...of` loop with `await` inside runs cases sequentially; `Promise.all` would not.', 'Put the `try/catch` inside the loop, so one failure does not end the run.'],
    explanation: 'An evaluation run must survive individual failures (a provider error is a failed case, not a crashed run) and must respect rate limits, which a sequential loop does trivially. Recording `got` for every case is what lets someone read the failures afterwards.',
    skills: ['testing', 'async-control-flow'],
  }),
  matchEx({
    slug: 'match-eval-kinds',
    prompt: 'Match each kind of check with what it is good for.',
    pairs: [
      ['Unit tests with a fake model client', 'Your parsing, validation and scoping code'],
      ['Golden set with exact expected labels', 'Classification quality across versions'],
      ['Property checks on generated text', 'Facts, format, length and privacy rules'],
      ['LLM-as-judge with a narrow rubric', 'Fuzzy qualities such as tone or helpfulness'],
      ['Thumbs up and down from users', 'How the feature does on real traffic'],
    ],
    hints: ['Only one of these runs in CI on every commit.'],
    explanation: 'Each layer measures something different: the fake-client tests check your code, golden sets and property checks measure the model-plus-prompt against fixed expectations, judges cover qualities a rule cannot express, and user feedback tells you about traffic your golden set does not contain yet.',
  }),
  quiz({
    slug: 'quiz-ci-fake',
    difficulty: 2,
    prompt: 'Why do this course\'s tests use an injected fake client instead of calling the real provider in CI?',
    options: [
      'The real provider\'s answers would always fail the checks',
      'Tests must be deterministic, fast, free and offline',
      'Fakes measure answer quality better than real models do',
      'Providers do not allow API calls from build machines',
    ],
    answer: 1,
    hints: ['What does a CI test need to be useful on every commit?'],
    explanation: 'CI tests check your code, so they need the same result every run, in milliseconds, without cost or network. Quality of the real model is measured separately, by evaluation runs against a golden set. A fake measures nothing about quality; it makes your code testable.',
    skills: ['testing'],
  }),
  fnEx({
    slug: 'compare-runs',
    title: 'Challenge: compare a candidate with the baseline',
    difficulty: 3,
    prompt: 'Export `compareRuns(baseline, candidate, { critical = [], maxDrop })`. Both runs map case id to `true` (pass) or `false`. Return `{ regressions, fixes, missing, delta, verdict }`:\n\n- `missing`: ids in `baseline` but not in `candidate`, sorted. Ids only in `candidate` are ignored.\n- Compare the ids present in both: `regressions` (true → false) and `fixes` (false → true), each sorted.\n- `delta`: candidate pass rate minus baseline pass rate over the compared ids, in **percentage points**, rounded to one decimal (`Math.round(x * 1000) / 10` of the rate difference); 0 when nothing is compared.\n- `verdict` is `"block"` if anything is missing, if any regression is in `critical`, or if `delta < -maxDrop`; otherwise `"ship"`.',
    fn: 'compareRuns',
    starter: S('compareRuns(baseline, candidate, { critical = [], maxDrop })'),
    solution: `export function compareRuns(baseline, candidate, { critical = [], maxDrop }) {
  const ids = Object.keys(baseline).sort();
  const missing = ids.filter((id) => !Object.hasOwn(candidate, id));
  const compared = ids.filter((id) => Object.hasOwn(candidate, id));
  const regressions = compared.filter((id) => baseline[id] === true && candidate[id] === false);
  const fixes = compared.filter((id) => baseline[id] === false && candidate[id] === true);
  const rate = (run) => compared.filter((id) => run[id] === true).length / compared.length;
  const delta = compared.length ? Math.round((rate(candidate) - rate(baseline)) * 1000) / 10 : 0;
  const blocked = missing.length > 0 || regressions.some((id) => critical.includes(id)) || delta < -maxDrop;
  return { regressions, fixes, missing, delta, verdict: blocked ? 'block' : 'ship' };
}`,
    cases: [
      { args: [{ a: true, b: true, c: false }, { a: true, b: true, c: true }, { maxDrop: 2 }], expect: { regressions: [], fixes: ['c'], missing: [], delta: 33.3, verdict: 'ship' } },
      { args: [{ a: true, b: true, c: true, d: true }, { a: true, b: false, c: true, d: true }, { maxDrop: 30 }], expect: { regressions: ['b'], fixes: [], missing: [], delta: -25, verdict: 'ship' } },
      { args: [{ a: true, b: true, c: true, d: true }, { a: true, b: false, c: true, d: true }, { critical: ['b'], maxDrop: 30 }], expect: { regressions: ['b'], fixes: [], missing: [], delta: -25, verdict: 'block' }, label: 'a critical regression blocks' },
      { args: [{ a: true, b: true, c: true, d: true }, { a: true, b: false, c: true, d: true }, { maxDrop: 20 }], expect: { regressions: ['b'], fixes: [], missing: [], delta: -25, verdict: 'block' }, label: 'a drop beyond maxDrop blocks' },
      { args: [{ a: true, b: true, c: true, d: true }, { a: true, b: false, c: true, d: true }, { maxDrop: 25 }], expect: { regressions: ['b'], fixes: [], missing: [], delta: -25, verdict: 'ship' }, label: 'boundary: a drop of exactly maxDrop ships' },
      { args: [{ b: true, a: false, c: true }, { a: true, b: true }, { maxDrop: 50 }], expect: { regressions: [], fixes: ['a'], missing: ['c'], delta: 50, verdict: 'block' }, label: 'a missing case blocks; output is sorted' },
      { args: [{ a: true, c: false }, { c: false, a: false, z: true }, { critical: ['z'], maxDrop: 100 }], expect: { regressions: ['a'], fixes: [], missing: [], delta: -50, verdict: 'ship' }, label: 'ids only in the candidate are ignored' },
      { args: [{ a: true, b: true, c: true }, { a: true, b: true, c: false }, { maxDrop: 50 }], expect: { regressions: ['c'], fixes: [], missing: [], delta: -33.3, verdict: 'ship' }, label: 'negative deltas round to the nearest tenth' },
      { args: [{}, {}, { maxDrop: 0 }], expect: { regressions: [], fixes: [], missing: [], delta: 0, verdict: 'ship' }, label: 'edge: empty runs' },
    ],
    hints: ['Start from the baseline\'s ids, sorted; split them into missing and compared with `Object.hasOwn(candidate, id)`.', 'Compute both pass rates over the compared ids only, then the rounded difference in points.', 'The verdict has three independent reasons to block; check all three.'],
    explanation: 'Per-case comparison catches what an average hides, the critical list encodes which failures the business cannot accept, and treating missing cases as a block keeps a crashed evaluation from looking like a pass. Comparing only shared ids keeps the pass rates honest when the golden set has grown.',
    skills: ['testing', 'data-transformation'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: judges, logging and feedback
const judges = lesson('judges-feedback', 'LLM Judges, Logging and Feedback', `
## When a rule cannot decide

Some qualities have no rule: is this reply polite, does it actually answer the question, is it better than the old one? An **LLM-as-judge** asks a model to grade outputs against a rubric. It is useful and cheap, and it has known biases you must design around:

| Bias | What happens | Mitigation |
|---|---|---|
| **Position** | prefers whichever answer is shown first (or second) | judge both orders; count a win only when both agree |
| **Verbosity** | prefers longer answers | narrow rubric; penalise padding; compare similar lengths |
| **Self-preference** | rates outputs of its own model family higher | a different judge model, plus human spot checks |
| **Drift and noise** | grades change between runs or judge versions | temperature 0, fixed judge version, re-calibrate |

**Calibrate** a judge before trusting it: have people label a sample, run the judge on the same sample, and measure agreement. A judge that agrees with people 60% of the time on a pass/fail question is barely better than a coin flip for your purpose.

### Worked example: a pairwise judgement in both orders

~~~js
const first = await judge(question, answerA, answerB);   // 'first' means A wins
const second = await judge(question, answerB, answerA);  // 'first' means B wins
// first = 'first' (A), second = 'first' (B): the judge always picks position 1
// -> the verdicts disagree, so record a tie, not a win for A
~~~

Line by line: the same pair is judged twice with the order swapped. A judge with position bias picks "first" both times, which maps to A once and B once: the results disagree, so the honest result is a tie. Only a preference that survives the swap counts.

### Logging and feedback

Log every call with what you need to debug and evaluate, and nothing you would not want in a breach: request id, feature, **prompt version**, model, latency, token counts, outcome (ok, invalid output, fallback, error), and at most a short **redacted** preview. Tie user feedback (thumbs up or down) to the request id, so you can group it by prompt version and pull failing cases into the golden set.

### Common mistakes

- Trusting judge scores that were never compared with human labels.
- Judging pairs in one order only.
- Logging full prompts and replies (customer data) "temporarily".
- Counting every click as a vote, so one frustrated user who clicks down ten times outweighs nine happy ones.
- Flagging a prompt version as bad on three votes.
`, [
  quiz({
    slug: 'quiz-judge-trust',
    prompt: 'A team wants to use an LLM judge to grade "does this reply answer the customer\'s question?". What should they do before trusting its scores?',
    options: [
      'Use the largest model available as the judge',
      'Compare its grades with human labels on a sample',
      'Ask the judge to explain each grade at length',
      'Run it on the replies from its own model only',
    ],
    answer: 1,
    hints: ['How would you know whether the judge agrees with people at all?'],
    explanation: 'Agreement with human labels on a sample is the only evidence that the judge measures what you mean. A bigger model is not necessarily calibrated to your rubric, long explanations do not make a grade correct, and judging only its own family\'s output invites self-preference.',
    skills: ['testing'],
  }),
  flashcard({
    slug: 'card-position-bias',
    front: 'What is position bias in a pairwise LLM judge, and how do you correct for it?',
    back: 'The judge tends to prefer whichever answer appears in one position. Judge each pair twice with the order swapped, and count a win only when both runs agree; otherwise record a tie.',
    explanation: 'The swap turns a positional preference into a disagreement, which you can see and discount.',
  }),
  stepsEx({
    slug: 'worked-judge-calibration',
    title: 'Worked example: calibrating a judge',
    prompt: 'The team labels 50 replies by hand as "answers the question" or not, then runs the judge on the same 50.',
    steps: [
      {
        text: 'People marked 30 of the 50 as passing. The judge marked 42 as passing. They agree on 34 of the 50 replies.',
        question: 'What is the judge\'s agreement rate with the human labels?',
        options: ['60%', '68%', '84%', '71%'],
        answer: 1,
      },
      {
        text: '34 / 50 = **68%**. The judge also passes far more replies (42) than people do (30), so it is lenient: most disagreements are replies people failed and the judge passed.',
        question: 'What does that pattern suggest fixing first?',
        options: [
          'Nothing, since 68% is usually good enough',
          'The rubric: say what a failing reply looks like',
          'The sample: drop the replies people disagreed on',
          'The model: switch to a judge at temperature 1',
        ],
        answer: 1,
      },
      {
        text: 'A lenient judge usually has a vague rubric. The team rewrites it with concrete failure examples ("restates the question without answering", "answers a different question") and asks for pass/fail only, not a 1-10 score. On a **fresh** sample of 50 it now agrees on 45 (90%).',
        question: 'Why use a fresh sample for the second measurement?',
        options: [
          'The first sample was too small to be useful at all',
          'The rubric was tuned on the first one, so it is biased',
          'Judges remember the replies they have already graded',
          'Fresh samples always give a higher agreement rate',
        ],
        answer: 1,
      },
      {
        text: 'The rubric was rewritten while looking at the first sample\'s disagreements, so its score there is optimistic. A fresh sample measures how the judge will behave on new replies, exactly like a held-out test set.',
      },
    ],
    hints: ['Agreement is matching labels divided by the sample size.'],
    explanation: 'Calibration turns "the judge seems reasonable" into a number, and the direction of the disagreements points at the fix. Measuring again on held-out data keeps you from fooling yourself with a rubric fitted to the sample.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-pairwise',
    mode: 'text',
    prompt: 'Complete the rule for pairwise judging.',
    template: 'Judge each pair twice, with the answers in ___ order, and count a win only when both runs ___; otherwise record a ___.',
    blanks: [['swapped', 'reversed', 'opposite', 'switched'], ['agree', 'match'], ['tie', 'draw']],
    hints: ['The second run exists to catch a preference for a position.'],
    explanation: 'Swapping the order and requiring agreement cancels position bias; disagreement becomes a tie instead of a spurious win.',
  }),
  fnEx({
    slug: 'judge-agreement',
    title: 'Agreement between people and a judge',
    prompt: 'Export `agreement(human, judge)`. Both map reply id to a label. Compare only ids present in both. Return `{ compared, agreement, disagreements }`: `agreement` is the share of compared ids with equal labels, rounded to 2 decimals (`null` when nothing is compared), and `disagreements` lists the differing ids, sorted.',
    fn: 'agreement',
    starter: S('agreement(human, judge)'),
    solution: `export function agreement(human, judge) {
  const ids = Object.keys(human).filter((id) => Object.hasOwn(judge, id)).sort();
  const disagreements = ids.filter((id) => human[id] !== judge[id]);
  const rate = ids.length ? Math.round(((ids.length - disagreements.length) / ids.length) * 100) / 100 : null;
  return { compared: ids.length, agreement: rate, disagreements };
}`,
    cases: [
      { args: [{ r1: 'pass', r2: 'fail', r3: 'pass' }, { r1: 'pass', r2: 'pass', r3: 'pass' }], expect: { compared: 3, agreement: 0.67, disagreements: ['r2'] } },
      { args: [{ r1: 'pass', r2: 'fail' }, { r1: 'pass', r2: 'fail' }], expect: { compared: 2, agreement: 1, disagreements: [] } },
      { args: [{ r9: 'fail', r1: 'pass', r5: 'fail' }, { r5: 'pass', r9: 'pass', r1: 'pass', r7: 'fail' }], expect: { compared: 3, agreement: 0.33, disagreements: ['r5', 'r9'] }, label: 'only shared ids, sorted output' },
      { args: [{ r1: 'pass' }, { r2: 'pass' }], expect: { compared: 0, agreement: null, disagreements: [] }, label: 'edge: nothing in common' },
    ],
    hints: ['Collect the shared ids first with `Object.hasOwn`, then count the differing ones.', 'Return `null`, not 0, when nothing was compared: "no data" is not "never agrees".'],
    explanation: 'Agreement on shared items is the basic calibration number for a judge. Listing the disagreements matters as much as the rate, because reading them is how you find out whether the rubric, the judge or the human labels are wrong.',
    skills: ['testing', 'data-transformation'],
  }),
  codeEx({
    slug: 'pairwise-judge',
    title: 'Judge a pair in both orders',
    prompt: 'Export `async judgePair(judge, question, a, b)`. `judge(question, first, second)` is async and returns `"first"`, `"second"` or `"tie"`.\n\n- Call it twice: `(question, a, b)` and then `(question, b, a)`.\n- Translate each verdict into `"a"`, `"b"` or `"tie"` (in the second call, `"first"` means `b`).\n- Return the winner when both translated verdicts name the same answer; otherwise `"tie"`.\n- If either call returns anything other than the three verdicts, throw an `Error` with message `invalid verdict`.',
    starter: SA('judgePair(judge, question, a, b)'),
    solution: code`
      const VERDICTS = ['first', 'second', 'tie'];

      export async function judgePair(judge, question, a, b) {
        const v1 = await judge(question, a, b);
        const v2 = await judge(question, b, a);
        if (!VERDICTS.includes(v1) || !VERDICTS.includes(v2)) throw new Error('invalid verdict');
        const r1 = v1 === 'first' ? 'a' : v1 === 'second' ? 'b' : 'tie';
        const r2 = v2 === 'first' ? 'b' : v2 === 'second' ? 'a' : 'tie';
        return r1 === r2 && r1 !== 'tie' ? r1 : 'tie';
      }
    `,
    tests: (() => {
      const P = "const calls = []; const prefers = (word) => async (q, first, second) => { calls.push([first, second]); return first.includes(word) ? 'first' : second.includes(word) ? 'second' : 'tie'; };\n";
      return [
        t('a consistent preference wins', P + has('judgePair') + "assert.equal(await mod.judgePair(prefers('order #4411'), 'Where is my order?', 'Your order #4411 ships Friday.', 'We are looking into it.'), 'a'); assert.equal(await mod.judgePair(prefers('Friday'), 'q', 'Soon.', 'It ships Friday.'), 'b');"),
        t('judges both orders', P + "await mod.judgePair(prefers('x'), 'q', 'A-text', 'B-text'); assert.deepEqual(calls, [['A-text', 'B-text'], ['B-text', 'A-text']]);"),
        t('a judge that always picks the first position gives a tie', "const biased = async () => 'first'; assert.equal(await mod.judgePair(biased, 'q', 'A', 'B'), 'tie'); const biased2 = async () => 'second'; assert.equal(await mod.judgePair(biased2, 'q', 'A', 'B'), 'tie');"),
        t('one tie and one win is a tie', "let n = 0; const judge = async () => (++n === 1 ? 'first' : 'tie'); assert.equal(await mod.judgePair(judge, 'q', 'A', 'B'), 'tie');"),
        t('invalid verdicts throw', "const sloppy = async () => 'Answer A is better'; await assert.rejects(mod.judgePair(sloppy, 'q', 'A', 'B'), /invalid verdict/); let n = 0; const halfSloppy = async () => (++n === 1 ? 'first' : 'B, clearly'); await assert.rejects(mod.judgePair(halfSloppy, 'q', 'A', 'B'), /invalid verdict/, 'one invalid verdict is enough to refuse');"),
      ];
    })(),
    hints: ['Translate the second verdict with the positions swapped: there, `"first"` is `b`.', 'Only a non-tie verdict that is the same in both runs is a win.'],
    explanation: 'Running the swap is cheap insurance against the most common judge bias. A position-biased judge produces opposite translated verdicts, which become ties rather than fake wins, and refusing free-text verdicts keeps sloppy judge output from silently counting as one side.',
    skills: ['testing', 'async-control-flow'],
  }),
  fnEx({
    slug: 'log-record',
    title: 'A log record without customer data',
    prompt: 'Export `buildLogRecord(event)`. Return exactly `{ requestId, feature, promptVersion, model, latencyMs, inputTokens, outputTokens, outcome, preview }`, taking each field from `event` (use `null` when it is missing). `preview` is `event.userText` with every email address (`/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/g`) replaced by `[EMAIL]` **first**, then cut to its first 80 characters; `null` when there is no `userText`. Nothing else from `event` (keys, full prompts, replies) may appear.',
    fn: 'buildLogRecord',
    starter: S('buildLogRecord(event)'),
    solution: `const FIELDS = ['requestId', 'feature', 'promptVersion', 'model', 'latencyMs', 'inputTokens', 'outputTokens', 'outcome'];

export function buildLogRecord(event) {
  const record = {};
  for (const key of FIELDS) record[key] = event[key] ?? null;
  record.preview = typeof event.userText === 'string'
    ? event.userText.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/g, '[EMAIL]').slice(0, 80)
    : null;
  return record;
}`,
    cases: [
      { args: [{ requestId: 'req-1', feature: 'draft-reply', promptVersion: 'v8', model: 'small', latencyMs: 1830, inputTokens: 1200, outputTokens: 240, outcome: 'ok', userText: 'Please refund order 4411, email me at dana@acme.test', apiKey: 'sk-live-123', prompt: 'SYSTEM: ...', reply: 'Dear Dana' }], expect: { requestId: 'req-1', feature: 'draft-reply', promptVersion: 'v8', model: 'small', latencyMs: 1830, inputTokens: 1200, outputTokens: 240, outcome: 'ok', preview: 'Please refund order 4411, email me at [EMAIL]' } },
      { args: [{ requestId: 'req-2', outcome: 'fallback' }], expect: { requestId: 'req-2', feature: null, promptVersion: null, model: null, latencyMs: null, inputTokens: null, outputTokens: null, outcome: 'fallback', preview: null } },
      { args: [{ requestId: 'r', userText: 'x'.repeat(75) + ' dana.ruiz@example.com' }], expect: { requestId: 'r', feature: null, promptVersion: null, model: null, latencyMs: null, inputTokens: null, outputTokens: null, outcome: null, preview: 'x'.repeat(75) + ' [EMA' }, label: 'redact before truncating' },
      { args: [{ requestId: 'r', userText: 'y'.repeat(100) }], expect: { requestId: 'r', feature: null, promptVersion: null, model: null, latencyMs: null, inputTokens: null, outputTokens: null, outcome: null, preview: 'y'.repeat(80) }, label: 'boundary: 80 characters' },
      { args: [{ requestId: 'r', latencyMs: 0, inputTokens: 0, outcome: 'error' }], expect: { requestId: 'r', feature: null, promptVersion: null, model: null, latencyMs: 0, inputTokens: 0, outputTokens: null, outcome: 'error', preview: null }, label: 'zero is a value, not missing' },
    ],
    hints: ['Build the record from an explicit list of field names, never by copying `event`.', 'Use `??` so a 0 stays 0; replace emails before you `slice(0, 80)`.'],
    explanation: 'An allowlist of fields is the only reliable way to keep secrets and customer text out of logs: a blocklist misses the next field someone adds. Redacting before truncating matters because cutting first can leave a partial address (`dana.ru`) that no pattern recognises any more.',
    skills: ['privacy-engineering', 'observability'],
  }),
  spotEx({
    slug: 'spot-log-request',
    title: 'Customer data in the logs',
    difficulty: 1,
    prompt: 'A compliance review finds customer emails, phone numbers and full ticket bodies in the log search index, all from the draft-reply feature. Click the line that puts them there.',
    code: code`
      export async function draftReply(client, user, ticket) {
        const request = buildDraftRequest(ticket);
        const started = Date.now();
        const result = await client.complete(request);
        logger.info('draft generated', { user: user.id, ms: Date.now() - started, request });
        return result.text;
      }
    `,
    bugLines: [5],
    hints: ['What does `request` contain?'],
    explanation: 'The request holds the whole prompt, including the ticket body, so logging it copies customer data into every log store and backup. Log ids, the prompt version, latency, token counts and the outcome instead, and a redacted preview at most.',
    skills: ['privacy-engineering', 'debugging'],
  }),
  matchEx({
    slug: 'match-judge-biases',
    prompt: 'Match each LLM-judge problem with its mitigation.',
    pairs: [
      ['Prefers whichever answer is shown first', 'Judge both orders and require agreement'],
      ['Prefers longer answers', 'Narrow rubric that penalises padding'],
      ['Rates its own model family higher', 'Use a different judge, plus human spot checks'],
      ['Grades shift between runs', 'Temperature 0 and a pinned judge version'],
      ['Nobody knows if it matches people', 'Measure agreement with human labels'],
    ],
    hints: ['One mitigation is about measurement rather than about the judge\'s prompt.'],
    explanation: 'Each bias has a design answer, but none removes the need for calibration: agreement with human labels is the check that tells you whether the mitigations worked.',
  }),
  quiz({
    slug: 'quiz-feedback-votes',
    difficulty: 2,
    reviewOf: ref(M, 'judges-feedback', 'feedback-report'),
    prompt: 'Prompt v9 has 3 thumbs-down and 0 thumbs-up so far; v8 has 400 votes at 82% up. A dashboard flags v9 as "worse". What is the problem with that flag?',
    options: [
      'Thumbs-down votes should be weighted double',
      'Three votes are too few to compare to v8',
      'v9 should be compared with the golden set only',
      'Feedback is only meaningful at temperature 0',
    ],
    answer: 1,
    hints: ['How much would one more vote change v9\'s rate?'],
    explanation: 'With three votes, one more up-vote moves the rate by 25 points, so the "0% up" says almost nothing. Reports should require a minimum number of votes before flagging a version, and should count one vote per user per request so a single frustrated user cannot dominate.',
    skills: ['observability', 'testing'],
  }),
  fnEx({
    slug: 'feedback-report',
    title: 'Challenge: feedback per prompt version',
    difficulty: 3,
    prompt: 'Export `feedbackReport(votes, requests, { minVotes, minRate })`. `votes` is `[{ requestId, userId, vote, at }]` (`vote` is `"up"` or `"down"`, `at` a number); `requests` maps request id to `{ promptVersion }`.\n\n1. Ignore votes whose `vote` is neither `"up"` nor `"down"`, or whose `requestId` is not an **own** key of `requests`.\n2. Keep one vote per *(requestId, userId)*: the one with the largest `at` (on a tie, the later one in the list).\n3. Per prompt version, return `{ up, down, n, rate }` with `rate = up / n` rounded to 2 decimals.\n4. `flagged`: versions with `n >= minVotes` and `rate < minRate`, sorted.\n\nReturn `{ versions, flagged }`.',
    fn: 'feedbackReport',
    starter: S('feedbackReport(votes, requests, { minVotes, minRate })'),
    solution: `export function feedbackReport(votes, requests, { minVotes, minRate }) {
  const latest = new Map();
  for (const v of votes) {
    if (v.vote !== 'up' && v.vote !== 'down') continue;
    if (!Object.hasOwn(requests, v.requestId)) continue;
    const key = JSON.stringify([v.requestId, v.userId]);
    const seen = latest.get(key);
    if (!seen || v.at >= seen.at) latest.set(key, v);
  }
  const versions = {};
  for (const v of latest.values()) {
    const version = requests[v.requestId].promptVersion;
    const slot = versions[version] ?? (versions[version] = { up: 0, down: 0, n: 0, rate: 0 });
    slot[v.vote]++;
    slot.n++;
  }
  for (const slot of Object.values(versions)) slot.rate = Math.round((slot.up / slot.n) * 100) / 100;
  const flagged = Object.keys(versions).filter((k) => versions[k].n >= minVotes && versions[k].rate < minRate).sort();
  return { versions, flagged };
}`,
    cases: (() => {
      const requests = { r1: { promptVersion: 'v8' }, r2: { promptVersion: 'v8' }, r3: { promptVersion: 'v9' }, r4: { promptVersion: 'v9' } };
      return [
        { args: [[{ requestId: 'r1', userId: 'u1', vote: 'up', at: 1 }, { requestId: 'r2', userId: 'u2', vote: 'down', at: 2 }, { requestId: 'r3', userId: 'u1', vote: 'down', at: 3 }], requests, { minVotes: 2, minRate: 0.6 }], expect: { versions: { v8: { up: 1, down: 1, n: 2, rate: 0.5 }, v9: { up: 0, down: 1, n: 1, rate: 0 } }, flagged: ['v8'] } },
        { args: [[{ requestId: 'r3', userId: 'u1', vote: 'down', at: 1 }, { requestId: 'r3', userId: 'u1', vote: 'down', at: 2 }, { requestId: 'r3', userId: 'u1', vote: 'up', at: 9 }, { requestId: 'r4', userId: 'u2', vote: 'up', at: 3 }], requests, { minVotes: 1, minRate: 0.5 }], expect: { versions: { v9: { up: 2, down: 0, n: 2, rate: 1 } }, flagged: [] }, label: 'one vote per user per request, the latest wins' },
        { args: [[{ requestId: 'r1', userId: 'u1', vote: 'up', at: 5 }, { requestId: 'r1', userId: 'u1', vote: 'down', at: 2 }], requests, { minVotes: 1, minRate: 0.5 }], expect: { versions: { v8: { up: 1, down: 0, n: 1, rate: 1 } }, flagged: [] }, label: 'latest by time, not by list position' },
        { args: [[{ requestId: 'r1', userId: 'u1', vote: 'up', at: 5 }, { requestId: 'r1', userId: 'u1', vote: 'down', at: 5 }], requests, { minVotes: 1, minRate: 0.5 }], expect: { versions: { v8: { up: 0, down: 1, n: 1, rate: 0 } }, flagged: ['v8'] }, label: 'a tie in time goes to the later vote' },
        { args: [[{ requestId: 'nope', userId: 'u1', vote: 'down', at: 1 }, { requestId: 'r1', userId: 'u1', vote: 'meh', at: 1 }, { requestId: 'toString', userId: 'u1', vote: 'down', at: 1 }, { requestId: 'r2', userId: 'u3', vote: 'up', at: 1 }], requests, { minVotes: 1, minRate: 0.5 }], expect: { versions: { v8: { up: 1, down: 0, n: 1, rate: 1 } }, flagged: [] }, label: 'unknown requests and invalid votes are ignored' },
        { args: [[{ requestId: 'r1', userId: 'u1', vote: 'down', at: 1 }, { requestId: 'r1', userId: 'u2', vote: 'down', at: 1 }, { requestId: 'r2', userId: 'u1', vote: 'up', at: 1 }, { requestId: 'r3', userId: 'u1', vote: 'down', at: 1 }], requests, { minVotes: 3, minRate: 0.34 }], expect: { versions: { v8: { up: 1, down: 2, n: 3, rate: 0.33 }, v9: { up: 0, down: 1, n: 1, rate: 0 } }, flagged: ['v8'] }, label: 'minVotes keeps thin versions out of the flags' },
        { args: [[{ requestId: 'r1', userId: 'u1', vote: 'up', at: 1 }, { requestId: 'r2', userId: 'u1', vote: 'down', at: 1 }], requests, { minVotes: 2, minRate: 0.5 }], expect: { versions: { v8: { up: 1, down: 1, n: 2, rate: 0.5 } }, flagged: [] }, label: 'boundary: a rate equal to minRate is not flagged' },
        { args: [[{ requestId: 'r3', userId: 'u1', vote: 'up', at: 1 }, { requestId: 'r3', userId: 'u2', vote: 'up', at: 1 }, { requestId: 'r4', userId: 'u1', vote: 'down', at: 1 }], requests, { minVotes: 3, minRate: 0.67 }], expect: { versions: { v9: { up: 2, down: 1, n: 3, rate: 0.67 } }, flagged: [] }, label: 'rates round to the nearest hundredth' },
        { args: [[], requests, { minVotes: 1, minRate: 0.5 }], expect: { versions: {}, flagged: [] }, label: 'edge: no votes' },
      ];
    })(),
    hints: ['First pass: filter and deduplicate into a `Map` keyed by an unambiguous (requestId, userId) key, keeping the vote with the largest `at` (use `>=` so a later tie wins).', 'Second pass: count per prompt version; compute each rate once the counts are final.', 'Flag with `n >= minVotes && rate < minRate`, then sort.'],
    explanation: 'Deduplication is what makes feedback a measurement rather than a count of clicks: one user, one request, one (latest) opinion. Ignoring votes for unknown requests keeps forged or stale ids out, and the minimum-votes rule stops a version with three votes from being flagged on noise.',
    skills: ['observability', 'data-transformation'],
  }),
]);

export default module_(M, 'Evaluating LLM Features', [golden, judges]);
