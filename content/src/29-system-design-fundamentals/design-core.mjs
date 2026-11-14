import { writtenEx, estimateEx, branchEx, retrieve } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';

// Wave 15 core shape for System Design Fundamentals (c15). Spec-transcription code drills were replaced by
// estimates, diagrams (build and critique) and a debugging session. Each core lesson's core set is: a retrieval quiz,
// one real engineering code item, one design item (estimate, diagram or branch), the lesson's PR design review
// (written) and a short explain-back that states one key idea and its "why".
// applyDesignCore(course) appends the new items, marks the core picks and wraps the retrievals.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

// ---------------------------------------------------------------- estimates

const EST = {
  provisionTarget: estimateEx({
    slug: 'est-provision-target', title: 'Estimate: the provisioning target', tier: 'core', unit: 'requests/s', answer: 9000, tolerance: { rel: 0.05 },
    prompt: 'A service averages **1,000 requests/s**. The busiest minute runs at **3×** the average. Traffic grows **50% a year**, and the plan must hold for **2 years**. The team keeps **25%** of capacity free as headroom, so one lost server or a spike still fits.\n\n**How many requests per second of capacity do you plan for?**',
    chain: '- Peak today: 1,000 × 3 = 3,000/s\n- In 2 years: 3,000 × 1.5 × 1.5 = 6,750/s\n- Headroom divides: 25% free means you may use only 75%, so 6,750 / 0.75 = **9,000/s** (not 6,750 × 1.25 = 8,437)',
    decides: 'The server count and the database plan: 9,000/s at roughly 800/s per server is about a dozen app servers, and the write share of that number decides whether one primary still fits.',
    hints: ['Peak, then growth, then headroom.', 'Keeping 25% free means the load may use 75% of capacity.'],
    skills: ['capacity-estimation'],
  }),
  peakFromHourly: estimateEx({
    slug: 'est-peak-from-hourly', title: 'Estimate: peak QPS from the busiest hour', unit: 'requests/s', answer: 750, tolerance: 1.5,
    prompt: 'A billing API serves **30 million requests a day**. The busiest hour (09:00, when invoices go out) carries **9%** of the day\'s traffic.\n\n**Estimate the average requests per second during that busiest hour.**',
    chain: '- 30,000,000 × 0.09 = 2,700,000 requests in the hour\n- 2,700,000 / 3,600 s = **750/s**\n- For comparison the daily average is 30M / 86,400 ≈ 347/s, so the peak factor is about 2.2',
    decides: 'Size for 750/s plus headroom, not for 347/s; and the peak is predictable (09:00), so a scheduled scale-up works.',
    hints: ['An hour has 3,600 seconds.'],
    skills: ['capacity-estimation'],
  }),
  qpsFromDau: estimateEx({
    slug: 'est-qps-from-dau', title: 'Estimate: peak QPS from daily users', tier: 'core', unit: 'requests/s', answer: 1736, tolerance: 2,
    prompt: 'A notes app has **10 million daily active users**. Each one makes about **5 requests** that hit the API per day. Assume the peak is **3×** the daily average.\n\n**Estimate the peak requests per second.**',
    chain: '- 10M × 5 = 50M requests/day\n- 50M / 86,400 s ≈ 579/s on average (50M / 10^5 ≈ 500 is close enough)\n- × 3 at peak ≈ **1,700/s**',
    decides: 'A handful of stateless app servers behind a load balancer; if writes are a small share, one database primary with replicas is enough. No sharding yet.',
    hints: ['A day has 86,400 seconds; round to 10^5 for mental math.'],
    skills: ['capacity-estimation'],
  }),
  storage5y: estimateEx({
    slug: 'est-storage-5y', title: 'Estimate: storage over five years', unit: 'TB', answer: 274, tolerance: 2,
    prompt: 'An events service stores **50 million records a day**, about **1 KB** each, keeps them **5 years**, and every record is stored on **3 replicas**. Use powers of 1000 (1 TB = 10^12 bytes).\n\n**Estimate the total storage in terabytes.**',
    chain: '- 50M × 1 KB = 50 GB/day\n- × 365 ≈ 18 TB/year, × 5 years ≈ 91 TB\n- × 3 replicas ≈ **274 TB**',
    decides: 'This does not fit on one database server: plan object storage or a partitioned store, and a retention or archiving policy. Forgetting replication would under-buy by 3×.',
    hints: ['Storage grows with totals, not peaks: no peak factor here.', 'Do not forget the replicas.'],
    skills: ['capacity-estimation'],
  }),
  bandwidth: estimateEx({
    slug: 'est-bandwidth', title: 'Estimate: egress bandwidth', unit: 'Mbps', answer: 800, tolerance: 2,
    prompt: 'An image API serves **2,000 responses a second** at peak, each about **50 KB**.\n\n**Estimate the outgoing bandwidth in megabits per second.**',
    chain: '- 2,000 × 50 KB = 100 MB/s\n- Links are rated in bits: 100 MB/s × 8 = **800 Mbps**',
    decides: 'One 1 Gbps network interface is nearly saturated, so images belong on a CDN; the API then serves only cache misses.',
    hints: ['Network links are quoted in bits, storage in bytes.'],
    skills: ['capacity-estimation'],
  }),
  serversNeeded: estimateEx({
    slug: 'est-servers-needed', title: 'Estimate: how many app servers?', unit: 'servers', answer: 22, tolerance: { rel: 0.15 },
    prompt: 'Peak load is **12,000 requests/s**. A load test shows one app server handles **800 requests/s** before latency climbs. The team runs servers at no more than **70%** of that, so a lost server or a spike still fits.\n\n**How many app servers do you run at peak?**',
    chain: '- Usable capacity per server: 800 × 0.7 = 560/s\n- 12,000 / 560 ≈ 21.4, rounded **up** to 22 servers\n- Without the 70% rule you would get 15, and the first lost server would push the rest past their limit',
    decides: 'The fleet size and the autoscaling floor; it also shows the database must take whatever share of 12,000/s are writes.',
    hints: ['Divide by the usable capacity, not the raw capacity.', 'Round servers up.'],
    skills: ['capacity-estimation'],
  }),
  chatMessages: estimateEx({
    slug: 'est-chat-messages', title: 'Estimate: messages per second for a chat service', unit: 'messages/s', answer: 69444, tolerance: 2,
    prompt: 'A chat service has **50 million daily active users**, each sending about **40 messages a day**. Evenings run at **3×** the daily average.\n\n**Estimate the peak messages per second.**',
    chain: '- 50M × 40 = 2 billion messages/day\n- 2 × 10^9 / 86,400 ≈ 23,000/s on average\n- × 3 at peak ≈ **70,000/s**',
    decides: 'Far beyond one database primary: messages need a store partitioned by conversation, and delivery needs a separate fan-out tier of connection servers.',
    hints: ['2 × 10^9 / 10^5 is a quick check.'],
    skills: ['capacity-estimation', 'system-design'],
  }),
  modNMoved: estimateEx({
    slug: 'est-mod-n-moved', title: 'Estimate: keys moved by resharding', tier: 'core', unit: 'keys', answer: 8000000, tolerance: 1.25,
    prompt: 'A cache cluster holds **10 million keys** routed with `hash(key) % N`. It grows from **4 to 5 nodes**. A key stays put only when `hash % 4` and `hash % 5` happen to agree.\n\n**About how many keys move to a different node?**',
    chain: '- Look at `hash % 20`: a key keeps its node only for the 4 residues 0-3 out of 20, about 20%\n- So about 80% move: **8 million keys**\n- Consistent hashing would move only the share the new node takes over, about 1/5 = 2 million',
    decides: 'With mod N, adding one node is a near-total cache flush and a stampede on the database; use consistent hashing (or rendezvous hashing) before the cluster ever needs to grow.',
    hints: ['Try a few hash values: 7 % 4 vs 7 % 5, 13 % 4 vs 13 % 5.'],
    skills: ['scalability', 'capacity-estimation'],
  }),
  hotKeySubkeys: estimateEx({
    slug: 'est-hot-key-subkeys', title: 'Estimate: sub-keys for a hot counter', unit: 'sub-keys', answer: 16, tolerance: 1.5,
    prompt: 'A viral post gets **40,000 likes a second** at peak, all incrementing one counter key. One key on one shard sustains about **5,000 writes/s**, and the team keeps each key at **half** that limit.\n\n**How many salted sub-keys (`post:123#0`, `#1`, ...) do you split the counter into?**',
    chain: '- Allowed per sub-key: 5,000 × 0.5 = 2,500 writes/s\n- 40,000 / 2,500 = **16 sub-keys**',
    decides: 'Writes now spread over 16 keys (and shards), but every read must sum 16 sub-keys, so cache the summed count for a few seconds.',
    hints: ['Divide the load by what one sub-key may take.'],
    skills: ['scalability'],
  }),
  consumersLittle: estimateEx({
    slug: 'est-consumers-littles-law', title: "Estimate: consumers by Little's law", tier: 'core', unit: 'consumers', answer: 80, tolerance: { rel: 0.15 },
    prompt: 'Thumbnail jobs arrive at **300 per second**. Each job keeps a consumer busy for **0.2 s**. The team keeps consumers at most **75%** busy so bursts do not grow the queue.\n\n**How many consumers do you run?**',
    chain: "- Little's law: busy consumers L = λ × W = 300 × 0.2 = 60\n- At 75% utilization: 60 / 0.75 = **80 consumers**\n- At exactly 60 every burst grows the backlog, and waiting time climbs steeply as utilization nears 100%",
    decides: 'The worker pool size (for example 10 machines with 8 workers each), and the number to watch: if job time doubles, so does the pool.',
    hints: ['L = λ × W gives the busy consumers; headroom divides.'],
    skills: ['capacity-estimation', 'event-driven'],
  }),
  drainTime: estimateEx({
    slug: 'est-drain-time', title: 'Estimate: backlog drain time', unit: 'seconds', answer: 360, tolerance: { rel: 0.2 },
    prompt: 'After an outage, an email queue holds a backlog of **36,000 jobs**. **15 consumers** each send **10 emails a second**, while new jobs keep arriving at **50 a second**.\n\n**How long until the backlog is empty?**',
    chain: '- Capacity: 15 × 10 = 150/s\n- Spare capacity after new arrivals: 150 - 50 = 100/s\n- 36,000 / 100 = **360 s (6 minutes)**; ignoring the arrivals would give 240 s',
    decides: 'Whether "emails within 10 minutes" survives an outage; if not, add consumers for the drain or shed low-value jobs.',
    hints: ['The backlog only shrinks by what is left after the new arrivals.'],
    skills: ['capacity-estimation', 'event-driven'],
  }),
  fanoutWrites: estimateEx({
    slug: 'est-fanout-writes', title: 'Estimate: timeline writes with fan-out on write', unit: 'writes/s', answer: 3472, tolerance: 2,
    prompt: 'A social app posts **1 million times a day**, and an average author has **300 followers**. With fan-out on write, every post is inserted into every follower\'s timeline.\n\n**Estimate the timeline inserts per second, on average.**',
    chain: '- 1M × 300 = 300M inserts/day\n- 300M / 86,400 ≈ **3,500/s** on average, in bursts after each post',
    decides: 'Push is affordable for ordinary accounts; one account with 20 million followers would add 20 million inserts per post, so very large accounts switch to fan-out on read.',
    hints: ['Inserts = posts × followers.'],
    skills: ['capacity-estimation', 'system-design'],
  }),
  outboxRows: estimateEx({
    slug: 'est-outbox-rows', title: 'Estimate: what the outbox table costs', unit: 'rows', answer: 302400000, tolerance: 2,
    prompt: 'A shop writes one outbox row per order and places **500 orders a second** at peak. Assume that rate all day for this estimate. Sent rows are kept for **7 days** before cleanup.\n\n**About how many rows sit in the outbox table?**',
    chain: '- 500 × 86,400 = 43.2M rows/day\n- × 7 days ≈ **302 million rows**',
    decides: 'Cleanup is part of the design: delete sent rows in small batches or partition the table by day and drop old partitions, and index only unsent rows so the relay\'s poll stays fast.',
    hints: ['Rows per second × seconds per day × days kept.'],
    skills: ['capacity-estimation', 'event-driven'],
  }),
  retryAmplification: estimateEx({
    slug: 'est-retry-amplification', title: 'Estimate: retries multiplied across layers', unit: 'calls', answer: 27, tolerance: { abs: 0.5 },
    prompt: 'A browser, an API gateway and the orders service each retry failed calls. Each layer makes **at most 3 attempts in total** (the first call plus 2 retries). The database behind the orders service is down.\n\n**In the worst case, how many database calls can one click cause?**',
    chain: '- The orders service tries the database 3 times per call it receives\n- The gateway calls the orders service 3 times, the browser calls the gateway 3 times\n- 3 × 3 × 3 = **27** database calls',
    decides: 'Retry at one layer only (the one next to the database) and give the others timeouts; with a retry budget the database sees close to normal load during the outage instead of 27×.',
    hints: ['Each layer multiplies the calls of the layer below.'],
    skills: ['resilience'],
  }),
  downtimeBudget: estimateEx({
    slug: 'est-downtime-budget', title: 'Estimate: the monthly downtime budget', tier: 'core', unit: 'minutes', answer: 21.6, tolerance: { rel: 0.1 },
    prompt: 'A payments API promises **99.95%** availability over a **30-day** window.\n\n**How many minutes of full downtime does the error budget allow per window?**',
    chain: '- 30 days = 43,200 minutes\n- Budget = 0.05% of it: 43,200 × 0.0005 = **21.6 minutes**',
    decides: 'One bad 30-minute deploy spends the whole month: releases need canaries and a rollback that takes minutes, and a breached budget pauses risky launches.',
    hints: ['30 × 24 × 60 minutes in the window.'],
    skills: ['observability', 'resilience'],
  }),
  serialAvailability: estimateEx({
    slug: 'est-serial-availability', title: 'Estimate: availability of a call chain', reviewOf: 'system-design-fundamentals/reliability/slos-availability/compose-availability-challenge', unit: '%', answer: 99.75, tolerance: { abs: 0.03 },
    prompt: 'An orders endpoint needs its own service (**99.95%**), the auth service (**99.9%**) and the database (**99.9%**) for every request. Failures are independent.\n\n**What availability can the endpoint offer at best?** Answer in percent, for example `99.5`.',
    chain: '- In series, availabilities multiply: 0.9995 × 0.999 × 0.999 ≈ 0.99750\n- About **99.75%**: worse than every single part\n- Quick check: the downtimes add up, 0.05% + 0.1% + 0.1% = 0.25%',
    decides: 'This endpoint cannot promise 99.9%; to get there the weakest required dependencies need redundancy, or the endpoint must work without them (cached auth, a queue for the write).',
    hints: ['Multiply, or add the unavailabilities.'],
    skills: ['resilience'],
  }),
  requiredReplicas: estimateEx({
    slug: 'est-required-replicas', title: 'Estimate: replicas for a target', unit: 'instances', answer: 4, tolerance: { abs: 0 },
    prompt: 'Each instance of a stateless service is up **95%** of the time, independently of the others, and the service is up while at least one instance is. The target is **99.999%**.\n\n**What is the smallest number of instances that meets it?**',
    chain: '- The service is down only when all n are down: 0.05^n\n- n = 3: 0.05^3 = 0.000125 (99.9875%), not enough\n- n = 4: 0.05^4 = 0.00000625 (99.99938%): **4 instances**',
    decides: 'Four instances, spread across zones; the math only holds when failures are independent, so instances that share a rack, a deploy or a database count as one.',
    hints: ['Failure chances multiply in parallel.'],
    skills: ['resilience'],
  }),
  burnDays: estimateEx({
    slug: 'est-burn-days', title: 'Estimate: days until the budget is gone', unit: 'days', answer: 2.08, tolerance: { rel: 0.15 },
    prompt: 'A service has a **99.9%** availability SLO over **30 days**. In the last hour, **1.44%** of requests failed.\n\n**If that rate continues, in how many days is the whole 30-day error budget spent?**',
    chain: '- Allowed error rate: 0.1%\n- Burn rate: 1.44% / 0.1% = 14.4\n- 30 days / 14.4 ≈ **2.1 days**',
    decides: 'Page someone now: a burn rate this high exhausts the month in about two days, which is exactly what fast-burn alerts exist for.',
    hints: ['Burn rate = observed error rate / allowed error rate.'],
    skills: ['observability'],
  }),
  logVolume: estimateEx({
    slug: 'est-log-volume', title: 'Estimate: daily log volume', tier: 'core', unit: 'GB/day', answer: 259, tolerance: 2,
    prompt: 'An API serves **2,000 requests a second** around the clock, and every request writes **3 structured log lines** of about **500 bytes** each.\n\n**Estimate the log volume per day in gigabytes.**',
    chain: '- 2,000 × 3 × 500 B = 3 MB/s\n- × 86,400 s ≈ **259 GB/day**\n- 30 days of hot retention is about 7.8 TB',
    decides: 'The logging budget: keep one line per request at info level, sample debug lines, and keep 7 days hot instead of 30. Telemetry is a cost line, not free.',
    hints: ['Bytes per second first, then multiply by 86,400.'],
    skills: ['observability', 'capacity-estimation'],
  }),
};

// ---------------------------------------------------------------- diagrams: build

const DIAG = {
  statelessTier: diagramEx({
    slug: 'diagram-stateless-tier', title: 'Draw a stateless app tier', tier: 'core',
    prompt: 'A shop runs one Node server that keeps shopping carts in memory. It must survive one server failing and grow by adding servers. **Draw the request path:** browsers reach the app only through the load balancer, the app servers hold no carts themselves (every instance reads and writes carts in one shared store), and orders are saved in the database. Not every part belongs.',
    parts: [['web', 'client', 'Browser'], ['lb', 'service', 'Load balancer', 2], ['app', 'service', 'App servers', 3], ['sessions', 'cache', 'Shared session store'], ['db', 'db', 'Orders DB'], ['disk', 'db', 'Cart file on app server 1']],
    constraints: [
      { rule: 'edge', from: 'web', to: 'lb', mode: 'sync', label: 'Browsers send requests to the load balancer' },
      { rule: 'noEdge', from: 'web', to: 'app', label: 'Browsers never pick an app server themselves' },
      { rule: 'edge', from: 'lb', to: 'app', mode: 'sync', label: 'The load balancer spreads requests over the app servers' },
      { rule: 'edge', from: 'app', to: 'sessions', label: 'Every app server reads and writes carts in the shared store' },
      { rule: 'edge', from: 'app', to: 'db', label: 'Orders are saved in the database' },
      { rule: 'absent', node: 'disk', label: 'No cart data lives on one particular app server' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['web', 'lb', 'app', 'sessions', 'db'], flows: [
      ['web', 'lb', 'sync', 'HTTPS'], ['lb', 'app', 'sync', 'round robin'], ['app', 'sessions', 'sync', 'get/set cart:<sessionId>'], ['app', 'db', 'sync', 'insert order']] },
    hints: ['Which box may a browser talk to?', 'Where do carts live if any app server can serve the next request?'],
    explanation: 'Once no request depends on which instance served the previous one, the balancer can use plain round robin, a failed instance loses nothing, and scaling is adding a box. The shared session store and the load balancer themselves need redundancy (two balancer instances, a replicated store), or they become the new single points of failure.',
    skills: ['scalability', 'system-design'],
  }),
  readPath: diagramEx({
    slug: 'diagram-read-path', title: 'Draw a read path with a cache and a replica',
    prompt: 'A product catalog gets about 200 reads per write. **Draw the read and write paths:** the API reads a product from the cache first; on a miss it reads the read replica, never the primary; every write goes to the primary, which streams changes to the replica asynchronously; and a write evicts the cached product so the next read reloads it. One part does not belong.',
    parts: [['web', 'client', 'Shop'], ['api', 'service', 'Catalog API', 2], ['cache', 'cache', 'Product cache'], ['primary', 'db', 'Primary DB'], ['replica', 'db', 'Read replica'], ['wq', 'queue', 'Write queue']],
    constraints: [
      { rule: 'edge', from: 'web', to: 'api', label: 'The shop calls the Catalog API' },
      { rule: 'edge', from: 'api', to: 'cache', mode: 'sync', label: 'The API reads the cache first' },
      { rule: 'edge', from: 'api', to: 'replica', mode: 'sync', label: 'Cache misses read the replica' },
      { rule: 'edge', from: 'api', to: 'primary', mode: 'sync', label: 'Writes go to the primary' },
      { rule: 'edge', from: 'primary', to: 'replica', mode: 'async', label: 'The primary replicates to the replica asynchronously' },
      { rule: 'cacheInvalidated', label: 'A write evicts the cached product (label the arrow)' },
      { rule: 'absent', node: 'wq', label: 'Writes are not queued here' },
    ],
    reference: { elements: ['web', 'api', 'cache', 'primary', 'replica'], flows: [
      ['web', 'api', 'sync', 'GET/PUT /products'], ['api', 'cache', 'sync', 'get, and evict on write'], ['api', 'replica', 'sync', 'read on miss'],
      ['api', 'primary', 'sync', 'write'], ['primary', 'replica', 'async', 'replication']] },
    hints: ['Arrows mean "calls or sends data to".', 'An arrow into the cache whose label says it evicts counts as invalidation.'],
    explanation: 'Reads hit the cache, then the replica, so the primary only takes writes. Two staleness windows remain and must be named: replica lag (route a user\'s own reads to the primary for a few seconds after they write) and the cache (delete the key after the database write commits, so a racing read refills it from fresh data).',
    skills: ['caching', 'scalability'],
  }),
  emailQueue: diagramEx({
    slug: 'diagram-email-queue', title: 'Draw checkout with an email queue',
    prompt: 'A ticket sale sells 6,000 tickets in 30 seconds. Each sale is saved, and the buyer gets a confirmation email. The email provider accepts 20 emails a second and sometimes stalls for seconds. **Draw it so checkout stays fast while the provider is slow**, and the email still goes out. One part does not belong.',
    parts: [['web', 'client', 'Buyer'], ['checkout', 'service', 'Checkout API', 2], ['sales', 'db', 'Sales DB'], ['jobs', 'queue', 'Email jobs (bounded)'], ['mailer', 'worker', 'Email worker'], ['provider', 'third-party', 'Email provider'], ['seats', 'cache', 'Seat cache']],
    constraints: [
      { rule: 'edge', from: 'checkout', to: 'sales', mode: 'sync', label: 'Checkout saves the sale before answering' },
      { rule: 'noPath', from: 'checkout', to: 'provider', mode: 'sync', label: 'Checkout never waits on the email provider' },
      { rule: 'path', from: 'checkout', to: 'provider', label: 'The confirmation still reaches the email provider' },
      { rule: 'edge', from: 'jobs', to: 'mailer', mode: 'async', label: 'Workers pull email jobs at their own pace' },
      { rule: 'absent', node: 'seats', label: 'No cache is needed on this path' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['web', 'checkout', 'sales', 'jobs', 'mailer', 'provider'], flows: [
      ['web', 'checkout', 'sync', 'POST /tickets'], ['checkout', 'sales', 'sync', 'insert sale'], ['checkout', 'jobs', 'async', 'enqueue email after commit'],
      ['jobs', 'mailer', 'async', 'pull'], ['mailer', 'provider', 'sync', 'send, 20/s']] },
    hints: ['Which arrow must be dashed so checkout does not wait?'],
    explanation: 'The queue absorbs the burst: 6,000 jobs at 20 a second drain in 5 minutes, and that number belongs in the requirements. A bounded queue with an alert on the age of the oldest job turns a provider outage into a visible backlog instead of a silent one; enqueueing through an outbox row would also close the crash window between saving the sale and enqueueing.',
    skills: ['event-driven', 'system-design'],
  }),
  outboxPlacement: diagramEx({
    slug: 'diagram-outbox-placement', title: 'Place the outbox on the diagram', tier: 'core',
    prompt: 'Orders must reach two consumers: the warehouse (which reserves stock) and an email worker. **Place the outbox:** the API saves the order and its event row in one transaction, a relay publishes saved rows to the broker, and the API never publishes to the broker itself. The warehouse records processed event ids in its own database together with the stock change. One part does not belong.',
    parts: [['web', 'client', 'Shop'], ['api', 'service', 'Orders API', 2], ['orders', 'db', 'Orders DB (orders + outbox)'], ['relay', 'worker', 'Outbox relay'], ['broker', 'queue', 'Broker'],
      ['warehouse', 'worker', 'Warehouse consumer'], ['inventory', 'db', 'Inventory DB'], ['mailer', 'worker', 'Email worker'], ['xa', 'service', 'Distributed transaction coordinator']],
    constraints: [
      { rule: 'edge', from: 'api', to: 'orders', mode: 'sync', label: 'The API saves the order and its outbox row' },
      { rule: 'before', from: 'api', first: 'orders', then: 'broker', label: 'Events reach the broker only through the saved outbox row' },
      { rule: 'noEdge', from: 'api', to: 'broker', label: 'The API never publishes to the broker directly' },
      { rule: 'edge', from: 'relay', to: 'broker', label: 'The relay publishes saved rows' },
      { rule: 'edge', from: 'broker', to: 'warehouse', mode: 'async', label: 'The warehouse consumes order events' },
      { rule: 'edge', from: 'broker', to: 'mailer', mode: 'async', label: 'The email worker consumes order events' },
      { rule: 'edge', from: 'warehouse', to: 'inventory', label: 'The warehouse stores the effect and the processed id in its own database' },
      { rule: 'absent', node: 'xa', label: 'No distributed transaction is needed' },
    ],
    reference: { elements: ['web', 'api', 'orders', 'relay', 'broker', 'warehouse', 'inventory', 'mailer'], flows: [
      ['web', 'api', 'sync', 'POST /orders'], ['api', 'orders', 'sync', 'insert order + outbox row (one transaction)'], ['orders', 'relay', 'async', 'poll unsent rows'],
      ['relay', 'broker', 'async', 'publish'], ['broker', 'warehouse', 'async', 'order.placed'], ['broker', 'mailer', 'async', 'order.placed'],
      ['warehouse', 'inventory', 'sync', 'reserve stock + processed id']] },
    hints: ['Draw the data flow: the relay reads from the orders database and sends to the broker.', 'Is there any arrow from the API that skips the database?'],
    explanation: 'The diagram is the proof: the only path from a request to the broker runs through the saved row, so an event exists only for a committed order, and the relay keeps a slow broker off the request path. The costs travel with it: relay lag, a table that needs cleanup, and duplicates, which is why the warehouse stores its processed ids next to the stock change.',
    skills: ['event-driven', 'system-design'],
  }),
};

// ---------------------------------------------------------------- diagrams: critique

const CRIT_PROMPT = (scenario) => `${scenario}\n\nFlag each box or arrow that puts users or data at risk and tag the problem. Leave the parts that are fine alone: a flag on a healthy part counts against you.`;

const CRIT = {
  lbTier: diagramEx({
    slug: 'critique-lb-tier', task: 'critique', title: 'Critique: a scaled-out web tier',
    prompt: CRIT_PROMPT('A team scaled their shop from one server to three app servers behind a load balancer. Sessions moved to a replicated session store, and the orders database has a standby.'),
    given: { elements: [['web', 'client', 'Browser'], ['lb', 'service', 'Load balancer'], ['app', 'service', 'App servers', 3], ['sess', 'cache', 'Session store (replicated)', 2], ['db', 'db', 'Orders DB (primary + standby)', 2], ['geo', 'third-party', 'Geo-IP API']],
      flows: [['web', 'lb', 'sync'], ['lb', 'app', 'sync', 'round robin'], ['app', 'sess', 'sync', 'read/write session'], ['app', 'db', 'sync'], ['app', 'geo', 'sync', 'look up country on every request']] },
    flaws: [
      { target: 'lb', tag: 'spof', why: 'A single load balancer: when it fails, no request reaches any of the three app servers. Run two (or use a managed balancer).' },
      { target: 'f5', tag: 'sync-third-party', why: 'Every request waits on an external Geo-IP API; when it is slow, every page is slow. Cache the lookup per IP or resolve the country at the edge.' },
    ],
    hints: ['Which box has no partner if it fails?', 'Which call leaves your system on every request?'],
    explanation: 'Scaling out removed the app server as a single point of failure and moved it to the balancer. The Geo-IP call couples every page to someone else\'s latency.',
    skills: ['system-design', 'resilience'],
  }),
  catalogCache: diagramEx({
    slug: 'critique-catalog-cache', task: 'critique', title: 'Critique: a cached catalog', tier: 'core',
    prompt: CRIT_PROMPT('A catalog serves shoppers through a CDN and a product cache. Merchandisers change prices in an admin tool. Recommendations come from a vendor.'),
    given: { elements: [['web', 'client', 'Shopper'], ['cdn', 'cdn', 'CDN'], ['api', 'service', 'Catalog API', 2], ['cache', 'cache', 'Product cache'], ['db', 'db', 'Catalog DB (primary + replica)', 2], ['admin', 'service', 'Admin tool', 2], ['recs', 'third-party', 'Recommendations vendor']],
      flows: [['web', 'cdn', 'sync'], ['cdn', 'api', 'sync', 'on cache miss'], ['api', 'cache', 'sync', 'read product'], ['api', 'db', 'sync', 'read on miss'], ['admin', 'db', 'sync', 'update price'], ['api', 'recs', 'sync', 'fetch recommendations for every page']] },
    flaws: [
      { target: 'cache', tag: 'cache-no-invalidation', why: 'Prices change, but nothing evicts or updates the cached product, so shoppers see an old price until the entry expires (if it ever does).' },
      { target: 'db', tag: 'shared-db', why: 'The admin tool writes the catalog database directly, bypassing the Catalog API, so the service that owns the cache never hears about the change. Route admin writes through the API or publish a change event.' },
      { target: 'f6', tag: 'sync-third-party', why: 'Every product page waits on the vendor. Fetch recommendations with a short timeout and a fallback, or load them after the page.' },
    ],
    hints: ['Follow a price change: what tells the cache?', 'Who writes the catalog database?'],
    explanation: 'The three flaws are linked: because a second service writes the shared database, the cache owner cannot invalidate, and the vendor call puts a third party on the hot path. Each fix is small: one writer, evict on write, timeout and fallback.',
    skills: ['caching', 'system-design'],
  }),
  marketplaceListings: diagramEx({
    slug: 'critique-marketplace-listings', task: 'critique', title: 'Critique: marketplace listings and view counts', tier: 'core',
    prompt: CRIT_PROMPT('A marketplace stores listings in one database, indexes them for search, and counts views. A viral listing gets 30,000 views a minute.'),
    given: { elements: [['web', 'client', 'Buyers'], ['api', 'service', 'Listings API', 2], ['listings', 'db', 'Listings DB', 2], ['seller', 'service', 'Seller portal', 2], ['counter', 'db', 'View counter DB'], ['indexer', 'worker', 'Search indexer', 2], ['search', 'db', 'Search index', 2]],
      flows: [['web', 'api', 'sync'], ['api', 'listings', 'sync', 'read listing'], ['seller', 'listings', 'sync', 'update listing rows directly'], ['api', 'counter', 'sync', 'UPDATE views = views + 1 on every page view'],
        ['listings', 'indexer', 'async', 'change feed'], ['indexer', 'search', 'async', 'index'], ['api', 'search', 'sync', 'search']] },
    flaws: [
      { target: 'listings', tag: 'shared-db', why: 'The seller portal and the Listings API both write the listing tables, so no service owns the rules (validation, cache, events) for a listing change.' },
      { target: 'counter', tag: 'spof', why: 'One database without a replica takes a synchronous write on every page view, and a viral listing turns its row into a hot key. When it is down or slow, every page is. Count views asynchronously (or in salted sub-keys) and treat the count as best effort.' },
    ],
    hints: ['Which store has two writers?', 'What happens to a page view when the counter is slow?'],
    explanation: 'Data-model choices show up on the diagram: a shared table hides who owns a listing, and a synchronous counter puts a hot key on every read path. The search index fed from a change feed is fine: it is eventually consistent by design.',
    skills: ['system-design', 'scalability'],
  }),
  ticketQueue: diagramEx({
    slug: 'critique-ticket-queue', task: 'critique', title: 'Critique: ticket sale notifications',
    prompt: CRIT_PROMPT('A ticket sale saves each sale, texts the buyer a receipt and emails a confirmation. Sales arrive in bursts of thousands a second.'),
    given: { elements: [['web', 'client', 'Buyers'], ['checkout', 'service', 'Checkout API', 3], ['sales', 'db', 'Sales DB', 2], ['sms', 'third-party', 'SMS provider'], ['jobs', 'queue', 'Email jobs (no size limit)'], ['mailer', 'worker', 'Email worker', 2], ['email', 'third-party', 'Email provider']],
      flows: [['web', 'checkout', 'sync'], ['checkout', 'sales', 'sync', 'insert sale'], ['checkout', 'sms', 'sync', 'send SMS receipt before responding'], ['checkout', 'jobs', 'async', 'enqueue email'],
        ['jobs', 'mailer', 'async'], ['mailer', 'email', 'sync', 'send']] },
    flaws: [
      { target: 'f3', tag: 'sync-third-party', why: 'Checkout waits for the SMS provider before answering, so a slow provider slows or fails every sale. Queue the SMS like the email.' },
      { target: 'jobs', tag: 'unbounded-queue', why: 'The queue has no limit and no age alarm: during an email outage it grows for hours and confirmations go out when they are useless. Bound it and alert on the age of the oldest job.' },
    ],
    hints: ['Which arrow out of checkout is solid and leaves your system?', 'What happens to the email queue during a two-hour provider outage?'],
    explanation: 'The worker calling the email provider synchronously is fine: it is off the request path and paced. The checkout calling the SMS provider is the same call in the wrong place.',
    skills: ['event-driven', 'resilience'],
  }),
  walletEvents: diagramEx({
    slug: 'critique-wallet-events', task: 'critique', title: 'Critique: wallet top-up events',
    prompt: CRIT_PROMPT('A wallet API accepts top-ups and announces them on a broker; a consumer credits the customer\'s ledger.'),
    given: { elements: [['web', 'client', 'App'], ['api', 'service', 'Wallet API', 2], ['broker', 'queue', 'Broker'], ['wallet', 'db', 'Wallet DB', 2], ['credit', 'worker', 'Credit consumer', 2], ['ledger', 'db', 'Ledger DB', 2]],
      flows: [['web', 'api', 'sync', 'POST /topups'], ['api', 'broker', 'async', 'publish topup.succeeded first'], ['api', 'wallet', 'sync', 'then save the top-up'], ['broker', 'credit', 'async'], ['credit', 'ledger', 'sync', 'add the credit for every message']] },
    flaws: [
      { target: 'f2', tag: 'publish-before-persist', why: 'The API publishes before saving: if the insert fails or the process crashes, an event exists for a top-up that does not. Write an outbox row with the top-up and let a relay publish it.' },
      { target: 'f5', tag: 'missing-idempotency', why: 'Delivery is at least once, and the consumer credits on every message, so a redelivered event credits the customer twice. Record the event id with the credit in one transaction and skip repeats.' },
    ],
    hints: ['Which happens first, the publish or the save?', 'What happens when the broker delivers the same event twice?'],
    explanation: 'Both flaws are about money appearing from nothing: an event without a row, and a credit applied twice. The outbox fixes the first, an idempotent consumer the second; neither needs a distributed transaction.',
    skills: ['event-driven', 'system-design'],
  }),
  retryPath: diagramEx({
    slug: 'critique-retry-path', task: 'critique', title: 'Critique: the checkout call graph', tier: 'core',
    prompt: CRIT_PROMPT('Checkout goes through a gateway to the orders service, which asks pricing for prices and scores every order with a fraud vendor before saving it.'),
    given: { elements: [['web', 'client', 'Browser'], ['gw', 'service', 'API gateway', 2], ['orders', 'service', 'Orders service', 2], ['pricing', 'service', 'Pricing service', 2], ['fraud', 'third-party', 'Fraud-scoring vendor'], ['db', 'db', 'Orders DB', 2]],
      flows: [['web', 'gw', 'sync'], ['gw', 'orders', 'sync'], ['orders', 'pricing', 'sync', 'get prices'], ['pricing', 'orders', 'sync', 'calls back for order totals'],
        ['orders', 'fraud', 'sync', 'score every order: 30 s timeout, 3 retries'], ['orders', 'db', 'sync', 'save order']] },
    flaws: [
      { target: 'f4', tag: 'sync-cycle', why: 'Pricing calls back into the orders service while orders waits on pricing: under load both pools fill with requests waiting on each other. Pass the totals in the request, or let pricing read its own copy.' },
      { target: 'f5', tag: 'sync-third-party', why: 'Every order waits up to 30 s, three times, on an outside vendor: a vendor slowdown holds checkout threads for minutes. Use a short timeout, a breaker, and a fallback (accept and review later).' },
    ],
    hints: ['Which arrow points back the way the request came?', 'What does 30 s × 3 attempts do to a pool of 50 workers?'],
    explanation: 'Timeouts and retries are per call; what breaks systems is how calls compose. A sync cycle and a slow third party with long timeouts both turn one slow box into a full outage. A circuit breaker on the fraud call and removing the call-back fix the shape.',
    skills: ['resilience', 'system-design'],
  }),
  availabilityChain: diagramEx({
    slug: 'critique-availability-chain', task: 'critique', title: 'Critique: an availability chain',
    prompt: CRIT_PROMPT('A team promises 99.95% for its dashboard. Requests pass a pair of load balancers, an auth proxy, three app servers and the primary database.'),
    given: { elements: [['web', 'client', 'Users'], ['lb', 'service', 'Load balancers', 2], ['auth', 'service', 'Auth proxy (one instance)'], ['app', 'service', 'App tier', 3], ['db', 'db', 'Primary DB (no replica)']],
      flows: [['web', 'lb', 'sync'], ['lb', 'auth', 'sync', 'every request'], ['auth', 'app', 'sync'], ['app', 'db', 'sync']] },
    flaws: [
      { target: 'auth', tag: 'spof', why: 'Every request passes one auth proxy instance: its failures are the system\'s failures, so 99.95% overall is impossible unless the proxy alone beats it. Run two or more.' },
      { target: 'db', tag: 'spof', why: 'One database without a replica or failover: it bounds the whole chain, and a single disk or host failure is a full outage. Add a replica with automated failover.' },
    ],
    hints: ['In series, the weakest required box bounds the total.'],
    explanation: 'Redundant tiers (two balancers, three app servers) barely matter while one non-redundant box sits in the chain. The availability math and the diagram tell the same story: fix the single instances first.',
    skills: ['resilience'],
  }),
};

// ---------------------------------------------------------------- branch

const DEBUG_TRACE = branchEx({
  slug: 'debug-slow-checkout', title: 'Debugging session: checkout p99 tripled', tier: 'core',
  prompt: 'Since **10:00**, checkout **p99 latency** went from 400 ms to 2.5 s. The average barely moved and the error rate is flat. You have dashboards, distributed traces and per-service metrics.',
  steps: [
    { text: 'p50 is unchanged at 120 ms; p99 is 2.5 s. CPU on the checkout servers is at 30%.', options: [
      { text: 'Open traces of slow checkouts (the p99 bucket) and follow the critical path', correct: true, result: 'Every slow trace shows the span `inventory.reserve` taking about 2.1 s.' },
      { text: 'Add checkout servers', result: 'p99 stays at 2.5 s: CPU was at 30%, so this is not a capacity problem.' },
      { text: 'Watch the average latency graph', result: 'The average went from 150 to 170 ms; it hides exactly the tail users complain about.' },
      { text: 'Restart the database', result: 'Nothing improves, and 40 in-flight checkouts fail.' }] },
    { text: 'In the slow traces, `inventory.reserve` lasts 2.1 s, but its child span `db.query` takes 20 ms and starts 2 s after the parent.', question: 'Where does the time go?', options: [
      { text: 'The query itself is slow', result: 'The `db.query` span is 20 ms; the query is fine.' },
      { text: 'Inventory waits before it can run the query, for example on a connection pool or a lock', correct: true, result: 'Inventory\'s pool metric shows 10 of 10 connections busy and 300 requests waiting since 10:00.' },
      { text: 'The trace is broken, so ignore it', result: 'Spans from three services agree on the timing; the trace is fine.' }] },
    { text: 'A deploy at 09:58 added a nightly report query to inventory. It runs on the same pool and holds connections for minutes.', options: [
      { text: 'Double the pool size', result: 'p99 improves for an hour, until the report grows and the database hits its connection limit.' },
      { text: 'Add retries to `inventory.reserve`', result: 'Retries add more waiters to the full pool; p99 gets worse.' },
      { text: 'Roll back the report change now, then run reports on their own pool against a replica', correct: true, result: 'Pool waits drop to zero within a minute and p99 returns to 400 ms.' }] },
  ],
  resolution: 'Rolled back the report change, moved reporting to a replica with its own pool (a bulkhead), and added a pool-wait graph to the inventory dashboard for diagnosis. The page still fires on the checkout latency SLO, a symptom, not on the pool.',
  explanation: 'The tail, not the average, showed the problem; the trace pointed at one span; the gap before its child showed waiting, not work. The fix isolates the report from the request path.',
  skills: ['observability', 'debugging'],
});

// ---------------------------------------------------------------- explain-backs

export const EXPLAIN_BACKS = {
  'requirements-estimation/requirements': explain({
    slug: 'explain-requirements-first',
    title: 'Explain: requirements before boxes',
    prompt: 'In 2–3 sentences, explain what turns a wish like "the system must be fast" into a requirement, and why a design starts with requirements and the read/write ratio before any boxes are drawn.',
    solution: 'A requirement names an operation, a number and how it is measured, such as "feed loads in under 300 ms at p95 at peak". The read/write ratio says which way the system leans: caches and replicas for reads, partitioning and queues for writes. Without both, the design solves the wrong problem.',
    rubric: [
      { id: 'number', label: 'Says a requirement needs a measurable number (percentile, availability, durability) for a named operation.' },
      { id: 'ratio', label: 'Says the read/write ratio points to read scaling or write scaling.' },
      { id: 'why-wrong-problem', label: 'Says designing before requirements solves the wrong problem (the most common interview failure).' },
    ],
    hints: ['How would you test "fast"?'],
    explanation: 'Requirements are where the interviewer hides the real problem. A number per operation and the traffic shape decide most of the later boxes.',
    skills: ['system-design'],
  }),
  'requirements-estimation/estimation': explain({
    slug: 'explain-estimate-to-decide',
    title: 'Explain: estimate to decide',
    prompt: 'In 2–3 sentences, explain how you estimate peak QPS and storage with round numbers, and why every estimate should end with what it decides.',
    solution: 'Users times actions per day, divided by about 10^5 seconds, gives the average QPS; a peak factor of 2-3 gives the peak. Storage is writes per day times bytes times days times replicas. Each number must decide something, such as one database or shards, or a CDN, otherwise the minutes are wasted.',
    rubric: [
      { id: 'qps', label: 'Derives QPS from users × actions / seconds per day, with a peak factor.' },
      { id: 'storage', label: 'Derives storage from writes × size × retention × replicas.' },
      { id: 'why-decide', label: 'Says an estimate must decide something (one database or many, CDN, sharding), or it wastes interview time.' },
    ],
    hints: ['What would you do differently at 100/s than at 100,000/s?'],
    explanation: 'Order-of-magnitude numbers are a decision tool. Saying "so one primary is fine" after the arithmetic is the part interviewers grade.',
    skills: ['capacity-estimation'],
  }),
  'scaling-reads/load-balancing': explain({
    slug: 'explain-stateless-tier',
    title: 'Explain: stateless servers behind a load balancer',
    prompt: 'In 2–3 sentences, explain what makes an app server "stateless", where the state goes instead, and why that matters for scaling and deploys.',
    solution: 'A stateless server keeps nothing between requests that another instance would need: sessions and carts live in a shared store or the database. Then any instance can serve any request, so the balancer can add, remove or restart servers freely. Sticky in-memory state blocks scaling out and loses users on every deploy.',
    rubric: [
      { id: 'definition', label: 'Says no per-user state lives in the process; any instance can serve the next request.' },
      { id: 'where', label: 'Moves sessions/carts to a shared store or the database.' },
      { id: 'why-scale-deploy', label: 'Says in-memory or sticky state blocks horizontal scaling and safe deploys.' },
    ],
    hints: ['What happens to a cart in memory when that server restarts?'],
    explanation: 'Stateless tiers are the precondition for every later scaling move: load balancing, autoscaling, rolling deploys.',
    skills: ['scalability'],
  }),
  'scaling-reads/replicas-caches': explain({
    slug: 'explain-replica-lag',
    title: 'Explain: replica lag and read-your-writes',
    prompt: 'In 2–3 sentences, explain why a user can save a change and then not see it after you add read replicas, and how read-your-writes routing fixes it without giving up the replicas.',
    solution: 'Replicas apply the primary\'s writes asynchronously, so a read routed to a replica right after a write can return the old value. Read-your-writes routing sends a user\'s reads to the primary for a short window after they write, a few seconds above normal lag, while everyone else keeps reading replicas.',
    rubric: [
      { id: 'async', label: 'Says replicas lag because replication is asynchronous.' },
      { id: 'routing', label: 'Routes the writer\'s reads to the primary for a window after a write (not all reads).' },
      { id: 'why-user-sees', label: 'Names the user-visible bug: "I saved it but it is not there".' },
    ],
    hints: ['Why not send every read to the primary?'],
    explanation: 'Replicas buy read capacity with staleness. Naming the window, and who must not see it, is the design decision.',
    skills: ['scalability', 'caching'],
  }),
  'scaling-writes/partitioning': explain({
    slug: 'explain-partition-key',
    title: 'Explain: choosing a partition key',
    prompt: 'In 2–3 sentences, explain what makes a good partition key and why consistent hashing beats `hash % N` when the cluster grows.',
    solution: 'A good key spreads load evenly and keeps data that is queried together on one shard, such as (tenantId, time) for per-tenant ranges. With hash % N, going from 4 to 5 nodes moves about 80% of keys; consistent hashing moves only the new node\'s share, about 20%. A bad key creates a hot shard you cannot fix without moving data.',
    rubric: [
      { id: 'spread', label: 'Says the key must spread load evenly and keep related data together.' },
      { id: 'movement', label: 'Contrasts mod-N movement (most keys) with consistent hashing (about 1/N).' },
      { id: 'why-hot', label: 'Says a bad key creates hot shards that last until the data is moved.' },
    ],
    hints: ['Which queries would have to touch every shard?'],
    explanation: 'The partition key is the hardest decision to undo. Choosing it from the main query and the growth plan is the senior move.',
    skills: ['scalability'],
  }),
  'scaling-writes/data-modeling': explain({
    slug: 'explain-hot-keys',
    title: 'Explain: hot keys',
    prompt: 'In 2–3 sentences, explain why adding shards does not help a single hot key, and two ways to handle one.',
    solution: 'One key always lives on one shard, so a viral post\'s counter saturates that shard however many others exist. Split it into salted sub-keys (writes rotate, reads sum and are cached) or cache the hot value in front of the store. The rest of the data needs no change.',
    rubric: [
      { id: 'one-shard', label: 'Says a key maps to exactly one shard, so more shards do not spread it.' },
      { id: 'fixes', label: 'Gives salting into sub-keys and/or caching, with the read cost of salting.' },
      { id: 'why-saturate', label: 'Says one hot key can saturate its shard and hurt every other key there.' },
    ],
    hints: ['Where does `post:123` live after you add ten shards?'],
    explanation: 'Hot keys are local problems with local fixes. Recognizing one saves a team from resharding everything.',
    skills: ['scalability'],
  }),
  'async-queues/queues-backpressure': explain({
    slug: 'explain-queues-backpressure',
    title: 'Explain: queues and back-pressure',
    prompt: 'In 2–3 sentences, explain what a work queue buys a request path and why the queue must be bounded.',
    solution: 'A queue decouples the request from slow work: the handler records a job and returns, and workers drain bursts at their own pace, so a slow provider no longer slows checkout. It must be bounded with a policy for when it is full (reject, or drop the oldest for disposable data), or it grows until memory runs out or every job is hours old.',
    rubric: [
      { id: 'decouple', label: 'Says the queue decouples producer latency and availability from the consumer.' },
      { id: 'bounded', label: 'Says a bounded queue needs a full policy (reject/back-pressure, drop-oldest for disposable data).' },
      { id: 'why-coupling', label: 'Says synchronous calls couple availability to the slowest dependency.' },
    ],
    hints: ['What happens to an unbounded queue during a two-hour outage?'],
    explanation: 'A queue moves the problem from latency to backlog. Bounding it and watching the oldest job\'s age keeps the backlog visible.',
    skills: ['event-driven'],
  }),
  'async-queues/delivery-outbox': explain({
    slug: 'explain-outbox-on-diagram',
    title: 'Explain: the outbox on a design diagram',
    prompt: 'In 2–3 sentences, explain how you can check on a diagram that a design publishes events reliably, and name two costs of the outbox.',
    solution: 'The only path from a request to the broker must pass through the saved row: the API writes the order and an outbox row in one transaction, and a relay publishes it. There must be no arrow from the API to the broker. The costs are relay lag, a table that needs cleanup, and duplicates that consumers must absorb.',
    rubric: [
      { id: 'path', label: 'Says the request-to-broker path goes through the saved outbox row, with no direct API-to-broker arrow.' },
      { id: 'costs', label: 'Names two costs: lag, table growth/cleanup, duplicates, ordering.' },
      { id: 'why-dual-write', label: 'Says a direct publish risks events for orders that were never saved, or saved orders nobody hears about.' },
    ],
    hints: ['What does a crash between the save and the publish leave behind?'],
    explanation: 'Interviewers check event reliability by looking at the arrows. Naming the costs shows you have run one.',
    skills: ['event-driven', 'system-design'],
  }),
  'reliability/failure-handling': explain({
    slug: 'explain-retries-in-systems',
    title: 'Explain: retries, budgets and breakers in a system',
    prompt: 'In 2–3 sentences, explain why retries must happen at one layer and within a budget, and what a circuit breaker adds.',
    solution: 'Retries multiply across layers: three layers with three attempts each turn one click into 27 calls to a dependency that is already failing. Retry at one layer, cap retries to a share of normal traffic, and let a breaker fail calls at once while the dependency is clearly down, then let one trial through.',
    rubric: [
      { id: 'multiply', label: 'Says retries multiply across layers (for example 3 × 3 × 3).' },
      { id: 'budget-breaker', label: 'Names a retry budget and a breaker that fails fast, then probes with one trial.' },
      { id: 'why-outage', label: 'Says unbounded retries and missing breakers turn one slow dependency into a full outage.' },
    ],
    hints: ['What does the dependency see during an outage?'],
    explanation: 'Per-call rules come from Asynchronous JavaScript; the system rule is where retries live and how many there may be.',
    skills: ['resilience'],
  }),
  'reliability/slos-availability': explain({
    slug: 'explain-slo-budget',
    title: 'Explain: SLOs and error budgets',
    prompt: 'In 2–3 sentences, explain what an SLO and its error budget are, give the monthly budget of 99.9%, and say how the budget is used.',
    solution: 'An SLO is a target for a measured indicator over a window, such as 99.9% of requests succeeding over 30 days. The remaining 0.1%, about 43 minutes a month, is the error budget. While budget remains, the team ships; when it is spent, reliability work comes before risky launches.',
    rubric: [
      { id: 'definition', label: 'Defines an SLO as a target on a measured SLI over a window.' },
      { id: 'math', label: 'Gives the budget as 1 - SLO, about 43 minutes per 30 days for 99.9%.' },
      { id: 'why-prioritize', label: 'Says the budget decides when to slow releases, so reliability is prioritized by data, not feelings.' },
    ],
    hints: ['What happens when the budget runs out halfway through the month?'],
    explanation: 'The budget turns "be reliable" into a shared, measurable rule between product and engineering.',
    skills: ['observability', 'resilience'],
  }),
  'observability/logs-metrics': explain({
    slug: 'explain-logs-percentiles',
    title: 'Explain: structured logs and percentiles',
    prompt: 'In 2–3 sentences, explain why logs should be structured with a request id, and why you watch p95 or p99 latency instead of the average.',
    solution: 'Structured logs are JSON fields with a request id, so you can filter and join one request\'s lines across services instead of grepping text. Latency averages hide the slow tail: 99 fast requests and one 4-second one average to 60 ms, while p99 and the max show what the unhappy users felt.',
    rubric: [
      { id: 'structured', label: 'Says logs are structured fields with a request id that ties lines together.' },
      { id: 'percentiles', label: 'Says p95/p99 show the tail that averages hide.' },
      { id: 'why-tail', label: 'Says the slow requests are the ones users complain about, so averages mislead.' },
    ],
    hints: ['What is the average of 99 × 20 ms and 1 × 4,000 ms?'],
    explanation: 'Telemetry is for answering "what happened to this request" and "how bad is the tail". Both need the right shape from the start.',
    skills: ['observability'],
  }),
  'observability/traces-alerts': explain({
    slug: 'explain-alert-on-symptoms',
    title: 'Explain: alert on symptoms',
    prompt: 'In 2–3 sentences, explain why on-call alerts should fire on user-facing symptoms such as SLO burn rate rather than on causes such as CPU, and where cause metrics still help.',
    solution: 'A page should mean users are hurting now: a fast burn of the error budget or a latency SLO breach. Cause alerts like high CPU or a full disk fire often without user impact and train people to ignore pages. Cause metrics still belong on dashboards and in traces, where they explain a symptom during diagnosis.',
    rubric: [
      { id: 'symptom', label: 'Pages on symptoms: burn rate, error rate or latency SLO.' },
      { id: 'causes', label: 'Keeps cause metrics for dashboards and diagnosis rather than pages.' },
      { id: 'why-fatigue', label: 'Says cause-based pages fire without impact and cause alert fatigue.' },
    ],
    hints: ['Does 90% CPU always mean a user is affected?'],
    explanation: 'Good alerting is a small number of pages that always matter. The debugging session in this lesson shows cause metrics doing their real job.',
    skills: ['observability'],
  }),
};

// ---------------------------------------------------------------- placement

// New items per lesson, inserted before the lesson's first written item.
const ADDED = {
  'requirements-estimation/requirements': [EST.provisionTarget, EST.peakFromHourly],
  'requirements-estimation/estimation': [EST.qpsFromDau, EST.storage5y, EST.bandwidth, EST.serversNeeded, EST.chatMessages],
  'scaling-reads/load-balancing': [DIAG.statelessTier, CRIT.lbTier],
  'scaling-reads/replicas-caches': [CRIT.catalogCache, DIAG.readPath],
  'scaling-writes/partitioning': [EST.modNMoved],
  'scaling-writes/data-modeling': [CRIT.marketplaceListings, EST.hotKeySubkeys],
  'async-queues/queues-backpressure': [EST.consumersLittle, EST.drainTime, DIAG.emailQueue, CRIT.ticketQueue],
  'async-queues/delivery-outbox': [DIAG.outboxPlacement, CRIT.walletEvents, EST.outboxRows, EST.fanoutWrites],
  'reliability/failure-handling': [CRIT.retryPath, EST.retryAmplification],
  'reliability/slos-availability': [EST.downtimeBudget, EST.serialAvailability, EST.requiredReplicas, EST.burnDays, CRIT.availabilityChain],
  'observability/logs-metrics': [EST.logVolume],
  'observability/traces-alerts': [DEBUG_TRACE],
};

// Core picks: one real engineering code item and the PR design review (the design item is marked in ADDED).
const CORE = {
  'requirements-estimation/requirements': ['peak-qps', 'review-requirements-doc'],
  'requirements-estimation/estimation': ['latency-budget', 'review-estimate'],
  'scaling-reads/load-balancing': ['stateless-cart', 'review-sticky-design'],
  'scaling-reads/replicas-caches': ['read-your-writes', 'review-catalog-reads'],
  'scaling-writes/partitioning': ['ring-lookup', 'review-shard-plan'],
  'scaling-writes/data-modeling': ['salted-hot-key', 'review-denormalized-listings'],
  'async-queues/queues-backpressure': ['bounded-queue', 'review-ticket-email-queue'],
  'async-queues/delivery-outbox': ['push-feed', 'review-wallet-events'],
  'reliability/failure-handling': ['replay-breaker', 'review-retry-storm'],
  'reliability/slos-availability': ['availability-sli', 'review-slo-proposal'],
  'observability/logs-metrics': ['p95-by-route', 'review-checkout-telemetry'],
  'observability/traces-alerts': ['critical-path', 'review-alert-config'],
};

// Retrievals of mechanisms owned by an earlier course: the lesson opens with them (tier extra).
const RETRIEVE = {
  'reliability/failure-handling': {
    'quiz-what-to-retry': 'async-js/patterns/timeout-retry-backoff',
    'with-timeout': 'async-js/patterns/timeout-retry-backoff',
  },
  'async-queues/queues-backpressure': {
    'quiz-full-policy': 'performance-caching/rate-control/bounded-queues-shed-load',
  },
  'observability/logs-metrics': {
    'format-log-line': 'express-api/middleware-and-routing/structured-request-logs',
  },
};

// Extra test cases for weak tests found by tools/mutate.mjs (key: lesson path/slug).
const t = (name, code) => ({ name, code });
const SQLITE = "const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); ";
const OUTBOX_SCHEMA = "db.exec('CREATE TABLE orders (id TEXT PRIMARY KEY, total INTEGER NOT NULL CHECK (total > 0)); CREATE TABLE outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, event TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0);'); ";
export const EXTRA_TESTS = {
  'requirements-estimation/requirements/peak-qps': [
    t('a tie keeps the earlier second even when it was seen first', 'assert.deepStrictEqual(mod.peakQps([1100, 1300, 5100, 5200]), { peak: 2, peakSecond: 1, average: 0.67 });'),
    t('a single request', 'assert.deepStrictEqual(mod.peakQps([2500]), { peak: 1, peakSecond: 2, average: 0.33 });'),
  ],
  'requirements-estimation/requirements/traffic-summary': [
    t('ties keep the smaller key when it comes first', "const rows = [{ hour: 3, path: '/a', reads: 5, writes: 5 }, { hour: 5, path: '/b', reads: 10, writes: 0 }]; assert.deepStrictEqual(mod.trafficSummary(rows), { totalReads: 15, totalWrites: 5, busiestHour: 3, busiestPath: '/a' });"),
  ],
  'requirements-estimation/requirements/workload-profile-challenge': [
    t('exactly 10 reads per write is read-heavy', "const log = []; for (let i = 0; i < 10; i++) log.push({ ms: i * 50, method: 'GET', path: '/r' }); log.push({ ms: 950, method: 'POST', path: '/p' }); assert.deepStrictEqual(mod.workloadProfile(log), { reads: 10, writes: 1, readsPerWrite: 10, kind: 'read-heavy', peakQps: 11, avgQps: 11, peakFactor: 1, topWritePath: '/p' });"),
  ],
  'scaling-reads/replicas-caches/edge-ttl': [
    t('a one-second TTL is kept', "assert.equal(mod.edgeTtl('max-age=1'), 1); assert.equal(mod.edgeTtl('s-maxage=0'), 0);"),
  ],
  'scaling-writes/data-modeling/find-hot-keys': [
    t('a single request is a hot key', "assert.deepStrictEqual(mod.findHotKeys(['a'], 0.5), [{ key: 'a', count: 1, share: 1 }]);"),
  ],
  'scaling-writes/data-modeling/rename-denormalized': [
    t('works on frozen input', "const posts = Object.freeze([Object.freeze({ id: 1, authorId: 'a', authorName: 'Ada' }), Object.freeze({ id: 2, authorId: 'b', authorName: 'Bo' })]); const r = mod.renameAuthor(posts, 'a', 'Z'); assert.deepStrictEqual(r.posts.map((p) => p.authorName), ['Z', 'Bo']); assert.equal(r.rowsWritten, 1);"),
  ],
  'scaling-writes/data-modeling/sharded-store-challenge': [
    t('a scan on a non-indexed field returns the matching rows', "const s = mod.createShardedStore({ shardCount: 4, indexedFields: ['customer'] }); s.put({ id: 'a', total: 5 }); s.put({ id: 'b', total: 7 }); s.put({ id: 'c', total: 5 }); assert.deepStrictEqual(s.findBy('total', 5), { rows: [{ id: 'a', total: 5 }, { id: 'c', total: 5 }], shardsQueried: 4 });"),
  ],
  'async-queues/queues-backpressure/visibility-queue': [
    t('ack removes exactly the acked message', "const q = mod.createVisibilityQueue({ visibilityMs: 100, now: () => 0 }); q.send('a', 1); q.send('b', 2); assert.equal(q.ack('b'), true); assert.equal(q.size(), 1); assert.equal(q.receive().id, 'a'); assert.equal(q.ack('zzz'), false);"),
  ],
  'async-queues/delivery-outbox/place-order-outbox': [
    t('a failing outbox insert rolls back the order', SQLITE + OUTBOX_SCHEMA + "db.exec(\"CREATE TRIGGER outbox_down BEFORE INSERT ON outbox WHEN json_extract(NEW.event, '$.orderId') = 'boom' BEGIN SELECT RAISE(ABORT, 'outbox down'); END;\"); assert.throws(() => mod.placeOrder(db, { id: 'boom', total: 5 }), /outbox down/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 0, 'the order must be rolled back with its event'); assert.equal(mod.placeOrder(db, { id: 'ok', total: 5 }) > 0, true);"),
  ],
  'async-queues/delivery-outbox/relay-outbox': [
    t('publishes by id even when an index returns rows in another order', SQLITE + OUTBOX_SCHEMA + "db.exec('CREATE INDEX outbox_unsent ON outbox (sent, event)'); const ins = db.prepare('INSERT INTO outbox (event) VALUES (?)'); for (const n of ['c', 'b', 'a']) ins.run(JSON.stringify({ n })); const got = []; await mod.relayOutbox(db, async (e) => { got.push(e.n); }, 10); assert.deepStrictEqual(got, ['c', 'b', 'a']);"),
  ],
  'async-queues/delivery-outbox/exactly-once-effects-challenge': [
    t('a transfer of the whole balance is allowed', SQLITE + "db.exec(\"CREATE TABLE accounts (id TEXT PRIMARY KEY, balance INTEGER NOT NULL); CREATE TABLE processed (message_id TEXT PRIMARY KEY); INSERT INTO accounts VALUES ('alice', 100), ('bob', 20);\"); assert.equal(mod.consumeTransfer(db, { id: 'all', from: 'alice', to: 'bob', amount: 100 }), 'applied'); assert.equal(db.prepare(\"SELECT balance FROM accounts WHERE id = 'alice'\").get().balance, 0);"),
  ],
  'reliability/failure-handling/classify-retryable': [
    t('an explicit false beats a transient code', "assert.equal(mod.isRetryable({ code: 'ECONNRESET', retryable: false }), false); assert.equal(mod.isRetryable({ code: 'ENOENT', retryable: true }), true);"),
  ],
  'reliability/slos-availability/latency-sli': [
    t('a 500 is a failure, not a slow success', 'const reqs = [{ status: 200, latencyMs: 100 }, { status: 500, latencyMs: 900 }]; assert.equal(mod.latencySli(reqs, 300), 1); assert.equal(mod.latencySli([{ status: 499, latencyMs: 900 }], 300), 0);'),
  ],
  'observability/logs-metrics/format-log-line': [
    t('works on a frozen input', "const input = Object.freeze({ ts: 2, level: 'info', msg: 'x', token: 't', id: 1 }); assert.deepStrictEqual(JSON.parse(mod.formatLogLine(input)), { ts: 2, level: 'info', msg: 'x', id: 1, token: '[REDACTED]' });"),
  ],
  'observability/logs-metrics/aggregate-metrics': [
    t('a zero increment is allowed', "assert.deepStrictEqual(mod.aggregateMetrics([{ type: 'counter', name: 'x', value: 0 }, { type: 'counter', name: 'x', value: 0.5 }]).counters, { x: 0.5 });"),
  ],
  'observability/logs-metrics/histogram-percentile': [
    t('one sample', 'assert.equal(mod.histogramPercentile([{ le: 10, count: 1 }, { le: 20, count: 0 }], 50), 10);'),
  ],
  'observability/traces-alerts/build-span-tree': [
    t('works on frozen spans', "const spans = Object.freeze([Object.freeze({ id: 'r', parentId: null, name: 'job', start: 0, end: 5 }), Object.freeze({ id: 'c', parentId: 'r', name: 'step', start: 1, end: 2 })]); assert.deepStrictEqual(mod.buildSpanTree(spans), [{ id: 'r', name: 'job', start: 0, duration: 5, children: [{ id: 'c', name: 'step', start: 1, duration: 1, children: [] }] }]);"),
  ],
  'observability/traces-alerts/critical-path': [
    t('follows a single child', "const tree = { name: 'a', start: 0, end: 10, children: [{ name: 'b', start: 1, end: 9, children: [{ name: 'c', start: 2, end: 8, children: [] }] }] }; assert.deepStrictEqual(mod.criticalPath(tree), ['a', 'b', 'c']);"),
  ],
  'observability/traces-alerts/threshold-alert': [
    t('a value equal to the threshold resolves', 'assert.deepStrictEqual(mod.thresholdAlert([900, 800], { threshold: 800, forWindows: 1 }), [{ i: 0, state: \'firing\' }, { i: 1, state: \'resolved\' }]);'),
  ],
  'observability/traces-alerts/rate-of-change': [
    t('a baseline of 1 still counts', 'assert.deepStrictEqual(mod.rateOfChange([{ t: 0, v: 1 }, { t: 1, v: 5 }], 100), [1]);'),
  ],
  'observability/traces-alerts/burn-rate-alert': [
    t('a burn exactly at the factor pages', 'assert.deepStrictEqual(mod.burnRateAlert({ long: { errors: 144, total: 10000 }, short: { errors: 144, total: 10000 } }, 0.999, 14.4), { longBurn: 14.4, shortBurn: 14.4, page: true });'),
  ],
  'observability/traces-alerts/analyze-trace-challenge': [
    t('equal ends keep the earlier start when it comes first; identical spans keep the first', "const a = mod.analyzeTrace([{ id: 'r', parentId: null, name: 'root', start: 0, end: 30 }, { id: 'e', parentId: 'r', name: 'early', start: 2, end: 25 }, { id: 'l', parentId: 'r', name: 'late', start: 10, end: 25 }]); assert.deepStrictEqual(a.criticalPath, ['root', 'early']); const b = mod.analyzeTrace([{ id: 'r', parentId: null, name: 'root', start: 0, end: 30 }, { id: 'x', parentId: 'r', name: 'x', start: 5, end: 25 }, { id: 'y', parentId: 'r', name: 'y', start: 5, end: 25 }]); assert.deepStrictEqual(b.criticalPath, ['root', 'x']);"),
    t('overlapping children are merged before self time', "assert.deepStrictEqual(mod.analyzeTrace([{ id: 'r', parentId: null, name: 'root', start: 0, end: 100 }, { id: 'a', parentId: 'r', name: 'a', start: 10, end: 20 }, { id: 'b', parentId: 'r', name: 'b', start: 15, end: 25 }]), { rootId: 'r', totalMs: 100, criticalPath: ['root', 'b'], slowest: { name: 'root', selfMs: 85 }, orphans: [] });"),
  ],
};

export function applyDesignCore(course) {
  const used = new Set();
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
      if (!ex) throw new Error(`system-design-fundamentals: no exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`${key}/${ex.id}`); }
    }
    const wraps = RETRIEVE[key];
    if (wraps) {
      for (const slug of Object.keys(wraps)) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`system-design-fundamentals: no exercise ${key}/${slug} to retrieve`);
      l.exercises = l.exercises.map((e) => (wraps[e.id] ? retrieve(wraps[e.id], e) : e));
      l.exercises = [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)];
    }
    seen.add(key);
  }
  for (const key of [...Object.keys(ADDED), ...Object.keys(CORE), ...Object.keys(EXPLAIN_BACKS)]) if (!seen.has(key)) throw new Error(`system-design-fundamentals: unknown lesson ${key}`);
  const unused = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (unused.length) throw new Error(`system-design-fundamentals: EXTRA_TESTS for unknown exercises: ${unused.join(', ')}`);
  return course;
}
