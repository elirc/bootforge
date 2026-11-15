import { lesson, module_, quiz, fillEx, spotEx, matchEx, stepsEx, parsonsEx, writtenEx } from '../_lib.mjs';
import { calibrateEx, diagramEx, interviewEx, typedFlashcard } from '../_formats.mjs';
import { ref, text, dims } from './_local.mjs';

const M = 'project-deep-dive';

// ---------- Lesson 1: the tour ----------

const theTour = lesson('the-tour', 'Explaining a System You Shipped', `
## "Walk me through a project you are proud of"

The project deep dive is half behavioral, half technical. The interviewer wants to know three things: **can you explain a real system clearly**, **what was your part in it**, and **do you understand why it is built the way it is**. Most of the round is follow-up questions, so the first five minutes are a map that the interviewer will use to choose where to dig.

### Picking the project

Choose a project that is **recent**, where you **made design decisions**, and that you can explain **one level deeper than you will be asked**. A smaller project you understand completely beats a famous one you watched from the side. If you only worked on part of a big system, make that part the project and describe the rest as context.

### The five-minute tour

1. **Problem and users** (one or two sentences): who had what problem, and why it mattered.
2. **Constraints**: scale numbers, deadline, team size, the existing system you had to live with.
3. **The architecture**: three to six boxes. Trace **one main request** through them, start to finish.
4. **Your part**: which boxes or decisions were yours.
5. **One key decision**: what you chose, what you rejected, and why.
6. **Results**: numbers, and what happened after launch.
7. **What you would change**: one honest item (the next lesson covers this).

### Worked example: a tour of a CSV import feature

~~~text
Problem   Clinic admins entered patients one by one; large clinics
          have 5,000+. They asked for spreadsheet import.
Limits    Uploads up to 50 MB; our app servers time out at 30 s;
          two engineers, six weeks.
Boxes     Browser -> API -> object storage (raw file)
          API -> imports table + job queue
          Worker -> reads file, validates rows, writes patients
          Browser polls GET /imports/:id for progress and errors
My part   The worker, the row validation and the error report.
Decision  Validate everything first, then write in one transaction
          per 1,000 rows, instead of all-or-nothing. A 5,000-row
          file with three bad rows should not fail entirely.
Results   Median import of 5,000 rows: about 40 s. Support tickets
          about onboarding fell by half in the first month.
~~~

Walking through it: the problem names users and stakes. The limits explain the design before it is shown (a 30-second timeout is why there is a worker at all). The boxes follow one request: the upload, then the job, then the polling. "My part" is explicit. The decision has a rejected alternative and a reason. The results are numbers.

### When you cannot explain a box

If the interviewer asks about a part you did not build, say so and say what you know: *"Our platform team owned the queue; I know it gave us at-least-once delivery, which is why the worker checks the import status before writing."* That answer still shows understanding where it matters to your part. Guessing at internals you never saw is how deep dives go wrong.

### Common mistakes

- Listing technologies ("React, Node, Postgres, Redis, Kafka") instead of explaining what each box does and why it is there.
- Describing the whole team's system without ever saying which part was yours.
- Diving into code-level detail in minute one, before the interviewer has the map.
- Drawing a box you cannot explain when asked.
- No numbers: no scale, no results.
`, [
  quiz({
    slug: 'quiz-pick-project',
    prompt: 'Which project is the **best** choice for a deep dive?',
    options: [
      'A famous platform at your company that you contributed one small fix to',
      'A smaller import feature where you designed the worker and validation',
      'A side project from six years ago that used an unusual language',
      'The system your team plans to build next quarter, still on paper',
    ],
    answer: 1,
    hints: ['The interviewer will dig at least one level below what you say.'],
    explanation: 'You need decisions you made and depth you can sustain under follow-up. The import feature gives both. The famous platform leaves you with little of your own to explain, the old side project says nothing about how you work now, and a plan has no results.',
    skills: ['architecture-decisions'],
  }),
  quiz({
    slug: 'quiz-unknown-box',
    prompt: 'Mid-tour the interviewer asks how the message queue guarantees delivery. Another team ran the queue. What is the best answer?',
    options: [
      'Explain how queues like it usually work in general, as if it were yours',
      'Say the platform team owned it and what that meant for your worker',
      'Say you do not know anything about it and move on to your part',
      'Ask the interviewer whether that is really relevant to your role',
    ],
    answer: 1,
    hints: ['Be honest about ownership, then connect it to what you did own.'],
    explanation: 'Saying who owned it is honest, and saying what its guarantee meant for your code (for example, at-least-once delivery so the worker had to be safe to repeat) shows the understanding that matters. A general explanation dressed up as first-hand is risky, and "I don\'t know" with nothing else misses a chance to show how your part fit.',
    skills: ['architecture-decisions'],
  }),
  parsonsEx({
    slug: 'parsons-tour-order',
    title: 'The order of a project tour',
    prompt: 'Arrange the tour sentences in the order from the lesson: problem, constraints, architecture, your part, key decision, results.',
    lines: [
      'Clinic admins typed in patients one by one, and large clinics have over 5,000 of them.',
      'Those uploads can be 50 MB, and our app servers time out at 30 seconds.',
      'Because of that timeout, the API stores the file and queues a job that a worker runs.',
      'I built that worker, the row validation and the error report the admin sees.',
      'In the worker, I chose to commit every 1,000 rows rather than all-or-nothing.',
      'Imports of 5,000 rows now take about 40 seconds, and onboarding tickets halved.',
    ],
    distractors: ['We used React, Node, Postgres and Redis, with a queue and some workers.'],
    hints: ['"Those uploads" refers to the problem; "that timeout" to the constraints; "that worker" to the architecture.'],
    explanation: 'Each sentence refers back to the one before it, which is also what makes a tour easy to follow aloud. The distractor is the technology list that people use instead of a tour: it names parts without saying what they do or why.',
  }),
  diagramEx({
    slug: 'dia-tour-sketch',
    title: 'Sketch the system you are describing',
    prompt: 'Draw the architecture from the CSV-import tour so it matches what you said: the browser uploads the file to storage through the API, the API records the import and queues a job, a worker reads the file and writes patients to the database, and the browser polls the API for progress. Nothing slow happens inside the upload request.',
    palette: ['client', 'app', 'primary', 'queue', 'worker', 'object-store'],
    starter: { nodes: ['client'] },
    assertions: [
      { kind: 'pathPasses', from: 'client', to: 'object-store', through: 'app', mode: 'write', message: 'The uploaded file reaches object storage, and only through the API' },
      { kind: 'onlyAsync', to: 'worker', message: 'The worker is only reached through an async hop (the upload request never waits for it)' },
      { kind: 'path', from: 'client', to: 'primary', via: ['queue', 'worker'], message: 'Imported rows reach the database through the queue and the worker' },
      { kind: 'path', from: 'worker', to: 'primary', mode: 'write', message: 'The worker writes the patient rows' },
      { kind: 'pathPasses', from: 'client', to: 'primary', through: 'app', mode: 'read', message: 'The browser reads import progress through the API, never straight from the database' },
      { kind: 'maxNodes', n: 8, message: 'No more than 8 boxes: a tour sketch is three to six ideas, not every service' },
    ],
    reference: {
      nodes: ['client', 'app', 'object-store', 'primary', 'queue', 'worker'],
      edges: [
        'client -> app sync both',
        'app -> object-store sync write',
        'app -> primary sync both',
        'app -> queue async write',
        'queue -> worker async read',
        'worker -> object-store sync read',
        'worker -> primary sync write',
      ],
    },
    hints: ['Trace one request at a time: the upload, then the job, then the progress poll.', 'Which edge must be asynchronous so the upload request returns quickly?'],
    explanation: 'The sketch is the map the interviewer will dig into, so it must match the story: the 30-second timeout is why the worker sits behind a queue, and the progress poll is why the API reads the imports table. Drawing it yourself is a good check that your tour has no box you cannot explain.',
    skills: ['system-design'],
  }),
  stepsEx({
    slug: 'worked-tour-repair',
    title: 'Worked example: repairing a weak tour',
    prompt: 'A candidate opens their deep dive badly. Fix the tour one part at a time.',
    steps: [
      {
        text: 'The candidate opens: *"So it was a microservices system with React on the front, Node services, Kafka, Postgres and Redis, deployed on Kubernetes."* The interviewer writes *"tech list; no problem stated"*.',
        question: 'What should the first sentence have been instead?',
        options: [
          'The same list, with version numbers for each technology',
          'Who had what problem, and why it mattered to them',
          'How large the engineering team was at the time',
          'Why microservices are a good fit for most systems',
        ],
        answer: 1,
      },
      {
        text: 'Restart: *"Gyms were losing members because class waitlists did not notify people when a spot opened."* Now the interviewer knows what to listen for. The candidate then describes eight services.',
        question: 'What is the best way to present the architecture?',
        options: [
          'Describe all eight services in the order they were built',
          'Trace one request, a spot opening, through a few boxes',
          'Skip the architecture and talk only about the results',
          'Focus on the deployment setup, since it was the hardest part',
        ],
        answer: 1,
      },
      {
        text: 'Tracing one request (a member cancels, the spot opens, the next person on the waitlist is notified) needs only four boxes: bookings API, database, event queue, notification worker. Then the candidate says: *"We decided to notify one person at a time with a 15-minute hold."*',
        question: 'What is missing from that sentence?',
        options: [
          'The name of the notification provider that was used',
          'Their own part, and the alternative they rejected',
          'A diagram of every service in the whole platform',
          'The exact code of the hold timer they had written',
        ],
        answer: 1,
      },
      {
        text: 'Better: *"I designed the hold: notify one person, hold the spot 15 minutes, then move on. I rejected notifying everyone at once, because a test showed it made people race and many got a spot that was already gone."* Results follow: waitlist conversions and fewer angry emails. The tour now has a problem, a map, an owner, a decision and a result.',
      },
    ],
    hints: ['A tour is problem, map, owner, decision, result.'],
    explanation: 'The weak opening fails the same way most do: technology first, no problem, no owner. Fixing each part in turn produces a tour the interviewer can dig into with confidence.',
    skills: ['architecture-decisions'],
  }),
  calibrateEx({
    slug: 'cal-tour-depth',
    title: 'Score three project tours',
    prompt: 'Each candidate gave a five-minute tour of a project. Score each from 0 to 3 on technical depth, ownership and impact.',
    reviewOf: ref(M, 'the-tour', 'write-project-tour'),
    dimensions: dims('depth', 'ownership', 'impact'),
    samples: [
      {
        title: 'Tour A',
        text: 'I owned the notification service for our booking app. Bookings write an event to a table in the same transaction (an outbox), and a worker publishes them, because we lost events when the app crashed between the write and the publish. The worker retries with backoff and the consumer dedupes on event id. I chose the outbox over publishing directly; the cost is a few seconds of delay, which product accepted. Missed notifications went from about 2% to effectively zero, and the delay is under 5 s at p99. The weak point is that the worker is a single process; if I did it again I would run two with a lease.',
        scores: [3, 3, 3],
        rationale: 'Explains why each part exists, a rejected alternative, the cost accepted, measured results and a known limit.',
      },
      {
        title: 'Tour B',
        text: 'It was an e-commerce platform with about twenty microservices: catalogue, pricing, inventory, cart, checkout, payments, shipping, returns, reviews, recommendations and a few internal ones. Kafka sat between them, and each service had its own Postgres database. There was an API gateway in front, a search service on Elasticsearch, Redis for sessions, and the frontend was Next.js on a CDN. Everything ran on Kubernetes with Helm charts and Argo CD, and we had Grafana dashboards for all of it. We handled Black Friday traffic well. My team did the checkout service.',
        scores: [1, 0, 1],
        rationale: 'The longest tour and a component list without reasons; the candidate\'s own part is one vague line and the result is unmeasured.',
      },
      {
        title: 'Tour C',
        text: 'I built the CSV export for our admin app. Small exports stream straight from the API, but anything over 10,000 rows goes to a background job and the user gets an email with a link, because the request would time out. I picked 10,000 by testing where response time crossed 20 s. Exports that used to fail now finish in a few minutes.',
        scores: [2, 3, 2],
        rationale: 'Clear ownership and a reasoned threshold; depth is good but there are no rejected alternatives or limits, and the result is only partly measured.',
      },
    ],
    hints: ['Depth is about "why is this box here?", not about how many boxes there are.'],
    explanation: 'Tour B sounds big and scores low: it lists parts, never explains them, and barely mentions the candidate. Tour C is small and solid. Tour A shows what a senior-sounding tour adds: the failure that motivated the design, the cost that was accepted, and an honest weak point.',
    skills: ['architecture-decisions', 'system-design'],
  }),
  matchEx({
    slug: 'match-tour-sections',
    prompt: 'Match each sentence from a tour to the section it belongs to.',
    pairs: [
      ['Sales reps wasted an hour a day copying leads from email into the CRM.', 'Problem and users'],
      ['About 2,000 inbound emails a day, and one engineer for a quarter.', 'Constraints'],
      ['An inbox webhook hits our API, which queues a parse job for a worker.', 'Architecture'],
      ['I wrote the parser and the duplicate-lead check.', 'Your part'],
      ['I matched duplicates on normalised email, not name, since names vary.', 'Key decision'],
      ['Reps got back about 45 minutes a day, by their own time tracking.', 'Results'],
    ],
    hints: ['Constraints are the numbers and limits that shape the design.'],
    explanation: 'Each section answers a different question an interviewer has. If one is missing from your tour, they will ask for it, usually at a moment you did not choose.',
  }),
  typedFlashcard({
    slug: 'card-tour-request',
    front: 'When you present the architecture in a deep dive, you trace one main ___ through three to six boxes. (one word)',
    back: 'One main **request** (for example, "a user uploads a file"), start to finish.',
    accept: ['request', 'request path', 'user request', 'flow'],
    explanation: 'Following one request keeps the map small and concrete, and it shows that you understand how the parts interact rather than only what they are called.',
  }),
  spotEx({
    slug: 'spot-tech-list',
    format: 'pr-review',
    title: 'The sentence that adds nothing to the map',
    prompt: 'The interviewer\'s note on this tour says: *"one stretch was a list of tools; no reason given for any of them."* Click that line.',
    code: text(
      'Support agents needed to see a customer\'s last 50 orders in under a second.',
      'Order history lived in a 400 GB table that was slow to query by customer.',
      'The stack was TypeScript, Express, Postgres, Redis, Docker and GitHub Actions.',
      'I added a per-customer summary table, updated by a trigger on each new order.',
      'The support page now loads in about 200 ms, down from 6 seconds.',
    ),
    bugLines: [3],
    hints: ['Which line names things without saying why they are there?'],
    explanation: 'Line 3 lists tools with no role in the story. If Redis matters, say what it does and why ("a cache for the summary, because..."); if it does not, cut it. Every other line moves the tour forward: the problem, the constraint, the decision and the result.',
    skills: ['architecture-decisions'],
  }),
  writtenEx({
    slug: 'write-project-tour',
    title: 'Write your five-minute project tour',
    difficulty: 3,
    prompt: 'Write the tour for a project of your own, using the seven parts: problem and users, constraints, architecture (three to six boxes, one request traced), your part, one key decision with a rejected alternative, results, and one thing you would change. Aim for 400-600 words (about four minutes spoken).\n\nSelf-assessed. If you lack a production project, use a study project and say so. A small honest project explained in depth is the target.',
    starter: 'Problem and users:\n\nConstraints:\n\nArchitecture (one request):\n\nMy part:\n\nKey decision:\n\nResults:\n\nWhat I would change:\n',
    solution: 'Problem and users: Account managers at our B2B invoicing product had no way to see which customers were close to their plan limits, so overages came as surprises and caused disputes.\n\nConstraints: About 3,000 tenants, usage events at roughly 200 a second at peak, an existing Postgres database we could not replace, and two engineers for one quarter.\n\nArchitecture (one request): Each billable action already wrote a usage event. I added a worker that reads new events every minute and updates a per-tenant, per-month counter table. The account dashboard reads those counters through the API, and a nightly job emails account managers when a tenant passes 80% of its plan.\n\nMy part: I designed the counter table and the worker, and wrote the 80% alert. A teammate built the dashboard page.\n\nKey decision: I chose a counter table updated each minute over counting events at read time. Counting at read time was simpler, but a large tenant had 30 million events a month and the query took about 20 seconds. The cost of counters is up to a minute of lag and a second source of truth, so I added a nightly reconciliation that recounts and alerts on any drift.\n\nResults: The dashboard loads in under 300 ms for every tenant. In the first quarter, overage disputes fell from 14 to 3, and two upgrades came directly from the 80% alerts.\n\nWhat I would change: The worker is one process, and when it stopped for an afternoon nobody noticed for two hours. I would add a heartbeat alert on the worker\'s last run time, which is what I now do for every scheduled job.',
    rubric: [
      { id: 'mid-problem-users', label: 'Mid bar: opens with who had what problem and why it mattered, not with technologies.' },
      { id: 'mid-constraints-numbers', label: 'Mid bar: states constraints with numbers (scale, deadline, team or existing system).' },
      { id: 'mid-one-request', label: 'Mid bar: the architecture traces one request through three to six parts and says what each does.' },
      { id: 'mid-my-part', label: 'Mid bar: says plainly which parts were yours and credits others by role.' },
      { id: 'mid-results', label: 'Mid bar: results include at least one number from after launch.' },
      { id: 'senior-decision-cost', label: 'Senior bar: the key decision names a rejected alternative, the cost accepted and how that cost was mitigated.' },
      { id: 'senior-honest-change', label: 'Senior bar: "what I would change" is a real weakness with a concrete fix, not a disguised boast.' },
    ],
    hints: ['Write the constraints before the architecture: they explain it.', 'For the key decision, finish the sentence "the cost of this choice was...".'],
    explanation: 'This written tour is the backbone of the deep-dive round. Writing it out exposes boxes you cannot explain and decisions you cannot justify before an interviewer does. The Senior bar items are what make interviewers write "understands trade-offs" rather than "built a feature".',
    skills: ['architecture-decisions', 'senior-signals'],
  }),
]);

// ---------- Lesson 2: "why not X?" ----------

const whyNotX = lesson('why-not-x', 'Trade-offs, "Why Not X?" and What You Would Change', `
## "Why didn't you just use X?"

Sooner or later in a deep dive the interviewer names an alternative: *"Why not use a queue?"*, *"Why not just cache it?"*, *"Why Postgres and not a document store?"*. They are usually **not** saying you were wrong. They are testing whether the decision was **reasoned** at the time, and whether you can hold a position without being either defensive or a pushover.

### A four-part answer

1. **Acknowledge** what X does well. ("A queue would have given us retries and back-pressure for free.")
2. **Name the constraint at the time** that shaped the choice: team, scale, deadline, the existing system. ("We had no queue in production, and running one meant on-call for a team of two.")
3. **State the trade-off you accepted** and how you mitigated it. ("A jobs table in Postgres is slower to poll, so we capped workers at four and added an index on status.")
4. **Say what would change your mind** today: a **revisit trigger**. ("If we passed about 50 jobs a second, or needed fan-out to other services, I would move to a queue.")

If someone else made the decision, say so: *"That was decided before I joined. As I understood it, the reason was... If I were deciding today I would want to check..."* Do not defend a decision you did not make as if it were yours, and do not disown it with a shrug either.

If you simply did not consider X, say that honestly and reason about it on the spot. That still shows judgement.

### "What would you change?"

This question gets a real answer: something that actually caused pain, what you learned, and what you would do now. *"Nothing, it went well"* reads as a lack of reflection. A disguised boast (*"I would have shipped it even faster"*) reads the same way.

### Worked example

Question: *"Why did you poll for import progress instead of using WebSockets?"*

~~~text
Acknowledge  WebSockets would show progress instantly and save
             the polling requests.
Constraint   Imports take about a minute, there are a few dozen a
             day, and our load balancer setup did not support
             long-lived connections without extra work.
Trade-off    Polling every 3 s adds about 20 requests per import,
             which is nothing at our volume. Progress can look
             up to 3 s stale; nobody noticed.
Trigger      If imports became frequent, or we needed live
             updates elsewhere, I would revisit WebSockets or
             server-sent events.
~~~

### Common mistakes

- Getting defensive, as if the question were an accusation.
- Folding immediately ("yes, X would have been better") without giving the reasoning you actually had.
- Bluffing about X when you know little about it. Say what you know and what you would check.
- Blaming a previous team for a decision instead of explaining it.
- Answering "what would you change?" with nothing, or with a boast.
`, [
  quiz({
    slug: 'quiz-why-not-purpose',
    prompt: 'An interviewer asks *"Why not just use Redis for that?"* after you describe a Postgres jobs table. What are they most likely testing?',
    options: [
      'Whether you know how to configure and deploy Redis in production',
      'Whether the choice was reasoned and you can defend it calmly',
      'Whether you will admit that the design was a mistake after all',
      'Whether you have used more technologies than other candidates',
    ],
    answer: 1,
    hints: ['A named alternative is usually a probe, not a verdict.'],
    explanation: '"Why not X?" checks whether you weighed options at the time and can explain the trade-off without getting defensive or folding. It is rarely a trap to make you admit a mistake, and it is not a quiz on X\'s configuration.',
    skills: ['architecture-decisions'],
  }),
  quiz({
    slug: 'quiz-not-my-decision',
    prompt: 'The interviewer asks why your service uses a NoSQL store. The choice was made before you joined. What is the best answer?',
    options: [
      'Defend it as if you had chosen it, so you seem decisive',
      'Say it predated you, give the reason you understood, and assess it',
      'Say the previous team chose it and you would never have done so',
      'Say you have no idea why and that it was not your decision at all',
    ],
    answer: 1,
    hints: ['Honest about who decided, and still showing judgement.'],
    explanation: 'Saying who decided keeps you honest; giving the reason you understood and your own assessment shows judgement. Defending it as yours will not survive "what alternatives did you consider?", disowning it reads as blame, and "no idea" signals you never asked.',
    skills: ['architecture-decisions'],
  }),
  parsonsEx({
    slug: 'parsons-why-not-answer',
    title: 'Answering "why not a queue?"',
    prompt: 'Arrange the sentences into the four-part answer: acknowledge, constraint, trade-off and mitigation, revisit trigger. Leave out the sentence that does not belong.',
    lines: [
      'A queue would have given us retries and back-pressure without writing them ourselves.',
      'But we had no queue in production, and running one meant on-call for a team of two.',
      'So I used a jobs table in Postgres, which is slower to poll; I capped workers at four and indexed status.',
      'If we passed about 50 jobs a second or needed fan-out, that cap would bite and I would move to a queue.',
    ],
    distractors: ['Honestly queues are overkill for almost everything, so I avoid them on principle.'],
    hints: ['"But" answers the acknowledgement; "So" follows from the constraint; "that cap" refers to the mitigation.'],
    explanation: 'The connectives make the order unique: "But" pushes back on the acknowledgement, "So" follows from the constraint, and "that cap" points back to the mitigation. The distractor is a principle instead of a reason, which is what defensive answers sound like.',
  }),
  interviewEx({
    slug: 'int-why-not-x',
    title: 'Mock round: "why not X?" under pressure',
    prompt: 'In your deep dive you said you stored user sessions in Postgres. The interviewer pushes on it. Context: 2,000 active users, sessions read on every request, about 50 requests a second at peak, and one database already in production.',
    dimensions: [['tradeoffs', 'Trade-offs', 2], ['candor', 'Candor', 1]],
    threshold: 5,
    nodes: {
      opening: { text: 'Why not Redis for sessions? That is what most people use.', responses: [
        { text: 'Redis would be faster, but at 50 req/s Postgres was fine and one less system.', next: 'cost', scores: { tradeoffs: 2 } },
        { text: 'I think Redis is overrated; Postgres can do everything people use it for.', next: 'defensive', scores: { tradeoffs: -1, candor: -1 } },
        { text: 'You are right, Redis would have been better. I should have used Redis.', next: 'fold', scores: { tradeoffs: -1 } },
      ] },
      defensive: { text: 'Everything? Including at a thousand times your traffic?', responses: [
        { text: 'No, fair. At high read rates Redis wins; at our 50 req/s it did not matter.', next: 'cost', scores: { tradeoffs: 2, candor: 1 } },
        { text: 'Postgres scales very well if you tune it properly, so yes, I think so.', next: 'end', scores: { tradeoffs: -1 } },
        { text: 'We would never get to that kind of traffic level, so it does not matter.', next: 'end', scores: { tradeoffs: -1 } },
      ] },
      fold: { text: 'Why? What would Redis have bought you at your scale?', responses: [
        { text: 'Honestly not much: at 50 req/s the session lookup was about 1 ms either way.', next: 'cost', scores: { tradeoffs: 2, candor: 1 } },
        { text: 'It is faster, and it is the industry standard choice for session storage.', next: 'end', scores: { tradeoffs: -1 } },
        { text: 'I am not sure exactly, but it is what most teams seem to use for this.', next: 'end', scores: { candor: 0 } },
      ] },
      cost: { text: 'What did the Postgres choice cost you?', responses: [
        { text: 'A cleanup job for expired rows, and an index on the token; both were small.', next: 'trigger', scores: { tradeoffs: 1, candor: 1 } },
        { text: 'Nothing really, it was strictly better than the alternatives in every way.', next: 'trigger', scores: { tradeoffs: -1 } },
        { text: 'I do not remember any costs; it just worked from the start without issues.', next: 'trigger', scores: { candor: -1 } },
      ] },
      trigger: { text: 'When would you switch?', responses: [
        { text: 'If session reads became a large share of DB load, or we went multi-region.', scores: { tradeoffs: 2 } },
        { text: 'When the company is big enough to afford running another system for it.', scores: { tradeoffs: 0 } },
        { text: 'I would not switch; the design is sound and I would keep it as it is.', scores: { tradeoffs: -1 } },
      ] },
      end: { text: 'Okay. Let us talk about something else.' },
    },
    hints: ['Acknowledge, constraint, cost, trigger.', 'If you overstate or fold, the next question tests whether you can reason your way back.'],
    explanation: 'The passing walks acknowledge Redis\'s strength, ground the choice in the actual load (50 requests a second, one database already running), admit the real costs (expiry cleanup, an index) and name a concrete trigger. Defensive and folding openings can be recovered, but only by reasoning from the numbers rather than from principles or "industry standard".',
    skills: ['architecture-decisions'],
  }),
  calibrateEx({
    slug: 'cal-why-not',
    title: 'Score three "why not X?" answers',
    prompt: 'The question was **"You used a cron job to send reminder emails. Why not an event-driven design?"** Score each answer on trade-offs and candor.',
    dimensions: dims('tradeoffs', 'candor'),
    samples: [
      {
        title: 'Answer A',
        text: 'Cron jobs are simple and reliable, and event-driven systems are complex. I have seen teams adopt Kafka for things like this and then spend months on brokers, schemas, consumer lag and dead-letter queues, and in my experience it is almost always over-engineering. A cron job is a few lines, everyone understands it, and there is nothing extra to keep running. So for me it was never really a question. Simple is always better.',
        scores: [0, 1],
        rationale: 'The longest answer, and it defends the choice as obviously right: a principle plus war stories about other teams, with no constraint, cost or trigger from this system.',
      },
      {
        title: 'Answer B',
        text: 'Events would let us send at the exact moment instead of within the hour. But reminders are "24 hours before", so an hour of slack was fine, and we had no event bus. The cost: the job scans upcoming bookings each hour, so I added an index on start time and a sent-at column so a rerun never double-sends. If we needed reminders within minutes, or other teams wanted the same events, I would move to events.',
        scores: [3, 3],
        rationale: 'Acknowledges the benefit, grounds the choice in the requirement, names costs and mitigations, and gives a trigger.',
      },
      {
        title: 'Answer C',
        text: 'Honestly I did not consider events at the time. Thinking about it now, the hourly cron means reminders can be up to an hour late, which was fine for a 24-hour reminder. I would look at events if timing mattered more.',
        scores: [2, 3],
        rationale: 'Candid about not having considered it, and reasons well on the spot; less detail on costs and mitigation.',
      },
    ],
    hints: ['Candor rewards Answer C\'s admission; trade-offs rewards Answer B\'s detail.'],
    explanation: 'Answer C shows that "I did not consider it" can be a strong start when followed by real reasoning. Answer A is the defensive principle answer. Answer B is the full four-part structure.',
    skills: ['architecture-decisions'],
  }),
  stepsEx({
    slug: 'worked-what-would-you-change',
    title: 'Worked example: "What would you change?"',
    prompt: 'A candidate is asked what they would change about the import system they built. Build a strong answer step by step.',
    steps: [
      {
        text: 'The candidate\'s first instinct: *"Honestly, not much, it worked really well."*',
        question: 'How does that answer read to the interviewer?',
        options: [
          'As confidence in a good design',
          'As little reflection on the work',
          'As appropriate modesty about it',
          'As a sign the project was small',
        ],
        answer: 1,
      },
      {
        text: 'Every real system has a weak spot, so "not much" reads as not having looked. The candidate thinks of real pain: twice, a worker crashed mid-import, and the import stayed "in progress" forever until someone noticed.',
        question: 'Which framing of that pain is strongest?',
        options: [
          'The worker crashed twice because the hosting was unreliable',
          'Stuck imports came from no heartbeat; I would add one and a timeout',
          'There were a couple of small bugs here and there, but nothing serious',
          'Workers crash sometimes, which is just normal in production',
        ],
        answer: 1,
      },
      {
        text: '*"Imports could get stuck at in-progress when a worker died, because nothing noticed. I would add a heartbeat and mark imports failed after five minutes of silence, so the user can retry."* The candidate names the cause, owns it, and gives a concrete fix.',
        question: 'What makes the answer even stronger?',
        options: [
          'Evidence they now apply the lesson elsewhere',
          'A longer list of other things they would change',
          'An apology for the bug to the interviewer',
          'A reminder that the system still mostly worked',
        ],
        answer: 0,
      },
      {
        text: 'Final answer adds: *"Since then I add a heartbeat or a timeout to every long-running job I build; I did it for our export job last month."* One real weakness, its cause, the fix, and proof the lesson stuck.',
      },
    ],
    hints: ['A real weakness, its cause, the fix, and whether the lesson stuck.'],
    explanation: '"What would you change?" is a reflection question. The strong answer names a real weakness, explains its cause without blaming the platform, proposes a concrete fix, and shows the lesson changed later work.',
    skills: ['architecture-decisions'],
  }),
  fillEx({
    slug: 'fill-why-not-frame',
    mode: 'text',
    prompt: 'Complete the four-part frame for answering "why not X?".',
    template: 'First ___ what X does well. Then name the ___ at the time that shaped your choice. State the trade-off you accepted and how you mitigated it. Finish with the revisit ___ that would make you choose X today.',
    blanks: [['acknowledge', 'concede', 'grant', 'say'], ['constraint', 'constraints'], ['trigger', 'triggers']],
    hints: ['The last word is also used in architecture decision records.'],
    explanation: 'Acknowledge, constraint, trade-off with mitigation, revisit trigger. The frame keeps you from being defensive (step one) and from folding (steps two to four).',
  }),
  typedFlashcard({
    slug: 'card-revisit-trigger',
    front: 'The concrete condition under which you would reverse a design decision ("if we pass 50 jobs a second, move to a queue") is called a revisit ___. (one word)',
    back: 'A **revisit trigger**. It shows the decision was conditional on facts, not a matter of taste.',
    accept: ['trigger', 'revisit trigger'],
    explanation: 'Architecture decision records often include revisit triggers. Naming one in an interview shows you know which facts your design depends on.',
  }),
  writtenEx({
    slug: 'write-why-not',
    title: 'Answer "why not X?" for your own project',
    difficulty: 2,
    reviewOf: ref(M, 'why-not-x', 'int-why-not-x'),
    prompt: 'Pick one design decision from your own project tour. Write down the most likely "why not X?" an interviewer would ask about it, then answer it with the four-part frame. Then answer "what would you change?" in three or four sentences.\n\nSelf-assessed.',
    starter: 'Decision:\n\nLikely question: Why not ...?\n\nAnswer:\n- Acknowledge:\n- Constraint:\n- Trade-off and mitigation:\n- Revisit trigger:\n\nWhat I would change:\n',
    solution: 'Decision: Usage counters updated every minute by a worker, instead of counting events at read time.\n\nLikely question: Why not just count the events when the dashboard loads?\n\nAnswer:\n- Acknowledge: Counting at read time is simpler and always exact; there is no second source of truth.\n- Constraint: Our largest tenant had 30 million events a month and the count query took about 20 seconds; the dashboard had to load in under a second.\n- Trade-off and mitigation: Counters can lag by up to a minute and can drift from the events. I accepted the lag (product agreed) and added a nightly recount that alerts on any drift.\n- Revisit trigger: If we needed exact real-time numbers, for example for hard usage limits, I would add a per-tenant running total updated in the same transaction as each event.\n\nWhat I would change: The worker ran as a single process, and when it stopped one afternoon nobody noticed for two hours. I would add a heartbeat alert on its last successful run. I now add one to every scheduled job I build.',
    rubric: [
      { id: 'mid-real-question', label: 'Mid bar: the "why not X?" is one a real interviewer would plausibly ask about this decision.' },
      { id: 'mid-acknowledge', label: 'Mid bar: acknowledges a genuine strength of X before defending the choice.' },
      { id: 'mid-constraint', label: 'Mid bar: names a concrete constraint from the time (a number, a deadline, an existing system).' },
      { id: 'mid-change-real', label: 'Mid bar: "what I would change" is a real weakness, not "nothing" and not a boast.' },
      { id: 'senior-mitigation-trigger', label: 'Senior bar: states how the accepted cost was mitigated and a revisit trigger tied to a measurable condition.' },
    ],
    hints: ['Pick the decision an outsider would find most surprising: that is where "why not X?" lands.'],
    explanation: 'Preparing the obvious "why not X?" for each key decision is cheap and pays off in nearly every deep dive. The frame turns a moment that feels like an attack into a chance to show judgement.',
    skills: ['architecture-decisions', 'senior-signals'],
  }),
  matchEx({
    slug: 'match-why-not-responses',
    prompt: 'Match each response to "why not use a queue?" with how an interviewer is likely to read it.',
    pairs: [
      ['"Queues are overkill; I never use them."', 'Defensive: a principle instead of a reason'],
      ['"You are right, a queue would have been better."', 'Folds without giving the original reasoning'],
      ['"A queue guarantees exactly-once delivery, so..."', 'Bluffs about the alternative'],
      ['"It would add retries; we had no queue in prod and two people on call."', 'Reasoned: strength, then constraint'],
    ],
    hints: ['One response contains a factual error about queues.'],
    explanation: 'Defensive, folding and bluffing answers each fail a different test. Most queues offer at-least-once delivery, not exactly-once, so the third response is a bluff an interviewer can catch. The reasoned answer grants the strength, then gives the constraint that mattered.',
  }),
]);

export default module_(M, 'The Project Deep Dive', [theTour, whyNotX]);
