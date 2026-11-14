// Case library, cases 13-15 (c16a, wave 15): a ticket drop, notification fan-out and live presence. Rebuilt
// from course 54's fresh prompts (merged into the method course) and course 30's feed and chat cases (archived);
// their tested drills are reused by slug with take(). Each lesson follows the library template (workTheCase).
import { lesson, module_, quiz, outputEx, writtenEx, stepsEx, estimateEx, retrieve, code } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import { rubric, BAR, workTheCase, clarifySteps, take, arrange } from './_mock.mjs';
import fresh from '../54-system-design-interview/fresh-prompts.mjs';
import newsFeed from '../30-system-design-case-studies/news-feed.mjs';
import chat from '../30-system-design-case-studies/chat-notifications.mjs';

const M = 'fresh-prompts';

// ---------- Case 13: a ticket drop ----------

const DROP_REVEAL = `

**After your attempt: what this answer had to cover**

#### Hidden requirements to surface

- No seat is ever sold twice, while a million people click at once.
- Fans are admitted roughly in arrival order, and bots must not take every seat.
- A fan who holds a seat keeps it while paying (10 minutes), and an unpaid hold returns to the pool.
- The rest of the site (other events, account pages) must keep working during the drop.

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "add servers for the spike" | a waiting room that admits at the rate the seat store and payments can serve, with the numbers |
| "check the seat is free, then sell it" | one atomic conditional take per seat (or a queue per section), so the check and the sale cannot split |
| "hold seats in the cart" | holds with an expiry, released by a job, and a signed admission token per fan |
| "block bots" | per-account and per-device admission limits, tokens that cannot be shared, and the sale isolated from the main site |

#### Common mistakes

- Letting a million clients hit the seat database directly at 10:00.
- Read-then-write seat selection, so two fans get the same seat.
- Holds that never expire, so abandoned checkouts sell the show out on paper.
- Running the drop on the same database as the rest of the site.
`;

const flashSale = arrange(lesson('flash-sale', 'Case 13: a stadium ticket drop', `
## The prompt

**Interviewer:** "Design the ticket drop for a stadium concert: 60,000 seats go on sale at 10:00, and about a million fans will be waiting."

**What you already know:** case 7 (the store) met one hot row during a flash sale; this case is the extreme version, where admission control is the design. Course 29 owns hot keys and the recap below links it.

**Recap.** A hot key (one product, one celebrity, one show) is handled by splitting or queueing that key, not by scaling the whole store ([data modeling](/lesson/system-design-fundamentals/scaling-writes/data-modeling)). The first item retrieves it before the case starts.

### Numbers (the interviewer's answer when you ask about scale)

About 1M fans, most of them arriving in the first minute; 60,000 seats; a hold lasts 10 minutes; the payment provider accepts about 500 charges per second for us.

${workTheCase('flash-sale')}
`, [
  stepsEx({
    slug: 'clarify-flash-sale',
    title: 'Clarifying questions',
    prompt: 'You have five minutes for questions. At each step, pick the question you would ask next; the interviewer\'s answer appears only after you choose.',
    steps: clarifySteps('**Interviewer:** "Design the ticket drop: 60,000 seats on sale at 10:00, about a million fans waiting. Questions?"', [
      { options: ['What does "fair" mean here: first come, first served?', 'Can fans pick a seat on a stadium map?', 'Should the sale page have a countdown animation with the artist\'s branding?'], answer: 0,
        ask: 'What does "fair" mean here: first come, first served?',
        reply: 'Roughly arrival order, and no bot farm takes half the stadium. Last time scalpers bought 40% of the seats in the first minute.' },
      { options: ['Which currencies do we sell in?', 'Do we print paper tickets?', 'What happens to a seat while a fan is entering card details?'], answer: 2,
        ask: 'What happens to a seat while a fan is entering card details?',
        reply: 'It is theirs for 10 minutes. If they do not pay, it goes back on sale, and nobody else may buy it meanwhile.' },
      { options: ['Does the drop run on the same systems as the rest of the site?', 'Can fans transfer tickets to friends after the show has sold out?', 'Do we email receipts?'], answer: 0,
        ask: 'Does the drop run on the same systems as the rest of the site?',
        reply: 'Today, yes, and the last drop took the whole site down for an hour. Other events must keep selling during a drop.' },
    ], '**What you surfaced:** fair admission with bot limits, 10-minute holds that expire, and isolation from the rest of the site. Add the one everybody assumes (never sell a seat twice) and you have the four rules.'),
    hints: ['Ask about fairness, the hold, and the blast radius.'],
    explanation: 'Fairness decides the waiting room and tokens, the hold decides expiry, and the blast radius decides isolation. Seat maps and animations change no box.',
    skills: ['system-design', 'requirements'],
  }),
  retrieve('system-design-fundamentals/scaling-writes/hot-keys', quiz({
    slug: 'retrieve-flash-hot-key',
    title: 'One show, a million clicks',
    tier: 'core',
    prompt: 'Every request in the drop touches the inventory of one show. What is the right first move?',
    options: [
      'Scale the whole database vertically for the day of the drop and scale it back afterwards, so it has headroom for everyone',
      'Treat the show as a hot key: queue or split it (sections as separate counters), and admit fans at a bounded rate',
      'Put the seat inventory in an in-memory cache and sell from the cache, writing sales back to the database later',
      'Shard the seats table by seat id across many databases',
    ],
    answer: 1,
    hints: ['Is the problem the size of the store, or one key in it?'],
    explanation: 'The load is concentrated on one key, so a bigger or sharded store does not help: every request still wants the same rows. Bound the rate at which requests reach that key (a waiting room) and split it where the domain allows (sections, price tiers), keeping the atomic take as the guarantee. Selling from a cache gives up the guarantee.',
    skills: ['system-design'],
  })),
  estimateEx({
    slug: 'est-flash-arrivals',
    title: 'Estimate the opening-minute rate',
    tier: 'core',
    prompt: 'From the numbers in the lesson: about 1M fans, most of them arriving in the first minute. **Estimate the requests per second hitting the front door in that minute** (one request per fan).',
    unit: 'requests/s',
    answer: 16700,
    chain: '- 1,000,000 fans / 60 s ≈ 16,700 requests/s\n- The seat store and the provider can serve about 500 purchases/s\n- Only 60,000 fans (6%) can get a seat at all',
    decides: 'The front door must absorb about 17k requests a second without touching inventory: a waiting room admits about 500 fans a second with signed tokens, and everyone else learns their place in line, and when the show sells out, quickly.',
    skills: ['capacity-estimation'],
  }),
  diagramEx({
    slug: 'diagram-flash-sale',
    title: 'Draw the ticket drop',
    tier: 'core',
    prompt: 'Draw the drop with the parts below (not every part belongs). Fans reach the sale API only through the waiting room. The sale API takes seats with one atomic operation in the seat inventory, and a job returns unpaid holds to the pool. The rest of the site keeps its own database and never touches the seat inventory.',
    parts: [['fan', 'client', 'Fan'], ['wait', 'service', 'Waiting room'], ['sale', 'service', 'Sale API'], ['seats', 'db', 'Seat inventory + holds'],
      ['expirer', 'worker', 'Hold expiry job'], ['site', 'service', 'Rest of the site'], ['sitedb', 'db', 'Main site DB'], ['direct', 'service', 'Direct seat endpoint (no admission)']],
    constraints: [
      { rule: 'edge', from: 'fan', to: 'wait', label: 'Fans enter through the waiting room' },
      { rule: 'before', from: 'fan', first: 'wait', then: 'sale', label: 'Fans reach the sale API only through the waiting room' },
      { rule: 'edge', from: 'sale', to: 'seats', label: 'The sale API takes seats atomically in the inventory' },
      { rule: 'edge', from: 'expirer', to: 'seats', label: 'Unpaid holds return to the pool' },
      { rule: 'noPath', from: 'site', to: 'seats', label: 'The rest of the site never touches the seat inventory' },
      { rule: 'absent', node: 'direct', label: 'No endpoint skips admission' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['fan', 'wait', 'sale', 'seats', 'expirer', 'site', 'sitedb'], flows: [
      ['fan', 'wait', 'sync', 'join the line'], ['wait', 'sale', 'sync', 'admit about 500/s with a signed token'],
      ['sale', 'seats', 'sync', 'atomic take + hold with expiry'], ['expirer', 'seats', 'sync', 'release expired holds'],
      ['fan', 'site', 'sync', 'browse other events'], ['site', 'sitedb', 'sync', 'normal traffic']] },
    hints: ['Make the waiting room the only door, and keep the drop away from everything else.'],
    explanation: 'The waiting room absorbs the opening spike and admits fans at the rate the inventory and payments can serve, handing each a signed, short-lived token. Behind it, a seat is taken by one atomic operation that also records a hold with an expiry, and a job returns unpaid holds. Running the drop on its own inventory store keeps other events selling, and an endpoint that skips admission is the one the bots find first.',
    skills: ['system-design', 'concurrency'],
  }),
  quiz({
    slug: 'api-flash-sale',
    title: 'API and data model: the admission token',
    prompt: 'The waiting room admits a fan and redirects them to the sale API. What should the admission token be?',
    options: [
      'A sequential number in the URL, so the sale API knows the fan\'s place in line and can serve them in order',
      'A short-lived token signed by the waiting room, bound to the fan\'s account and the show',
      'A cookie that says admitted=true, set by the waiting room\'s page',
      'Nothing: the sale API looks the fan up in the waiting-room database on every single request it serves',
    ],
    answer: 1,
    hints: ['What stops a bot from minting, sharing or replaying its own admission?'],
    explanation: 'A signed token lets the sale API check admission without a database call per request, and binding it to one account, one show and a few minutes stops sharing and replay. A sequential number or an admitted=true cookie can be forged; checking a database per request puts the waiting room back on the hot path.',
    skills: ['security'],
  }),
  outputEx({
    slug: 'output-flash-race',
    title: 'Check, then take',
    prompt: 'Two fans try to buy the last seat. Each request reads the stock, then both wait on a payment check, then each writes. Predict exactly what is printed.',
    code: code`
      let stock = 1;
      const sold = [];
      async function buy(fan) {
        if (stock < 1) return fan + ' sold out';
        await Promise.resolve(); // the slow payment check yields here
        stock -= 1;
        sold.push(fan);
        return fan + ' got a seat';
      }
      const results = await Promise.all([buy('ana'), buy('ben')]);
      console.log(results.join(', '));
      console.log('stock ' + stock + ', sold ' + sold.length);
    `,
    hints: ['Both checks run before either write.'],
    explanation: 'Both requests read `stock = 1` before either await finishes, so both pass the check and both write: two fans get the last seat and stock ends at -1. The fix is to make the check and the take one operation (a conditional UPDATE or a single-threaded counter), with the slow work after the seat is held.',
    skills: ['concurrency'],
  }),
  take(fresh, 'sell-atomic', { tier: 'core' }),
  take(fresh, 'hold-store'),
  retrieve('design-follow-ups/change/test-the-design', stepsEx({
    slug: 'followups-flash-sale',
    title: 'Three follow-ups: testing, failure, correctness',
    prompt: 'Three follow-ups in the course 61 structures. Predict the strong first move for each.',
    steps: [
      { text: '**Follow-up 1, change and testing.** "How do you know this holds a million fans before 10:00 on the day?"',
        question: 'What is the evidence?',
        options: ['A load test at full scale against a staging copy', 'Unit tests for the waiting room and the sale API, run on every pull request', 'Watching the first minute closely on the day'], answer: 0 },
      { text: 'Run a load test at the real arrival curve (a million virtual fans in a minute) against a production-sized environment, with fault injection on the seat store and the provider. It finds the real first bottleneck and checks that the waiting room degrades by queueing, not by erroring. **Follow-up 2, failure.** "The waiting room service crashes at 10:00:30."',
        question: 'What should fans see?',
        options: ['Their place survives: queue state is durable and signed', 'The drop restarts from the beginning at 10:05 with a new queue', 'The sale API opens to everyone'], answer: 0 },
      { text: 'Fail closed, not open: the sale API keeps refusing unadmitted requests, and the queue position lives in a durable store (or in a signed ticket the client holds), so a restarted waiting room resumes the same order. **Follow-up 3, correctness.** "How do you prove afterwards that no seat was sold twice?"',
        question: 'What do you check?',
        options: ['One sold row per seat by constraint, reconciled with payments', 'That the database reported no errors during the drop', 'That the number of fans who complained on social media was low'], answer: 0 },
      { text: 'A UNIQUE (show, seat) on sold tickets makes a double sale impossible to commit; afterwards a reconciliation joins sold seats to provider charges and flags any charge without a seat (refund) or seat without a charge (release).' },
    ],
    hints: ['Load-test the real curve, fail closed, and let a constraint plus a reconciliation prove it.'],
    explanation: 'Testing a design means load and fault tests at real scale; failure answers decide which way to fail (closed, for admission); correctness answers combine a constraint with an after-the-fact reconciliation.',
    skills: ['system-design', 'senior-signals'],
  })),
  writtenEx({
    slug: 'written-flash-sale-mock',
    title: 'Mock: the full ticket-drop answer',
    difficulty: 2,
    prompt: 'Interviewer: **"Design the ticket drop for a stadium concert: 60,000 seats go on sale at 10:00 and about a million fans will be waiting. You have 45 minutes."**\n\nWrite the answer you would give, in 10 to 14 sentences: requirements (including the ones I did not say), numbers, the waiting room, taking a seat, holds and payment, isolation, and what you would deep-dive next.',
    starter: 'Requirements (stated and hidden):\n\nNumbers:\n\nWaiting room:\n\nTaking a seat:\n\nHolds and payment:\n\nIsolation:\n\nNext deep dive:\n',
    solution:
      'Requirements: sell 60,000 seats to a million fans, plus the unstated rules: never sell a seat twice, admit fans roughly in arrival order with limits against bots, hold a seat for 10 minutes while the fan pays, and keep the rest of the site working.\n' +
      'Numbers: a million fans in a minute is about 17k requests a second at the door, while the seat store and the provider can serve about 500 purchases a second, and only 6% of fans can get a seat.\n' +
      'Waiting room: every fan joins a line served from memory and a CDN-cached page; it admits about 500 fans a second, each with a short-lived token signed for one account and one show, and per-account and per-device limits stop bot farms.\n' +
      'Taking a seat: the sale API checks the token and takes a seat with one atomic operation (a conditional update or a per-section counter), recording a hold that expires in 10 minutes; a UNIQUE (show, seat) on sold tickets backs it up.\n' +
      'Holds and payment: the fan pays on the provider page; the webhook turns the hold into a ticket idempotently, and a job returns expired holds to the pool, which the waiting room then admits more fans for.\n' +
      'Isolation: the drop runs on its own inventory store and its own capacity, so other events keep selling.\n' +
      'Next deep dive: a load test at the real arrival curve, and failing closed if the waiting room crashes.',
    rubric: rubric([
      ['mid-hidden-requirements', 'Mid bar: Surfaces the unstated rules: no double sale, fair admission with bot limits, expiring holds, isolation from the rest of the site.'],
      ['mid-waiting-room', 'Mid bar: Puts a waiting room in front that admits fans at a bounded rate.'],
      ['mid-atomic-take', 'Mid bar: Takes a seat with one atomic operation, never read-then-write.'],
      ['mid-holds', 'Mid bar: Holds expire after a fixed time and return to the pool.'],
      ['senior-numbers', 'Senior bar: Compares the arrival rate with what the inventory and the provider can serve, and sets the admission rate from it.'],
      ['senior-tokens', 'Senior bar: Uses signed, short-lived admission tokens bound to one account, and per-account or per-device limits.'],
      ['senior-isolation', 'Senior bar: Isolates the drop from the rest of the site and says how it fails (closed) if admission breaks.'],
    ]),
    hints: ['Organize around the gap between 17k arrivals a second and 500 purchases a second.'],
    explanation: 'A strong ticket-drop answer starts from the mismatch between arrival rate and serving rate and makes admission control the design; correctness then rests on one atomic take with expiring holds. The senior moves are the numbers that set the admission rate, unforgeable tokens, and isolation with a fail-closed rule.' + BAR + DROP_REVEAL,
    skills: ['system-design', 'concurrency'],
  }),
  writtenEx({
    slug: 'explain-flash-contention',
    title: 'Explain it back: a contention problem',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why is a ticket drop a contention problem rather than a capacity problem, and what are the three moves that answer it?',
    solution: 'Every request wants the same few rows (one show), so adding servers only adds contenders. The answer is to serialize per seat or section with one atomic take, put admission control in front so requests arrive at a rate the store can serve, and make the purchase idempotent so retries never double-sell.',
    rubric: rubric([
      ['why', 'Gives the why: hot rows appear in every ticketing and inventory system, and more servers only add contenders.'],
      ['serialize', 'Serializes per seat or section with one atomic take (or a queue).'],
      ['admission-idempotent', 'Adds admission control in front and makes the purchase idempotent.'],
    ]),
    hints: ['Where does the load concentrate, and what limits how fast it arrives?'],
    explanation: 'Capacity problems are solved by more of something; contention problems are solved by ordering access to the contested thing. Admission control is what turns a million simultaneous contenders into a queue the atomic take can serve.',
    skills: ['concurrency'],
  }),
]), ['retrieve-flash-hot-key', 'clarify-flash-sale']);

// ---------- Case 14: notification fan-out and a feed ----------

const FANOUT_REVEAL = `

**After your attempt: what this answer had to cover**

#### Hidden requirements to surface

- Some accounts have 10 million followers, so one post cannot be written into every follower's feed synchronously.
- Users must not be spammed: duplicate events collapse, there is a cap per user, and quiet hours hold back pushes.
- Pushes are best-effort, but the feed must be complete and in order.
- Posting must stay fast no matter how many followers the poster has.

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "write the post into every follower's feed" | fan-out on write for normal accounts, pull on read above a follower threshold, with the cost curve |
| "send a push to each follower" | dedupe, per-user caps, quiet hours and digests before the push provider |
| "a queue for notifications" | the post saved first, fan-out from an outbox event, and posting never waits for it |
| "paginate the feed" | cursors on (time, id) over the merged pushed and pulled items |

#### Common mistakes

- Fanning out a celebrity's post to 10M timelines inside the post request.
- Pushing every event, so a busy thread buzzes a phone 40 times an hour.
- Offset pagination on a feed that grows while the user scrolls.
- Quiet hours computed in UTC instead of the user's zone.
`;

const notifications = arrange(lesson('notifications', 'Case 14: notification fan-out and a feed', `
## The prompt

**Interviewer:** "Design notifications for a social app: when someone posts, their followers get a push notification and the post appears in their feed. Some accounts have 10 million followers."

**What you already know:** cursor pagination is fullstack-crud's and partitioning is course 29's; the recap below links both. This case is about one decision, push or pull per author, and about not spamming people.

**Recap.** Partition by a key that spreads load and keeps what is read together on one shard: a follower's timeline is read by that follower, so it is keyed by the follower ([partitioning](/lesson/system-design-fundamentals/scaling-writes/partitioning)). Feeds page with a cursor, never an offset, because the list grows while you scroll ([pagination](/lesson/fullstack-crud/api-patterns/pagination)). The first item retrieves the first of these, and a later item in the lesson the second.

### Numbers (the interviewer's answer when you ask about scale)

50M users following about 200 accounts each on average; 5M posts a day; the largest accounts have 10M followers; the push provider accepts about 50k notifications a second.

${workTheCase('notifications')}
`, [
  stepsEx({
    slug: 'clarify-notifications',
    title: 'Clarifying questions',
    prompt: 'You have five minutes for questions. At each step, pick the question you would ask next; the interviewer\'s answer appears only after you choose.',
    steps: clarifySteps('**Interviewer:** "When someone posts, followers get a push and see the post in their feed. Some accounts have 10 million followers. Questions?"', [
      { options: ['Should the push include an image preview?', 'How fast must a post appear for followers, and does a celebrity\'s post have to reach all 10M at once?', 'Which push provider do we use?'], answer: 1,
        ask: 'How fast must a post appear for followers, and does a celebrity\'s post have to reach all 10M at once?',
        reply: 'Feeds within a few seconds for normal accounts. For huge accounts a little delay is fine, but posting must never be slow, and the feed must not miss the post.' },
      { options: ['Can users mute or snooze notifications, and what about the middle of the night?', 'Should the feed support dark mode?', 'Do we localise the push text into every language we support?'], answer: 0,
        ask: 'Can users mute or snooze notifications, and what about the middle of the night?',
        reply: 'Yes, and that is our biggest complaint: phones buzzing at 2 a.m. and 40 pushes from one busy thread. We need quiet hours, caps and some grouping.' },
      { options: ['Are pushes guaranteed, or best-effort as long as the feed is complete?', 'Which emoji should the reaction button use?', 'Do posts support polls?'], answer: 0,
        ask: 'Are pushes guaranteed, or best-effort as long as the feed is complete?',
        reply: 'Pushes are best-effort; a phone may be off. The feed is the record and must be complete and in order.' },
    ], '**What you surfaced:** fast posting with delayed fan-out allowed for huge accounts, no spam (quiet hours, caps, grouping), and a complete feed with best-effort pushes. Those three answers decide push versus pull, the notifier, and where the truth lives.'),
    hints: ['Ask about the big accounts, the user\'s tolerance for noise, and what must be complete.'],
    explanation: 'The big-account answer decides the fan-out strategy, the noise answer decides the notifier, and the completeness answer decides that the feed, not the push, is the record.',
    skills: ['system-design', 'requirements'],
  }),
  retrieve('system-design-fundamentals/scaling-writes/partition-key', quiz({
    slug: 'retrieve-fanout-partition',
    title: 'Keying the timeline store',
    tier: 'core',
    prompt: 'Precomputed timelines are read by their owner a few times an hour. Which partition key fits the timeline store?',
    options: [
      'The post id, so each post\'s fan-out lands on one shard',
      'The follower\'s user id, so one timeline read hits one shard',
      'The author\'s user id, so all of an author\'s posts sit together',
      'The hour the post was created, so recent posts are on the newest shard',
    ],
    answer: 1,
    hints: ['Which query must be fast, and which key does it carry?'],
    explanation: 'The hot query is "my timeline", so keying by the follower puts one timeline on one shard and spreads users evenly. Keying by author or post scatters every timeline read across shards; keying by hour sends all new writes to one shard.',
    skills: ['system-design'],
  })),
  estimateEx({
    slug: 'est-fanout-writes',
    title: 'Estimate fan-out on write',
    tier: 'core',
    prompt: 'From the numbers in the lesson: 5M posts a day, each author with about 200 followers on average. **Estimate the timeline inserts per day if every post is written into every follower\'s timeline.**',
    unit: 'inserts/day',
    answer: 1000000000,
    chain: '- 5,000,000 posts × 200 followers = 1 billion timeline inserts a day\n- 1B / 86,400 s ≈ 11,600 inserts/s on average\n- One post by a 10M-follower account alone is 10M inserts',
    decides: 'Fan-out on write is affordable for ordinary accounts (it makes reads trivial), but not for the largest ones: their posts are pulled at read time and merged, the hybrid.',
    skills: ['capacity-estimation'],
  }),
  diagramEx({
    slug: 'diagram-notifications',
    title: 'Draw the fan-out',
    tier: 'core',
    prompt: 'Draw the system with the parts below (not every part belongs). A post is saved before fan-out starts, and posting never waits for fan-out. Workers fill followers\' timelines off the request path, and pushes go out through a notifier. The feed service reads precomputed timelines and pulls the largest accounts\' posts at read time.',
    parts: [['poster', 'client', 'Poster'], ['postapi', 'service', 'Post API'], ['postsdb', 'db', 'Posts DB'], ['fanq', 'queue', 'Post events'],
      ['fanout', 'worker', 'Fan-out workers'], ['timelines', 'cache', 'Timeline store'], ['feedsvc', 'service', 'Feed service'], ['notifier', 'worker', 'Notifier'],
      ['push', 'third-party', 'Push provider'], ['syncfan', 'service', 'Fan-out inside the post request']],
    constraints: [
      { rule: 'before', from: 'postapi', first: 'postsdb', then: 'fanq', label: 'A post is saved before fan-out starts' },
      { rule: 'noPath', from: 'postapi', to: 'timelines', mode: 'sync', label: 'Posting never waits for fan-out' },
      { rule: 'path', from: 'fanq', to: 'timelines', label: 'Workers fill followers\' timelines' },
      { rule: 'cacheInvalidated', label: 'Timelines are kept current by the fan-out workers' },
      { rule: 'edge', from: 'feedsvc', to: 'timelines', label: 'Feeds read precomputed timelines' },
      { rule: 'edge', from: 'feedsvc', to: 'postsdb', label: 'Feeds pull the largest accounts\' posts at read time' },
      { rule: 'path', from: 'fanq', to: 'push', label: 'Pushes go out through the notifier' },
      { rule: 'absent', node: 'syncfan', label: 'No fan-out inside the post request' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['poster', 'postapi', 'postsdb', 'fanq', 'fanout', 'timelines', 'feedsvc', 'notifier', 'push'], flows: [
      ['poster', 'postapi', 'sync', 'POST /posts'], ['postapi', 'postsdb', 'sync', 'insert post + outbox row'], ['postsdb', 'fanq', 'async', 'post created'],
      ['fanq', 'fanout', 'async', 'consume'], ['fanout', 'timelines', 'sync', 'push to followers below the threshold'],
      ['fanq', 'notifier', 'async', 'consume'], ['notifier', 'push', 'sync', 'send (deduped, capped, quiet hours)'],
      ['feedsvc', 'timelines', 'sync', 'read precomputed'], ['feedsvc', 'postsdb', 'sync', 'pull large accounts\' recent posts']] },
    hints: ['Follow one post by a normal account and one by a 10M-follower account.'],
    explanation: 'The post is saved with an outbox row, so fan-out starts only for posts that exist and never inside the request. Workers push into the timelines of followers of normal accounts; for accounts above the threshold nothing is pushed, and the feed service pulls their recent posts at read time and merges them. The notifier applies dedupe, caps and quiet hours before anything reaches the push provider.',
    skills: ['system-design'],
  }),
  retrieve('fullstack-crud/api-patterns/cursor-over-offset', quiz({
    slug: 'api-notifications',
    title: 'API and data model: paging a growing feed',
    prompt: 'A user scrolls their feed while new posts keep arriving at the top. How should `GET /feed` page?',
    options: [
      '`?page=3&size=20`, counting from the newest post each time, which is what most list endpoints already do',
      'A cursor holding the last item\'s (created_at, id); the next page reads items strictly before it',
      'Return the whole feed once and let the client page through it',
      '`?offset=40` plus the timestamp of the first page, so the client can tell which posts arrived in between',
    ],
    answer: 1,
    hints: ['What happens to page 3 when five new posts arrive at the top?'],
    explanation: 'Offsets shift when items are inserted above, so the user sees duplicates or skips posts. A cursor on (created_at, id) is stable: the next page is defined by the last item seen, and the id breaks ties between posts with the same timestamp.',
    skills: ['api-design'],
  })),
  take(newsFeed, 'output-push-trace'),
  take(newsFeed, 'split-followees', { tier: 'core' }),
  take(fresh, 'notifier'),
  take(fresh, 'spot-quiet-wrap'),
  retrieve('design-follow-ups/operability/debug-the-design-live', stepsEx({
    slug: 'followups-notifications',
    title: 'Three follow-ups: operability, scale, change',
    prompt: 'Three follow-ups in the course 61 structures. Predict the strong first move for each.',
    steps: [
      { text: '**Follow-up 1, operability.** "At 3 a.m. pushes are arriving 20 minutes late. Where do you start?"',
        question: 'What is the first move?',
        options: ['From the symptom: which stage\'s queue age grew, after which change', 'Restart the notifier workers one by one', 'Scale every service until the delay goes away'], answer: 0 },
      { text: 'Start from the symptom and narrow: queue age per stage (post events, fan-out, notifier) shows where time is spent; check recent deploys and the provider\'s status; then narrow by region or a single huge account whose post is still fanning out. **Follow-up 2, scale.** "During the final, 50 accounts with 10M followers each post within the same minute."',
        question: 'What protects normal users\' notifications?',
        options: ['Separate queues and caps for large-account fan-out', 'Pushing all 500M notifications as fast as the provider allows, in arrival order', 'Dropping the celebrities\' pushes entirely'], answer: 0 },
      { text: 'Give large-account work its own queue and a capped share of workers and provider quota, so a friend\'s reply is not stuck behind 500M celebrity pushes; collapse "X and 12 others posted" for users who follow many of them. **Follow-up 3, change.** "Product wants a daily email digest of missed activity."',
        question: 'How do you add it?',
        options: ['A new consumer of the same events, honouring the same preferences', 'Query every user\'s feed at midnight UTC, render the digest and send it in one large batch', 'Add email sending to the notifier'], answer: 0 },
      { text: 'The events already exist; a digest consumer accumulates per user and sends at a good local hour, using the same preferences, quiet hours and caps as pushes. Nothing in the posting path changes.' },
    ],
    hints: ['Debug from the symptom, isolate the big fan-outs, and add consumers rather than branches.'],
    explanation: 'Operability answers debug from the user-facing symptom stage by stage; scale answers isolate the work that can swamp everyone; change answers reuse the event stream. The [mock interview](/mock) injects follow-ups like these mid-answer.',
    skills: ['system-design', 'senior-signals'],
  })),
  writtenEx({
    slug: 'written-notifications-mock',
    title: 'Mock: the full fan-out answer',
    difficulty: 2,
    prompt: 'Interviewer: **"Design notifications for a social app: when someone posts, followers get a push and the post appears in their feed. Some accounts have 10 million followers. You have 45 minutes."**\n\nWrite the answer you would give, in 10 to 14 sentences: requirements (including the ones I did not say), numbers, the post path, fan-out, the feed read, the notifier, and what you would deep-dive next.',
    starter: 'Requirements (stated and hidden):\n\nNumbers:\n\nPost path:\n\nFan-out:\n\nFeed read:\n\nNotifier:\n\nNext deep dive:\n',
    solution:
      'Requirements: posts reach followers\' feeds and phones, plus the unstated rules: posting stays fast even for 10M-follower accounts, users are not spammed (dedupe, caps, quiet hours), pushes are best-effort while the feed is complete and ordered.\n' +
      'Numbers: 5M posts a day to 200 followers each is a billion timeline inserts a day, about 11,600 a second, which is fine; one post by a 10M-follower account is 10M inserts on its own, which is not.\n' +
      'Post path: the post and an outbox row are written in one transaction, and the API returns at once.\n' +
      'Fan-out: workers consume the post event and push it into the timelines (keyed by follower) of followers of accounts below a threshold such as 100k followers; above it, nothing is pushed.\n' +
      'Feed read: the feed service reads the precomputed timeline, pulls recent posts from the few large accounts the user follows, merges by (created_at, id) and pages with that cursor.\n' +
      'Notifier: a separate consumer dedupes by event, caps pushes per user per hour, holds them during the user\'s local quiet hours, collapses bursts into digests, and stays under the provider\'s 50k a second.\n' +
      'Next deep dive: isolating large-account fan-out on its own queue during big events, and debugging late pushes stage by stage.',
    rubric: rubric([
      ['mid-hidden-requirements', 'Mid bar: Surfaces the unstated rules: fast posting for huge accounts, no spam, best-effort pushes with a complete feed.'],
      ['mid-async-fanout', 'Mid bar: Saves the post first and fans out asynchronously, never in the request.'],
      ['mid-hybrid', 'Mid bar: Pushes for normal accounts and pulls large accounts at read time.'],
      ['mid-notifier', 'Mid bar: Dedupes, caps and respects quiet hours before sending pushes.'],
      ['senior-cost-curve', 'Senior bar: Sizes fan-out on write and sets the push/pull threshold from the numbers.'],
      ['senior-cursor', 'Senior bar: Merges pushed and pulled items and pages with a (time, id) cursor.'],
      ['senior-isolation', 'Senior bar: Isolates large-account work so it cannot delay normal notifications.'],
    ]),
    hints: ['Organize around one decision, push or pull per author, and one discipline, not spamming people.'],
    explanation: 'A strong fan-out answer derives the hybrid from the numbers instead of asserting it, and keeps the notifier as its own consumer with its own rules. The senior moves are the cost curve and threshold, a stable cursor over a merged feed, and isolation for the big fan-outs.' + BAR + FANOUT_REVEAL,
    skills: ['system-design'],
  }),
  writtenEx({
    slug: 'explain-fanout-choice',
    title: 'Explain it back: push or pull',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: how do you decide between fan-out on write and fan-out on read, and what do you do about accounts with millions of followers?',
    solution: 'Fan-out on write makes feed reads trivial but costs one insert per follower, which is fine at 200 followers and absurd at 10 million. So push for accounts below a follower threshold and pull the few large accounts at read time, merging them into the feed: notification and feed prompts hinge on that threshold.',
    rubric: rubric([
      ['tradeoff', 'States the trade-off: write cost per follower against read cost per followed account.'],
      ['hybrid', 'Pushes below a follower threshold and pulls large accounts at read time.'],
      ['why', 'Gives the why: the follower distribution decides it, and feed and notification prompts hinge on it.'],
    ]),
    hints: ['What does one post cost in each model, for a normal account and for the largest?'],
    explanation: 'The threshold is a cost curve, not a constant: it sits where pushing one post costs more than the extra reads its followers will do. Saying that out loud is what separates the hybrid from a memorized answer.',
    skills: ['system-design'],
  }),
]), ['retrieve-fanout-partition', 'clarify-notifications']);

// ---------- Case 15: live presence and typing indicators ----------

const PRESENCE_REVEAL = `

**After your attempt: what this answer had to cover**

#### Hidden requirements to surface

- Presence is soft: a second or two of staleness is fine, but showing someone online for an hour after they left is not.
- Heartbeats are far too frequent for the main database.
- A deploy disconnects everyone at once, and the reconnect storm must not take the system down.
- Typing indicators are throttled: they matter for a few seconds and must not flood a busy channel.

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "store online status in the users table" | soft state in memory with TTLs, refreshed by heartbeats, and the staleness bound stated |
| "WebSockets" | gateways that hold sockets, with presence in a shared TTL store so any gateway can serve a user |
| "broadcast changes" | fan-out per channel through a bus, throttled typing events, no per-keystroke messages |
| "it reconnects" | jittered reconnects and a gateway drain on deploy, so recovery is not its own outage |

#### Common mistakes

- Writing a heartbeat row to the main database every 30 seconds per user.
- Waiting for a "leave" message that a crashed tab never sends, instead of a TTL.
- Sending a typing event per keystroke to every channel member.
- All clients reconnecting in the same second after a deploy.
`;

const presenceLesson = arrange(lesson('presence', 'Case 15: live presence and typing indicators', `
## The prompt

**Interviewer:** "Design live presence for a team chat app: who is online, who is looking at this channel right now, and who is typing."

**What you already know:** choosing a transport (polling, SSE, WebSockets) is course 40's, and stateless servers behind a load balancer are course 29's; the recap below links both. This case is about state you are allowed to lose.

**Recap.** App servers stay stateless behind a load balancer, with shared state in a shared store, so any server can serve any user ([load balancing](/lesson/system-design-fundamentals/scaling-reads/load-balancing)). Frequent two-way messages call for WebSockets, while rare server pushes can use SSE or polling ([choosing transports](/lesson/background-jobs/live-updates/choosing-transports)). The first items retrieve both.

### Numbers (the interviewer's answer when you ask about scale)

2M concurrent connections; a heartbeat every 30 seconds; a channel has about 20 people looking at it on average; a typist may send up to 3 typing updates a second.

${workTheCase('presence')}
`, [
  stepsEx({
    slug: 'clarify-presence',
    title: 'Clarifying questions',
    prompt: 'You have five minutes for questions. At each step, pick the question you would ask next; the interviewer\'s answer appears only after you choose.',
    steps: clarifySteps('**Interviewer:** "Design presence for team chat: who is online, who is in this channel, who is typing. Questions?"', [
      { options: ['How stale may presence be, and what if a laptop just closes its lid?', 'Should the online dot be green or blue?', 'Can users set a custom status message with an emoji and an expiry time?'], answer: 0,
        ask: 'How stale may presence be, and what if a laptop just closes its lid?',
        reply: 'A few seconds of lag is fine. But closed lids never say goodbye, and people hate seeing a colleague "online" for an hour after they left.' },
      { options: ['Is presence shown in the mobile app?', 'What happens to connections when we deploy?', 'Do we keep a history of who was online when, for reports?'], answer: 1,
        ask: 'What happens to connections when we deploy?',
        reply: 'Every connection on a server drops. Last month all two million clients reconnected in the same second and we were down for ten minutes.' },
      { options: ['How often may a typing indicator update in a 500-person channel?', 'Can admins hide presence for some users?', 'Which font does the member list use?'], answer: 0,
        ask: 'How often may a typing indicator update in a 500-person channel?',
        reply: 'It only needs to be roughly right for a few seconds. Today we send one event per keystroke to everyone, and big channels melt.' },
    ], '**What you surfaced:** soft state with a staleness bound and no goodbye message, reconnect storms on deploy, and throttled typing events. Add the volume (heartbeats are far too many for the main database) and you have the four rules.'),
    hints: ['Ask what may be stale, what happens on a deploy, and how chatty typing may be.'],
    explanation: 'Staleness decides TTLs, deploys decide reconnect behaviour, and the typing rate decides throttling. Colours and fonts decide nothing.',
    skills: ['system-design', 'requirements'],
  }),
  retrieve('system-design-fundamentals/scaling-reads/stateless-behind-lb', quiz({
    slug: 'retrieve-presence-stateless',
    title: 'Where presence lives',
    tier: 'core',
    prompt: 'Clients hold WebSockets to a fleet of gateway servers, and a reconnecting client may land on any gateway. Where should "Ana is online in #design" live?',
    options: [
      'In the memory of the gateway that holds Ana\'s socket, so the lookup never leaves the process',
      'In a shared in-memory store with a TTL, which every gateway reads and refreshes',
      'In the users table of the main database, updated by each heartbeat and read by every gateway',
      'In the client, which tells other clients directly',
    ],
    answer: 1,
    hints: ['After a reconnect to another gateway, who still knows Ana is online?'],
    explanation: 'Gateways hold sockets, but presence is shared state: keep it in a shared store with TTLs so any gateway can read and refresh it and a gateway restart loses nothing important. Gateway memory breaks on reconnect; the main database would take 67k heartbeat writes a second.',
    skills: ['system-design'],
  })),
  retrieve('background-jobs/live-updates/choose-transport', quiz({
    slug: 'retrieve-presence-transport',
    title: 'Which transport for typing indicators?',
    prompt: 'Clients send typing updates up to 3 times a second and receive presence changes from others in the channel. Which transport fits?',
    options: [
      'Polling every 5 seconds with ETags, so unchanged answers cost almost nothing',
      'WebSockets, because traffic is frequent and flows both ways',
      'Server-Sent Events for both directions, since they reconnect on their own',
      'Email digests',
    ],
    answer: 1,
    hints: ['Who sends, how often, and in which direction?'],
    explanation: 'Frequent two-way messages are what WebSockets are for. SSE pushes server to client only, so typing would need separate requests; polling every 5 seconds is too slow for "is typing" and wastes requests when nothing changes.',
    skills: ['system-design'],
  })),
  estimateEx({
    slug: 'est-presence-heartbeats',
    title: 'Estimate heartbeat traffic',
    tier: 'core',
    prompt: 'From the numbers in the lesson: 2M concurrent connections, each sending a heartbeat every 30 seconds. **Estimate the heartbeats per second.**',
    unit: 'heartbeats/s',
    answer: 67000,
    chain: '- 2,000,000 connections / 30 s ≈ 67,000 heartbeats/s\n- Each one refreshes a TTL, it does not need to persist\n- A TTL of two or three intervals (60-90 s) tolerates one lost heartbeat',
    decides: 'Heartbeats go to an in-memory store sharded by user with TTLs, never to the main database; losing that store costs a few seconds of wrong dots, not data.',
    skills: ['capacity-estimation'],
  }),
  diagramEx({
    slug: 'diagram-presence',
    title: 'Draw presence',
    tier: 'core',
    prompt: 'Draw presence with the parts below (not every part belongs). Clients connect to a redundant gateway fleet. Heartbeats refresh entries in a shared in-memory store with TTLs. Presence and typing changes fan out to a channel\'s viewers asynchronously. Presence is never a table in the main database.',
    parts: [['client', 'client', 'Chat client'], { id: 'gateway', kind: 'service', label: 'WebSocket gateways', replicas: 2 }, ['presence', 'cache', 'Presence store (TTL)'],
      ['bus', 'queue', 'Presence fan-out'], ['maindb', 'db', 'Messages DB'], ['presencedb', 'db', 'Presence table in the main database']],
    constraints: [
      { rule: 'edge', from: 'client', to: 'gateway', label: 'Clients connect to the gateway fleet' },
      { rule: 'edge', from: 'gateway', to: 'presence', label: 'Heartbeats refresh entries in the presence store' },
      { rule: 'cacheInvalidated', label: 'Presence entries are refreshed (and expire without heartbeats)' },
      { rule: 'edge', from: 'gateway', to: 'bus', mode: 'async', label: 'Changes fan out asynchronously' },
      { rule: 'path', from: 'bus', to: 'gateway', label: 'The fan-out reaches the gateways of the channel\'s viewers' },
      { rule: 'absent', node: 'presencedb', label: 'Presence is not a table in the main database' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['client', 'gateway', 'presence', 'bus', 'maindb'], flows: [
      ['client', 'gateway', 'sync', 'WebSocket'], ['gateway', 'presence', 'sync', 'refresh TTL on heartbeat'],
      ['gateway', 'bus', 'async', 'presence and typing changes (throttled)'], ['bus', 'gateway', 'async', 'push to channel viewers'],
      ['gateway', 'maindb', 'sync', 'messages only']] },
    hints: ['Sockets in the gateways, soft state in the TTL store, changes on a bus.'],
    explanation: 'Gateways hold sockets and nothing they cannot lose; the presence store holds soft state with TTLs, so a closed lid disappears within one TTL without any goodbye message. Changes (throttled typing, online and offline) go through a bus to the gateways of the people looking at that channel. The main database keeps messages, which must not be lost; presence never goes there.',
    skills: ['system-design'],
  }),
  quiz({
    slug: 'api-presence',
    title: 'API and data model: the typing event',
    prompt: 'What should the client send while a user types, and how should others show it?',
    options: [
      'One event per keystroke; others show "typing" while events keep arriving, and hide it on the first gap of a second',
      'At most one "typing" event every 2 seconds; others show it for about 5 seconds unless refreshed',
      'A "start typing" and a "stop typing" event, shown exactly between the two, so the indicator is always precise',
      'Nothing; others infer typing from message drafts saved on the server',
    ],
    answer: 1,
    hints: ['A tab can close between start and stop.'],
    explanation: 'Typing is soft state too: a throttled event with a short display TTL is roughly right, cheap, and self-healing when a tab closes mid-sentence. Per-keystroke events flood big channels; start/stop pairs leave someone "typing" forever when the stop is lost.',
    skills: ['api-design'],
  }),
  take(chat, 'output-reorder'),
  take(fresh, 'presence', { tier: 'core' }),
  take(chat, 'sequencer'),
  retrieve('design-follow-ups/failure/recovery-causes-outages', stepsEx({
    slug: 'followups-presence',
    title: 'Three follow-ups: failure, scale, correctness',
    prompt: 'Three follow-ups in the course 61 structures. Predict the strong first move for each.',
    steps: [
      { text: '**Follow-up 1, failure.** "A deploy restarts a gateway holding 100k connections."',
        question: 'What keeps the reconnect from becoming an outage?',
        options: ['Drain slowly and reconnect with jitter', 'Bigger gateways, so each one holds more connections and restarts less often', 'Ask users to refresh'], answer: 0 },
      { text: 'Drain a gateway by closing its sockets over a minute or two, and have clients reconnect with exponential backoff and random jitter; presence entries survive in the TTL store, so nobody flickers offline if they are back within the TTL. **Follow-up 2, scale.** "A company-wide channel has 50,000 members watching."',
        question: 'What breaks first?',
        options: ['Fan-out of every presence and typing change to 50k viewers', 'The presence store\'s memory, because each entry holds the user\'s full profile and recent messages', 'The messages database'], answer: 0 },
      { text: 'One change times 50,000 viewers is the cost. For huge channels, show counts ("1,204 online") instead of per-person dots, batch presence updates every few seconds, and drop typing indicators above a size. **Follow-up 3, correctness.** "Messages from a reconnecting client sometimes appear out of order."',
        question: 'What fixes the order?',
        options: ['A per-conversation sequence number assigned by the server', 'Client timestamps, sorted on display by the receiving client before rendering the list', 'Sending messages one at a time'], answer: 0 },
      { text: 'Order per conversation is a server-assigned sequence number; clients buffer out-of-order arrivals and re-request gaps, and a client-generated message id dedupes retries. Wall clocks on phones are not an order.' },
    ],
    hints: ['Recovery is a load event, big channels need summaries, and order comes from the server.'],
    explanation: 'Failure answers plan the recovery (drain and jitter), scale answers find the multiplier (viewers per change), and correctness answers pick an order the clients cannot get wrong.',
    skills: ['system-design', 'senior-signals'],
  })),
  writtenEx({
    slug: 'written-presence-mock',
    title: 'Mock: the full presence answer',
    difficulty: 2,
    prompt: 'Interviewer: **"Design live presence for a team chat app: who is online, who is looking at this channel right now, and who is typing. You have 45 minutes."**\n\nWrite the answer you would give, in 10 to 14 sentences: requirements (including the ones I did not say), numbers, connections, the presence store, fan-out, typing, deploys, and what you would deep-dive next. Assume 2M concurrent connections.',
    starter: 'Requirements (stated and hidden):\n\nNumbers:\n\nConnections:\n\nPresence store:\n\nFan-out:\n\nTyping:\n\nDeploys:\n\nNext deep dive:\n',
    solution:
      'Requirements: online status, channel viewers and typing, plus the unstated rules: presence may be a few seconds stale but must disappear when a client vanishes without saying goodbye, heartbeats are too frequent for the main database, deploys cause reconnect storms, and typing must be throttled.\n' +
      'Numbers: 2M connections with a heartbeat every 30 seconds is about 67k heartbeats a second, and a typing burst in a 20-viewer channel is cheap but in a 50k-member channel is not.\n' +
      'Connections: clients hold WebSockets to a fleet of stateless gateways behind a load balancer.\n' +
      'Presence store: an in-memory store sharded by user keeps "user in channel" entries with a TTL of two or three heartbeat intervals, so a closed lid disappears within about a minute and a restart of the store costs a few seconds of wrong dots.\n' +
      'Fan-out: gateways publish online, offline and typing changes to a bus keyed by channel, and each gateway pushes them to its sockets that watch that channel.\n' +
      'Typing: clients send at most one typing event every 2 seconds, shown for about 5 seconds unless refreshed, and huge channels show counts instead.\n' +
      'Deploys: gateways drain over a minute or two and clients reconnect with jittered backoff, so presence survives in the TTL store.\n' +
      'Next deep dive: 50k-member channels (counts and batched updates) and ordering messages by a per-conversation sequence.',
    rubric: rubric([
      ['mid-hidden-requirements', 'Mid bar: Surfaces the unstated rules: staleness bound without goodbye messages, too many heartbeats for the database, reconnect storms, throttled typing.'],
      ['mid-ttl-store', 'Mid bar: Keeps presence as soft state in memory with TTLs refreshed by heartbeats.'],
      ['mid-gateways', 'Mid bar: Uses stateless WebSocket gateways with shared presence state.'],
      ['mid-fanout', 'Mid bar: Fans changes out per channel through a bus.'],
      ['senior-numbers', 'Senior bar: Computes the heartbeat rate and picks the TTL from the heartbeat interval.'],
      ['senior-reconnect', 'Senior bar: Plans the reconnect storm (drain plus jittered backoff).'],
      ['senior-big-channels', 'Senior bar: Handles very large channels with counts or batching instead of per-person updates.'],
    ]),
    hints: ['Organize around the idea that presence is state you are allowed to lose.'],
    explanation: 'A strong presence answer says early that this is soft state, and then every choice follows: memory with TTLs, no goodbye message needed, throttled typing, recovery that the TTL absorbs. The senior moves are the heartbeat arithmetic, the reconnect-storm plan and the large-channel summary.' + BAR + PRESENCE_REVEAL,
    skills: ['system-design'],
  }),
  writtenEx({
    slug: 'explain-presence-soft-state',
    title: 'Explain it back: soft state',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why does presence live in memory with TTLs refreshed by heartbeats instead of in the main database, and how does a user who closed their laptop go offline?',
    solution: 'Presence is soft state: 67k heartbeats a second for data you can afford to lose does not belong in the database. Each heartbeat refreshes a TTL entry in memory, so a laptop that closes without a goodbye simply stops refreshing and drops offline within one TTL.',
    rubric: rubric([
      ['why', 'Gives the why: not everything belongs in the database; presence is soft state that may be lost.'],
      ['ttl', 'Keeps entries in memory with a TTL refreshed by heartbeats.'],
      ['no-goodbye', 'Explains that a vanished client expires by TTL, with no leave message needed.'],
    ]),
    hints: ['What happens when the goodbye message never comes?'],
    explanation: 'The TTL is the source of truth, which is what makes the design tolerant of crashes, closed lids and lost messages. State the staleness bound you accept (about one TTL) to product.',
    skills: ['system-design'],
  }),
]), ['retrieve-presence-stateless', 'retrieve-presence-transport', 'clarify-presence']);

export default module_(M, 'Cases 13-15: Fresh prompts', [flashSale, notifications, presenceLesson]);
