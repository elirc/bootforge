import { writtenEx, quiz, retrieve } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import ownDesign from './own-design.mjs';

// Wave 15 core shape for Critique this design (c17b). Module 1 (review lens and feedback) came from Architecture
// Review & Legacy Evolution (60, archived); applyCore adds the "Review your own design" lesson, a SPOF critique, the
// retrievals that open the review-lens lesson, an explain-back per lesson and the core picks.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) => {
  if (solution.length < 200 || solution.length > 350) throw new Error(`critique-design ${slug}: model answer is ${solution.length} characters (200-350)`);
  if (rubric.length < 2 || rubric.length > 3) throw new Error(`critique-design ${slug}: 2-3 rubric bullets`);
  return writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });
};
const r = (id, label) => ({ id, label });

const EXPLAIN_BACKS = {
  'review-lens/review-lens': explain({
    slug: 'explain-review-checklist', title: 'Explain: the review checklist',
    prompt: 'In 2–3 sentences, name what you check when you review someone\'s design, and why the findings must be ranked.',
    solution: 'Check for single points of failure, unbounded things (queues, fan-out, retries, request and list sizes), missing failure handling, unclear data ownership and missing operability. Rank the findings by impact and likelihood, because a flat list of twenty concerns hides the two that can actually take the system down.',
    rubric: [r('checklist', 'Names at least four checklist areas: SPOFs, unbounded resources, failure handling, data ownership, operability.'),
      r('rank', 'Ranks findings by impact and likelihood.'),
      r('why-weekly', 'Says design review is a regular senior duty and an interview round, where an unranked list is not useful.')],
    hints: ['What do you look at first on someone else\'s diagram?'], explanation: 'A checklist makes the review complete; the ranking makes it useful.', skills: ['design-review'],
  }),
  'review-lens/review-feedback': explain({
    slug: 'explain-feedback-lands', title: 'Explain: feedback that lands',
    prompt: 'In 2–3 sentences, explain what a review comment needs so the author acts on it, and when it should block approval.',
    solution: 'A comment names the risk, the evidence, the impact and a proposed fix, so the author can act on it without a meeting. It blocks only when the impact is high, or the change is a one-way door, and you are confident; when you lack evidence, ask a question instead, and mark nits as nits.',
    rubric: [r('shape', 'Includes risk, evidence, impact and a proposed fix.'),
      r('blocking', 'Blocks on high impact or one-way doors with confidence; asks a question when unsure; labels nits.'),
      r('why-ignored', 'Says unactionable or unlabeled comments get ignored or start arguments.')],
    hints: ['What can the author do with "this worries me"?'], explanation: 'The format respects the author\'s time and your credibility.', skills: ['design-review'],
  }),
  'review-lens/own-design': explain({
    slug: 'explain-scale-first', title: 'Explain: scale before judging',
    prompt: 'In 2–3 sentences, explain why you ask for the load, the data size and the targets before judging a design, and how that changes a finding.',
    solution: 'Many "flaws" are fine at the stated scale: one database instance with no cache is right for 20 reads a second and wrong for 20,000. So a finding says whether it is wrong now or only at 10× the load, and names the threshold at which the design must change, instead of advice for a system nobody is building.',
    rubric: [r('ask', 'Asks for load, data size and targets (latency, availability) first.'),
      r('now-or-later', 'Separates "wrong now" from "wrong at 10×" and names the threshold.'),
      r('why-wrong-advice', 'Says reviews that ignore scale give wrong or wasteful advice.')],
    hints: ['Is a single instance always a flaw?'], explanation: 'Scale is the context every finding is judged against.', skills: ['design-review'],
  }),
  'planted-flaws/request-path': explain({
    slug: 'explain-request-path', title: 'Explain: flaws on the request path',
    prompt: 'In 2–3 sentences, explain why a synchronous third-party call on the request path is a flaw, and what replaces it.',
    solution: 'Every box the request waits on is in its latency and availability chain, so a synchronous vendor call makes the vendor\'s slowness and outages yours. Give it a short timeout with a fallback or a cache, or move it after the response behind a queue; a worker that calls the vendor later is fine.',
    rubric: [r('chain', 'Says the request\'s latency and availability include every box it waits on.'),
      r('fix', 'Gives a fix: short timeout and fallback, a cache, or a queue with a worker.'),
      r('why-common', 'Says this couples your availability to the provider and is the most common real-world flaw.')],
    hints: ['Who waits for the vendor?'], explanation: 'Follow the sync arrows from the client; each one leaving your system is a question for the review.', skills: ['system-design'],
  }),
  'planted-flaws/data-path': explain({
    slug: 'explain-data-path', title: 'Explain: flaws on the data path',
    prompt: 'In 2–3 sentences, explain the two ways a write\'s copies disagree in the designs of this lesson: publishing before persisting, and a cache nothing invalidates.',
    solution: 'Publishing an event before the write commits can announce changes that never happened, and publishing after it can lose the event in a crash; an outbox row in the same transaction fixes both. A cache with no invalidation path serves stale data until its TTL, so name the writer that evicts it.',
    rubric: [r('publish', 'Explains publish-before-persist and the outbox fix.'),
      r('cache', 'Explains a cache without invalidation and names the evicting writer or the accepted TTL.'),
      r('why-silent', 'Says these bugs are silent: wrong data, not errors, so they are found late.')],
    hints: ['Follow one write to every copy of it.'], explanation: 'Every copy of a write needs a way to learn about it, in the right order.', skills: ['event-driven', 'caching'],
  }),
};

const SPOF_CRITIQUE = diagramEx({
  slug: 'critique-invitations', task: 'critique', title: 'Critique: team invitations', tier: 'core',
  prompt: 'A team-invitations feature: admins invite people by email, invites expire after 7 days. The design doc expects 50 invites a minute, with bursts of 20,000 when a large customer onboards.\n\nFlag each box or arrow that puts users or data at risk and tag the problem. Leave the parts that are fine alone: a flag on a healthy part counts against you.',
  given: { elements: [['web', 'client', 'Admin browser'], ['lb', 'service', 'Load balancer', 2], ['api', 'service', 'Invitations API', 3], ['db', 'db', 'Invites DB (one instance, no replica)'],
    ['jobs', 'queue', 'Invite emails (no max depth, no age alarm)'], ['mailer', 'worker', 'Mailer', 2], ['email', 'third-party', 'Email provider']],
    flows: [['web', 'lb', 'sync'], ['lb', 'api', 'sync'], ['api', 'db', 'sync', 'insert invite'], ['api', 'jobs', 'async', 'enqueue invite email'], ['jobs', 'mailer', 'async'], ['mailer', 'email', 'sync', 'send']] },
  flaws: [
    { target: 'db', tag: 'spof', why: 'Every request needs the one database instance, with no replica or failover: a disk or host failure is a full outage and possibly lost invites. Add a standby with automated failover, and backups with a tested restore.' },
    { target: 'jobs', tag: 'unbounded-queue', why: 'A 20,000-invite burst or an email-provider outage grows the queue without limit and without anyone noticing; invites arrive hours late. Alert on the age of the oldest job, and rate-limit or batch large onboardings.' },
  ],
  hints: ['Which box has no partner?', 'What does the queue look like during a 20,000-invite burst?'],
  explanation: 'The redundant tiers (two balancers, three API servers, two mailers) are fine; the database is the single point of failure. Using the doc\'s own numbers (bursts of 20,000) is what turns "the queue is unbounded" into a finding with an impact.',
  skills: ['design-review', 'resilience'],
});

const OPENERS = {
  'review-lens/review-lens': [
    retrieve('system-design-fundamentals/reliability/compose-availability', quiz({
      slug: 'quiz-chain-availability', title: 'A chain of single instances',
      prompt: 'A request needs the gateway (99.9%), the API (99.95%) and the database (99.9%), each one instance. What availability can it offer at best?',
      options: ['About 99.75%; make the weakest required box redundant', 'About 99.95%, because the best component sets the total for the chain', 'About 99.9%, the average of the three', 'About 99.99%, since the nines add up'],
      answer: 0,
      hints: ['In series, availabilities multiply.'],
      explanation: '0.999 × 0.9995 × 0.999 ≈ 0.9975. Every required single instance bounds the chain, which is why a review starts by asking which boxes have no partner.',
      skills: ['resilience'],
    })),
    retrieve('security-architecture/threat-modeling/boundaries-on-the-diagram', quiz({
      slug: 'quiz-review-security-first', title: 'Where security gaps hide',
      prompt: 'In a design review, where do you look first for security gaps?',
      options: ['At every arrow that crosses a trust boundary', 'At the boxes with the most code in them', 'At the database schema', 'At the list of third-party libraries each service depends on'],
      answer: 0,
      hints: ['Where does untrusted data enter?'],
      explanation: 'Each crossing arrow needs authentication, authorization, validation and encryption; the missing ones are the findings. The same walk works on any diagram you are handed.',
      skills: ['threat-modeling'],
    })),
  ],
};

const ADDED = { 'review-lens/review-lens': [SPOF_CRITIQUE] };

const CORE = {
  'review-lens/review-lens': ['unbounded-lint'],
  'review-lens/review-feedback': ['triage-findings', 'written-review-doc'],
};

export function applyCore(course) {
  const lens = course.modules.find((m) => m.id === 'review-lens');
  if (!lens) throw new Error('critique-design: no review-lens module');
  if (!lens.lessons.some((l) => l.id === ownDesign.id)) lens.lessons = [...lens.lessons, ownDesign];
  const seen = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    const added = ADDED[key] ?? [];
    if (added.length) {
      const at = l.exercises.findIndex((e) => e.type === 'written');
      const i = at < 0 ? l.exercises.length : at;
      l.exercises = [...l.exercises.slice(0, i), ...added, ...l.exercises.slice(i)];
    }
    if (EXPLAIN_BACKS[key]) l.exercises = [...l.exercises, EXPLAIN_BACKS[key]];
    for (const slug of CORE[key] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`critique-design: no exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    if (OPENERS[key]) l.exercises = [...OPENERS[key], ...l.exercises];
    const ids = new Set();
    for (const ex of l.exercises) { if (ids.has(ex.id)) throw new Error(`critique-design: duplicate ${key}/${ex.id}`); ids.add(ex.id); }
    seen.add(key);
  }
  for (const key of [...Object.keys(ADDED), ...Object.keys(CORE), ...Object.keys(EXPLAIN_BACKS), ...Object.keys(OPENERS)])
    if (!seen.has(key)) throw new Error(`critique-design: unknown lesson ${key}`);
  return course;
}
