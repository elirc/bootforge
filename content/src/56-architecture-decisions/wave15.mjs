// Wave 15 (c17a): core shape, retrievals, new formats and senior-delta items for Architecture Decisions.
// Every teaching lesson: one quiz, one core code item, a core explain-back, and its worked example or a
// new-format item (diagram, estimate, review, branch); each module has one core new-format item. Rule-table code
// drills that only transcribe the prompt (C-04) are cut: the decision they encoded is now a diagram, an estimate, a
// review or an explain-back. Each key idea gets an "upgrade this answer" item built from its senior line.
import { quiz, estimateEx, reviewEx, branchEx, retrieve } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import { explain, upgrade, shape } from './_w15.mjs';

const I = (m, slug) => `architecture-decisions/${m}/${slug}`;
const dropReviewOf = (ex) => { const { reviewOf, ...rest } = ex; return rest; };

// ---------- boundaries ----------

const boundaries = {
  lessons: {
    'choosing-structure': {
      cut: ['structure-advice'],
      add: [
        diagramEx({
          slug: 'diagram-distributed-monolith',
          task: 'critique',
          title: 'Critique: the "microservices" checkout',
          difficulty: 2,
          prompt: 'A team split its monolith into three services last quarter. Deploys still have to be coordinated, and an outage in billing takes orders down with it. **Flag the flaws in this design and name each one.**',
          given: {
            elements: [['web', 'client', 'Web app'], ['orders', 'service', 'Orders service', 2], ['billing', 'service', 'Billing service', 2], ['shipping', 'service', 'Shipping service', 2], ['pg', 'db', 'Shared Postgres']],
            flows: [
              { id: 'w', from: 'web', to: 'orders', mode: 'sync', label: 'POST /orders' },
              { id: 'ob', from: 'orders', to: 'billing', mode: 'sync', label: 'GET /invoices' },
              { id: 'bo', from: 'billing', to: 'orders', mode: 'sync', label: 'GET /orders/:id' },
              { id: 'os', from: 'orders', to: 'shipping', mode: 'async', label: 'OrderPaid' },
              { id: 'op', from: 'orders', to: 'pg', mode: 'sync', label: 'orders tables' },
              { id: 'bp', from: 'billing', to: 'pg', mode: 'sync', label: 'reads orders tables too' },
              { id: 'sp', from: 'shipping', to: 'pg', mode: 'sync', label: 'reads orders tables too' },
            ],
          },
          flaws: [
            { target: 'pg', tag: 'shared-db', why: 'All three services read and write the same tables, so a schema change in orders breaks billing and shipping: that is why deploys still have to be coordinated.' },
            { target: 'ob', tag: 'sync-cycle', why: 'Orders calls billing and billing calls orders synchronously: neither can deploy or fail on its own, and a slow billing stalls order requests.' },
            { target: 'bo', tag: 'sync-cycle', why: 'The return call closes the cycle. Billing should keep its own copy of what it needs (from events) or orders should pass it in the request.' },
          ],
          explanation: 'This is a distributed monolith: services that share a database and call each other in a cycle keep all the coupling of the monolith and add network failures. Either give each service its own data and break the cycle with events, or merge them back into a modular monolith until a real driver appears.',
          skills: ['architecture-decisions', 'system-design'],
        }),
        explain({
          slug: 'explain-modular-monolith',
          title: 'Explain: why start with a modular monolith',
          prompt: 'In 2–3 sentences, explain why a CRUD product usually starts as a modular monolith, and what would justify splitting out a service.',
          solution: 'A modular monolith gives one deploy, real transactions and in-process calls, while its modules keep the code separable. Split a module out only for a named driver: independent scaling or deploys, a separate owning team, or fault isolation. Splitting early buys network hops and distributed failures for nothing.',
          rubric: [
            ['default', 'Says a modular monolith is the default and what it keeps simple (one deploy, transactions, in-process calls).'],
            ['drivers', 'Names the drivers that justify a split: scaling, deploy cadence, team ownership, fault isolation.'],
            ['why', 'Says premature microservices are the most expensive architecture mistake in CRUD shops.'],
          ],
          hints: ['What do you pay for every new network boundary?'],
          explanation: 'Interviewers ask "monolith or microservices?" to hear the drivers, not a preference.',
          skills: ['architecture-decisions'],
        }),
        upgrade({
          slug: 'upgrade-modular-monolith',
          ideaId: I('boundaries', 'modular-monolith-first'),
          title: 'monolith or microservices',
          question: 'Monolith or microservices for our new B2B invoicing product?',
          mid: 'A modular monolith: one deployable with clear modules for invoicing, customers and payments, because the team is small and microservices add network calls and operational cost.',
          solution: 'A modular monolith with invoicing, customers and payments as modules, because the team is small and every service boundary costs network calls and operations. I would also say what would change my mind: when a second team owns payments and its deploys collide with ours more than a couple of times a week, or when PDF rendering has to scale on its own, that module becomes the first service. Its seam is stable because it owns its tables and has few callers.',
        }),
        upgrade({
          slug: 'upgrade-boundaries-teams',
          ideaId: I('boundaries', 'boundaries-follow-teams'),
          title: 'drawing boundaries for three teams',
          question: 'We have three product teams. How should we draw service boundaries?',
          mid: 'Along business capabilities, such as catalog, ordering and billing, so that each service has one clear responsibility and owns its own data.',
          solution: 'Along business capabilities (catalog, ordering, billing), each owning its data, and along the teams: each boundary gets exactly one owning team, because by Conway\'s law a service two teams share turns into a standing negotiation. With three teams I would propose three modules or services with named owners, and move a boundary when the organization changes rather than let two teams share a deploy.',
        }),
      ],
      core: ['quiz-default-shape', 'worked-split-or-not', 'network-cost', 'diagram-distributed-monolith', 'explain-modular-monolith'],
    },
    'module-boundaries': {
      add: [
        explain({
          slug: 'explain-enforced-boundaries',
          title: 'Explain: keeping module boundaries',
          prompt: 'In 2–3 sentences, explain how the module boundaries inside one codebase are kept from decaying.',
          solution: 'Each module exposes a public interface, an import rule checked in CI fails the build on deep imports into another module\'s internals, and each module owns its tables, so others call its API instead of querying them. Unenforced boundaries erode one shortcut at a time into a big ball of mud.',
          rubric: [
            ['interface', 'Names a public interface per module and an import rule enforced in CI.'],
            ['data', 'Says each module owns its tables; others go through its API or a published view.'],
            ['why', 'Says boundaries that are not enforced decay into a big ball of mud.'],
          ],
          hints: ['What stops the next deadline-driven shortcut?'],
          explanation: '"We use interfaces" is the mid answer; "the build fails" is the mechanism.',
          skills: ['architecture-decisions'],
        }),
        upgrade({
          slug: 'upgrade-enforced-boundaries',
          ideaId: I('boundaries', 'enforced-module-boundaries'),
          title: 'modules that stay modules',
          question: 'How do you keep the modules of a monolith separate over time?',
          mid: 'Each module exposes a public interface, and an import rule in CI fails the build when one module imports another module\'s internals.',
          solution: 'Each module has a public interface, and a CI import rule fails the build on deep imports. I would also make each module own its tables: no other module queries them; it calls the owner\'s API or reads a view the owner publishes. That is what lets a module become a service later without a data migration, which is the expensive part of every extraction.',
        }),
      ],
      core: ['quiz-deep-import', 'worked-instability', 'boundary-violations', 'spot-deep-import', 'explain-enforced-boundaries'],
    },
  },
};

// ---------- communication ----------

const communication = {
  lessons: {
    'sync-async': {
      cut: ['classify-call'],
      add: [
        diagramEx({
          slug: 'diagram-checkout-sync',
          title: 'Draw: what checkout waits for',
          difficulty: 2,
          prompt: 'Checkout must confirm payment and reserve stock before it shows "order placed". The receipt email and loyalty points may lag by minutes and must not fail checkout when their services are down. No event may be published for an order that was not saved. Draw checkout with the parts below (not every part belongs).',
          parts: [['web', 'client', 'Web app'], ['checkout', 'service', 'Checkout API'], ['pay', 'third-party', 'Payment provider'], ['stock', 'service', 'Inventory service'],
            ['orders', 'db', 'Orders DB'], ['events', 'queue', 'Order events'], ['mailer', 'worker', 'Receipt worker'], ['points', 'worker', 'Loyalty worker'], ['cdn', 'cdn', 'CDN']],
          constraints: [
            { rule: 'edge', from: 'checkout', to: 'pay', mode: 'sync', label: 'Checkout waits for the payment result' },
            { rule: 'edge', from: 'checkout', to: 'stock', mode: 'sync', label: 'Checkout reserves stock before confirming' },
            { rule: 'before', from: 'checkout', first: 'orders', then: 'events', label: 'The order is saved before its event is published' },
            { rule: 'noPath', from: 'checkout', to: 'mailer', mode: 'sync', label: 'Checkout never waits on the receipt' },
            { rule: 'noPath', from: 'checkout', to: 'points', mode: 'sync', label: 'Checkout never waits on loyalty points' },
            { rule: 'path', from: 'events', to: 'mailer', label: 'The receipt is still sent' },
            { rule: 'path', from: 'events', to: 'points', label: 'Loyalty points are still awarded' },
            { rule: 'absent', node: 'cdn', label: 'No CDN belongs on this write path' },
            { rule: 'acyclicSync' },
          ],
          reference: { elements: ['web', 'checkout', 'pay', 'stock', 'orders', 'events', 'mailer', 'points'], flows: [
            ['web', 'checkout', 'sync', 'POST /checkout'], ['checkout', 'stock', 'sync', 'reserve'], ['checkout', 'pay', 'sync', 'charge'],
            ['checkout', 'orders', 'sync', 'insert order + outbox row'], ['orders', 'events', 'async', 'relay publishes'],
            ['events', 'mailer', 'async', 'OrderPlaced'], ['events', 'points', 'async', 'OrderPlaced']] },
          explanation: 'Only the two answers the user needs now (payment, stock) are synchronous; their availabilities multiply on the checkout path. Everything that can lag hangs off the outbox-fed topic, so an email or loyalty outage delays work instead of failing checkouts.',
          skills: ['architecture-decisions', 'system-design'],
        }),
        explain({
          slug: 'explain-sync-when-needed',
          title: 'Explain: what stays synchronous',
          prompt: 'In 2–3 sentences, explain how you decide whether a call in a request path stays synchronous, and what a chain of synchronous calls costs.',
          solution: 'A call stays synchronous only when the user needs its answer before the response, such as payment or a stock reservation; work that can lag or fail on its own (email, points, analytics) goes through a queue. Availabilities multiply along a sync chain: five 99.9% services in a row give about 99.5%.',
          rubric: [
            ['rule', 'States the rule: synchronous only when the user needs the answer now.'],
            ['async', 'Moves work that can lag or fail independently to a queue.'],
            ['why', 'Says sync chains multiply latency and failure probability, with a number or the multiplication.'],
          ],
          hints: ['Multiply 0.999 by itself a few times.'],
          explanation: 'The senior version of this answer comes with the availability arithmetic.',
          skills: ['architecture-decisions'],
        }),
        upgrade({
          slug: 'upgrade-sync-when-needed',
          ideaId: I('communication', 'sync-only-when-needed-now'),
          title: 'the five-call checkout',
          question: 'Checkout calls payments, inventory, email, loyalty and analytics. What should be synchronous?',
          mid: 'Payment and the stock reservation stay synchronous, because the user needs both results before we confirm. Email, loyalty and analytics go through a queue so that they cannot slow checkout down.',
          solution: 'Payment and the stock reservation stay synchronous because the user needs them before we confirm; email, loyalty and analytics go through a queue. With numbers: five 99.9% dependencies in a chain give about 99.5% availability, roughly 3.6 hours of failed checkouts a month. Keeping only checkout, payment and inventory on the path gives about 99.7%, and the queued work still completes when its service recovers.',
        }),
        upgrade({
          slug: 'upgrade-async-costs',
          ideaId: I('communication', 'async-costs-operations'),
          title: 'the cost of a queue',
          question: 'You moved email sending to a queue. What did that cost you?',
          mid: 'It adds work: retries with backoff, a dead-letter queue for messages that keep failing, and idempotent handlers, because delivery is at least once.',
          solution: 'Retries with backoff, a dead-letter queue and idempotent handlers, because delivery is at least once. It also needs alerts: queue depth and the age of the oldest message, a DLQ size above zero, the consumer error rate, and end-to-end lag from order to email sent. Without them a stuck consumer is found by customers asking where their receipt is.',
        }),
      ],
      core: ['quiz-temporal-coupling', 'worked-checkout-boundaries', 'path-availability', 'diagram-checkout-sync', 'explain-sync-when-needed'],
    },
    contracts: {
      add: [
        explain({
          slug: 'explain-expand-contract',
          title: 'Explain: changing a field without a coordinated deploy',
          prompt: 'In 2–3 sentences, explain how two independently deployed services change a message field without a coordinated deploy.',
          solution: 'Expand, then contract: add the new field beside the old one, have readers tolerate both and switch, then stop writing the old field once no consumer reads it. Tolerant readers and consumer contract tests catch a breaking change before it ships, and this matters because old messages can sit in queues for days.',
          rubric: [
            ['steps', 'Gives expand, migrate readers, then contract, each step deployable alone.'],
            ['safety', 'Names tolerant readers or consumer-driven contract tests.'],
            ['why', 'Says breaking changes between independently deployed services cause outages (old messages linger).'],
          ],
          hints: ['Which side must be able to read both shapes, and for how long?'],
          explanation: 'Coordinated deploys are the coupling services were meant to remove; expand-contract lets each step ship alone.',
          skills: ['architecture-decisions', 'api-design'],
        }),
        upgrade({
          slug: 'upgrade-expand-contract',
          ideaId: I('communication', 'additive-contract-evolution'),
          title: 'renaming an event field',
          question: 'You need to rename customerId to accountId in an event that four services read. How?',
          mid: 'Expand and contract: publish both fields, move each consumer over to accountId, then stop publishing customerId.',
          solution: 'Expand and contract: publish both fields, move each consumer to accountId, then stop publishing customerId. The contract step waits for evidence, not a date: I track which consumers still read customerId (contract tests and field-level usage logs) and how long old messages stay in queues and replays, and remove the field only when that has been zero for a full retention window.',
        }),
      ],
      core: ['quiz-tolerant-reader', 'worked-rename-field', 'compatibility', 'spot-compat-direction', 'explain-expand-contract'],
    },
  },
};

// ---------- data-stores ----------

const dataStores = {
  lessons: {
    'sql-or-nosql': {
      cut: ['store-fit', 'embed-or-reference'],
      add: [
        explain({
          slug: 'explain-relational-default',
          title: 'Explain: Postgres as the default',
          prompt: 'In 2–3 sentences, explain why a relational database is the default store for a CRUD product, and when you would add another store.',
          solution: 'CRUD domains have relationships, transactions and ad-hoc queries, which a relational database serves out of the box, and one store is one thing to back up, monitor and keep consistent. Add another store only for an access pattern you can name that Postgres cannot serve at your volume, and say how it stays in sync.',
          rubric: [
            ['default', 'Says relationships, transactions and ad-hoc queries make a relational database the default.'],
            ['when', 'Adds a store only for a named access pattern the primary cannot serve, and says how it is synced.'],
            ['why', 'Says "use Mongo because it scales" is a down-level answer.'],
          ],
          hints: ['Name the query Postgres could not serve.'],
          explanation: 'The senior answer names the pattern and the volume at which the default stops working.',
          skills: ['architecture-decisions', 'databases'],
        }),
        upgrade({
          slug: 'upgrade-relational-default',
          ideaId: I('data-stores', 'relational-default'),
          title: 'the project-management database',
          question: 'Which database would you use for a project-management SaaS?',
          mid: 'Postgres: projects, tasks, users and permissions are relational, and we need transactions and ad-hoc queries for reports.',
          solution: 'Postgres, because projects, tasks, users and permissions are relational and reports need ad-hoc queries. I would also say where the default stops: search and the activity feed. Postgres full-text search serves search until we need typo tolerance and facets over millions of tasks, and one primary takes several thousand writes per second, far above the 200/s we expect; before a second store we would add read replicas.',
        }),
        upgrade({
          slug: 'upgrade-store-cost',
          ideaId: I('data-stores', 'each-store-has-a-cost'),
          title: 'Elasticsearch and Redis?',
          question: 'Should we add Elasticsearch for search and Redis for caching?',
          mid: 'Only if Postgres cannot serve the query. Postgres full-text search may well be enough for now, and every extra store is one more thing to operate.',
          solution: 'Only for a query Postgres cannot serve; its full-text search may be enough today, and every store adds operations. If we add Elasticsearch, I would say how it stays in sync and how it is rebuilt: changes flow from Postgres through an outbox or CDC with version checks, and a full reindex from Postgres behind an alias is a routine operation, because a derived store you cannot rebuild becomes a second source of truth.',
        }),
      ],
      core: ['quiz-relational-default', 'worked-fts-or-cluster', 'unmet-requirements', 'output-embed', 'explain-relational-default'],
    },
    'key-design': {
      add: [
        estimateEx({
          slug: 'est-hot-partition',
          title: 'Estimate: the whale tenant\'s partition',
          prompt: 'An orders table is partitioned by `tenant_id` over 40 partitions. Total writes are **4,000/s**, and the largest tenant sends **30%** of them. One partition handles about 1,000 writes/s. **Estimate the write rate on that tenant\'s partition.**',
          unit: 'writes/s',
          answer: 1200,
          tolerance: { factor: 2 },
          chain: '- The average partition sees 4,000 / 40 = 100 writes/s, which looks safe.\n- But one tenant\'s writes all land on one partition: 30% × 4,000 = 1,200 writes/s.',
          decides: '1,200/s is over the 1,000/s a partition takes: the whale tenant needs a bucketed key (tenant_id#0..7) or its own partition, even though the average is only 100/s.',
          skills: ['databases', 'estimation'],
        }),
        explain({
          slug: 'explain-partition-key',
          title: 'Explain: choosing partition and sort keys',
          prompt: 'In 2–3 sentences, explain how you choose a partition key and a sort key for a partitioned table.',
          solution: 'List the queries first. The partition key must spread writes evenly and keep each common query on one partition, often the tenant or user, and the sort key serves that query\'s range and order, such as created time. A skewed key creates a hot partition, and a missing one turns a query into scatter-gather.',
          rubric: [
            ['queries', 'Starts from the list of queries.'],
            ['keys', 'Partition key spreads load and keeps a query on one partition; sort key serves the range and order.'],
            ['why', 'Says hot partitions and scatter-gather queries come from key choice.'],
          ],
          hints: ['What happens to the partition of your largest tenant?'],
          explanation: 'Key design is query design: the keys are chosen for the access patterns, then checked for skew.',
          skills: ['databases'],
        }),
        upgrade({
          slug: 'upgrade-partition-key',
          ideaId: I('data-stores', 'partition-key-design'),
          title: 'keying multi-tenant orders',
          question: 'How would you key an orders table in DynamoDB for a multi-tenant app?',
          mid: 'Partition key tenant_id and sort key created_at#order_id, so that each tenant\'s orders sit on one partition and come back newest first.',
          solution: 'Partition key tenant_id, sort key created_at#order_id, so a tenant\'s orders are on one partition, newest first. The whale tenant breaks this: if one tenant sends 30% of 4,000 writes/s, its partition takes 1,200/s, over a partition\'s limit. I would add a bucket suffix for large tenants (tenant_id#0..7) and fan reads out across the buckets, and plan the resharding: backfill into the new key behind a dual read.',
        }),
      ],
      core: ['quiz-pk-cardinality', 'worked-design-keys', 'serves-query', 'est-hot-partition', 'explain-partition-key'],
    },
  },
};

// ---------- edges ----------

const edges = {
  lessons: {
    'api-style': {
      add: [
        explain({
          slug: 'explain-api-style',
          title: 'Explain: an API style per consumer',
          prompt: 'In 2–3 sentences, explain how you pick an API style for public partners, a mobile app and internal services.',
          solution: 'Public partners get REST: universal clients, HTTP caching and a stable contract they can pin to. A mobile app needing varied aggregates over a slow network gets a BFF or GraphQL, priced for caching and query cost, and internal calls can use gRPC; one domain model sits behind all of them.',
          rubric: [
            ['by-consumer', 'Chooses per consumer: REST for partners, BFF or GraphQL for varied client aggregates, gRPC internally.'],
            ['costs', 'Names a cost of the flexible option (caching, query cost, authorization).'],
            ['why', 'Says the API style question comes up in most full-stack design rounds, so the choice is argued per consumer.'],
          ],
          hints: ['Who calls the API, and over what network?'],
          explanation: 'Mixing styles by consumer, with one domain model behind them, is the answer that holds up to follow-ups.',
          skills: ['api-design'],
        }),
        upgrade({
          slug: 'upgrade-api-style',
          ideaId: I('edges', 'api-style-by-client'),
          title: 'GraphQL for everything?',
          question: 'Should the new product use GraphQL?',
          mid: 'For the mobile app, which needs different aggregates per screen, GraphQL or a BFF makes sense. The public partner API stays REST.',
          solution: 'GraphQL or a BFF for the mobile app, REST for partners. GraphQL has two specific costs I would plan for: caching, since queries are POST bodies (persisted queries fix that), and authorization, which must be checked per field and per object because one query can reach many resources. I would also add query cost limits, so one deep query cannot take the database down.',
        }),
      ],
      core: ['quiz-public-api-style', 'worked-pick-api-style', 'query-depth', 'spot-bff-serial', 'explain-api-style'],
    },
    'rendering-client-data': {
      cut: ['render-strategy', 'page-plan'],
      add: [
        explain({
          slug: 'explain-render-per-page',
          title: 'Explain: rendering per page',
          prompt: 'In 2–3 sentences, explain why rendering is chosen per page, with an example of a static, a server-rendered and a client-rendered page.',
          solution: 'Each page has its own freshness, SEO and personalization needs. Docs and marketing pages are static and cached at the CDN, a product page with live stock is server-rendered or revalidated often, and a logged-in dashboard renders on the client from an API, because personalized responses must never reach a shared cache.',
          rubric: [
            ['per-page', 'Chooses per page from freshness, SEO and personalization.'],
            ['examples', 'Gives a static, a server-rendered and a client-rendered example with the reason.'],
            ['why', 'Says this is the frontend architecture decision every product makes, tied to CDN caching.'],
          ],
          hints: ['Which pages can be cached for everyone?'],
          explanation: '"Use Next.js with SSR" is a framework, not a strategy; the strategy is per page.',
          skills: ['frontend-architecture'],
        }),
        upgrade({
          slug: 'upgrade-render-per-page',
          ideaId: I('edges', 'render-strategy-per-page'),
          title: 'SSR for the storefront?',
          question: 'Should the storefront use server-side rendering?',
          mid: 'Per page: product and category pages are server-rendered for SEO and fresh stock, marketing pages are static, and the account area renders on the client.',
          solution: 'Per page: product and category pages server-rendered, marketing static, the account area client-rendered. I would tie it to measurements: LCP under 2.5 s at p75 on product pages from field data, and CDN caching with a short s-maxage plus stale-while-revalidate, so most SSR requests are served from the edge. Personalized fragments are fetched on the client, so they never land in the shared cache.',
        }),
      ],
      core: ['quiz-ssg-or-ssr', 'worked-product-pages', 'cache-layers', 'spot-cdn-private', 'explain-render-per-page'],
    },
    'gateway-versioning': {
      recap: '**Retrieve from course 24.** Evolve an API additively: add optional fields, and rename or remove only behind a version and a deprecation window ([Versioning and migration](/lesson/api-design/evolution-robustness/versioning-migration)). This lesson adds the hard part with clients you cannot upgrade: measuring who still uses the old shape, and deciding when you may stop serving it.',
      first: [
        retrieve('api-design/evolution-robustness/evolve-additively', quiz({
          slug: 'retrieve-evolve-additively',
          title: 'Changing a field old apps read',
          prompt: 'From course 24: app version 3.2, still used by 40% of mobile users, reads `order.total` as a number. The team wants totals as `{ amount, currency }`. Which change keeps the old app working?',
          options: [
            'Change `total` to the object and ask everyone to update the app today',
            'Move every endpoint to a new /v2 prefix and switch all clients at once',
            'Add a new `totalMoney` field; keep `total` until old traffic is gone',
            'Remove `total` and document the new shape in the changelog',
          ],
          answer: 2,
          tier: 'core',
          hints: ['An installed app cannot be changed. Which option leaves what it reads untouched?'],
          explanation: 'Adding a field is backward compatible: 3.2 keeps reading `total`, new versions read `totalMoney`. Changing or removing `total` breaks every installed old app, and a big-bang /v2 switch cannot move apps that are already on phones.',
        })),
      ],
      cut: ['upgrade-decision'],
      add: [
        reviewEx({
          slug: 'review-versioning-pr',
          title: 'Review: a "small" change to the v1 orders endpoint',
          prompt: 'This PR adds a minimum app version and modernizes the v1 order response. Old mobile versions (3.2 to 3.9) are still in use. Flag each problem and pick its category.',
          before: [
            "app.get('/v1/orders/:id', auth, async (req, res) => {",
            '  const order = await orders.find(req.user.id, req.params.id);',
            "  if (!order) return res.status(404).json({ error: 'not_found' });",
            '  res.json({',
            '    id: order.id,',
            '    total: order.totalCents / 100,',
            '    status: order.status,',
            '  });',
            '});',
          ].join('\n'),
          after: [
            "const MIN_VERSION = '3.10.0';",
            "app.get('/v1/orders/:id', auth, async (req, res) => {",
            "  if (req.get('X-App-Version') < MIN_VERSION) return res.status(426).json({ error: 'upgrade_required' });",
            '  const order = await orders.find(req.user.id, req.params.id);',
            "  if (!order) return res.status(404).json({ error: 'not_found' });",
            '  res.json({',
            '    id: order.id,',
            '    total: { amount: order.totalCents, currency: order.currency },',
            '    state: order.status,',
            '  });',
            '});',
          ].join('\n'),
          issues: [
            { match: "req.get('X-App-Version') < MIN_VERSION", category: 'bug', note: 'Versions compared as strings: "3.9.0" > "3.10.0", so 3.9 passes and 3.10+ users get a 426. Parse and compare numerically.' },
            { match: 'total: { amount', category: 'bug', note: 'Changing the type of an existing v1 field breaks every installed app that reads `total` as a number. Add a new field instead.' },
            { match: 'state: order.status', category: 'bug', note: 'Renaming `status` to `state` in v1 removes a field old apps read. Keep `status`; add a new name only beside it.' },
          ],
          explanation: 'Every change to a versioned response must be additive, and version gates need numeric comparison. A minimum version is raised only after measuring who is still below it.',
          skills: ['api-design', 'code-review'],
        }),
        explain({
          slug: 'explain-unupgradable-clients',
          title: 'Explain: serving apps you cannot upgrade',
          prompt: 'In 2–3 sentences, explain how an API serves mobile app versions you cannot force-upgrade.',
          solution: 'Changes stay backward compatible, and the server keeps old fields and routes for every version still in use. A minimum supported version, enforced with a 426 after a soft prompt for a recommended version, is raised only after measuring old-version traffic, because mobile apps stay installed for years.',
          rubric: [
            ['compatible', 'Keeps changes backward compatible and old routes or fields alive per version in use.'],
            ['minimum', 'Describes a minimum (426) and a recommended version (soft prompt).'],
            ['why', 'Says mobile apps live for years, so traffic is measured before anything is removed.'],
          ],
          hints: ['Who decides when an installed app updates?'],
          explanation: 'The decision to stop serving a version is made from traffic numbers, not from a release date.',
          skills: ['api-design'],
        }),
        upgrade({
          slug: 'upgrade-unupgradable-clients',
          ideaId: I('edges', 'clients-you-cannot-upgrade'),
          title: 'retiring v1',
          question: 'We want to remove the old v1 orders endpoint. How?',
          mid: 'Mark it deprecated, keep it working, ask clients to move to v2, and remove it after a deprecation period.',
          solution: 'Deprecate it, keep it working and move clients to v2. First I would measure: requests per app version on v1, and who they are (an old mobile build, one partner). We raise the minimum supported version only when its users fall below an agreed share, say 2%, show a soft upgrade prompt before any hard 426, and give the partner a date along with their own traffic numbers.',
        }),
      ],
      core: ['retrieve-evolve-additively', 'worked-raise-min-version', 'min-supported-version', 'review-versioning-pr', 'explain-unupgradable-clients'],
    },
  },
};

// ---------- judgment ----------

const judgment = {
  lessons: {
    'build-vs-buy': {
      add: [
        quiz({
          slug: 'quiz-one-way-door',
          title: 'Which decision deserves the long review?',
          prompt: 'Four decisions are open this sprint. Which one deserves an ADR and a review before anyone starts work?',
          options: [
            'Which date-picker component the account settings page should use',
            'Which logging library the new background worker imports first',
            'The keys and tenant column of the new billing tables',
            'Whether the nightly export job runs at 02:00 or 03:00',
          ],
          answer: 2,
          hints: ['Which choice is expensive to change once data and partners depend on it?'],
          explanation: 'The billing schema is a one-way door: once rows, reports and integrations depend on it, changing it means a migration and coordination. The other three are two-way doors that their owner can reverse in an afternoon, so they should be decided quickly.',
        }),
        estimateEx({
          slug: 'est-kafka-tco',
          title: 'Estimate: running Kafka yourself',
          prompt: 'Self-hosting Kafka needs **3 brokers at $400/month** each, plus **half of one engineer** for upgrades and on-call, at **$15,000/month** fully loaded. A managed service quotes $3,000/month. **Estimate the monthly cost of self-hosting.**',
          unit: '$/month',
          answer: 8700,
          tolerance: { factor: 2 },
          chain: '- Machines: 3 × $400 = $1,200/month.\n- People: 0.5 × $15,000 = $7,500/month.\n- Total: about $8,700/month, almost three times the managed quote.',
          decides: 'Once people are priced in, buying is cheaper; self-hosting only wins if the managed bill grows past about $9,000/month or Kafka is core to the product.',
          skills: ['architecture-decisions', 'estimation'],
        }),
        explain({
          slug: 'explain-build-or-buy',
          title: 'Explain: build or buy',
          prompt: 'In 2–3 sentences, explain how you decide whether to build or buy a capability such as email delivery or authentication.',
          solution: 'Buy commodity capabilities that do not differentiate the product, and build the core that customers choose you for. Compare total cost over a few years including engineer time and on-call, not just the vendor bill, and price the exit: data export, rewrite weeks and the adapter seam that keeps a vendor replaceable.',
          rubric: [
            ['core-context', 'Separates commodity (buy) from differentiating core (build).'],
            ['cost', 'Compares total cost with people and on-call included, and prices the exit.'],
            ['why', 'Says build-vs-buy is a senior judgment question, answered with costs rather than taste.'],
          ],
          hints: ['What will the team not build while it maintains this?'],
          explanation: 'Interviewers ask "would you run Kafka?" to see whether you price people and operations.',
          skills: ['architecture-decisions'],
        }),
        upgrade({
          slug: 'upgrade-build-or-buy',
          ideaId: I('judgment', 'buy-commodity-build-core'),
          title: 'our own email delivery?',
          question: 'Should we build our own email delivery or use a provider?',
          mid: 'Buy: email delivery is a commodity, deliverability is hard to get right, and our engineers should work on the product instead.',
          solution: 'Buy: delivery is a commodity and deliverability is hard. I would price the exit and the failure mode too. If sends go through our own queue, a one-hour provider outage means delayed emails, not lost ones; and switching providers is a two-week job if every call goes through one adapter and we keep our own record of what was sent.',
        }),
        upgrade({
          slug: 'upgrade-reversibility',
          ideaId: I('judgment', 'reversibility-sets-care'),
          title: 'endless debates',
          question: 'The team spends weeks debating every technical choice. What do you suggest?',
          mid: 'Match the time spent to how hard a decision is to undo: a library choice is cheap to reverse, so decide quickly; the data model and the public API deserve more care.',
          solution: 'Spend time in proportion to how hard a decision is to undo. I would classify this project\'s decisions explicitly: the tenant data model and the public API are one-way doors (an ADR and a review), the queue library and the UI component kit are two-way doors (the owner decides within a day). Writing the class next to each decision ends the debate about how long to debate.',
        }),
      ],
      core: ['quiz-core-context', 'worked-vendor-bill', 'tco', 'est-kafka-tco', 'explain-build-or-buy'],
    },
    'cost-models': {
      cut: ['cost-review'],
      patch: { 'reserved-count': dropReviewOf },
      add: [
        explain({
          slug: 'explain-unit-economics',
          title: 'Explain: start from unit economics',
          prompt: 'In 2–3 sentences, explain why a cost review starts from unit economics, and what you look for first.',
          solution: 'A total bill hides who and what drives it, so express cost per tenant or per request and compare it with what that tenant pays. Then find the dominant term, such as compute, storage or egress, and optimize it first; shaving a small line item while egress grows saves nothing.',
          rubric: [
            ['units', 'Expresses cost per tenant or per request and compares it with revenue.'],
            ['dominant', 'Finds the dominant term before optimizing.'],
            ['why', 'Says cost reviews are now standard follow-ups, so the answer needs a unit, not a total.'],
          ],
          hints: ['Which tenant costs more than it pays?'],
          explanation: 'Unit economics turns "the bill doubled" into "these tenants are unprofitable", which is a decision someone can make.',
          skills: ['architecture-decisions'],
        }),
        upgrade({
          slug: 'upgrade-unit-economics',
          ideaId: I('judgment', 'unit-economics'),
          title: 'the bill doubled',
          question: 'Our cloud bill doubled this quarter. What do you do?',
          mid: 'Break the bill down per service and per tenant, find the biggest line, and optimize that first instead of trimming small items.',
          solution: 'Break it down per service and tenant and attack the biggest line first. Then connect it to pricing: if the top tenant costs $900 a month and pays $500 on the flat plan, the fix may be a usage tier, not an engineering project. I would report cost per tenant against revenue per tenant every month, so margin problems show up before the bill does.',
        }),
      ],
      core: ['quiz-egress', 'worked-cost-per-tenant', 'monthly-cost', 'spot-allocation-cents', 'explain-unit-economics'],
    },
  },
};

// ---------- adrs ----------

const adrs = {
  lessons: {
    'writing-adrs': {
      add: [
        explain({
          slug: 'explain-adr-shape',
          title: 'Explain: what an ADR is for',
          prompt: 'In 2–3 sentences, explain what an architecture decision record contains, and why it is superseded rather than edited.',
          solution: 'An ADR records the context with numbers, the decision, the alternatives considered fairly, and the consequences including the operational cost. When the decision changes, a new ADR supersedes the old one, so the history of why each choice was made stays readable and the team stops re-arguing settled questions.',
          rubric: [
            ['sections', 'Names context, decision, alternatives and consequences.'],
            ['supersede', 'Says a changed decision gets a new ADR that supersedes the old one.'],
            ['why', 'Says teams that record decisions stop re-arguing them.'],
          ],
          hints: ['What does a new team member need to know a year later?'],
          explanation: 'An ADR is short on purpose: it answers "why is it like this?" for someone who was not there.',
          skills: ['architecture-decisions', 'communication'],
        }),
        upgrade({
          slug: 'upgrade-adr-shape',
          ideaId: I('adrs', 'adr-shape'),
          title: 'what goes in an ADR',
          question: 'What goes in an architecture decision record?',
          mid: 'Context, the decision, the alternatives we considered, and the consequences, kept short in the repository and superseded rather than edited.',
          solution: 'Context, decision, alternatives and consequences, short, in the repo, superseded rather than edited. In the consequences I include the operational cost, not just the benefits: for "Postgres as the job queue", one more table to vacuum and watch, a connection per worker, and an on-call runbook for a stuck job. Those are what the team lives with every day.',
        }),
        upgrade({
          slug: 'upgrade-adrs-with-code',
          ideaId: I('adrs', 'adrs-live-with-code'),
          title: 'where decisions live',
          question: 'Where should architecture decisions live?',
          mid: 'In the repository next to the code, as markdown files reviewed in pull requests like any other change.',
          solution: 'In the repository as markdown, reviewed in pull requests. Each ADR also links to the metric that would reopen it (a dashboard panel or a fitness function), and the code it governs links back to the ADR in a comment, so someone changing the job queue sees the decision and its trigger in the same review.',
        }),
      ],
      core: ['quiz-when-adr', 'worked-adr-pdf-queue', 'current-decision', 'spot-two-accepted', 'explain-adr-shape'],
    },
    'defending-decisions': {
      cut: ['reversibility', 'decision-review'],
      patch: { 'fitness-report': dropReviewOf },
      add: [
        branchEx({
          slug: 'branch-trigger-fired',
          title: 'Debugging session: the revisit trigger fired',
          prompt: 'ADR-14 chose **Postgres as the job queue** (`SKIP LOCKED`) with a revisit trigger: "p95 wait from enqueue to start above 30 s, or more than 500 jobs/s". This morning the fitness function fired: **p95 wait is 45 s**.',
          resolution: 'Exports got their own worker pool, the queue stays on Postgres, and ADR-22 supersedes ADR-14\'s triggers with per-queue wait targets and an owner.',
          steps: [
            { text: 'The alert is real: p95 wait has been 45 s for two days.', question: 'What is your first move?', options: [
              { text: 'Start the migration to Kafka, the alternative ADR-14 rejected', result: 'Two weeks into the migration, the wait is still 45 s: the queue was never the bottleneck.' },
              { text: 'Raise the trigger to 60 s so that the alert stops', result: 'The alert goes quiet; next month export jobs time out and support hears about it first.' },
              { text: 'Find what changed: job volume, a slow job type, or fewer workers', correct: true, result: 'Volume is flat at 120 jobs/s. A new job type, PDF export, takes 40 s and holds a worker for all of it.' },
            ] },
            { text: 'PDF exports (40 s each) share one worker pool with 2-second email jobs.', question: 'What is the fix?', options: [
              { text: 'Give exports their own worker pool with its own concurrency limit', correct: true, result: 'Email jobs start within 2 s again, and export waits show on their own dashboard panel.' },
              { text: 'Double the number of workers for every job type', result: 'Waits drop to 30 s for a week, then climb as exports grow, and Postgres now holds twice the connections.' },
              { text: 'Leave exports out of the wait metric', result: 'The p95 looks healthy while export users wait minutes.' },
            ] },
            { text: 'The queue still runs on Postgres at 120 jobs/s, far below the 500 jobs/s trigger.', question: 'What do you record?', options: [
              { text: 'Edit ADR-14 in place to say that exports are separate now', result: 'The history of why the trigger changed is gone; the next reader cannot tell what was decided when.' },
              { text: 'A new ADR that supersedes ADR-14\'s triggers: per-queue targets, the pool split and an owner', correct: true, result: 'ADR-22 is merged with the fix, and the fitness function now checks each queue separately.' },
              { text: 'Nothing: the fix lives in the code', result: 'Six months later someone proposes Kafka again, with no record that the trigger fired or what it found.' },
            ] },
          ],
          explanation: 'A fired trigger reopens the question; it does not decide it. Investigate what changed, fix the real cause, and record the outcome as a superseding decision with new triggers.',
          skills: ['architecture-decisions', 'debugging'],
        }),
        explain({
          slug: 'explain-revisit-trigger',
          title: 'Explain: revisit triggers',
          prompt: 'In 2–3 sentences, explain what a revisit trigger is and how it changes the way you defend a decision.',
          solution: 'A revisit trigger is the measured condition that would reopen a decision, such as p95 job wait above 30 s or 500 jobs/s, with an owner who checks it. It turns "we chose X" into "we chose X until Y", so under pushback you can concede the alternative\'s strengths and still hold the decision.',
          rubric: [
            ['measured', 'Defines a trigger as a measured threshold with an owner.'],
            ['defense', 'Says it lets you concede the alternative\'s strengths and still decide.'],
            ['why', 'Says it turns "we chose X" into "we chose X until Y".'],
          ],
          hints: ['What number would make you change your mind?'],
          explanation: 'A decision with a trigger can be defended calmly: the disagreement becomes a question about a number.',
          skills: ['architecture-decisions', 'communication'],
        }),
        upgrade({
          slug: 'upgrade-revisit-trigger',
          ideaId: I('adrs', 'revisit-triggers'),
          title: 'when to revisit',
          question: 'How do you know when to revisit an architecture decision?',
          mid: 'Each decision records the conditions that would make us revisit it, such as job volume growing past what Postgres can handle.',
          solution: 'Each decision records what would reopen it, and I make that a number with an owner: p95 enqueue-to-start above 30 s or 500 jobs/s, measured by a fitness function on the dashboard, and the ADR names who reviews it when it fires. Without the threshold and the owner, "revisit when needed" never happens.',
        }),
      ],
      core: ['quiz-two-way-door', 'worked-trigger-fired', 'revisit-due', 'branch-trigger-fired', 'explain-revisit-trigger'],
    },
  },
};

const LAB = { lessons: {}, drop: ['parsons', 'fill-in', 'spot-the-bug', 'matching'] };

export const PLANS = { boundaries, communication, 'data-stores': dataStores, edges, judgment, adrs, 'practice-lab': LAB };

/** Shape one module with its plan. */
export const wave15 = (mod) => (PLANS[mod.id] ? shape(mod, PLANS[mod.id]) : mod);
