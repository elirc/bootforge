import { lesson, module_, codeEx, fnEx, quiz, writtenEx, flashcard, fillEx, matchEx, stepsEx } from '../_lib.mjs';
import { t, has, ref, S, exp, join, casesFrom } from './_dl.mjs';

const M = 'tech-leadership';

// ---------- Lesson 1: presenting alternatives and design docs (no code by design) ----------

const designDocs = lesson('design-docs-out-loud', 'Presenting alternatives and design docs in the interview', `
## Options are evidence; a recommendation is the point

Technical-leadership questions come up mostly in **senior loops**. Mid candidates should still know the shape, but can prioritize the earlier modules. Two forms are common:

- **Inside a design round**: "What are the options here?" The interviewer wants to see that your choice was a choice.
- **As a leadership question**: "Walk me through a design doc you wrote" or "How did you get your proposal accepted?"

Both reward the same structure. Name the **criteria first** (the two or three things that actually decide this), then **two or three real options**, each described fairly enough that its own advocate would agree. Compare them on the criteria, **recommend** one, and state what would make you **revisit** it. Writing this down as a durable decision record, with alternatives, consequences, and revisit triggers, is course 56's architecture-decision-records module; this lesson is about saying it out loud under time pressure.

A spoken design doc follows the written one: problem, goals and non-goals, proposal, alternatives, risks, rollout, open questions. In an interview you have about three minutes for it, so each section is one or two sentences.

| move | a mid answer | a senior answer |
|---|---|---|
| options | jumps to one option, or lists six | criteria first, then two or three fair options |
| fairness | the losing option is a strawman | each option's real strength is stated |
| recommendation | "any of these works" | a clear pick tied to the criteria |
| reversibility | not mentioned | says whether the choice is easy to undo, and what would trigger revisiting it |
| doc walkthrough | reads the whole doc in order | problem and decision in 30 seconds, then the risky parts |

### Worked example: alternatives, out loud

\`\`\`text
Criteria:  updates are server-to-client only; up to 2k viewers per board; must pass corporate proxies
Option A:  polling every 5 s        simple, cacheable; wasteful, up to 5 s stale
Option B:  server-sent events       one-way push over HTTP; proxies mostly fine; no client-to-server channel
Option C:  WebSockets               two-way, lowest latency; more infra, some proxies break it
Pick:      B, because updates are one-way and it passes proxies
Revisit:   if we add live cursors or chat (two-way), move to C
\`\`\`

Line by line: the criteria come first, because they are what make the comparison checkable. Each option gets one real strength and one real cost, including the losing ones; polling's cacheability is genuine. The pick names the criterion that decided it. The revisit line turns the decision into something with a known expiry, which is the strongest signal of all: you know where your choice stops being right.

### Common mistakes

- Listing options without criteria, so the comparison has nothing to stand on.
- A strawman alternative ("or we could use a spreadsheet"), which reads as a decision made before the analysis.
- Refusing to recommend. "It depends" is fine only if it is followed by "and here, it is B".
- Narrating a design doc top to bottom instead of leading with the problem and the decision.
`, [
  quiz({
    slug: 'quiz-options-shape',
    prompt: 'Interviewer: "What are the options for storing uploaded files?" What is the strongest shape for your answer?',
    options: [
      'Two or three real options compared on the criteria, then a pick',
      'Every storage technology you know, so nothing at all is missed later',
      'Only the option you prefer, explained in depth',
      'A question back: which option does the team usually use for this?',
    ],
    answer: 0,
    hints: ['Criteria, a few fair options, then a decision.'],
    explanation: 'A short, fair comparison on stated criteria shows the choice was deliberate. Listing everything shows breadth but no judgment, a single option shows no decision, and deferring hands the driving back.',
  }),
  quiz({
    slug: 'quiz-strawman',
    prompt: 'Which "alternatives considered" line is a strawman?',
    options: [
      '"We could store files on the app server\'s local disk, but that is obviously terrible."',
      '"A managed object store is cheap and durable; the cost is an extra hop for small files."',
      '"Storing small files as database blobs keeps one system; the cost is backup size and DB load."',
      '"A CDN in front of object storage cuts egress latency; the cost is cache invalidation on overwrite."',
    ],
    answer: 0,
    hints: ['Which option is described without any real strength?'],
    explanation: 'A strawman is an option described so badly that nobody would choose it, which signals the decision was made before the comparison. Local disk does have real strengths (zero latency, no new system), and a fair description would say so before explaining why it fails with several app servers.',
  }),
  quiz({
    slug: 'quiz-which-senior-options',
    difficulty: 2,
    title: 'Which answer is senior?',
    prompt: 'Interviewer: "How would the task board get live updates?" Which answer is the senior one?',
    options: [
      'One-way updates, 2k viewers a board, proxies matter: SSE beats polling and sockets. Revisit for live cursors.',
      'WebSockets, because they are real-time and the modern standard for live updates in web apps like this one.',
      'WebSockets through a global pub/sub mesh with CRDT sync at the edge and presence, so any future live feature just works.',
      'Polling, SSE, or WebSockets would all work fine here. It mostly depends on what the team is comfortable with.',
    ],
    answer: 0,
    hints: ['Criteria, a pick tied to them, and a revisit trigger.'],
    explanation: 'The senior answer names the criteria that decide the question, picks the option they favor, and states when the decision would change. The WebSockets answer has no reasoning, the global mesh over-builds for features nobody asked for, and the last answer lists options without deciding.',
    skills: ['senior-signals', 'architecture-decisions'],
  }),
  stepsEx({
    slug: 'worked-options-out-loud',
    title: 'Presenting options for thumbnail generation',
    prompt: 'Interviewer: "Users upload images and we show thumbnails. How should thumbnails get made?" Follow a candidate presenting the options, and predict each move.',
    steps: [
      { text: 'Candidate: "Let me name what decides this first." Criteria: uploads peak at 50 a second; a thumbnail must appear within about 10 seconds; the team is small, so operating less is better.',
        question: 'Which set of options is a fair, useful comparison?', options: ['In the upload request; a background job queue; a managed image service', 'A background job only, since that is the best practice for images anyway', 'Every image library the candidate knows'], answer: 0 },
      { text: 'In the request: simplest, no new parts; but slow uploads and lost work if a server dies mid-resize. A job queue: fast uploads and retries; but a worker fleet to run. A managed service: no workers at all and any size on demand; but per-request cost and a vendor dependency.',
        question: 'Given a small team and 50 uploads a second, which pick is easiest to defend?', options: ['The managed service, with a stated cost check', 'In the request, because it is simplest to build and debug', 'Build all three and A/B test them'], answer: 0 },
      { text: '"I\'d pick the managed service: it meets the 10-second target and removes a worker fleet a small team would have to run. The cost is about a few hundred dollars a month at our volume, which I would confirm."',
        question: 'What should close the answer?', options: ['When the choice would be revisited, and whether it is easy to undo', 'A list of other vendors', 'An apology for not building the image pipeline in-house this quarter'], answer: 0 },
      { text: '"I\'d revisit if the bill passes the cost of one engineer-week a month, or if we need custom processing like face-aware cropping; then the job queue wins. It is easy to undo, because the original images stay in our bucket." Criteria, fair options, a pick, a cost, a trigger, and reversibility, in about 90 seconds.' },
    ],
    hints: ['Name the criteria before the options.'],
    explanation: 'Leading with criteria turns a list of technologies into a decision anyone can check. Each option got a real strength, the pick was tied to the team-size criterion, and the close named both a revisit trigger and why the decision is cheap to reverse.',
    skills: ['architecture-decisions'],
  }),
  stepsEx({
    slug: 'worked-doc-walkthrough',
    title: '"Walk me through a design doc you wrote"',
    prompt: 'The candidate wrote a design doc for moving invoice emails to background jobs. Follow a three-minute spoken walkthrough and predict each move.',
    steps: [
      { text: '**First 30 seconds: problem and decision.** "About 2% of invoice emails failed silently and finance found out weeks later. I proposed a jobs table with a worker and daily reconciliation, and it was accepted."',
        question: 'What should come next?', options: ['Goals and non-goals', 'The full table schema', 'Every meeting where the doc was discussed'], answer: 0 },
      { text: '**Goals and non-goals.** "Goals: no silent failures, alert within 15 minutes, no change to the email provider. Non-goal: a general workflow engine; this was one feature."',
        question: 'Which alternatives section survives the interviewer\'s scrutiny?', options: ['In-request retries and a hosted workflow service, each with its strength', 'None, because the proposal was obviously right and the team agreed with it', 'A long list of every queue product'], answer: 0 },
      { text: '**Alternatives.** "In-request retries were simplest but lost state on deploys. A hosted workflow service was robust but added a vendor for one feature." **Risks and rollout.** "The risk was duplicate sends after a crash, so jobs carry idempotency keys. We rolled out one customer segment at a time."',
        question: 'What should close a doc walkthrough?', options: ['Open questions at the time, and what happened afterwards', 'The doc\'s word count', 'A request for feedback on the doc\'s formatting and its diagrams'], answer: 0 },
      { text: '**Open questions and outcome.** "The open question was whether finance needed real-time status; they did not. Silent failures went under 0.1%." **Senior extension:** "The doc\'s biggest change in review was adding reconciliation, which a teammate suggested; it ended up being the most useful part" shows the candidate used review to improve the design, not just to get approval.' },
    ],
    hints: ['Problem and decision first, then only the sections an interviewer will probe.'],
    explanation: 'A spoken doc leads with the problem and the decision so the interviewer knows where the story is going, then covers goals, fair alternatives, risks, rollout, and outcome briefly. Crediting a reviewer\'s improvement is a strong leadership signal: it shows the doc was a tool for getting the design right.',
    skills: ['architecture-decisions'],
  }),
  matchEx({
    slug: 'match-doc-section',
    title: 'Doc section to the question it answers',
    prompt: 'Match each design-doc section with the question it answers for a reader.',
    pairs: [
      ['Problem', 'Why are we doing anything at all?'],
      ['Non-goals', 'What will this deliberately not do?'],
      ['Alternatives', 'What else was considered, and why not?'],
      ['Risks', 'What could go wrong, and how is it contained?'],
      ['Rollout', 'How does it reach users safely?'],
      ['Open questions', 'What is still undecided?'],
    ],
    hints: ['Each section exists to answer one reader question.'],
    explanation: 'Knowing which question each section answers lets you skip sections in a spoken walkthrough while still answering the questions the interviewer cares about.',
  }),
  matchEx({
    slug: 'match-criterion-option',
    title: 'Deciding criterion to live-update option',
    prompt: 'Match each deciding criterion with the live-update option it favors.',
    pairs: [
      ['Two-way, low-latency messages like chat or cursors', 'WebSockets'],
      ['One-way server updates over plain HTTP', 'Server-sent events'],
      ['Updates every few minutes are good enough', 'Periodic polling'],
      ['The user has closed the app', 'Mobile push notification'],
      ['Old proxies break long-lived connections', 'Long polling as a fallback'],
    ],
    hints: ['Direction, freshness, and whether the app is even open.'],
    explanation: 'Options become easy to choose between once the criterion is named. That is why stating criteria first makes your recommendation checkable instead of a matter of taste.',
  }),
  writtenEx({
    slug: 'written-present-alternatives',
    title: 'Mock answer: present the alternatives',
    difficulty: 2,
    prompt: 'Interviewer: **"Users want to export all their project data. How would you build export?"** Present the alternatives out loud (6 to 9 sentences): the criteria that decide it, two or three fair options with a real strength and cost each, your pick, and when you would revisit it.',
    starter: 'Criteria:\n\nOptions (strength / cost):\n\nPick:\n\nRevisit when:\n',
    solution:
      'The criteria that decide this: the largest projects have about 500k tasks, so exports can take minutes; the export must be a consistent snapshot; and it must not slow down the app for everyone else. Option one is a synchronous download endpoint that streams the data: simplest, with no new parts, but a large export holds a request open for minutes and fails on any timeout. Option two is an async export job: the user requests it, a worker reads in keyset-paginated batches from a replica as of one timestamp, writes a file to object storage, and emails a signed link; it handles any size and keeps load off the primary, at the cost of a job system and a few minutes\' delay. Option three is a nightly full export per workspace, always ready to download: instant for the user, but wasteful for workspaces that never export, and up to a day stale. I would pick the async job, because it is the only option that is consistent, bounded in load, and works at 500k tasks. I would revisit if exports became frequent for small projects, where a synchronous path for under 10k tasks would be a nicer experience, or if customers asked for continuous sync, which is a different feature. Course 32\'s admin-reporting case covers the export-job mechanics in depth.',
    rubric: [
      { id: 'mid-criteria-first', label: 'Mid bar: names the deciding criteria (size, consistency, load) before the options.' },
      { id: 'mid-fair-options', label: 'Mid bar: gives two or three options, each with a real strength and a real cost.' },
      { id: 'mid-clear-pick', label: 'Mid bar: makes a clear pick tied to the criteria.' },
      { id: 'senior-revisit', label: 'Senior bar: states a concrete revisit trigger, ideally with a number (for example a synchronous path under 10k tasks).' },
      { id: 'senior-mechanism', label: 'Senior bar: the chosen option includes the mechanism that meets the hardest criterion (snapshot read from a replica, signed link).' },
    ],
    hints: ['Criteria, options with strength and cost, pick, trigger.'],
    explanation: 'Presenting alternatives well is mostly discipline: criteria first, fair options, a decision, and a trigger. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items.',
    skills: ['architecture-decisions'],
    reviewOf: ref(M, 'design-docs-out-loud', 'written-competing-proposals'),
  }),
  writtenEx({
    slug: 'written-doc-out-loud',
    title: 'Mock answer: walk through a design doc in three minutes',
    difficulty: 2,
    prompt:
      'Interviewer: **"Walk me through a design doc you wrote."** Use a doc you actually wrote if you have one (this app cannot see it; assess the structure honestly), or use these notes:\n\n' +
      '*Problem: the public API had no rate limiting; one customer\'s script caused two outages. Proposal: per-API-key token buckets in Redis at the gateway, 429s with Retry-After. Alternatives: per-IP limits at the load balancer; a fixed daily quota. Risks: Redis outage blocks all traffic; limits set too low break good customers. Rollout: log-only mode for two weeks, then enforce for new keys, then all. Open question: should limits vary by plan?*\n\n' +
      'Write the spoken version (8 to 12 sentences).',
    starter: 'Problem and decision (first 30 seconds):\n\nGoals and non-goals:\n\nAlternatives:\n\nRisks:\n\nRollout:\n\nOpen questions and outcome:\n',
    solution:
      'The problem was that our public API had no rate limiting, and one customer\'s runaway script caused two outages in a month. I proposed per-API-key token buckets at the gateway, backed by Redis, returning 429 with a Retry-After header, and that is what we shipped. The goal was to protect the API from any single key while not breaking well-behaved customers; a non-goal was billing-grade usage metering, which is a separate system. We considered per-IP limits at the load balancer, which are free to run, but many customers share IPs behind NAT, so one customer would throttle another. A fixed daily quota was simple to explain, but it does nothing about a burst that takes us down in five minutes. The biggest risk was Redis itself: if the limiter\'s store is down, we could block all traffic, so the gateway fails open with a local in-memory limit as a backstop. The second risk was setting limits too low, which is why we rolled out in log-only mode for two weeks, compared would-be 429s against real customer traffic, and raised two limits before enforcing. Then we enforced for new keys, and a month later for all keys. The open question was whether limits should vary by plan; we decided yes, and that became the next quarter\'s work. Since then we have had no rate-related outages.',
    rubric: [
      { id: 'mid-problem-first', label: 'Mid bar: opens with the problem and the decision within the first two sentences.' },
      { id: 'mid-alternatives-fair', label: 'Mid bar: explains why each alternative lost with a real reason (shared IPs behind NAT, quotas do not stop bursts).' },
      { id: 'mid-rollout', label: 'Mid bar: describes a staged rollout (log-only, new keys, all keys).' },
      { id: 'senior-risk-mitigation', label: 'Senior bar: pairs each named risk with its mitigation (fail open with a local backstop; log-only calibration).' },
      { id: 'senior-evidence-loop', label: 'Senior bar: shows the rollout produced evidence that changed the plan (raising two limits before enforcing).' },
    ],
    hints: ['Lead with the problem and decision; spend the most time on risks and rollout.'],
    explanation: 'A spoken doc is judged on whether the interviewer can follow the decision and trust its risk handling. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Course 30\'s rate-limiter case covers the token-bucket mechanics themselves.',
    skills: ['rate-limiting'],
  }),
  writtenEx({
    slug: 'written-competing-proposals',
    title: 'Senior follow-up: present a competing proposal fairly',
    difficulty: 3,
    prompt:
      'Interviewer: **"Your team proposed keeping notifications inside the monolith with a jobs table. Another team proposed a separate notification service with its own queue, owned by them. Present both proposals as fairly as you can, then tell me what you recommended and how you got to agreement."**\n\n' +
      'Context to use: 6 product teams send notifications; the other team wants to own email, push, and SMS for everyone; the monolith deploys 10 times a day; notifications are about 3% of the monolith\'s code. Write the answer (8 to 12 sentences).',
    starter: 'Their proposal, at its strongest:\n\nOur proposal, at its strongest:\n\nThe criteria we agreed on:\n\nRecommendation:\n\nHow we reached agreement:\n',
    solution:
      'Their proposal, at its strongest: one team owning email, push, and SMS gives every product team the same delivery guarantees, preferences, and quiet hours, instead of six slightly different implementations, and a separate service lets that team deploy and scale delivery independently of the monolith. Our proposal, at its strongest: notifications are 3% of the code and change with product features, so keeping them in the monolith with a jobs table means one deploy, one database transaction for "create the comment and enqueue its notification", and no new service to operate. Before arguing, we agreed on criteria: who is accountable for delivery being correct, how often notification logic changes together with product code, and the operational cost of a new service. Measured against those, the strongest point of their proposal was ownership, and the strongest point of ours was transactional enqueue. My recommendation was a split: the other team owns a delivery service for the channel-specific part (provider integrations, retries, preferences, quiet hours), and product code keeps deciding *what* to notify, writing to an outbox in the monolith\'s transaction that the delivery service consumes. That kept the transactional guarantee and gave them clear ownership of delivery. We got agreement by writing a one-page comparison that each team reviewed for fairness before anyone saw a recommendation, then a 30-minute review where the only question was "which criterion matters most?". The other team\'s lead made the outbox suggestion more robust by adding per-tenant rate limits I had not thought of. If the split had failed, the fallback was ours, because it was the easier one to undo.',
    rubric: [
      { id: 'mid-their-strongest', label: 'Mid bar: states the other team\'s proposal at its strongest (consistent delivery guarantees, single ownership), not as a strawman.' },
      { id: 'mid-ours-strongest', label: 'Mid bar: states their own proposal\'s real strength (transactional enqueue, no new service) without overclaiming.' },
      { id: 'mid-recommendation', label: 'Mid bar: makes a clear recommendation.' },
      { id: 'senior-criteria-agreed', label: 'Senior bar: agrees on criteria with the other team before debating, and uses them to decide.' },
      { id: 'senior-synthesis', label: 'Senior bar: the recommendation combines the strongest parts of both (outbox in the monolith, delivery owned by the other team) rather than picking a winner by default.' },
      { id: 'senior-process', label: 'Senior bar: describes a concrete process for agreement (fairness review of the comparison, a short decision meeting) and credits the other side\'s improvement.' },
    ],
    hints: ['Could the other team read your description of their proposal and agree with it?', 'Agree on criteria before arguing about solutions.'],
    explanation: 'Presenting a competitor\'s proposal fairly, agreeing on criteria first, and synthesizing the best of both is the core of senior technical leadership. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Course 56 covers recording such a decision as an architecture decision record.',
    skills: ['senior-signals', 'service-boundaries'],
  }),
]);

// ---------- Lesson 2: influence and cross-team migrations ----------

function migrationBurndown(teams, weeks) {
  const remainingAt = (w) => teams.filter((x) => x.migratedWeek === null || x.migratedWeek > w).length;
  const remaining = [];
  for (let w = 1; w <= weeks; w++) remaining.push(remainingAt(w));
  const windowSize = Math.min(3, weeks);
  const startLeft = remainingAt(weeks - windowSize);
  const nowLeft = remainingAt(weeks);
  const drop = startLeft - nowLeft;
  const velocity = Math.round((drop / windowSize) * 100) / 100;
  let forecastWeek;
  if (nowLeft === 0) forecastWeek = teams.reduce((m, x) => Math.max(m, x.migratedWeek), 0);
  else if (drop === 0) forecastWeek = null;
  else forecastWeek = weeks + Math.ceil((nowLeft * windowSize) / drop);
  return { remaining, velocity, forecastWeek };
}

function exceptionPolicy(requests, rules) {
  const granted = new Set();
  const decisions = [];
  let extensionWeeks = 0;
  for (const r of requests) {
    let d;
    if (granted.has(r.team)) d = { decision: 'deny', weeks: 0, why: 'duplicate' };
    else if (!rules.allowedReasons.includes(r.reason)) d = { decision: 'deny', weeks: 0, why: 'reason-not-allowed' };
    else if (r.risk === 'high' && !r.compensatingControl) d = { decision: 'escalate', weeks: 0, why: 'needs-compensating-control' };
    else if (granted.size >= rules.maxOpen) d = { decision: 'escalate', weeks: 0, why: 'budget-exhausted' };
    else if (r.weeks > rules.maxWeeks) d = { decision: 'grant', weeks: rules.maxWeeks, why: 'capped' };
    else d = { decision: 'grant', weeks: r.weeks, why: 'ok' };
    if (d.decision === 'grant') {
      granted.add(r.team);
      extensionWeeks += d.weeks;
    }
    decisions.push({ team: r.team, ...d });
  }
  const summary = { grant: 0, deny: 0, escalate: 0 };
  for (const d of decisions) summary[d.decision] += 1;
  return { decisions, summary, extensionWeeks };
}

const AUTH_TEAMS = [
  { team: 'billing', migratedWeek: 1 },
  { team: 'search', migratedWeek: 2 },
  { team: 'web', migratedWeek: 2 },
  { team: 'mobile-api', migratedWeek: 3 },
  { team: 'admin', migratedWeek: 4 },
  { team: 'reports', migratedWeek: 5 },
  { team: 'growth', migratedWeek: 5 },
  { team: 'integrations', migratedWeek: 6 },
  { team: 'notifications', migratedWeek: null },
  { team: 'payments', migratedWeek: null },
  { team: 'data', migratedWeek: null },
  { team: 'support', migratedWeek: null },
  { team: 'infra', migratedWeek: null },
  { team: 'identity', migratedWeek: 7 },
];

const influence = lesson('influence-migrations', 'Disagreement, influence, and cross-team rollouts', `
## Leading without authority

Like the previous lesson, these questions mostly appear in **senior loops**; mid candidates can prioritize earlier modules. Two classics:

- **"Tell me about a time you disagreed with a design."** The interviewer wants a real technical disagreement, handled with evidence, resolved with a decision, and followed by commitment, even if you lost.
- **"How would you get 14 teams off the old auth library?"** The interviewer wants a migration *program*, not a code change: inventory, make it easy, make it visible, make it required, handle exceptions, finish the long tail.

Cross-team migrations stall in predictable places. The first half goes fast (eager teams), the middle slows (busy teams), and the last 10% can take as long as everything before it (teams with real blockers). Leaders plan for that shape: **codemods and office hours** to make migrating cheap, a **burndown dashboard** so progress is visible, a **deadline with brownouts** so it is required, and an **exception process** with a budget so the long tail is managed rather than ignored.

| move | a mid answer | a senior answer |
|---|---|---|
| disagreement | "I was right and they eventually agreed" | evidence, a decision, commitment, and what they learned |
| migration plan | "announce a deadline" | inventory, codemod, dashboard, deadline, exceptions |
| progress | "most teams are done" | remaining count, velocity, and a forecast date |
| exceptions | none, or everyone gets one | a policy: allowed reasons, a cap, compensating controls |

### Worked example: forecasting a migration

\`\`\`js
const remaining = [13, 11, 10, 9, 7, 6, 5];   // teams left at the end of weeks 1..7 (14 at the start)
const windowSize = 3;                          // recent velocity, not the fast early weeks
const drop = remaining[3] - remaining[6];      // 9 at end of week 4, 5 at end of week 7: 4 teams in 3 weeks
const velocity = drop / windowSize;            // about 1.33 teams a week
const forecastWeek = 7 + Math.ceil(5 / velocity); // 7 + 4 = week 11
\`\`\`

Line by line: \`remaining\` is the burndown. Using only the last three weeks matters: the early weeks were the eager teams, and averaging them in makes the forecast optimistic. Four teams in three weeks is about 1.33 a week, so five remaining teams need about four more weeks. The senior follow-through is to look at *which* five remain, because the long tail is usually blocked, not slow.

### Common mistakes

- A disagreement story with no disagreement in it, or one where the other person is a villain.
- "We set a deadline" as the whole migration plan.
- Forecasting from the average of all weeks, including the fast start.
- No exception process, so every team negotiates privately and the deadline quietly dies.
`, [
  quiz({
    slug: 'quiz-disagree-shape',
    prompt: 'Interviewer: "Tell me about a time you disagreed with a design." Which outline makes the strongest story?',
    options: [
      'A real disagreement, the evidence, the decision, your commitment, the outcome',
      'A time you were right about the design and the other engineer eventually admitted it in a design review',
      'A disagreement about code formatting in reviews that you resolved by simply giving in',
      'A story where your manager overruled everyone and you complied',
    ],
    answer: 0,
    hints: ['Evidence, decision, commitment, outcome.'],
    explanation: 'The question tests how you handle substantive conflict: whether you use evidence, can reach a decision, and commit to it even when it is not yours. Stories where you were simply right, or where the stakes were trivial, show none of that.',
  }),
  quiz({
    slug: 'quiz-migration-first-step',
    prompt: 'You must move 14 teams off a deprecated auth library. What should happen first?',
    options: [
      'Inventory every usage and make migrating cheap, for example with a codemod',
      'Announce a hard deadline to all 14 teams by email, with a weekly reminder until it passes',
      'Delete the old library so teams are forced to move',
      'Ask each of the 14 teams to estimate when they could migrate, then wait for them',
    ],
    answer: 0,
    hints: ['You cannot track or ease what you have not counted.'],
    explanation: 'An inventory tells you the real scope, and a codemod or guide lowers the cost for every team at once. Deadlines work much better once migrating is cheap, and deleting the library first turns a migration into an outage.',
    skills: ['legacy-migration'],
  }),
  quiz({
    slug: 'quiz-which-senior-disagree',
    difficulty: 2,
    title: 'Which answer is senior?',
    prompt: 'Interviewer: "Tell me about a time you disagreed with a design." Which answer is the senior one?',
    options: [
      'I doubted a new cache. A load test showed a 4% hit rate, so we tuned queries; at 10x I\'d back the cache.',
      'A teammate wanted a cache I thought was wrong. I argued until our manager agreed with me, and we dropped it.',
      'I pushed for a full rewrite of the service as event-sourced microservices so this kind of debate never returns.',
      'I disagreed about a cache, but I didn\'t want to cause friction, so I went along with it and it was fine.',
    ],
    answer: 0,
    hints: ['Look for evidence, a decision, and nuance about when the other side would be right.'],
    explanation: 'The senior answer resolves the disagreement with evidence, reaches a decision, and acknowledges when the other side\'s design would be right. Winning by escalation shows no evidence, the rewrite over-builds in response to a disagreement, and staying silent avoids the conflict entirely.',
    skills: ['senior-signals'],
  }),
  flashcard({
    slug: 'card-migration-levers',
    front: 'What are the four levers for driving a cross-team migration?',
    back: 'Make it easy (codemods, guides, office hours), make it visible (a burndown dashboard), make it required (a deadline, then brownouts), and manage the long tail (an exception process with a budget).',
    explanation: 'Each lever addresses a different reason teams do not migrate: cost, invisibility, low priority, and real blockers.',
    skills: ['legacy-migration'],
  }),
  stepsEx({
    slug: 'worked-disagreement-story',
    title: 'A disagreement story, built step by step',
    prompt: 'A candidate prepares their answer to "Tell me about a time you disagreed with a design." Follow how the story is built.',
    steps: [
      { text: '**The disagreement.** "A senior engineer proposed splitting our order service into three services. I thought it was premature: one team owned all three, and they always changed together."',
        question: 'What should the candidate say next?', options: ['How they tested their view with evidence', 'That the senior engineer was wrong from the start', 'That they escalated to the manager'], answer: 0 },
      { text: '**Evidence.** "I pulled six months of commits: 85% of changes touched at least two of the three proposed services. I shared that with him before the design review, not in it."',
        question: 'Why does sharing it before the review matter?', options: ['It gives him time to respond without being put on the spot', 'It guarantees that the candidate wins the argument in the review', 'Reviews do not allow data'], answer: 0 },
      { text: '**Decision.** "He pointed out that the payment part had different compliance needs, which I had not weighed. We agreed to extract only payments and keep the rest together."',
        question: 'What must the story include after the decision?', options: ['Commitment and the outcome, with numbers if possible', 'Who won the argument', 'A list of everyone who attended the meetings and their roles'], answer: 0 },
      { text: '**Commitment and outcome.** "I wrote the extraction plan for payments. A year later payments has its own audit scope, and the rest still deploys as one unit with no coordination issues." **Senior extension:** "What I learned is that my data answered the coupling question but not the compliance one; now I ask what *else* could justify a boundary before I argue against one."' },
    ],
    hints: ['Disagreement, evidence, decision, commitment, outcome, lesson.'],
    explanation: 'The story works because it has a real disagreement, evidence shared respectfully, a decision that improved on both starting positions, and commitment afterwards. The lesson at the end shows the candidate updated their judgment, which is the senior signal.',
    skills: ['service-boundaries'],
  }),
  stepsEx({
    slug: 'worked-burndown-forecast',
    title: 'Reading a migration burndown',
    prompt: 'Your auth-library migration dashboard shows teams remaining at the end of each week: 13, 11, 10, 9, 7, 6, 5 (14 at the start). Leadership asks when it will be done.',
    steps: [
      { text: 'Average velocity over all seven weeks: 14 to 5 is 9 teams in 7 weeks, about 1.29 a week.',
        question: 'Why is the all-weeks average a poor basis for the forecast?', options: ['The early weeks were the eager teams, so it is optimistic', 'Averages are always wrong for forecasts with fewer than ten weeks', 'It uses too few weeks'], answer: 0 },
      { text: 'Use the last three weeks instead: 9 to 5 is 4 teams in 3 weeks, about 1.33 a week. Five remain, so the naive forecast is week 11.',
        question: 'What should you check before telling leadership "week 11"?', options: ['Which five teams remain and whether they are blocked', 'Whether the dashboard can be shared with every team\'s manager', 'How many lines of code were changed'], answer: 0 },
      { text: 'The five are notifications, payments, data, support, and infra. Notifications, support, and infra have the codemod running and expect to finish within three weeks. Payments and data are blocked on a missing feature in the new library.',
        question: 'What is the senior answer to leadership?', options: ['A forecast with the blockers named and a plan for each', '"Week 11", stated confidently, with no caveats to slow things down', '"It depends on the teams"'], answer: 0 },
      { text: '"Most remaining teams finish by week 11. Payments and data are blocked on service-to-service token support, which we ship in week 9; they finish by week 12. If that slips, both get time-boxed exceptions with compensating controls." The forecast became a plan, with the long tail managed explicitly.' },
    ],
    hints: ['Recent velocity, then look at who is left.'],
    explanation: 'A forecast is only as good as its assumption that remaining teams behave like recent ones. Checking which teams remain, and why, turns a number into a plan, which is what leadership actually needs.',
    skills: ['legacy-migration'],
  }),
  fillEx({
    slug: 'fill-burndown',
    title: 'Recent velocity and a forecast',
    prompt: 'Complete the forecast using only the last three weeks of the burndown.',
    template: 'const drop = remaining[remaining.length - ___] - remaining[remaining.length - 1];\nconst velocity = drop / 3;\nconst forecastWeek = weeks + Math.___(left / velocity);',
    blanks: [['4'], ['ceil']],
    hints: ['Three weeks back from the last entry is four entries from the end.', 'A partial week still needs a whole week.'],
    explanation: 'The value three weeks before the last one is at index `length - 4`, so the drop covers exactly three weeks. Rounding the remaining weeks up with `Math.ceil` keeps the forecast from promising a date that only covers part of the work.',
  }),
  matchEx({
    slug: 'match-lever-blocker',
    title: 'Why a team has not migrated, and the lever that fixes it',
    prompt: 'Match each reason a team has not migrated with the lever that addresses it.',
    pairs: [
      ['"It would take us two sprints to change every call site."', 'A codemod that does most of it'],
      ['"We did not know we were still using it."', 'A usage inventory and dashboard'],
      ['"It is not on our roadmap this quarter."', 'A deadline with scheduled brownouts'],
      ['"The new library lacks a feature we need."', 'A time-boxed exception and a fix'],
      ['"We tried and got stuck on an edge case."', 'Office hours with the migration team'],
    ],
    hints: ['Cost, visibility, priority, real blockers, and help.'],
    explanation: 'Migrations stall for different reasons, and each reason has its own lever. A single "everyone must migrate by Friday" email addresses only priority, which is why it rarely works alone.',
    skills: ['legacy-migration'],
  }),
  fnEx({
    slug: 'migration-burndown',
    title: 'Burndown and forecast',
    prompt:
      'Export `migrationBurndown(teams, weeks)`. Each team is `{ team, migratedWeek }`, where `migratedWeek` is the week (1-based) it finished, or `null`. Let `left(w)` be the number of teams with `migratedWeek === null` or `migratedWeek > w` (so `left(0)` is every team that had not finished before week 1).\n\n' +
      '- `remaining`: `[left(1), ..., left(weeks)]`.\n' +
      '- Let `window = min(3, weeks)` and `drop = left(weeks - window) - left(weeks)`. `velocity = drop / window`, rounded to 2 decimals.\n' +
      '- `forecastWeek`: if `left(weeks)` is 0, the largest `migratedWeek` (0 if there are no teams); else if `drop` is 0, `null`; else `weeks + Math.ceil(left(weeks) * window / drop)` (use the exact ratio, not the rounded velocity).\n\n' +
      'Return `{ remaining, velocity, forecastWeek }`.',
    fn: 'migrationBurndown',
    cases: casesFrom(migrationBurndown, [
      [AUTH_TEAMS, 7],
      [AUTH_TEAMS, 3],
      [[{ team: 'a', migratedWeek: 2 }, { team: 'b', migratedWeek: 5 }], 6],
      [[{ team: 'a', migratedWeek: 1 }, { team: 'b', migratedWeek: null }, { team: 'c', migratedWeek: null }], 4],
    ]),
    starter: S('migrationBurndown(teams, weeks)'),
    solution: join(exp(migrationBurndown)),
    hints: ['Write `left(w)` once and reuse it for every number.', 'Compute the forecast from the unrounded drop and window to avoid rounding errors.'],
    explanation: 'Recent velocity is the honest basis for a forecast, because the long tail moves slower than the eager early adopters. The last case is the stall: nothing moved in the last three weeks, so the forecast is `null`, which is the signal to stop forecasting and go find out what is blocking those teams.',
    skills: ['legacy-migration'],
    reviewOf: ref(M, 'influence-migrations', 'exception-policy'),
  }),
  codeEx({
    slug: 'exception-policy',
    title: 'Challenge: an exception policy for the long tail',
    difficulty: 3,
    prompt:
      'Export `exceptionPolicy(requests, rules)`. Teams that cannot meet the migration deadline request exceptions. `requests` is `[{ team, reason, weeks, risk, compensatingControl }]` (`risk` is `\'low\'` or `\'high\'`); `rules` is `{ allowedReasons, maxWeeks, maxOpen }`.\n\n' +
      'Process requests in order. For each, the first matching rule decides:\n\n' +
      '1. The team already has a granted exception: `deny`, why `\'duplicate\'`.\n' +
      '2. `reason` is not in `allowedReasons`: `deny`, why `\'reason-not-allowed\'`.\n' +
      '3. `risk` is `\'high\'` without a compensating control: `escalate`, why `\'needs-compensating-control\'`.\n' +
      '4. `maxOpen` exceptions have already been granted: `escalate`, why `\'budget-exhausted\'`.\n' +
      '5. `weeks > maxWeeks`: `grant` for `maxWeeks`, why `\'capped\'`.\n' +
      '6. Otherwise `grant` for the requested weeks, why `\'ok\'`.\n\n' +
      'Denied and escalated requests get `weeks: 0`. Return `{ decisions, summary, extensionWeeks }`: `decisions` as `[{ team, decision, weeks, why }]` in request order, `summary` as `{ grant, deny, escalate }` counts, and `extensionWeeks` as the total granted weeks.',
    starter: S('exceptionPolicy(requests, rules)'),
    solution: join(exp(exceptionPolicy)),
    tests: [
      t('the auth migration long tail', `${has('exceptionPolicy')}
        const rules = { allowedReasons: ['missing-feature', 'freeze'], maxWeeks: 4, maxOpen: 2 };
        const requests = [
          { team: 'payments', reason: 'missing-feature', weeks: 3, risk: 'high', compensatingControl: true },
          { team: 'data', reason: 'missing-feature', weeks: 6, risk: 'low', compensatingControl: false },
          { team: 'infra', reason: 'busy', weeks: 2, risk: 'low', compensatingControl: false },
          { team: 'notifications', reason: 'freeze', weeks: 2, risk: 'low', compensatingControl: false },
          { team: 'support', reason: 'freeze', weeks: 1, risk: 'high', compensatingControl: false },
        ];
        assert.deepStrictEqual(mod.exceptionPolicy(requests, rules), {
          decisions: [
            { team: 'payments', decision: 'grant', weeks: 3, why: 'ok' },
            { team: 'data', decision: 'grant', weeks: 4, why: 'capped' },
            { team: 'infra', decision: 'deny', weeks: 0, why: 'reason-not-allowed' },
            { team: 'notifications', decision: 'escalate', weeks: 0, why: 'budget-exhausted' },
            { team: 'support', decision: 'escalate', weeks: 0, why: 'needs-compensating-control' },
          ],
          summary: { grant: 2, deny: 1, escalate: 2 },
          extensionWeeks: 7 });`),
      t('a second request from a granted team is a duplicate', `${has('exceptionPolicy')}
        const rules = { allowedReasons: ['freeze'], maxWeeks: 2, maxOpen: 5 };
        const r = mod.exceptionPolicy([
          { team: 'web', reason: 'freeze', weeks: 1, risk: 'low', compensatingControl: false },
          { team: 'web', reason: 'freeze', weeks: 2, risk: 'low', compensatingControl: false },
        ], rules);
        assert.deepStrictEqual(r.decisions.map((d) => d.why), ['ok', 'duplicate']);
        assert.equal(r.extensionWeeks, 1);`),
      t('escalated requests do not use the budget', `${has('exceptionPolicy')}
        const rules = { allowedReasons: ['freeze'], maxWeeks: 3, maxOpen: 1 };
        const r = mod.exceptionPolicy([
          { team: 'a', reason: 'freeze', weeks: 2, risk: 'high', compensatingControl: false },
          { team: 'b', reason: 'freeze', weeks: 2, risk: 'low', compensatingControl: false },
          { team: 'a', reason: 'freeze', weeks: 1, risk: 'high', compensatingControl: true },
        ], rules);
        assert.deepStrictEqual(r.decisions.map((d) => d.decision + ':' + d.why), ['escalate:needs-compensating-control', 'grant:ok', 'escalate:budget-exhausted']);
        assert.deepStrictEqual(r.summary, { grant: 1, deny: 0, escalate: 2 });`),
      t('no requests', `${has('exceptionPolicy')}
        assert.deepStrictEqual(mod.exceptionPolicy([], { allowedReasons: [], maxWeeks: 1, maxOpen: 1 }), { decisions: [], summary: { grant: 0, deny: 0, escalate: 0 }, extensionWeeks: 0 });`),
    ],
    hints: ['Track granted teams in a Set; its size is the budget used.', 'The order of the rules is the spec: check them top to bottom and stop at the first match.', 'Only grants consume budget and add weeks.'],
    explanation: 'An explicit policy is what keeps a deadline credible: teams know which reasons count, high-risk delays need a compensating control, and the number of open exceptions is capped so the long tail cannot quietly become the norm. Escalation is a real outcome, not a failure: it sends the hard cases to someone who can trade off risk against the deadline.',
    skills: ['legacy-migration', 'tech-debt'],
  }),
  writtenEx({
    slug: 'written-disagreed',
    title: 'Mock answer: "Tell me about a time you disagreed with a design"',
    difficulty: 2,
    prompt:
      'Answer the question with a real disagreement of your own if you have one (this app cannot verify it, so assess honestly), or with this one: *a teammate proposed storing user preferences as a JSON blob on the users table; you thought they should be a separate key-value table because several features would need to query them.*\n\n' +
      'Write the answer (6 to 10 sentences): the disagreement, the evidence you used, how it was decided, how you committed to the outcome, and what happened.',
    starter: 'The disagreement:\n\nEvidence:\n\nHow it was decided:\n\nCommitment:\n\nOutcome:\n',
    solution:
      'A teammate proposed storing user preferences as a JSON blob on the users table, and I thought a separate key-value table would serve us better, because I expected several features to need queries like "all users who opted out of the weekly digest". To check whether that was real, I listed the planned features that read preferences: only one, the digest job, needed to query across users; the rest read one user\'s preferences at a time. I brought that list to him before our design review and said my concern was really about that one query. He pointed out that Postgres can index a JSON field with an expression index, which covered the digest query without a new table. We agreed to go with the JSON column plus an expression index on the digest opt-out field, and to revisit if more than two cross-user queries appeared. I wrote the migration and the index myself, so it was clearly a shared decision rather than his alone. Two years later we have three indexed preference fields and no separate table, and the design has held up fine. What I took from it: check whether the requirement behind my objection is actually real before arguing for the heavier design.',
    rubric: [
      { id: 'mid-real-disagreement', label: 'Mid bar: describes a substantive technical disagreement with both positions stated fairly.' },
      { id: 'mid-evidence', label: 'Mid bar: uses evidence (requirements, data, a prototype) rather than authority or persistence.' },
      { id: 'mid-commitment', label: 'Mid bar: shows commitment to the decision, including helping implement it.' },
      { id: 'mid-outcome', label: 'Mid bar: states the outcome, ideally with time or numbers.' },
      { id: 'senior-updated-view', label: 'Senior bar: shows they updated their own view based on the other person\'s point, and names the lesson.' },
      { id: 'senior-revisit-trigger', label: 'Senior bar: the decision included a revisit condition, showing it was made deliberately.' },
    ],
    hints: ['A strong story often ends with you changing your mind, for a good reason.'],
    explanation: 'The best disagreement stories are about evidence and decisions, not about winning. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. If you used your own story, this is self-assessment of its shape, not of its facts.',
    skills: ['architecture-decisions'],
    reviewOf: ref(M, 'influence-migrations', 'written-fourteen-teams'),
  }),
  writtenEx({
    slug: 'written-fourteen-teams',
    title: 'Senior follow-up: get 14 teams off the old auth library',
    difficulty: 3,
    prompt: 'Interviewer: **"Our old in-house auth library has a security weakness and is unmaintained. Fourteen teams use it. You own getting everyone onto the new auth service within two quarters. Walk me through how you would run it."** Write the plan you would describe (10 to 14 sentences): how you find the real scope, how you make migrating cheap, how you track progress, how you make it required, how you handle teams that cannot make it, how you finish the long tail, and how you know it is done.',
    starter: 'Scope:\n\nMaking it cheap:\n\nTracking:\n\nMaking it required:\n\nExceptions:\n\nThe long tail:\n\nDone means:\n',
    solution:
      'First I would find the real scope: search every repository and the service mesh for imports and calls to the old library, because the "14 teams" number is usually wrong in both directions, and I would record each usage with its owning team in a tracked inventory. Then I would make migrating cheap: a codemod that rewrites the common call patterns, a migration guide with the five edge cases we find in the first two teams, and weekly office hours. I would migrate two volunteer teams myself in the first three weeks, one simple and one hard, to prove the codemod and surface missing features in the new service before asking anyone else. Tracking is a dashboard fed by the inventory scan, run daily, showing remaining call sites per team and a burndown with a forecast from recent velocity. Making it required: with the security lead and the engineering directors I would agree on a deadline at the end of quarter one for most teams, announced with the codemod already working, and then scheduled brownouts of the old library in staging and later in production off-peak, so teams that ignored the email find out safely. For teams that cannot make it, there is a written exception policy: allowed reasons such as a missing feature or a release freeze, a cap of four weeks, a compensating control for anything high-risk such as extra token-expiry checks, and a limit on how many exceptions are open at once, with anything outside it escalated to the director. The long tail gets individual attention: I would expect the last two or three teams to be blocked on something real, so I would pair with them directly or get the missing feature built, rather than sending reminders. Done means zero call sites in the scan for two consecutive weeks, the old library removed from the dependency registry so it cannot come back, and the brownout turned into a permanent block. Throughout, I would report to leadership in one line a week: remaining teams, forecast date, and the blockers I need help with. The security weakness also needs interim mitigation, so in week one I would ship whatever patch or detection we can for the old library, so the two quarters are not two quarters of exposure.',
    rubric: [
      { id: 'mid-inventory', label: 'Mid bar: starts by finding the real scope with an automated inventory.' },
      { id: 'mid-make-it-cheap', label: 'Mid bar: lowers the cost of migrating (codemod, guide, office hours).' },
      { id: 'mid-tracking', label: 'Mid bar: tracks progress with a visible burndown or dashboard.' },
      { id: 'mid-deadline', label: 'Mid bar: sets a deadline agreed with leadership and makes it real (brownouts).' },
      { id: 'senior-pilot', label: 'Senior bar: pilots with one or two teams first to prove the tooling and find missing features.' },
      { id: 'senior-exception-policy', label: 'Senior bar: describes an exception policy with allowed reasons, caps, compensating controls, and escalation.' },
      { id: 'senior-interim-risk', label: 'Senior bar: addresses the interim security exposure and defines "done" so the old library cannot come back.' },
    ],
    hints: ['Easy, visible, required, and a plan for the long tail.', 'What happens to the security risk during the two quarters?'],
    explanation: 'This is the classic senior influence question: a migration is a program with tooling, visibility, incentives, and a long tail, not a deadline email. Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. This rubric has four Mid bar items and three Senior bar items because the senior answer is mostly about the parts mid answers skip: pilots, exception policy, and interim risk.',
    skills: ['senior-signals', 'legacy-migration'],
  }),
]);

export default module_(M, 'Technical Leadership Questions', [designDocs, influence]);
