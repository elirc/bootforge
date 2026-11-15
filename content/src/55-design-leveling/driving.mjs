import { lesson, module_, codeEx, fnEx, quiz, writtenEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, exp, join, casesFrom } from './_dl.mjs';

const M = 'driving';

// ---------- build-time references (also the graded solutions, via toString) ----------

function phasePlan(features) {
  const byName = new Map(features.map((f) => [f.name, f]));
  const inV1 = new Set();
  const stack = features.filter((f) => f.must).map((f) => f.name);
  while (stack.length) {
    const name = stack.pop();
    if (inV1.has(name)) continue;
    inV1.add(name);
    for (const d of byName.get(name).deps) stack.push(d);
  }
  const placed = new Set();
  const order = (names) => {
    const out = [];
    let left = features.filter((f) => names.has(f.name));
    while (left.length) {
      const next = left.find((f) => f.deps.every((d) => placed.has(d)));
      if (!next) return null;
      placed.add(next.name);
      out.push(next.name);
      left = left.filter((f) => f !== next);
    }
    return out;
  };
  const v1 = order(inV1);
  if (v1 === null) return null;
  const v2 = order(new Set(features.filter((f) => !inV1.has(f.name)).map((f) => f.name)));
  if (v2 === null) return null;
  return { v1, v2 };
}

function assumptionLedger(events) {
  const assumptions = {};
  const lastDecide = new Map();
  const overrides = [];
  events.forEach((e, i) => {
    if (e.type === 'assume') assumptions[e.id] = e.text;
    else if (e.type === 'override') {
      assumptions[e.id] = e.text;
      overrides.push({ id: e.id, at: i });
    } else if (e.type === 'decide') lastDecide.set(e.id, { at: i, uses: e.uses });
  });
  const valid = [];
  const invalidated = [];
  for (const [id, d] of lastDecide) {
    const because = d.uses.filter((a) => overrides.some((o) => o.id === a && o.at > d.at));
    if (because.length) invalidated.push({ decision: id, because });
    else valid.push(id);
  }
  return { assumptions, valid, invalidated };
}

function rescope(plan, constraint) {
  const assumptionIds = new Set(plan.assumptions.map((a) => a.id));
  const overridden = constraint.overrides.filter((id) => assumptionIds.has(id));
  const unknown = constraint.overrides.filter((id) => !assumptionIds.has(id));
  const byId = new Map(plan.decisions.map((d) => [d.id, d]));
  const revisit = [];
  const keep = [];
  for (const d of plan.decisions) {
    const hit = new Set();
    const seen = new Set([d.id]);
    const queue = [...d.dependsOn];
    while (queue.length) {
      const id = queue.shift();
      if (seen.has(id)) continue;
      seen.add(id);
      if (overridden.includes(id)) hit.add(id);
      else if (byId.has(id)) queue.push(...byId.get(id).dependsOn);
    }
    if (hit.size) revisit.push({ id: d.id, because: overridden.filter((id) => hit.has(id)) });
    else keep.push(d.id);
  }
  const assumptions = [...plan.assumptions.map((a) => a.id).filter((id) => !overridden.includes(id)), ...constraint.adds.map((a) => a.id)];
  return { assumptions, keep, revisit, unknown };
}

const NOTION = [
  { name: 'pages', must: true, deps: ['workspaces'] },
  { name: 'workspaces', must: false, deps: [] },
  { name: 'sharing', must: true, deps: ['pages', 'workspaces'] },
  { name: 'search', must: false, deps: ['pages', 'sharing'] },
  { name: 'comments', must: false, deps: ['pages'] },
  { name: 'templates', must: false, deps: ['pages'] },
];

// ---------- Lesson 1: scoping and phasing ----------

const scoping = lesson('scoping-phasing', 'Proposing scope, assumptions, and phases', `
## Ask what changes the design, then propose

Course 54's clarifying-questions lesson taught you to turn a vague prompt into a spec. This lesson is about the next move, the one that reads as senior: **ask the 2 or 3 questions that change the design, then propose assumptions out loud** instead of waiting for the interviewer to hand you every answer.

"Design Notion for teams" could take twenty questions. Three of them change the design: how big a workspace gets (permissions and search), whether two people edit the same page at once (real-time sync or not), and whether it must work offline. Ask those. For everything else, *propose*: "I'll assume workspaces up to 500 people, pages under 1 MB, and online-only for v1. Correct me if any of that is wrong."

Then **phase** it. A v1 that works end to end beats a v3 that is half drawn. Write explicit **non-goals** ("no real-time co-editing in v1"), because they show judgment and give the interviewer an easy redirect.

| habit | a mid answer | a senior answer |
|---|---|---|
| questions | asks many, accepts the answers | asks the 2 or 3 that change the design, proposes the rest |
| scope | lists every feature it heard | v1 must-haves, v2, and named non-goals with reasons |
| assumptions | kept in their head | written on the board, each tied to the decision it drives |
| change | restarts when the interviewer adds a constraint | re-scopes: finds which decisions depended on the changed assumption |

### Worked example: an assumption ledger

Senior candidates keep a small ledger on the board, so that when an assumption changes they know exactly which decisions to revisit.

\`\`\`js
const events = [
  { type: 'assume', id: 'online', text: 'online only in v1' },
  { type: 'decide', id: 'server-truth', uses: ['online'] },
  { type: 'override', id: 'online', text: 'must work offline' }, // the interviewer's twist
];
// server-truth was decided before the override, so it must be revisited
\`\`\`

Line by line: the first event records an assumption you stated out loud. The second records a decision and *which assumptions it rests on*. The third is the interviewer changing the world. Because \`server-truth\` used \`online\` and was decided before the override, it is invalidated; a decision you re-make after the override is fine. That is the difference between "let me start over" and "two of my decisions change; here is how".

### Common mistakes

- Asking twenty questions and never committing, or committing without asking the two that matter.
- Proposing assumptions silently. If you did not say it, the interviewer cannot correct it, and it is not in the notes.
- A v1 that is really "everything", which leaves no time for depth.
- Restarting the design when a constraint changes instead of tracing what it actually affects.
`, [
  quiz({
    slug: 'quiz-propose-assumptions',
    prompt: 'You asked about workspace size and concurrency. The interviewer says: "You decide the rest." What is the strongest next move?',
    options: [
      'State concrete assumptions out loud, write them down, and invite correction',
      'Keep asking clarifying questions until every requirement and detail is pinned down',
      'Pick assumptions silently and start drawing',
      'Ask the interviewer which design they prefer',
    ],
    answer: 0,
    hints: ['The interviewer cannot correct what they never heard.'],
    explanation: 'Stated assumptions are evidence of navigation, and they let the interviewer redirect you cheaply. Silent assumptions leave no evidence, and endless questions burn time you need for depth.',
  }),
  quiz({
    slug: 'quiz-which-senior-scope',
    difficulty: 2,
    title: 'Which answer is senior?',
    prompt: 'Interviewer: "Design Notion for teams." After two questions, which scoping statement is the senior one?',
    options: [
      'v1: pages, nesting, workspace sharing. Non-goals: live co-editing, offline. Assuming 500-person workspaces; correct me.',
      'We should support pages, blocks, comments, sharing, permissions, search, templates, co-editing, offline, and a public API in v1.',
      'v1: CRDT co-editing on multi-region active-active storage with edge sync, so it never needs a redesign later.',
      'Which features would you like me to include in v1? I can cover whatever you think matters most for the team.',
    ],
    answer: 0,
    hints: ['Look for a fence, non-goals, and stated assumptions.'],
    explanation: 'The senior statement proposes a small v1, names non-goals, states an assumption, and invites correction. The feature dump has no fence, the CRDT answer over-builds for requirements nobody stated, and the last answer hands the driving back to the interviewer.',
    skills: ['senior-signals', 'system-design'],
  }),
  flashcard({
    slug: 'card-assumption-ledger',
    front: 'What is an assumption ledger, and why keep one on the board?',
    back: 'A short list of stated assumptions, each linked to the decisions that rest on it. When the interviewer changes an assumption, you can name exactly which decisions to revisit instead of starting over.',
    explanation: 'It turns "what if it must work offline?" from a crisis into a two-minute re-scope.',
  }),
  stepsEx({
    slug: 'worked-scope-notion',
    title: 'Scoping "Notion for teams" in 90 seconds',
    prompt: 'Interviewer: "Design Notion for teams." Follow a 90-second scoping move and predict each step.',
    steps: [
      { text: 'Candidate: "Three questions that change the design: how big is the largest workspace, can two people edit one page at the same moment, and does it need to work offline?" Interviewer: "Up to a few thousand people; yes, sometimes; not in v1."',
        question: 'What should the candidate do with "two people edit one page sometimes"?', options: ['Propose a v1 that handles it simply and defer live co-editing', 'Design full real-time collaborative editing now', 'Ignore it, since it is only sometimes needed and the interviewer did not stress it'], answer: 0 },
      { text: '"Sometimes" means conflicts must be safe, not that co-editing must be live. Proposal: block-level saves with a version per block, last-writer conflict shown to the user. Live cursors and merge go on the v2 list.',
        question: 'Which assumptions should be said out loud next?', options: ['Workspace size, page size, and read/write ratio, each tied to a decision', 'The programming language and framework the team uses for the editor', 'The office location of the team'], answer: 0 },
      { text: '"I\'ll assume pages under 1 MB, reads about 20x writes, and up to 5k members per workspace. That means pages as rows of blocks, a page cache, and permission checks per workspace at read time." Each assumption is written next to the decision it drives.',
        question: 'What finishes the scoping move?', options: ['A v1/v2 split with named non-goals, then a check-in', 'Starting the database schema immediately, before any more questions', 'An estimate of storage for ten years'], answer: 0 },
      { text: '"v1: workspaces, pages and blocks, sharing, basic search by title. v2: comments, templates, live co-editing. Non-goals: offline, public publishing. Does that match what you want to focus on?" **Senior extension:** naming *why* co-editing is v2 ("it changes the storage model, so I want the block model right first") shows the phasing is a decision, not a to-do list.' },
    ],
    hints: ['Three questions, then propose; every assumption earns its place by driving a decision.'],
    explanation: 'The move is short and structured: questions that change the design, a simple answer to the hard requirement, assumptions tied to decisions, and a phased scope with non-goals. Ending with a check-in hands the interviewer an easy redirect without handing them the driving.',
    skills: ['system-design'],
  }),
  stepsEx({
    slug: 'worked-offline-rescope',
    title: 'Re-scoping when "it must work offline" arrives',
    prompt: 'At minute 20 of the Notion design, the interviewer says: "Actually, it must work offline on mobile." Follow the re-scope.',
    steps: [
      { text: 'The ledger on the board: *online-only v1* drove *server is the source of truth* and *block versions checked on save*. *Pages under 1 MB* drove *pages as rows of blocks*.',
        question: 'Which decisions does the new constraint touch?', options: ['Server-as-truth and save-time version checks', 'Pages as rows of blocks', 'Every decision on the board, from the start'], answer: 0 },
      { text: 'Only the decisions that rested on *online-only* change. Blocks as rows still work; in fact they help, because sync can be per block.',
        question: 'What is the right way to say this to the interviewer?', options: ['"Two decisions change; the block model stays. Here is the new sync design."', '"Let me start the design over."', '"Offline is out of scope."'], answer: 0 },
      { text: '"The client keeps a local copy and an outbox of block edits with base versions. On reconnect it pushes edits; the server accepts an edit if the base version matches, otherwise it returns a conflict the client resolves per block."',
        question: 'What new risk should the candidate name?', options: ['Long-offline clients producing many conflicts, and how they are shown', 'The color of the sync icon', 'That databases cannot store blocks, so a file store is needed'], answer: 0 },
      { text: '"The risk is a client offline for days. Conflicts are per block, so most edits merge cleanly; real conflicts show both versions. I\'d move live co-editing earlier now, since the sync protocol is most of it." Re-scope done in about two minutes, and the parts that did not change were said to not change.' },
    ],
    hints: ['Follow the ledger: which decisions rested on the changed assumption?'],
    explanation: 'A constraint change is a test of whether your design is a set of reasoned decisions. Tracing the ledger lets you change exactly what depends on the new fact, keep the rest, and name the new risk, which is the senior version of handling a twist.',
    skills: ['system-design'],
  }),
  parsonsEx({
    slug: 'parsons-v1-closure',
    title: 'Everything v1 needs',
    prompt: 'Arrange the lines into `v1Set(features)`, which returns the set of must-have features plus everything they depend on, directly or indirectly. The visited check keeps a dependency cycle from looping forever.',
    lines: [
      'function v1Set(features) {',
      '  const byName = new Map(features.map((f) => [f.name, f]));',
      '  const stack = features.filter((f) => f.must).map((f) => f.name);',
      '  const v1 = new Set();',
      '  while (stack.length) {',
      '    const name = stack.pop();',
      '    if (v1.has(name)) continue;',
      '    v1.add(name);',
      '    stack.push(...byName.get(name).deps);',
      '  }',
      '  return v1;',
      '}',
    ],
    distractors: ['    if (!v1.has(name)) continue;'],
    hints: ['Mark a feature as visited before pushing its dependencies.'],
    explanation: 'The stack starts with the must-haves, each popped feature is skipped if already visited, then marked and its dependencies pushed. The distractor inverts the visited check, so nothing is ever added and the result is empty.',
    skills: ['problem-solving'],
  }),
  matchEx({
    slug: 'match-assumption-decision',
    title: 'Assumption to the decision it drives',
    prompt: 'Match each stated assumption with the decision it justifies.',
    pairs: [
      ['Workspaces up to 5k members', 'Permission check per workspace at read time'],
      ['Reads about 20x writes', 'Cache rendered pages'],
      ['Online only in v1', 'Server is the source of truth'],
      ['Single region for v1', 'One primary database with replicas'],
      ['Pages under 1 MB', 'Store pages as rows of blocks'],
    ],
    hints: ['Each assumption makes one choice cheap or safe.'],
    explanation: 'An assumption is only worth stating if it drives a decision. Writing the pair together is what makes later re-scoping fast: change the assumption, and you know which decision to revisit.',
    skills: ['architecture-decisions'],
  }),
  fnEx({
    slug: 'phase-plan',
    title: 'Split features into v1 and v2',
    prompt:
      'Export `phasePlan(features)`. Each feature is `{ name, must, deps }` where `deps` names other features it needs. `v1` is every must-have plus all of its dependencies, directly or transitively (use a visited set). `v2` is everything else.\n\n' +
      'Order each phase so a feature comes after its dependencies: repeatedly take the **first feature in input order** whose dependencies are all already placed (v1 is placed before v2 starts). If a phase gets stuck because of a dependency cycle, return `null`. Otherwise return `{ v1, v2 }` as arrays of names.',
    fn: 'phasePlan',
    cases: casesFrom(phasePlan, [
      [NOTION],
      [[{ name: 'checkout', must: true, deps: ['cart', 'payments'] }, { name: 'payments', must: false, deps: ['accounts'] }, { name: 'cart', must: false, deps: [] }, { name: 'accounts', must: false, deps: [] }, { name: 'wishlist', must: false, deps: ['accounts'] }]],
      [[{ name: 'a', must: true, deps: ['b'] }, { name: 'b', must: false, deps: ['a'] }, { name: 'c', must: false, deps: [] }]],
      [[{ name: 'x', must: false, deps: [] }, { name: 'y', must: false, deps: ['x'] }]],
    ]),
    starter: S('phasePlan(features)'),
    solution: join(exp(phasePlan)),
    hints: ['First compute the v1 set with a stack and a visited set.', 'Then place features one at a time: the first in input order whose deps are all placed.', 'If nothing can be placed but features remain, there is a cycle.'],
    explanation: 'Pulling dependencies into v1 is the part people forget: "sharing" is a must-have, so "workspaces" ships in v1 even though nobody asked for it by name. The visited set matters too: in the cycle case the closure still terminates, and the ordering step reports the cycle with `null` instead of looping.',
    skills: ['problem-solving'],
  }),
  fnEx({
    slug: 'assumption-ledger',
    title: 'Which decisions did the twist invalidate?',
    prompt:
      'Export `assumptionLedger(events)`. Events are in time order:\n\n' +
      '- `{ type: \'assume\', id, text }` states an assumption.\n' +
      '- `{ type: \'decide\', id, uses }` makes (or re-makes) a decision resting on assumption ids in `uses`.\n' +
      '- `{ type: \'override\', id, text }` is the interviewer changing assumption `id` to `text`.\n\n' +
      'Only the **last** `decide` of each decision id counts. A decision is invalidated when an assumption it uses was overridden **after** that last decide. Return `{ assumptions, valid, invalidated }`: `assumptions` maps id to its current text, `valid` lists decision ids, and `invalidated` lists `{ decision, because }` with `because` the overridden ids in `uses` order. Both lists follow the order in which each decision id first appeared.',
    fn: 'assumptionLedger',
    cases: casesFrom(assumptionLedger, [
      [[
        { type: 'assume', id: 'online', text: 'online only in v1' },
        { type: 'assume', id: 'size', text: 'pages under 1 MB' },
        { type: 'decide', id: 'server-truth', uses: ['online'] },
        { type: 'decide', id: 'blocks', uses: ['size'] },
        { type: 'decide', id: 'save-check', uses: ['online', 'size'] },
        { type: 'override', id: 'online', text: 'must work offline' },
      ]],
      [[
        { type: 'assume', id: 'region', text: 'single region' },
        { type: 'decide', id: 'one-primary', uses: ['region'] },
        { type: 'override', id: 'region', text: 'EU and US' },
        { type: 'decide', id: 'one-primary', uses: ['region'] },
        { type: 'decide', id: 'cdn', uses: [] },
      ]],
      [[
        { type: 'assume', id: 'a', text: 'x' },
        { type: 'assume', id: 'b', text: 'y' },
        { type: 'decide', id: 'd1', uses: ['b', 'a'] },
        { type: 'override', id: 'a', text: 'x2' },
        { type: 'override', id: 'b', text: 'y2' },
      ]],
    ]),
    starter: S('assumptionLedger(events)'),
    solution: join(exp(assumptionLedger)),
    hints: ['Remember the event index of each override and of each decision\'s last decide.', 'A Map keeps decision ids in first-seen order even when a later decide updates the entry.'],
    explanation: 'Time order is the whole point. In the second case the candidate re-decided `one-primary` after the region changed, so it is valid again; a ledger that ignored timing would keep flagging work that was already redone. That is the habit: after a twist, re-make the affected decisions out loud.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'scoping-phasing', 'rescope'),
  }),
  codeEx({
    slug: 'rescope',
    title: 'Challenge: re-scope after a new constraint',
    difficulty: 3,
    prompt:
      'Export `rescope(plan, constraint)`.\n\n' +
      '- `plan` is `{ assumptions: [{ id, text }], decisions: [{ id, text, dependsOn }] }`. `dependsOn` holds assumption ids **or decision ids** (a decision can rest on another decision). Ids that match nothing are ignored.\n' +
      '- `constraint` is `{ overrides, adds }`: assumption ids the interviewer just changed, and new assumptions `[{ id, text }]`.\n\n' +
      'A decision must be revisited when it depends, directly or through other decisions, on an overridden assumption. Decision graphs written on a whiteboard can contain cycles, so track visited ids and make sure the walk terminates.\n\n' +
      'Return `{ assumptions, keep, revisit, unknown }`:\n' +
      '- `assumptions`: the plan\'s assumption ids that were not overridden (plan order), then the added ids.\n' +
      '- `keep` and `revisit`: decisions in plan order; each `revisit` entry is `{ id, because }` with `because` the overridden assumptions it reaches, in `overrides` order.\n' +
      '- `unknown`: override ids that are not plan assumptions (in given order), so you can say "I had not assumed that; here is what changes".',
    starter: S('rescope(plan, constraint)'),
    solution: join(exp(rescope)),
    tests: [
      t('offline invalidates a chain of decisions', `${has('rescope')}
        const plan = {
          assumptions: [{ id: 'online', text: 'online only' }, { id: 'size', text: 'pages under 1 MB' }, { id: 'region', text: 'one region' }],
          decisions: [
            { id: 'blocks', text: 'pages as rows of blocks', dependsOn: ['size'] },
            { id: 'server-truth', text: 'server is the source of truth', dependsOn: ['online'] },
            { id: 'save-check', text: 'version check on save', dependsOn: ['server-truth', 'blocks'] },
            { id: 'cache', text: 'page cache', dependsOn: ['blocks', 'region'] },
          ],
        };
        const r = mod.rescope(plan, { overrides: ['online'], adds: [{ id: 'offline', text: 'mobile works offline' }] });
        assert.deepStrictEqual(r, {
          assumptions: ['size', 'region', 'offline'],
          keep: ['blocks', 'cache'],
          revisit: [{ id: 'server-truth', because: ['online'] }, { id: 'save-check', because: ['online'] }],
          unknown: [] });`),
      t('several overrides, ordered by the constraint', `${has('rescope')}
        const plan = {
          assumptions: [{ id: 'a', text: '' }, { id: 'b', text: '' }],
          decisions: [{ id: 'd1', text: '', dependsOn: ['a'] }, { id: 'd2', text: '', dependsOn: ['d1', 'b'] }, { id: 'd3', text: '', dependsOn: [] }],
        };
        const r = mod.rescope(plan, { overrides: ['b', 'a', 'ghost'], adds: [] });
        assert.deepStrictEqual(r.revisit, [{ id: 'd1', because: ['a'] }, { id: 'd2', because: ['b', 'a'] }]);
        assert.deepStrictEqual(r.keep, ['d3']);
        assert.deepStrictEqual(r.assumptions, []);
        assert.deepStrictEqual(r.unknown, ['ghost']);`),
      t('a decision cycle terminates', `${has('rescope')}
        const plan = {
          assumptions: [{ id: 'tz', text: 'one time zone' }],
          decisions: [
            { id: 'x', text: '', dependsOn: ['y'] },
            { id: 'y', text: '', dependsOn: ['x', 'tz'] },
            { id: 'z', text: '', dependsOn: ['z', 'missing'] },
          ],
        };
        const r = mod.rescope(plan, { overrides: ['tz'], adds: [{ id: 'tzs', text: 'many time zones' }] });
        assert.deepStrictEqual(r.revisit, [{ id: 'x', because: ['tz'] }, { id: 'y', because: ['tz'] }]);
        assert.deepStrictEqual(r.keep, ['z']);
        assert.deepStrictEqual(r.assumptions, ['tzs']);`),
    ],
    hints: ['For each decision, walk its dependencies with a queue and a visited set.', 'When the walk reaches an overridden assumption, record it; when it reaches a decision, keep walking into that decision\'s dependencies.', 'Build `because` by filtering `overrides` so the order comes out right.'],
    explanation: 'Transitive impact is the part of a re-scope that interviewers listen for, so say it out loud: "save-check changes too, because it rested on server-truth". The cycle test is there because real whiteboard reasoning is messy; a walk without a visited set would hang the moment two decisions justify each other.',
    skills: ['problem-solving', 'architecture-decisions'],
  }),
  writtenEx({
    slug: 'written-scope-vague',
    title: 'Mock answer: scope a vague prompt',
    difficulty: 2,
    prompt: 'Interviewer: **"Design a booking system for a chain of fitness studios."** Write what you would say in the first three minutes: the 2 or 3 questions that change the design (and why each matters), then your proposed assumptions out loud, a v1 / v2 split, and your non-goals. End with the check-in sentence you would use.',
    starter: 'Questions that change the design:\n\nAssumptions I propose:\n\nv1:\nv2:\nNon-goals:\n\nCheck-in:\n',
    solution:
      'Questions that change the design: (1) "Are classes capacity-limited with waitlists?" That decides whether booking is a contended write that must never oversell. (2) "How big is the chain, and how spiky is booking?" If a popular class opens at a fixed time, the burst shapes the write path. (3) "Do members pay per class or via memberships?" Payments in the booking path change the failure handling.\n\n' +
      'Assumptions I propose: 200 studios, 20 classes a studio per day, capacity 25, about 100k members; bookings open 7 days ahead at 6:00 and popular classes fill in a minute; members have memberships, so no payment at booking. That gives a burst of a few hundred bookings a second at 6:00, which one Postgres primary handles with a conditional update on remaining spots.\n\n' +
      'v1: browse the schedule, book and cancel with capacity enforced, a waitlist that promotes on cancel, reminders. v2: per-class payments, instructor substitutions, multi-studio passes. Non-goals: in-studio check-in hardware, dynamic pricing.\n\n' +
      'Check-in: "The hard part looks like the 6:00 burst and never overbooking, so I would like to spend the deep dive there. Does that match what you want to see?"',
    rubric: [
      { id: 'mid-few-questions', label: 'Mid bar: asks 2 or 3 questions and says why each one matters, instead of a long list.' },
      { id: 'mid-assumptions-out-loud', label: 'Mid bar: proposes concrete assumptions with numbers rather than asking for them.' },
      { id: 'mid-phases', label: 'Mid bar: gives a v1 that works end to end, a v2, and at least one named non-goal.' },
      { id: 'mid-check-in', label: 'Mid bar: ends with a check-in that offers the interviewer a redirect.' },
      { id: 'senior-hard-part', label: 'Senior bar: identifies the hard part (contended capacity at a fixed open time) during scoping and steers the deep dive toward it.' },
      { id: 'senior-assumption-decision', label: 'Senior bar: ties at least one assumption to the decision it drives (burst size justifies one primary with a conditional update).' },
    ],
    hints: ['Which answers would change the data model or the write path?'],
    explanation: 'Scoping is evidence for problem navigation, and in a senior loop it is often gated. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The worked "Notion for teams" example in this lesson shows the same shape.',
    skills: ['system-design'],
    reviewOf: ref(M, 'scoping-phasing', 'written-offline-rescope'),
  }),
  writtenEx({
    slug: 'written-offline-rescope',
    title: 'Senior follow-up: "and it must work offline"',
    difficulty: 3,
    prompt: 'You designed the fitness-studio booking system: Postgres, a conditional update on remaining spots, a waitlist promoted on cancel, reminders by a job. At minute 25 the interviewer says: **"Studios have flaky internet. The front-desk tablet must keep checking people in and taking walk-in bookings offline."** Re-scope out loud (8 to 12 sentences): which earlier decisions change and which do not, the new design for the offline part, the new risk it creates and how you would contain it, and how you would re-plan the remaining 20 minutes.',
    starter: 'What changes:\n\nWhat does not change:\n\nOffline design:\n\nNew risk and containment:\n\nRe-plan for the remaining time:\n',
    solution:
      'Two things change and most of the design does not. The online booking path, the conditional update, and the waitlist stay exactly as they are, because members still book from their phones against the server. What changes is the assumption that every write reaches the server immediately: the front-desk tablet now writes while disconnected, so the server is no longer the only place a booking can be created. Offline design: the tablet keeps a local copy of today\'s classes and roster, synced every few minutes while online, and records check-ins and walk-ins in a local outbox with a client-generated id. On reconnect it replays the outbox; the server applies each item idempotently by its id, so a retried sync never double-books. Check-ins are easy because they never conflict. Walk-ins are the new risk: an offline tablet can sell the last spot that a member just booked online, so the class is oversold. I would contain it with a per-tablet offline allowance: while offline the tablet may add at most two walk-ins per class, the studio accepts being two over as a business rule, and the sync reports any overbooking to staff instead of silently cancelling someone. I would ask the interviewer whether two over is acceptable, because that is a business decision, not a technical one. For the remaining 20 minutes I would spend 8 on the sync protocol and idempotency, 5 on the 6:00 burst we planned to cover, and keep the last 5 for wrap-up, dropping reminders entirely.',
    rubric: [
      { id: 'mid-unchanged', label: 'Mid bar: says explicitly which decisions do not change (online booking path, conditional update, waitlist).' },
      { id: 'mid-outbox', label: 'Mid bar: describes a local outbox with client ids and idempotent replay on reconnect.' },
      { id: 'mid-replan', label: 'Mid bar: re-plans the remaining minutes and says what gets dropped.' },
      { id: 'senior-names-conflict', label: 'Senior bar: names the new failure (offline walk-ins overselling a class that filled online) without being asked.' },
      { id: 'senior-bounded-risk', label: 'Senior bar: contains the risk with a bounded rule (an offline allowance or reservation) and surfaces it as a business decision for the interviewer.' },
      { id: 'senior-traced', label: 'Senior bar: traces the change to the specific assumption it broke (every write reaches the server) rather than restarting the design.' },
    ],
    hints: ['Which assumption broke, and which decisions rested on it?', 'Offline writes can conflict; how many conflicts can you tolerate?'],
    explanation: 'This is the twist test: a senior answer changes only what depended on the broken assumption, names the risk the new constraint creates, bounds it, and keeps the clock under control. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items.',
    skills: ['senior-signals', 'system-design'],
  }),
]);

// ---------- Lesson 2: redirects and pushback ----------

function replan(agenda, total, elapsed, redirect) {
  const budget = total - elapsed;
  let rest = agenda.filter((a) => !redirect || a.section !== redirect.section).map((a, i) => ({ ...a, i }));
  const pinned = rest.filter((r) => r.priority === 0).reduce((s, r) => s + r.minutes, 0);
  const head = redirect ? [{ section: redirect.section, minutes: Math.min(redirect.minutes, Math.max(0, budget - pinned)) }] : [];
  const used = () => head.reduce((s, x) => s + x.minutes, 0) + rest.reduce((s, x) => s + x.minutes, 0);
  const dropped = [];
  while (used() > budget) {
    const droppable = rest.filter((r) => r.priority > 0);
    if (!droppable.length) break;
    let victim = droppable[0];
    for (const r of droppable) if (r.priority > victim.priority || (r.priority === victim.priority && r.i > victim.i)) victim = r;
    dropped.push(victim.section);
    rest = rest.filter((r) => r !== victim);
  }
  const plan = [...head, ...rest.map((r) => ({ section: r.section, minutes: r.minutes }))];
  return { plan, dropped, spare: budget - used() };
}

function pushbackResponse(decision, pushback) {
  const ids = new Set(decision.reasons.map((r) => r.id));
  const kept = decision.reasons.filter((r) => !pushback.invalidates.includes(r.id));
  const dropped = decision.reasons.filter((r) => pushback.invalidates.includes(r.id)).map((r) => r.id);
  const unmatched = pushback.invalidates.filter((id) => !ids.has(id));
  const support = kept.reduce((s, r) => s + r.weight, 0) + pushback.adds.filter((a) => a.favors === 'choice').reduce((s, a) => s + a.weight, 0);
  const against = pushback.adds.filter((a) => a.favors === 'alternative').reduce((s, a) => s + a.weight, 0);
  let stance = 'defend';
  if (support === 0 || against > support) stance = 'concede';
  else if (against > 0 && against * 2 >= support) stance = 'refine';
  return { stance, support, against, kept: kept.map((r) => r.id), dropped, unmatched };
}

const AGENDA = [
  { section: 'api', minutes: 5, priority: 3 },
  { section: 'data-model', minutes: 6, priority: 2 },
  { section: 'high-level', minutes: 8, priority: 1 },
  { section: 'deep-dive', minutes: 10, priority: 1 },
  { section: 'scaling', minutes: 5, priority: 3 },
  { section: 'wrap-up', minutes: 4, priority: 0 },
];

const pushback = lesson('redirects-pushback', 'Interruptions, redirects, and pushback', `
## The round will not follow your plan

Interviewers interrupt on purpose. "Skip that." "What if I told you traffic is 100x?" "I'm not convinced you need the queue." Each one tests something different, and none of them is a sign the round is going badly.

- **"Skip that"** tests whether you can let go. Say what you are skipping in one sentence, note anything that depends on it, and move.
- **"What if it's 100x?"** tests whether your design is built from numbers. Recompute the number, find the first component that breaks, and change that. Do not redesign everything.
- **"I'm not convinced"** tests how you handle disagreement. Neither caving nor digging in scores well. Restate the concern, weigh it against your reasons, then **disagree-and-decide**: keep, refine, or concede, with the reason.
- **"You have 10 minutes"** tests prioritization. Re-budget out loud and drop the lowest-value section, not the wrap-up.

| moment | a mid answer | a senior answer |
|---|---|---|
| "skip that" | skips it silently, or argues | "Skipping the API; the only thing that depends on it is pagination, I'll assume cursors" |
| "100x" | adds boxes everywhere | "That's 20k writes/s; the primary breaks first, so I'd partition orders by tenant" |
| "not convinced" | caves, or repeats the claim louder | weighs the new fact, then keeps, refines, or concedes with a reason |
| being wrong | over-apologizes, or hides it | two sentences: what was wrong, what changes, and the re-plan |

### Worked example: re-budgeting after a redirect

At minute 12 the interviewer says "Spend 15 minutes on the deep dive." The plan no longer fits.

\`\`\`js
const budget = 45 - 12;                           // 33 minutes left
const head = [{ section: 'deep-dive', minutes: 15 }]; // the redirect goes first
// remaining: api 5 (p3), data-model 6 (p2), high-level 8 (p1), scaling 5 (p3), wrap-up 4 (p0, pinned) = 28
// 15 + 28 = 43 > 33: drop the lowest priority, latest first: scaling (p3), then api (p3)
// 15 + 18 = 33: fits
\`\`\`

Line by line: the budget is what is left on the clock, not the original 45. The redirect goes first and is never dropped, because the interviewer asked for it. Then the lowest-priority sections go, latest first among ties, until the plan fits. The wrap-up is pinned (priority 0), so it is never dropped. Saying this out loud ("I'll skip scaling and the API sketch to give the deep dive 15 minutes") is the evidence.

### Common mistakes

- Treating pushback as an attack. It is usually an invitation to show your reasoning.
- Conceding instantly to seem agreeable. If your reasons still hold, say so politely.
- Dropping the wrap-up to make room, which removes bottlenecks and failure modes from the notes.
- Hiding a mistake. A clean two-sentence correction is often a positive signal.
`, [
  quiz({
    slug: 'quiz-skip-that',
    prompt: 'You are about to sketch the API. Interviewer: "Skip that, I trust you can do the API. Go to the data model." What is the best response?',
    options: [
      'Say what you are skipping, note any assumption it implies, and move to the data model',
      'Insist on finishing the API first, because the framework you practiced puts it before the data model',
      'Move on silently without acknowledging the change',
      'Ask whether skipping the API will hurt your score',
    ],
    answer: 0,
    hints: ['Acknowledge, carry forward what matters, move.'],
    explanation: 'A one-sentence acknowledgment ("skipping the API; I\'ll assume cursor pagination for lists") keeps the notes coherent and shows you know what depended on the skipped part. Arguing wastes the interviewer\'s time, and silence loses the assumption.',
  }),
  quiz({
    slug: 'quiz-what-if-100x',
    prompt: 'Interviewer: "What if I told you traffic is 100x what you assumed?" Which response shows the most judgment?',
    options: [
      'Recompute the peak number, name the first component that breaks, and change that',
      'Redraw the whole design with microservices, sharding and multiple regions from the start',
      'Say the current design will scale because it uses the cloud',
      'Ask to restart the interview with the new number',
    ],
    answer: 0,
    hints: ['A design built from numbers can be re-checked with numbers.'],
    explanation: 'The 100x question checks whether your design rests on numbers. Recomputing and fixing the first bottleneck shows that it does, and keeps the change proportional. A full redesign suggests the original choices had no basis.',
    skills: ['capacity-estimation'],
  }),
  quiz({
    slug: 'quiz-which-senior-pushback',
    difficulty: 2,
    title: 'Which answer is senior?',
    prompt: 'Interviewer: "I\'m not convinced you need the queue before the email provider." Which answer is the senior one?',
    options: [
      'Fair: at 50/s a direct call works. I keep it for the provider\'s 30 s outages; if in-process retries cover those, I\'d drop it.',
      'The queue is necessary. Every production system I have built has had one, so I am confident it belongs here.',
      'Then I would add a saga orchestrator, a dead-letter region, replay tooling and a second provider so email can never fail at all.',
      'You are right, I will remove the queue. I was not sure about it anyway, so a direct call is probably fine.',
    ],
    answer: 0,
    hints: ['Restate, weigh against a specific reason, decide with a condition.'],
    explanation: 'The senior answer concedes the part of the challenge that is true, keeps the queue for one specific reason (provider outages), and states what would change the decision. The confident answer is defensive, the orchestrator answer over-builds, and the instant concession gives up a reason that may still hold.',
    skills: ['senior-signals', 'architecture-decisions'],
  }),
  flashcard({
    slug: 'card-disagree-decide',
    front: 'What are the three steps of a good response to pushback?',
    back: 'Restate the concern (show you heard it), weigh it against your specific reasons, then decide out loud: keep, refine, or concede, with the condition that would change your mind.',
    explanation: 'The decision is the point. A response that only restates and weighs, without deciding, leaves the interviewer to drive.',
  }),
  stepsEx({
    slug: 'worked-queue-pushback',
    title: 'A pushback exchange: "do you even need a queue?"',
    prompt: 'Your notification design has API, queue, worker, provider. Interviewer: "Do you even need a queue? Seems like extra complexity." Follow the exchange and predict each move.',
    steps: [
      { text: 'Restate: "So the concern is operating a queue for a path that could be one HTTP call." The reasons on the board for the queue: *provider is slow (p99 2 s)*, *provider has outages of up to a minute*, *signup spikes of 900/s against a 100/s provider limit*.',
        question: 'Interviewer: "Assume the provider is fast and never down." Which reasons are left?', options: ['Only the spike against the provider limit', 'All three reasons still stand, so nothing changes', 'No reasons are left'], answer: 0 },
      { text: 'Two of three reasons are gone. The remaining one, 900/s spikes against a 100/s limit, still needs something to buffer and pace sends.',
        question: 'What stance fits now?', options: ['Refine: keep a buffer, but it can be simpler', 'Defend: the queue stays exactly as drawn, with all its parts', 'Concede: remove all buffering'], answer: 0 },
      { text: '"Then I would refine it: a simple jobs table drained by one paced worker covers the spikes, so we do not need a separate broker. If spikes stay under the provider limit, I would drop the buffer and call directly."',
        question: 'What makes this a senior response rather than a compromise?', options: ['It weighs each reason, decides, and names a switch condition', 'It avoids disagreeing with the interviewer, which keeps the session friendly', 'It keeps every component on the board'], answer: 0 },
      { text: 'The candidate neither caved nor dug in. They let the new facts remove reasons, kept the design proportional to the reason that survived, and said what would remove even that. **Senior extension:** "And the jobs table gives us an audit of what was sent, which support will want" adds a reason the interviewer had not considered, without becoming defensive.' },
    ],
    hints: ['Pushback changes the facts; re-weigh your reasons against the new facts.'],
    explanation: 'Weighing each stated reason against the pushback turns a debate into a calculation. The same move appears in this lesson\'s `pushbackResponse` challenge as a toy weighted model.',
    skills: ['architecture-decisions'],
    reviewOf: ref(M, 'redirects-pushback', 'pushback-response'),
  }),
  stepsEx({
    slug: 'worked-recover-wrong',
    title: 'You were wrong: recover in two sentences',
    prompt: 'At minute 30 you realize your design reads the user\'s balance from a replica right after they pay, so they can see the old balance. The interviewer has not noticed. Follow the recovery.',
    steps: [
      { text: 'Option A: say nothing and hope. Option B: stop and apologize at length. Option C: correct it in two sentences.',
        question: 'Which option is strongest?', options: ['Correct it briefly and move on', 'Say nothing; it may not be noticed', 'Apologize at length so they know you care'], answer: 0 },
      { text: '"One correction: reading the balance from a replica right after a payment can show the old balance. I\'ll read it from the primary for 10 seconds after a write, keyed by a session flag." That is the whole correction.',
        question: 'What should come right after the correction?', options: ['A one-line re-plan for the remaining time', 'A second apology', 'A request for the interviewer to confirm it is fine'], answer: 0 },
      { text: '"That costs about a minute; I\'ll still cover the ledger deep dive and leave five minutes for wrap-up." The clock is managed and the notes now record *self-corrected a read-your-writes bug*.',
        question: 'How does a volunteered correction usually read in the notes?', options: ['As a positive signal of ownership and depth', 'As proof the candidate is weak at the fundamentals', 'It is not recorded'], answer: 0 },
      { text: 'Catching your own bug shows exactly the judgment the round is looking for. The pattern is fixed: **what was wrong, what changes, re-plan**, in two or three sentences, then back to the design.' },
    ],
    hints: ['What was wrong, what changes, re-plan.'],
    explanation: 'Interviewers know designs contain mistakes. What they score is whether you notice and fix them cleanly. A short correction plus a re-plan is evidence of depth and composure; silence risks the interviewer finding it first.',
    skills: ['consistency'],
  }),
  spotEx({
    slug: 'spot-replan-drop',
    title: 'The wrap-up keeps getting cut',
    prompt: 'After a redirect, `replan` drops the high-level design and the deep dive (priority 1) and keeps the API sketch and scaling notes (priority 3). Priority 1 means most important. Click the buggy line.',
    code: code`
      function pickVictim(rest) {
        let victim = rest[0];
        for (const r of rest) {
          if (r.priority < victim.priority) victim = r;
          else if (r.priority === victim.priority && r.i > victim.i) victim = r;
        }
        return victim;
      }`,
    bugLines: [4],
    hints: ['Which priority number should be dropped first?'],
    explanation: 'Line 4 picks the *smallest* priority number as the victim, which is the most important section. It must be `r.priority > victim.priority`, so the least important section goes first. The tie rule on line 5 is fine: among equals, drop the latest.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-redirect-response',
    title: 'Interviewer move to strong response',
    prompt: 'Match each interviewer move with the strongest response shape.',
    pairs: [
      ['"Skip that."', 'Name what you skip and what it implied, then move'],
      ['"What if it is 100x?"', 'Recompute and fix the first component that breaks'],
      ['"I\'m not convinced."', 'Restate, weigh your reasons, keep or refine or concede'],
      ['"We have 10 minutes."', 'Re-budget out loud, protect the wrap-up'],
      ['"Are you sure that is right?"', 'Re-check the claim; correct it in two sentences if wrong'],
    ],
    hints: ['Each move tests one habit.'],
    explanation: 'Every interruption has a strong default shape. Practicing these shapes makes interruptions feel like part of the plan rather than a derailment.',
  }),
  fnEx({
    slug: 'replan',
    title: 'Re-budget after a redirect',
    prompt:
      'Export `replan(agenda, total, elapsed, redirect)`. `agenda` is the remaining plan `[{ section, minutes, priority }]`: priority 1 is most important, larger numbers matter less, and priority `0` means **pinned** (never dropped; use it for the wrap-up). `redirect` is `{ section, minutes }` or `null`.\n\n' +
      '- `budget = total - elapsed`.\n' +
      '- The redirect goes first and is never dropped; if its section is also in the agenda, remove it from the agenda. Its minutes are cut, if needed, to `budget - pinnedMinutes` (never below 0), where `pinnedMinutes` is the total of the remaining priority-0 sections.\n' +
      '- While the plan is over budget and some non-pinned section remains, drop the non-pinned agenda section with the **largest** priority number; among ties drop the one **latest** in the agenda.\n\n' +
      'Return `{ plan, dropped, spare }`: `plan` as `[{ section, minutes }]` (redirect first, then the kept agenda in order), `dropped` in the order dropped, and `spare = budget - minutes used`.',
    fn: 'replan',
    cases: casesFrom(replan, [
      [AGENDA, 45, 12, { section: 'deep-dive', minutes: 15 }],
      [AGENDA, 45, 10, null],
      [AGENDA, 45, 35, { section: 'failure', minutes: 6 }],
      [AGENDA, 45, 38, { section: 'deep-dive', minutes: 10 }],
    ]),
    starter: S('replan(agenda, total, elapsed, redirect)'),
    solution: join(exp(replan)),
    hints: ['Work out the budget from the clock, not from the original plan.', 'Remember each section\'s agenda index so ties can drop the latest one.'],
    explanation: 'Dropping by priority, latest first, mirrors what you should say out loud: "I\'ll skip scaling and the API sketch." In the third case only 10 minutes remain, so after the 6-minute failure redirect just the pinned wrap-up survives; the last case shows a redirect larger than the clock being cut so the wrap-up still fits.',
  }),
  codeEx({
    slug: 'pushback-response',
    title: 'Challenge: keep, refine, or concede?',
    difficulty: 3,
    prompt:
      'Export `pushbackResponse(decision, pushback)`, a **toy weighted model** of weighing pushback (real conversations are not arithmetic, but the habit of re-weighing each reason is the point).\n\n' +
      '- `decision` is `{ choice, reasons: [{ id, weight }] }`: the reasons you gave for your choice.\n' +
      '- `pushback` is `{ invalidates, adds }`: reason ids the interviewer\'s new fact removes, and new considerations `[{ id, favors, weight }]` where `favors` is `\'choice\'` or `\'alternative\'`.\n\n' +
      '`support` is the total weight of reasons not invalidated plus `adds` favoring the choice; `against` is the total weight of `adds` favoring the alternative. The `stance` is:\n\n' +
      '- `\'concede\'` when `support` is 0 or `against > support`;\n' +
      '- otherwise `\'refine\'` when `against > 0` and `against * 2 >= support`;\n' +
      '- otherwise `\'defend\'`.\n\n' +
      'Return `{ stance, support, against, kept, dropped, unmatched }`: kept and dropped reason ids (in reason order), and `unmatched` invalidated ids that match none of your reasons (in given order), which tells you to ask what the interviewer means.',
    starter: S('pushbackResponse(decision, pushback)'),
    solution: join(exp(pushbackResponse)),
    tests: [
      t('the queue exchange refines', `${has('pushbackResponse')}
        const decision = { choice: 'queue', reasons: [{ id: 'slow-provider', weight: 2 }, { id: 'outages', weight: 3 }, { id: 'spikes', weight: 3 }] };
        const r = mod.pushbackResponse(decision, { invalidates: ['slow-provider', 'outages'], adds: [{ id: 'ops-cost', favors: 'alternative', weight: 2 }] });
        assert.deepStrictEqual(r, { stance: 'refine', support: 3, against: 2, kept: ['spikes'], dropped: ['slow-provider', 'outages'], unmatched: [] });`),
      t('defend when the reasons survive', `${has('pushbackResponse')}
        const decision = { choice: 'postgres', reasons: [{ id: 'transactions', weight: 5 }, { id: 'reporting', weight: 2 }] };
        const r = mod.pushbackResponse(decision, { invalidates: ['write-scale'], adds: [{ id: 'team-knows-it', favors: 'choice', weight: 1 }, { id: 'horizontal-writes', favors: 'alternative', weight: 3 }] });
        assert.deepStrictEqual(r, { stance: 'defend', support: 8, against: 3, kept: ['transactions', 'reporting'], dropped: [], unmatched: ['write-scale'] });`),
      t('concede when nothing supports the choice', `${has('pushbackResponse')}
        const decision = { choice: 'cache', reasons: [{ id: 'read-heavy', weight: 4 }] };
        const r = mod.pushbackResponse(decision, { invalidates: ['read-heavy'], adds: [] });
        assert.equal(r.stance, 'concede');
        assert.equal(r.support, 0);
        assert.deepStrictEqual(r.dropped, ['read-heavy']);`),
      t('concede when the alternative outweighs', `${has('pushbackResponse')}
        const decision = { choice: 'microservices', reasons: [{ id: 'team-autonomy', weight: 2 }] };
        const r = mod.pushbackResponse(decision, { invalidates: [], adds: [{ id: 'one-team', favors: 'alternative', weight: 3 }] });
        assert.deepStrictEqual([r.stance, r.support, r.against], ['concede', 2, 3]);`),
      t('exactly half still refines', `${has('pushbackResponse')}
        const decision = { choice: 'x', reasons: [{ id: 'a', weight: 4 }] };
        assert.equal(mod.pushbackResponse(decision, { invalidates: [], adds: [{ id: 'b', favors: 'alternative', weight: 2 }] }).stance, 'refine');
        assert.equal(mod.pushbackResponse(decision, { invalidates: [], adds: [{ id: 'b', favors: 'alternative', weight: 1 }] }).stance, 'defend');`),
      t('edge: a tie refines, it does not concede', `${has('pushbackResponse')}
        const decision = { choice: 'queue', reasons: [{ id: 'spikes', weight: 2 }, { id: 'outages', weight: 3 }] };
        const r = mod.pushbackResponse(decision, { invalidates: ['outages'], adds: [{ id: 'retries-cheap', favors: 'choice', weight: 1 }, { id: 'ops-cost', favors: 'alternative', weight: 3 }] });
        assert.deepStrictEqual([r.stance, r.support, r.against], ['refine', 3, 3], 'against equal to support is not "against > support"');`),
    ],
    hints: ['Split the reasons into kept and dropped first.', 'Sum `adds` separately by which side they favor.', 'Check concede first, then refine, then default to defend.'],
    explanation: 'The model encodes the habit interviewers listen for: pushback changes the facts, so you re-weigh each reason instead of reacting to tone. The `unmatched` output matters in practice too: if a challenge hits none of your stated reasons, the right move is to ask what the interviewer means before conceding anything.',
    skills: ['architecture-decisions'],
  }),
  writtenEx({
    slug: 'written-respond-pushback',
    title: 'Mock answer: respond to pushback',
    difficulty: 2,
    prompt: 'You proposed Postgres for an e-commerce order system. Interviewer: **"I\'m not convinced. A document database would let us store each order as one document and scale writes horizontally. Why not that?"** Write your spoken response (5 to 8 sentences) using restate, weigh, decide.',
    starter: 'Restate:\n\nWeigh:\n\nDecide (and what would change my mind):\n',
    solution:
      'Restate: the suggestion is to store each order as one document so reads are a single fetch and writes scale out. Weigh: one-document orders are a real benefit for the order page, and I would happily store line items as JSON inside the order row for the same reason. But my reasons for Postgres were inventory and payments: placing an order decrements stock and records a payment in one transaction, and finance needs reports across orders by day and product. Our estimate was about 300 orders a second at peak, well within one primary. Decide: I would keep Postgres and store line items as a JSONB column, so we get the single-fetch read without giving up the transaction. If order writes ever passed what one primary can take, around 10k a second, I would partition orders by customer before switching stores, because the reporting needs would still be there.',
    rubric: [
      { id: 'mid-restate', label: 'Mid bar: restates the interviewer\'s suggestion fairly, including its real benefit.' },
      { id: 'mid-reasons', label: 'Mid bar: weighs the suggestion against specific reasons (transactional inventory and payment, cross-order reporting).' },
      { id: 'mid-decides', label: 'Mid bar: makes a clear decision instead of leaving it open.' },
      { id: 'senior-absorbs-benefit', label: 'Senior bar: adopts the good part of the pushback (line items as JSON) inside the chosen design.' },
      { id: 'senior-switch-number', label: 'Senior bar: gives a numeric switch condition and the first step it would trigger (partitioning before changing stores).' },
    ],
    hints: ['Concede what is true, keep what still holds, and say what would change your mind.'],
    explanation: 'Absorbing the true part of a challenge is the strongest response: it shows you heard it and makes the final decision more robust. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items.',
    skills: ['architecture-decisions'],
    reviewOf: ref(M, 'redirects-pushback', 'written-wrong-recover'),
  }),
  writtenEx({
    slug: 'written-wrong-recover',
    title: 'Senior follow-up: you were wrong, recover and re-plan',
    difficulty: 3,
    prompt: 'Minute 28 of a "design a coupon system" round. You said redemption limits are enforced by reading the remaining count from a cache and decrementing it in the database. Interviewer: **"Two thousand people redeem the same 1,000-use code in the first second. Walk me through what happens."** You realize your design oversells. Write your response (6 to 10 sentences): the correction in two sentences, the fixed mechanism, how you would show it is correct, and the re-plan for the remaining 17 minutes.',
    starter: 'Correction (two sentences):\n\nFixed mechanism:\n\nHow I would show it is correct:\n\nRe-plan:\n',
    solution:
      'Correction: you are right, that oversells, because many requests read "remaining 1" from the cache before any decrement lands, so the check and the write are separate steps. I will move the check into the write itself. Fixed mechanism: one conditional update, `UPDATE coupons SET used = used + 1 WHERE code = ? AND used < max_uses`, and the redemption succeeds only if exactly one row changed; a unique index on (code, customer_id) in the redemptions table enforces once per customer in the same transaction. The cache only answers "is this code probably still live" for the landing page and never decides a redemption. At 2,000 attempts in a second on one row, the row lock serializes them, which is fine for one code; if a single code needed more, I would pre-split the 1,000 uses into 10 buckets of 100 and decrement a random bucket. How I would show it is correct: a concurrency test that fires 2,000 parallel redemptions at a 1,000-use code and asserts exactly 1,000 successes and a final count of 1,000, plus a nightly check that used equals the redemption row count. Re-plan: that took about 3 minutes; I will spend 8 on stacking rules and evaluation order, which we have not covered, and keep the last 5 for wrap-up, dropping the analytics section.',
    rubric: [
      { id: 'mid-brief-correction', label: 'Mid bar: corrects the mistake in about two sentences, naming why it oversells (check and write are separate).' },
      { id: 'mid-atomic', label: 'Mid bar: replaces it with an atomic conditional update and checks the affected row count.' },
      { id: 'mid-replan', label: 'Mid bar: re-plans the remaining minutes and names what is dropped.' },
      { id: 'senior-hot-row', label: 'Senior bar: addresses contention on the single coupon row and offers a bounded refinement (bucketed counters) only if needed.' },
      { id: 'senior-proof', label: 'Senior bar: says how correctness would be shown (a concurrency test with exact expected counts, an invariant check).' },
      { id: 'senior-composure', label: 'Senior bar: keeps the tone matter-of-fact: no long apology, no defensiveness, straight back to the design.' },
    ],
    hints: ['What was wrong, what changes, how you know, re-plan.'],
    explanation: 'Recovering cleanly from your own mistake is one of the most senior things you can do in a round, because it shows ownership and depth at once. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Course 54\'s flash-sale lesson drills the same oversell race for seats.',
    skills: ['senior-signals', 'consistency'],
  }),
]);

export default module_(M, 'Driving the Round', [scoping, pushback]);
