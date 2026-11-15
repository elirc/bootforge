import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_kit.mjs';

const M = 'debugging-loop';

// ---------- Lesson 1: the scientific loop ----------

const scientific = lesson('scientific-method', 'The scientific debugging loop', `
## Debugging is an experiment, not a guess

When code misbehaves, the tempting move is to change something that *looks* suspicious and rerun. Sometimes that works. Often it hides the real cause, or it adds a second bug next to the first. Good debuggers follow a loop that works like a small science experiment:

1. **Observe.** Write down exactly what happened: the input, the output you got, and the output you expected.
2. **Reproduce.** Make the failure happen again on demand. A bug you cannot trigger is a bug you cannot confirm fixed.
3. **Hypothesize.** Propose one specific cause, such as "the divisor counts reviews that have no rating".
4. **Predict.** Say what an experiment will show if the hypothesis is right: "with \`[5, null]\` the result will be 2.5, not 5".
5. **Experiment.** Change or measure one thing only, then compare the result with your prediction.
6. **Conclude.** If the prediction failed, discard the hypothesis and pick another. If it held, fix the cause and rerun the original reproduction to verify.

The key distinction is **symptom versus cause**. The symptom is what you see ("the page shows NaN%"). The cause is the line that makes it happen ("we divide by an empty array's length"). Fixing the symptom, for example by hiding NaN in the template, leaves the cause in place to break something else.

### Worked example: NaN on the dashboard

\`\`\`js
function average(nums) {
  let total = 0;
  for (const n of nums) total += n;
  return total / nums.length;
}
\`\`\`

- **Observe:** the dashboard shows "NaN%" for a brand-new team.
- **Reproduce:** \`average([])\` returns \`NaN\`. That is a one-line reproduction.
- **Hypothesize:** "a new team has no scores, so we compute \`0 / 0\`".
- **Predict:** \`average([])\` is NaN, while \`average([50])\` is 50.
- **Experiment:** run both calls. The prediction holds.
- **Conclude:** the cause is dividing by zero items. The fix is a guard: return \`null\` for an empty list and let the page say "no data yet". Rerun both calls to verify.

### Common mistakes

- **Shotgun debugging**: changing several things at once. Even if the bug goes away you do not know which change fixed it.
- Stopping at the first explanation that *sounds* right without testing a prediction.
- Fixing where the error surfaces instead of where it is caused.
- Declaring victory without rerunning the original reproduction.
`, [
  quiz({
    slug: 'quiz-after-hypothesis',
    prompt: 'You suspect that a cart total is wrong because discounts are applied twice. What should you do next?',
    options: [
      'Predict what a specific input will produce if that is true, then run it',
      'Rewrite the discount function right away so the problem cannot happen again, then close the ticket',
      'Add try/catch around the checkout code',
      'Ask a teammate to look at the code instead',
    ],
    answer: 0,
    hints: ['A hypothesis is only useful once it makes a testable prediction.'],
    explanation: 'A hypothesis becomes useful when it predicts something you can check, such as "a $100 cart with a 10% discount will total $81". Rewriting code before confirming the cause is guessing, and it may leave the real bug in place.',
  }),
  flashcard({
    slug: 'card-symptom-vs-cause',
    front: 'What is the difference between a bug\'s **symptom** and its **cause**?',
    back: 'The symptom is what you observe, such as "the page shows NaN%". The cause is the code that produces it, such as "we divide by the length of an empty array". Fix the cause; hiding the symptom leaves the bug in place.',
    explanation: 'Many failed fixes patch the place where a bug becomes visible. Tracing back to the cause is what makes a fix stick.',
  }),
  stepsEx({
    slug: 'worked-wrong-average',
    title: 'Running the loop on a wrong average',
    prompt: 'A product page shows an average rating of 3.0 for reviews rated 5 and 4 plus one text-only review. Follow the loop.',
    steps: [
      { text: '**Observe.** Reviews are `[{ rating: 5 }, { rating: 4 }, { rating: null }]`. The page shows 3.0. You expected 4.5.',
        question: 'What is the best reproduction?', options: ['Call `averageRating` with exactly those three reviews', 'Reload the product page a few times', 'Read the whole reviews module top to bottom and note every place a rating is used'], answer: 0 },
      { text: '**Reproduce.** `averageRating([{ rating: 5 }, { rating: 4 }, { rating: null }])` returns 3. The bug is now one function call, independent of the page.',
        question: 'Which hypothesis explains 3 exactly?', options: ['The total is 9 but the divisor is 3, counting the null review', 'The ratings are being rounded down', 'The null rating is turned into 5 by a default value in the destructuring'], answer: 0 },
      { text: '**Hypothesize and predict.** If the divisor counts null reviews, then `[{ rating: 5 }, { rating: null }]` will give 2.5, and `[{ rating: 5 }]` will give 5.',
        question: 'The experiment returns 2.5 and 5. What do you conclude?', options: ['The hypothesis is supported: fix the divisor', 'Nothing yet: run ten more random inputs to be sure it is not chance', 'The rounding is also broken'], answer: 0 },
      { text: '**Conclude.** Count only reviews whose rating is a number, and return `null` when there are none. Then rerun the original three-review input: it now returns 4.5. Keep that input as a regression test.' },
    ],
    hints: ['Compute 9 divided by each possible divisor.'],
    explanation: 'The loop turned a vague "ratings look off" into one function call, a precise hypothesis, and a prediction that could have failed. Only after the prediction held did the fix happen, and the original reproduction confirmed it.',
  }),
  fnEx({
    slug: 'slugify-fix',
    title: 'Ticket: slugs keep a space',
    difficulty: 1,
    prompt:
      'Ticket #88: the post "My First Post" got the URL `/posts/my-first post`. The current `slugify` is in the starter.\n\n' +
      'Fix `slugify(title)` so it: lowercases, trims, turns every run of whitespace into a single `-`, and removes any character that is not `a-z`, `0-9`, or `-`.',
    fn: 'slugify',
    cases: [
      { args: ['My First Post'], expect: 'my-first-post' },
      { args: ['  Hello,   World! '], expect: 'hello-world' },
      { args: ['Debugging 101'], expect: 'debugging-101' },
      { args: ['one'], expect: 'one' },
    ],
    starter: code`
      export function slugify(title) {
        return title.toLowerCase().replace(' ', '-');
      }
    `,
    solution: code`
      export function slugify(title) {
        return title
          .toLowerCase()
          .trim()
          .replace(/\\s+/g, '-')
          .replace(/[^a-z0-9-]/g, '');
      }
    `,
    hints: ['With a string pattern, `replace` changes only the first match.', 'Use a regex with the `g` flag, then strip the remaining punctuation.'],
    explanation: '`String.prototype.replace` with a string pattern replaces only the first occurrence, which is why the second space survived. A global regex `/\\s+/g` handles every run of whitespace, and a second replace removes punctuation. Notice the reproduction was the ticket\'s own title.',
    format: 'debugging',
    skills: ['debugging'],
  }),
  fnEx({
    slug: 'average-rating-fix',
    title: 'Ticket: average ratings are too low',
    prompt:
      'Ticket #212: products with text-only reviews show averages that are too low, and products with no rated reviews show `NaN`.\n\n' +
      'Fix `averageRating(reviews)`. Ignore reviews whose `rating` is not a number. Return the average of the remaining ratings rounded to one decimal place (`Math.round(x * 10) / 10`), or `null` when there are none.',
    fn: 'averageRating',
    cases: [
      { args: [[{ rating: 5 }, { rating: 4 }, { rating: null }]], expect: 4.5 },
      { args: [[{ rating: 5 }, { rating: null }]], expect: 5 },
      { args: [[{ rating: 3 }, { rating: 4 }, { rating: 4 }]], expect: 3.7 },
      { args: [[]], expect: null },
      { args: [[{ rating: null }, {}]], expect: null },
    ],
    starter: code`
      export function averageRating(reviews) {
        let total = 0;
        for (const r of reviews) total += r.rating;
        return Math.round((total / reviews.length) * 10) / 10;
      }
    `,
    solution: code`
      export function averageRating(reviews) {
        const ratings = reviews.map((r) => r.rating).filter((n) => typeof n === 'number');
        if (ratings.length === 0) return null;
        const total = ratings.reduce((sum, n) => sum + n, 0);
        return Math.round((total / ratings.length) * 10) / 10;
      }
    `,
    hints: ['`5 + 4 + null` is 9, so the total is fine. Look at the divisor.', 'Filter to numeric ratings first, then divide by that filtered count.'],
    explanation: '`null` quietly becomes 0 in addition, so the total looked right while the divisor still counted the text-only review. Filtering first fixes both symptoms at their shared cause: the empty case becomes an explicit `null` instead of `0 / 0`.',
    format: 'debugging',
    skills: ['debugging', 'data-transformation'],
  }),
  fnEx({
    slug: 'format-duration-fix',
    title: 'Ticket: a 90-second call shows 2 minutes',
    prompt:
      'Ticket #301: a 90-second support call is shown as `"2m 30s"`, and a 59-second call as `"1m 59s"`.\n\n' +
      'Fix `formatDuration(ms)` so it returns whole minutes and zero-padded seconds, like `"1m 30s"` or `"0m 07s"`. Partial seconds are dropped.',
    fn: 'formatDuration',
    cases: [
      { args: [90000], expect: '1m 30s' },
      { args: [59000], expect: '0m 59s' },
      { args: [7500], expect: '0m 07s' },
      { args: [600000], expect: '10m 00s' },
      { args: [0], expect: '0m 00s' },
    ],
    starter: code`
      export function formatDuration(ms) {
        const totalSeconds = Math.floor(ms / 1000);
        const minutes = Math.round(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        return minutes + 'm ' + String(seconds).padStart(2, '0') + 's';
      }
    `,
    solution: code`
      export function formatDuration(ms) {
        const totalSeconds = Math.floor(ms / 1000);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        return minutes + 'm ' + String(seconds).padStart(2, '0') + 's';
      }
    `,
    hints: ['Both bad examples are exactly one minute too high. Which operation could add a minute?', '`Math.round(1.5)` is 2.'],
    explanation: 'Both symptoms share one cause: `Math.round` rounds 1.5 and 0.98 minutes up. Whole minutes need `Math.floor`. The seconds were already right, which is a clue worth noticing: only one part of the output was wrong, so only one line needed to change.',
    format: 'debugging',
    skills: ['debugging'],
  }),
  codeEx({
    slug: 'parse-quantity-fix',
    title: 'Ticket: quantity 0 becomes 1',
    prompt:
      'Ticket #77: setting a cart line to quantity `"0"` (to remove it) leaves quantity 1.\n\n' +
      'Fix `parseQuantity(input)`:\n\n' +
      '- `undefined`, `null`, or a string that is empty after trimming returns the default `1`.\n' +
      '- A string holding a whole number from 0 up (after trimming) returns that number, including `0`.\n' +
      '- Anything else (`"abc"`, `"2.5"`, `"-1"`, `"3 apples"`) throws a `RangeError`.',
    starter: code`
      export function parseQuantity(input) {
        return Number(input) || 1;
      }
    `,
    solution: code`
      export function parseQuantity(input) {
        if (input === undefined || input === null) return 1;
        const text = String(input).trim();
        if (text === '') return 1;
        if (!/^\\d+$/.test(text)) throw new RangeError('invalid quantity: ' + input);
        return Number(text);
      }
    `,
    tests: [
      t('zero is a real quantity', `${has('parseQuantity')}
        assert.equal(mod.parseQuantity('0'), 0);
        assert.equal(mod.parseQuantity(' 3 '), 3);
        assert.equal(mod.parseQuantity('12'), 12);`),
      t('missing input uses the default', `${has('parseQuantity')}
        assert.equal(mod.parseQuantity(undefined), 1);
        assert.equal(mod.parseQuantity(null), 1);
        assert.equal(mod.parseQuantity('   '), 1);`),
      t('junk throws RangeError', `${has('parseQuantity')}
        for (const bad of ['abc', '2.5', '-1', '3 apples']) assert.throws(() => mod.parseQuantity(bad), RangeError, 'expected RangeError for ' + bad);`),
    ],
    hints: ['`0 || 1` is 1. Which values does `||` treat as missing?', 'Handle the "missing" cases explicitly, then validate the digits with a regex.'],
    explanation: '`||` falls back for every falsy value, and `0` is falsy, so a real quantity of zero was replaced by the default. The fix separates "no value given" from "the value zero", and it also stops `Number("")` (which is 0) and junk like `"abc"` from slipping through.',
    format: 'debugging',
    skills: ['debugging', 'crud-validation'],
  }),
  fnEx({
    slug: 'evaluate-hypotheses',
    title: 'Eliminate refuted hypotheses',
    prompt:
      'Keeping a written list of hypotheses stops you from re-testing ideas you already ruled out. Export `evaluateHypotheses(hypotheses, observations)`.\n\n' +
      '- Each hypothesis is `{ id, predicts }`, where `predicts` maps an experiment id to `"pass"` or `"fail"`.\n' +
      '- `observations` maps experiment ids to the result that actually happened.\n' +
      '- A hypothesis is **refuted** when it predicts a result for an observed experiment and the observation differs. Making no prediction for an experiment does not refute it.\n\n' +
      'Return the ids of the hypotheses that are not refuted, in their original order.',
    fn: 'evaluateHypotheses',
    cases: [
      { args: [[{ id: 'cache', predicts: { 'cold-start': 'pass', 'warm': 'fail' } }, { id: 'timezone', predicts: { 'utc-server': 'pass', 'warm': 'fail' } }, { id: 'rounding', predicts: { 'warm': 'pass' } }], { warm: 'fail' }], expect: ['cache', 'timezone'] },
      { args: [[{ id: 'cache', predicts: { 'cold-start': 'pass', 'warm': 'fail' } }, { id: 'timezone', predicts: { 'utc-server': 'pass', 'warm': 'fail' } }], { warm: 'fail', 'utc-server': 'fail' }], expect: ['cache'] },
      { args: [[{ id: 'a', predicts: {} }, { id: 'b', predicts: { x: 'pass' } }], { x: 'fail' }], expect: ['a'] },
      { args: [[{ id: 'a', predicts: { x: 'pass' } }], {}], expect: ['a'] },
    ],
    starter: S('evaluateHypotheses(hypotheses, observations)'),
    solution: code`
      export function evaluateHypotheses(hypotheses, observations) {
        return hypotheses
          .filter((h) => Object.entries(observations).every(([exp, result]) => !(exp in h.predicts) || h.predicts[exp] === result))
          .map((h) => h.id);
      }
    `,
    hints: ['For each hypothesis, look at every observation.', 'Skip observations the hypothesis makes no prediction about.'],
    explanation: 'An observation only counts against a hypothesis that committed to a different result. Ideas that made no prediction survive, because the experiment said nothing about them. This is the bookkeeping behind "rule things out", and it keeps you from circling back to dead ends.',
    skills: ['debugging'],
  }),
  fnEx({
    slug: 'best-experiment',
    title: 'Pick the most informative experiment',
    prompt:
      'The best next experiment is the one whose result rules out the most hypotheses no matter how it comes out. Export `bestExperiment(hypotheses, experiments)`.\n\n' +
      '- `hypotheses` have the same shape as before: `{ id, predicts }`.\n' +
      '- For each experiment id in `experiments`, count how many hypotheses predict `"pass"` and how many predict `"fail"`. Its score is the smaller of the two counts.\n' +
      '- Return the experiment with the highest score. Break ties by the order in `experiments`. If every score is 0, return `null` (no experiment can tell the hypotheses apart).',
    fn: 'bestExperiment',
    cases: [
      { args: [[{ id: 'h1', predicts: { e1: 'pass', e2: 'pass' } }, { id: 'h2', predicts: { e1: 'pass', e2: 'pass' } }, { id: 'h3', predicts: { e1: 'fail', e2: 'fail' } }, { id: 'h4', predicts: { e1: 'pass', e2: 'fail' } }], ['e1', 'e2']], expect: 'e2' },
      { args: [[{ id: 'h1', predicts: { e1: 'pass', e2: 'fail' } }, { id: 'h2', predicts: { e1: 'fail', e2: 'pass' } }], ['e1', 'e2']], expect: 'e1' },
      { args: [[{ id: 'h1', predicts: { e1: 'pass' } }, { id: 'h2', predicts: { e1: 'pass' } }], ['e1']], expect: null },
      { args: [[{ id: 'h1', predicts: { e2: 'pass' } }, { id: 'h2', predicts: { e2: 'fail', e3: 'fail' } }, { id: 'h3', predicts: { e3: 'pass' } }], ['e3', 'e2']], expect: 'e3' },
    ],
    starter: S('bestExperiment(hypotheses, experiments)'),
    solution: code`
      export function bestExperiment(hypotheses, experiments) {
        let best = null;
        let bestScore = 0;
        for (const exp of experiments) {
          let pass = 0;
          let fail = 0;
          for (const h of hypotheses) {
            if (h.predicts[exp] === 'pass') pass++;
            else if (h.predicts[exp] === 'fail') fail++;
          }
          const score = Math.min(pass, fail);
          if (score > bestScore) {
            best = exp;
            bestScore = score;
          }
        }
        return best;
      }
    `,
    hints: ['An experiment that every hypothesis agrees on teaches you nothing.', 'Track the best score so far and replace it only on a strictly higher score, so ties keep the earlier experiment.'],
    explanation: 'An experiment where all hypotheses predict the same result cannot eliminate any of them. Maximizing the smaller side guarantees progress in the worst case, which is the same idea that makes bisection fast: each test should split the possibilities as evenly as it can.',
    skills: ['debugging'],
    reviewOf: ref(M, 'scientific-method', 'diagnose'),
  }),
  parsonsEx({
    slug: 'parsons-failure-rate',
    title: 'Measure how often it fails',
    prompt: 'Before you can reproduce an intermittent bug, measure it. Arrange `failureRate(fn, runs)` so it calls `fn(i)` for each run, counts the runs that throw, and returns the fraction that failed.',
    lines: [
      'function failureRate(fn, runs) {',
      '  let failures = 0;',
      '  for (let i = 0; i < runs; i++) {',
      '    try {',
      '      fn(i);',
      '    } catch {',
      '      failures++;',
      '    }',
      '  }',
      '  return failures / runs;',
      '}',
    ],
    distractors: ['  return failures;'],
    hints: ['The counter must exist before the loop and be read after it.', 'The prompt asks for a fraction, not a count.'],
    explanation: 'The counter starts at 0, every throwing run increments it inside the `catch`, and the fraction is computed only after all runs finish. Knowing "fails 3% of the time" turns a vague flaky bug into something you can tell is fixed: run it again and the rate should be 0.',
  }),
  spotEx({
    slug: 'spot-average-loop',
    title: 'The average is NaN',
    prompt: '`average([2, 4])` returns `NaN` instead of `3`. Click the line that causes it.',
    code: code`
      function average(nums) {
        let total = 0;
        for (let i = 0; i <= nums.length; i++) {
          total += nums[i];
        }
        return total / nums.length;
      }`,
    bugLines: [3],
    hints: ['How many times does the loop body run for a two-element array?'],
    explanation: 'With `<=`, the loop runs one extra time and reads `nums[2]`, which is `undefined`. Adding `undefined` to a number gives `NaN`, and NaN spreads through the rest of the math. The symptom appears in the return value, but the cause is the loop bound.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-coupon-percent',
    title: 'Free orders',
    prompt: 'A 10% coupon makes every order free: `priceAfterCoupon(50, { percent: 10 })` returns `0` instead of `45`. Click the line that causes it.',
    code: code`
      function priceAfterCoupon(price, coupon) {
        if (!coupon) return price;
        const off = price * coupon.percent;
        return Math.max(0, price - off);
      }`,
    bugLines: [3],
    hints: ['Compute `off` for a price of 50 by hand.'],
    explanation: 'The coupon stores `10` meaning 10%, but line 3 multiplies by 10 instead of 0.10, so `off` is 500. `Math.max(0, ...)` on line 4 then hides the negative total by clamping it to zero. That clamp is a symptom-hider: without it the bug would have shown up as an obviously wrong negative price.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-loop-steps',
    title: 'Steps of the loop',
    prompt: 'Match each step of the debugging loop with what you actually do in it.',
    pairs: [
      ['Observe', 'Write down the input, the actual output, and the expected output'],
      ['Reproduce', 'Make the failure happen again on demand'],
      ['Hypothesize', 'Name one specific possible cause'],
      ['Predict', 'State what a test will show if that cause is real'],
      ['Experiment', 'Change or measure exactly one thing'],
      ['Conclude', 'Keep or drop the idea, then fix and rerun the repro'],
    ],
    hints: ['A prediction comes before the experiment that tests it.'],
    explanation: 'Each step feeds the next. Skipping "predict" is the most common shortcut, and it is the one that makes experiments meaningless: if you never said what you expected, any result can feel like confirmation.',
  }),
  codeEx({
    slug: 'diagnose',
    title: 'Challenge: automate the loop',
    difficulty: 3,
    prompt:
      'Combine elimination and experiment selection into a loop. Export `diagnose(hypotheses, experiments, run)`.\n\n' +
      '- `hypotheses` are `{ id, predicts }` as before; `experiments` is a list of experiment ids; `run(expId)` performs an experiment and returns `"pass"` or `"fail"`.\n' +
      '- Repeat while more than one hypothesis remains: among experiments **not yet run**, pick the one with the highest score (the smaller of its pass and fail prediction counts over the remaining hypotheses, ties by list order). If no experiment scores above 0, stop. Otherwise run it, record its id, and drop every remaining hypothesis that predicted a different result. Hypotheses with no prediction for it stay.\n' +
      '- Return `{ culprit, remaining, ran }`: `culprit` is the id of the single remaining hypothesis, or `null` if zero or several remain; `remaining` is the list of remaining ids in original order; `ran` is the experiment ids in the order they were run.',
    starter: S('diagnose(hypotheses, experiments, run)'),
    solution: code`
      function score(hypotheses, exp) {
        let pass = 0;
        let fail = 0;
        for (const h of hypotheses) {
          if (h.predicts[exp] === 'pass') pass++;
          else if (h.predicts[exp] === 'fail') fail++;
        }
        return Math.min(pass, fail);
      }

      export function diagnose(hypotheses, experiments, run) {
        let remaining = [...hypotheses];
        const ran = [];
        while (remaining.length > 1) {
          let best = null;
          let bestScore = 0;
          for (const exp of experiments) {
            if (ran.includes(exp)) continue;
            const s = score(remaining, exp);
            if (s > bestScore) {
              best = exp;
              bestScore = s;
            }
          }
          if (best === null) break;
          const result = run(best);
          ran.push(best);
          remaining = remaining.filter((h) => !(best in h.predicts) || h.predicts[best] === result);
        }
        return {
          culprit: remaining.length === 1 ? remaining[0].id : null,
          remaining: remaining.map((h) => h.id),
          ran,
        };
      }
    `,
    tests: [
      t('narrows four hypotheses to one', `${has('diagnose')}
        const hs = [
          { id: 'stale-cache', predicts: { 'clear-cache': 'pass', 'old-build': 'fail', 'utc-tz': 'fail' } },
          { id: 'timezone', predicts: { 'clear-cache': 'fail', 'old-build': 'fail', 'utc-tz': 'pass' } },
          { id: 'new-dependency', predicts: { 'clear-cache': 'fail', 'old-build': 'pass', 'utc-tz': 'fail' } },
          { id: 'bad-data', predicts: { 'clear-cache': 'fail', 'old-build': 'fail', 'utc-tz': 'fail' } },
        ];
        const truth = { 'clear-cache': 'fail', 'old-build': 'fail', 'utc-tz': 'pass' };
        const calls = [];
        const out = mod.diagnose(hs, ['clear-cache', 'old-build', 'utc-tz'], (e) => { calls.push(e); return truth[e]; });
        assert.equal(out.culprit, 'timezone');
        assert.deepStrictEqual(out.remaining, ['timezone']);
        assert.deepStrictEqual(out.ran, calls, 'ran must list every experiment you ran, in order');
        assert.deepStrictEqual(out.ran, ['clear-cache', 'old-build', 'utc-tz']);`),
      t('stops when nothing can split the remaining hypotheses', `${has('diagnose')}
        const hs = [
          { id: 'a', predicts: { x: 'fail', y: 'pass' } },
          { id: 'b', predicts: { x: 'fail', y: 'pass' } },
          { id: 'c', predicts: { x: 'pass' } },
        ];
        const out = mod.diagnose(hs, ['x', 'y'], () => 'fail');
        assert.deepStrictEqual(out, { culprit: null, remaining: ['a', 'b'], ran: ['x'] });`),
      t('never reruns an experiment and handles elimination of everything', `${has('diagnose')}
        const hs = [{ id: 'a', predicts: { x: 'pass' } }, { id: 'b', predicts: { x: 'fail' } }];
        let n = 0;
        const out = mod.diagnose(hs, ['x', 'x2'], () => { n++; return 'pass'; });
        assert.deepStrictEqual(out, { culprit: 'a', remaining: ['a'], ran: ['x'] });
        assert.equal(n, 1);
        const keep = mod.diagnose([{ id: 'only', predicts: {} }], ['x'], () => { throw new Error('should not run'); });
        assert.deepStrictEqual(keep, { culprit: 'only', remaining: ['only'], ran: [] });`),
      t('hypotheses with no prediction survive an experiment', `${has('diagnose')}
        const hs = [
          { id: 'a', predicts: { e1: 'pass', e2: 'pass' } },
          { id: 'b', predicts: { e1: 'fail' } },
          { id: 'c', predicts: { e2: 'fail' } },
        ];
        const truth = { e1: 'fail', e2: 'fail' };
        const out = mod.diagnose(hs, ['e1', 'e2'], (e) => truth[e]);
        assert.deepStrictEqual(out.ran, ['e1']);
        assert.deepStrictEqual(out.remaining, ['b', 'c']);
        assert.equal(out.culprit, null);`),
    ],
    hints: ['Write a `score(remaining, exp)` helper first; it is the same counting as `bestExperiment`.', 'Recompute scores against the *remaining* hypotheses on every round, skipping experiments already in `ran`.', 'Filter with `!(exp in h.predicts) || h.predicts[exp] === result`.'],
    explanation: 'This is the scientific loop as code: choose the experiment that best splits the live hypotheses, run it, and eliminate what it contradicts. The "stop when nothing splits" rule matters in real debugging too. When your experiments cannot tell two ideas apart, you need a new experiment, not another run of an old one.',
    skills: ['debugging'],
  }),
]);

// ---------- Lesson 2: minimal reproductions ----------

const minimalRepro = lesson('minimal-repro', 'Minimal reproductions', `
## Shrink the problem until the cause is obvious

A **minimal reproduction** (a "repro") is the smallest program and input that still shows the bug. It is the most valuable thing you can make while debugging. A 5-line repro runs in milliseconds, fits in a bug report, becomes a regression test, and usually points straight at the cause, because everything irrelevant has been removed.

You shrink in two directions:

- **Shrink the input.** Remove rows, characters, or object keys, keeping each removal only if the bug still happens.
- **Shrink the code.** Delete unrelated calls, replace the database with a literal array, inline configuration. Each deletion either keeps the bug (keep it deleted) or makes it vanish (you just learned the deleted part matters).

A repro must also be **deterministic**. Replace \`Date.now()\` with an injected clock, \`Math.random()\` with a seeded generator, and network calls with fakes that return recorded data. A repro that fails "sometimes" is not finished yet.

### Worked example: greedy shrinking

\`\`\`js
function reduceList(items, stillFails) {
  let current = [...items];
  let i = 0;
  while (i < current.length) {
    const candidate = current.filter((_, j) => j !== i);
    if (stillFails(candidate)) current = candidate;
    else i++;
  }
  return current;
}
\`\`\`

Try removing item \`i\`. If the smaller list still fails, keep it and **do not** advance \`i\`, because a new item has slid into position \`i\`. If removing it made the bug vanish, that item is needed, so move on. With \`[1, 3, 5, 7, 9]\` and a bug that needs both 3 and 7, this ends at \`[3, 7]\`.

Removing one item at a time costs one test per item. **Delta debugging** (\`ddmin\`) is faster on big inputs: it first tries removing large chunks, then halves the chunk size only when it has to.

### Common mistakes

- Shrinking two things at once and not knowing which change made the bug disappear.
- Accepting a "repro" that needs the whole app, a live database, or a lucky timing.
- Keeping a removal that changed the *kind* of failure (a new error is a different bug). Check that the same symptom remains.
- Throwing the repro away after the fix instead of turning it into a test.
`, [
  quiz({
    slug: 'quiz-why-minimal',
    prompt: 'A bug appears in a 2,000-line checkout page. Why spend time reducing it to a 6-line script first?',
    options: [
      'Fewer moving parts make the cause easier to see, and the script becomes a fast regression test',
      'Short scripts run in a different JavaScript engine that has fewer bugs',
      'Bug trackers reject reports longer than one screen',
      'The bug will usually disappear, so you can close the ticket',
    ],
    answer: 0,
    hints: ['Think about what each removed line tells you.'],
    explanation: 'Every line you can delete while keeping the bug is a line that cannot be the cause. What remains is small enough to reason about, to share, and to keep as a test that fails before the fix and passes after it.',
  }),
  outputEx({
    slug: 'output-greedy-shrink',
    title: 'Watch a list shrink',
    prompt: 'This greedy reducer keeps any removal that still fails. Predict exactly what it prints.',
    code: code`
      const fails = (arr) => arr.includes(3) && arr.includes(7);
      let input = [1, 3, 5, 7, 9];
      let i = 0;
      while (i < input.length) {
        const candidate = input.filter((_, j) => j !== i);
        if (fails(candidate)) {
          input = candidate;
          console.log('removed ->', input.join(','));
        } else {
          i++;
        }
      }
      console.log('minimal:', input.join(','));
    `,
    hints: ['Removing 1 keeps both 3 and 7. Removing 3 does not.', 'After a successful removal, `i` stays where it is.'],
    explanation: 'Removing 1 keeps the failure, so `[3,5,7,9]` is kept with `i` still 0. Removing 3 breaks the failure, so `i` moves to 1. Removing 5 keeps it, giving `[3,7,9]`; removing 7 does not; removing 9 does, leaving `[3,7]`.',
  }),
  stepsEx({
    slug: 'worked-csv-repro',
    title: 'From a 5,000-row file to one line',
    prompt: 'An import job crashes on a customer\'s 5,000-row CSV with `TypeError: Cannot read properties of undefined (reading \'trim\')`. Shrink it.',
    steps: [
      { text: 'Running the import on the full file crashes every time, so the bug reproduces. Reading 5,000 rows by eye is hopeless.',
        question: 'What is the fastest first move?', options: ['Split the file in half and test each half', 'Delete rows one at a time from the top until it stops crashing', 'Add a console.log to every function'], answer: 0 },
      { text: 'Rows 1 to 2,500 import fine; rows 2,501 to 5,000 crash. Keep halving the failing half. After about 12 rounds you are down to one row: `"Smith, Jr.",42,gold`.',
        question: 'The row has three columns. What do you try next?', options: ['Remove columns one at a time while it still crashes', 'Guess that the number 42 in row 7 is the problem and patch the parser for it', 'Rewrite the whole CSV parser'], answer: 0 },
      { text: 'Removing `gold` and `42` still crashes. The minimal input is the single field `"Smith, Jr."`. Now shrink the code: call the line parser directly with that string, without the import job, database, or file reading.',
        question: 'What does the tiny repro suggest?', options: ['The parser splits on every comma, even inside quotes, so it sees too many fields', 'The file encoding is wrong', 'The database column is too short, so names with periods and commas are rejected on insert'], answer: 0 },
      { text: 'The repro is `parseCsvLine(\'"Smith, Jr.",42\')`. It returns `[\'"Smith\', \' Jr."\', \'42\']`, so the column mapping is shifted and a later field is `undefined`. That is where `.trim()` crashed. Fix the parser to respect quotes, and keep the one-line repro as a regression test.' },
    ],
    hints: ['Halving finds one bad row among 5,000 in about 13 tests.'],
    explanation: 'Halving the input found the trigger in a dozen runs, and shrinking columns and code turned it into a one-call repro. The crash surfaced in a `.trim()` call far from the cause; only the minimal input made the real cause, splitting inside quotes, visible.',
  }),
  codeEx({
    slug: 'reduce-list',
    title: 'Greedy input reducer',
    prompt:
      'Export `reduceList(items, stillFails)` that shrinks a failing input one item at a time.\n\n' +
      '- Try removing each item in turn. If `stillFails(smallerList)` returns `true`, keep the smaller list (and try the same position again, since a new item slid into it). Otherwise keep the item and move on.\n' +
      '- Repeat full passes until a pass removes nothing, then return the result.\n' +
      '- Do not mutate `items`. Pass `stillFails` a new array each time.\n\n' +
      'The result is **1-minimal**: removing any single remaining item makes the failure disappear.',
    starter: S('reduceList(items, stillFails)'),
    solution: code`
      export function reduceList(items, stillFails) {
        let current = [...items];
        let changed = true;
        while (changed) {
          changed = false;
          let i = 0;
          while (i < current.length) {
            const candidate = current.filter((_, j) => j !== i);
            if (stillFails(candidate)) {
              current = candidate;
              changed = true;
            } else {
              i++;
            }
          }
        }
        return current;
      }
    `,
    tests: [
      t('finds the two items a bug needs', `${has('reduceList')}
        const input = [1, 2, 3, 4, 5, 6, 7, 8];
        const out = mod.reduceList(input, (l) => l.includes(3) && l.includes(6));
        assert.deepStrictEqual(out, [3, 6]);
        assert.deepStrictEqual(input, [1, 2, 3, 4, 5, 6, 7, 8], 'do not mutate the input');`),
      t('works for a predicate that is not about specific items', `${has('reduceList')}
        assert.deepStrictEqual(mod.reduceList([5, 1, 5, 2], (l) => l.reduce((a, b) => a + b, 0) >= 10), [5, 5]);`),
      t('repeats passes until nothing more can go', `${has('reduceList')}
        // 'a' can only be removed once 'b' is gone, and 'b' comes after 'a'.
        const fails = (l) => l.includes('x') && (l.includes('a') || !l.includes('b'));
        assert.deepStrictEqual(mod.reduceList(['a', 'b', 'x'], fails), ['x']);`),
      t('result is 1-minimal', `${has('reduceList')}
        const fails = (l) => l.filter((n) => n % 3 === 0).length >= 2;
        const out = mod.reduceList([1, 3, 4, 6, 7, 9, 10], fails);
        assert.ok(fails(out), 'the result must still fail');
        for (let i = 0; i < out.length; i++) assert.ok(!fails(out.filter((_, j) => j !== i)), 'removing any single item must make it pass');
        assert.deepStrictEqual(out, [6, 9]);`),
    ],
    hints: ['After a successful removal, do not advance the index.', 'Wrap the pass in an outer loop that stops when a pass changes nothing.'],
    explanation: 'One pass is not always enough: removing a later item can make an earlier item removable. Repeating passes until nothing changes guarantees 1-minimality, which is the property that makes a repro trustworthy: every remaining item is necessary.',
    skills: ['debugging'],
    reviewOf: ref(M, 'minimal-repro', 'ddmin'),
  }),
  codeEx({
    slug: 'shrink-object',
    title: 'Shrink a failing config object',
    prompt:
      'Bugs often hide in large JSON configs or request bodies. Export `shrinkObject(obj, stillFails)` that removes keys while the failure remains.\n\n' +
      '1. Work on a deep copy; never mutate `obj`.\n' +
      '2. For each top-level key in order, try deleting it. Keep the deletion if `stillFails(copyOfWholeObject)` is still `true`.\n' +
      '3. Then, for each remaining key whose value is a plain object (not an array, not `null`), apply the same process to that nested object (recursively), still testing the **whole** object each time.\n' +
      '4. Return the shrunk object.\n\n' +
      'Always pass `stillFails` a fresh deep copy, so the predicate cannot keep references to your working object.',
    starter: S('shrinkObject(obj, stillFails)'),
    solution: code`
      const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

      export function shrinkObject(obj, stillFails) {
        const root = structuredClone(obj);
        const shrinkAt = (target) => {
          for (const key of Object.keys(target)) {
            const saved = target[key];
            delete target[key];
            if (!stillFails(structuredClone(root))) target[key] = saved;
          }
          for (const key of Object.keys(target)) {
            if (isPlain(target[key])) shrinkAt(target[key]);
          }
        };
        shrinkAt(root);
        return root;
      }
    `,
    tests: [
      t('keeps only the path the bug needs', `${has('shrinkObject')}
        const config = { name: 'shop', port: 8080, db: { host: 'x', pool: { min: 1, max: 0 }, ssl: true }, flags: ['a'] };
        const fails = (c) => c.db?.pool?.max === 0;
        const out = mod.shrinkObject(config, fails);
        assert.deepStrictEqual(out, { db: { pool: { max: 0 } } });
        assert.equal(config.port, 8080, 'do not mutate the input');
        assert.equal(config.db.pool.min, 1, 'do not mutate nested input objects');`),
      t('keeps keys that are needed together', `${has('shrinkObject')}
        const fails = (c) => c.mode === 'strict' && c.retries > 3;
        assert.deepStrictEqual(mod.shrinkObject({ a: 1, mode: 'strict', b: 2, retries: 5 }, fails), { mode: 'strict', retries: 5 });`),
      t('arrays are values, not recursed into', `${has('shrinkObject')}
        const fails = (c) => Array.isArray(c.items) && c.items.length === 3;
        assert.deepStrictEqual(mod.shrinkObject({ items: [1, 2, 3], other: { x: 1 } }, fails), { items: [1, 2, 3] });`),
      t('passes a fresh copy to the predicate each time', `${has('shrinkObject')}
        const seen = [];
        const fails = (c) => { seen.push(c); return 'k' in c; };
        mod.shrinkObject({ k: 1, j: 2 }, fails);
        assert.ok(seen.length >= 2);
        assert.notEqual(seen[0], seen[1], 'each call needs its own copy');`),
    ],
    hints: ['`structuredClone` makes deep copies.', 'Delete, test the whole root, and restore the key if the failure vanished.', 'Recurse into remaining plain-object values after the top-level pass.'],
    explanation: 'This is input shrinking for structured data. Deleting top-level keys first removes the biggest chunks cheaply, and recursing afterward trims inside the keys that survived. The result names exactly the settings the bug depends on, which is usually most of the diagnosis.',
    skills: ['debugging', 'recursion'],
  }),
  codeEx({
    slug: 'seeded-random',
    title: 'A seeded random generator',
    prompt:
      'A test that uses `Math.random()` cannot replay a failure. Export `createSeededRandom(seed)` returning `{ next(), int(min, max) }`, using the Park-Miller generator:\n\n' +
      '- Start with `state = seed % 2147483647`; if that is `<= 0`, add `2147483646`.\n' +
      '- `next()`: set `state = (state * 48271) % 2147483647` and return `state / 2147483647` (a number between 0 and 1).\n' +
      '- `int(min, max)`: a whole number from `min` to `max` inclusive: `min + Math.floor(next() * (max - min + 1))`.\n\n' +
      'Two generators with the same seed must produce the same sequence.',
    starter: S('createSeededRandom(seed)'),
    solution: code`
      export function createSeededRandom(seed) {
        let state = seed % 2147483647;
        if (state <= 0) state += 2147483646;
        const next = () => {
          state = (state * 48271) % 2147483647;
          return state / 2147483647;
        };
        return {
          next,
          int(min, max) {
            return min + Math.floor(next() * (max - min + 1));
          },
        };
      }
    `,
    tests: [
      t('exact first values', `${has('createSeededRandom')}
        const r = mod.createSeededRandom(1);
        assert.equal(r.next(), 48271 / 2147483647);
        assert.equal(r.next(), ((48271 * 48271) % 2147483647) / 2147483647);`),
      t('same seed, same sequence; different seed, different sequence', `${has('createSeededRandom')}
        const a = mod.createSeededRandom(42), b = mod.createSeededRandom(42), c = mod.createSeededRandom(43);
        const sa = Array.from({ length: 5 }, () => a.next());
        const sb = Array.from({ length: 5 }, () => b.next());
        const sc = Array.from({ length: 5 }, () => c.next());
        assert.deepStrictEqual(sa, sb);
        assert.notDeepStrictEqual(sa, sc);
        for (const v of sa) assert.ok(v > 0 && v < 1);`),
      t('int stays in range and seed 0 still works', `${has('createSeededRandom')}
        const r = mod.createSeededRandom(7);
        const seen = new Set();
        for (let i = 0; i < 500; i++) { const n = r.int(1, 6); assert.ok(Number.isInteger(n) && n >= 1 && n <= 6); seen.add(n); }
        assert.equal(seen.size, 6);
        const z = mod.createSeededRandom(0);
        const v = z.next();
        assert.ok(v > 0 && v < 1, 'seed 0 must not get stuck at 0');`),
    ],
    hints: ['Keep `state` in a closure.', '`48271 * 2147483646` is still below 2^53, so plain number math is exact.'],
    explanation: 'With a seed, "random" becomes replayable: log the seed when a randomized test fails, and you can rerun the exact same sequence until you find the bug. The zero-seed adjustment matters because a state of 0 would multiply to 0 forever.',
    skills: ['debugging', 'closures'],
  }),
  codeEx({
    slug: 'token-status-fix',
    title: 'Ticket: the expiry test is flaky',
    prompt:
      'Ticket #415: the test for `tokenStatus` passes on some machines and fails on others. It hard-codes timestamps, but the function reads the real clock.\n\n' +
      'Fix `tokenStatus(token, now)` so it uses only the `now` argument (milliseconds):\n\n' +
      '- `"expired"` when `now >= token.expiresAt`.\n' +
      '- `"expiring"` when fewer than 60,000 ms remain.\n' +
      '- `"valid"` otherwise.',
    starter: code`
      export function tokenStatus(token, now) {
        const remaining = token.expiresAt - Date.now();
        if (remaining <= 0) return 'expired';
        if (remaining < 60000) return 'expiring';
        return 'valid';
      }
    `,
    solution: code`
      export function tokenStatus(token, now) {
        const remaining = token.expiresAt - now;
        if (remaining <= 0) return 'expired';
        if (remaining < 60000) return 'expiring';
        return 'valid';
      }
    `,
    tests: [
      t('uses the injected time', `${has('tokenStatus')}
        const token = { expiresAt: 1000000 };
        assert.equal(mod.tokenStatus(token, 0), 'valid');
        assert.equal(mod.tokenStatus(token, 940001), 'expiring');
        assert.equal(mod.tokenStatus(token, 999999), 'expiring');`),
      t('boundaries', `${has('tokenStatus')}
        const token = { expiresAt: 1000000 };
        assert.equal(mod.tokenStatus(token, 1000000), 'expired');
        assert.equal(mod.tokenStatus(token, 940000), 'valid');
        assert.equal(mod.tokenStatus(token, 2000000), 'expired');`),
      t('ignores the real clock', `${has('tokenStatus')}
        const realNow = Date.now;
        Date.now = () => 0;
        try {
          assert.equal(mod.tokenStatus({ expiresAt: 5000 }, 10000), 'expired');
          assert.equal(mod.tokenStatus({ expiresAt: 100000 }, 50000), 'expiring');
          assert.equal(mod.tokenStatus({ expiresAt: 100000 }, 30000), 'valid');
        } finally {
          Date.now = realNow;
        }`),
    ],
    hints: ['Where does the function get the current time from?', 'Replace `Date.now()` with the `now` argument; the comparisons after that line are already right.'],
    explanation: 'Reading `Date.now()` inside the function made its result depend on when the test ran, so fixed timestamps in the test meant different things on different days. Passing `now` in makes the function a pure calculation, and the test becomes a reliable repro of each boundary.',
    format: 'debugging',
    skills: ['debugging', 'timestamps'],
  }),
  codeEx({
    slug: 'record-calls',
    title: 'Record calls for replay',
    prompt:
      'When a bug only shows up in a running app, record what a function received and returned so you can replay it later. Export `recordCalls(fn)` returning `{ wrapped, calls }`.\n\n' +
      '- `wrapped(...args)` calls `fn` with the same arguments and returns its result, or rethrows its error.\n' +
      '- Each call appends to `calls` either `{ args, result }` or `{ args, error }` where `error` is the thrown error\'s `message`.\n' +
      '- Store a deep copy of `args` (taken **before** calling `fn`) and of `result`, so later mutation does not rewrite history.',
    starter: S('recordCalls(fn)'),
    solution: code`
      export function recordCalls(fn) {
        const calls = [];
        const wrapped = (...args) => {
          const entry = { args: structuredClone(args) };
          try {
            const result = fn(...args);
            entry.result = structuredClone(result);
            calls.push(entry);
            return result;
          } catch (err) {
            entry.error = err?.message ?? String(err);
            calls.push(entry);
            throw err;
          }
        };
        return { wrapped, calls };
      }
    `,
    tests: [
      t('records results and passes them through', `${has('recordCalls')}
        const { wrapped, calls } = mod.recordCalls((a, b) => a + b);
        assert.equal(wrapped(2, 3), 5);
        assert.equal(wrapped(10, -1), 9);
        assert.deepStrictEqual(calls, [{ args: [2, 3], result: 5 }, { args: [10, -1], result: 9 }]);`),
      t('records errors and rethrows them', `${has('recordCalls')}
        const { wrapped, calls } = mod.recordCalls((n) => { if (n < 0) throw new RangeError('negative: ' + n); return Math.sqrt(n); });
        assert.equal(wrapped(9), 3);
        assert.throws(() => wrapped(-4), RangeError);
        assert.deepStrictEqual(calls, [{ args: [9], result: 3 }, { args: [-4], error: 'negative: -4' }]);`),
      t('copies args before the call so mutation cannot rewrite history', `${has('recordCalls')}
        const { wrapped, calls } = mod.recordCalls((cart) => { cart.items.push('bonus'); return cart.items.length; });
        const cart = { items: ['a'] };
        assert.equal(wrapped(cart), 2);
        assert.deepStrictEqual(calls[0].args, [{ items: ['a'] }]);
        cart.items.push('later');
        assert.deepStrictEqual(calls[0].args, [{ items: ['a'] }]);`),
    ],
    hints: ['Copy the args with `structuredClone` before calling `fn`; the function may mutate them.', 'Use try/catch so you can record the error and still rethrow it.'],
    explanation: 'A recorder turns a live failure into data. Copying the arguments before the call is the subtle part: the function under suspicion might mutate its input, and you want the input exactly as it arrived, because that is what the replay must feed back in.',
    skills: ['debugging', 'higher-order-functions'],
  }),
  codeEx({
    slug: 'find-divergence',
    title: 'Replay recorded calls',
    prompt:
      'Export `findDivergence(calls, fn)`. `calls` is a list recorded by `recordCalls`: each entry is `{ args, result }` or `{ args, error }`.\n\n' +
      'Replay each call against `fn`, in order. A call **diverges** when the recorded entry has a `result` but `fn` throws or returns something whose `JSON.stringify` differs; or when the entry has an `error` but `fn` returns normally or throws with a different `message`.\n\n' +
      'Return the index of the first diverging call, or `-1` if every call matches.',
    starter: S('findDivergence(calls, fn)'),
    solution: code`
      export function findDivergence(calls, fn) {
        for (let i = 0; i < calls.length; i++) {
          const call = calls[i];
          let actual;
          try {
            actual = { result: fn(...structuredClone(call.args)) };
          } catch (err) {
            actual = { error: err?.message ?? String(err) };
          }
          if ('error' in call) {
            if (actual.error !== call.error) return i;
          } else if ('error' in actual || JSON.stringify(actual.result) !== JSON.stringify(call.result)) {
            return i;
          }
        }
        return -1;
      }
    `,
    tests: [
      t('finds the first call where a new version behaves differently', `${has('findDivergence')}
        const calls = [{ args: [1], result: 2 }, { args: [2], result: 4 }, { args: [0], error: 'zero' }, { args: [3], result: 6 }];
        const good = (n) => { if (n === 0) throw new Error('zero'); return n * 2; };
        assert.equal(mod.findDivergence(calls, good), -1);
        const buggy = (n) => { if (n === 0) throw new Error('zero'); return n === 2 ? 5 : n * 2; };
        assert.equal(mod.findDivergence(calls, buggy), 1);`),
      t('missing or different errors diverge', `${has('findDivergence')}
        const calls = [{ args: [1], result: 1 }, { args: [-1], error: 'negative' }];
        assert.equal(mod.findDivergence(calls, (n) => n), 1, 'returning normally where an error was recorded is a divergence');
        assert.equal(mod.findDivergence(calls, (n) => { if (n < 0) throw new Error('bad'); return n; }), 1, 'a different message is a divergence');
        assert.equal(mod.findDivergence(calls, () => { throw new Error('negative'); }), 0, 'throwing where a result was recorded is a divergence');`),
      t('compares structured results by value', `${has('findDivergence')}
        const calls = [{ args: [{ a: 1 }], result: { a: 1, ok: true } }];
        assert.equal(mod.findDivergence(calls, (o) => ({ ...o, ok: true })), -1);
        assert.equal(mod.findDivergence([], () => 1), -1);`),
    ],
    hints: ['Normalize each replay into `{ result }` or `{ error }` first.', 'Then compare against the recorded entry depending on which key it has.'],
    explanation: 'Record-and-replay is a cheap way to bisect behavior between versions: record calls on the version that works, replay them on the one that does not, and the first divergence is a ready-made minimal repro. Comparing errors by message catches "now throws" and "stopped throwing" regressions, not just wrong values.',
    skills: ['debugging', 'testing'],
  }),
  parsonsEx({
    slug: 'parsons-reduce-list',
    title: 'Greedy reducer',
    prompt: 'Arrange one pass of the greedy reducer: try removing each item, keep removals that still fail, and only advance the index when a removal was rejected.',
    lines: [
      'function reducePass(items, stillFails) {',
      '  let current = [...items];',
      '  let i = 0;',
      '  while (i < current.length) {',
      '    const candidate = current.filter((_, j) => j !== i);',
      '    if (stillFails(candidate)) current = candidate;',
      '    else i++;',
      '  }',
      '  return current;',
      '}',
    ],
    distractors: ['    if (!stillFails(candidate)) current = candidate;'],
    hints: ['`candidate` must exist before you test it.', 'You keep a smaller list only when it still shows the bug.'],
    explanation: 'The candidate drops item `i`, and the reducer keeps it only when the bug survives the removal. The index advances only on the `else` branch, because after a successful removal a different item now sits at position `i`. The distractor keeps removals that *fix* the bug, which shrinks toward a passing input instead.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-reducer-skips',
    title: 'The reducer leaves junk behind',
    prompt: '`reduceList([1, 2, 3, 4, 5], (l) => l.includes(5))` returns `[2, 4, 5]` instead of `[5]`. Click the line that causes it.',
    code: code`
      function reduceList(items, stillFails) {
        let current = [...items];
        let i = 0;
        while (i < current.length) {
          const candidate = current.filter((_, j) => j !== i);
          if (stillFails(candidate)) {
            current = candidate;
            i++;
          } else {
            i++;
          }
        }
        return current;
      }`,
    bugLines: [8],
    hints: ['After removing item 0, which value is now at index 0?'],
    explanation: 'After a successful removal, the next item shifts down into index `i`. Line 8 advances anyway, so every item that slides into a just-emptied slot is skipped. That is why every other item (2 and 4) survives. Deleting line 8 fixes it.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-repro-words',
    title: 'What makes a good repro',
    mode: 'text',
    prompt: 'Fill in the blanks.',
    template: 'A minimal reproduction is the ___ input and code that still shows the bug. To make it deterministic, replace Date.now() with an injected ___ and Math.random() with a ___ generator. After the fix, keep the repro as a regression ___.',
    blanks: [['smallest', 'shortest', 'simplest'], ['clock', 'now', 'time'], ['seeded', 'deterministic'], ['test']],
    hints: ['Which two sources of randomness did the lesson name, and what replaces each?'],
    explanation: 'Small means the cause has nowhere to hide. Deterministic means the repro fails every time, so you can tell when it is fixed. Kept as a test, it makes sure the same bug cannot return quietly.',
  }),
  matchEx({
    slug: 'match-nondeterminism',
    title: 'Pin down nondeterminism',
    prompt: 'Match each source of flaky behavior with the way to make a repro deterministic.',
    pairs: [
      ['`Date.now()` inside the function', 'Pass the current time in as an argument'],
      ['`Math.random()` choosing test data', 'Use a generator with a logged seed'],
      ['A live HTTP API call', 'Replace it with a fake returning recorded data'],
      ['Two promises that race', 'Resolve each one explicitly in a chosen order'],
      ['A module-level cache shared by tests', 'Reset that state before every run'],
    ],
    hints: ['Each fix removes one thing the repro does not control.'],
    explanation: 'Every flaky repro has an input it does not control: time, randomness, the network, scheduling, or leftover state. Making that input explicit, by passing it in, seeding it, faking it, or resetting it, turns "fails sometimes" into "fails every time".',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'ddmin',
    title: 'Challenge: delta debugging',
    difficulty: 3,
    prompt:
      'Removing one item at a time costs one test per item. Export `ddmin(items, stillFails)`, a simplified delta-debugging reducer:\n\n' +
      '1. Start with `current = items` (copied) and `n = 2`.\n' +
      '2. While `current.length >= 2`: split `current` into `n` consecutive chunks of size `Math.ceil(current.length / n)` (the last may be shorter).\n' +
      '   - If some chunk alone still fails, set `current` to the first such chunk and `n = 2`.\n' +
      '   - Otherwise, if removing some chunk still fails (its complement), set `current` to the first such complement and `n = Math.max(n - 1, 2)`.\n' +
      '   - Otherwise, if `n >= current.length`, stop. Else set `n = Math.min(current.length, n * 2)`.\n' +
      '3. Return `current`.\n\n' +
      'Do not mutate `items`. For a single culprit among 1,000 items, this needs only a few dozen tests.',
    starter: S('ddmin(items, stillFails)'),
    solution: code`
      export function ddmin(items, stillFails) {
        let current = [...items];
        let n = 2;
        while (current.length >= 2) {
          const size = Math.ceil(current.length / n);
          const chunks = [];
          for (let i = 0; i < current.length; i += size) chunks.push(current.slice(i, i + size));
          let next = null;
          for (const chunk of chunks) {
            if (stillFails(chunk)) { next = chunk; n = 2; break; }
          }
          if (!next) {
            for (let i = 0; i < chunks.length; i++) {
              const complement = [];
              chunks.forEach((c, j) => { if (j !== i) complement.push(...c); });
              if (stillFails(complement)) { next = complement; n = Math.max(n - 1, 2); break; }
            }
          }
          if (next) {
            current = next;
          } else {
            if (n >= current.length) break;
            n = Math.min(current.length, n * 2);
          }
        }
        return current;
      }
    `,
    tests: [
      t('one culprit in 1,000 items, cheaply', `${has('ddmin')}
        const items = Array.from({ length: 1000 }, (_, i) => i);
        let calls = 0;
        const out = mod.ddmin(items, (l) => { calls++; return l.includes(737); });
        assert.deepStrictEqual(out, [737]);
        assert.ok(calls <= 60, 'expected at most 60 tests, used ' + calls);
        assert.equal(items.length, 1000, 'do not mutate the input');`),
      t('two culprits far apart', `${has('ddmin')}
        const items = Array.from({ length: 64 }, (_, i) => i);
        const fails = (l) => l.includes(3) && l.includes(60);
        assert.deepStrictEqual(mod.ddmin(items, fails), [3, 60]);`),
      t('characters of a string', `${has('ddmin')}
        const html = '<p class="x">Hi <b>there</b></p>'.split('');
        const fails = (chars) => { const s = chars.join(''); return s.includes('<') && s.includes('"'); };
        const out = mod.ddmin(html, fails);
        assert.ok(fails(out));
        assert.equal(out.length, 2);
        for (let i = 0; i < out.length; i++) assert.ok(!fails(out.filter((_, j) => j !== i)), 'result must be 1-minimal');`),
      t('items that are arrays are not flattened', `${has('ddmin')}
        const rows = [['a', 1], ['b', 2], ['bad', -1], ['c', 3]];
        assert.deepStrictEqual(mod.ddmin(rows, (l) => l.some((r) => r[1] < 0)), [['bad', -1]]);`),
    ],
    hints: ['Build the chunks with `slice` in steps of `size`.', 'Build complements by pushing every other chunk\'s items (spread each chunk, do not `flat()` the items themselves).', 'Only double `n` when neither a chunk nor a complement still fails.'],
    explanation: 'Delta debugging tries big removals first. When the culprit is small, testing half the input at a time discards half the items per test, much like bisection. Granularity only increases when coarse cuts all break the failure, and at full granularity the algorithm reduces to one-at-a-time removal, so the result is still 1-minimal.',
    skills: ['debugging'],
  }),
]);

export default module_(M, 'The Debugging Loop', [scientific, minimalRepro]);
