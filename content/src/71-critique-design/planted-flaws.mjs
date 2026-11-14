import { lesson, module_, quiz, codeEx, reviewEx, flashcard, spotEx, outputEx, retrieve, code } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import { t, has, S } from './_cd.mjs';

// Critique this design, module 2 (wave 15, c17b): planted flaws on design diagrams, and the design PR reviews of
// courses 29-32 recast as diff reviews (`review`) and diagram critiques. Each flaw tag maps to a key idea:
// sync-third-party → sync-third-party-in-request, publish-before-persist → publish-before-persist,
// cache-no-invalidation → cache-without-invalidation, shared-db / sync-cycle → shared-db-and-sync-cycles,
// spof → review-lens/review-checklist (module 1).

const M = 'planted-flaws';
const CRIT = (scenario) => `${scenario}\n\nFlag each box or arrow that puts users or data at risk and tag the problem. Leave the parts that are fine alone: a flag on a healthy part counts against you.`;

// ---------------------------------------------------------------- lesson 1: the request path

const requestPath = lesson('request-path', 'Flaws on the request path', `
**What you already know.** Retries belong at one layer, within a budget, behind a circuit breaker ([System Design Fundamentals: failure handling](/lesson/system-design-fundamentals/reliability/failure-handling)), and a data plane keeps serving with what it has when a control plane is down ([Production and evolution: static stability](/lesson/production-architecture/fault-isolation/static-stability)). This lesson applies both to someone else's diagram.

## Follow one request from the client

A critique starts at the client and follows the **synchronous** arrows: every box the request waits on is in its availability and latency chain. Three flaws hide there most often:

1. **A synchronous call to a third party.** The fraud vendor, the geo-IP API or a customer's webhook endpoint now decides your latency and availability. Fixes: a short timeout with a fallback, a cache, or moving the call off the path behind a queue. A worker that calls a vendor *after* the response is fine.
2. **A single point of failure.** One instance of a gateway, an auth proxy or a database on the path. Fix: redundancy, or make the path work without it.
3. **A synchronous cycle.** A calls B while B calls back into A: under load both thread pools fill with requests waiting on each other, and neither service deploys alone. Fix: pass the data in the request, or let B keep its own copy.

Two flaws are not visible as boxes but sit on arrows: **retries at every layer** (3 × 3 × 3 = 27 calls to a dying dependency) and **retried writes without an idempotency key**.

### Worked example: finding the risky arrows mechanically

\`\`\`js
function syncThirdPartyArrows(graph, entry) {
  const kind = new Map(graph.elements.map((e) => [e.id, e.kind]));
  const reached = new Set([entry]);
  const queue = [entry];
  while (queue.length) {                       // breadth-first over sync arrows only
    const at = queue.shift();
    for (const f of graph.flows) {
      if (f.from !== at || f.mode !== 'sync' || reached.has(f.to)) continue;
      reached.add(f.to);
      queue.push(f.to);
    }
  }
  return graph.flows                           // sync arrows into a vendor, from a box the request waits on
    .filter((f) => f.mode === 'sync' && reached.has(f.from) && kind.get(f.to) === 'third-party')
    .map((f) => f.id);
}
\`\`\`

The walk follows only sync arrows, so a worker behind a queue is never "reached" and its vendor call is not flagged. The \`reached\` set also stops the walk from looping on a sync cycle. What remains is exactly the list a reviewer should comment on.

### Common mistakes

- Flagging every vendor call, including the ones a worker makes after a queue.
- Calling a box with two instances a single point of failure.
- Proposing a rewrite instead of the smallest change that removes the risk (a timeout, a queue, a second instance).
- Judging without the scale: one instance of an internal admin tool is not the same finding as one instance of the checkout gateway.
`, [
  retrieve('system-design-fundamentals/reliability/timeouts-retries-breakers', quiz({
    slug: 'quiz-retry-layers', title: 'Three layers of retries',
    prompt: 'The browser, the gateway and the checkout service each retry failed calls 3 times. The database is down. Which change helps most?',
    options: ['Retry at one layer, within a budget, behind a breaker', 'Raise every timeout to 60 seconds', 'Add retries to the database client as well, so the last layer tries hardest', 'Retry faster, with no delay between attempts'],
    answer: 0,
    hints: ['How many calls does one click cause today?'],
    explanation: 'Retries multiply across layers (27 calls per click here). One layer retries, within a budget, and a breaker fails fast while the dependency is down.',
    skills: ['resilience'],
  })),
  retrieve('production-architecture/fault-isolation/static-stability', quiz({
    slug: 'quiz-flags-down', title: 'The flag service is down',
    prompt: 'The feature-flag service is down. What should the checkout service do?',
    options: ['Keep serving with its last-known-good flags and alert on staleness', 'Fail every request until the flag service is back', 'Turn every flag off, because that is the safest default for a payment path', 'Restart to force a fresh fetch'],
    answer: 0,
    hints: ['What does the data plane already have?'],
    explanation: 'A statically stable service keeps its last-known-good config and reports staleness; a control-plane outage must not become a checkout outage.',
    skills: ['resilience'],
  })),
  quiz({
    slug: 'quiz-which-vendor-call', title: 'Which vendor call is a flaw?',
    prompt: 'Which third-party call is a flaw on the request path?',
    options: ['Checkout waits for the fraud vendor before answering', 'An email worker sends receipts through the email provider', 'A nightly job uploads database backups to object storage in another region', 'The CDN fetches images from the origin on a miss'],
    answer: 0,
    hints: ['Who is waiting for the answer?'],
    explanation: 'Only the fraud call puts a vendor in the user\'s wait: its latency and outages become checkout\'s. The email worker runs after a queue, and the backup job has no user waiting at all.',
    skills: ['system-design'],
  }),
  flashcard({
    slug: 'card-request-path-flaws',
    front: 'Name the five flaws a reviewer looks for on a request path.',
    back: 'A synchronous third-party call, a single point of failure, a synchronous cycle, retries at more than one layer, and a retried write without an idempotency key.',
    explanation: 'Follow the sync arrows from the client and check each box and arrow against the list.',
  }),
  codeEx({
    slug: 'sync-vendor-arrows', title: 'Find the vendor calls the request waits on', tier: 'core',
    prompt:
      'A design is a graph `{ elements: [{ id, kind }], flows: [{ id, from, to, mode }] }`, with kinds such as `client`, `service`, `worker`, `queue`, `db` and `third-party`, and modes `\'sync\'` or `\'async\'`. Export `syncThirdPartyArrows(graph, entry)`.\n\n' +
      'Starting at `entry`, follow **sync** arrows only to find every box the request waits on (including `entry`). Return the ids of the sync arrows that go from one of those boxes into a `third-party` box, in the order they appear in `flows`. Async arrows are never followed, and cycles must not loop forever. Do not change the input.',
    starter: S('syncThirdPartyArrows(graph, entry)'),
    solution: code`
      export function syncThirdPartyArrows(graph, entry) {
        const kind = new Map(graph.elements.map((e) => [e.id, e.kind]));
        const reached = new Set([entry]);
        const queue = [entry];
        while (queue.length) {
          const at = queue.shift();
          for (const f of graph.flows) {
            if (f.from !== at || f.mode !== 'sync' || reached.has(f.to)) continue;
            reached.add(f.to);
            queue.push(f.to);
          }
        }
        return graph.flows
          .filter((f) => f.mode === 'sync' && reached.has(f.from) && kind.get(f.to) === 'third-party')
          .map((f) => f.id);
      }
    `,
    tests: [
      t('a worker behind a queue is off the path', `${has('syncThirdPartyArrows')}
        const g = { elements: [{ id: 'web', kind: 'client' }, { id: 'api', kind: 'service' }, { id: 'fraud', kind: 'third-party' }, { id: 'jobs', kind: 'queue' }, { id: 'mailer', kind: 'worker' }, { id: 'email', kind: 'third-party' }],
          flows: [{ id: 'f1', from: 'web', to: 'api', mode: 'sync' }, { id: 'f2', from: 'api', to: 'fraud', mode: 'sync' }, { id: 'f3', from: 'api', to: 'jobs', mode: 'async' }, { id: 'f4', from: 'jobs', to: 'mailer', mode: 'async' }, { id: 'f5', from: 'mailer', to: 'email', mode: 'sync' }] };
        assert.deepStrictEqual(mod.syncThirdPartyArrows(g, 'web'), ['f2']);
        assert.deepStrictEqual(mod.syncThirdPartyArrows(g, 'mailer'), ['f5'], 'from the worker, its own call is on its path');`),
      t('a vendor deep in a sync chain, and an async call to a vendor', `${has('syncThirdPartyArrows')}
        const g = { elements: [{ id: 'web', kind: 'client' }, { id: 'gw', kind: 'service' }, { id: 'orders', kind: 'service' }, { id: 'tax', kind: 'third-party' }, { id: 'crm', kind: 'third-party' }],
          flows: [{ id: 'a', from: 'web', to: 'gw', mode: 'sync' }, { id: 'b', from: 'gw', to: 'orders', mode: 'sync' }, { id: 'c', from: 'orders', to: 'crm', mode: 'async' }, { id: 'd', from: 'orders', to: 'tax', mode: 'sync' }] };
        assert.deepStrictEqual(mod.syncThirdPartyArrows(g, 'web'), ['d']);`),
      t('a sync cycle terminates; arrows keep input order', `${has('syncThirdPartyArrows')}
        const g = { elements: [{ id: 'a', kind: 'service' }, { id: 'b', kind: 'service' }, { id: 'v1', kind: 'third-party' }, { id: 'v2', kind: 'third-party' }],
          flows: [{ id: 'x9', from: 'b', to: 'v2', mode: 'sync' }, { id: 'x1', from: 'a', to: 'b', mode: 'sync' }, { id: 'x2', from: 'b', to: 'a', mode: 'sync' }, { id: 'x3', from: 'a', to: 'v1', mode: 'sync' }] };
        assert.deepStrictEqual(mod.syncThirdPartyArrows(g, 'a'), ['x9', 'x3']);`),
      t('nothing reachable, and frozen input', `${has('syncThirdPartyArrows')}
        const g = Object.freeze({ elements: Object.freeze([Object.freeze({ id: 'web', kind: 'client' }), Object.freeze({ id: 'v', kind: 'third-party' })]), flows: Object.freeze([Object.freeze({ id: 'f1', from: 'web', to: 'v', mode: 'async' })]) });
        assert.deepStrictEqual(mod.syncThirdPartyArrows(g, 'web'), []);`),
      t('the entry itself may call a vendor', `${has('syncThirdPartyArrows')}
        const g = { elements: [{ id: 'api', kind: 'service' }, { id: 'geo', kind: 'third-party' }, { id: 'db', kind: 'db' }],
          flows: [{ id: 'f1', from: 'api', to: 'db', mode: 'sync' }, { id: 'f2', from: 'api', to: 'geo', mode: 'sync' }] };
        assert.deepStrictEqual(mod.syncThirdPartyArrows(g, 'api'), ['f2']);`),
    ],
    hints: ['A breadth-first walk with a visited set, over sync arrows only.', 'Then filter the arrows: sync, from a reached box, into a third party.'],
    explanation: 'Following only sync arrows is what separates "the user waits for the vendor" from "a worker calls the vendor later". The visited set makes the walk safe on cyclic designs, which are themselves a flaw worth flagging.',
    skills: ['system-design', 'resilience'],
  }),
  spotEx({
    slug: 'spot-async-followed', title: 'Every vendor call is flagged',
    prompt: 'On the checkout diagram, the analyzer flags the call from the email worker to the email provider as a request-path risk, although the worker runs after a queue. Click the buggy line.',
    code: code`
      function syncThirdPartyArrows(graph, entry) {
        const kind = new Map(graph.elements.map((e) => [e.id, e.kind]));
        const reached = new Set([entry]);
        const queue = [entry];
        while (queue.length) {
          const at = queue.shift();
          for (const f of graph.flows) {
            if (f.from !== at || reached.has(f.to)) continue;
            reached.add(f.to);
            queue.push(f.to);
          }
        }
        return graph.flows
          .filter((f) => f.mode === 'sync' && reached.has(f.from) && kind.get(f.to) === 'third-party')
          .map((f) => f.id);
      }`,
    bugLines: [8],
    hints: ['Which arrows may the walk follow?'],
    explanation: 'Line 8 follows every arrow, async ones included, so the walk reaches the queue, the worker and the vendor it calls. The request does not wait on anything behind a queue: the walk must skip every arrow that is not sync.',
    skills: ['debugging', 'system-design'],
  }),
  diagramEx({
    slug: 'critique-signup-flow', task: 'critique', title: 'Critique: the signup flow', tier: 'core',
    prompt: CRIT('Signup creates the account, scores it with a fraud vendor, creates a profile and sends a welcome email.'),
    given: { elements: [['web', 'client', 'Browser'], ['api', 'service', 'Accounts API', 2], ['users', 'db', 'Users DB', 2], ['fraud', 'third-party', 'Fraud-scoring vendor'], ['profile', 'service', 'Profile service', 2],
      ['pdb', 'db', 'Profiles DB', 2], ['jobs', 'queue', 'Email jobs', 2], ['mailer', 'worker', 'Email worker', 2], ['email', 'third-party', 'Email provider']],
      flows: [['web', 'api', 'sync', 'POST /signup'], ['api', 'users', 'sync', 'insert user'], ['api', 'fraud', 'sync', 'score every signup before responding (10 s timeout)'], ['api', 'profile', 'sync', 'create profile'],
        ['profile', 'api', 'sync', 'GET /users/:id to read the email'], ['profile', 'pdb', 'sync'], ['api', 'jobs', 'async', 'enqueue welcome email'], ['jobs', 'mailer', 'async'], ['mailer', 'email', 'sync', 'send']] },
    flaws: [
      { target: 'f3', tag: 'sync-third-party', why: 'Every signup waits up to 10 s on an outside vendor, so a vendor slowdown is a signup outage. Score with a short timeout and a fallback (accept and review later), or score asynchronously before the account can transact.' },
      { target: 'f5', tag: 'sync-cycle', why: 'The profile service calls back into the accounts API while the accounts API is waiting on it: under load both pools fill with requests waiting on each other. Pass the email in the create-profile request.' },
    ],
    hints: ['Which arrow out of the API leaves your system while the user waits?', 'Which arrow points back the way the request came?'],
    explanation: 'The email path is fine: the API enqueues and returns, and the worker\'s synchronous call to the provider is off the request path. The two flaws are both about what the user waits for: a vendor and a call that loops back.',
    skills: ['system-design', 'resilience'],
  }),
  diagramEx({
    slug: 'critique-checkout-retries', task: 'critique', title: 'Critique: the checkout call path',
    prompt: CRIT('Last Friday the payment provider slowed from 300 ms to 20 s and the whole shop went down. This is the request path for checkout, search and product pages.'),
    given: { elements: [['web', 'client', 'Browser'], ['gw', 'service', 'API gateway (one instance)'], ['checkout', 'service', 'Checkout service', 3], ['psp', 'third-party', 'Payment provider'], ['orders', 'db', 'Orders DB', 2],
      ['search', 'service', 'Search service', 2], ['index', 'db', 'Search index', 2]],
      flows: [['web', 'gw', 'sync', 'retries 3× on any error'], ['gw', 'checkout', 'sync', '30 s timeout, retries 3×'], ['checkout', 'psp', 'sync', 'no timeout, 3 retries, no idempotency key'], ['checkout', 'orders', 'sync'],
        ['gw', 'search', 'sync'], ['search', 'index', 'sync']] },
    flaws: [
      { target: 'gw', tag: 'spof', why: 'One gateway instance fronts checkout, search and product pages: when it fails or its connections fill with slow checkouts, the whole shop is down. Run several instances and give each upstream its own connection limit.' },
      { target: 'f3', tag: 'sync-third-party', why: 'Checkout waits on the provider with no timeout and retries without an idempotency key: a slow provider holds every worker, and a retried charge can bill twice. Set a timeout below the caller\'s, add a breaker and send an idempotency key.' },
    ],
    hints: ['Which box has no partner?', 'Which arrow leaves your system with no timeout?'],
    explanation: 'Search and checkout are redundant tiers, but they share one gateway. The retries on the first two arrows amplify the problem too (up to 4 × 4 × 4 = 64 provider calls per click): in the written review you would fix them by retrying at one layer only.',
    skills: ['resilience', 'system-design'],
  }),
  diagramEx({
    slug: 'critique-public-webhooks', task: 'critique', title: 'Critique: public API and webhooks',
    prompt: CRIT('A public API lets 3,000 customer integrations update orders; every update notifies the customer\'s webhook endpoints. Mobile clients retry on timeouts.'),
    given: { elements: [['app', 'client', 'Customer integration'], ['api', 'service', 'Public API', 3], ['db', 'db', 'Orders DB', 2], ['hooks', 'third-party', 'Customer webhook endpoints'],
      ['jobs', 'queue', 'Webhook retries (no size limit, no dead letter)'], ['worker', 'worker', 'Retry worker', 2]],
      flows: [['app', 'api', 'sync', 'PUT /orders/:id (retried on timeout, no idempotency key)'], ['api', 'db', 'sync', 'update order'], ['api', 'hooks', 'sync', 'POST every subscription before responding'],
        ['api', 'jobs', 'async', 'failed deliveries'], ['jobs', 'worker', 'async'], ['worker', 'hooks', 'sync', 'retry delivery']] },
    flaws: [
      { target: 'f3', tag: 'sync-third-party', why: 'The response waits for every customer endpoint: one slow receiver slows the API for that customer, and a crash after the update loses the notifications. Write a delivery row with the update (an outbox) and deliver from the worker.' },
      { target: 'jobs', tag: 'unbounded-queue', why: 'Retries pile up without a cap or a dead-letter state: a customer whose endpoint is down for a day fills the queue and delays everyone\'s deliveries. Cap attempts with backoff, then dead-letter with a redrive button and per-subscription limits.' },
      { target: 'f1', tag: 'missing-idempotency', why: 'Clients retry the update on timeout with no idempotency key, so a retried request applies twice and fires duplicate webhooks. Accept an Idempotency-Key and return the stored result for a repeat.' },
    ],
    hints: ['What does the integration wait for?', 'What happens to the retry queue during a long receiver outage?'],
    explanation: 'The worker calling the endpoints synchronously is fine: it is off the request path. The same call made by the API before responding is the flaw.',
    skills: ['api-design', 'resilience'],
  }),
  reviewEx({
    slug: 'review-public-api-pr', title: 'Review: the public API and webhooks PR',
    prompt: 'This PR launches the public API for 3,000 customer integrations on six servers. Flag each line with a defect and tag it.',
    code: [
      '// auth middleware',
      "const row = await db.get('SELECT * FROM api_keys WHERE key = ?', req.get('x-api-key'));",
      "if (!row) return res.status(401).json({ error: 'invalid key ' + req.get('x-api-key') });",
      '',
      '// order update handler',
      "await db.run('UPDATE orders SET status = ? WHERE id = ?', req.body.status, req.params.id);",
      "for (const sub of await db.all('SELECT * FROM webhooks WHERE owner_id = ?', row.owner_id)) {",
      '  try {',
      "    await fetch(sub.url, { method: 'POST', body: JSON.stringify(order) });",
      '  } catch (e) {',
      "    setTimeout(() => fetch(sub.url, { method: 'POST', body: JSON.stringify(order) }), 1000);",
      '  }',
      '}',
      'res.json(order);',
    ].join('\n'),
    issues: [
      { match: "WHERE key = ?', req.get", category: 'security', note: 'Raw API keys are stored and looked up directly, so a leaked backup hands out working keys. Store a public prefix plus a hash of the secret and compare with timingSafeEqual.' },
      { match: "'invalid key ' + req.get", category: 'security', note: 'The 401 echoes the presented key into the response and probably the logs. Return a generic error and log only the key prefix.' },
      { match: "'UPDATE orders SET status = ? WHERE id = ?'", category: 'security', note: 'The update is not scoped to the key\'s owner (or checked for an orders:write scope), so any key can change any order by id.' },
      { match: "await fetch(sub.url, { method: 'POST'", category: 'performance', note: 'Webhooks are delivered inline, one after another: each slow receiver adds up to its timeout to the API response. Write deliveries with the update and send them from a worker.' },
      { match: 'setTimeout(() => fetch', category: 'bug', note: 'The only retry is a timer in memory: lost on deploy or crash, with no backoff, no cap and no record. Persist deliveries with attempts and a next-attempt time.' },
    ],
    hints: ['Read the auth middleware as an attacker would.', 'What happens to a delivery when the process restarts?'],
    explanation: 'This is the course 32 PR review as a diff: three security defects in twelve lines, and a delivery design that couples the API to its customers\' endpoints.',
    skills: ['api-design', 'security'],
  }),
]);

// ---------------------------------------------------------------- lesson 2: the data path

const dataPath = lesson('data-path', 'Flaws on the data path', `
**What you already know.** An event is published reliably only when the path from the request to the broker runs through a saved outbox row ([System Design Fundamentals: the outbox on the diagram](/lesson/system-design-fundamentals/async-queues/delivery-outbox)), and every table has exactly one owning service ([Production and evolution: shared databases](/lesson/production-architecture/smells/data-smells)). This lesson finds where a design breaks those rules.

## Follow one write

A data-path critique follows a write from the request to every copy of it: the database, the events, the caches, the search index, the reports. The planted flaws are the places where the copies can disagree:

1. **Publish before persist.** The API publishes \`order.placed\` and then saves the order, or saves and publishes as two steps. A crash between them leaves an event with no order, or an order nobody hears about. Fix: an outbox row in the same transaction, published by a relay.
2. **A cache with no invalidation.** Something writes the data (an admin tool, an import, another service) and nothing tells the cache. Fix: name the writer that deletes the key after its commit, or the TTL the product accepts.
3. **A shared database.** Two services write the same tables, so neither owns the rules or can migrate alone, and the cache owner never hears about the other's writes.

Consumers add two more: **at-least-once delivery without deduplication** (a redelivered top-up credits twice) and **unbounded queues**.

### Worked example: which stores have more than one writer?

\`\`\`js
function sharedStores(graph) {
  const kind = new Map(graph.elements.map((e) => [e.id, e.kind]));
  const writers = new Map();
  for (const f of graph.flows) {
    if (kind.get(f.to) !== 'db') continue;           // only arrows into a store
    const k = kind.get(f.from);
    if (k !== 'service' && k !== 'worker') continue; // replication between stores is not a writer
    if (!writers.has(f.to)) writers.set(f.to, new Set());
    writers.get(f.to).add(f.from);
  }
  return [...writers].filter(([, set]) => set.size > 1)
    .map(([store, set]) => ({ store, writers: [...set].sort() }));
}
\`\`\`

A set per store counts each writer once, however many arrows it draws. The output is the list of ownership questions to ask in the review: "who owns this table, and how does the other service change it?"

### Common mistakes

- Treating "we publish right after the commit" as safe: the crash window is still there.
- Flagging a cache that has an eviction arrow from the only writer, or a search index fed from a change stream (that is eventual consistency by design).
- Calling replication between a primary and its replica a shared database.
- Fixing a double credit in the producer instead of making the consumer idempotent.
`, [
  retrieve('system-design-fundamentals/async-queues/outbox-on-the-diagram', quiz({
    slug: 'quiz-outbox-path', title: 'Reliable events on a diagram',
    prompt: 'On a design diagram, how do you check that events are published reliably?',
    options: ['The only path from the request to the broker goes through the saved outbox row', 'The API publishes to the broker right after its commit, inside the same request handler', 'The broker is replicated across three zones', 'Consumers poll the database instead of the broker, so nothing is ever published twice'],
    answer: 0,
    hints: ['What can a crash between two steps leave behind?'],
    explanation: 'Publishing after the commit still has a crash window. When the event is a row in the same transaction and a relay publishes it, an event exists exactly when the order does.',
    skills: ['event-driven'],
  })),
  retrieve('production-architecture/smells/one-owner-per-table', quiz({
    slug: 'quiz-owner-fix', title: 'A table with two writers',
    prompt: 'Payments sets `orders.paid` directly in the orders database. Which fix keeps the two teams independent?',
    options: ['Only orders writes the table; payments calls its API or sends an event', 'Give payments its own copy of the orders table, kept in sync by replication', 'Add a database trigger that checks the payments team wrote it', 'Merge payments into the orders service'],
    answer: 0,
    hints: ['Who should own the rules for a paid order?'],
    explanation: 'One owner writes the table and enforces its rules; other services ask through its API or an event. Copies are for readers, not for a second writer.',
    skills: ['architecture-smells'],
  })),
  quiz({
    slug: 'quiz-stale-prices', title: 'Old prices after an edit',
    prompt: 'Merchandisers change prices in an admin tool that writes the catalog database directly. The product cache has a one-hour TTL. What is the flaw?',
    options: ['Nothing tells the cache, so shoppers see old prices for up to an hour', 'The cache TTL is too short, so the database gets more reads than needed', 'The database should be sharded', 'Admins should change prices less often'],
    answer: 0,
    hints: ['Follow the price change to the cache.'],
    explanation: 'The admin tool is a second writer the cache owner never hears from. Route admin writes through the API that evicts the key, or publish a change event the cache owner consumes.',
    skills: ['caching'],
  }),
  flashcard({
    slug: 'card-data-path-flaws',
    front: 'Name the five flaws a reviewer looks for on a data path.',
    back: 'Publish before persist, a cache with no invalidation, a database with two writing services, a consumer that is not idempotent under at-least-once delivery, and an unbounded queue.',
    explanation: 'Follow one write to every copy of it and ask how each copy learns about the change.',
  }),
  codeEx({
    slug: 'shared-stores', title: 'Stores with more than one writer', tier: 'core',
    prompt:
      'Using the same graph shape as `syncThirdPartyArrows` (`{ elements: [{ id, kind }], flows: [{ id, from, to, mode }] }`), export `sharedStores(graph)`.\n\n' +
      'A **writer** of a store is a `service` or `worker` box with an arrow (any mode) into a `db` box; arrows from clients, queues or other stores do not count, and a writer with several arrows counts once. Return `[{ store, writers }]` for every store with **two or more** writers, sorted by store id, with `writers` sorted. Do not change the input.',
    starter: S('sharedStores(graph)'),
    solution: code`
      export function sharedStores(graph) {
        const kind = new Map(graph.elements.map((e) => [e.id, e.kind]));
        const writers = new Map();
        for (const f of graph.flows) {
          if (kind.get(f.to) !== 'db') continue;
          const k = kind.get(f.from);
          if (k !== 'service' && k !== 'worker') continue;
          if (!writers.has(f.to)) writers.set(f.to, new Set());
          writers.get(f.to).add(f.from);
        }
        return [...writers]
          .filter(([, set]) => set.size > 1)
          .map(([store, set]) => ({ store, writers: [...set].sort() }))
          .sort((a, b) => (a.store < b.store ? -1 : 1));
      }
    `,
    tests: [
      t('the orders table has two writers', `${has('sharedStores')}
        const g = { elements: [{ id: 'orders', kind: 'service' }, { id: 'payments', kind: 'service' }, { id: 'odb', kind: 'db' }, { id: 'pdb', kind: 'db' }],
          flows: [{ id: 'f1', from: 'orders', to: 'odb', mode: 'sync' }, { id: 'f2', from: 'payments', to: 'odb', mode: 'sync' }, { id: 'f3', from: 'payments', to: 'pdb', mode: 'sync' }] };
        assert.deepStrictEqual(mod.sharedStores(g), [{ store: 'odb', writers: ['orders', 'payments'] }]);`),
      t('clients, replication and repeated arrows do not add writers', `${has('sharedStores')}
        const g = { elements: [{ id: 'web', kind: 'client' }, { id: 'api', kind: 'service' }, { id: 'db', kind: 'db' }, { id: 'replica', kind: 'db' }, { id: 'q', kind: 'queue' }],
          flows: [{ id: 'a', from: 'web', to: 'db', mode: 'sync' }, { id: 'b', from: 'api', to: 'db', mode: 'sync' }, { id: 'c', from: 'api', to: 'db', mode: 'async' }, { id: 'd', from: 'db', to: 'replica', mode: 'async' }, { id: 'e', from: 'q', to: 'replica', mode: 'async' }] };
        assert.deepStrictEqual(mod.sharedStores(g), []);`),
      t('workers count, and both lists are sorted', `${has('sharedStores')}
        const g = { elements: [{ id: 'zeta', kind: 'service' }, { id: 'alpha', kind: 'worker' }, { id: 'mid', kind: 'service' }, { id: 'sdb', kind: 'db' }, { id: 'adb', kind: 'db' }],
          flows: [{ id: 'f1', from: 'zeta', to: 'sdb', mode: 'sync' }, { id: 'f2', from: 'alpha', to: 'sdb', mode: 'async' }, { id: 'f3', from: 'mid', to: 'adb', mode: 'sync' }, { id: 'f4', from: 'zeta', to: 'adb', mode: 'sync' }, { id: 'f5', from: 'mid', to: 'sdb', mode: 'sync' }] };
        assert.deepStrictEqual(mod.sharedStores(g), [{ store: 'adb', writers: ['mid', 'zeta'] }, { store: 'sdb', writers: ['alpha', 'mid', 'zeta'] }]);`),
      t('works on frozen input', `${has('sharedStores')}
        const g = Object.freeze({ elements: Object.freeze([Object.freeze({ id: 'b', kind: 'service' }), Object.freeze({ id: 'a', kind: 'service' }), Object.freeze({ id: 'd', kind: 'db' })]),
          flows: Object.freeze([Object.freeze({ id: 'x', from: 'b', to: 'd', mode: 'sync' }), Object.freeze({ id: 'y', from: 'a', to: 'd', mode: 'sync' })]) });
        assert.deepStrictEqual(mod.sharedStores(g), [{ store: 'd', writers: ['a', 'b'] }]);`),
    ],
    hints: ['A Map from store id to a Set of writer ids.', 'Keep only arrows from a service or worker into a db.'],
    explanation: 'A set per store makes the count about services, not arrows, and the kind checks keep replication and clients out. Each entry in the result is an ownership question for the review.',
    skills: ['architecture-smells', 'system-design'],
  }),
  outputEx({
    slug: 'output-crash-window', title: 'A crash between two writes',
    prompt: 'The handler saves the order, then publishes the event. A crash happens after the save for order 2. What does this print?',
    code: code`
      const db = [];
      const events = [];
      function placeOrder(id, crashAfterSave) {
        db.push(id);
        if (crashAfterSave) return 'crashed';
        events.push('order.placed:' + id);
        return 'ok';
      }
      console.log(placeOrder(1, false), placeOrder(2, true), placeOrder(3, false));
      console.log('orders', db.join(','), '| events', events.join(','));`,
    hints: ['Order 2 is saved; does its event exist?'],
    explanation: 'Order 2 exists with no event: nobody downstream (warehouse, email) will ever hear about it. Publishing first would invert the bug (an event for an order that failed). An outbox row written in the same transaction as the order removes the window.',
    skills: ['event-driven'],
  }),
  diagramEx({
    slug: 'critique-task-integrations', task: 'critique', title: 'Critique: task creation with integrations', tier: 'core',
    prompt: CRIT('Creating a task in a project tracker announces it to other services and to customer webhooks. Customers report slow task creation when one of their endpoints is down, and events for tasks that do not exist.'),
    given: { elements: [['web', 'client', 'Browser'], ['api', 'service', 'Tasks API', 2], ['db', 'db', 'Tasks DB', 2], ['events', 'queue', 'Task events', 2], ['mailer', 'worker', 'Assignment email worker', 2],
      ['email', 'third-party', 'Email provider'], ['hooks', 'third-party', 'Customer webhook endpoints']],
      flows: [['web', 'api', 'sync', 'POST /tasks'], ['api', 'events', 'async', 'publish task.created, then commit'], ['api', 'db', 'sync', 'insert task (commits after the publish)'],
        ['events', 'mailer', 'async'], ['mailer', 'email', 'sync', 'send'], ['api', 'hooks', 'sync', 'POST each webhook before responding']] },
    flaws: [
      { target: 'f2', tag: 'publish-before-persist', why: 'The event goes out before the task is committed: if the insert fails or the process crashes, consumers and the email describe a task that does not exist. Write an outbox row in the same transaction and let a relay publish it.' },
      { target: 'f6', tag: 'sync-third-party', why: 'Task creation waits on every customer endpoint, so one dead endpoint slows the whole tenant. Deliver webhooks from the outbox through a worker with retries and a dead-letter state.' },
    ],
    hints: ['Which happens first, the publish or the commit?', 'What does the user wait for?'],
    explanation: 'This is the course 31 "side effects in the request handler" review as a diagram. The email worker is fine: it consumes events off the request path. Both flaws disappear with one design: the task and its outbox row in one transaction, everything else from the relay.',
    skills: ['event-driven', 'system-design'],
  }),
  diagramEx({
    slug: 'critique-task-boards', task: 'critique', title: 'Critique: stale task boards', tier: 'core',
    prompt: CRIT('Users rename a task and the board shows the old name; a task moved to another project shows on both boards for up to 10 minutes. A nightly import adds tasks from a partner tool.'),
    given: { elements: [['web', 'client', 'Browser'], ['api', 'service', 'Tasks API', 6], ['primary', 'db', 'Postgres primary', 2], ['replica', 'db', 'Read replicas', 2], ['boards', 'cache', 'Board cache (10-min TTL)', 2],
      ['import', 'service', 'Partner import service', 2]],
      flows: [['web', 'api', 'sync'], ['api', 'primary', 'sync', 'UPDATE task'], ['primary', 'replica', 'async', 'replication'], ['api', 'replica', 'sync', 'read task and board'],
        ['api', 'boards', 'sync', 'read board:<projectId>, fill on miss'], ['import', 'primary', 'sync', 'nightly INSERT of tasks, directly']] },
    flaws: [
      { target: 'boards', tag: 'cache-no-invalidation', why: 'Nothing removes a board entry when a task changes, so renames and moves stay invisible until the 10-minute TTL, and a move affects two boards. Delete both boards\' keys after the commit (or bump a per-project generation in the key).' },
      { target: 'primary', tag: 'shared-db', why: 'The nightly partner import writes task rows straight into the database, bypassing the API that owns the tasks, their rules and their cache keys. Import through the API (or a service method that also invalidates).' },
    ],
    hints: ['What tells the board cache that a task moved?', 'Who writes the primary besides the API?'],
    explanation: 'This is the course 31 "my changes disappear" bug report as a diagram. Replica lag is the other cause of the old name after a save; it is not a planted flaw here, but the written review would add read-your-writes routing for the user who just saved.',
    skills: ['caching', 'system-design'],
  }),
  diagramEx({
    slug: 'critique-admin-dashboard', task: 'critique', title: 'Critique: the admin dashboard',
    prompt: CRIT('The store takes 1.5 million orders a day. A new admin dashboard refreshes every 15 s for about 150 admins, and refunds can change yesterday\'s totals.'),
    given: { elements: [['admin', 'client', 'Admin browser'], ['dash', 'service', 'Dashboard API', 2], ['checkout', 'service', 'Checkout API', 3], ['db', 'db', 'Orders DB (checkout primary)', 2],
      ['totals', 'cache', 'Daily totals cache (24 h TTL)', 2], ['web', 'client', 'Shoppers']],
      flows: [['admin', 'dash', 'sync', 'refresh every 15 s'], ['dash', 'totals', 'sync', 'read totals, fill on miss'], ['dash', 'db', 'sync', 'year-long GROUP BY on every miss'],
        ['web', 'checkout', 'sync'], ['checkout', 'db', 'sync', 'write orders and refunds']] },
    flaws: [
      { target: 'db', tag: 'shared-db', why: 'Dashboard queries run on the checkout primary next to checkout\'s writes, owned by another service: a year-long aggregate every few seconds competes with checkout. Serve reports from a summary table or a replica, owned and fed by the orders side.' },
      { target: 'totals', tag: 'cache-no-invalidation', why: 'Refunds change past days, but nothing updates or evicts the cached totals, so the dashboard shows wrong revenue for up to a day. Adjust the summary row in the refund transaction, or evict the affected day.' },
    ],
    hints: ['Which database work competes with checkout?', 'What happens to cached totals after a refund?'],
    explanation: 'This is the course 32 dashboard review as a diagram. Read load from reporting and correctness of derived numbers are the two data-path questions every dashboard design must answer.',
    skills: ['caching', 'scalability'],
  }),
  reviewEx({
    slug: 'review-wallet-topups-pr', title: 'Review: the wallet top-up PR',
    prompt: 'A wallet service handles card top-ups; the broker delivers at least once, and mobile clients retry `POST /topups` on timeouts. Flag every line that can leave a user with a wrong balance or a duplicate SMS, and tag it.',
    code: [
      "app.post('/topups', async (req, res) => {",
      "  const topup = await db.run('INSERT INTO topups (id, user_id, amount) VALUES (?, ?, ?)', [uuid(), req.user.id, req.body.amount]);",
      "  await broker.publish('topup.completed', { userId: req.user.id, amount: req.body.amount });",
      '  res.status(201).json(topup);',
      '});',
      '',
      "broker.subscribe('topup.completed', async (msg) => {",
      "  await db.run('UPDATE balances SET amount = amount + ? WHERE user_id = ?', [msg.amount, msg.userId]);",
      "  await sms.send(msg.userId, 'Your wallet was topped up');",
      '});',
    ].join('\n'),
    issues: [
      { match: '[uuid(), req.user.id', category: 'bug', note: 'A retried POST creates a second top-up with a fresh uuid. Accept an Idempotency-Key, store it with a unique constraint, and return the original result for a repeat.' },
      { match: "await broker.publish('topup.completed'", category: 'bug', note: 'Two writes with a crash window between them: the top-up is saved and the balance never credited. The event also has no id to deduplicate on. Write an outbox row (id = top-up id) in the same transaction and let a relay publish it.' },
      { match: 'UPDATE balances SET amount = amount + ?', category: 'bug', note: 'At-least-once delivery means a redelivered message credits the balance twice. Record the message id in a processed table in the same transaction as the update, and skip repeats.' },
      { match: 'await sms.send(', category: 'bug', note: 'If the SMS call throws after the update, the message is redelivered and the balance is credited again. Commit the credit first, then send the SMS as its own step, deduplicated by message id.' },
    ],
    hints: ['What happens on a retry, a crash and a redelivery?'],
    explanation: 'This is the course 29 design review as a diff. Each bug is a different duplicate or a different gap; the fix is the standard trio: idempotency key at the API, outbox for publishing, idempotent consumer.',
    skills: ['event-driven', 'data-integrity'],
  }),
  reviewEx({
    slug: 'review-flash-sale-pr', title: 'Review: the flash-sale checkout PR',
    prompt: 'A PR adds checkout for next week\'s flash sale (about 300 stock writes per second on 20 SKUs). The mobile app retries on timeout and users double-tap Buy. Flag each defect and tag it.',
    code: [
      "app.post('/checkout', async (req, res) => {",
      '  for (const item of req.body.items) {',
      "    const p = await db.get('SELECT stock FROM products WHERE sku = ?', item.sku);",
      "    if (p.stock < item.qty) return res.status(409).json({ error: 'out of stock' });",
      '  }',
      "  const orderId = await db.insert('orders', { status: 'paid', total: req.body.total });",
      '  for (const item of req.body.items) {',
      "    const p = await db.get('SELECT stock FROM products WHERE sku = ?', item.sku);",
      "    await db.run('UPDATE products SET stock = ? WHERE sku = ?', p.stock - item.qty, item.sku);",
      '  }',
      '  await chargeCard(req.body.cardToken, req.body.total);',
      '  res.json({ orderId });',
      '});',
    ].join('\n'),
    issues: [
      { match: 'if (p.stock < item.qty)', category: 'bug', note: 'Check-then-act: two buyers of the last unit both pass the check. Use a conditional `UPDATE ... SET stock = stock - ? WHERE sku = ? AND stock >= ?` inside one transaction for all lines.' },
      { match: "{ status: 'paid', total: req.body.total }", category: 'security', note: 'The total comes from the client, and the order is marked paid before the card is charged. Price lines from the catalog and start the order as pending.' },
      { match: "'UPDATE products SET stock = ? WHERE sku = ?'", category: 'bug', note: 'Absolute writes of a value computed in JS lose concurrent sales (two requests read 10, both write 9). Decrement in SQL.' },
      { match: 'await chargeCard(req.body.cardToken', category: 'bug', note: 'Retries and double taps charge again: there is no idempotency key, stored with the order and passed to the payment provider.' },
    ],
    hints: ['Run two buyers of the last unit through the code at once.', 'Who decides the price?'],
    explanation: 'This is the course 32 checkout review as a diff: concurrency, trust and duplicate-request defects. Each has a standard database-level fix, which is what a reviewer should ask for.',
    skills: ['data-integrity', 'concurrency'],
  }),
]);

export default module_(M, 'Critique This Design: Planted Flaws', [requestPath, dataPath]);
