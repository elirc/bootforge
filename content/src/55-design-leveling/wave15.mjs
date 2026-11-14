// Wave 15 (c17a): "The design interview: method and scoring". Course 55 absorbs modules 1–4 of System Design
// Interview Practice (54, archived; copied here as framework/estimation/api-data-model/tradeoffs) and keeps its own
// ids. The code drills that encoded rubric heuristics or transcribed a formula from the prompt (C R2, C-04) are cut;
// the decisions they encoded are now estimates, branch sessions, a review and explain-backs. Every teaching lesson:
// one quiz, its worked example, a core explain-back, and (where it fits) a code, estimate, branch or review item;
// one new-format item per module is core. Each key idea gets an "upgrade this answer" item from its senior line.
import { quiz, writtenEx, estimateEx, reviewEx, branchEx, retrieve } from '../_lib.mjs';
import { explain, upgrade, shape } from './_w15.mjs';
import lab54 from './lab-54.mjs';

const I = (m, slug) => `design-leveling/${m}/${slug}`;
const dropReviewOf = (ex) => { const { reviewOf, ...rest } = ex; return rest; };

// ---------- framework (from 54) ----------

const framework = {
  lessons: {
    'phases-timing': {
      cut: ['phase-at', 'cumulative-starts', 'allocate-time', 'minutes-behind', 'time-report', 'review-transcript', 'parsons-time-report'],
      add: [
        branchEx({
          slug: 'branch-running-late',
          title: 'Debugging session: minute 28 and still on the data model',
          prompt: 'You are designing a ticket-booking site. **It is minute 28 of 45**, and you are still adding columns to the data model. Your plan said: requirements by 10, API and data model by 20, high-level design by 28.',
          resolution: 'Say the time at each phase boundary, cut by risk out loud, deep-dive the correctness risk, and protect the last five minutes for failures and evolution.',
          steps: [
            { text: 'The interviewer has not said anything about the clock.', question: 'What do you do now?', options: [
              { text: 'Keep going quietly: the data model matters', result: 'At minute 38 you start the high-level design, and there is no time left for a deep dive.' },
              { text: 'Ask the interviewer what you should do next', result: '"Your call." You lose a minute and the driving signal.' },
              { text: 'Say the time and propose a cut: finish the two core tables, skip the admin API', correct: true, result: 'The interviewer nods: "Good, let\'s see the booking flow."' },
            ] },
            { text: 'By minute 34 the board shows the API, a booking service, Postgres and a hold-expiry worker.', question: 'Where do the next six minutes go?', options: [
              { text: 'The on-sale spike: hold, confirm and expiry for one popular event', correct: true, result: 'That is the correctness risk; the interviewer writes "chose the right deep dive".' },
              { text: 'The admin dashboard for venue managers', result: 'Easy and familiar, and not where the design can fail: it reads as avoidance.' },
              { text: 'A quick pass over every component at the same depth', result: 'No part gets depth, and the deep-dive box on the scorecard stays empty.' },
            ] },
            { text: 'Minute 40: five minutes are left.', question: 'What do you use them for?', options: [
              { text: 'Add a recommendations service to show breadth', result: 'A new box with no reason counts as naming tools.' },
              { text: 'Failure modes and evolution: worker crash, payment timeout, 10x traffic', correct: true, result: 'You cover two failures with their mitigations and one scaling step.' },
              { text: 'Ask whether you passed', result: 'The interviewer cannot say, and five minutes of evidence are gone.' },
            ] },
          ],
          explanation: 'The clock is part of the round. Interviewers grade what they saw; a design that never reached its deep dive or its failure modes leaves those boxes empty, however good the data model was.',
          skills: ['system-design', 'interviewing'],
        }),
        explain({
          slug: 'explain-phases',
          title: 'Explain: running the round against the clock',
          prompt: 'In 2–3 sentences, explain how you run a 45-minute design round against the clock, and why.',
          solution: 'Split it into phases with budgets: requirements and estimates in about ten minutes, then the API and data model, a high-level design, a deep dive, and the last five minutes for failures and evolution. Say where you are at each boundary and cut when behind; the commonest failure is running out of time before the deep dive.',
          rubric: [
            ['phases', 'Names the phases with rough budgets, keeping the last minutes for failures and evolution.'],
            ['signpost', 'Says the time at boundaries and cuts scope when behind.'],
            ['why', 'Says running out of time before the deep dive is the commonest failure.'],
          ],
          hints: ['Where should you be at minute 20?'],
          explanation: 'A plan you say out loud lets the interviewer follow you, and lets you notice early when you are behind.',
          skills: ['interviewing'],
        }),
        upgrade({
          slug: 'upgrade-phases',
          ideaId: I('framework', 'phases-with-budgets'),
          title: 'using 45 minutes',
          question: 'We have 45 minutes. How will you use them?',
          mid: 'Five minutes on requirements, five on estimates, ten on the API and data model, fifteen on the high-level design and a deep dive, and the rest for your questions. I will tell you when I move from one phase to the next.',
          solution: 'Requirements and estimates in ten minutes, the API and data model by twenty, the high-level design and a deep dive by forty, saying when I move on. I keep the last five minutes for failure modes and how the design evolves, because that is where depth shows. If you redirect me, I re-plan out loud: "We are at 25 minutes; I will skip the admin API, go straight to the booking flow, and still leave five minutes for failures."',
        }),
        upgrade({
          slug: 'upgrade-summarize',
          ideaId: I('framework', 'summarize-each-phase'),
          title: 'the phase summary',
          question: '(At minute 12) OK, what have we got so far?',
          mid: 'We agreed on three features, about 2,000 writes per second at peak, and Postgres as the store. Does that match what you had in mind before I move on to the API?',
          solution: 'Three features, about 2,000 writes a second at peak, Postgres as the store; does that match before I move on? One weakness I already see: at on-sale time the hottest event will overload a single seats row, so I will come back to it in the deep dive with a hold-and-expire design. Saying it now shows I know where the risk is.',
        }),
      ],
      core: ['quiz-first-move', 'worked-pastebin-timeline', 'output-checkpoints', 'branch-running-late', 'explain-phases'],
    },
    'clarifying-questions': {
      recap: '**Retrieve from course 29.** Requirements come first: functional and non-functional, each with a number, and the read/write ratio, before any boxes ([Requirements](/lesson/system-design-fundamentals/requirements-estimation/requirements)). This lesson is about doing that as a conversation, with questions that change the design and defaults that keep the round moving.',
      first: [
        retrieve('system-design-fundamentals/requirements-estimation/requirements-first', quiz({
          slug: 'retrieve-requirements-first',
          title: 'Which requirement is missing',
          prompt: 'From course 29: a requirements list reads "users upload photos; followers see a feed; it should be fast and scalable". What does it most need before any boxes are drawn?',
          options: [
            'A choice of cloud provider and region for the first deployment',
            'Numbers: users, uploads a day, read/write ratio, latency goal',
            'A list of the microservices the team expects to build in the first month',
            'The names of the database tables and all their primary keys',
          ],
          answer: 1,
          hints: ['"Fast and scalable" compared with what?'],
          explanation: 'Non-functional requirements need numbers to drive anything: daily users and uploads give QPS and storage, the read/write ratio shapes caching and the feed, and a latency target decides what stays synchronous. Providers, services and tables come after.',
        })),
      ],
      cut: ['classify-requirement', 'parse-scale', 'question-coverage', 'scope-fence', 'requirements-doc', 'requirements-from-notes', 'parsons-read-write-ratio'],
      add: [
        explain({
          slug: 'explain-clarify',
          title: 'Explain: a clarifying question worth asking',
          prompt: 'In 2–3 sentences, explain what makes a clarifying question worth asking in a design round.',
          solution: 'A good question has an answer that changes the design: scale, the read/write mix, consistency needs, tenancy or latency targets. Ask it with a default ("I will assume 10k writes a second unless you say otherwise") so the round keeps moving; a question whose answer changes nothing just spends the clock.',
          rubric: [
            ['changes', 'Says a good question changes the design, with examples (scale, read/write mix, consistency, tenancy, latency).'],
            ['default', 'Pairs each question with a default assumption.'],
            ['why', 'Says mock scoring rewards the hidden requirements found by asking.'],
          ],
          hints: ['What would you do differently if the answer were 100 times bigger?'],
          explanation: 'Interviewers hide requirements on purpose. The questions that find them are the ones whose answers change a box on the board.',
          skills: ['interviewing'],
        }),
        upgrade({
          slug: 'upgrade-clarify',
          ideaId: I('framework', 'questions-that-change-the-design'),
          title: 'the notification service',
          question: 'Design a notification service.',
          mid: 'Before I start: how many users, roughly how many notifications a day, which channels (email, push, SMS), and do users need to see a history?',
          solution: 'Before I start, a few questions, each with my default so we keep moving. Volume: I will assume 50M a day, about 600 a second, so one queue and a worker pool; at 5B we partition by user. Latency: do some, like 2FA codes, have to arrive within seconds? I will assume yes, so they get their own high-priority queue. Channels: email, push and SMS, each with its own provider and retry policy.',
        }),
      ],
      core: ['quiz-non-functional', 'worked-clarify-photo-app', 'spot-scale-suffix', 'match-vague-question', 'explain-clarify'],
    },
  },
};

// ---------- estimation (from 54) ----------

const estimation = {
  lessons: {
    'traffic-storage': {
      recap: '**Retrieve from course 29.** Estimates exist to decide something: peak load, storage per year, and whether one primary is enough ([Estimation](/lesson/system-design-fundamentals/requirements-estimation/estimation)). This module trains doing that inside the interview clock, out loud, in a few minutes.',
      first: [
        retrieve('system-design-fundamentals/requirements-estimation/estimate-to-decide', quiz({
          slug: 'retrieve-estimate-decides',
          title: 'What comes after the numbers',
          prompt: 'From course 29: you estimated 400 writes/s at peak and 30 GB of new data a year. Which sentence should come right after the numbers?',
          options: [
            '"Let me also work out the bandwidth, for completeness."',
            '"So one Postgres primary handles it: no sharding."',
            '"These are rough, so they may not mean much yet."',
            '"Next I will compute read QPS to two decimal places."',
          ],
          answer: 1,
          hints: ['What is an estimate for?'],
          explanation: 'An estimate earns its minutes only when it decides something. 400 writes a second and 30 GB a year fit one primary, so the design stays simple; more decimals or more numbers decide nothing.',
        })),
      ],
      cut: ['avg-qps', 'peak-qps', 'storage-per-year', 'human-bytes', 'bandwidth', 'estimate-sheet', 'parsons-daily-storage'],
      add: [
        estimateEx({
          slug: 'est-peak-writes',
          title: 'Estimate: peak writes for a booking site',
          prompt: 'A booking site has **2M daily active users**, each making about **5 writes a day**. Peak traffic is **3×** the average. **Estimate the peak writes per second.**',
          unit: 'writes/s',
          answer: 350,
          chain: '- 2M × 5 = 10M writes a day.\n- A day is about 10^5 s: 10M / 10^5 ≈ 100 writes/s on average (116 exactly).\n- × 3 at peak ≈ 350 writes/s.',
          decides: 'About 350 writes a second fits one Postgres primary with plenty of room: no sharding and no write queue.',
          skills: ['estimation'],
        }),
        estimateEx({
          slug: 'est-yearly-storage',
          title: 'Estimate: a year of photos',
          prompt: 'A photo app stores **200,000 new photos a day**; each is a 2 MB original plus 0.5 MB of thumbnails. **Estimate the storage added per year, in TB.**',
          unit: 'TB/year',
          answer: 180,
          chain: '- 200,000 × 2.5 MB = 500,000 MB = 500 GB a day.\n- × 365 ≈ 180 TB a year.',
          decides: 'About 180 TB a year rules out the database for images: originals and thumbnails go to object storage, and the database keeps only metadata.',
          skills: ['estimation'],
        }),
        explain({
          slug: 'explain-estimate',
          title: 'Explain: what the estimate is for',
          prompt: 'In 2–3 sentences, explain what an estimate is for in a design round, and how you keep it fast.',
          solution: 'An estimate exists to pick between designs: peak writes per second decide whether one Postgres primary is enough, and storage per year decides whether data fits on one machine. Use round numbers (a day is about 10^5 seconds), say the number and its decision out loud, and move on within a few minutes.',
          rubric: [
            ['decides', 'Says each number must decide something, with an example.'],
            ['fast', 'Uses round numbers and keeps the estimate to a few minutes.'],
            ['why', 'Says numbers without a decision waste minutes of the round.'],
          ],
          hints: ['Which design choice changes if the number is ten times bigger?'],
          explanation: 'Course 29 taught the method; in the interview the skill is choosing which number to compute and saying what it decides.',
          skills: ['estimation', 'interviewing'],
        }),
        upgrade({
          slug: 'upgrade-estimate',
          ideaId: I('estimation', 'estimate-to-decide'),
          title: 'how much traffic',
          question: 'How much traffic will this get?',
          mid: '2M daily users times 10 writes each is 20M writes a day, about 230 a second on average and roughly 700 at peak with a 3x factor. Storage is about 20M times 1 KB, so 20 GB a day.',
          solution: 'About 230 writes a second on average and 700 at peak, and 20 GB a day. The number that matters is the 700 writes a second: one Postgres primary handles that easily, so no sharding. The 20 GB a day is about 7 TB a year, which does change the design: we partition the table by month and move rows older than 90 days to object storage.',
        }),
        upgrade({
          slug: 'upgrade-round-numbers',
          ideaId: I('estimation', 'round-numbers'),
          title: 'how sure are you',
          question: '(After a quick estimate) How sure are you about that number?',
          mid: 'I used round numbers: 10M events a day over about 10^5 seconds is roughly 100 a second, and a 5x peak gives 500.',
          solution: 'Round numbers: 10M a day over about 10^5 seconds is roughly 100 a second, 500 at a 5x peak. It could be off by two or three times, since I rounded 86,400 up and guessed the peak factor, but even 1,500 a second fits one primary, so the decision stays the same. If the estimate were near 20,000 the margin would matter, and I would ask for real traffic numbers.',
        }),
      ],
      core: ['quiz-100m-per-day', 'worked-ticket-estimates', 'est-peak-writes', 'output-powers', 'explain-estimate'],
    },
    'capacity-planning': {
      recap: '**Retrieve from course 29.** Size for the peak, not the average, and headroom divides: plan for peak / 0.7, not peak × 1.3 ([Requirements](/lesson/system-design-fundamentals/requirements-estimation/requirements)). This lesson adds zones, benchmarks and growth runway.',
      first: [
        retrieve('system-design-fundamentals/requirements-estimation/design-for-peak', quiz({
          slug: 'retrieve-peak-headroom',
          title: 'What load to size for',
          prompt: 'From course 29: average load is 2,000 requests/s, peak is 3× the average, and servers should be at most 70% busy at peak. How much capacity do you plan?',
          options: [
            'About 6,000 req/s: the peak itself',
            'About 8,600 req/s: peak / 0.7',
            'About 2,000 req/s: the average',
            'About 7,800 req/s: peak × 1.3',
          ],
          answer: 1,
          hints: ['Headroom divides: at 70% busy, what total capacity carries the peak?'],
          explanation: 'The peak is 6,000 requests/s, and at 70% utilization you need 6,000 / 0.7 ≈ 8,600 of capacity. Multiplying by 1.3 under-provisions, and sizing for the average falls over at lunchtime.',
        })),
      ],
      cut: ['servers-needed', 'in-flight', 'cache-memory', 'shard-count', 'fanout-rate', 'plan-capacity', 'parsons-pool-size'],
      add: [
        estimateEx({
          slug: 'est-servers',
          title: 'Estimate: servers that survive a zone',
          prompt: 'Peak is **12,000 requests/s**. Load tests show one app server handles **1,000 requests/s** at 70% CPU. You run in **3 zones** and must keep serving the peak after losing one. **Estimate the number of servers.**',
          unit: 'servers',
          answer: 18,
          tolerance: { rel: 0.2 },
          chain: '- 12,000 / 1,000 = 12 servers carry the peak.\n- After losing one of three zones, the other two must hold all 12: 6 per zone.\n- 6 per zone × 3 zones = 18 servers.',
          decides: '18 servers, 6 per zone: losing a zone leaves exactly the 12 the peak needs, so growth needs more servers soon.',
          skills: ['estimation', 'capacity'],
        }),
        estimateEx({
          slug: 'est-cache-memory',
          title: 'Estimate: memory for the hot set',
          prompt: 'A store has **10M products** of about **2 KB** each. 20% of the products get 80% of the reads. **Estimate the memory needed to cache that hot 20%, in GB.**',
          unit: 'GB',
          answer: 4,
          chain: '- 20% of 10M = 2M products.\n- 2M × 2 KB = 4 GB.',
          decides: 'About 4 GB fits on one cache node with room for overhead, so no cache cluster or sharding is needed.',
          skills: ['estimation', 'caching'],
        }),
        explain({
          slug: 'explain-capacity',
          title: 'Explain: from peak load to a node count',
          prompt: 'In 2–3 sentences, explain how you turn a peak load into a node count.',
          solution: 'Divide the peak load by what one node sustains at a safe utilization, about 60–70%, then add headroom to survive losing a zone and for the growth you expect this year. Checking the per-node number against a known benchmark turns hand-waving into a count the interviewer can challenge.',
          rubric: [
            ['divide', 'Divides peak load by per-node throughput at a target utilization.'],
            ['headroom', 'Adds headroom for losing a zone and for growth.'],
            ['why', 'Says this turns hand-waving into a node count.'],
          ],
          hints: ['What happens to the other zones when one goes down?'],
          explanation: 'A node count with its assumptions written next to it is evidence; "we will autoscale" without numbers is not.',
          skills: ['estimation', 'capacity'],
        }),
        upgrade({
          slug: 'upgrade-capacity',
          ideaId: I('estimation', 'capacity-with-headroom'),
          title: 'how many servers',
          question: 'How many application servers do we need?',
          mid: 'Peak is 12,000 requests a second and one server does about 1,000 at 70% utilization, so 12 servers, plus one spare.',
          solution: 'Peak is 12,000 a second and one server does 1,000 at 70%, so 12 carry it. Two checks: 1,000 per server is what our current service sustains in load tests with p99 under 100 ms, so it is not a guess; and to survive losing one of three zones we need 18, six per zone. At 5% monthly growth that gives about eight months of runway before we add servers.',
        }),
      ],
      core: ['quiz-target-utilization', 'worked-cache-sizing', 'est-servers', 'spot-utilization', 'explain-capacity'],
    },
  },
};

// ---------- api-data-model (from 54) ----------

const apiDataModel = {
  lessons: {
    'api-sketch': {
      cut: ['parse-path', 'validate-endpoint', 'api-load', 'mini-router', 'lint-api', 'parsons-parse-path'],
      add: [
        reviewEx({
          slug: 'review-api-sketch',
          title: 'Review: a seat-booking API sketch',
          prompt: 'A candidate wrote this API sketch for seat booking. Flag each problem and pick its category.',
          code: [
            '// Seat booking API (sketch)',
            "app.get('/getSeats/:eventId', listSeats);        // every seat of the event in one response",
            "app.post('/events/:id/holds', createHold);       // body: { seatId }; the hold expires in 10 minutes",
            "app.post('/holds/:id/confirm', confirmHold);     // charges the card, then books the seat",
            "app.get('/events/:id/seats', listSeatPage);      // ?offset=&limit=, and limit has no maximum",
            "app.delete('/holds/:id', releaseHold);           // anyone who knows a hold id may release it",
          ].join('\n'),
          issues: [
            { match: "'/getSeats/:eventId'", category: 'naming', note: 'A verb in the path, and it duplicates the paginated list below. Resources are nouns: GET /events/:id/seats.' },
            { match: "'/holds/:id/confirm'", category: 'bug', note: 'Confirm charges a card but takes no Idempotency-Key: a double submit or a client retry charges twice.' },
            { match: 'limit has no maximum', category: 'performance', note: 'An unbounded limit lets one request read every seat of a 50,000-seat stadium. Cap it, and prefer a cursor to an offset.' },
            { match: 'anyone who knows a hold id', category: 'security', note: 'Releasing a hold needs an ownership check: only the user who placed it (or an admin) may release it.' },
          ],
          explanation: 'Sketching the API first is where these problems are cheapest to catch: retry safety on the one endpoint that charges money, bounded lists, ownership on every write, and nouns for resources.',
          skills: ['api-design', 'code-review'],
        }),
        explain({
          slug: 'explain-api-first',
          title: 'Explain: the API before the boxes',
          prompt: 'In 2–3 sentences, explain why you write the core API before drawing boxes, and what each endpoint should show.',
          solution: 'The API pins the requirements down: each endpoint names the resource and method, the request and response, the status codes, an idempotency key for retried writes, and pagination for lists. Boxes drawn before that are guesses, and many mid-level rounds are mostly an API and data-model round anyway.',
          rubric: [
            ['pins', 'Says the API pins down the requirements before the architecture.'],
            ['endpoint', 'Lists what an endpoint shows: method and resource, payloads, statuses, idempotency, pagination.'],
            ['why', 'Says mid-level rounds are often API and data-model rounds.'],
          ],
          hints: ['Which endpoint would cost money if it ran twice?'],
          explanation: 'The API is the contract the rest of the design serves; writing it first exposes the hard endpoint early.',
          skills: ['api-design', 'interviewing'],
        }),
        upgrade({
          slug: 'upgrade-api-first',
          ideaId: I('api-data-model', 'api-before-boxes'),
          title: 'the booking API',
          question: 'What does the API look like for booking a seat?',
          mid: 'POST /events/:id/holds to hold a seat, POST /holds/:id/confirm to book it, GET /events/:id/seats to list availability with cursor pagination, and DELETE /holds/:id to release a hold.',
          solution: 'Holds, confirm, a paginated seat list and release, as above. The risky endpoint is confirm: a double submit or a retry must not book or charge twice, so it takes an Idempotency-Key, and the holds table has a unique constraint on the seat with an expiry. A second confirm returns the first result, and a confirm on an expired hold returns 409.',
        }),
        upgrade({
          slug: 'upgrade-ids-cursors',
          ideaId: I('api-data-model', 'ids-cursors-errors-early'),
          title: 'pagination and errors',
          question: 'Tell me about pagination and errors in your API.',
          mid: 'Lists use cursor pagination with a limit, and errors return a JSON body with a code and a message.',
          solution: 'Cursor pagination with a capped limit, and a JSON error body with a code and a message. The cursors are opaque (base64 of created_at and id), so we can change the sort internals without breaking anyone, and ids are stable strings, never row positions. That matters most for mobile: an app installed a year ago keeps working because it never parses a cursor or assumes an id format.',
        }),
      ],
      core: ['quiz-hold-seat', 'worked-library-api', 'route-conflicts', 'review-api-sketch', 'explain-api-first'],
    },
    'data-model-sketch': {
      cut: ['table-bytes', 'partition-skew', 'review-schema'],
      patch: { 'uncovered-patterns': dropReviewOf },
      add: [
        explain({
          slug: 'explain-data-model',
          title: 'Explain: tables from access patterns',
          prompt: 'In 2–3 sentences, explain how you derive tables and indexes in a design round.',
          solution: 'List the access patterns first, then choose the tables, keys and indexes that serve each one, such as an index on (article_id, created_at) for the newest comments of an article. Add the unique constraints that make an invariant impossible to break, because the data model is where most design mistakes are made.',
          rubric: [
            ['patterns', 'Starts from the access patterns and gives an index that serves one.'],
            ['constraints', 'Uses unique or other constraints to enforce invariants.'],
            ['why', 'Says the data model is where most design mistakes are made.'],
          ],
          hints: ['Which query runs on every page load?'],
          explanation: 'Tables follow queries. A model drawn from nouns alone usually misses the index the hot query needs.',
          skills: ['data-modeling'],
        }),
        upgrade({
          slug: 'upgrade-data-model',
          ideaId: I('api-data-model', 'model-from-access-patterns'),
          title: 'the comments model',
          question: 'What is your data model for comments?',
          mid: 'A comments table with id, article_id, user_id, body and created_at, and an index on (article_id, created_at) for the newest-first list on each article.',
          solution: 'A comments table with an index on (article_id, created_at) for the newest-first list. The invariants go into constraints: a user can like a comment once, so likes have the primary key (comment_id, user_id); and a reply must belong to the same article, enforced by a composite foreign key on (parent_id, article_id). Double likes and cross-article replies are then impossible, not just checked in code.',
        }),
      ],
      core: ['quiz-index-order', 'worked-comments-model', 'index-serves', 'output-prefix', 'explain-data-model'],
    },
  },
};

// ---------- tradeoffs (from 54) ----------

const tradeoffs = {
  lessons: {
    'articulating-tradeoffs': {
      cut: ['score-options', 'serial-availability', 'parallel-availability', 'downtime-per-year', 'decide', 'parsons-composite'],
      add: [
        estimateEx({
          slug: 'est-chain-downtime',
          title: 'Estimate: downtime of a synchronous chain',
          prompt: 'A checkout request passes through **4 services in series**, each **99.9%** available, failing independently. **Estimate the minutes of checkout downtime in a 30-day month.**',
          unit: 'minutes/month',
          answer: 173,
          tolerance: { factor: 2 },
          chain: '- 0.999^4 ≈ 0.996: the chain is up 99.6% of the time.\n- 0.4% of 30 days × 1,440 min = 0.004 × 43,200 ≈ 173 minutes.',
          decides: 'About three hours of failed checkouts a month is too much: make the calls that can lag asynchronous, so fewer services sit on the synchronous path.',
          skills: ['estimation', 'reliability'],
        }),
        explain({
          slug: 'explain-tradeoff',
          title: 'Explain: a trade-off that counts as evidence',
          prompt: 'In 2–3 sentences, explain how to state a design trade-off so that it counts as evidence.',
          solution: 'Name both options and the cost of each, then the factor that decides it here and what would make you switch: "Postgres over Cassandra: we give up easy write scaling and keep transactions; at 1k writes a second one primary is plenty, and past 20k we revisit." That sentence is what interviewers write down.',
          rubric: [
            ['both', 'Names both options and the cost of each.'],
            ['decider', 'Gives the deciding factor here and what would make you switch.'],
            ['why', 'Says this sentence shape is what interviewers record as evidence.'],
          ],
          hints: ['What number would make you change your mind?'],
          explanation: 'A choice without its cost and its reversal condition reads as pattern-matching.',
          skills: ['system-design', 'interviewing'],
        }),
        upgrade({
          slug: 'upgrade-tradeoff',
          ideaId: I('tradeoffs', 'tradeoff-sentence'),
          title: 'Postgres or DynamoDB',
          question: 'Why Postgres and not DynamoDB?',
          mid: 'Postgres gives us transactions and flexible queries, which bookings need. DynamoDB scales writes more easily but makes multi-row transactions and ad-hoc reports harder.',
          solution: 'Postgres for transactions and ad-hoc queries; DynamoDB would scale writes more easily but make multi-row transactions and reports harder. The deciding factor is the write rate: about 800 writes a second at peak, far below one primary\'s limit. I would switch when sustained writes pass about 10,000 a second or one tenant outgrows a machine, and that number is on our capacity dashboard.',
        }),
        upgrade({
          slug: 'upgrade-rejected-option',
          ideaId: I('tradeoffs', 'name-the-rejected-option'),
          title: 'the queue you chose',
          question: 'You put a queue between checkout and email. Did you consider alternatives?',
          mid: 'Yes, calling the email service directly. I rejected it because it couples checkout to the email service\'s availability.',
          solution: 'Yes, a direct call, rejected because it couples checkout to email availability. The direct call would be right if the email had to exist before we answer, for example a legal receipt that must be sent for the order to be final; then I would call synchronously with a short timeout and a fallback. Nothing in this prompt says that, so the queue stays.',
        }),
      ],
      core: ['quiz-best-tradeoff', 'worked-consistency-choice', 'est-chain-downtime', 'output-chain', 'explain-tradeoff'],
    },
    'deep-dives': {
      cut: ['budget-check', 'blast-radius', 'parsons-finish-time'],
      add: [
        explain({
          slug: 'explain-deep-dive',
          title: 'Explain: where to go deep',
          prompt: 'In 2–3 sentences, explain how you choose where to go deep in a design round.',
          solution: 'Go deep where the design can fail: the bottleneck the estimates point at, or the correctness risk such as double booking or a lost payment, not the component you know best. Propose it yourself and say why it is the risk, because depth on an easy part reads as avoidance.',
          rubric: [
            ['risk', 'Chooses the bottleneck or the correctness risk.'],
            ['propose', 'Proposes the deep dive and says why that part is the risk.'],
            ['why', 'Says depth on the wrong part reads as avoidance.'],
          ],
          hints: ['Which part breaks first at ten times the load?'],
          explanation: 'The deep dive is where depth is scored. Choosing it well is itself evidence.',
          skills: ['system-design', 'interviewing'],
        }),
        upgrade({
          slug: 'upgrade-deep-dive',
          ideaId: I('tradeoffs', 'deep-dive-the-risk'),
          title: 'where to go deeper',
          question: 'Where would you like to go deeper?',
          mid: 'The booking service, since that is where the seat inventory is updated.',
          solution: 'The booking service, and I would propose it before you ask, with the reason: on-sale for a popular show means thousands of requests for the same 500 seats within seconds, which is both the bottleneck and the correctness risk (double booking). So the deep dive is the hold, confirm and expiry path, with the row-level locking, and the waiting room in front of it.',
        }),
      ],
      core: ['quiz-deep-dive-pick', 'worked-bottleneck-10x', 'critical-path', 'spot-fanout-ignored', 'explain-deep-dive'],
    },
  },
};

// ---------- scorecard ----------

const scorecard = {
  lessons: {
    'the-scorecard': {
      cut: ['score-round', 'level-for', 'depth-rung'],
      add: [
        branchEx({
          slug: 'branch-debrief',
          title: 'Debugging session: turn interview notes into a level',
          prompt: 'You are the interviewer. Your notes from a 45-minute round: *"Asked about scale and 10x events. Drew API, Postgres and a queue. Said: we\'ll use Kafka because it scales. Deep dive on seat holds with row locks and expiry. No failure modes. Summarized at each phase."*',
          resolution: 'Evidence is sorted by dimension, the missing senior item is named, and the feedback says exactly what would raise the level.',
          steps: [
            { text: 'You fill in the depth dimension first.', question: 'Which note is the strongest evidence of depth?', options: [
              { text: '"We\'ll use Kafka because it scales"', result: 'A tool named with a slogan is evidence against trade-off skill, not for depth.' },
              { text: 'Summarized at each phase', result: 'That is communication evidence, a different dimension.' },
              { text: 'Deep dive on seat holds with row locks and expiry', correct: true, result: 'A mechanism with its cost (contention on hot rows): clear depth evidence.' },
            ] },
            { text: 'Failure modes were never discussed.', question: 'How does that affect the level?', options: [
              { text: 'It caps the answer at mid: the senior bar needs at least one failure walked', correct: true, result: 'You write "Senior bar: failure modes missing".' },
              { text: 'It does not matter, because the design was correct', result: 'The rubric scores evidence, not correctness alone; that senior item has none.' },
              { text: 'It means the candidate fails the round', result: 'Every mid-bar item has evidence; failing them would mis-calibrate the round.' },
            ] },
            { text: 'Now the written feedback.', question: 'What do you write?', options: [
              { text: '"Good job overall."', result: 'The candidate cannot act on it, and the hiring committee cannot calibrate from it.' },
              { text: '"Strong scoping and deep dive; to reach senior, walk one failure per component and give a reason with every tool."', correct: true, result: 'Specific, tied to the dimensions, and actionable.' },
              { text: '"Should have used Kafka differently."', result: 'A comment about a tool, not about the evidence the rubric asks for.' },
            ] },
          ],
          explanation: 'Seeing the round from the interviewer\'s side shows why reasons and failure modes must be said out loud: only what is heard can be written in a dimension\'s box.',
          skills: ['interviewing'],
        }),
        explain({
          slug: 'explain-evidence',
          title: 'Explain: how a design round is recorded',
          prompt: 'In 2–3 sentences, explain how interviewers record a design round, and what that means for how you talk.',
          solution: 'Interviewers write evidence per dimension (problem exploration, design, trade-offs, depth, communication), and only what they hear can be written down. So reasoning has to be said out loud, with a structure they can follow, because good thinking done in silence scores as no evidence.',
          rubric: [
            ['dimensions', 'Names evidence recorded per dimension.'],
            ['out-loud', 'Says reasoning must be spoken, in a structure the interviewer can follow.'],
            ['why', 'Says silent good thinking scores as no evidence.'],
          ],
          hints: ['What can the interviewer write if you think in silence?'],
          explanation: 'The scorecard is the reason for every "say it out loud" habit in this course.',
          skills: ['interviewing'],
        }),
        upgrade({
          slug: 'upgrade-evidence',
          ideaId: I('scorecard', 'evidence-per-dimension'),
          title: 'walk me through it',
          question: '(The candidate drew a good design in silence) Walk me through it.',
          mid: 'Sure: the client calls the API, which writes to Postgres and publishes to a queue, and workers read the queue and send the emails.',
          solution: 'Client to API, API to Postgres and a queue, workers sending emails. I would signpost the evidence as I go: "For requirements, we agreed on 2k writes a second. For trade-offs, I picked a queue over a direct call because email can lag. For depth, let me walk the worker\'s failure path." Each part tells the interviewer which box of the scorecard it belongs in.',
        }),
        upgrade({
          slug: 'upgrade-structure',
          ideaId: I('scorecard', 'structure-not-volume'),
          title: 'summarize your design',
          question: 'Can you summarize your design?',
          mid: 'It has three parts: the API, the database and the background workers. I will go through each in turn and then talk about scaling.',
          solution: 'Three parts, the API, the database and the workers, then scaling. I keep that agenda visible on the board and tick it off, so after a detour into caching I can say "back to item three, the workers" instead of restarting. Short, structured answers leave time for depth, which is where the evidence is.',
        }),
      ],
      core: ['quiz-evidence-notes', 'worked-notes-to-level', 'spot-gate-check', 'branch-debrief', 'explain-evidence'],
    },
    'down-level-patterns': {
      cut: ['output-lint', 'lint-answer', 'talk-ratio', 'unfinished-sections', 'down-level-report'],
      add: [
        explain({
          slug: 'explain-down-level',
          title: 'Explain: what gets an answer down-levelled',
          prompt: 'In 2–3 sentences, explain the habits that get a design answer down-levelled, and how to avoid them.',
          solution: 'Answers are down-levelled for naming tools without reasons, skipping requirements, ignoring failure modes and waiting to be led. Give a reason with every choice, start from requirements and numbers, walk one failure per component and propose the next step yourself; knowing the patterns is the fastest way to avoid them.',
          rubric: [
            ['patterns', 'Names at least three of the patterns (tools without reasons, no requirements, no failure, waiting to be led).'],
            ['fixes', 'Gives the habit that avoids each.'],
            ['why', 'Says knowing the patterns is the fastest way to avoid them.'],
          ],
          hints: ['What does "we will use Kafka" leave out?'],
          explanation: 'Most down-levels come from a handful of habits, and each has a short, practicable fix.',
          skills: ['interviewing'],
        }),
        upgrade({
          slug: 'upgrade-down-level',
          ideaId: I('scorecard', 'down-level-patterns'),
          title: 'why Kafka',
          question: '(After the candidate said "We will use Kafka") Why Kafka?',
          mid: 'Kafka, because we need to decouple checkout from the downstream consumers, and it handles high throughput.',
          solution: 'Let me correct that: at 300 events a second we do not need Kafka\'s throughput, and a Postgres outbox with a worker gives the same decoupling with one less system to run. I caught myself naming a tool before the requirement; the requirement is reliable delivery to three consumers, and the outbox meets it.',
        }),
      ],
      core: ['quiz-diagnose-boxes', 'worked-rewrite-paragraph', 'match-pattern-habit', 'explain-down-level'],
    },
  },
};

// ---------- driving ----------

const driving = {
  lessons: {
    'scoping-phasing': {
      cut: ['parsons-v1-closure', 'phase-plan', 'assumption-ledger', 'rescope'],
      add: [
        explain({
          slug: 'explain-scope',
          title: 'Explain: driving the scope',
          prompt: 'In 2–3 sentences, explain how you drive the scope of a vague design prompt.',
          solution: 'Propose the scope instead of asking the interviewer to choose: state the core features and assumptions, design a v1 that would ship, then say what changes at ten times the scale. A one-sentence check keeps the interviewer aligned, and driving like this is one of the clearest senior signals.',
          rubric: [
            ['propose', 'Proposes scope and assumptions instead of asking the interviewer to decide.'],
            ['phase', 'Phases the design: a v1 that ships, then what changes at scale.'],
            ['why', 'Says driving the round is one of the clearest senior signals.'],
          ],
          hints: ['Who decides what is in scope?'],
          explanation: 'A vague prompt is an invitation to drive. Asking "what should I build?" hands the round back to the interviewer.',
          skills: ['interviewing'],
        }),
        upgrade({
          slug: 'upgrade-scope',
          ideaId: I('driving', 'propose-scope-and-phases'),
          title: 'a Notion-like editor',
          question: 'Design a Notion-like editor.',
          mid: 'I will scope it to pages with text blocks, sharing with other users and real-time co-editing, and leave comments and search out for now. Is that OK?',
          solution: 'Pages with text blocks, sharing and co-editing, without comments and search for now, and I would phase it. The v1 that could ship in a quarter is single-editor pages with autosave and sharing, with last-write-wins per block. Co-editing comes in v2, triggered when more than a few percent of edits overlap on the same block; that is when we move to operational transforms or CRDTs.',
        }),
        upgrade({
          slug: 'upgrade-time-cuts',
          ideaId: I('driving', 'time-checks-and-cuts'),
          title: 'minute 30',
          question: '(At minute 30, the candidate is still on the data model) Where are we?',
          mid: 'We are at 30 minutes, so I will speed up: let me quickly finish the tables and then do the high-level design.',
          solution: 'We are at 30 minutes, so I will cut, and by risk rather than by order: the admin and reporting tables can wait, but the booking path is where the correctness risk is, so I go straight to it and keep the last five minutes for failures. I say the cut out loud, so you know it is a choice and not a gap.',
        }),
      ],
      core: ['quiz-propose-assumptions', 'worked-scope-notion', 'match-assumption-decision', 'explain-scope'],
    },
    'redirects-pushback': {
      cut: ['spot-replan-drop', 'replan', 'pushback-response'],
      patch: { 'worked-queue-pushback': dropReviewOf },
      add: [
        branchEx({
          slug: 'branch-redirect',
          title: 'Debugging session: "skip that"',
          prompt: 'Minute 18 of a URL-shortener round. You are explaining the database schema when the interviewer says: **"Let\'s skip that. Tell me how redirects stay fast at 100k requests a second."**',
          resolution: 'You re-planned out loud, weighed the pushback with a reason instead of caving or digging in, and turned the last question into a requirement (hot keys) that changed the design visibly.',
          steps: [
            { text: 'Your schema has two more tables to go.', question: 'What is your first move?', options: [
              { text: 'Finish the schema first: it only takes two more minutes', result: 'Five minutes later the interviewer cuts in again and writes "hard to redirect".' },
              { text: 'Ask why they want to skip the schema', result: 'They repeat the question; you spent a minute and some goodwill.' },
              { text: 'Park the schema out loud and move to the redirect path', correct: true, result: '"Sure, I will park the schema; redirects are the hot path." You have 20 minutes for it.' },
            ] },
            { text: 'You propose a CDN, then a cache from short code to URL, then Postgres. The interviewer asks: "Why not just put everything in Redis?"', question: 'How do you answer?', options: [
              { text: '"You are right, let\'s use Redis only."', result: 'You dropped durability without weighing it; caving reads as weak judgment.' },
              { text: 'Weigh it: Redis-only is simpler, but losing it loses links, so Postgres stays the source', correct: true, result: 'The interviewer pushes once more, and you hold with the durability reason.' },
              { text: '"No, Redis is wrong for this."', result: 'Digging in without a reason: the interviewer notes "defensive".' },
            ] },
            { text: '"What if one link goes viral, at 50k requests a second for a single code?"', question: 'What do you do?', options: [
              { text: 'Say Redis handles 100k a second, so it is fine', result: 'One key lives on one shard, which takes all of it; the interviewer asks about hot keys again.' },
              { text: 'Add more Postgres read replicas', result: 'Cached codes never reach Postgres, so this misses the bottleneck.' },
              { text: 'Name the hot-key requirement and cache that redirect at the CDN with a short TTL', correct: true, result: 'The origin now sees a trickle for the viral code, and the design changed where everyone can see it.' },
            ] },
          ],
          explanation: 'A redirect is a request to re-plan, and pushback is a test of judgment. Neither means you were wrong: acknowledge, weigh, and update the design out loud when the question reveals a new requirement.',
          skills: ['interviewing'],
        }),
        explain({
          slug: 'explain-pushback',
          title: 'Explain: answering pushback',
          prompt: 'In 2–3 sentences, explain how to respond when the interviewer pushes back on a design choice.',
          solution: 'Restate the concern to show you heard it, weigh it against your reason, then either adjust the design visibly or defend the choice with that reason. Do not cave at the first push and do not dig in, because interviewers push to see judgment, not to signal that you are wrong.',
          rubric: [
            ['restate', 'Restates the concern before answering.'],
            ['weigh', 'Weighs it, then adjusts visibly or defends with a reason.'],
            ['why', 'Says interviewers push to see judgment, not to say you are wrong.'],
          ],
          hints: ['What did the question reveal about their concern?'],
          explanation: 'Pushback is one of the richest sources of judgment evidence in a round.',
          skills: ['interviewing'],
        }),
        upgrade({
          slug: 'upgrade-pushback',
          ideaId: I('driving', 'handle-pushback'),
          title: 'just use a cache',
          question: 'Why not just use a cache for the seat counts?',
          mid: 'A cache would serve reads faster, but the seat counts must be exact at checkout, so I would keep the database as the source of truth and maybe cache the browse view.',
          solution: 'The counts must be exact at checkout, so the database stays the source of truth. Your question suggests browse traffic is the worry; is that it? If 95% of on-sale traffic is browsing, I would change the design visibly: the event page shows cached availability refreshed every few seconds, and only the hold step reads the database, which cuts its load by about 20 times.',
        }),
      ],
      core: ['quiz-skip-that', 'worked-queue-pushback', 'match-redirect-response', 'branch-redirect', 'explain-pushback'],
    },
  },
};

// ---------- project-deep-dive ----------

const STORY_MODEL = [
  '## Build log',
  '',
  '| Date | Step | Checks | Commit |',
  '|---|---|---|---|',
  '| 2026-10-02 | 3. Create and read | 9/9 | a41c2e0 add POST /tasks |',
  '| 2026-10-05 | 6. Delete | 14/14 | 7d02b11 soft delete with restore |',
  '| 2026-10-09 | 8. Auth | 21/21 | c9e7f40 session cookie, owner checks |',
  '| 2026-10-12 | 9. Tests | 33/33 | e118a5d supertest suite, 33 cases |',
  '',
  '## Context',
  'A task API I built step by step: 10 steps over 11 days, 33 tests by the end.',
  '',
  '## Constraint',
  'Every write had to be safe for a user who is not the owner, and a deleted task had to be restorable for 30 days.',
  '',
  '## Decision',
  'Soft delete with a deleted_at column, and every query scoped by owner in one repository function.',
  '',
  '## Alternative',
  'A hard delete plus an archive table: simpler queries, but restore becomes a copy between tables. I rejected it because restore was a requirement.',
  '',
  '## Result',
  'All 33 checks pass, including the cross-user 404 tests that failed twice in step 8 before the owner scope moved into the repository. Next time I would add the scope on day one.',
].join('\n');

const projectDeepDive = {
  lessons: {
    'project-story': {
      cut: ['story-check', 'impact', 'ownership-ratio'],
      add: [
        writtenEx({
          slug: 'written-story-from-build-log',
          title: 'Project-story builder: tell the story of your own build',
          prompt: 'Pick a project you built on the Projects page (task-api, inventory-api, task-web or ship-it). In its folder run **`bf log`** (or `bf log --out log.md`) and paste the output under **Build log**. Then tell that project as an interview story in five parts, using **your own numbers** from the log and your code (steps done, checks passing, dates, commits): **Context, Constraint, Decision, Alternative** (what you rejected, and why) and **Result**. Aim for a story you can tell in two minutes, then say it out loud once.',
          starter: '## Build log\n\n(paste the output of `bf log` here)\n\n## Context\n\n## Constraint\n\n## Decision\n\n## Alternative\n\n## Result\n',
          rubric: [
            { id: 'own-log', label: 'Pastes a real `bf log` and uses at least two numbers from it (steps, checks, dates or commits).' },
            { id: 'decision', label: 'States one real design decision from the build, the alternative rejected, and the reason for this project.' },
            { id: 'result', label: 'Ends with a checkable result (a test count, a check that now passes, a measured number) and one thing you would change.' },
          ],
          solution: STORY_MODEL,
          difficulty: 2,
          tier: 'core',
          hints: ['Which check failed before it passed? That is usually the story.', 'Numbers from your own log are ones you can defend in a drill-down.'],
          explanation: 'A story built from your own build log is one you can survive a drill-down on: every number is yours, and the failing check that turned green is a real "what went wrong and what I learned". The rubric is the story shape from this lesson.',
          skills: ['interviewing', 'communication'],
        }),
        explain({
          slug: 'explain-story',
          title: 'Explain: the shape of a project story',
          prompt: 'In 2–3 sentences, explain the shape of a strong past-project story.',
          solution: 'Context and constraints first, then the decision, the alternatives you rejected and why, your own role, and the outcome with numbers someone could check. End with what you would change, because past-project rounds decide the level at many companies and a story without numbers sounds borrowed.',
          rubric: [
            ['shape', 'Gives the shape: context, constraints, decision and alternatives, role, outcome, what you would change.'],
            ['numbers', 'Uses numbers the listener can check.'],
            ['why', 'Says past-project rounds decide the level at many companies.'],
          ],
          hints: ['Which part shows it was your decision?'],
          explanation: 'The shape makes the story easy to follow and easy to probe, which is exactly what the interviewer wants to do.',
          skills: ['interviewing', 'communication'],
        }),
        upgrade({
          slug: 'upgrade-story',
          ideaId: I('project-deep-dive', 'architecture-story-shape'),
          title: 'a system you designed',
          question: 'Tell me about a system you designed.',
          mid: 'We had a nightly import that took six hours. I redesigned it as a streaming pipeline with a queue and workers, and it now finishes in 40 minutes. I led the design and two engineers built it with me.',
          solution: 'A six-hour nightly import that I redesigned as a queue-and-workers pipeline; it now takes 40 minutes, and I led the design with two engineers. I would also own the mistake: my first version parallelized per file, and one 2 GB customer file still took four hours, which the p99 job-time panel showed. Splitting files into 50k-row chunks fixed it; the lesson was to design for the largest input, not the average.',
        }),
        upgrade({
          slug: 'upgrade-numbers',
          ideaId: I('project-deep-dive', 'checkable-numbers'),
          title: 'how you knew it worked',
          question: 'How did you know your caching change worked?',
          mid: 'Latency went down a lot after we added the cache, and users stopped complaining about slow pages.',
          solution: 'Before and after, from the same dashboard over two weeks either side of the release: product-page p95 went from 1.8 s to 350 ms, database CPU at peak from 85% to 40%, and the cache hit rate settled at 92%. Support tickets about slow pages dropped from about ten a week to one.',
        }),
      ],
      core: ['quiz-choose-project', 'worked-model-story', 'match-story-section', 'written-story-from-build-log', 'explain-story'],
    },
    'drill-down': {
      cut: ['probe-coverage', 'implied-numbers', 'consistency-check'],
      add: [
        estimateEx({
          slug: 'est-implied-qps',
          title: 'Estimate: what your own story implies',
          prompt: 'In your project story you said: "We served **3M requests a day**, peaks were about **4×** the average, and our **two servers** ran at 30% CPU." The interviewer checks the numbers. **Estimate the peak requests per second your story implies.**',
          unit: 'req/s',
          answer: 140,
          chain: '- 3M / 86,400 s ≈ 35 requests/s on average.\n- × 4 at peak ≈ 140 requests/s, about 70 per server.',
          decides: 'About 140 requests a second on two servers at 30% CPU is consistent, so the story survives the check; had you claimed 5,000 a second on those two servers, the drill-down would stop right there.',
          skills: ['estimation', 'interviewing'],
        }),
        explain({
          slug: 'explain-drill-down',
          title: 'Explain: preparing for the drill-down',
          prompt: 'In 2–3 sentences, explain how to prepare a project story for an interviewer\'s drill-down.',
          solution: 'For every layer of the story know two levels more: why that database and not the alternative, what failed in production and how you found it, and how you measured the result. Interviewers drill to find where a story stops being yours, and a borrowed story breaks after one or two follow-ups.',
          rubric: [
            ['deeper', 'Knows two levels deeper: why this choice, what failed, how it was measured.'],
            ['numbers', 'Has numbers that hold up when checked.'],
            ['why', 'Says the drill-down exposes borrowed stories quickly.'],
          ],
          hints: ['What would you answer to "why not the other option?"'],
          explanation: 'Drill-downs test ownership. Preparing the second and third "why" is what makes the first answer credible.',
          skills: ['interviewing'],
        }),
        upgrade({
          slug: 'upgrade-drill-down',
          ideaId: I('project-deep-dive', 'two-levels-deeper'),
          title: 'why Redis',
          question: 'Why did you pick Redis for that?',
          mid: 'We needed fast reads for sessions. Redis is in memory and easy to run, and the team already used it.',
          solution: 'Fast session reads, an easy in-memory store the team already ran. Two levels deeper: we compared it with sticky sessions and with Postgres, which would have added about 2,000 reads a second to an already busy primary. What failed later was an eviction storm when memory hit its limit, which we found from a spike in logins; we set an eviction policy and an alert at 80% memory. I would now revisit signed cookies for most of it.',
        }),
      ],
      core: ['quiz-probe-tests', 'worked-cache-drill', 'est-implied-qps', 'spot-probe-case', 'explain-drill-down'],
    },
  },
};

// ---------- tech-leadership ----------

const techLeadership = {
  lessons: {
    'design-docs-out-loud': {
      add: [
        explain({
          slug: 'explain-alternatives',
          title: 'Explain: alternatives the way a design doc presents them',
          prompt: 'In 2–3 sentences, explain how to present alternatives the way a design doc would.',
          solution: 'State the criteria first, such as latency, cost, effort and risk, then compare two or three real options against them and finish with a recommendation and its main risk. That shape shows you can lead a decision, not just make one, and it answers "why not X?" before anyone asks.',
          rubric: [
            ['criteria', 'States criteria before comparing options.'],
            ['recommend', 'Compares real options and ends with a recommendation and its risk.'],
            ['why', 'Says it shows you can lead a decision, not just make one.'],
          ],
          hints: ['What would the reader need to disagree with you productively?'],
          explanation: 'Criteria turn a debate about preferences into a comparison anyone can check.',
          skills: ['communication', 'architecture-decisions'],
        }),
        upgrade({
          slug: 'upgrade-alternatives',
          ideaId: I('tech-leadership', 'alternatives-with-criteria'),
          title: 'choosing search',
          question: 'How would you present the choice of a search solution to your team?',
          mid: 'I would write a short doc comparing Postgres full-text search, Elasticsearch and a hosted search service against latency, cost, effort and operational risk, and recommend one.',
          solution: 'A short doc comparing Postgres full-text search, Elasticsearch and a hosted service on latency, cost, effort and operational risk, with a recommendation. I would also name who must agree (the search team lead and the on-call owner) and set a decision date. The doc ends with how we revisit it: if search p95 passes 300 ms or we need typo tolerance, we reopen it, with the hosted option already priced.',
        }),
        upgrade({
          slug: 'upgrade-decide-in-writing',
          ideaId: I('tech-leadership', 'decide-in-writing'),
          title: 'the meeting loop',
          question: 'Your team keeps meeting about the same decision. What do you do?',
          mid: 'Write a short design doc with the options and a recommendation, share it with the reviewers, and ask for comments by a date.',
          solution: 'A short doc with the options and a recommendation, comments due by a date. It names the decision owner up front, me or the tech lead, so comments inform the decision instead of reopening it. After the date the owner decides in writing, and the doc keeps the alternatives and any dissent, which ends the meeting loop.',
        }),
      ],
      core: ['quiz-options-shape', 'worked-options-out-loud', 'match-doc-section', 'explain-alternatives'],
    },
    'influence-migrations': {
      cut: ['migration-burndown', 'exception-policy'],
      add: [
        estimateEx({
          slug: 'est-migration-weeks',
          title: 'Estimate: when the migration ends',
          prompt: 'Fourteen teams must move off an old auth library. **Six finished in the last 4 weeks.** The **8 that remain** own the largest services, with about **twice the work** each. **Estimate the weeks until the last team finishes.**',
          unit: 'weeks',
          answer: 11,
          tolerance: { factor: 1.5 },
          chain: '- Pace so far: 6 teams in 4 weeks = 1.5 team-sized units a week.\n- Remaining work: 8 teams × 2 = 16 units.\n- 16 / 1.5 ≈ 11 weeks.',
          decides: 'About 11 weeks puts the sunset date in next quarter, not this one: announce the real date now and give the two largest teams dedicated help.',
          skills: ['estimation', 'leadership'],
        }),
        explain({
          slug: 'explain-influence',
          title: 'Explain: disagreements and migrations',
          prompt: 'In 2–3 sentences, explain how you resolve a technical disagreement and run a migration across teams.',
          solution: 'Agree on the criteria, then settle the disagreement with data or a short prototype instead of seniority. A cross-team migration needs an owner per team, milestones with a burndown, an exception process and a sunset date for the old path; these are the stories senior behavioural rounds probe.',
          rubric: [
            ['evidence', 'Resolves disagreement with agreed criteria and data or a prototype.'],
            ['migration', 'Runs a migration with owners, milestones or a burndown, and a sunset date.'],
            ['why', 'Says senior and staff behavioural rounds probe exactly this.'],
          ],
          hints: ['What would make the other side change its mind?'],
          explanation: 'Influence without authority is evidence, criteria and a plan that people can track.',
          skills: ['leadership', 'communication'],
        }),
        upgrade({
          slug: 'upgrade-influence',
          ideaId: I('tech-leadership', 'influence-with-evidence'),
          title: 'a time you disagreed',
          question: 'Tell me about a time you disagreed with a technical decision.',
          mid: 'I disagreed with moving to microservices. I built a small benchmark showing that our bottleneck was the database, not the monolith, and we agreed to fix the queries first.',
          solution: 'I disagreed with a move to microservices, benchmarked it, showed the bottleneck was the database, and we fixed the queries first. I would add how I changed my own mind: I had also argued against splitting out billing, but the deploy-conflict data I collected showed billing blocked releases twice a week, so I proposed that one split myself. The criteria we agreed on decided both questions, not who argued harder.',
        }),
      ],
      core: ['quiz-disagree-shape', 'worked-disagreement-story', 'est-migration-weeks', 'explain-influence'],
    },
  },
};

// ---------- calibration ----------

const calibration = {
  lessons: {
    'grade-transcripts': {
      cut: ['agreement', 'level-distribution'],
      add: [
        branchEx({
          slug: 'branch-grade-transcript',
          title: 'Debugging session: grade the coupon answer',
          prompt: 'A candidate\'s answer to "Design a coupon service", in full: *"Coupons live in Postgres with a unique code. Redemption is POST /coupons/:code/redeem. We check that the coupon is valid and then decrement uses_left. We cache coupon lookups in Redis. For Black Friday we add more servers."*',
          resolution: 'You found the prompt\'s hard part, cited the line that misses it, and wrote a level with one concrete change.',
          steps: [
            { text: 'Before grading, name what the answer must get right.', question: 'What is the hard part of this prompt?', options: [
              { text: 'Choosing between Redis and Memcached', result: 'A tool choice with no correctness stakes: not the hard part.' },
              { text: 'Concurrent redemptions of a limited coupon racing on the check, then decrement', correct: true, result: 'Two requests can both see uses_left = 1 and both redeem.' },
              { text: 'The URL format of the redeem endpoint', result: 'Style: it changes nothing about correctness or scale.' },
            ] },
            { text: 'Now look at how the answer treats that hard part.', question: 'How does it do?', options: [
              { text: 'Fine, because Postgres is transactional', result: 'A transaction at READ COMMITTED does not stop the race.' },
              { text: 'Fine, because the Redis cache makes redemption fast', result: 'Fast and wrong: the cache can make the race worse.' },
              { text: 'Missing: "check, then decrement" is a lost update without a conditional UPDATE or a lock', correct: true, result: 'You cite the line "We check that the coupon is valid and then decrement uses_left".' },
            ] },
            { text: 'Write the grade.', question: 'Which level and change do you write?', options: [
              { text: 'Below mid on correctness; the change: one conditional UPDATE … WHERE uses_left > 0', correct: true, result: 'Specific, cited and actionable.' },
              { text: 'Senior: the design covers every component', result: 'It misses the one correctness risk of the prompt.' },
              { text: 'Mid; the change: add a message queue', result: 'A queue does not fix the race and adds a box without a reason.' },
            ] },
          ],
          explanation: 'Calibration starts from the prompt\'s hard part. Grading what an answer covers, instead of whether it handles that part, is how self-grades drift upward.',
          skills: ['interviewing'],
        }),
        explain({
          slug: 'explain-mid-senior',
          title: 'Explain: the mid-to-senior delta',
          prompt: 'In 2–3 sentences, explain what separates a passing mid-level design answer from a senior one.',
          solution: 'A mid answer is correct but shallow: the right components and a sensible data model. A senior answer adds numbers that drive decisions, the failure modes it anticipates, how it is operated and monitored, and when to switch approach. You have to recognise that bar in a transcript to reach it.',
          rubric: [
            ['mid', 'Describes the mid answer as correct but shallow.'],
            ['delta', 'Names the senior delta: numbers, failure modes, operability, when to switch.'],
            ['why', 'Says you must recognise the bar to reach it.'],
          ],
          hints: ['What does a correct answer still leave out?'],
          explanation: 'Both answers pass; the delta is depth of evidence, not a different design.',
          skills: ['interviewing'],
        }),
        upgrade({
          slug: 'upgrade-mid-senior',
          ideaId: I('calibration', 'mid-vs-senior-delta'),
          title: 'grading your own mock',
          question: 'Here is your transcript from the mock. How would you grade it?',
          mid: 'It is a solid mid-level answer: the requirements were clear, the components and data model were right, and I explained the API.',
          solution: 'Solid mid: clear requirements, the right components and data model, a clear API. Citing lines: after minute 8 I never quantified anything (lines 40 to 75), I did not walk a single failure, and monitoring is never mentioned. So the mid bar is met and the senior bar is not; the missing evidence is one number that drives a decision, one failure mode with its mitigation, and a sentence on operability.',
        }),
        upgrade({
          slug: 'upgrade-rubric-language',
          ideaId: I('calibration', 'grade-in-rubric-language'),
          title: 'grade it against the rubric',
          question: 'Grade this answer against the rubric.',
          mid: 'It covered the requirements and the high-level design well, but it was weak on failure modes and trade-offs.',
          solution: 'In rubric terms, with lines: requirements met (lines 3 to 9, scale and read/write mix); trade-offs partial (line 22 names Redis against Postgres but gives no deciding factor); failure modes missing (no line); operability missing. That took about three minutes, and it gives a concrete target for the next practice round.',
        }),
      ],
      core: ['quiz-level-search-weak', 'worked-grade-cms', 'match-excerpt-dimension', 'branch-grade-transcript', 'explain-mid-senior'],
    },
    'upgrade-answers': {
      cut: ['delta-checklist', 'prioritize-deltas'],
      add: [
        explain({
          slug: 'explain-upgrade',
          title: 'Explain: upgrading without lengthening',
          prompt: 'In 2–3 sentences, explain how you upgrade a mid-level answer without making it longer.',
          solution: 'Add the missing evidence: a number that decides something, a failure mode with its mitigation, how the system is operated, and how it evolves. Cut weak sentences to make room, because length is not depth and a senior answer still has to fit the time budget.',
          rubric: [
            ['add', 'Adds numbers, failure modes, operability and evolution.'],
            ['cut', 'Cuts weak content to stay within the time budget.'],
            ['why', 'Says length is not depth.'],
          ],
          hints: ['Which sentence of the mid answer earned nothing?'],
          explanation: 'This is the skill the mock reveal trains: the same two minutes, more evidence.',
          skills: ['interviewing'],
        }),
        upgrade({
          slug: 'upgrade-upgrade',
          ideaId: I('calibration', 'upgrade-an-answer'),
          title: 'the notification fan-out',
          question: 'Upgrade your answer on the notification fan-out.',
          mid: 'Fan-out happens in workers that read from a queue and send through the providers, with retries.',
          solution: 'Workers read the queue and send through providers, and I would add, and cut: "about 2,000 sends a second at peak; each provider gets its own queue, so one outage does not block the others; a send is deduplicated on (notification id, channel); queue age over a minute pages someone." I would drop my paragraph about the provider APIs, which earned nothing, so it still fits two minutes.',
        }),
      ],
      core: ['quiz-not-a-delta', 'worked-upgrade-numbers-cost', 'match-gap-delta', 'explain-upgrade'],
    },
  },
};

// ---------- practice lab: keep the recall deck and worked examples, plus the 54 items of the merged modules ----------

const pick = (lessonId, slugs) => {
  const l = lab54.lessons.find((x) => x.id === lessonId);
  return slugs.map((slug) => {
    const ex = l.exercises.find((e) => e.id === slug);
    if (!ex) throw new Error(`lab-54 ${lessonId}: no ${slug}`);
    return ex;
  });
};

const LAB = {
  lessons: {
    'recall-deck': { add: pick('recall-deck', ['card-lab-phases', 'card-lab-functional', 'card-lab-100m', 'card-lab-storage', 'card-lab-servers', 'card-lab-api-rules', 'card-lab-prefix', 'card-lab-availability']) },
    'worked-examples': { add: pick('worked-examples', ['worked-lab-estimate-chain', 'worked-lab-deep-dive-pivot', 'worked-lab-schema-review']) },
  },
  drop: ['parsons', 'fill-in', 'spot-the-bug', 'matching'],
};

export const PLANS = {
  framework, estimation, 'api-data-model': apiDataModel, tradeoffs,
  scorecard, driving, 'project-deep-dive': projectDeepDive, 'tech-leadership': techLeadership, calibration,
  'practice-lab': LAB,
};

/** Shape one module with its plan. */
export const wave15 = (mod) => (PLANS[mod.id] ? shape(mod, PLANS[mod.id]) : mod);
