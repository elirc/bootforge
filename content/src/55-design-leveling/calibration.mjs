import { lesson, module_, codeEx, fnEx, quiz, writtenEx, flashcard, fillEx, matchEx, stepsEx } from '../_lib.mjs';
import { t, has, ref, S, exp, local, constant, join, casesFrom } from './_dl.mjs';

const M = 'calibration';

// ---------- build-time references (also the graded solutions, via toString) ----------

function agreement(yours, reference) {
  const byDimension = {};
  const missing = [];
  let pairs = 0;
  let exact = 0;
  for (const id of Object.keys(reference)) {
    for (const dim of Object.keys(reference[id])) {
      if (!(dim in byDimension)) byDimension[dim] = { pairs: 0, exact: 0, diffSum: 0 };
      const mine = yours[id] === undefined ? undefined : yours[id][dim];
      if (mine === undefined) {
        missing.push(id + '/' + dim);
        continue;
      }
      const row = byDimension[dim];
      row.pairs += 1;
      row.diffSum += mine - reference[id][dim];
      pairs += 1;
      if (mine === reference[id][dim]) {
        row.exact += 1;
        exact += 1;
      }
    }
  }
  const out = {};
  let mostLenient = null;
  let best = 0;
  for (const dim of Object.keys(byDimension)) {
    const row = byDimension[dim];
    const meanDiff = row.pairs ? Math.round((row.diffSum / row.pairs) * 100) / 100 : 0;
    out[dim] = { pairs: row.pairs, exact: row.exact, meanDiff };
    if (meanDiff > best) {
      best = meanDiff;
      mostLenient = dim;
    }
  }
  return { exactRate: pairs ? Math.round((exact / pairs) * 100) / 100 : 0, byDimension: out, missing, mostLenient };
}

function levelDistribution(calls, levels) {
  const rank = (l) => levels.indexOf(l);
  const valid = calls.filter((c) => rank(c.level) !== -1);
  const order = [];
  const byTranscript = {};
  for (const c of valid) {
    if (!(c.transcript in byTranscript)) {
      byTranscript[c.transcript] = [];
      order.push(c.transcript);
    }
    byTranscript[c.transcript].push(c);
  }
  const consensusOf = {};
  const transcripts = order.map((id) => {
    const list = byTranscript[id];
    const counts = {};
    for (const l of levels) counts[l] = 0;
    for (const c of list) counts[c.level] += 1;
    let consensus = levels[0];
    for (const l of levels) if (counts[l] > counts[consensus]) consensus = l;
    consensusOf[id] = consensus;
    const ranks = list.map((c) => rank(c.level));
    const spread = Math.max(...ranks) - Math.min(...ranks);
    const majority = counts[consensus] * 2 > list.length;
    return { transcript: id, counts, consensus, spread, contested: spread >= 2 || !majority };
  });
  const sums = {};
  const graderOrder = [];
  for (const c of valid) {
    if (!(c.grader in sums)) {
      sums[c.grader] = { total: 0, n: 0 };
      graderOrder.push(c.grader);
    }
    sums[c.grader].total += rank(c.level) - rank(consensusOf[c.transcript]);
    sums[c.grader].n += 1;
  }
  const graders = {};
  for (const g of graderOrder) graders[g] = Math.round((sums[g].total / sums[g].n) * 100) / 100;
  return { transcripts, graders };
}

const LEVELS = ['no-hire', 'mid', 'senior'];

// ---------- Lesson 1: grading transcripts ----------

const grade = lesson('grade-transcripts', 'Grading mid and senior transcripts', `
## Learn the bar by grading it

The fastest way to learn what a senior answer sounds like is to grade answers the way an interviewer does. This lesson uses three **mini-cases**, each with short transcript excerpts at different levels. The excerpts were written for this course to illustrate common answer shapes; they are not recordings of real candidates.

1. **Permission-aware workspace search.** "Search across all docs, tasks, and comments in a workspace, only returning what this user can see." The hard part: filtering by permission at query time versus indexing permissions, and how fast a revoked share disappears from results.
2. **CMS with drafts, preview, and scheduled publishing.** "Editors draft, preview, and schedule posts; publishing must hit the CDN at exactly 9:00." The hard parts: versioned content, a durable scheduler, and purging the cache in the right order.
3. **Coupon and promotions engine.** "Marketing creates codes with rules: once per customer, first 1,000 redemptions, stackable or not." The hard parts: the redemption-limit race, rule evaluation order, and abuse. The race has the same shape as course 54's flash-sale seat drop, so you can grade it against a problem you have already solved.

For each excerpt, grade the evidence per dimension first, then the level. The level follows from the notes, not the other way round.

| dimension | a mid excerpt shows | a senior excerpt adds |
|---|---|---|
| depth | the right mechanism for the hard part | its failure mode and how it is contained |
| trade-offs | one cost named | a number and a switch condition |
| operations | "we would monitor it" | the specific signal and what pages |
| navigation | follows the interviewer's lead | steers to the hard part unprompted |

### Worked example: calibrating your own grading

Self-assessment drifts. The fix is to compare your grades with a reference and look for a pattern.

\`\`\`js
const mine = { 'search-mid': { depth: 3, ops: 3 }, 'cms-mid': { depth: 3, ops: 2 } };
const ref  = { 'search-mid': { depth: 2, ops: 2 }, 'cms-mid': { depth: 3, ops: 1 } };
// depth: (3-2) + (3-3) = 1 over 2 pairs, mean +0.5
// ops:   (3-2) + (2-1) = 2 over 2 pairs, mean +1.0  -> I am most lenient on operations
\`\`\`

Line by line: each transcript gets a rating per dimension from you and from the reference. Subtracting the reference rating from yours, per dimension, shows direction, not just disagreement. A positive mean means you grade that dimension more generously than the reference. Here operations is +1.0: you are giving credit for "we would monitor it" that the reference does not. That is also the dimension you are most likely to under-deliver on in your own answers.

### Common mistakes

- Grading the level first and then finding evidence to fit it.
- Rewarding confident delivery over content.
- Giving operations credit for the word "monitoring".
- Treating these excerpts, or any reference grade, as an official bar. They model common practice, and real rubrics differ.
`, [
  quiz({
    slug: 'quiz-level-search-weak',
    prompt:
      'Mini-case: permission-aware workspace search. Candidate: *"We put every doc, task, and comment into the search index. When a user searches, we take the top 20 hits and drop the ones they can\'t see, then show the rest."* Where does this excerpt land?',
    options: [
      'Below the mid bar: post-filtering breaks pages and can leak counts',
      'A solid mid answer with one small gap',
      'Senior: simple and pragmatic',
      'Cannot be judged without knowing which search technology and index they would use',
    ],
    answer: 0,
    hints: ['What happens when 19 of the top 20 hits are hidden?'],
    explanation: 'Filtering after the top-20 cut means a user can get a page with one result, or none, while matching documents exist further down, and any hit count leaks what exists. The hard part of the prompt is exactly where permissions are applied, and this excerpt gets it wrong.',
  }),
  quiz({
    slug: 'quiz-level-cms-mid',
    difficulty: 2,
    prompt:
      'Mini-case: CMS scheduled publishing. Candidate: *"Posts have versions; publishing points the live pointer at a version. A scheduler job runs every minute, finds posts due, flips the pointer in a transaction, then purges the CDN path. Editors preview a draft version at a private URL."* No mention of late jobs, failed purges, or monitoring. Where does it land?',
    options: [
      'Solid mid: correct mechanism, but no failure handling or operations',
      'Senior: it covers versioning, scheduling, and purging',
      'Below the mid bar: a scheduler is the wrong approach',
      'Senior, because the transaction makes it safe',
    ],
    answer: 0,
    hints: ['What happens if the job runs at 9:03, or the purge call fails?'],
    explanation: 'The mechanism is right: versions with a live pointer, a durable scheduled flip, purge after commit, private previews. But "exactly 9:00" invites failure questions (a late job, a failed purge leaving stale pages) and the excerpt has none of them. That is the classic mid-bar answer: correct, complete for the happy path, no failure or operations evidence.',
  }),
  quiz({
    slug: 'quiz-level-coupon-senior',
    difficulty: 2,
    prompt:
      'Mini-case: coupon engine. Candidate: *"The cap is a conditional update, `used < max_uses`, checking one row changed, plus a unique index on (code, customer). At 2k redemptions a second on a hot code that row serializes; fine below about 5k, and past that I\'d split the cap into buckets. Rules evaluate in a fixed order: eligibility, then stacking, then limits last so we don\'t burn a use on a rejected cart. I\'d alert on redemptions per code per minute, since leaked codes spike."* Where does it land?',
    options: [
      'Senior: mechanism, numbers, evolution trigger, ordering, and ops',
      'Mid: correct but missing failure handling',
      'Below the mid bar: conditional updates do not scale',
      'Cannot tell without the full 45 minutes',
    ],
    answer: 0,
    hints: ['Count the kinds of evidence: mechanism, number, trigger, ordering reason, operations.'],
    explanation: 'In a few sentences the candidate gives the atomic mechanism, quantifies the contention, states when and how it would evolve, justifies the evaluation order with a failure it prevents, and names a specific abuse signal. Each is a separate piece of senior evidence; the excerpt would fill several dimensions of the notes.',
    skills: ['senior-signals'],
  }),
  quiz({
    slug: 'quiz-which-senior-search',
    difficulty: 2,
    title: 'Which answer is senior?',
    prompt: 'Interviewer: "How do permissions work in your workspace search?" Which answer is the senior one?',
    options: [
      'Index each doc\'s allowed groups, filter in the query; revokes reach the index in seconds via change events, and opening re-checks.',
      'We search everything, then remove results the user cannot see before returning the page, which keeps the index simple.',
      'Each user gets a private index of what they can see, sharded by user across regions, so permissions never need checking at query time.',
      'Permissions are checked by the auth service, so the search system does not need to know anything about them.',
    ],
    answer: 0,
    hints: ['Where is the filter, how stale can it be, and what is the backstop?'],
    explanation: 'The senior answer filters inside the query (so paging and counts stay correct), states the revocation lag and how it is bounded, and adds a backstop check when a document is opened. Post-filtering breaks pagination, per-user indexes over-build and explode storage for shared documents, and deferring to the auth service ignores where the filtering has to happen.',
    skills: ['senior-signals', 'authorization'],
  }),
  matchEx({
    slug: 'match-excerpt-dimension',
    title: 'Excerpt to the dimension it is evidence for',
    prompt: 'Match each transcript excerpt with the scoring dimension it is strongest evidence for.',
    pairs: [
      ['"Before I draw anything: is publishing time per post or per site?"', 'Problem navigation'],
      ['"Purge after the commit, or readers can cache the old version again."', 'Technical depth'],
      ['"Buckets cut contention, but the cap can overshoot by one per bucket."', 'Trade-offs'],
      ['"Alert if a due post is still unpublished two minutes after its time."', 'Operational awareness'],
      ['"I will skip comments and spend the time on scheduling, if that works?"', 'Communication'],
    ],
    hints: ['What question does each sentence answer for the interviewer?'],
    explanation: 'Grading by dimension keeps you honest: each sentence fills one box. When you grade a transcript, find at least one sentence per box before deciding the level, and note which boxes stay empty.',
  }),
  matchEx({
    slug: 'match-case-hard-part',
    title: 'Mini-case to its hard part',
    prompt: 'Match each prompt with the part of the design where most of the signal lives.',
    pairs: [
      ['Permission-aware workspace search', 'Where permission filtering happens and revocation lag'],
      ['CMS scheduled publishing at 9:00', 'A durable scheduler and purge ordering'],
      ['Coupon engine, first 1,000 uses', 'The redemption-limit race'],
      ['Flash-sale ticket drop (course 54)', 'Seat holds that expire under load'],
    ],
    hints: ['Where would a naive design fail?'],
    explanation: 'Every prompt has one or two mechanisms where naive designs break. Grading gets much faster once you know where to look: an excerpt that never reaches the hard part cannot be above the mid bar on depth.',
  }),
  stepsEx({
    slug: 'worked-grade-cms',
    title: 'Grading three CMS excerpts',
    prompt: 'Three candidates answered "Publishing must hit the CDN at exactly 9:00. How?" Grade them in turn.',
    steps: [
      { text: '**Excerpt A:** *"At 9:00 a cron job publishes the post and the CDN picks it up."* No versions, no purge, no mention of what "publishes" means.',
        question: 'Where does A land?', options: ['Below the mid bar: no mechanism for the hard part', 'Mid: it uses a scheduled job, which is the right shape', 'Senior: it is simple'], answer: 0 },
      { text: 'A names a cron job but not what it changes, and "the CDN picks it up" ignores that the CDN is holding the old page. **Excerpt B:** *"Versions plus a live pointer; a scheduler flips it in a transaction at 9:00 and then purges the CDN path."*',
        question: 'Where does B land?', options: ['Mid: right mechanism, happy path only', 'Senior: complete and easy to follow', 'Below the mid bar'], answer: 0 },
      { text: 'B is correct and complete for the happy path, which is the mid bar. **Excerpt C** adds: *"The job claims due posts with a row lock so two schedulers can\'t double-publish; if the purge fails, it retries and we alert on any post still stale at 9:02. For exactly 9:00 I\'d pre-warm: write the new version to the CDN with a short TTL at 8:59."*',
        question: 'What moves C above B?', options: ['Failure handling, a specific alert, and a mechanism for "exactly"', 'More components', 'A longer answer'], answer: 0 },
      { text: 'C addresses the two failure modes the prompt invites (double runs and failed purges), turns "exactly 9:00" into a mechanism, and names the alert. Each of those is evidence on a different dimension, which is why C reads as senior. **Grading habit:** write the evidence for each excerpt before you name its level.' },
    ],
    hints: ['Evidence per dimension first, then the level.'],
    explanation: 'Grading three versions of the same answer side by side makes the bar concrete: the jump from A to B is mechanism, and the jump from B to C is failure handling, operations, and taking the requirement literally.',
    skills: ['architecture-review'],
  }),
  stepsEx({
    slug: 'worked-calibrate-yourself',
    title: 'Finding your own grading bias',
    prompt: 'You graded six excerpts on depth and operations, 1 to 4, and compared them with the course\'s reference grades. Find the pattern.',
    steps: [
      { text: 'Depth: you matched the reference on 4 of 6 and were one point high on 2. Operations: you matched on 1 of 6 and were one point high on the other 5.',
        question: 'What is your mean difference on operations?', options: ['About +0.83', 'About -0.83', 'Exactly 0'], answer: 0 },
      { text: 'Five excerpts at +1 and one at 0 is 5/6, **about +0.83**. On depth it is 2/6, about +0.33. You are lenient on both, much more on operations.',
        question: 'What does the operations bias most likely mean?', options: ['You give credit for vague mentions like "we would monitor it"', 'The reference grades are wrong, since operations is subjective', 'Operations does not matter'], answer: 0 },
      { text: 'Looking back at the excerpts you over-graded, four of the five only said "monitoring" or "dashboards" with no signal or threshold. You were crediting the word, not the evidence.',
        question: 'What should you change in your own answers?', options: ['Always name the signal, threshold, and action', 'Stop mentioning operations', 'Mention monitoring more often, in every section of the answer'], answer: 0 },
      { text: 'The calibration loop is: grade, compare, find the dimension with the biggest positive bias, and fix it in your own answers first, because a dimension you grade leniently is usually one you under-deliver on. This lesson\'s `agreement` drill computes exactly this table.' },
    ],
    hints: ['Mean of (your grade minus reference) per dimension.'],
    explanation: 'Signed differences show direction, which is what you can act on. A strong positive bias on one dimension is a precise, fixable finding about both your grading and your own answers.',
  }),
  fnEx({
    slug: 'agreement',
    title: 'How well do my grades match the reference?',
    prompt:
      'Export `agreement(yours, reference)`. Both map a transcript id to `{ dimension: rating }`. Walk the **reference** (transcripts in key order, dimensions in key order). A pair is missing when you did not rate it; record it as `\'transcript/dimension\'` in `missing` and skip it.\n\n' +
      'Return `{ exactRate, byDimension, missing, mostLenient }`:\n' +
      '- `exactRate`: exact matches / rated pairs, 2 decimals (0 with no pairs).\n' +
      '- `byDimension`: for each dimension in first-seen order, `{ pairs, exact, meanDiff }` with `meanDiff` the mean of (yours minus reference), 2 decimals (0 with no pairs).\n' +
      '- `mostLenient`: the dimension with the largest positive `meanDiff` (ties: the first), or `null` if none is positive.',
    fn: 'agreement',
    cases: casesFrom(agreement, [
      [
        { 'search-mid': { depth: 3, ops: 3 }, 'cms-mid': { depth: 3, ops: 2 } },
        { 'search-mid': { depth: 2, ops: 2 }, 'cms-mid': { depth: 3, ops: 1 } },
      ],
      [
        { a: { depth: 2, tradeoffs: 1 }, b: { depth: 4 } },
        { a: { depth: 3, tradeoffs: 2 }, b: { depth: 4, tradeoffs: 3 }, c: { depth: 1 } },
      ],
      [{}, {}],
    ]),
    starter: S('agreement(yours, reference)'),
    solution: join(exp(agreement)),
    hints: ['Accumulate pairs, exact matches, and a sum of differences per dimension.', 'Round only when building the result.'],
    explanation: 'Exact-match rate tells you how often you agree; the signed mean difference per dimension tells you which way you drift. In the second case no dimension has a positive mean difference, so you are as harsh as or harsher than the reference everywhere and `mostLenient` is `null`, which is a different but equally useful finding.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'grade-transcripts', 'level-distribution'),
  }),
  codeEx({
    slug: 'level-distribution',
    title: 'Challenge: consensus and leniency across graders',
    difficulty: 3,
    prompt:
      'Export `levelDistribution(calls, levels)`. A study group graded the same transcripts. `calls` is `[{ transcript, grader, level }]`; `levels` lists levels from lowest to highest (for example `' + JSON.stringify(LEVELS) + '`). Ignore calls whose level is not in `levels`.\n\n' +
      'For each transcript (in order of first appearance):\n' +
      '- `counts`: an object with every level in `levels` order and how many graders chose it.\n' +
      '- `consensus`: the level with the most votes; ties go to the **lower** level (a conservative call).\n' +
      '- `spread`: the highest chosen level\'s index minus the lowest chosen level\'s index.\n' +
      '- `contested`: true when `spread >= 2`, or when the consensus has no strict majority (`votes * 2 <= total`).\n\n' +
      'For each grader (in order of first appearance), `leniency` is the mean of (index of their level minus index of that transcript\'s consensus) over their calls, rounded to 2 decimals.\n\n' +
      'Return `{ transcripts: [{ transcript, counts, consensus, spread, contested }], graders: { grader: leniency } }`.',
    starter: S('levelDistribution(calls, levels)'),
    solution: join(exp(levelDistribution)),
    tests: [
      t('a study group grades three excerpts', `${has('levelDistribution')}
        const levels = ${JSON.stringify(LEVELS)};
        const calls = [
          { transcript: 'cms-b', grader: 'ana', level: 'mid' },
          { transcript: 'cms-b', grader: 'bo', level: 'senior' },
          { transcript: 'cms-b', grader: 'cy', level: 'mid' },
          { transcript: 'cms-c', grader: 'ana', level: 'senior' },
          { transcript: 'cms-c', grader: 'bo', level: 'senior' },
          { transcript: 'cms-c', grader: 'cy', level: 'senior' },
          { transcript: 'search-a', grader: 'ana', level: 'no-hire' },
          { transcript: 'search-a', grader: 'bo', level: 'senior' },
          { transcript: 'search-a', grader: 'cy', level: 'mid' },
        ];
        assert.deepStrictEqual(mod.levelDistribution(calls, levels), {
          transcripts: [
            { transcript: 'cms-b', counts: { 'no-hire': 0, mid: 2, senior: 1 }, consensus: 'mid', spread: 1, contested: false },
            { transcript: 'cms-c', counts: { 'no-hire': 0, mid: 0, senior: 3 }, consensus: 'senior', spread: 0, contested: false },
            { transcript: 'search-a', counts: { 'no-hire': 1, mid: 1, senior: 1 }, consensus: 'no-hire', spread: 2, contested: true },
          ],
          graders: { ana: 0, bo: 1, cy: 0.33 } });`),
      t('a tie with no majority is contested even with a small spread', `${has('levelDistribution')}
        const r = mod.levelDistribution([
          { transcript: 't', grader: 'a', level: 'mid' },
          { transcript: 't', grader: 'b', level: 'senior' },
        ], ${JSON.stringify(LEVELS)});
        assert.deepStrictEqual(r.transcripts, [{ transcript: 't', counts: { 'no-hire': 0, mid: 1, senior: 1 }, consensus: 'mid', spread: 1, contested: true }]);
        assert.deepStrictEqual(r.graders, { a: 0, b: 1 });`),
      t('unknown levels are ignored; custom level lists work', `${has('levelDistribution')}
        const r = mod.levelDistribution([
          { transcript: 'x', grader: 'a', level: 'L4' },
          { transcript: 'x', grader: 'b', level: 'L5' },
          { transcript: 'x', grader: 'c', level: 'L5' },
          { transcript: 'x', grader: 'd', level: 'staff?' },
        ], ['L3', 'L4', 'L5']);
        assert.deepStrictEqual(r.transcripts[0], { transcript: 'x', counts: { L3: 0, L4: 1, L5: 2 }, consensus: 'L5', spread: 1, contested: false });
        assert.deepStrictEqual(r.graders, { a: -1, b: 0, c: 0 });`),
      t('no calls', `${has('levelDistribution')}
        assert.deepStrictEqual(mod.levelDistribution([], ${JSON.stringify(LEVELS)}), { transcripts: [], graders: {} });`),
    ],
    hints: ['Group calls by transcript first, keeping first-seen order.', 'Pick the consensus by scanning levels from lowest to highest and only replacing on a strictly higher count.', 'Leniency needs the consensus, so compute transcripts before graders.'],
    explanation: 'Group calibration is how interviewers keep a bar consistent, and it works the same way for a study group. `search-a` is the interesting row: three graders, three different levels, so the excerpt itself is ambiguous and worth discussing. A grader with a consistently positive leniency, like `bo` here, is giving credit the group does not, usually for confident delivery or vague operations talk.',
    skills: ['data-transformation', 'architecture-review'],
  }),
  writtenEx({
    slug: 'written-feedback-search',
    title: 'Write feedback on a mid search transcript',
    difficulty: 2,
    prompt:
      'Mini-case: permission-aware workspace search. The candidate\'s answer, summarized:\n\n' +
      '> "Docs, tasks, and comments are indexed in a search cluster, fed by change events from Postgres. Each indexed item stores its workspace id and the ids of groups allowed to see it. A query filters by workspace and by the user\'s group ids, so pages and counts are correct. The index lags the database by a few seconds."\n\n' +
      'Write the feedback you would file as the interviewer (6 to 9 sentences): the evidence per dimension, the level you would recommend, and the two probes you would have asked if you had more time.',
    starter: 'Evidence:\n\nLevel:\n\nProbes I would ask:\n',
    solution:
      'Evidence: navigation is not visible in this excerpt. Design is correct: the index is fed by change events, and filtering by workspace and allowed groups inside the query keeps pagination and counts right, which is the hard part of this prompt. Depth is at the mechanism level: the candidate knows where the filter goes and why, and mentions index lag. Trade-offs: the lag is named but not connected to its consequence. There is no evidence on operations, and nothing on revocation: when a user loses access, how long can they still find the document? Level: solid mid. The mechanism is right and the lag is acknowledged, but the failure mode the lag creates (a revoked user still seeing results) is not addressed, and there is nothing about how lag is measured. Probes I would ask: "A user is removed from a group. How long until they stop seeing its docs in search, and is that acceptable?" and "A group has 50,000 members and its permissions change. What happens to the indexing pipeline?"',
    rubric: [
      { id: 'mid-evidence-specific', label: 'Mid bar: cites specific evidence (filter in the query, change-event indexing, lag mentioned) rather than general praise.' },
      { id: 'mid-level-from-evidence', label: 'Mid bar: recommends a level that follows from the evidence.' },
      { id: 'mid-empty-dimensions', label: 'Mid bar: names the dimensions with no evidence (operations, navigation).' },
      { id: 'senior-revocation-probe', label: 'Senior bar: identifies revocation lag as the unaddressed consequence and turns it into a probe.' },
      { id: 'senior-fanout-probe', label: 'Senior bar: the second probe targets a real scaling failure (a large group change re-indexing many documents).' },
    ],
    hints: ['Grade what is there, then name what is missing and why it matters for this prompt.'],
    explanation: 'Writing feedback forces you to separate "correct" from "complete at depth". Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The probes you write are the follow-ups you should answer unprompted in your own version.',
    skills: ['architecture-review', 'authorization'],
    reviewOf: ref(M, 'grade-transcripts', 'written-one-change'),
  }),
  writtenEx({
    slug: 'written-grade-coupon',
    title: 'Grade a coupon transcript by dimension',
    difficulty: 2,
    prompt:
      'Mini-case: coupon engine. The candidate\'s answer, summarized:\n\n' +
      '> "I asked whether codes are single-use or capped, and whether they stack. Coupons live in Postgres. To redeem, I check `used < max_uses` and then increment `used`. Stacking: we apply all valid coupons, largest discount first. I would cache coupon rules in Redis for speed."\n\n' +
      'Grade it (5 to 8 sentences): one line of evidence per dimension (navigation, design, depth, trade-offs, operations, communication), the level, and the single most important problem.',
    starter: 'Navigation:\nDesign:\nDepth:\nTrade-offs:\nOperations:\nCommunication:\nLevel:\nMost important problem:\n',
    solution:
      'Navigation: good, asked the two questions that change the design (caps and stacking). Design: reasonable store and a rule cache. Depth: the redemption path is a check-then-increment, which oversells under concurrency, so depth on the hard part is wrong. Trade-offs: the Redis cache is justified only by "speed", with no hit rate, staleness, or invalidation discussed. Operations: no evidence. Communication: clear and organized. Level: below the mid bar on this excerpt, despite good navigation, because the core mechanism has a correctness bug. Most important problem: the check and the increment must be one atomic conditional update (`UPDATE ... SET used = used + 1 WHERE code = ? AND used < max_uses`, checking one row changed), otherwise the first 1,000 becomes 1,040.',
    rubric: [
      { id: 'mid-per-dimension', label: 'Mid bar: gives one line of evidence for each of the six dimensions, including "no evidence" where true.' },
      { id: 'mid-race-found', label: 'Mid bar: identifies the check-then-increment race as the most important problem.' },
      { id: 'mid-level-consistent', label: 'Mid bar: the level reflects that the core mechanism is wrong, even though navigation was good.' },
      { id: 'senior-fix-precise', label: 'Senior bar: states the precise fix (one conditional update, check the affected row count) rather than "use a lock".' },
      { id: 'senior-cache-critique', label: 'Senior bar: notes that caching rules is fine but must never decide redemption, and that "speed" is not a reason.' },
    ],
    hints: ['Is the redemption check atomic?'],
    explanation: 'Good navigation cannot rescue a broken core mechanism; a correctness bug in the hard part usually decides the level. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items.',
    skills: ['consistency'],
  }),
  writtenEx({
    slug: 'written-one-change',
    title: 'Senior follow-up: the one change that moves it to senior',
    difficulty: 3,
    prompt:
      'Use the mid search transcript from "Write feedback on a mid search transcript" (index fed by change events, filter by workspace and allowed group ids in the query, a few seconds of lag). The candidate asks you after the mock: **"What is the one thing I could have said that would have moved this to senior?"**\n\n' +
      'Pick one change, write it as the 3 to 5 sentences they should have said, and then explain (3 to 5 sentences) why that change and not the others you considered.',
    starter: 'What they should have said:\n\nWhy this change and not the others:\n',
    solution:
      'What they should have said: "The lag matters most for revocation: if someone is removed from a group, they can still find its documents in search until the index catches up. Normally that is a few seconds; I would alert if index lag passes 30 seconds, and I would re-check permission against Postgres when a result is opened, so a stale index can leak a title but never content. If titles themselves are sensitive, revocations can go through a priority queue in the indexer. A group with 50,000 members changing is one row update in the group table, because documents store group ids, not user ids, so it does not fan out to re-indexing."\n\n' +
      'Why this change: I considered adding numbers (index size, query rate) and an operations section separately, but this one change delivers both, plus a failure mode, in the place this prompt is hardest. The prompt says "only returning what this user can see", so revocation is the requirement most likely to be probed, and the answer shows the candidate understood the consequence of their own design choice (async indexing). It also adds a backstop (re-check on open), which is the kind of defense-in-depth that reads as senior. A generic "I would add monitoring" would have filled the operations box but not the depth gap.',
    rubric: [
      { id: 'mid-one-change', label: 'Mid bar: picks one specific change rather than a list of everything missing.' },
      { id: 'mid-said-out-loud', label: 'Mid bar: writes it as sentences the candidate could actually say.' },
      { id: 'mid-tied-to-prompt', label: 'Mid bar: ties the change to the prompt\'s hard requirement (only what the user can see).' },
      { id: 'senior-multi-dimension', label: 'Senior bar: chooses a change that adds evidence on several dimensions at once (failure mode, operations threshold, backstop).' },
      { id: 'senior-why-not-others', label: 'Senior bar: explains why this beats the alternatives considered, not just why it is good.' },
    ],
    hints: ['Which single change fills the most empty boxes in the notes?', 'Revocation is the consequence of async indexing.'],
    explanation: 'Finding the single highest-leverage delta is a calibration skill: it requires knowing where the prompt is hard, which dimensions are empty, and which sentence fills several at once. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items.',
    skills: ['senior-signals', 'authorization'],
  }),
]);

// ---------- Lesson 2: upgrading answers ----------

const BUZZ = ['kafka', 'kubernetes', 'microservices', 'graphql', 'cassandra', 'redis', 'elasticsearch', 'sharding'];
const COST_WORDS = ['cost', 'downside', 'trade-off', 'tradeoff', 'at the expense of'];
const REASON_WORDS = ['because', 'so that', 'since'];
const FEATURES = ['hasNumbers', 'namesCost', 'hasSwitchCondition'];

function sentences(text) {
  return text.split(/[.!?]+/).map((s) => s.trim()).filter((s) => s.length > 0);
}

function lintAnswer(text) {
  const lower = text.toLowerCase();
  const parts = sentences(lower);
  const hasNumbers = /\d/.test(text);
  const namesCost = COST_WORDS.some((w) => lower.includes(w));
  const hasSwitchCondition = parts.some((s) => /\b(if|once|when|unless)\b/.test(s) && /\b(switch|move|migrate|revisit)/.test(s));
  const buzzwordsWithoutReason = BUZZ.filter((b) => parts.some((s) => s.includes(b) && !REASON_WORDS.some((r) => s.includes(r))));
  return { hasNumbers, namesCost, hasSwitchCondition, buzzwordsWithoutReason };
}

function deltaChecklist(midAnswer, seniorAnswer) {
  const a = lintAnswer(midAnswer);
  const b = lintAnswer(seniorAnswer);
  return {
    added: FEATURES.filter((f) => !a[f] && b[f]),
    lost: FEATURES.filter((f) => a[f] && !b[f]),
    buzzwordsResolved: a.buzzwordsWithoutReason.filter((w) => !b.buzzwordsWithoutReason.includes(w)),
    buzzwordsIntroduced: b.buzzwordsWithoutReason.filter((w) => !a.buzzwordsWithoutReason.includes(w)),
  };
}

function prioritizeDeltas(gaps, minutesLeft) {
  const names = gaps.map((g) => g.delta);
  let best = null;
  for (let mask = 0; mask < 1 << gaps.length; mask++) {
    const picked = [];
    for (let i = 0; i < gaps.length; i++) if (mask & (1 << i)) picked.push(i);
    const chosen = new Set(picked.map((i) => names[i]));
    const closed = picked.every((i) => gaps[i].requires.every((r) => chosen.has(r)));
    if (!closed) continue;
    const minutes = picked.reduce((s, i) => s + gaps[i].minutes, 0);
    if (minutes > minutesLeft) continue;
    const value = picked.reduce((s, i) => s + gaps[i].value, 0);
    const better = () => {
      if (value !== best.value) return value > best.value;
      if (minutes !== best.minutes) return minutes < best.minutes;
      for (let k = 0; k < Math.min(picked.length, best.picked.length); k++) if (picked[k] !== best.picked[k]) return picked[k] < best.picked[k];
      return picked.length < best.picked.length;
    };
    if (best === null || better()) best = { picked, minutes, value };
  }
  const say = best.picked.map((i) => names[i]);
  return { say, minutes: best.minutes, value: best.value, skipped: names.filter((n) => !say.includes(n)) };
}

const LINT_SRC = [constant('BUZZ', BUZZ), constant('COST_WORDS', COST_WORDS), constant('REASON_WORDS', REASON_WORDS), local(sentences), local(lintAnswer)];

const COUPON_GAPS = [
  { delta: 'atomic-cap', minutes: 2, value: 5, requires: [] },
  { delta: 'contention-number', minutes: 1, value: 2, requires: ['atomic-cap'] },
  { delta: 'bucket-evolution', minutes: 2, value: 2, requires: ['contention-number'] },
  { delta: 'evaluation-order', minutes: 2, value: 3, requires: [] },
  { delta: 'abuse-alert', minutes: 1, value: 2, requires: [] },
  { delta: 'rollout', minutes: 2, value: 1, requires: [] },
];

const upgrade = lesson('upgrade-answers', 'Upgrading a mid answer to senior', `
## The senior deltas

A senior answer is usually not a different design. It is the same correct design plus a handful of **deltas**, each of which adds evidence the mid answer lacked:

1. **Numbers**: the estimate that justifies the choice.
2. **Failure**: what breaks, and how it is contained.
3. **Evolution**: the trigger that would change the design, and what it changes to.
4. **Operations**: the signal, the threshold, the alert, the rollout.
5. **Cost**: what the choice costs, in money or complexity.
6. **Scope control**: what you deliberately left out, and why.

Upgrading is a skill you can practice on any mid answer: read it, mark which deltas are missing, and add the cheapest high-value ones first. In a real round you rarely have time for all six, so **prioritize**: the delta on the prompt's hard part comes first, and a delta that depends on another (an evolution trigger needs the number it is a trigger for) comes after it.

| delta | a mid sentence | the senior upgrade |
|---|---|---|
| numbers | "it should handle the load" | "2k redemptions a second on one hot row; fine below about 5k" |
| failure | (absent) | "if the purge fails, retry and alert on any post stale at 9:02" |
| evolution | (absent) | "past 5k a second, split the cap into 10 buckets" |
| operations | "we'd monitor it" | "alert on redemptions per code per minute; leaked codes spike" |
| scope | (absent) | "stacking across merchants is out of scope for v1" |

### Worked example: which deltas fit in four minutes?

\`\`\`js
const gaps = [
  { delta: 'atomic-cap', minutes: 2, value: 5, requires: [] },
  { delta: 'contention-number', minutes: 1, value: 2, requires: ['atomic-cap'] },
  { delta: 'abuse-alert', minutes: 1, value: 2, requires: [] },
  { delta: 'rollout', minutes: 2, value: 1, requires: [] },
];
// best within 4 minutes: atomic-cap + contention-number + abuse-alert = 4 min, value 9
\`\`\`

Line by line: each gap is a delta you could add, with a rough cost in minutes and a value (how much evidence it adds on the hard part). \`contention-number\` requires \`atomic-cap\`, because a contention estimate only makes sense once the atomic update is on the board. With four minutes, the best set is the atomic cap, its contention number, and the abuse alert; rollout is worth less and does not fit. The values are a judgment call, which is the point: deciding what to say in the time left is itself a senior skill.

### Common mistakes

- Treating "more components" as an upgrade. Deltas are evidence, not boxes.
- Adding an evolution trigger without the number it depends on.
- Spending the last five minutes on the lowest-value delta because it was next on your list.
- Rewriting the whole answer when two sentences would do.
`, [
  quiz({
    slug: 'quiz-not-a-delta',
    prompt: 'Which of these is NOT one of the senior deltas you add to a mid answer?',
    options: [
      'Adding two more technologies to the diagram',
      'An estimate that justifies the choice',
      'A failure mode and how it is contained',
      'A trigger that would change the design',
    ],
    answer: 0,
    hints: ['Deltas are evidence about the design, not more of the design.'],
    explanation: 'Numbers, failure handling, evolution triggers, operations, cost, and scope control all add evidence to an existing design. Extra technologies add surface area without evidence, and often read as over-building.',
  }),
  quiz({
    slug: 'quiz-which-senior-stacking',
    difficulty: 2,
    title: 'Which answer is senior?',
    prompt: 'Interviewer: "How do you decide which coupons apply when a customer enters three?" Which answer is the senior one?',
    options: [
      'Fixed order: eligibility, stacking, then the cap last so rejected carts don\'t burn uses; one row-locked transaction.',
      'We apply every valid coupon, largest discount first, and show the customer the final price at checkout.',
      'A rules engine microservice with a DSL, versioned rule graphs, a decision cache and a Kafka audit trail of every evaluation.',
      'We let marketing configure the order for each campaign, so engineering does not need to decide it here.',
    ],
    answer: 0,
    hints: ['Order matters because of a failure it prevents.'],
    explanation: 'The senior answer fixes an evaluation order and justifies it with the failure it prevents (burning a capped use on a cart that is then rejected), and keeps it atomic. "Largest first" ignores stacking rules and the cap, the rules-engine answer over-builds, and deferring to marketing dodges the design question.',
    skills: ['senior-signals'],
  }),
  flashcard({
    slug: 'card-six-deltas',
    front: 'What are the six senior deltas you can add to a correct mid answer?',
    back: 'Numbers, failure handling, evolution triggers, operations (signal, threshold, alert, rollout), cost, and scope control.',
    explanation: 'Mark which ones a mid answer lacks, then add the highest-value ones first, starting with the prompt\'s hard part.',
    skills: ['senior-signals'],
  }),
  stepsEx({
    slug: 'worked-upgrade-numbers-cost',
    title: 'Upgrade 1: numbers and cost',
    prompt: 'Mid answer for the CMS: *"Posts have versions and a live pointer. A scheduler flips the pointer at publish time and purges the CDN."* Add the numbers and cost deltas.',
    steps: [
      { text: 'Which numbers matter here? The scheduler\'s load is tiny, so a QPS estimate adds nothing. What matters is how many posts can be due in the same minute, and how many CDN paths each publish purges.',
        question: 'Which number is worth stating?', options: ['Peak posts due in one minute and paths purged per post', 'Total storage for ten years of posts and their versions', 'Requests per second to the admin UI'], answer: 0 },
      { text: '"Newsrooms schedule bursts: maybe 50 posts due at 9:00, each purging about 5 paths (the post, the home page, two section pages, the feed). That is 250 purges in a few seconds, inside typical CDN purge rate limits, but not by a wide margin."',
        question: 'What cost should the answer name?', options: ['Purges are rate-limited and the home page is purged many times', 'The CDN is expensive in general', 'Versioning uses more storage than the CDN saves in traffic'], answer: 0 },
      { text: '"The cost is that the home page gets purged 50 times in a few seconds, and each purge sends a burst of origin traffic. I\'d coalesce purges per path within a 2-second window, so the home page is purged once."',
        question: 'What did these two deltas add to the notes?', options: ['A number that found a real problem, and a mitigation', 'Nothing; the design is the same with or without the numbers', 'A new component'], answer: 0 },
      { text: 'The design did not change, but the numbers surfaced a real risk (purge bursts on shared pages) and the cost sentence came with a mitigation. Numbers are most valuable when they point at the place a design is tight.' },
    ],
    hints: ['Pick the number that stresses this design, not a generic QPS.'],
    explanation: 'Numbers are a delta only if they change or confirm a decision. Here the right number (posts due per minute times paths per post) exposed purge bursts, and naming that cost led straight to coalescing.',
    skills: ['capacity-estimation'],
  }),
  stepsEx({
    slug: 'worked-upgrade-failure-ops',
    title: 'Upgrade 2: failure and operations',
    prompt: 'Same CMS answer, now with numbers. Add the failure and operations deltas.',
    steps: [
      { text: 'List what can go wrong between "9:00" and "readers see the post": the scheduler runs late or twice; the pointer flip fails; the purge fails or is rate-limited; the CDN serves the old page anyway.',
        question: 'Which failure is most likely to cause a visible miss at 9:00?', options: ['A failed or delayed purge leaving the old page cached', 'The database losing the post entirely during the publish', 'The editor\'s browser crashing'], answer: 0 },
      { text: '"If a purge fails, the job retries with backoff, and the post\'s publish record stays in a `purge_pending` state until it succeeds. Two schedulers cannot double-publish because each claims due posts with a row lock."',
        question: 'What makes the operations delta specific?', options: ['A user-facing signal with a threshold that pages', '"We will add monitoring"', 'A dashboard with every metric the scheduler and CDN expose'], answer: 0 },
      { text: '"The signal is publish lateness: page if any post is still unpublished, or still `purge_pending`, two minutes after its scheduled time. I\'d also show editors the publish status, so they are not the first to notice."',
        question: 'What is left before this reads as senior?', options: ['Nothing major: mechanism, numbers, failure, and operations are covered', 'Adding a second CDN', 'Rewriting the scheduler in another language for speed, before anything else'], answer: 0 },
      { text: 'The upgraded answer now has evidence on depth (failure handling with a durable state), operations (a lateness SLI with a threshold), and communication with users (status for editors). It is still the same design as the mid answer.' },
    ],
    hints: ['Walk the path from scheduled time to reader, then pick the signal that measures it.'],
    explanation: 'Failure deltas come from walking the path and asking what breaks at each step; the operations delta is the signal that tells you the whole path worked, with a threshold. Together they turn a correct happy path into an answer an interviewer can trust in production.',
    skills: ['reliability', 'observability'],
  }),
  stepsEx({
    slug: 'worked-upgrade-scope-evolution',
    title: 'Upgrade 3: scope control and evolution',
    prompt: 'The CMS answer now has numbers, failure handling, and operations. Add scope control and an evolution trigger.',
    steps: [
      { text: 'Scope: the prompt says drafts, preview, and scheduled publishing. Things an interviewer might drift into: multi-language posts, approval workflows, per-region publish times.',
        question: 'How should scope control be stated?', options: ['Name what is out of v1 and why, in one sentence', 'Silently skip those topics', 'Design all of them briefly, one minute each'], answer: 0 },
      { text: '"Out of scope for v1: approval workflows and per-region publish times. Both are real, but neither changes the core of versions plus a scheduled pointer flip."',
        question: 'What makes a good evolution trigger here?', options: ['A measurable condition and what the design changes to', '"It will scale"', '"We can rewrite it later if it ever becomes a problem"'], answer: 0 },
      { text: '"If scheduled posts per minute grow past what one scheduler handles, or we add per-region times, I would partition due posts by site across schedulers. If 9:00 must mean the same second everywhere, I would pre-publish to the CDN at 8:59 with a short TTL instead of purging at 9:00."',
        question: 'Which upgrade added the most to this answer overall?', options: ['Failure and operations, since they sit on the hard part', 'Scope control, since it is last', 'All deltas add exactly the same amount, so order by time left'], answer: 0 },
      { text: 'Scope and evolution are cheap to add (two sentences each) and show judgment. But the deltas on the hard part (failure handling and the lateness signal) carried the most weight. That is why the next drill, `prioritizeDeltas`, values deltas rather than adding them in a fixed order.' },
    ],
    hints: ['Scope says what you will not do; evolution says when you would change.'],
    explanation: 'Scope control and evolution triggers are short, high-signal sentences, but they matter most once the hard part is solid. A senior answer adds deltas in order of value, not in the order of a checklist.',
    skills: ['architecture-decisions'],
  }),
  matchEx({
    slug: 'match-gap-delta',
    title: 'Gap in a mid answer to the delta that fixes it',
    prompt: 'Match each weakness in a mid answer with the delta that addresses it.',
    pairs: [
      ['"It should handle the load fine."', 'Numbers'],
      ['Nothing about a failed purge or a late job', 'Failure handling'],
      ['No idea when the design stops working', 'Evolution trigger'],
      ['"We would add some monitoring."', 'Operations signal and threshold'],
      ['A cache added "for speed"', 'Cost and reason'],
      ['Approval workflows half-designed in passing', 'Scope control'],
    ],
    hints: ['Each gap is missing one specific kind of evidence.'],
    explanation: 'Mapping gaps to deltas makes upgrading mechanical: read the mid answer, find the gap, add the corresponding sentence. The judgment is in choosing which ones matter most for this prompt.',
    skills: ['senior-signals'],
  }),
  fillEx({
    slug: 'fill-upgrade-sentence',
    title: 'One sentence, three deltas',
    mode: 'text',
    prompt: 'Upgrade "We\'d cache coupon rules in Redis" into a sentence with a reason, a cost, and a trigger. Fill each blank with one word.',
    template: '"I\'d cache coupon rules for 30 seconds ___ checkout reads them on every cart update. The ___ is that a rule change takes up to 30 seconds to apply, which marketing accepted. The cache never decides redemption, and ___ hit rate drops under 80%, I\'d revisit the TTL."',
    blanks: [['because', 'since', 'as'], ['cost', 'downside', 'tradeoff', 'trade-off', 'price'], ['if', 'when', 'once']],
    hints: ['Reason, cost, condition.'],
    explanation: 'The upgraded sentence keeps the same component but adds a reason tied to an access pattern, a named cost with its business acceptance, a guard on what the cache may decide, and a measurable trigger. Run your `lintAnswer` from module 1 on it in the Playground and all three features light up.',
  }),
  fnEx({
    slug: 'delta-checklist',
    title: 'Which deltas did the upgrade add?',
    prompt:
      'Export `deltaChecklist(midAnswer, seniorAnswer)`. The starter already contains `lintAnswer` from module 1 (same word lists); use it on both answers. With `FEATURES = ' + JSON.stringify(FEATURES) + '`, return:\n\n' +
      '- `added`: features false for the mid answer and true for the senior one (FEATURES order).\n' +
      '- `lost`: features true for the mid answer and false for the senior one.\n' +
      '- `buzzwordsResolved`: buzzwords flagged in the mid answer but not in the senior one (mid order).\n' +
      '- `buzzwordsIntroduced`: buzzwords flagged in the senior answer but not in the mid one (senior order).\n\n' +
      'Like `lintAnswer`, this only detects the *shape* of evidence; it cannot tell whether the added numbers are right.',
    fn: 'deltaChecklist',
    cases: casesFrom(deltaChecklist, [
      ['We cache rules in Redis. Kafka for events.', 'We cache rules in Redis because carts read them constantly; the cost is 30 s staleness. If hit rate drops under 80% we revisit the TTL. Kafka for events.'],
      ['Redemptions use a conditional update, which costs a row lock at 2k/s.', 'Redemptions are fast with Cassandra.'],
      ['It works.', 'It works.'],
    ]),
    starter: join(...LINT_SRC, constant('FEATURES', FEATURES), S('deltaChecklist(midAnswer, seniorAnswer)')),
    solution: join(...LINT_SRC, constant('FEATURES', FEATURES), exp(deltaChecklist)),
    hints: ['Lint both answers once, then compare feature by feature.', 'Buzzword lists compare with `includes`.'],
    explanation: 'Comparing the lint of two answers shows which kinds of evidence an upgrade added. The second case is a downgrade: the "senior" version lost numbers and cost and introduced an unjustified buzzword, which is a useful reminder that a rewrite is not automatically an upgrade.',
    skills: ['regex-basics'],
    reviewOf: ref(M, 'upgrade-answers', 'prioritize-deltas'),
  }),
  codeEx({
    slug: 'prioritize-deltas',
    title: 'Challenge: which deltas fit in the time left?',
    difficulty: 3,
    prompt:
      'Export `prioritizeDeltas(gaps, minutesLeft)`. Each gap is `{ delta, minutes, value, requires }`, where `requires` lists other deltas (by name) that must also be said for this one to make sense. There are at most 8 gaps, so trying every subset is fine.\n\n' +
      'A subset is valid when its total minutes are `<= minutesLeft` and every chosen gap\'s `requires` are also chosen (a gap requiring an unknown name can never be chosen). Pick the valid subset with the highest total value; break ties by fewer total minutes, then by comparing the chosen gaps\' input indices in ascending order element by element (the subset with the smaller first differing index wins; a subset that is a prefix of the other wins). The empty subset is always valid.\n\n' +
      'Return `{ say, minutes, value, skipped }`: chosen deltas in input order, their total minutes and value, and the other deltas in input order.',
    starter: S('prioritizeDeltas(gaps, minutesLeft)'),
    solution: join(exp(prioritizeDeltas)),
    tests: [
      t('four minutes for the coupon answer', `${has('prioritizeDeltas')}
        const gaps = ${JSON.stringify(COUPON_GAPS)};
        assert.deepStrictEqual(mod.prioritizeDeltas(gaps, 4), { say: ['atomic-cap', 'contention-number', 'abuse-alert'], minutes: 4, value: 9, skipped: ['bucket-evolution', 'evaluation-order', 'rollout'] });`),
      t('more time, prerequisites chain', `${has('prioritizeDeltas')}
        const gaps = ${JSON.stringify(COUPON_GAPS)};
        assert.deepStrictEqual(mod.prioritizeDeltas(gaps, 6).say, ['atomic-cap', 'contention-number', 'evaluation-order', 'abuse-alert']);
        assert.deepStrictEqual(mod.prioritizeDeltas(gaps, 8), { say: ['atomic-cap', 'contention-number', 'bucket-evolution', 'evaluation-order', 'abuse-alert'], minutes: 8, value: 14, skipped: ['rollout'] });`),
      t('ties: fewer minutes, then earlier gaps', `${has('prioritizeDeltas')}
        const gaps = [
          { delta: 'a', minutes: 2, value: 3, requires: [] },
          { delta: 'b', minutes: 1, value: 3, requires: [] },
          { delta: 'c', minutes: 1, value: 3, requires: [] },
          { delta: 'd', minutes: 1, value: 1, requires: ['ghost'] },
        ];
        assert.deepStrictEqual(mod.prioritizeDeltas(gaps, 1), { say: ['b'], minutes: 1, value: 3, skipped: ['a', 'c', 'd'] });
        assert.deepStrictEqual(mod.prioritizeDeltas(gaps, 2).say, ['b', 'c']);`),
      t('no time at all', `${has('prioritizeDeltas')}
        assert.deepStrictEqual(mod.prioritizeDeltas([{ delta: 'x', minutes: 1, value: 5, requires: [] }], 0), { say: [], minutes: 0, value: 0, skipped: ['x'] });`),
    ],
    hints: ['Loop over bitmasks from 0 to 2^n - 1; bit i means gap i is chosen.', 'Check the requires closure and the time limit before comparing.', 'Build each subset\'s index list in ascending order so the tie-break is a simple element-by-element comparison.'],
    explanation: 'This is the decision you make at minute 40 with a mid answer on the board: which sentences buy the most evidence in the time left. Prerequisites matter because an evolution trigger without the number it refers to is noise. The values are judgment calls, and the exercise is a toy, but the habit (value first, then cost, respecting dependencies) is exactly how to spend the last five minutes.',
    skills: ['problem-solving'],
  }),
  writtenEx({
    slug: 'written-upgrade-search',
    title: 'Mock answer: upgrade the search answer',
    difficulty: 2,
    prompt:
      'Here is a complete mid answer for permission-aware workspace search:\n\n' +
      '> "Docs, tasks, and comments go into a search index, fed by change events from Postgres. Each item stores its workspace id and allowed group ids, and queries filter on both, so pages and counts are correct. The index lags the database by a few seconds."\n\n' +
      'Rewrite it as a senior answer (8 to 12 sentences). Keep the design; add at least four of the six deltas (numbers, failure, evolution, operations, cost, scope), and label each added delta in brackets.',
    starter: 'Upgraded answer:\n',
    solution:
      'Docs, tasks, and comments go into a search index fed by change events from Postgres, and each item stores its workspace id and allowed group ids so queries filter inside the search, which keeps pages and counts correct. [numbers] The largest workspace has about 3M items and search runs at about 200 queries a second at peak, so one modest search cluster is enough, and indexing is about 300 changes a second. [failure] The index lags by a few seconds normally, which matters for revocation: a removed user can still find titles until the lag catches up, so opening a result re-checks permission in Postgres and content never leaks. [operations] I would page if index lag passes 30 seconds, because that is when revocation lag stops being acceptable, and track the zero-result rate per workspace as a relevance signal. [cost] The cost is a second system to run and an indexing pipeline to keep correct; for a small product, Postgres full-text search with the same filters would avoid that, and course 56 covers that decision. [evolution] If a single workspace grows past about 50M items, I would give it its own index; if group membership churns fast, I would keep storing group ids rather than user ids so a membership change never fans out to re-indexing. [scope] Fuzzy matching and cross-workspace search are out of scope for v1.',
    rubric: [
      { id: 'mid-design-kept', label: 'Mid bar: keeps the original design rather than replacing it.' },
      { id: 'mid-four-deltas', label: 'Mid bar: adds at least four labeled deltas, each a concrete sentence rather than a heading.' },
      { id: 'mid-numbers-useful', label: 'Mid bar: the numbers are ones that confirm or change a decision (items per workspace, query rate, change rate).' },
      { id: 'senior-revocation', label: 'Senior bar: the failure delta addresses revocation lag and includes a backstop (re-check on open).' },
      { id: 'senior-threshold-reasoned', label: 'Senior bar: the operations threshold is justified by the requirement it protects, not arbitrary.' },
    ],
    hints: ['Start with the delta on the hard part: what does lag mean for permissions?'],
    explanation: 'Upgrading a correct answer is mostly adding evidence in the right places. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Compare your version with the "one change" exercise in the previous lesson, which picked the single highest-value delta.',
    skills: ['authorization'],
    reviewOf: ref(M, 'upgrade-answers', 'written-full-upgrade'),
  }),
  writtenEx({
    slug: 'written-followup-cms',
    title: 'Mock answer: the 9:03 follow-up',
    difficulty: 2,
    prompt: 'Your CMS design: versions with a live pointer, a scheduler that flips the pointer and purges the CDN. Interviewer: **"It is 9:03 and the post scheduled for 9:00 is not live. Walk me through what happened and what your system does about it."** Answer in 6 to 9 sentences.',
    starter: 'Possible causes:\n\nWhat the system does:\n\nWhat I would change:\n',
    solution:
      'There are three likely causes, and the publish record tells us which one. First, the scheduler did not run or ran late, for example during a deploy; then the post is still `scheduled` past its time. Second, the pointer flip ran but the CDN purge failed or was rate-limited; then the post is `purge_pending` and readers get the cached old page. Third, both worked but a page that lists the post, like the home page, was not in the purge set. What the system does: the scheduler picks up any post whose time has passed, not just those due this exact minute, so a late run catches up immediately; failed purges retry with backoff; and the lateness alert pages at 9:02 for any post not fully live, so on-call already knows. Editors see the status on the post, so they are not the ones discovering it. What I would change after this incident: if it was the home page, I would derive the purge set from the post\'s placements rather than a fixed list, and if "exactly 9:00" matters this much, pre-publish to the CDN at 8:59 with a short TTL so 9:00 does not depend on a purge succeeding.',
    rubric: [
      { id: 'mid-causes', label: 'Mid bar: names more than one plausible cause (late scheduler, failed purge, missing purge path).' },
      { id: 'mid-diagnose-from-state', label: 'Mid bar: says how the system\'s own state distinguishes the causes (scheduled vs purge-pending).' },
      { id: 'mid-catch-up', label: 'Mid bar: the scheduler catches up on overdue posts rather than only due-this-minute posts.' },
      { id: 'senior-alert-before-ask', label: 'Senior bar: an alert would already have fired before anyone asked, with a stated threshold.' },
      { id: 'senior-design-change', label: 'Senior bar: proposes a design change that removes the dependency on the failure (pre-publish at 8:59, derived purge sets).' },
    ],
    hints: ['Which states can a publish be stuck in?'],
    explanation: 'Follow-ups like "it is 9:03" test whether failure handling is designed in or improvised. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Course 61 drills this whole family of follow-up questions.',
    skills: ['reliability'],
  }),
  writtenEx({
    slug: 'written-full-upgrade',
    title: 'Senior follow-up: upgrade under the clock',
    difficulty: 3,
    prompt:
      'Minute 40 of a coupon-engine round. On the board is this mid answer:\n\n' +
      '> "Coupons in Postgres with code, max_uses, used, rules as JSON. Redemption is a conditional update on used < max_uses, checking one row changed, plus a unique index on (code, customer). Valid coupons apply largest discount first."\n\n' +
      'The interviewer says: **"We have five minutes. Anything you want to add?"** Write exactly what you would say (6 to 10 sentences), choosing the deltas that matter most for this prompt, and then, separately, 2 to 3 sentences explaining which deltas you left out and why.',
    starter: 'What I would say in five minutes:\n\nWhat I left out and why:\n',
    solution:
      'What I would say: Three things, in order of importance. First, evaluation order: I would evaluate eligibility, then stacking rules, and apply the usage cap last, inside the same transaction as the order, so a cart that fails a stacking rule never burns one of the 1,000 uses; "largest discount first" is fine within that, but only among coupons that are allowed to stack. Second, contention: a popular code at launch might see 2,000 redemption attempts a second on one row; row locks serialize that, which is fine up to roughly a few thousand a second, and past that I would split the cap into 10 bucket rows of 100 and decrement a random bucket with remaining uses, accepting that the last few uses are spread across buckets. Third, abuse: leaked codes show up as a spike in redemptions per code per minute, so I would alert on that and let support pause a code instantly with a flag, and rate-limit redemption attempts per account so nobody can probe codes by brute force. If we had more time, I would cover how rule changes apply to carts already in progress.\n\n' +
      'What I left out and why: I skipped a storage estimate, because coupon data is tiny and a number would not change any decision. I also skipped a rollout plan; it matters, but in five minutes the evaluation-order bug and the hot-row contention are where this design is actually weak, and abuse is the failure most specific to coupons.',
    rubric: [
      { id: 'mid-prioritized', label: 'Mid bar: adds a small number of deltas in a stated order of importance, rather than everything.' },
      { id: 'mid-order-fix', label: 'Mid bar: fixes the evaluation order so the cap is applied last, inside the transaction.' },
      { id: 'mid-fits-time', label: 'Mid bar: the spoken part fits in about five minutes.' },
      { id: 'senior-contention-number', label: 'Senior bar: quantifies hot-row contention and gives the evolution step with its trade-off (bucketed caps).' },
      { id: 'senior-abuse', label: 'Senior bar: names a coupon-specific abuse signal and an operational control (alert, instant pause, per-account rate limit).' },
      { id: 'senior-omissions-reasoned', label: 'Senior bar: explains the omissions by value (a storage estimate would not change a decision), not by forgetting.' },
    ],
    hints: ['What is still wrong or weak in this design, not just missing?', 'The best deltas sit on the prompt\'s hard part.'],
    explanation: '"Anything you want to add?" at minute 40 is a gift: it is a chance to add the highest-value deltas, and the choice of which ones is itself evidence. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The `prioritizeDeltas` challenge models this same decision with explicit values.',
    skills: ['senior-signals', 'consistency'],
  }),
]);

export default module_(M, 'Calibration Lab: Grade and Upgrade', [grade, upgrade]);
