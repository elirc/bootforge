import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Design Interview Leveling course, through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one idea from this course, in course order: the scorecard, driving the round, the project deep dive, leadership questions, and calibration. **Say the answer out loud before you flip.** Leveling is about what you volunteer under pressure, so practicing out-loud retrieval is the closest thing to the real round.

After you flip, rate yourself honestly:

- **Again**: you could not produce it, or you produced the idea without its specifics.
- **Got it**: you produced it with some effort.
- **Easy**: instant, and you could say it to an interviewer as written.

### Worked example

Card: *What are the three steps of a good response to pushback?*

1. Commit first: "Restate the concern, weigh it against my reasons, then decide."
2. Flip and compare. The back adds "keep, refine, or concede, with the condition that would change your mind."
3. You had the steps but not the switch condition, which is the part that reads as senior. That is **Got it**, not **Easy**, and worth a note.

### Common mistakes

- Flipping before committing. Recognizing the answer is not the same as producing it.
- Rating "Easy" when you remembered the list but not an example sentence you would actually say.
- Skipping the cards on leadership questions because they "only matter for senior". Mid loops ask them too, just less often.
`, [
  flashcard({ slug: 'card-lab-dimensions', front: 'Name the six dimensions a design round is commonly scored on, and what "gating" means.', back: 'Problem navigation, solution design, technical depth, trade-offs, operational awareness, communication. Gating: one weak dimension can cap the level regardless of the others.', explanation: 'Names vary between companies; the shape is common. Check during the round which boxes still have no evidence.' }),
  flashcard({ slug: 'card-lab-silence', front: 'In a scorecard, what is the difference between an average dimension and a silent one?', back: 'An average dimension has evidence that was rated in the middle. A silent dimension has no evidence at all, which usually fails its gate. If you never said it, it is not in the notes.', explanation: 'This is why operations, the dimension candidates most often leave silent, costs so many levels.', skills: ['architecture-review'] }),
  flashcard({ slug: 'card-lab-patterns', front: 'Name four common down-level patterns and the habit that fixes each.', back: 'Jumping to boxes: ask the questions that change the design first. Buzzwords: attach a "because" to every component. No numbers: estimate, then say which decision it drives. Never finishing: reserve the last five minutes for wrap-up.', explanation: 'Each pattern has a small, practiceable replacement habit.' }),
  flashcard({ slug: 'card-lab-propose', front: 'How should you open after hearing a vague prompt, to read as senior?', back: 'Ask the 2 or 3 questions that change the design, then propose the remaining assumptions out loud, write them down, and invite correction. Then a v1/v2 split with named non-goals.', explanation: 'Course 54 taught clarifying questions; proposing assumptions is the step that shows you are driving.' }),
  flashcard({ slug: 'card-lab-pushback', front: 'What are the three steps of a good response to pushback?', back: 'Restate the concern, weigh it against your specific reasons, then decide out loud: keep, refine, or concede, with the condition that would change your mind.', explanation: 'Neither caving nor digging in scores well; the decision with its condition does.' }),
  flashcard({ slug: 'card-lab-story', front: 'What are the six parts of a past-project story?', back: 'Context, constraints, at least two options, the decision and the reason that tipped it, the outcome with numbers, and a retrospective.', explanation: 'Each part pre-answers a probe the interviewer would otherwise ask.' }),
  flashcard({ slug: 'card-lab-probes', front: 'List the six standard drill-down probes.', back: '"Why not X?", "What broke?", "What would you change?", "How did you measure that?", "What was your part?", "What was the scale?"', explanation: 'Prepare one honest sentence per probe, and check that your numbers are consistent with each other.' }),
  flashcard({ slug: 'card-lab-options', front: 'What is the shape of a strong "what are the options?" answer?', back: 'Criteria first, then two or three options each with a real strength and cost, a clear pick tied to the criteria, and a revisit trigger (plus whether the choice is easy to undo).', explanation: 'Course 56 covers writing the same decision down as an architecture decision record.', skills: ['architecture-decisions'] }),
  flashcard({ slug: 'card-lab-deltas', front: 'Name the six senior deltas, and which one to add first.', back: 'Numbers, failure handling, evolution triggers, operations, cost, and scope control. Add the one on the prompt\'s hard part first, and a delta only after the ones it depends on.', explanation: 'A senior answer is usually the same design plus these deltas, chosen by value.', skills: ['senior-signals'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you the lines of a correct function, scrambled; you put them in order. In this course the functions are the toy scorers and checkers from each module: averaging evidence, dropping the lowest-priority section, checking that your own numbers agree, forecasting a migration, and measuring grading bias. Every line depends on the one before it, so the data flow tells you the order.

Some problems include a **distractor**: a plausible line that does not belong. Leave it out.

### Worked example

Goal: is a stated QPS consistent with users and requests per user? Scrambled:

\`\`\`js
  const ratio = statedQps / implied;
function qpsConsistent(users, perUser, statedQps, tolerance) {
  const implied = daily / 86400;
  return ratio <= tolerance && ratio >= 1 / tolerance;
  const daily = users * perUser;
}
\`\`\`

Reasoning: the signature first and the brace last. \`daily\` uses only the parameters, \`implied\` needs \`daily\`, \`ratio\` needs \`implied\`, and the return needs \`ratio\`. A distractor dividing by 3,600 would compute requests per hour, not per second.

### Common mistakes

- Placing a line before the line that computes a value it uses.
- Ignoring indentation, which shows which lines sit inside a loop.
- Picking the distractor because it "looks more complete". Check it against the prompt's exact rule.
`, [
  parsonsEx({
    slug: 'parsons-lab-dimension-score',
    title: 'One dimension\'s score',
    prompt: 'Arrange the lines into `dimensionScore(evidence, dimension)`: the average rating for the dimension rounded to 1 decimal, or `null` when there is no evidence.',
    lines: [
      'function dimensionScore(evidence, dimension) {',
      '  const ratings = evidence.filter((e) => e.dimension === dimension).map((e) => e.rating);',
      '  const sum = ratings.reduce((s, x) => s + x, 0);',
      '  const avg = ratings.length ? sum / ratings.length : null;',
      '  return avg === null ? null : Math.round(avg * 10) / 10;',
      '}',
    ],
    distractors: ['  const avg = sum / ratings.length;'],
    hints: ['A dimension with no notes must come out as `null`, not `NaN`.'],
    explanation: 'Ratings are collected, summed, averaged only when there are any, and rounded at the end. The distractor divides unconditionally, so a silent dimension becomes `NaN` instead of the `null` that fails its gate.',
  }),
  parsonsEx({
    slug: 'parsons-lab-drop-lowest',
    title: 'Drop the least important section',
    prompt: 'Arrange the lines into `dropLowest(rest)`, which removes the section with the largest priority number (ties: the latest one, by index `i`).',
    lines: [
      'function dropLowest(rest) {',
      '  let victim = rest[0];',
      '  for (const r of rest) {',
      '    if (r.priority > victim.priority) victim = r;',
      '    else if (r.priority === victim.priority && r.i > victim.i) victim = r;',
      '  }',
      '  return rest.filter((r) => r !== victim);',
      '}',
    ],
    distractors: ['    if (r.priority < victim.priority) victim = r;'],
    hints: ['Priority 1 is the most important, so the victim has the biggest number.'],
    explanation: 'Start with any candidate, replace it whenever a section is less important (or equally important and later), then filter it out. The distractor picks the most important section, which is how a re-plan ends up dropping the deep dive instead of the scaling notes.',
  }),
  parsonsEx({
    slug: 'parsons-lab-p99-change',
    title: 'Percent change at p99',
    prompt: 'Arrange the lines into `p99Change(before, after)`, the percentage change in nearest-rank p99 latency, rounded.',
    lines: [
      'function p99Change(before, after) {',
      '  const pick = (xs) => [...xs].sort((x, y) => x - y)[Math.ceil(0.99 * xs.length) - 1];',
      '  const base = pick(before);',
      '  const delta = pick(after) - base;',
      '  const ratio = delta / base;',
      '  return Math.round(ratio * 100);',
      '}',
    ],
    distractors: ['  const ratio = delta / pick(after);'],
    hints: ['A change is measured relative to the starting value.'],
    explanation: 'The percentile helper comes first, then the baseline, the change, the ratio to the baseline, and the rounded percentage. The distractor divides by the new value, which overstates improvements: 2,400 ms to 310 ms would read as a 674% drop.',
    skills: ['observability'],
  }),
  parsonsEx({
    slug: 'parsons-lab-qps-consistent',
    title: 'Do my numbers agree?',
    prompt: 'Arrange the lines into `qpsConsistent(users, perUser, statedQps, tolerance)`.',
    lines: [
      'function qpsConsistent(users, perUser, statedQps, tolerance) {',
      '  const daily = users * perUser;',
      '  const implied = daily / 86400;',
      '  const ratio = statedQps / implied;',
      '  return ratio <= tolerance && ratio >= 1 / tolerance;',
      '}',
    ],
    distractors: ['  const implied = daily / 3600;'],
    hints: ['A day has 86,400 seconds.'],
    explanation: 'Users times requests per user gives a daily total, dividing by the seconds in a day gives the implied rate, and the ratio to the stated rate must fall inside the tolerance band in both directions. The distractor divides by an hour, inflating the implied rate 24 times.',
    skills: ['capacity-estimation'],
  }),
  parsonsEx({
    slug: 'parsons-lab-forecast',
    title: 'Forecast a migration',
    prompt: 'Arrange the lines into `forecastWeek(remaining)`, using the last three weeks of the burndown, or `null` if it stalled.',
    lines: [
      'function forecastWeek(remaining) {',
      '  const weeks = remaining.length;',
      '  const left = remaining[weeks - 1];',
      '  const drop = remaining[weeks - 4] - left;',
      '  if (drop <= 0) return null;',
      '  return weeks + Math.ceil((left * 3) / drop);',
      '}',
    ],
    distractors: ['  return weeks + Math.floor((left * 3) / drop);'],
    hints: ['A partial week of work still needs a whole week.'],
    explanation: 'The week count locates the last value, the drop over three weeks gives the recent velocity, a stall returns `null`, and the forecast rounds up. Rounding down (the distractor) promises a date that only covers part of the remaining work.',
    skills: ['legacy-migration'],
  }),
  parsonsEx({
    slug: 'parsons-lab-mean-diff',
    title: 'How lenient am I on one dimension?',
    prompt: 'Arrange the lines into `meanDiff(mine, reference, dim)`: the mean of (my rating minus the reference rating) over transcripts I rated, 2 decimals.',
    lines: [
      'function meanDiff(mine, reference, dim) {',
      '  const ids = Object.keys(reference).filter((id) => mine[id] && dim in mine[id]);',
      '  const diffs = ids.map((id) => mine[id][dim] - reference[id][dim]);',
      '  const total = diffs.reduce((s, d) => s + d, 0);',
      '  return diffs.length ? Math.round((total / diffs.length) * 100) / 100 : 0;',
      '}',
    ],
    distractors: ['  const diffs = ids.map((id) => Math.abs(mine[id][dim] - reference[id][dim]));'],
    hints: ['Leniency needs a direction.'],
    explanation: 'Only transcripts both of you rated count, each difference keeps its sign, and the mean is rounded at the end. Taking the absolute value (the distractor) measures disagreement but hides whether you grade too generously or too harshly.',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the missing piece

Each problem is a nearly finished sentence or function from this course with a few blanks. Each blank is **one decision**: the word that turns a vague claim into evidence, or the operator that makes a toy scorer correct. Prose blanks are case-insensitive; code blanks are case-sensitive and ignore spacing.

### Worked example

\`\`\`text
A dimension with no evidence is ___, not average.
\`\`\`

Reasoning: the scorecard lesson's key rule is that silence is not a middle score. The word is **missing** (accepted variants include "null"), and a missing gated dimension fails its gate.

\`\`\`js
const budget = ___ - elapsed;
\`\`\`

Reasoning: after a redirect you re-plan against what is left on the clock, so the blank is \`total\`.

### Common mistakes

- Writing a phrase where one word or token is asked for.
- Filling in a word that is true but not the decision the sentence is about.
- Not reading the code around a blank. The surrounding lines usually decide the operator.
`, [
  fillEx({
    slug: 'fill-lab-silence',
    title: 'Silence on the scorecard',
    mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A dimension with no evidence is ___, not average, and one weak gated dimension can ___ the level even when the others are strong.',
    blanks: [['missing', 'null', 'empty', 'absent'], ['cap', 'limit', 'block']],
    hints: ['What happens to a gate with no evidence?'],
    explanation: 'Missing evidence fails a gate, and a failed gate caps the level. That is why volunteering at least one concrete note per dimension matters more than polishing one of them.',
    skills: ['architecture-review'],
  }),
  fillEx({
    slug: 'fill-lab-replan',
    title: 'Re-budgeting the clock',
    prompt: 'Complete the re-plan: the budget is what is left, and the victim is the least important section.',
    template: 'const budget = ___ - elapsed;\nif (r.priority ___ victim.priority) victim = r;',
    blanks: [['total'], ['>']],
    hints: ['Priority 1 is most important.'],
    explanation: 'The budget is the total minutes minus those already used, and the section to drop is the one with the largest priority number, so the comparison is `>`.',
  }),
  fillEx({
    slug: 'fill-lab-ownership',
    title: '"I" versus "we"',
    mode: 'text',
    prompt: 'Fill each blank with the right pronoun.',
    template: 'In a project story, say ___ for the parts you did yourself and ___ for the parts the team did, and be ready to defend every one of the first kind.',
    blanks: [['I', '"I"'], ['we', '"we"']],
    hints: ['The probe is "what was your part?"'],
    explanation: 'Precise pronouns are evidence of ownership. Overclaiming collapses under one follow-up question, and an all-"we" story hides the ownership the deep dive is looking for.',
  }),
  fillEx({
    slug: 'fill-lab-percentile',
    title: 'Nearest-rank percentile',
    prompt: 'Complete the nearest-rank percentile on a sorted array.',
    template: 'return sorted[Math.___((p / 100) * sorted.length) ___ 1];',
    blanks: [['ceil'], ['-']],
    hints: ['Rank is rounded up, and arrays are zero-based.'],
    explanation: 'Nearest rank rounds `p% of n` up to a whole rank, then subtracts one for zero-based indexing. With 10 samples, p99 is rank 10, index 9: the slowest sample.',
  }),
  fillEx({
    slug: 'fill-lab-options',
    title: 'Presenting options',
    mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Name the ___ first, then two or three fair options, then a clear pick, then the ___ trigger that would change it.',
    blanks: [['criteria', 'criterion'], ['revisit', 'switch', 'review', 'change']],
    hints: ['What makes the comparison checkable, and what gives the decision an expiry?'],
    explanation: 'Criteria make the comparison checkable, and a revisit trigger shows you know where your choice stops being right. Both are cheap to say and both are senior signals.',
    skills: ['architecture-decisions'],
  }),
  fillEx({
    slug: 'fill-lab-consensus',
    title: 'A conservative consensus',
    prompt: 'Complete the consensus scan (levels lowest first, ties keep the lower level) and the leniency difference.',
    template: 'for (const l of levels) if (counts[l] ___ counts[consensus]) consensus = l;\nconst lean = rank(call.level) ___ rank(consensus);',
    blanks: [['>'], ['-']],
    hints: ['Only a strictly larger count replaces the current pick.'],
    explanation: 'Scanning from the lowest level and replacing only on a strictly larger count keeps ties at the lower, more conservative level. Leniency is the signed difference between a grader\'s call and the consensus.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the line that causes the symptom

Each problem gives a symptom (an input and the wrong result) and a short function from this course. Click the line that **causes** the problem, which may not be where it shows up. The bugs are the ones that make a toy scorer lie: checking the whole text instead of one sentence, comparing in the wrong direction, giving full credit for shared work, and breaking ties the wrong way.

### Worked example

Symptom: \`talkRatio\` reports the candidate at 0.5 for a transcript where they spoke 90 words and the interviewer 10.

\`\`\`js
function candidateShare(turns) {
  const mine = turns.filter((t) => t.speaker === 'candidate').length;
  return mine / turns.length;
}
\`\`\`

Reasoning: 0.5 is exactly one turn each. Line 2 counts **turns**, not words, so a 90-word answer and a 10-word question weigh the same. The return line is fine; the cause is line 2.

### Common mistakes

- Clicking the line where the wrong value is returned rather than where it was computed.
- Stopping at the first suspicious line without checking it explains the exact symptom.
- Missing a bug that is two lines in the wrong order. Then both lines must change.
`, [
  spotEx({
    slug: 'spot-lab-buzzwords',
    title: 'Reasons in the wrong sentence',
    prompt: '`buzzwordsWithoutReason(\'Redis caches sessions because reads dominate. Kafka for events.\')` returns `[]` instead of `[\'kafka\']`. Click the buggy line.',
    code: code`
      function buzzwordsWithoutReason(text) {
        const lower = text.toLowerCase();
        const parts = lower.split(/[.!?]+/).map((s) => s.trim()).filter((s) => s.length > 0);
        return BUZZ.filter((b) => lower.includes(b) && !lower.includes('because'));
      }`,
    bugLines: [4],
    hints: ['The sentences are computed but never used.'],
    explanation: 'Line 4 checks the whole text, so the "because" in the Redis sentence also excuses Kafka. It must check each sentence in `parts`: a buzzword is flagged when some sentence mentioning it has no reason word. A reason only counts next to the claim it supports.',
    skills: ['debugging', 'regex-basics'],
  }),
  spotEx({
    slug: 'spot-lab-ledger',
    title: 'Re-made decisions still flagged',
    prompt: 'After the interviewer overrides `region`, the candidate re-decides `one-primary`. The ledger still flags it as invalidated, while a decision made before the override is not flagged. Click the buggy line.',
    code: code`
      function isInvalidated(decision, overrides) {
        return decision.uses.some((a) =>
          overrides.some((o) =>
            o.id === a && o.at < decision.at));
      }`,
    bugLines: [4],
    hints: ['A decision is stale when the override came after it.'],
    explanation: 'Line 4 compares in the wrong direction: it flags decisions made *after* the override. It must be `o.at > decision.at`, so only decisions resting on an assumption that later changed are invalidated.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-lab-stance',
    title: 'Refining a lost argument',
    prompt: '`stance(3, 5)` (support 3, against 5) returns `\'refine\'` instead of `\'concede\'`. Click the lines that must change.',
    code: code`
      function stance(support, against) {
        if (against > 0 && against * 2 >= support) return 'refine';
        if (support === 0 || against > support) return 'concede';
        return 'defend';
      }`,
    bugLines: [2, 3],
    hints: ['Both checks are correct on their own. Which must run first?'],
    explanation: 'Lines 2 and 3 are in the wrong order. When the alternative outweighs your reasons, the refine condition is also true, so checking it first means you never concede. The concede check must come first, then refine, then defend.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-lab-credit',
    title: 'Shared work counted twice',
    prompt: 'Ana and Raj pair on both build tasks. `ownershipRatio` reports Ana\'s build share as 1 instead of 0.5, so "I built it" looks justified. Click the buggy line.',
    code: code`
      for (const entry of log) {
        tasks[entry.area] = (tasks[entry.area] ?? 0) + 1;
        if (entry.by.includes(me)) credit[entry.area] = (credit[entry.area] ?? 0) + 1;
      }`,
    bugLines: [3],
    hints: ['How much of a two-person task is Ana\'s?'],
    explanation: 'Line 3 gives a full point to every person on a task. It must add `1 / entry.by.length`, so a paired task is split. Without the split, everyone on a shared task looks like its sole owner, which is exactly the overclaim the drill exists to catch.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-lab-burndown',
    title: 'A finished team still counted',
    prompt: 'A team that finished its migration in week 3 is still counted as remaining at the end of week 3, so the burndown lags by a week. Click the buggy line.',
    code: code`
      function left(teams, w) {
        return teams.filter((x) =>
          x.migratedWeek === null || x.migratedWeek >= w).length;
      }`,
    bugLines: [3],
    hints: ['At the end of week 3, has a team that finished in week 3 finished?'],
    explanation: 'Line 3 uses `>=`, so a team that finished in week `w` still counts at the end of week `w`. It must be `>`. Off-by-one errors in a burndown make every forecast a week pessimistic, which leadership notices.',
    skills: ['debugging', 'legacy-migration'],
  }),
  spotEx({
    slug: 'spot-lab-consensus',
    title: 'Ties go up instead of down',
    prompt: 'Two graders split 1 to 1 between `mid` and `senior`, and the consensus comes out `senior` instead of the conservative `mid`. Levels are listed lowest first. Click the buggy line.',
    code: code`
      function consensusOf(counts, levels) {
        let consensus = levels[0];
        for (const l of levels) {
          if (counts[l] >= counts[consensus]) consensus = l;
        }
        return consensus;
      }`,
    bugLines: [4],
    hints: ['Should an equal count replace the current pick?'],
    explanation: 'Line 4 replaces the pick on an equal count, so ties move to the later, higher level. It must be `>`, so a tie keeps the lower level. A conservative tie-break is a deliberate choice: an ambiguous transcript should not be leveled up by accident.',
    skills: ['debugging'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect related ideas

Matching problems pair items from two columns, in course order: interviewer notes and the dimensions they lower, twists and the decisions they break, probes and the sentences that pre-answer them, migration stages and their levers, deltas and example sentences, and excerpts and their levels. They train the associations you need mid-round, when there is no time to reason from first principles.

### Worked example

Left: "Must work offline", "Now 10x the users", "EU data stays in the EU".
Right: "Single-region deployment", "Server is the only source of truth", "One primary database".

Reasoning: offline breaks the assumption that every write reaches the server, so it hits "server is the only source of truth". 10x load hits the single primary first. Residency breaks the single-region deployment. Start with the pair you are surest of, then reread each pair as a sentence: "*must work offline* breaks *server is the only source of truth*".

### Common mistakes

- Matching on a shared word rather than the actual relationship.
- Guessing the last pair by elimination without checking it reads correctly.
- Not rereading the finished set as sentences.
`, [
  matchEx({
    slug: 'match-lab-note-dimension',
    title: 'Interviewer note to the dimension it lowers',
    prompt: 'Match each interviewer note with the scoring dimension it counts against.',
    pairs: [
      ['"Interviewer introduced every topic"', 'Problem navigation'],
      ['"Happy path only; nothing on what breaks"', 'Technical depth'],
      ['"Chose Kafka; no reason or cost given"', 'Trade-offs'],
      ['"Mentioned dashboards only after prompting"', 'Operational awareness'],
      ['"Argued with every challenge"', 'Communication'],
    ],
    hints: ['Which question was the interviewer unable to answer from the notes?'],
    explanation: 'Each note is a gap in one box of the scorecard. Reading feedback this way tells you exactly which habit to practice.',
    skills: ['architecture-review'],
  }),
  matchEx({
    slug: 'match-lab-twist-decision',
    title: 'Twist to the decision it breaks',
    prompt: 'Match each interviewer twist with the earlier decision it most directly invalidates.',
    pairs: [
      ['"It must work offline."', 'Server is the only source of truth'],
      ['"Now it is 10x the users."', 'One primary database'],
      ['"EU data must stay in the EU."', 'Single-region deployment'],
      ['"Editors need approval before publishing."', 'Scheduler publishes directly'],
      ['"Codes are once per customer."', 'Redemptions keyed by code only'],
    ],
    hints: ['Which assumption did each decision rest on?'],
    explanation: 'Each twist breaks one assumption, and an assumption ledger tells you which decisions rested on it. Naming only those decisions is the difference between a re-scope and a restart.',
  }),
  matchEx({
    slug: 'match-lab-probe-sentence',
    title: 'Probe to the sentence that pre-answers it',
    prompt: 'Match each drill-down probe with the story sentence that answers it before it is asked.',
    pairs: [
      ['"Why not a read replica?"', 'The slow part was the sort, not the load'],
      ['"What broke?"', 'A deploy flushed the cache and p99 spiked'],
      ['"How did you measure it?"', 'p99 from our APM, same week of traffic'],
      ['"What was your part?"', 'I wrote the design and ran the rollout'],
      ['"How big was it?"', 'About 40 requests a second, 3M orders'],
    ],
    hints: ['Each probe wants one specific kind of fact.'],
    explanation: 'A story that already contains these sentences turns the drill-down into confirmation rather than discovery. That is the goal of preparing your story against the probe tree.',
  }),
  matchEx({
    slug: 'match-lab-migration-lever',
    title: 'Migration stage to lever',
    prompt: 'Match each stage of a cross-team migration with the lever that fits it.',
    pairs: [
      ['Before announcing anything', 'Inventory every usage'],
      ['The first teams', 'A codemod proven on volunteers'],
      ['The middle weeks', 'A burndown dashboard'],
      ['Near the deadline', 'Scheduled brownouts'],
      ['The last 10%', 'Exceptions with a budget'],
      ['After zero usage', 'Remove it from the registry'],
    ],
    hints: ['Scope, cost, visibility, pressure, long tail, permanence.'],
    explanation: 'Migrations stall at predictable stages, and each stage has its own lever. A plan that names all six reads as a program, not a deadline email.',
    skills: ['legacy-migration'],
  }),
  matchEx({
    slug: 'match-lab-delta-sentence',
    title: 'Delta to example sentence',
    prompt: 'Match each senior delta with a sentence that delivers it.',
    pairs: [
      ['Numbers', '2k redemptions a second on one row'],
      ['Failure handling', 'Retry the purge and alert at 9:02'],
      ['Evolution', 'Past 5k a second, split into buckets'],
      ['Operations', 'Page on redemptions per code per minute'],
      ['Scope control', 'Approvals are out of scope for v1'],
      ['Cost', 'Rule changes take 30 s to apply'],
    ],
    hints: ['Each sentence adds one kind of evidence.'],
    explanation: 'Every delta is one short, concrete sentence. Knowing what each sounds like makes it easy to add the right one in the last five minutes.',
    skills: ['senior-signals'],
  }),
  matchEx({
    slug: 'match-lab-excerpt-level',
    title: 'Search excerpt to its level',
    prompt: 'Mini-case: permission-aware workspace search. Match each excerpt with where it lands.',
    pairs: [
      ['"Take the top 20 hits and drop what they can\'t see."', 'Below the mid bar'],
      ['"Filter by allowed groups inside the query."', 'Solid mid'],
      ['"Filter in the query, bound revocation lag, re-check on open."', 'Senior'],
      ['"A private index per user, sharded across regions."', 'Over-built'],
    ],
    hints: ['Where is the filter, and is revocation addressed?'],
    explanation: 'The jump from below-bar to mid is putting the filter in the query; the jump to senior is the consequence of async indexing (revocation lag) and a backstop. Over-building is its own failure, not a higher level.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved round

Each worked example walks one situation from this course a step at a time. At each checkpoint, **predict the next step before revealing it**, as if you were the candidate or the interviewer. A wrong prediction shows exactly which habit needs work: noticing silent dimensions, re-planning, checking a story, applying a policy, or choosing a delta.

### Worked example

Situation: at minute 15 the interviewer says "Skip to the deep dive; I want 15 minutes there."

1. Predict: do you argue, or re-plan? Re-plan, out loud.
2. The budget is what is left on the clock: 30 minutes. The deep dive takes 15, the wrap-up is pinned at 4, so 11 minutes remain for everything else.
3. Drop the lowest-priority sections until the plan fits, and say what you dropped: "I'll skip the API sketch and the scaling notes."

The prediction step is where you rehearse staying structured when the plan changes.

### Common mistakes

- Clicking through without predicting, which turns practice into reading.
- Checking only whether the answer matched, not whether your reasoning did.
- Skimming the final step. It usually holds the senior extension, the part worth stealing for your own answers.
`, [
  stepsEx({
    slug: 'worked-lab-notes-level',
    title: 'Notes to a toy level',
    prompt: 'A toy rubric: six dimensions rated 1 to 4, and bars of senior (every score at least 3, mean at least 3.25) and mid (every score at least 2, mean at least 2.5). These numbers are made up; real rubrics differ. Turn this round\'s notes into a call.',
    steps: [
      { text: 'Scores from the notes: navigation 4, design 3.5, depth 3.5, trade-offs 3, operations 2, communication 4.',
        question: 'What is the mean?', options: ['About 3.33', 'Exactly 3', 'About 3.67'], answer: 0 },
      { text: '4 + 3.5 + 3.5 + 3 + 2 + 4 = 20, over 6 dimensions, is **3.33**, which clears the toy senior mean of 3.25.',
        question: 'Does the round clear the senior bar?', options: ['No: operations at 2 fails the floor of 3', 'Yes: the mean is high enough', 'Yes: four dimensions are strong, which outweighs one'], answer: 0 },
      { text: 'The floor fails on operations, so senior is out. Mid needs every score at least 2 and a mean of 2.5: both hold.',
        question: 'What single change in the round would most likely have moved it?', options: ['Volunteering a specific SLI, alert, and rollout plan', 'More depth on the strongest component, to lift the average', 'A longer requirements phase'], answer: 0 },
      { text: 'The call is **mid, with operations as the weakest dimension**. The fix is not more depth (already strong) but evidence in the silent box: "the SLI is save success rate; page under 99.5% for 10 minutes; roll out behind a per-tenant flag." Gating is why the weakest box matters more than the strongest.' },
    ],
    hints: ['Check the floor before celebrating the mean.'],
    explanation: 'A floor plus a mean is a common rubric shape, and it makes the weakest dimension decisive. The toy numbers are illustrative only; the lesson is to look for your silent dimension before the debrief does.',
    skills: ['architecture-review'],
  }),
  stepsEx({
    slug: 'worked-lab-redirect',
    title: 'Re-planning after "skip to the deep dive"',
    prompt: 'Minute 15 of 45. Remaining plan: API 5 (priority 3), data model 6 (2), high-level 8 (1), scaling 5 (3), wrap-up 4 (pinned). The interviewer asks for 15 minutes of deep dive now.',
    steps: [
      { text: 'Budget: 45 - 15 = **30 minutes**. The deep dive goes first at 15. The rest of the plan adds up to 5 + 6 + 8 + 5 + 4 = 28.',
        question: 'How far over budget is the plan?', options: ['13 minutes', '28 minutes', '2 minutes'], answer: 0 },
      { text: '15 + 28 = 43 against 30: **13 over**. Drop the largest priority number first, latest first among ties: scaling (priority 3, later than the API).',
        question: 'After dropping scaling, what is dropped next?', options: ['The API sketch', 'The wrap-up', 'The high-level design'], answer: 0 },
      { text: 'Without scaling: 38. Without the API: 33, still 3 over. Next is the data model (priority 2): 27, which fits with 3 minutes spare.',
        question: 'What do you say out loud?', options: ['What you are skipping and what you are keeping', 'Nothing; just start the deep dive', 'That the interviewer broke your plan, so time is short'], answer: 0 },
      { text: '"I\'ll go straight to the deep dive. I\'ll skip the API sketch and scaling, and fold the data model into the high-level design. I\'ll keep the last few minutes for wrap-up." The interviewer now knows the plan, and the notes record a candidate who re-plans calmly.' },
    ],
    hints: ['Budget from the clock, then drop by priority.'],
    explanation: 'Re-planning out loud is evidence for navigation and communication at the same time. The arithmetic is simple; the habit of saying what you dropped is what the interviewer writes down.',
  }),
  stepsEx({
    slug: 'worked-lab-story-gaps',
    title: 'Fixing a story before the deep dive',
    prompt: 'Your draft story: *Context: our search was slow. Options: Elasticsearch. Decision: Elasticsearch. Outcome: much faster. Retrospective: none.* Check it like `storyCheck` would, then fix it.',
    steps: [
      { text: 'Missing sections: **constraints** and **retrospective**. Options has one entry, so there was no real decision. The outcome has no number.',
        question: 'Which fix matters most for the "why not X?" probe?', options: ['Adding the options you actually considered and why they lost', 'Adding more adjectives to the outcome, such as "huge" and "dramatic"', 'Removing the context'], answer: 0 },
      { text: 'Options become: tune Postgres full-text search, run Elasticsearch, buy a hosted service. Each gets one sentence on why it won or lost.',
        question: 'What should replace "much faster"?', options: ['Before and after numbers at a stated percentile', '"Dramatically faster"', 'The name and version of the search library that was adopted'], answer: 0 },
      { text: 'The outcome becomes "p99 from about 4 s to under 0.5 s, measured in our APM." Constraints: "two engineers, one quarter, no schema changes during peak season."',
        question: 'What makes a good retrospective line here?', options: ['One decision you would change and why', '"Nothing, it went well"', 'A list of everything that went right'], answer: 0 },
      { text: '"I would have benchmarked Postgres full-text search first; the slow query was an unindexed LIKE, and keeping the search index in sync cost us weeks." Every probe in the tree now has a sentence waiting for it.' },
    ],
    hints: ['Missing sections, single options, and number-free outcomes are where the interviewer digs.'],
    explanation: 'A ten-minute check of your own story finds the same gaps an interviewer would, and each fix pre-answers a probe. The retrospective here also shows judgment, which is the senior signal of the deep dive.',
  }),
  stepsEx({
    slug: 'worked-lab-exceptions',
    title: 'Applying an exception policy',
    prompt: 'Rules: allowed reasons are `missing-feature` and `freeze`; at most 4 weeks; at most 2 open exceptions; high risk needs a compensating control. Three requests arrive in order.',
    steps: [
      { text: '**payments**: missing-feature, 3 weeks, high risk, with a compensating control (extra token-expiry checks).',
        question: 'What is the decision?', options: ['Grant 3 weeks', 'Escalate: high risk', 'Deny: too long'], answer: 0 },
      { text: 'Allowed reason, high risk but controlled, budget available, within 4 weeks: **grant 3 weeks**. **data**: missing-feature, 6 weeks, low risk.',
        question: 'What is the decision for data?', options: ['Grant, capped at 4 weeks', 'Grant 6 weeks', 'Deny'], answer: 0 },
      { text: 'Allowed and low risk, but 6 weeks is over the cap: **grant 4 weeks (capped)**. That is two open exceptions. **notifications**: freeze, 2 weeks, low risk.',
        question: 'What is the decision for notifications?', options: ['Escalate: the exception budget is used up', 'Grant 2 weeks', 'Deny: freeze exceptions are never allowed'], answer: 0 },
      { text: 'The reason is fine, but two exceptions are already open, so it **escalates** to the director rather than silently extending the deadline. A cap on open exceptions is what keeps the long tail from quietly becoming the norm.' },
    ],
    hints: ['Check the rules in order and stop at the first that applies.'],
    explanation: 'An explicit policy makes exceptions predictable and keeps the deadline credible. Escalation is a real outcome: it sends hard trade-offs to someone who can make them.',
  }),
  stepsEx({
    slug: 'worked-lab-best-delta',
    title: 'Choosing the delta with two minutes left',
    prompt: 'Minute 43 of the coupon round. Your design is correct: atomic conditional update on the cap, unique index on (code, customer). The interviewer says: "Two minutes. Anything to add?"',
    steps: [
      { text: 'Candidate deltas: a storage estimate, the hot-row contention number and its bucket evolution, an abuse alert, a rollout plan.',
        question: 'Which is least valuable here?', options: ['The storage estimate', 'The contention number', 'The abuse alert'], answer: 0 },
      { text: 'Coupon data is tiny, so a storage number changes no decision. Contention sits on the hard part (the cap), and abuse is the failure most specific to coupons.',
        question: 'With two minutes, which pair fits best?', options: ['Contention with its evolution step, then the abuse alert', 'Rollout and storage', 'All four, quickly'], answer: 0 },
      { text: '"At 2k redemptions a second on one popular code, the row lock serializes them; past about 5k I\'d split the cap into buckets. And I\'d alert on redemptions per code per minute, because leaked codes spike."',
        question: 'Why not rush through all four?', options: ['Rushed deltas lose their specifics, which are the evidence', 'Interviewers dislike lists', 'Two minutes is too short for anything, so skip the deltas entirely'], answer: 0 },
      { text: 'Two specific deltas on the hard part beat four vague ones. The choice itself is evidence: it shows the candidate knows where the design is tight. This is the same decision the `prioritizeDeltas` challenge models with explicit values.' },
    ],
    hints: ['Value first: which delta sits on the hard part?'],
    explanation: 'The last minutes are best spent on the deltas that add evidence where the prompt is hardest. Choosing them deliberately, and saying them specifically, is one of the clearest senior signals in a round.',
    skills: ['senior-signals'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
