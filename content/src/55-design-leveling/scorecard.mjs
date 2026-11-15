import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, exp, local, constant, join, casesFrom } from './_dl.mjs';

const M = 'scorecard';

// ---------- build-time references (also the graded solutions, via toString) ----------

function scoreRound(evidence, rubric) {
  const scores = {};
  const gatesFailed = [];
  let weightSum = 0;
  let total = 0;
  for (const r of rubric) {
    const ratings = evidence.filter((e) => e.dimension === r.dimension).map((e) => e.rating);
    const score = ratings.length ? Math.round((ratings.reduce((s, x) => s + x, 0) / ratings.length) * 10) / 10 : null;
    scores[r.dimension] = score;
    weightSum += r.weight;
    total += r.weight * (score === null ? 0 : score);
    if (r.gate !== undefined && (score === null || score < r.gate)) gatesFailed.push(r.dimension);
  }
  const weighted = weightSum ? Math.round((total / weightSum) * 100) / 100 : 0;
  return { scores, weighted, gatesFailed };
}

function levelFor(scores, bars) {
  const dims = Object.keys(scores);
  const missing = dims.find((d) => scores[d] === null);
  if (!dims.length) return { level: 'no-hire', mean: null, weakest: null };
  if (missing !== undefined) return { level: 'no-hire', mean: null, weakest: missing };
  const values = dims.map((d) => scores[d]);
  const mean = Math.round((values.reduce((s, x) => s + x, 0) / values.length) * 100) / 100;
  let weakest = dims[0];
  for (const d of dims) if (scores[d] < scores[weakest]) weakest = d;
  for (const bar of bars) {
    if (values.every((v) => v >= bar.min) && mean >= bar.mean) return { level: bar.level, mean, weakest };
  }
  return { level: 'no-hire', mean, weakest };
}

const RUNGS = [
  { rung: 5, label: 'evolution', words: ['at 10x', 'outgrow', 'migrate', 'evolve', 'next year', 'v2'] },
  { rung: 4, label: 'operations', words: ['alert', 'monitor', 'dashboard', 'on-call', 'runbook', 'metric'] },
  { rung: 3, label: 'failure-modes', words: ['fails', 'failure', 'goes down', 'crash', 'timeout', 'retry', 'lost'] },
  { rung: 2, label: 'mechanism', words: ['because', 'works by', 'keyed by', 'index', 'ttl', 'partition'] },
];
const LABELS = { 1: 'name', 2: 'mechanism', 3: 'failure-modes', 4: 'operations', 5: 'evolution' };

function noteRung(text) {
  const s = text.toLowerCase();
  for (const r of RUNGS) if (r.words.some((w) => s.includes(w))) return r.rung;
  return 1;
}

function depthRung(notes) {
  const order = [];
  const hits = {};
  for (const n of notes) {
    if (!hits[n.component]) {
      hits[n.component] = new Set([1]);
      order.push(n.component);
    }
    hits[n.component].add(noteRung(n.text));
  }
  const components = order.map((c) => {
    const rung = Math.max(...hits[c]);
    const skipped = [];
    for (let r = 2; r < rung; r++) if (!hits[c].has(r)) skipped.push(LABELS[r]);
    return { component: c, rung, label: LABELS[rung], skipped };
  });
  let deepest = null;
  for (const c of components) if (deepest === null || c.rung > deepest.rung) deepest = c;
  return {
    components,
    deepest: deepest === null ? null : deepest.component,
    shallow: components.filter((c) => c.rung === 1).map((c) => c.component),
  };
}

const RUBRIC = [
  { dimension: 'navigation', weight: 1, gate: 2 },
  { dimension: 'design', weight: 2, gate: 2 },
  { dimension: 'depth', weight: 2 },
  { dimension: 'tradeoffs', weight: 1 },
  { dimension: 'operations', weight: 1 },
  { dimension: 'communication', weight: 1, gate: 2 },
];
const BARS = [
  { level: 'senior', min: 3, mean: 3.25 },
  { level: 'mid', min: 2, mean: 2.5 },
];

// ---------- Lesson 1: the scorecard ----------

const theScorecard = lesson('the-scorecard', 'The scorecard behind the round', `
## What the interviewer is actually writing down

Finish **System Design Interview Practice (54)** first: it teaches how to run the 45 minutes. This course is about how those 45 minutes are *judged*, and what moves an answer from a solid mid-level result to a senior one.

Many companies score a design round on a handful of dimensions. The names differ from company to company, but a common shape looks like this:

| dimension | a solid mid answer | a senior answer adds |
|---|---|---|
| problem navigation | asks the questions that change the design, writes requirements | drives scope: proposes phases, names non-goals and why |
| solution design | a working design for the core flows | a design visibly shaped by the numbers and the hardest requirement |
| technical depth | explains how one component works | walks down the depth ladder to failure modes, operations, evolution |
| trade-offs | names a pro and a con | quantifies them and states when it would switch |
| operational awareness | mentions monitoring | names the signals, the alert, the rollout and the rollback |
| communication | clear, organized, responsive | drives the round, checks in, adapts to redirects without losing the thread |

Two habits of interviewers matter most to you:

- **Evidence notes, not vibes.** A good interviewer writes what you said and did ("estimated 2k writes/s, used it to reject a single primary"). If you never said it, it is not in the notes, however obvious it felt to you.
- **Gating.** One weak dimension can cap the level. Brilliant depth with no navigation often reads as "strong engineer, not yet senior".

The **depth ladder** is the tool for technical depth: *name* the component, explain its *mechanism*, describe its *failure modes*, how you would *operate* it, and how it *evolves*. Mid answers usually stop at rung two.

### Worked example: a toy scorecard

The drills in this lesson use **a toy model of a common rubric shape; real companies differ**, and no number here is a real threshold.

\`\`\`js
function scoreRound(evidence, rubric) {
  const scores = {};
  for (const r of rubric) {
    const ratings = evidence.filter((e) => e.dimension === r.dimension).map((e) => e.rating);
    scores[r.dimension] = ratings.length ? average(ratings) : null; // no evidence -> null
  }
  return scores;
}
\`\`\`

Line by line: the loop walks the *rubric*, not the evidence, so a dimension with no notes still appears. The filter collects every note filed against that dimension. Averaging turns several notes into one score. The \`null\` branch is the lesson: a dimension the interviewer never saw is not "average", it is **missing**, and a missing dimension usually fails its gate.

### How to use this track

| you are targeting | start with | then add |
|---|---|---|
| mid-level | 55, 56, 61, 62, plus API and data-model depth from 31, 32, and 54 | 57 to 60 as time allows |
| senior | everything in the mid row | 57 (distributed data), 58 (production), 59 (security), 60 (evolution) |

Many mid-level loops run a lighter product, API, and data-model round rather than a distributed-systems one. If that is your target, put 31, 32, 54, and course 56's data-store and API lessons (M3 and M4) ahead of 57.

### Common mistakes

- Thinking the diagram is the deliverable. The notes are the deliverable, and they record reasoning.
- Leaving a whole dimension silent (usually operations), which fails a gate even when the rest is strong.
- Believing one brilliant deep dive outweighs a round where the interviewer had to drive.
- Treating any scorecard, including this toy one, as a formula you can game. It only models what interviewers listen for.
`, [
  quiz({
    slug: 'quiz-evidence-notes',
    prompt: 'In many design rounds, what does the interviewer\'s written feedback mostly consist of?',
    options: [
      'Notes on what you said and did, filed against scoring dimensions',
      'A photo of the final diagram with a pass or fail mark',
      'A single overall impression of the candidate, written from memory after the round ends',
      'A checklist of technologies the candidate mentioned',
    ],
    answer: 0,
    hints: ['A hiring committee reads the feedback without having been in the room.'],
    explanation: 'Feedback has to convince people who were not there, so interviewers record observable evidence per dimension. If a decision or a number never left your mouth, it cannot appear in those notes. That is why saying your reasoning out loud matters so much.',
    skills: ['system-design'],
  }),
  quiz({
    slug: 'quiz-gating',
    prompt: 'A candidate has excellent technical depth but the interviewer had to drive the whole round and supply the requirements. What is the most likely outcome on a dimension-gated scorecard?',
    options: [
      'Navigation caps the level even though depth is strong',
      'Depth outweighs the other dimensions, so it is a senior result',
      'The round is ignored because the scores disagree',
      'Navigation does not matter once the design works',
    ],
    answer: 0,
    hints: ['What does "gate" mean?'],
    explanation: 'Gated dimensions set a floor: a weak score there limits the overall level regardless of the others. Driving the problem is one of the most common senior gates, which is why a deep but passive candidate often hears "strong, but not yet senior".',
  }),
  flashcard({
    slug: 'card-six-dimensions',
    front: 'Name six dimensions a design round is commonly scored on.',
    back: 'Problem navigation, solution design, technical depth, trade-offs, operational awareness, and communication. Names vary by company.',
    explanation: 'Knowing the dimensions lets you check during the round which ones you have not given evidence for yet, usually operations or trade-offs.',
  }),
  flashcard({
    slug: 'card-depth-ladder',
    front: 'What are the five rungs of the depth ladder?',
    back: 'Name the component, explain its mechanism, describe its failure modes, say how you would operate it, and say how it evolves as load or requirements change.',
    explanation: 'Mid answers usually stop at mechanism. Each rung below that is one more piece of evidence for technical depth and operational awareness.',
  }),
  matchEx({
    slug: 'match-signal-dimension',
    title: 'Evidence to dimension',
    prompt: 'Match each thing a candidate did with the scoring dimension it is evidence for.',
    pairs: [
      ['Proposed v1 scope and listed three non-goals', 'Problem navigation'],
      ['Explained how the cache key includes the tenant id', 'Technical depth'],
      ['Said replicas add lag and when they would read the primary', 'Trade-offs'],
      ['Named the alert that pages when the queue backs up', 'Operational awareness'],
      ['Checked in: "Should I go deeper here or move on?"', 'Communication'],
    ],
    hints: ['Ask which question each action answers for the interviewer.'],
    explanation: 'Each action fills a specific box on the scorecard. A strong round leaves at least one concrete note in every box, so it helps to know which box a habit fills.',
  }),
  stepsEx({
    slug: 'worked-notes-to-level',
    title: 'From interviewer notes to a level',
    prompt: 'You are shadowing an interviewer. Read their notes on a "design a team task tracker" round and predict how they turn into a recommendation.',
    steps: [
      { text: 'Notes: *asked about tenants, scale, and offline; wrote 3 non-goals* (navigation). *Tables for tasks and projects, index on (project_id, updated_at)* (design). *Explained optimistic locking with a version column; when asked "what if two users edit at once?" answered with 409 and a merge screen* (depth).',
        question: 'Which dimension has no evidence yet?', options: ['Operational awareness', 'Problem navigation', 'Technical depth'], answer: 0 },
      { text: 'Nothing in the notes mentions monitoring, rollout, or what pages on-call. The interviewer asks at minute 38: "How would you know this is unhealthy?" The candidate says "we would add logging".',
        question: 'How should that answer be scored?', options: ['Weak: generic, with no signal, threshold, or action', 'Strong: logging covers operations', 'Not scored, since the interviewer had to ask about it first'], answer: 0 },
      { text: 'A prompted, generic answer is thin evidence. The interviewer writes *ops: generic logging only, after prompting*. Trade-offs got one note: *chose Postgres over a document store because of cross-project reporting*.',
        question: 'With strong navigation and depth, one trade-off note, and weak operations, what is the likely call?', options: ['Solid mid; operations and trade-off depth hold it below senior', 'Senior, because depth was strong', 'No-hire, because one dimension was weak and the bar is strict'], answer: 0 },
      { text: 'The recommendation cites the notes: *Mid. Clear navigation and a correct design; depth on concurrency. Below the senior bar on operations (generic, prompted) and trade-offs (one, unquantified).* **Senior extension:** an unprompted "the SLI is task-save success rate; page if it drops under 99.5% for 10 minutes; ship behind a flag per tenant" would have changed the operations note entirely.' },
    ],
    hints: ['Look for the dimension with no notes before the interviewer asks about it.'],
    explanation: 'Recommendations are built from notes per dimension, and a dimension that only gets evidence after prompting scores lower than one the candidate covered unprompted. The senior extension shows how one specific, volunteered sentence fills the gap.',
    skills: ['architecture-review'],
  }),
  quiz({
    slug: 'quiz-which-senior-cache',
    difficulty: 2,
    title: 'Which answer is senior?',
    prompt: 'Interviewer: "Would you add a cache in front of the task list endpoint?" Which answer is the senior one?',
    options: [
      'Yes, per-project list cache; reads are 40x writes. Stale risk: invalidate on write; drop it if hit rate stays under 50%.',
      'Yes, add Redis because caching makes reads faster and it is standard practice for any list endpoint in production.',
      'Yes: a global Redis cluster, a CDN tier, and an event bus for cross-region invalidation, so it is ready for any future scale.',
      'Probably not at first, since caching is complex. We can always add one later if somebody reports slowness.',
    ],
    answer: 0,
    hints: ['Look for a number, a named cost, and a condition for changing course.'],
    explanation: 'The senior answer ties the cache to a measured ratio, names its cost (staleness) and mitigation, and gives a condition for removing it. The "standard practice" answer has no reasoning, the global-cluster answer over-builds for scale nobody asked for, and the "later" answer avoids the decision.',
    skills: ['senior-signals', 'caching'],
  }),
  spotEx({
    slug: 'spot-gate-check',
    title: 'A silent dimension passes its gate',
    prompt: 'A round with no notes at all on `communication` (a gated dimension, gate 2) is reported with `gatesFailed: []`. Click the buggy line.',
    code: code`
      function gatesFailed(scores, rubric) {
        const failed = [];
        for (const r of rubric) {
          const score = scores[r.dimension];
          if (r.gate === undefined) continue;
          if (score !== null && score < r.gate) failed.push(r.dimension);
        }
        return failed;
      }`,
    bugLines: [6],
    hints: ['What score does a dimension with no evidence have?'],
    explanation: 'Line 6 only fails a gate when there *is* a score below it, so a dimension with no evidence (`null`) silently passes. It should be `score === null || score < r.gate`. That is the scorecard\'s core rule: silence is missing evidence, not a pass.',
    skills: ['debugging'],
  }),
  fnEx({
    slug: 'score-round',
    title: 'Score a round from evidence notes',
    prompt:
      'This is **a toy model of a common rubric shape; real companies differ**. Export `scoreRound(evidence, rubric)`.\n\n' +
      '- `evidence` is `[{ dimension, rating }]`, ratings 1 to 4, several notes per dimension allowed. Notes for dimensions not in the rubric are ignored.\n' +
      '- `rubric` is `[{ dimension, weight, gate? }]`.\n\n' +
      'For each rubric dimension, the score is the average of its ratings rounded to 1 decimal (`Math.round(x * 10) / 10`), or `null` with no notes. `weighted` is `sum(weight * score) / sum(weight)` with `null` counting as 0, rounded to 2 decimals (0 if the weights sum to 0). `gatesFailed` lists, in rubric order, dimensions that have a `gate` and whose score is `null` or below it. Return `{ scores, weighted, gatesFailed }`.',
    fn: 'scoreRound',
    cases: casesFrom(scoreRound, [
      [[{ dimension: 'navigation', rating: 3 }, { dimension: 'design', rating: 3 }, { dimension: 'design', rating: 4 }, { dimension: 'depth', rating: 3 }, { dimension: 'tradeoffs', rating: 2 }, { dimension: 'operations', rating: 2 }, { dimension: 'communication', rating: 3 }], RUBRIC],
      [[{ dimension: 'navigation', rating: 1 }, { dimension: 'design', rating: 3 }, { dimension: 'depth', rating: 4 }, { dimension: 'depth', rating: 4 }, { dimension: 'vibes', rating: 4 }], RUBRIC],
      [[{ dimension: 'a', rating: 2 }, { dimension: 'a', rating: 3 }, { dimension: 'a', rating: 3 }], [{ dimension: 'a', weight: 1, gate: 3 }]],
      [[], [{ dimension: 'a', weight: 0 }]],
    ]),
    starter: S('scoreRound(evidence, rubric)'),
    solution: join(exp(scoreRound)),
    hints: ['Loop over the rubric so every dimension appears, even with no notes.', 'A missing score is `null` in `scores`, 0 in the weighted sum, and a failure for any gate.'],
    explanation: 'Driving the loop from the rubric makes silence visible: a dimension nobody saw becomes `null` and fails its gate instead of quietly vanishing. Averages of 2 and 3 and 3 give 2.7, under a gate of 3, which is how "mostly fine" still caps a level.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'level-for',
    title: 'Turn scores into a level',
    prompt:
      'Still **a toy model; real companies differ**, so the bars are passed in rather than hard-coded. Export `levelFor(scores, bars)`.\n\n' +
      '- `scores` maps dimension to a number or `null`. `bars` is `[{ level, min, mean }]`, highest level first.\n' +
      '- `weakest` is the dimension with the lowest score (ties: the first in key order).\n' +
      '- If `scores` is empty return `{ level: \'no-hire\', mean: null, weakest: null }`. If any score is `null`, return `{ level: \'no-hire\', mean: null, weakest: <first null dimension> }`.\n' +
      '- Otherwise `mean` is the average rounded to 2 decimals, and `level` is the first bar where **every** score is `>= min` and `mean >= bar.mean`, or `\'no-hire\'`.\n\n' +
      'Return `{ level, mean, weakest }`.',
    fn: 'levelFor',
    cases: casesFrom(levelFor, [
      [{ navigation: 3.5, design: 3.5, depth: 3.5, tradeoffs: 3, operations: 3, communication: 3.5 }, BARS],
      [{ navigation: 4, design: 4, depth: 4, tradeoffs: 4, operations: 2, communication: 4 }, BARS],
      [{ navigation: 3, design: 2, depth: 2, tradeoffs: 2, operations: 2, communication: 3 }, BARS],
      [{ navigation: 1.5, design: 4, depth: 4 }, BARS],
      [{ navigation: 3, design: null, depth: 4 }, BARS],
      [{}, BARS],
    ]),
    starter: S('levelFor(scores, bars)'),
    solution: join(exp(levelFor)),
    hints: ['Check the bars in order and return the first one that every score clears.', 'Both conditions must hold: the floor (`min`) and the average (`mean`).'],
    explanation: 'The second case is the gating lesson in numbers: a mean of 3.67 would clear the toy senior average, but one dimension at 2 fails the floor, so the result is mid with `operations` as the weakest. A floor plus an average is a common rubric shape; the specific numbers here are made up.',
    reviewOf: ref(M, 'the-scorecard', 'depth-rung'),
  }),
  codeEx({
    slug: 'depth-rung',
    title: 'Challenge: how far down the depth ladder?',
    difficulty: 3,
    prompt:
      'Export `depthRung(notes)`. This is a **toy keyword model** of the depth ladder; a real interviewer listens for substance, not words. `notes` is `[{ component, text }]` in the order the candidate said them.\n\n' +
      'Each note gets a rung from its lowercased text (substring match), checking from the top and taking the first rung that matches:\n\n' +
      RUNGS.map((r) => '- rung ' + r.rung + ' `' + r.label + '`: ' + r.words.map((w) => '`' + w + '`').join(', ')).join('\n') +
      '\n- otherwise rung 1 `name`.\n\n' +
      'Per component (in order of first appearance): `rung` is the highest rung of its notes, `label` its name, and `skipped` lists the labels of rungs strictly between 1 and `rung` that none of its notes hit, lowest first (talking about alerts without ever explaining the mechanism).\n\n' +
      'Return `{ components: [{ component, rung, label, skipped }], deepest, shallow }`: `deepest` is the component with the highest rung (ties: first appearance; `null` with no notes) and `shallow` lists components still at rung 1.',
    starter: S('depthRung(notes)'),
    solution: join(constant('RUNGS', RUNGS), constant('LABELS', LABELS), local(noteRung), exp(depthRung)),
    tests: [
      t('walks a cache down the ladder', `${has('depthRung')}
        const notes = [
          { component: 'cache', text: 'Redis in front of the list endpoint' },
          { component: 'cache', text: 'keyed by tenant and project because lists are per project' },
          { component: 'cache', text: 'if Redis goes down we read from Postgres with a timeout' },
          { component: 'cache', text: 'at 10x we would partition by tenant' },
          { component: 'db', text: 'Postgres for tasks' },
        ];
        assert.deepStrictEqual(mod.depthRung(notes), {
          components: [
            { component: 'cache', rung: 5, label: 'evolution', skipped: ['operations'] },
            { component: 'db', rung: 1, label: 'name', skipped: [] },
          ],
          deepest: 'cache', shallow: ['db'] });`),
      t('a note takes its highest matching rung', `${has('depthRung')}
        const r = mod.depthRung([{ component: 'queue', text: 'We alert on lag because retries pile up' }]);
        assert.deepStrictEqual(r.components, [{ component: 'queue', rung: 4, label: 'operations', skipped: ['mechanism', 'failure-modes'] }]);
        assert.equal(r.deepest, 'queue');
        assert.deepStrictEqual(r.shallow, []);`),
      t('ties go to the first component', `${has('depthRung')}
        const r = mod.depthRung([
          { component: 'api', text: 'rate limited per key because of abuse' },
          { component: 'search', text: 'an index on title' },
          { component: 'worker', text: 'a worker' },
        ]);
        assert.equal(r.deepest, 'api');
        assert.deepStrictEqual(r.components.map((c) => c.rung), [2, 2, 1]);
        assert.deepStrictEqual(r.shallow, ['worker']);`),
      t('no notes', `${has('depthRung')}
        assert.deepStrictEqual(mod.depthRung([]), { components: [], deepest: null, shallow: [] });`),
    ],
    hints: ['Write a helper that rates one note, checking rung 5 first.', 'Keep a set of rungs hit per component, seeded with rung 1.', 'Skipped rungs are the ones between 2 and the top that are not in the set.'],
    explanation: 'The ladder makes "go deeper" concrete. The cache in the first test reaches evolution but skipped operations, which is exactly what an interviewer would probe next ("how would you know the cache is hurting you?"). The skipped list is the useful output: it tells you which rung to volunteer before you are asked.',
    skills: ['data-transformation', 'architecture-review'],
  }),
  writtenEx({
    slug: 'written-evidence-note',
    title: 'Write the evidence note',
    difficulty: 2,
    prompt:
      'You are the interviewer. Here is a 2-minute excerpt from a "design a file-sharing service" round:\n\n' +
      '> Candidate: "Uploads go straight to object storage with a signed URL, so app servers never proxy the bytes. Metadata goes in Postgres: files, folders, shares. For 50k uploads an hour that is about 14 writes a second, easy for one primary. Sharing is a row in `shares` with the grantee and a role; I\'d check it on every download. I haven\'t thought about what happens if the upload succeeds but the metadata write fails."\n\n' +
      'Write the evidence note you would file: one or two observations per dimension that this excerpt gives evidence for, quoting or paraphrasing what was said, plus one line on what you would probe next. Do not give a level.',
    starter: 'Navigation:\nDesign:\nDepth:\nTrade-offs:\nOperations:\nCommunication:\nProbe next:\n',
    solution:
      'Navigation: no evidence in this excerpt (requirements were set earlier).\n' +
      'Design: direct-to-storage uploads with signed URLs keep bytes off app servers; metadata in Postgres with files/folders/shares tables; authorization checked per download from the shares table.\n' +
      'Depth: mechanism-level on uploads (signed URL) and sharing (grantee + role row). No failure modes yet.\n' +
      'Trade-offs: used an estimate (50k/hour = 14 writes/s) to justify a single primary. Did not name a cost of the choice.\n' +
      'Operations: none.\n' +
      'Communication: clear and structured; volunteered an open gap ("haven\'t thought about upload succeeds but metadata fails") without being asked.\n' +
      'Probe next: the orphaned-upload case (pending row first, or a cleanup job keyed by object prefix), and how revoking a share takes effect for links already handed out.',
    rubric: [
      { id: 'mid-observable', label: 'Mid bar: every note records something the candidate said or did, not an adjective like "good" or "smart".' },
      { id: 'mid-per-dimension', label: 'Mid bar: files notes under dimensions, and marks dimensions with no evidence as "none" rather than guessing.' },
      { id: 'mid-number-captured', label: 'Mid bar: captures that the candidate used the 14 writes/s estimate to justify a decision.' },
      { id: 'senior-gap-credit', label: 'Senior bar: credits the volunteered gap as a communication signal and turns it into the next probe.' },
      { id: 'senior-probe-specific', label: 'Senior bar: the next probe names a concrete failure (orphaned upload or revocation lag), not "ask about scale".' },
    ],
    hints: ['Write what you heard, then mark what you did not hear.'],
    explanation: 'Writing the note from the interviewer\'s side shows you what counts as evidence: concrete statements and decisions. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Notice how little of a strong excerpt touches operations, which is why candidates should volunteer it.',
    skills: ['architecture-review'],
    reviewOf: ref(M, 'the-scorecard', 'written-defend-level'),
  }),
  writtenEx({
    slug: 'written-defend-level',
    title: 'Senior follow-up: defend a level recommendation',
    difficulty: 3,
    prompt:
      'You interviewed a candidate for a senior role. Your notes: navigation strong (proposed phases and non-goals unprompted), design strong, depth strong on the write path (idempotency keys, outbox), trade-offs adequate (named costs, no switch conditions), operations weak (mentioned "dashboards" only after prompting), communication strong.\n\n' +
      'In the debrief, another interviewer says: **"Their depth was the best I have seen this quarter. Operations is a nit. Call it senior."** Write your response (6 to 10 sentences): your recommendation, the evidence for it, what would change your mind, and what you would ask the next interviewer in the loop to probe.',
    starter: 'Recommendation:\n\nEvidence:\n\nWhat would change my mind:\n\nAsk the next interviewer to probe:\n',
    solution:
      'My recommendation is lean senior, conditional on operations evidence elsewhere in the loop, and I would not call it senior from this round alone. The strengths are real and specific: phases and non-goals proposed unprompted, a correct design, and real depth on the write path with idempotency keys and an outbox. The gap is also specific: operations came only after I prompted, and the answer was "dashboards" with no signal, threshold, or rollback. For a senior role that matters, because the role owns production behavior, not just the design. Trade-offs were adequate but never included a switch condition, which is the other half of senior trade-off evidence. I am not weighing it as a nit because it is a whole dimension with no unprompted evidence. What would change my mind: if another round shows them naming SLIs, alerts, and a rollout plan without prompting, I would move to senior. I would ask the next interviewer to run a "how do you roll this out and how do you know it is healthy?" follow-up, and to push one trade-off with "when would you change this?". If both come back strong, the depth carries it.',
    rubric: [
      { id: 'mid-clear-call', label: 'Mid bar: makes a clear recommendation instead of deferring to the other interviewer.' },
      { id: 'mid-cites-evidence', label: 'Mid bar: cites specific notes (phases, idempotency, outbox, "dashboards after prompting").' },
      { id: 'mid-names-gap', label: 'Mid bar: names operations as a missing dimension, not a stylistic issue.' },
      { id: 'senior-why-it-matters', label: 'Senior bar: explains why the gap matters for this level of role (owning production behavior).' },
      { id: 'senior-changes-mind', label: 'Senior bar: states the evidence that would change the call and turns it into a concrete probe for the next interviewer.' },
      { id: 'senior-tradeoff-nuance', label: 'Senior bar: notices the missing switch conditions as a second, smaller gap.' },
    ],
    hints: ['A debrief argument is won with notes, not adjectives.', 'Say what evidence would move you.'],
    explanation: 'Defending a level from the interviewer\'s side teaches the senior bar from the inside: specific evidence, the role\'s expectations, and a falsifiable condition. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. As a candidate, the lesson is to leave no dimension for a debrief to argue about.',
    skills: ['senior-signals', 'architecture-review'],
  }),
]);

// ---------- Lesson 2: down-level patterns ----------

const BUZZ = ['kafka', 'kubernetes', 'microservices', 'graphql', 'cassandra', 'redis', 'elasticsearch', 'sharding'];
const COST_WORDS = ['cost', 'downside', 'trade-off', 'tradeoff', 'at the expense of'];
const REASON_WORDS = ['because', 'so that', 'since'];
const COMPONENTS = ['database', 'cache', 'queue', 'load balancer', 'service'];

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

function talkRatio(turns) {
  const words = { candidate: 0, interviewer: 0 };
  const introducedBy = {};
  for (const turn of turns) {
    words[turn.speaker] += turn.text.trim().split(/\s+/).filter((w) => w.length > 0).length;
    if (turn.topic !== undefined && !(turn.topic in introducedBy)) introducedBy[turn.topic] = turn.speaker;
  }
  const total = words.candidate + words.interviewer;
  const share = (n) => (total ? Math.round((n / total) * 100) / 100 : 0);
  return { candidate: share(words.candidate), interviewer: share(words.interviewer), introducedBy };
}

function unfinishedSections(agenda, covered) {
  const seen = new Set(covered);
  const unfinished = agenda.filter((a) => !seen.has(a.section)).map((a) => a.section);
  const requiredMissed = agenda.filter((a) => a.required && !seen.has(a.section)).map((a) => a.section);
  let lastReached = null;
  for (const a of agenda) if (seen.has(a.section)) lastReached = a.section;
  return { unfinished, requiredMissed, lastReached };
}

function downLevelReport(turns, agenda) {
  const mine = turns.filter((x) => x.speaker === 'candidate');
  const firstQuestion = mine.findIndex((x) => x.text.includes('?'));
  const firstComponent = mine.findIndex((x) => COMPONENTS.some((c) => x.text.toLowerCase().includes(c)));
  const buzz = new Set();
  for (const x of mine) for (const b of lintAnswer(x.text).buzzwordsWithoutReason) buzz.add(b);
  const buzzwords = BUZZ.filter((b) => buzz.has(b));
  const introducedBy = {};
  for (const x of turns) if (x.topic !== undefined && !(x.topic in introducedBy)) introducedBy[x.topic] = x.speaker;
  const introduced = { candidate: 0, interviewer: 0 };
  for (const who of Object.values(introducedBy)) introduced[who] += 1;
  const topics = new Set(turns.map((x) => x.topic));
  const unfinished = agenda.filter((a) => !topics.has(a));
  const patterns = [];
  if (firstComponent !== -1 && (firstQuestion === -1 || firstComponent < firstQuestion)) patterns.push('jumped-to-boxes');
  if (!mine.some((x) => /\d/.test(x.text))) patterns.push('no-numbers');
  if (buzzwords.length) patterns.push('buzzwords-without-reason');
  if (introduced.interviewer > introduced.candidate) patterns.push('passive');
  if (unfinished.length) patterns.push('never-finished');
  return { patterns, buzzwords, unfinished, introduced };
}

const LINT_SRC = [constant('BUZZ', BUZZ), constant('COST_WORDS', COST_WORDS), constant('REASON_WORDS', REASON_WORDS), local(sentences)];

const downLevel = lesson('down-level-patterns', 'Why candidates get down-leveled', `
## The patterns behind "strong, but not senior"

Down-leveling rarely comes from one wrong answer. It comes from a **pattern** the interviewer notices several times and writes down. These eight show up again and again:

1. **Jumping to boxes**: drawing a load balancer before asking a single question.
2. **Buzzword stacking**: "Kafka, Redis, Kubernetes" with no reason attached to any of them.
3. **No numbers**: "it should scale fine" instead of "2k writes a second, one primary is enough".
4. **Passivity**: the interviewer introduces every topic; the candidate only answers.
5. **Over-building**: multi-region active-active for a prompt that never mentioned regions.
6. **Ignoring failure and operations**: the happy path only, nothing about what breaks or what pages.
7. **Defensiveness**: treating pushback as an attack instead of new information.
8. **Never finishing**: no wrap-up, so bottlenecks and next steps are never heard.

| pattern | a mid answer often sounds like | a senior answer sounds like |
|---|---|---|
| numbers | "this will be fast enough" | "14 writes/s, so one primary; I'd revisit at about 2k" |
| buzzwords | "we'll use Kafka" | "a queue here, because the email provider is slow and spiky" |
| driving | waits for the next question | "next I want to cover failure; stop me if you'd rather go deeper here" |
| failure | not mentioned | "if the worker crashes mid-send, the idempotency key makes the retry safe" |

### Worked example: a heuristic linter for your own answers

This lesson's drills build \`lintAnswer\`, a **toy heuristic**: it can spot the absence of numbers or reasons, but it cannot tell whether an answer is right. You can run your finished \`lintAnswer\` on your own written answers in the Playground.

\`\`\`js
const text = 'We use Kafka for events. It costs ops time, but if volume passes 5k/s we switch to partitions.';
const parts = text.toLowerCase().split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
// parts[0] = 'we use kafka for events'
// parts[1] = 'it costs ops time, but if volume passes 5k/s we switch to partitions'
const hasNumbers = /\\d/.test(text);                          // true: "5k"
const namesCost = text.toLowerCase().includes('cost');       // true: "costs"
const buzzNoReason = parts.some((s) => s.includes('kafka') && !s.includes('because')); // true
\`\`\`

Line by line: splitting into sentences lets each check look at one claim at a time. The number check is a plain digit test. "Costs" contains "cost", so the substring check fires. The Kafka sentence has no "because", so Kafka is flagged even though the *next* sentence has a switch condition; reasons have to sit next to the claim they support.

### Common mistakes

- Fixing the linter's output instead of the answer: adding "because" with no real reason after it.
- Over-correcting passivity by monologuing for ten minutes without checking in.
- Treating over-building as a senior signal. It reads as poor judgment about scope.
- Saving failure and operations for "if there is time". There usually is not.
`, [
  quiz({
    slug: 'quiz-diagnose-boxes',
    prompt: 'Transcript: Interviewer: "Design a coupon system." Candidate, ten seconds later: "OK, so we have clients, a load balancer, a coupon service, and a Postgres database..." Which down-level pattern is this?',
    options: ['Jumping to boxes', 'Buzzword stacking', 'Defensiveness', 'Never finishing'],
    answer: 0,
    hints: ['What did the candidate skip?'],
    explanation: 'The candidate drew components before asking anything about the coupons: limits, stacking, redemption rate. The boxes may even be right, but there is no evidence of navigation, and the hard part of the prompt (redemption races) has not been found yet.',
  }),
  quiz({
    slug: 'quiz-which-senior-queue',
    difficulty: 2,
    title: 'Which answer is senior?',
    prompt: 'Interviewer: "Why is there a queue between the API and the email sender?" Which answer is the senior one?',
    options: [
      'The provider is slow and caps us at 100/s while we peak near 900/s, so the queue absorbs bursts and retries safely.',
      'Queues are best practice for decoupling, and Kafka is the industry standard, so it gives us scalability for free.',
      'It is Kafka with three consumer groups and cross-region mirroring, so the email path survives any outage and any future growth.',
      'I added it because most designs have a queue there. We could also call the provider directly; either is fine.',
    ],
    answer: 0,
    hints: ['Which answer contains numbers that justify the component?'],
    explanation: 'The senior answer justifies the queue with the provider\'s rate limit and the peak rate, and names what it buys (burst absorption, safe retries). The "best practice" answer is buzzword stacking, the cross-region answer over-builds, and the last one admits the component has no reason.',
    skills: ['senior-signals', 'background-jobs'],
  }),
  flashcard({
    slug: 'card-eight-patterns',
    front: 'List the eight common down-level patterns in a design round.',
    back: 'Jumping to boxes, buzzword stacking, no numbers, passivity, over-building, ignoring failure and operations, defensiveness under pushback, and never finishing.',
    explanation: 'Each one is a pattern, noticed more than once. Knowing your own top two is the most useful prep you can do.',
  }),
  matchEx({
    slug: 'match-pattern-habit',
    title: 'Pattern to corrective habit',
    prompt: 'Match each down-level pattern with the habit that fixes it.',
    pairs: [
      ['Jumping to boxes', 'Ask the questions that change the design first'],
      ['Buzzword stacking', 'Attach a "because" to every component'],
      ['No numbers', 'Estimate, then say which decision the number drives'],
      ['Passivity', 'Announce the next topic before being asked'],
      ['Over-building', 'Design for the stated scale, name the trigger to grow'],
      ['Never finishing', 'Reserve the last five minutes for wrap-up'],
    ],
    hints: ['Each habit is the opposite of its pattern.'],
    explanation: 'Every pattern has a small, practiceable habit that replaces it. Drilling the habits in mocks is more effective than trying to "be more senior" in general.',
  }),
  outputEx({
    slug: 'output-lint',
    title: 'What does the linter flag?',
    code: code`
      const BUZZ = ['kafka', 'redis', 'graphql'];
      const text = 'Redis caches sessions because reads dominate. Kafka handles events. GraphQL for the API.';
      const parts = text.toLowerCase().split(/[.!?]+/).map((s) => s.trim()).filter((s) => s.length > 0);
      const flagged = BUZZ.filter((b) => parts.some((s) => s.includes(b) && !s.includes('because')));
      console.log(parts.length);
      console.log(flagged.join(','));
      console.log(/\\d/.test(text));`,
    hints: ['Check each buzzword only in its own sentence.'],
    explanation: 'The text has three sentences. Redis sits next to "because", so it is not flagged; Kafka and GraphQL have no reason in their sentences, so the flagged list is `kafka,graphql` in `BUZZ` order. There are no digits, so the last line is `false`.',
    skills: ['regex-basics'],
  }),
  fillEx({
    slug: 'fill-rewrite-sentence',
    title: 'Rewrite a buzzword sentence',
    mode: 'text',
    prompt: 'Turn "We\'ll use Redis for scale" into a sentence an interviewer can score. Fill each blank with one word.',
    template: '"I\'d cache the board view in Redis ___ reads are 40x writes. The ___ is stale data for up to 5 seconds. ___ hit rate stays under 50%, I\'d remove the cache."',
    blanks: [['because', 'since', 'as'], ['cost', 'downside', 'tradeoff', 'trade-off', 'price'], ['if', 'when']],
    hints: ['Reason, cost, switch condition.'],
    explanation: 'The rewritten sentence carries a reason, a named cost, and a switch condition, the three things the original lacked. The component did not change; the evidence did.',
    skills: ['senior-signals'],
  }),
  stepsEx({
    slug: 'worked-rewrite-paragraph',
    title: 'Rewriting a down-leveled paragraph',
    prompt: 'A candidate answered "How would you store notifications?" with: *"We\'d use Cassandra because it scales. Kafka for the events, microservices for each channel. It should be fast."* Rewrite it step by step.',
    steps: [
      { text: 'Diagnose first. Three buzzwords; the only "because" is "it scales", which is not a reason. No numbers, no cost, no failure case.',
        question: 'What should the rewrite add first?', options: ['The numbers that decide the store', 'A fourth technology', 'An apology for the first answer, then a restart'], answer: 0 },
      { text: 'Numbers: "20M users, about 5 notifications each a day, so 100M writes a day, around 1,200 a second, peak 5k. Reads are the inbox: last 50, newest first." That access pattern is a partition per user ordered by time.',
        question: 'Given those numbers, which store choice is easiest to defend?', options: ['Postgres, partitioned by user, with an index on (user_id, created_at), until writes outgrow one primary', 'A different database per channel', 'Whatever database the company already licenses, so procurement is not a blocker'], answer: 0 },
      { text: 'Choice with reason: "Postgres with an index on (user_id, created_at) handles 5k writes a second on a large primary, and the inbox query is one index range." Cost: "one primary is a write ceiling."',
        question: 'What turns this into a senior-shaped answer?', options: ['A switch condition and a failure case', 'More adjectives about speed', 'Naming three more databases that could work'], answer: 0 },
      { text: 'Final: *"Postgres, keyed by user and time, because the inbox is one range read and 5k writes/s fits one primary. The cost is a write ceiling; if we pass about 20k/s I\'d move inboxes to a wide-column store partitioned by user. If a channel provider is down, deliveries wait in a per-channel queue and retry with the same id, so nothing sends twice."* Same length as before, and every sentence is now scoreable evidence.' },
    ],
    hints: ['Diagnose, add numbers, choose with a reason, then add the cost, switch, and failure.'],
    explanation: 'Rewriting is mostly replacing claims with evidence: numbers, a reason tied to an access pattern, a named cost, a switch condition, and one failure case. The final answer even keeps a wide-column store as an option, but only behind a stated trigger.',
    skills: ['senior-signals'],
  }),
  fnEx({
    slug: 'lint-answer',
    title: 'A heuristic answer linter',
    prompt:
      'Export `lintAnswer(text)`, a **toy heuristic** (it detects missing evidence, not wrong answers). You can run it on your own written answers in the Playground. Split the lowercased text into sentences on runs of `.`, `!`, `?`, trim them, and drop empty ones. Return:\n\n' +
      '- `hasNumbers`: the text contains a digit.\n' +
      '- `namesCost`: the lowercased text contains any of ' + COST_WORDS.map((w) => '`' + w + '`').join(', ') + '.\n' +
      '- `hasSwitchCondition`: some sentence matches `/\\b(if|once|when|unless)\\b/` **and** `/\\b(switch|move|migrate|revisit)/`.\n' +
      '- `buzzwordsWithoutReason`: the words from ' + BUZZ.map((w) => '`' + w + '`').join(', ') + ' (in that order) that appear in at least one sentence containing none of ' + REASON_WORDS.map((w) => '`' + w + '`').join(', ') + '.',
    fn: 'lintAnswer',
    cases: casesFrom(lintAnswer, [
      ['We use Kafka for events. It costs ops time, but if volume passes 5k/s we switch to partitions.'],
      ['Redis caches sessions because reads dominate! GraphQL for the API? Microservices since teams are separate.'],
      ['It should be fast and scalable.'],
      ['The downside is lag. Once writes pass 2,000 a second we would migrate to sharding, because one primary saturates.'],
      ['When traffic grows we add servers. Kubernetes runs everything.'],
    ]),
    starter: S('lintAnswer(text)'),
    solution: join(...LINT_SRC, exp(lintAnswer)),
    hints: ['Split once into sentences and reuse the list.', 'A buzzword is flagged if any sentence that mentions it lacks a reason word.'],
    explanation: 'Each field is a crude proxy for a scorecard signal: numbers for quantification, a cost word for trade-offs, a condition plus a change verb for evolution. The fifth case shows the heuristic\'s limit: "when traffic grows we add servers" has a condition but no switch verb, so it is not counted, even though a human might accept it.',
    skills: ['regex-basics', 'senior-signals'],
    reviewOf: ref(M, 'down-level-patterns', 'down-level-report'),
  }),
  fnEx({
    slug: 'talk-ratio',
    title: 'Who talked, and who drove?',
    prompt:
      'Export `talkRatio(turns)`. Each turn is `{ speaker, text, topic? }` with speaker `\'candidate\'` or `\'interviewer\'`. Count words by splitting trimmed text on whitespace. Return `{ candidate, interviewer, introducedBy }` where the first two are word shares rounded to 2 decimals (both 0 when there are no words), and `introducedBy` maps each topic to the speaker of the first turn that carries it.\n\n' +
      'There is no "ideal" share; this drill only reports what happened.',
    fn: 'talkRatio',
    cases: casesFrom(talkRatio, [
      [[
        { speaker: 'interviewer', text: 'Design a URL shortener.', topic: 'prompt' },
        { speaker: 'candidate', text: 'How many new links a day, and do links expire?', topic: 'requirements' },
        { speaker: 'interviewer', text: 'About 1M a day, no expiry.' },
        { speaker: 'candidate', text: 'Then about 12 writes a second. I will cover key generation next.', topic: 'keys' },
        { speaker: 'interviewer', text: 'What about analytics?', topic: 'analytics' },
      ]],
      [[
        { speaker: 'interviewer', text: 'Let us talk about caching.', topic: 'caching' },
        { speaker: 'candidate', text: 'OK.' },
        { speaker: 'interviewer', text: 'And failure?', topic: 'failure' },
        { speaker: 'candidate', text: 'Sure.', topic: 'caching' },
      ]],
      [[]],
    ]),
    starter: S('talkRatio(turns)'),
    solution: join(exp(talkRatio)),
    hints: ['Record a topic only the first time you see it.', 'Guard the division when there are no words.'],
    explanation: 'Word share alone says little: a candidate can talk 80% of the time and still be passive. The `introducedBy` map is the more telling output. In the second transcript the interviewer introduced both topics, which is the passivity pattern regardless of who spoke more.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'unfinished-sections',
    title: 'What did the round never reach?',
    prompt: 'Export `unfinishedSections(agenda, covered)`. `agenda` is `[{ section, required }]` in planned order; `covered` lists section names touched during the round (any order, repeats allowed). Return `{ unfinished, requiredMissed, lastReached }`: agenda sections never covered (agenda order), the required ones among them, and the last agenda section (by agenda order) that was covered, or `null`.',
    fn: 'unfinishedSections',
    cases: casesFrom(unfinishedSections, [
      [[{ section: 'requirements', required: true }, { section: 'estimates', required: false }, { section: 'high-level', required: true }, { section: 'deep-dive', required: true }, { section: 'wrap-up', required: true }], ['requirements', 'high-level', 'requirements', 'deep-dive']],
      [[{ section: 'requirements', required: true }, { section: 'high-level', required: true }, { section: 'wrap-up', required: true }], ['requirements', 'high-level', 'wrap-up']],
      [[{ section: 'requirements', required: true }, { section: 'wrap-up', required: false }], []],
    ]),
    starter: S('unfinishedSections(agenda, covered)'),
    solution: join(exp(unfinishedSections)),
    hints: ['A Set of covered names makes each check one lookup.', "Walk `agenda` in order: `unfinished` and `requiredMissed` are filters on `!seen.has(a.section)`, and `lastReached` is the last agenda section that was covered (`null` when none was)."],
    explanation: 'The first round reached its deep dive but never wrapped up, so bottlenecks and next steps were never heard. Missing the wrap-up is the "never finishing" pattern, and it is the cheapest one to fix: watch the clock and reserve the last five minutes.',
  }),
  codeEx({
    slug: 'down-level-report',
    title: 'Challenge: a down-level report for a mock transcript',
    difficulty: 3,
    prompt:
      'Export `downLevelReport(turns, agenda)`, a **toy heuristic** over a mock transcript. `turns` is `[{ speaker, text, topic? }]`; `agenda` is the list of section names the candidate planned. Use `lintAnswer` from this lesson (include it in your file; the word lists are the same).\n\n' +
      'Check these patterns, and list the ones that apply in this order:\n\n' +
      '1. `\'jumped-to-boxes\'`: among candidate turns, the first one whose lowercased text contains any of ' + COMPONENTS.map((w) => '`' + w + '`').join(', ') + ' comes before the first candidate turn containing `?` (or the candidate never asks a question). Not flagged if no component is mentioned.\n' +
      '2. `\'no-numbers\'`: no candidate turn contains a digit.\n' +
      '3. `\'buzzwords-without-reason\'`: `lintAnswer` flags a buzzword in at least one candidate turn.\n' +
      '4. `\'passive\'`: a topic is introduced by the speaker of the first turn carrying it; flagged when the interviewer introduced more topics than the candidate.\n' +
      '5. `\'never-finished\'`: some agenda section is the topic of no turn.\n\n' +
      'Return `{ patterns, buzzwords, unfinished, introduced }`: the flagged buzzwords from candidate turns (unique, in the buzzword-list order), the uncovered agenda sections (agenda order), and `{ candidate, interviewer }` topic counts.',
    starter: join(...LINT_SRC, '// paste or rewrite lintAnswer here', S('downLevelReport(turns, agenda)')),
    solution: join(...LINT_SRC, constant('COMPONENTS', COMPONENTS), local(lintAnswer), exp(downLevelReport)),
    tests: [
      t('a passive, box-first round', `${has('downLevelReport')}
        const turns = [
          { speaker: 'interviewer', text: 'Design a coupon system.', topic: 'prompt' },
          { speaker: 'candidate', text: 'We have a coupon service and a database. Kafka for events.', topic: 'high-level' },
          { speaker: 'interviewer', text: 'How do you stop the 1001st redemption?', topic: 'limits' },
          { speaker: 'candidate', text: 'Maybe a lock?' },
          { speaker: 'interviewer', text: 'What if the database is down?', topic: 'failure' },
        ];
        assert.deepStrictEqual(mod.downLevelReport(turns, ['requirements', 'high-level', 'deep-dive', 'wrap-up']), {
          patterns: ['jumped-to-boxes', 'no-numbers', 'buzzwords-without-reason', 'passive', 'never-finished'],
          buzzwords: ['kafka'],
          unfinished: ['requirements', 'deep-dive', 'wrap-up'],
          introduced: { candidate: 1, interviewer: 3 } });`),
      t('a driven round is clean', `${has('downLevelReport')}
        const turns = [
          { speaker: 'interviewer', text: 'Design a coupon system.' },
          { speaker: 'candidate', text: 'Is it once per customer, and how many redemptions per second at peak?', topic: 'requirements' },
          { speaker: 'interviewer', text: 'Once per customer, maybe 500 a second.' },
          { speaker: 'candidate', text: 'Then one database with a unique index on (code, customer) works, because it rejects the second redemption.', topic: 'high-level' },
          { speaker: 'candidate', text: 'The deep dive is the 1,000 cap: a conditional decrement.', topic: 'deep-dive' },
          { speaker: 'candidate', text: 'Wrapping up: the hot coupon row is the bottleneck.', topic: 'wrap-up' },
        ];
        assert.deepStrictEqual(mod.downLevelReport(turns, ['requirements', 'high-level', 'deep-dive', 'wrap-up']), {
          patterns: [], buzzwords: [], unfinished: [], introduced: { candidate: 4, interviewer: 0 } });`),
      t('boxes after a question are fine; buzzwords dedupe', `${has('downLevelReport')}
        const turns = [
          { speaker: 'candidate', text: 'Who are the users?', topic: 'requirements' },
          { speaker: 'candidate', text: 'Redis cache. Redis again.', topic: 'high-level' },
          { speaker: 'candidate', text: 'GraphQL gateway service.' },
        ];
        const r = mod.downLevelReport(turns, ['requirements', 'high-level']);
        assert.deepStrictEqual(r.patterns, ['no-numbers', 'buzzwords-without-reason']);
        assert.deepStrictEqual(r.buzzwords, ['graphql', 'redis']);`),
    ],
    hints: ['Filter candidate turns once; most checks only look at them.', 'Compare two `findIndex` results for the boxes check; `-1` needs care.', 'Topics come from all turns, both for `introduced` and for the agenda check.'],
    explanation: 'The report composes small detectors into the patterns interviewers write down. The first transcript trips all five; the second, with the same prompt, trips none, because the candidate asked first, used numbers, gave reasons, and drove every topic. Use it on your own mock transcripts to find your top patterns, while remembering it cannot judge whether the design is right.',
    skills: ['data-transformation', 'regex-basics'],
  }),
  writtenEx({
    slug: 'written-rewrite',
    title: 'Mock answer: rewrite a down-leveled paragraph',
    difficulty: 2,
    prompt:
      'Interviewer: **"How would you build the activity feed for this project-management app?"** (Each project shows its recent events: task created, status changed, comment added.) A candidate answered:\n\n' +
      '> "Cassandra, because feeds need Cassandra. Kafka for the events, and we shard everything on Kubernetes. It will be really fast."\n\n' +
      'Rewrite the answer as you would say it (5 to 8 sentences). Keep or change the technology, but make every sentence scoreable: tie the choice to a requirement or number, name a cost, and give a condition that would change the choice. Then list which down-level patterns the original showed.',
    starter: 'Rewritten answer:\n\nPatterns in the original:\n',
    solution:
      'Rewritten answer: The feed is "the last 50 events in a project, newest first", read every time someone opens a project. With about 20k active projects and roughly 30 events per project a day, that is 600k writes a day, about 7 a second on average and maybe 50 at peak. At that size I would keep events in Postgres in an activity table indexed on (project_id, created_at), written in the same transaction as the change itself, because the feed then can never miss or invent an event and we add no new system. The cost is that the table grows without bound, so I would partition it by month and drop partitions after 90 days. If we later need per-user feeds across many projects, or writes pass a few thousand a second, I would move to fan-out into per-user timelines fed by a queue, accepting some delay. The feed query also filters by project membership, since a user must not see events from projects they were removed from.\n\n' +
      'Patterns in the original: buzzword stacking (Cassandra, Kafka, Kubernetes with no real reasons; "feeds need Cassandra" is not a reason), no numbers, over-building (sharding and a message bus for about 7 writes a second), and ignoring failure and operations.',
    rubric: [
      { id: 'mid-requirement', label: 'Mid bar: states what the feed must show and how it is read, before naming a technology.' },
      { id: 'mid-number', label: 'Mid bar: uses at least one rate or size number to justify the starting choice.' },
      { id: 'mid-cost', label: 'Mid bar: names a real cost of the chosen option (unbounded growth, retention).' },
      { id: 'mid-patterns', label: 'Mid bar: correctly names buzzword stacking, no numbers, and over-building in the original.' },
      { id: 'senior-switch', label: 'Senior bar: gives a measurable switch condition and what the design changes to (fan-out into per-user timelines).' },
      { id: 'senior-correctness', label: 'Senior bar: notices a correctness or permission requirement (events written in the same transaction, membership filtering) unprompted.' },
    ],
    hints: ['Requirement, number, choice with reason, cost, switch condition.'],
    explanation: 'The rewrite may even end at the same technology, but only behind a stated trigger, which is the difference between a buzzword and a decision. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items.',
    skills: ['architecture-decisions'],
    reviewOf: ref(M, 'down-level-patterns', 'written-coach-peer'),
  }),
  writtenEx({
    slug: 'written-coach-peer',
    title: 'Senior follow-up: coach a peer after a mock',
    difficulty: 3,
    prompt:
      'You ran a mock design round for a colleague preparing for a senior loop. Your notes: asked good questions for 2 minutes, then the interviewer (you) introduced caching, failure, and rollout; three components named with no reasons; numbers only when asked; strong on the data model; ran out of time before wrap-up; got visibly defensive when you asked "why not just use one table?".\n\n' +
      'Write the feedback you would give them (8 to 12 sentences): the top two patterns to fix first and why those two, one concrete habit for each with an example sentence they could say, and how they should practice it before the real loop.',
    starter: 'Top two patterns:\n\nWhy these two:\n\nHabit and example sentence for each:\n\nHow to practice:\n',
    solution:
      'Your data model was the strongest part of the round, and your opening questions were good, so this is about the middle and the end. The two patterns I would fix first are passivity and defensiveness under pushback. I picked those because they gate the senior bar: I introduced caching, failure, and rollout, which means the notes would say I drove the round, and a defensive reaction makes a reasonable challenge look like a weakness. The missing reasons and late numbers matter too, but they get easier once you are the one driving. For passivity, the habit is to announce the next topic before I ask: "The write path is done; next I want to cover what happens when the cache is down, then rollout. Stop me if you would rather go deeper here." For pushback, the habit is to restate, weigh, and decide: "One table would work for the first year; the cost is that reporting scans hot rows. Given the 50:1 read ratio I would keep two, but if reporting is rare I would happily start with one." That sentence also gives you a switch condition, which fixes a second gap for free. To practice, run two 45-minute mocks where your only goal is that you introduce every topic, and have the interviewer tally who introduced each one. Then do ten minutes of pushback drills: have a friend fire "why not X?" questions and answer each in the restate-weigh-decide shape. Record yourself once; the defensiveness is usually in tone, and you will hear it. Finally, set a timer for minute 40 so wrap-up always happens.',
    rubric: [
      { id: 'mid-names-patterns', label: 'Mid bar: names specific patterns from the notes (passivity, defensiveness, no reasons, never finishing).' },
      { id: 'mid-concrete-habits', label: 'Mid bar: gives a concrete habit for each chosen pattern with a sentence the peer could actually say.' },
      { id: 'mid-strength-first', label: 'Mid bar: acknowledges a real strength from the notes (data model, opening questions).' },
      { id: 'senior-prioritized', label: 'Senior bar: explains why these two patterns come first (they gate the level, or they fix other patterns as a side effect).' },
      { id: 'senior-practice-plan', label: 'Senior bar: gives a measurable practice plan (tally who introduced topics, timed wrap-up, pushback drills).' },
    ],
    hints: ['Prioritize: which patterns would a debrief weigh most?', 'A habit is something you can do in the next mock, with words to say.'],
    explanation: 'Coaching someone else forces you to rank patterns by their effect on the level and to turn each into a practiceable habit, which is exactly what you should do with your own mock feedback. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items.',
    skills: ['senior-signals'],
  }),
]);

export default module_(M, 'How Design Rounds Are Scored', [theScorecard, downLevel]);
