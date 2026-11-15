import { lesson, module_, codeEx, fnEx, quiz, writtenEx, flashcard, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, exp, local, constant, join, casesFrom } from './_dl.mjs';

const M = 'project-deep-dive';

// ---------- build-time references (also the graded solutions, via toString) ----------

const SECTIONS = ['context', 'constraints', 'options', 'decision', 'outcome', 'retrospective'];

function storyCheck(story) {
  const empty = (v) => v === undefined || v === null || (Array.isArray(v) ? v.length === 0 : String(v).trim() === '');
  const missing = SECTIONS.filter((s) => empty(story[s]));
  const outcomeWithoutNumbers = !empty(story.outcome) && !/\d/.test(story.outcome);
  const singleOption = Array.isArray(story.options) && story.options.length === 1;
  return { missing, outcomeWithoutNumbers, singleOption, ok: !missing.length && !outcomeWithoutNumbers && !singleOption };
}

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil((p / 100) * sorted.length) - 1];
}

function impact(before, after) {
  const row = (p) => {
    const b = percentile(before.latencies, p);
    const a = percentile(after.latencies, p);
    return { before: b, after: a, changePct: b === null || a === null || b === 0 ? null : Math.round(((a - b) / b) * 100) };
  };
  const rate = (x) => (x.requests ? Math.round((x.errors / x.requests) * 10000) / 100 : null);
  return { p50: row(50), p99: row(99), errorRate: { before: rate(before), after: rate(after) } };
}

function ownershipRatio(log, story, me) {
  const credit = {};
  const tasks = {};
  const order = [];
  let mine = 0;
  for (const entry of log) {
    if (!(entry.area in tasks)) {
      tasks[entry.area] = 0;
      credit[entry.area] = 0;
      order.push(entry.area);
    }
    tasks[entry.area] += 1;
    if (entry.by.includes(me)) {
      credit[entry.area] += 1 / entry.by.length;
      mine += 1 / entry.by.length;
    }
  }
  const round2 = (x) => Math.round(x * 100) / 100;
  const areas = {};
  for (const a of order) areas[a] = round2(credit[a] / tasks[a]);
  const lines = story.map((line) => {
    if (!(line.area in areas)) return { area: line.area, says: line.says, share: null, verdict: 'no-evidence' };
    const share = areas[line.area];
    let verdict = 'ok';
    if (line.says === 'I' && share < 0.5) verdict = 'overclaim';
    else if (line.says === 'we' && share >= 0.5) verdict = 'underclaim';
    return { area: line.area, says: line.says, share, verdict };
  });
  return { areas, overall: log.length ? round2(mine / log.length) : 0, lines };
}

const CACHE_STORY = {
  context: 'Our order-history page was the slowest page in the app and drove support tickets.',
  constraints: 'Two engineers, one quarter, and no schema changes to the orders table during peak season.',
  options: ['A read replica for history queries', 'A per-customer cache of the last 50 orders', 'A denormalized history table fed by events'],
  decision: 'The per-customer cache, invalidated on order write, because 90% of views were the first page.',
  outcome: 'p99 dropped from 2.4 s to 310 ms and history tickets fell by 70% in a month.',
  retrospective: 'I would add cache hit-rate alerts on day one; we found a cold-cache bug from a support ticket.',
};

// ---------- Lesson 1: the project story ----------

const projectStory = lesson('project-story', 'Structuring an architecture story', `
## "Walk me through the most complex system you have worked on"

Many senior loops, and some mid ones, include a **past-project deep dive**: twenty to forty-five minutes on something you actually built. There is no whiteboard prompt to hide behind. The interviewer is testing whether you made real decisions, understood why, and know what happened afterwards.

A story that survives the deep dive has six parts:

1. **Context**: what the system did and why it mattered, in two sentences.
2. **Constraints**: team size, deadline, scale, what you could not change.
3. **Options**: at least two real alternatives, described fairly.
4. **Decision**: what you chose and the reason that tipped it.
5. **Outcome with numbers**: latency, error rate, cost, tickets, adoption, before and after.
6. **Retrospective**: what you would do differently, and what you learned.

**Choosing the project** matters as much as telling it. Pick one where you had ownership, it was ambiguous at the start, and there was real scale or risk. Calibrate **"I" versus "we"** honestly: say "I" for what you did and "we" for the team. Know your own system's numbers (QPS, data size, p99, team size, timeline) cold, because "roughly how many requests a second?" is the first probe.

| part | a mid story | a senior story |
|---|---|---|
| options | "we used Redis" | three options, each with the reason it lost |
| outcome | "it was much faster" | "p99 2.4 s to 310 ms, tickets down 70%" |
| ownership | all "we", or all "I" | "I" for the design and rollout, "we" for the build |
| retrospective | "nothing, it went well" | one specific decision they would change, and why |

### Worked example: a story as data

Writing your story as a structured object before the interview exposes gaps fast:

\`\`\`js
const story = {
  context: 'Order-history page was the slowest in the app and drove support tickets.',
  constraints: 'Two engineers, one quarter, no schema changes in peak season.',
  options: ['read replica', 'per-customer cache', 'denormalized table'],
  decision: 'Per-customer cache, because 90% of views were the first page.',
  outcome: 'p99 from 2.4 s to 310 ms; tickets down 70%.',
  retrospective: 'Add hit-rate alerts on day one.',
};
\`\`\`

Line by line: the context says why anyone cared. The constraints explain why the obvious big fix (a schema change) was off the table. Three options show you considered alternatives. The decision has a reason grounded in data (90% first-page views). The outcome carries numbers, and the retrospective names one concrete improvement. If any line is empty or vague, that is where the interviewer will dig.

### Common mistakes

- Picking the biggest system you were near instead of one you owned a piece of.
- An outcome with no numbers, which makes every other claim harder to believe.
- Only one option ("we always used Redis"), which reads as no decision at all.
- "Nothing" as the retrospective. Every real project has something you would change.
`, [
  quiz({
    slug: 'quiz-choose-project',
    prompt: 'You are choosing a project for the deep-dive round. Which is the best pick?',
    options: [
      'A service you designed and rolled out, with an unclear brief and a real outage risk',
      'The company\'s biggest system, which you fixed two small bugs in',
      'A tutorial project you rebuilt on a weekend with the newest framework',
      'A migration your manager led and you attended the meetings for',
    ],
    answer: 0,
    hints: ['Ownership, ambiguity, and stakes.'],
    explanation: 'The deep dive rewards decisions you made under uncertainty with something at stake. A huge system you barely touched gives you nothing to defend when the interviewer asks "why did you choose that?".',
  }),
  quiz({
    slug: 'quiz-which-senior-story',
    difficulty: 2,
    title: 'Which answer is senior?',
    prompt: 'Interviewer: "Walk me through the most complex system you\'ve worked on." Which opening is the senior one?',
    options: [
      'Order history was our slowest page. I owned the fix: three options, picked a cache, p99 fell from 2.4 s to 310 ms.',
      'We had a big Java monolith with lots of services and databases, and I worked on many different parts of it.',
      'I rebuilt our platform as event-sourced microservices across three regions, with Kafka, Kubernetes and a service mesh throughout.',
      'It is hard to pick one. I have worked on many complex systems, so I can talk about whichever you prefer.',
    ],
    answer: 0,
    hints: ['Which opening sets up ownership, a decision, and a number?'],
    explanation: 'The senior opening states the problem, the candidate\'s ownership, that options were weighed, and a measured outcome, all in two sentences. The monolith answer is vague, the microservices answer is a tech-stack brag with no problem or outcome, and the last hands the choice back to the interviewer.',
    skills: ['senior-signals'],
  }),
  flashcard({
    slug: 'card-story-shape',
    front: 'What are the six parts of an architecture story?',
    back: 'Context, constraints, options (at least two), decision with its reason, outcome with numbers, and a retrospective.',
    explanation: 'The order mirrors how the interviewer probes: why it mattered, what limited you, what else you considered, why this, did it work, what would you change.',
  }),
  flashcard({
    slug: 'card-numbers-to-know',
    front: 'Which numbers about your own project should you know cold before a deep dive?',
    back: 'Traffic (QPS or requests a day), data size, latency (p50 and p99) before and after, error rate, team size, timeline, and roughly what it cost.',
    explanation: '"Roughly how many requests a second?" is usually the first probe. Not knowing your own system\'s scale undermines everything else you say about it.',
    skills: ['capacity-estimation'],
  }),
  stepsEx({
    slug: 'worked-model-story',
    title: 'A model story, walked through',
    prompt: 'Follow a candidate telling the order-history cache story, and predict what each part needs.',
    steps: [
      { text: '**Context and constraints.** "Our order-history page was the slowest page in the app and drove a lot of support tickets. Two of us had a quarter, and we could not change the orders schema during peak season."',
        question: 'What should come next?', options: ['The options considered and why each won or lost', 'The final p99 number', 'Which programming language and framework the service used'], answer: 0 },
      { text: '**Options.** "A read replica would have helped load but not the slow query. A denormalized history table was the best long-term fix but needed a schema change. A per-customer cache of the last 50 orders fit the constraint."',
        question: 'What makes the decision line strong?', options: ['A data-backed reason that tipped it', 'Saying the cache was the modern choice', 'Listing more technologies'], answer: 0 },
      { text: '**Decision.** "I picked the cache because 90% of views were the first page, which I measured from access logs. It was invalidated on every order write." **Outcome.** "p99 went from 2.4 seconds to 310 ms and history tickets fell by 70% within a month."',
        question: 'What should the retrospective contain?', options: ['One specific thing they would change and why', '"Nothing, it went well"', 'A list of everything that went right'], answer: 0 },
      { text: '**Retrospective.** "I would add cache hit-rate alerts on day one. We found a cold-cache bug from a support ticket instead of a dashboard." **Senior extension:** "And the denormalized table is still the right long-term fix; I wrote it up as the follow-up once peak season ended" shows the decision was a deliberate stage, not the end state.' },
    ],
    hints: ['Each part answers a question the interviewer would otherwise ask.'],
    explanation: 'The story pre-answers the standard probes: why it mattered, what limited the options, why this one, did it work, what would you change. The senior extension shows the candidate knows their choice was a constrained stage and what the next stage is.',
    skills: ['architecture-decisions'],
  }),
  fillEx({
    slug: 'fill-story-template',
    title: 'The story template',
    mode: 'text',
    prompt: 'Fill each blank with the missing part of the story template.',
    template: 'Context, then ___, then at least two ___, then the decision and the reason that tipped it, then the ___ with numbers, then the ___: what you would do differently.',
    blanks: [['constraints', 'constraint'], ['options', 'alternatives'], ['outcome', 'result', 'results'], ['retrospective', 'retro', 'lessons']],
    hints: ['What limited you, what else you considered, what happened, what you learned.'],
    explanation: 'Constraints explain why the obvious answer was not available, options show a real decision, the outcome proves it worked, and the retrospective shows judgment after the fact.',
  }),
  matchEx({
    slug: 'match-story-section',
    title: 'Sentence to story part',
    prompt: 'Match each sentence from a story with the part it belongs to.',
    pairs: [
      ['"Checkout failures were costing us about $40k a week."', 'Context'],
      ['"We could not take downtime and had one engineer."', 'Constraints'],
      ['"A queue, a retry wrapper, or a new provider."', 'Options'],
      ['"Failure rate went from 1.8% to 0.2%."', 'Outcome'],
      ['"I would have load-tested the retry path first."', 'Retrospective'],
    ],
    hints: ['Which question does each sentence answer?'],
    explanation: 'Recognizing which part a sentence plays helps you notice what your own story is missing. A story with three context sentences and no outcome is common, and easy to fix once you see it.',
  }),
  fnEx({
    slug: 'story-check',
    title: 'Lint a project story',
    prompt:
      'Export `storyCheck(story)`. A story has the fields ' + SECTIONS.map((s) => '`' + s + '`').join(', ') + '; `options` is an array of strings and the rest are strings. A section is missing when it is absent, `null`, an empty array, or a string that is empty after trimming.\n\n' +
      'Return `{ missing, outcomeWithoutNumbers, singleOption, ok }`: missing sections in the order above; `outcomeWithoutNumbers` is true when the outcome is present but has no digit; `singleOption` is true when `options` has exactly one entry; `ok` is true only when nothing is missing and both flags are false.',
    fn: 'storyCheck',
    cases: casesFrom(storyCheck, [
      [CACHE_STORY],
      [{ context: 'We moved billing to a new provider.', constraints: '', options: ['Stripe'], decision: 'Stripe, because finance asked.', outcome: 'It went much better.' }],
      [{ context: 'x', constraints: 'y', options: [], decision: 'z', outcome: 'error rate 0.2%', retrospective: '   ' }],
    ]),
    starter: S('storyCheck(story)'),
    solution: join(constant('SECTIONS', SECTIONS), exp(storyCheck)),
    hints: ['One helper can decide "empty" for both strings and arrays.', "`empty(v)` is true for `undefined`, `null`, an empty array, or a string that trims to `''`. Then `outcomeWithoutNumbers` checks a present outcome against `/\\d/`, and `singleOption` is an options array of length 1."],
    explanation: 'The second story is the common failure: one option (so no decision), no constraints, an outcome with no number, and no retrospective. Running a check like this on your own story the night before is a fast way to find the three places an interviewer will dig.',
  }),
  fnEx({
    slug: 'impact',
    title: 'Compute your impact numbers honestly',
    prompt:
      'Export `impact(before, after)`. Each side is `{ latencies, errors, requests }` with `latencies` in ms. Use nearest-rank percentiles: sort ascending and take element `ceil(p / 100 * n) - 1`; an empty array gives `null`.\n\n' +
      'Return `{ p50, p99, errorRate }`. `p50` and `p99` are `{ before, after, changePct }` where `changePct = Math.round((after - before) / before * 100)`, or `null` if either side is `null` or `before` is 0. `errorRate` is `{ before, after }` as percentages rounded to 2 decimals (`Math.round(errors / requests * 10000) / 100`), or `null` when `requests` is 0.',
    fn: 'impact',
    cases: casesFrom(impact, [
      [{ latencies: [120, 180, 240, 900, 2400, 150, 160, 200, 210, 230], errors: 18, requests: 1000 }, { latencies: [80, 90, 95, 100, 310, 85, 88, 92, 97, 99], errors: 2, requests: 1000 }],
      [{ latencies: [50, 60], errors: 0, requests: 0 }, { latencies: [], errors: 3, requests: 600 }],
      [{ latencies: [0, 0, 10], errors: 1, requests: 3 }, { latencies: [30, 10, 20], errors: 0, requests: 3 }],
    ]),
    starter: S('impact(before, after)'),
    solution: join(local(percentile), exp(impact)),
    hints: ['Sort a copy before picking the percentile.', 'Handle the empty and zero cases before dividing.'],
    explanation: 'Computing the numbers from raw samples keeps your claims honest: the first case is "p99 from 2,400 ms to 310 ms, an 87% drop, and errors from 1.8% to 0.2%", which is a far stronger sentence than "much faster". If you only remember an average, say so, because an interviewer may ask which percentile you mean.',
    skills: ['observability'],
    reviewOf: ref(M, 'project-story', 'ownership-ratio'),
  }),
  codeEx({
    slug: 'ownership-ratio',
    title: 'Challenge: calibrate "I" versus "we"',
    difficulty: 3,
    prompt:
      'Export `ownershipRatio(log, story, me)`. This is a **toy model** with a made-up threshold; the habit it trains is checking each "I" against what you actually did.\n\n' +
      '- `log` is `[{ task, area, by }]`: each task, its area (design, build, rollout...), and the people who did it. Credit is split equally: each person in `by` gets `1 / by.length`.\n' +
      '- `story` is `[{ area, says }]` with `says` either `\'I\'` or `\'we\'`.\n\n' +
      'Return `{ areas, overall, lines }`:\n' +
      '- `areas` maps each area (in order of first appearance in the log) to `me`\'s credit divided by the number of tasks in that area, rounded to 2 decimals.\n' +
      '- `overall` is `me`\'s total credit divided by the number of tasks, rounded to 2 decimals (0 for an empty log).\n' +
      '- `lines` maps each story line to `{ area, says, share, verdict }`: area not in the log gives `share: null, verdict: \'no-evidence\'`; otherwise `\'overclaim\'` when saying "I" with share below 0.5, `\'underclaim\'` when saying "we" with share 0.5 or more, else `\'ok\'`.',
    starter: S('ownershipRatio(log, story, me)'),
    solution: join(exp(ownershipRatio)),
    tests: [
      t('the cache project', `${has('ownershipRatio')}
        const log = [
          { task: 'design doc', area: 'design', by: ['ana'] },
          { task: 'options review', area: 'design', by: ['ana', 'raj'] },
          { task: 'cache client', area: 'build', by: ['raj'] },
          { task: 'invalidation', area: 'build', by: ['ana', 'raj'] },
          { task: 'flag rollout', area: 'rollout', by: ['ana'] },
        ];
        const story = [{ area: 'design', says: 'I' }, { area: 'build', says: 'I' }, { area: 'rollout', says: 'we' }, { area: 'oncall', says: 'I' }];
        assert.deepStrictEqual(mod.ownershipRatio(log, story, 'ana'), {
          areas: { design: 0.75, build: 0.25, rollout: 1 },
          overall: 0.6,
          lines: [
            { area: 'design', says: 'I', share: 0.75, verdict: 'ok' },
            { area: 'build', says: 'I', share: 0.25, verdict: 'overclaim' },
            { area: 'rollout', says: 'we', share: 1, verdict: 'underclaim' },
            { area: 'oncall', says: 'I', share: null, verdict: 'no-evidence' },
          ] });`),
      t('three-way splits round cleanly', `${has('ownershipRatio')}
        const log = [{ task: 't1', area: 'build', by: ['a', 'b', 'c'] }, { task: 't2', area: 'build', by: ['a', 'b', 'c'] }, { task: 't3', area: 'build', by: ['a', 'b', 'c'] }];
        const r = mod.ownershipRatio(log, [{ area: 'build', says: 'we' }], 'a');
        assert.deepStrictEqual(r.areas, { build: 0.33 });
        assert.equal(r.overall, 0.33);
        assert.equal(r.lines[0].verdict, 'ok');`),
      t('exactly half is not an overclaim', `${has('ownershipRatio')}
        const log = [{ task: 't1', area: 'design', by: ['me', 'you'] }];
        const r = mod.ownershipRatio(log, [{ area: 'design', says: 'I' }, { area: 'design', says: 'we' }], 'me');
        assert.deepStrictEqual(r.lines.map((l) => l.verdict), ['ok', 'underclaim']);`),
      t('another person owns the work, and an empty log', `${has('ownershipRatio')}
        assert.deepStrictEqual(mod.ownershipRatio([{ task: 't', area: 'build', by: ['bo'] }], [{ area: 'build', says: 'I' }], 'me').lines[0], { area: 'build', says: 'I', share: 0, verdict: 'overclaim' });
        assert.deepStrictEqual(mod.ownershipRatio([], [], 'me'), { areas: {}, overall: 0, lines: [] });`),
    ],
    hints: ['Accumulate tasks and my credit per area in one pass, remembering first-appearance order.', 'Round only at the end, after dividing.', 'Check "no-evidence" before comparing shares.'],
    explanation: 'Interviewers probe "what was your part?" precisely because stories blur it. In the first test Ana can say "I" for the design and should say "I" for the rollout she did alone, but "I built the cache" overclaims a build Raj mostly did. Both errors cost credibility: overclaiming falls apart under one follow-up question, and underclaiming hides the evidence of ownership the deep dive is looking for.',
    skills: ['data-transformation'],
  }),
  writtenEx({
    slug: 'written-own-story',
    title: 'Draft your own project story',
    difficulty: 2,
    format: 'project',
    prompt:
      'Draft the story you would tell for "Walk me through the most complex system you\'ve worked on", using a project you actually worked on. **This app cannot see or verify your project**: the rubric checks the structure and honesty of your draft, not whether the facts are true, so leave a criterion unchecked if you could not fill it with real evidence (for example, if you do not know the real numbers yet, write "need to look up" and go find them).\n\n' +
      'Write each of the six parts in 1 to 3 sentences, then list the three numbers about this system you must confirm before the interview.',
    starter: 'Context:\nConstraints:\nOptions:\nDecision (and the reason that tipped it):\nOutcome (with numbers):\nRetrospective:\n\nNumbers to confirm:\n1.\n2.\n3.\n',
    solution:
      'Example (yours will be about your own project):\n\n' +
      'Context: Our B2B app sent invoices by email, and about 2% of them failed silently, which finance found weeks later.\n' +
      'Constraints: I was one of two engineers, we had six weeks, and we could not change the email provider contract.\n' +
      'Options: retry in the request handler; a jobs table with a worker and retries; a third-party workflow service.\n' +
      'Decision: I chose the jobs table with a worker, because we already ran Postgres, retries needed to survive deploys, and the workflow service added a vendor for one feature.\n' +
      'Outcome: silent failures went from about 2% to under 0.1% over the next quarter, and failed sends now page someone within 15 minutes instead of being found by finance.\n' +
      'Retrospective: I would have added idempotency keys from the start; we sent about 40 duplicate invoices in week one after a worker crash.\n\n' +
      'Numbers to confirm: invoices per day at peak; the exact before and after failure rates; how many jobs the worker processes per second.',
    rubric: [
      { id: 'mid-six-parts', label: 'Mid bar: all six parts are present and each is specific to one real project.' },
      { id: 'mid-two-options', label: 'Mid bar: lists at least two real options, not a single "we used X".' },
      { id: 'mid-reason', label: 'Mid bar: the decision names the reason that tipped it, tied to a constraint or a measurement.' },
      { id: 'mid-numbers-honest', label: 'Mid bar: the outcome has numbers, or honestly marks which numbers still need to be looked up.' },
      { id: 'senior-retro-specific', label: 'Senior bar: the retrospective names one concrete decision to change and its consequence.' },
      { id: 'senior-ownership', label: 'Senior bar: uses "I" for what you did and "we" for the team, and could defend each "I" under a follow-up.' },
    ],
    hints: ['Start from the decision you are proudest of, then work backwards to the context.'],
    explanation: 'Drafting the story in writing is the best preparation for the deep dive, because gaps that feel fine in your head are obvious on the page. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. This is self-assessment: it shows the story is well structured, not that it is true or that the project went as described.',
    skills: ['architecture-decisions'],
  }),
  writtenEx({
    slug: 'written-tighten-story',
    title: 'Mock answer: tighten a rambling story',
    difficulty: 2,
    prompt:
      'A candidate told this story. Rewrite it as you would tell it in about 90 seconds (6 to 9 sentences), keeping only facts that are in it, and note what you would ask them to find out before the real interview.\n\n' +
      '> "So, there was this search thing, we had Postgres, and it was kind of slow, and people complained, and there was a lot going on at the time with the reorg. Anyway, we looked at Elasticsearch, and also just tuning Postgres, and somebody mentioned Algolia. We went with Elasticsearch, I set up the cluster and wrote the indexer, Maria did the query side. It took a while, maybe three months. It was a lot faster after, like way faster, search went from like 4 seconds to under half a second I think. Looking back, keeping the index in sync was harder than we thought, we had stale results for a while."',
    starter: 'Tightened story:\n\nWhat to find out before the interview:\n',
    solution:
      'Tightened story: Product search in our app ran on Postgres and took about 4 seconds, and it was one of our top user complaints. We had three options: tune Postgres full-text search, run our own Elasticsearch cluster, or buy a hosted search service like Algolia. We chose Elasticsearch. I set up the cluster and wrote the indexer, and my teammate Maria built the query side. It took about three months, and search latency went from about 4 seconds to under half a second. Looking back, keeping the index in sync with the database was the hard part: we served stale results for a while, and I would design the sync path, with lag monitoring, before building the query features.\n\n' +
      'What to find out before the interview: why Elasticsearch beat tuning Postgres and the hosted option (the deciding reason is missing); the actual p50 and p99 before and after, not "I think"; the index size and query rate; how stale results got and how the sync was finally fixed; what the reorg constraint actually was, or drop it.',
    rubric: [
      { id: 'mid-structure', label: 'Mid bar: the rewrite follows context, options, decision, outcome, retrospective, in that order.' },
      { id: 'mid-filler-cut', label: 'Mid bar: cuts filler (the reorg aside, "like", "kind of") without inventing facts.' },
      { id: 'mid-ownership', label: 'Mid bar: keeps the ownership split precise (cluster and indexer were mine, query side was Maria\'s).' },
      { id: 'senior-missing-reason', label: 'Senior bar: notices the deciding reason is missing and lists it as the first thing to find out.' },
      { id: 'senior-hedged-numbers', label: 'Senior bar: flags the hedged numbers ("I think") and asks for real percentiles and scale.' },
    ],
    hints: ['Keep only the facts that are there; notice which part of the shape has no facts at all.'],
    explanation: 'Tightening exposes the gap: the story has options and an outcome, but never says why one option won, and that is the first probe in any deep dive. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items.',
    skills: ['architecture-decisions'],
    reviewOf: ref(M, 'project-story', 'written-reverse-decision'),
  }),
  writtenEx({
    slug: 'written-reverse-decision',
    title: 'Senior follow-up: the decision you would reverse',
    difficulty: 3,
    prompt:
      'Use the search story from the previous exercise (Postgres search at about 4 s, the team chose a self-run Elasticsearch cluster, three months of work, latency under 0.5 s, stale results from a hard-to-sync index). Interviewer: **"Knowing what you know now, which one decision would you reverse, and what would you do instead?"**\n\n' +
      'Answer as the candidate (6 to 10 sentences): pick one decision, explain the evidence that it was wrong, what you would do instead and what that would cost, and what you learned that you now apply in new designs.',
    starter: 'The decision I would reverse:\n\nEvidence it was wrong:\n\nWhat I would do instead, and its cost:\n\nWhat I apply now:\n',
    solution:
      'The decision I would reverse is going straight to a self-run Elasticsearch cluster before trying Postgres full-text search properly. The evidence is in our own results: most of the 4 seconds came from an unindexed LIKE query over about 3M products, which a tsvector column with a GIN index would likely have brought under 200 ms; we never benchmarked it because the cluster felt like the obvious fix. The cluster cost us three months, a second system to operate, and the sync problem that served stale results for weeks. Instead I would spend one week benchmarking Postgres FTS with a GIN index on a production-sized copy, ship that if p99 came in under our 500 ms target, and set a written trigger for moving: fuzzy matching or faceting requirements, or search load hurting the primary. The cost of that path is weaker relevance tuning, and we might have needed the cluster within a year anyway. But we would have moved with real requirements in hand, and we would have designed the sync path first instead of discovering it. What I apply now: before adding a new datastore I benchmark the boring option on real data, and I treat "how does this stay in sync?" as a first-day design question for any derived store.',
    rubric: [
      { id: 'mid-one-decision', label: 'Mid bar: picks one specific decision rather than a vague "communicate better".' },
      { id: 'mid-evidence', label: 'Mid bar: gives evidence that the decision was wrong, drawn from the project\'s own outcomes.' },
      { id: 'mid-alternative', label: 'Mid bar: says concretely what they would do instead.' },
      { id: 'senior-cost-of-alternative', label: 'Senior bar: names the cost or risk of the alternative honestly, rather than presenting hindsight as free.' },
      { id: 'senior-trigger', label: 'Senior bar: gives a trigger for when the original choice would have become right.' },
      { id: 'senior-transferable', label: 'Senior bar: states a transferable lesson applied to new designs, not just to this project.' },
    ],
    hints: ['Hindsight answers are strongest when the alternative also has a cost.', 'What would have made the original choice correct?'],
    explanation: '"What would you reverse?" tests judgment after the fact: whether you can criticize your own decision with evidence, without either defending it reflexively or claiming hindsight is free. (Course 56 covers the Postgres full-text versus search-cluster choice itself as a design-time decision; here the point is the retrospective.) Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items.',
    skills: ['senior-signals', 'architecture-decisions'],
  }),
]);

// ---------- Lesson 2: surviving the drill-down ----------

const PROBES = [
  { id: 'why-not', keywords: ['instead of', 'rather than', 'considered', 'rejected'] },
  { id: 'what-broke', keywords: ['broke', 'outage', 'incident', 'failed', 'rollback'] },
  { id: 'change', keywords: ['differently', 'in hindsight', 'would change', 'regret'] },
  { id: 'measure', keywords: ['measured', 'p99', 'p50', 'dashboard', 'benchmark'] },
  { id: 'my-part', keywords: ['i led', 'i wrote', 'i designed', 'my part', 'i owned'] },
  { id: 'scale', keywords: ['per second', 'requests a', 'users', 'rows', 'qps'] },
];

function probeCoverage(story, probes) {
  const lower = story.map((s) => s.toLowerCase());
  const answers = {};
  for (const p of probes) {
    const i = lower.findIndex((s) => p.keywords.some((k) => s.includes(k)));
    if (i !== -1) answers[p.id] = i;
  }
  const covered = probes.filter((p) => p.id in answers).map((p) => p.id);
  const uncovered = probes.filter((p) => !(p.id in answers)).map((p) => p.id);
  const coverage = probes.length ? Math.round((covered.length / probes.length) * 100) / 100 : 0;
  return { covered, uncovered, coverage, answers };
}

const RULES = [
  { field: 'dailyRequests', inputs: ['users', 'requestsPerUserPerDay'], f: 'users * requestsPerUserPerDay' },
  { field: 'avgQps', inputs: ['dailyRequests'], f: 'dailyRequests / 86400' },
  { field: 'peakQps', inputs: ['avgQps', 'peakFactor'], f: 'avgQps * peakFactor' },
  { field: 'bandwidthMbps', inputs: ['peakQps', 'payloadKb'], f: 'peakQps * payloadKb * 8 / 1000' },
  { field: 'storageGb', inputs: ['recordsPerDay', 'bytesPerRecord', 'retentionDays'], f: 'recordsPerDay * bytesPerRecord * retentionDays / 1e9' },
];

function derive(field, v) {
  if (field === 'dailyRequests') return v.users * v.requestsPerUserPerDay;
  if (field === 'avgQps') return v.dailyRequests / 86400;
  if (field === 'peakQps') return v.avgQps * v.peakFactor;
  if (field === 'bandwidthMbps') return (v.peakQps * v.payloadKb * 8) / 1000;
  return (v.recordsPerDay * v.bytesPerRecord * v.retentionDays) / 1e9;
}

function impliedNumbers(claims) {
  const known = { ...claims };
  const implied = {};
  for (const r of RULES) {
    if (!r.inputs.every((k) => known[k] !== undefined)) continue;
    const value = derive(r.field, known);
    implied[r.field] = Math.round(value * 10) / 10;
    if (known[r.field] === undefined) known[r.field] = value;
  }
  return implied;
}

function consistencyCheck(claims, tolerance) {
  const known = { ...claims };
  const checked = [];
  const conflicts = [];
  const unchecked = [];
  for (const r of RULES) {
    const ready = r.inputs.every((k) => known[k] !== undefined);
    if (!ready) {
      if (claims[r.field] !== undefined) unchecked.push(r.field);
      continue;
    }
    const value = derive(r.field, known);
    if (claims[r.field] === undefined) {
      known[r.field] = value;
      continue;
    }
    checked.push(r.field);
    const ratio = value === 0 ? (claims[r.field] === 0 ? 1 : Infinity) : claims[r.field] / value;
    if (ratio > tolerance || ratio < 1 / tolerance) conflicts.push({ field: r.field, stated: claims[r.field], implied: Math.round(value * 10) / 10 });
  }
  return { checked, conflicts, unchecked };
}

const drillDown = lesson('drill-down', 'Surviving the drill-down', `
## The probes are predictable

After you tell the story, the interviewer drills. The questions look improvised, but they come from a short, predictable tree:

- **"Why not X?"** Did you consider alternatives, and can you say why they lost?
- **"What broke?"** Did anything go wrong, and did you own the fix?
- **"What would you change?"** Can you judge your own work?
- **"How did you measure that?"** Are your numbers real?
- **"What was your part?"** Is the "I" in your story true?
- **"What was the scale?"** Do you know your own system?

Each probe can be pre-answered by one sentence in the story. The best preparation is to check your story against the tree and make sure each branch has at least one honest sentence ready.

The most dangerous probe is the quiet one: **numbers that do not add up**. If you say "about 10 million users" and "around 50 requests a second", a sharp interviewer does the division (10M users at even a few requests a day is hundreds a second) and starts doubting everything else.

| probe | a mid answer | a senior answer |
|---|---|---|
| "why not X?" | "we didn't think of it" or "X is bad" | the reason X lost, and when X would have won |
| "what broke?" | "nothing really" | a specific incident, their part in it, and the fix that stuck |
| "how did you measure?" | "it felt faster" | the metric, the percentile, and where the data came from |
| "what was the scale?" | a vague number | numbers that are consistent with each other |

### Worked example: checking your own numbers

\`\`\`js
const claims = { users: 2000000, requestsPerUserPerDay: 30, avgQps: 50 };
const dailyRequests = claims.users * claims.requestsPerUserPerDay; // 60,000,000 a day
const impliedQps = dailyRequests / 86400;                            // about 694 per second
const ratio = claims.avgQps / impliedQps;                            // about 0.07: off by 14x
\`\`\`

Line by line: users times requests per user gives requests a day. Dividing by 86,400 seconds gives the average rate those two claims imply, about 694 a second. The candidate also claimed 50 a second. The ratio is far outside any reasonable tolerance (say a factor of 2), so one of the three numbers is wrong. Find out which one before the interviewer does.

### Common mistakes

- Claiming nothing went wrong. Every real project had an incident or a surprise.
- Answering "why not X?" by attacking X instead of explaining your constraints.
- Rounding numbers so aggressively that they stop being consistent with each other.
- Getting defensive when a probe hits a weak spot; "I don't know, here is how I would find out" is a fine answer.
`, [
  quiz({
    slug: 'quiz-probe-tests',
    prompt: 'Interviewer, in a past-project round: "How did you know the new design was actually faster?" What is this probe mainly testing?',
    options: [
      'Whether your outcome numbers are real and you know where they came from',
      'Whether you remember the names of your monitoring tools',
      'Whether you can redesign the system on the spot',
      'Whether you agree that the old design was slow',
    ],
    answer: 0,
    hints: ['Measured, or felt?'],
    explanation: 'The measurement probe checks that your outcome claims rest on data: which metric, which percentile, before and after, from which source. "It felt faster" undermines the whole story, while "p99 from our APM, over the same week-of-traffic window" makes it credible.',
    skills: ['observability'],
  }),
  quiz({
    slug: 'quiz-which-senior-broke',
    difficulty: 2,
    title: 'Which answer is senior?',
    prompt: 'Interviewer: "What broke during that migration?" Which answer is the senior one?',
    options: [
      'A backfill locked the orders table for 4 minutes. I had skipped batching; I paused it, batched by 1k rows, and added a lock alert.',
      'Nothing really broke. We were careful, tested everything thoroughly, and the migration went smoothly from start to finish.',
      'We rebuilt it on a multi-region event bus with automated chaos testing and canary deploys, so after that, nothing could break anymore.',
      'Some things went wrong, as they always do, but the ops team handled those, so I was not very involved in that part.',
    ],
    answer: 0,
    hints: ['A specific failure, ownership, and a fix that stuck.'],
    explanation: 'The senior answer names a specific failure with a number, owns the cause, and gives both the immediate fix and the lasting one (batching and an alert). "Nothing broke" is not believable, the event-bus answer over-builds in response to one incident, and the last answer disowns the failure.',
    skills: ['senior-signals', 'failure-analysis'],
  }),
  flashcard({
    slug: 'card-probe-tree',
    front: 'What are the six standard drill-down probes in a past-project round?',
    back: '"Why not X?", "What broke?", "What would you change?", "How did you measure that?", "What was your part?", and "What was the scale?"',
    explanation: 'The tree is predictable, so you can prepare one honest sentence for each branch before the interview.',
  }),
  stepsEx({
    slug: 'worked-cache-drill',
    title: 'An interviewer drills into a cache rollout story',
    prompt: 'The candidate just told the order-history cache story (p99 2.4 s to 310 ms). Follow the interviewer\'s drill-down and predict the strong answer to each probe.',
    steps: [
      { text: 'Interviewer: "Why not just add a read replica?" Candidate: "We considered it. A replica spreads load, but the slow part was the query itself, a sort over all of a customer\'s orders, so a replica would have been just as slow."',
        question: 'Interviewer: "How did you invalidate the cache?" What makes a strong answer?', options: ['The exact trigger and what happens on a race', 'Saying the cache library handled invalidation automatically', 'Saying invalidation was not needed'], answer: 0 },
      { text: '"On every order write we deleted the customer\'s key after the transaction committed. A read racing a write could re-fill a stale value, so entries also had a 5-minute TTL as a backstop."',
        question: 'Interviewer: "What broke?" Which answer survives?', options: ['A specific cold-cache incident and the fix', '"Nothing broke"', '"The cache vendor had issues that week, so we waited"'], answer: 0 },
      { text: '"After a deploy flushed the cache, every customer missed at once and p99 went back to 2 seconds for 20 minutes. We found it from a support ticket. I added a hit-rate alert and warmed the cache for the top 10k customers on deploy."',
        question: 'Interviewer: "What was your part?" What is the honest, strong shape?', options: ['"I" for the design and rollout, "we" for the build, with names', '"I did all of it"', '"It was a team effort, so I would rather not single anyone out"'], answer: 0 },
      { text: '"I wrote the design doc, chose the invalidation scheme, and ran the rollout behind a flag. Raj built most of the cache client; we did invalidation together." Every answer is specific, numeric where it can be, and honest about ownership. **Senior extension:** volunteering the stale-read race and its TTL backstop before being asked shows the candidate understood the mechanism, not just the outcome.' },
    ],
    hints: ['Specific beats general on every probe.'],
    explanation: 'Each probe tests something different: alternatives, mechanism, failure, ownership. Specific answers with numbers and names survive them; general answers invite the next, harder probe. Pre-answering the race condition is the kind of unprompted depth that moves a note from mid to senior.',
    skills: ['caching'],
  }),
  stepsEx({
    slug: 'worked-numbers-add-up',
    title: 'When your numbers do not add up',
    prompt: 'A candidate says: "We had about 2M users, each doing around 30 requests a day, so about 50 requests a second, and each response was about 20 KB, so roughly 1 Gbps at peak." Check it like an interviewer would.',
    steps: [
      { text: 'Requests a day: 2,000,000 x 30 = **60M**.',
        question: 'What average rate does 60M a day imply?', options: ['About 694 per second', 'About 50 per second', 'About 6,900 per second'], answer: 0 },
      { text: '60,000,000 / 86,400 = **about 694 per second**, not 50. One of the three claims is off by more than 10x.',
        question: 'With 694 per second at 20 KB each, what is the average bandwidth?', options: ['About 111 Mbps', 'About 1 Gbps', 'About 11 Mbps'], answer: 0 },
      { text: '694 x 20 KB = 13.9 MB/s = **about 111 Mbps** on average. With a peak factor of 3 that is about 333 Mbps, so "roughly 1 Gbps at peak" would need a peak factor near 9.',
        question: 'What should the candidate do before the real interview?', options: ['Look up the real numbers and make them consistent', 'Drop all numbers from the story', 'Say the numbers more confidently, without hedging at all'], answer: 0 },
      { text: 'The fix is to find the real figures: maybe it was 2M *registered* users and 200k daily active, which gives about 69 a second and makes "50 a second" plausible. Distinguishing registered from active users, and average from peak, removes most contradictions. Course 54\'s estimation drills train the same arithmetic.' },
    ],
    hints: ['Users times requests, divided by 86,400.'],
    explanation: 'Interviewers often do this arithmetic silently. A contradiction does not just cost one number; it makes every other claim less believable. Checking your story\'s numbers against each other is cheap insurance, and this lesson\'s `consistencyCheck` challenge automates it.',
    skills: ['capacity-estimation'],
  }),
  matchEx({
    slug: 'match-probe-test',
    title: 'Probe to what it tests',
    prompt: 'Match each drill-down probe with what it is really testing.',
    pairs: [
      ['"Why not just use X?"', 'Whether alternatives were weighed'],
      ['"What broke?"', 'Ownership of failures'],
      ['"What would you change?"', 'Judgment about your own work'],
      ['"How did you measure that?"', 'Whether the outcome is real'],
      ['"What was your part?"', 'Whether the "I" is true'],
      ['"How big was it?"', 'Knowledge of your own system'],
    ],
    hints: ['Each probe has one main purpose.'],
    explanation: 'Knowing what each probe tests tells you what a good answer must contain: a reason, an owned incident, a specific change, a metric, a precise split of credit, or consistent numbers.',
  }),
  spotEx({
    slug: 'spot-probe-case',
    title: 'Ownership never detected',
    prompt: '`probeCoverage([\'I led the design and wrote the doc.\'], probes)` reports the `my-part` probe (keywords `\'i led\'`, `\'i wrote\'`) as uncovered. Click the buggy line.',
    code: code`
      function probeCoverage(story, probes) {
        const lower = story.map((s) => s.trim());
        const answers = {};
        for (const p of probes) {
          const i = lower.findIndex((s) => p.keywords.some((k) => s.includes(k)));
          if (i !== -1) answers[p.id] = i;
        }
        return answers;
      }`,
    bugLines: [2],
    hints: ['The keywords are lowercase. Is the story?'],
    explanation: 'Line 2 trims the sentences but never lowercases them, so "I led" never matches `\'i led\'`. The comparison on line 5 is fine once both sides are lowercase. Case-sensitive matching is a classic reason a keyword heuristic silently reports nothing.',
    skills: ['debugging'],
  }),
  fnEx({
    slug: 'probe-coverage',
    title: 'Which probes does my story already answer?',
    prompt:
      'Export `probeCoverage(story, probes)`. `story` is an array of sentences; `probes` is `[{ id, keywords }]` with lowercase keywords. A probe is covered by the first sentence (lowercased) that contains any of its keywords. Return `{ covered, uncovered, coverage, answers }`: covered and uncovered ids in probe order, `coverage` as covered / total rounded to 2 decimals (0 with no probes), and `answers` mapping each covered id to the index of its first covering sentence.\n\n' +
      'The tests use this probe list:\n\n' + PROBES.map((p) => '- `' + p.id + '`: ' + p.keywords.map((k) => '`' + k + '`').join(', ')).join('\n'),
    fn: 'probeCoverage',
    cases: casesFrom(probeCoverage, [
      [[
        'Order history was our slowest page, at about 40 requests a second.',
        'We considered a read replica instead of a cache.',
        'I designed the invalidation scheme.',
        'p99 went from 2.4 s to 310 ms, measured in our APM.',
      ], PROBES],
      [['It went really well and everyone was happy.'], PROBES],
      [['In hindsight I regret skipping batching; the backfill broke checkout.', 'My part was the rollout.'], PROBES],
      [['anything'], []],
    ]),
    starter: S('probeCoverage(story, probes)'),
    solution: join(exp(probeCoverage)),
    hints: ['Lowercase every sentence once.', '`findIndex` gives the first covering sentence or -1.'],
    explanation: 'The first story pre-answers four of six probes; the missing ones ("what broke?", "what would you change?") are exactly the two candidates most often leave out. Running this on your own story tells you which branch of the probe tree you have not prepared.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'implied-numbers',
    title: 'What do my numbers imply?',
    prompt:
      'Export `impliedNumbers(claims)`. `claims` may contain any of `users`, `requestsPerUserPerDay`, `dailyRequests`, `avgQps`, `peakFactor`, `peakQps`, `payloadKb`, `bandwidthMbps`, `recordsPerDay`, `bytesPerRecord`, `retentionDays`, `storageGb`.\n\n' +
      'Apply these rules in order. A rule applies when all its inputs are known; an input is known if it was claimed or implied by an earlier rule (a claimed value wins over an implied one):\n\n' +
      RULES.map((r) => '- `' + r.field + ' = ' + r.f + '`').join('\n') +
      '\n\nReturn an object with one entry per rule that applied, rounded to 1 decimal, even when that field was also claimed.',
    fn: 'impliedNumbers',
    cases: casesFrom(impliedNumbers, [
      [{ users: 2000000, requestsPerUserPerDay: 30, peakFactor: 3, payloadKb: 20 }],
      [{ dailyRequests: 8640000, avgQps: 50, peakFactor: 4, payloadKb: 5, recordsPerDay: 1000000, bytesPerRecord: 500, retentionDays: 365 }],
      [{ users: 100 }],
    ]),
    starter: S('impliedNumbers(claims)'),
    solution: join(constant('RULES', RULES.map(({ field, inputs }) => ({ field, inputs }))), local(derive), exp(impliedNumbers)),
    hints: ['Copy the claims into a "known" object and add implied values as you go.', 'Do not overwrite a claimed value with an implied one, but still report the implied value.'],
    explanation: 'Chaining the derivations is what an interviewer does in their head: users and requests give a daily total, which gives a rate, which gives bandwidth. In the second case the claimed `avgQps` of 50 is used for the later rules even though the daily total implies 100, which is exactly the kind of mismatch the challenge flags.',
    skills: ['capacity-estimation'],
    reviewOf: ref(M, 'drill-down', 'consistency-check'),
  }),
  codeEx({
    slug: 'consistency-check',
    title: 'Challenge: catch numbers that contradict each other',
    difficulty: 3,
    prompt:
      'Export `consistencyCheck(claims, tolerance)`. Use the same five rules as `impliedNumbers`, in the same order:\n\n' +
      RULES.map((r) => '- `' + r.field + ' = ' + r.f + '`').join('\n') +
      '\n\nWalk the rules in order. A rule is **ready** when all its inputs are known (claimed, or implied by an earlier rule; a claimed value always wins).\n\n' +
      '- If the rule is not ready: when its field was claimed, add the field to `unchecked`.\n' +
      '- If it is ready and its field was **not** claimed: remember the implied value as known and move on.\n' +
      '- If it is ready and its field **was** claimed: add the field to `checked`, and compare `ratio = claimed / implied`. If the ratio is above `tolerance` or below `1 / tolerance`, add `{ field, stated, implied }` to `conflicts` with `implied` rounded to 1 decimal. Treat an implied value of 0 as ratio 1 when the claim is also 0, and as out of tolerance otherwise.\n\n' +
      'Return `{ checked, conflicts, unchecked }`.',
    starter: S('consistencyCheck(claims, tolerance)'),
    solution: join(constant('RULES', RULES.map(({ field, inputs }) => ({ field, inputs }))), local(derive), exp(consistencyCheck)),
    tests: [
      t('the story from the worked example', `${has('consistencyCheck')}
        const claims = { users: 2000000, requestsPerUserPerDay: 30, avgQps: 50, peakFactor: 3, peakQps: 150, payloadKb: 20, bandwidthMbps: 1000 };
        assert.deepStrictEqual(mod.consistencyCheck(claims, 2), {
          checked: ['avgQps', 'peakQps', 'bandwidthMbps'],
          conflicts: [{ field: 'avgQps', stated: 50, implied: 694.4 }, { field: 'bandwidthMbps', stated: 1000, implied: 24 }],
          unchecked: [] });`),
      t('a consistent story passes', `${has('consistencyCheck')}
        const claims = { users: 200000, requestsPerUserPerDay: 30, dailyRequests: 6000000, avgQps: 70, recordsPerDay: 1000000, bytesPerRecord: 500, retentionDays: 365, storageGb: 200 };
        assert.deepStrictEqual(mod.consistencyCheck(claims, 2), { checked: ['dailyRequests', 'avgQps', 'storageGb'], conflicts: [], unchecked: [] });`),
      t('claims that cannot be checked', `${has('consistencyCheck')}
        const r = mod.consistencyCheck({ bandwidthMbps: 400, storageGb: 50, recordsPerDay: 10 }, 2);
        assert.deepStrictEqual(r, { checked: [], conflicts: [], unchecked: ['bandwidthMbps', 'storageGb'] });`),
      t('tolerance is inclusive and works both ways', `${has('consistencyCheck')}
        assert.deepStrictEqual(mod.consistencyCheck({ dailyRequests: 864000, avgQps: 20 }, 2).conflicts, []);
        assert.deepStrictEqual(mod.consistencyCheck({ dailyRequests: 864000, avgQps: 4 }, 2).conflicts, [{ field: 'avgQps', stated: 4, implied: 10 }]);
        assert.deepStrictEqual(mod.consistencyCheck({ users: 0, requestsPerUserPerDay: 5, dailyRequests: 0 }, 2), { checked: ['dailyRequests'], conflicts: [], unchecked: [] });`),
    ],
    hints: ['Keep a `known` copy of the claims and add implied values only for fields that were not claimed.', 'Each rule needs its own formula; a small `derive(field, values)` helper keeps the loop clean.', 'Compare with the ratio, not the difference, so the tolerance works at any scale.'],
    explanation: 'Because claimed values win, a wrong claim early in the chain is caught where it first meets a derivation: here `avgQps` conflicts with users times requests. The bandwidth conflict is separate: even using the claimed 150 peak QPS, 20 KB responses give about 24 Mbps, not 1,000. Two independent contradictions in one sentence of a story is common, and an interviewer who notices either one will start doubting the rest.',
    skills: ['capacity-estimation'],
  }),
  writtenEx({
    slug: 'written-three-probes',
    title: 'Mock answer: three drill-down probes',
    difficulty: 2,
    prompt:
      'Use your own project story if you drafted one, or this one: *"I moved our invoice emails from synchronous sends to a jobs table with a worker; silent failures went from about 2% to under 0.1%."*\n\n' +
      'Answer these three probes as you would out loud, 2 to 4 sentences each:\n\n' +
      '1. Interviewer: **"Why not just retry inside the request?"**\n' +
      '2. Interviewer: **"How did you measure the 2%?"**\n' +
      '3. Interviewer: **"What was your part, specifically?"**',
    starter: '1. Why not retry inside the request:\n\n2. How I measured:\n\n3. My part:\n',
    solution:
      '1. We considered it. Retrying in the request would have kept the user waiting through slow provider calls, and a deploy or crash mid-retry would lose the email entirely, because the retry state lived only in memory. The jobs table survives deploys, and the worker can back off for minutes when the provider is down. In-request retry would have been fine if failures were only brief blips.\n\n' +
      '2. Before the change we had no direct metric, which was the problem. I compared the invoices table against the provider\'s delivery log for one month and found 2.1% of invoices had no delivery record. After the change I added a daily reconciliation job that runs the same comparison, and it has stayed under 0.1% for the last quarter.\n\n' +
      '3. I wrote the design doc, built the jobs table and the worker, and wrote the reconciliation job. A teammate built the admin page that shows failed jobs, and our manager negotiated a higher rate limit with the provider. I ran the rollout, one customer segment at a time.',
    rubric: [
      { id: 'mid-why-not-reason', label: 'Mid bar: answers "why not" with the reason the alternative lost (lost state on crash, user waiting), not by dismissing it.' },
      { id: 'mid-measure-source', label: 'Mid bar: names where the number came from and how it was computed.' },
      { id: 'mid-specific-part', label: 'Mid bar: lists specific things they did, and credits others for their parts by role or name.' },
      { id: 'senior-when-alternative-wins', label: 'Senior bar: says when the rejected alternative would have been the right choice.' },
      { id: 'senior-measurement-gap', label: 'Senior bar: admits a measurement gap honestly (no metric before) and shows how it became a lasting metric.' },
    ],
    hints: ['Reason, source, and precise ownership.'],
    explanation: 'Each probe has a predictable strong shape: a reason plus a condition, a data source plus a method, and a precise split of credit. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The worked cache drill-down in this lesson shows the same shapes.',
    skills: ['architecture-decisions'],
    reviewOf: ref(M, 'drill-down', 'written-failure-caused'),
  }),
  writtenEx({
    slug: 'written-failure-caused',
    title: 'Senior follow-up: "Tell me about a failure you caused"',
    difficulty: 3,
    prompt:
      'Interviewer: **"Tell me about a production failure you caused. What happened, what did you do, and what changed afterwards?"** Use a real failure of your own if you have one (this app cannot verify it, so assess honestly), or answer for this one: *you shipped a migration that added an index without `CONCURRENTLY`, locking the orders table for 6 minutes during business hours.*\n\n' +
      'Write the answer (8 to 12 sentences): the impact with numbers, your role in causing it, the immediate response, the root cause beyond "I made a mistake", the lasting fix, and what you do differently now.',
    starter: 'What happened (impact):\n\nMy role:\n\nImmediate response:\n\nRoot cause:\n\nLasting fix:\n\nWhat I do differently:\n',
    solution:
      'What happened: I shipped a migration that created an index on the orders table without CONCURRENTLY. In Postgres that takes a lock that blocks writes, and on a 40M-row table it held for about 6 minutes at 2 pm. Checkout writes queued and then timed out: about 1,800 orders failed, and our error rate hit 30% on the checkout endpoint. My role: I wrote the migration and approved my own deploy; the reviewer did not catch it either, but it was my change. Immediate response: our alert fired after two minutes, I recognized my migration in the deploy log, and since cancelling the index build would have meant more uncertainty, we let it finish and then I posted the list of failed orders so support could contact customers. Root cause: the mistake was mine, but the system made it easy. Nothing in our pipeline distinguished a safe migration from a locking one, and migrations ran automatically during business hours. Lasting fix: I added a migration linter to CI that rejects index creation without CONCURRENTLY and flags other locking DDL, and we moved large-table migrations to a separate, manually triggered step with a lock timeout so a blocked migration fails fast instead of blocking writes. What I do differently: I check the lock level of any DDL on a large table before writing it, and when I review others\' migrations I ask "what lock does this take, and for how long?". Since then we have had no locking-migration incidents in about 18 months.',
    rubric: [
      { id: 'mid-owns-it', label: 'Mid bar: clearly owns the failure without blaming the reviewer or the tooling.' },
      { id: 'mid-impact-numbers', label: 'Mid bar: states the impact with numbers (duration, failed requests, error rate).' },
      { id: 'mid-immediate', label: 'Mid bar: describes the immediate response, including the effect on users and support.' },
      { id: 'senior-systemic-cause', label: 'Senior bar: finds the systemic cause beyond the individual mistake (no guard rails, migrations auto-run in business hours).' },
      { id: 'senior-lasting-fix', label: 'Senior bar: describes a lasting fix that protects everyone (CI lint, lock timeout, separate migration step), not just personal carefulness.' },
      { id: 'senior-evidence-fix-worked', label: 'Senior bar: gives evidence the fix worked over time.' },
    ],
    hints: ['Own it, then explain why the system let it happen.', 'A senior fix protects the whole team, not just you.'],
    explanation: 'The failure question tests ownership and whether you turn incidents into systemic improvements. Owning the mistake and fixing the system are both required; either alone reads as mid. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. This is self-assessment if you used your own failure: the rubric checks the shape of your answer, not the facts.',
    skills: ['senior-signals', 'failure-analysis'],
  }),
]);

export default module_(M, 'The Past-Project Deep Dive', [projectStory, drillDown]);
