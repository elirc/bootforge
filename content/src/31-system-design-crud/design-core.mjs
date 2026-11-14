import { writtenEx, estimateEx, reviewEx, retrieve } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import { DB, PLAIN } from './_crud.mjs';

// Wave 15 core shape for System Design for CRUD Apps (c15). Each core lesson's core set is: a retrieval quiz, a
// prediction item, one real engineering code item, one design item (a PR or incident review written, a diagram, a
// diff review or an estimate) and a short explain-back that states one key idea and its "why". The new
// direct-uploads lesson (uploads.mjs) carries its own items. applyDesignCore(course) appends the items, marks the core
// picks, wraps the retrievals and adds the extra test cases found by tools/mutate.mjs.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

// ---------------------------------------------------------------- estimates

const EST_AUDIT = estimateEx({
  slug: 'est-audit-growth', title: 'Estimate: how fast the audit table grows', tier: 'core', unit: 'GB/year', answer: 292, tolerance: 2,
  prompt: 'A CRM records **2 million updates a day**. Every update writes one audit row of about **400 bytes** (entity, id, actor, time and the changed fields as JSON).\n\n**Estimate how many gigabytes the audit table grows per year.** Use powers of 1000.',
  chain: '- 2,000,000 × 400 B = 800 MB/day\n- × 365 ≈ **292 GB/year**, more than the tables it audits',
  decides: 'The audit log needs its own plan: partition it by month, keep a year hot, move older partitions to cheap storage, and index only (entity, entity_id, at). It does not belong in nightly full backups of the main tables unchanged.',
  hints: ['Rows per day × bytes per row, then × 365.'],
  skills: ['data-modeling', 'capacity-estimation'],
});

const EST_OFFSET = estimateEx({
  slug: 'est-offset-cost', title: 'Estimate: the cost of a deep OFFSET page', tier: 'core', unit: 'rows', answer: 100000, tolerance: 1.5,
  prompt: 'An admin orders list shows **20 rows per page**, newest first, with `LIMIT 20 OFFSET (page - 1) * 20`. A support agent bookmarks **page 5,000**.\n\n**About how many rows does the database walk to answer that one request?**',
  chain: '- OFFSET makes the database produce and discard every earlier row: 4,999 × 20 = 99,980\n- plus the 20 it returns ≈ **100,000 rows**, 5,000× the cost of page 1',
  decides: 'Deep pages must use keyset pagination (WHERE (created_at, id) < cursor), which reads about 20 rows at any depth; "jump to page 5,000" is replaced by filters and a search box.',
  hints: ['OFFSET skips rows by reading them.'],
  skills: ['sql', 'performance'],
});

// ---------------------------------------------------------------- diff reviews

const REVIEW_COUNTER = reviewEx({
  slug: 'review-counter-pr', title: 'Review: a "simplify likes" PR', tier: 'core',
  prompt: 'A teammate "simplified" the like endpoint. The `likes` table has `UNIQUE(post_id, user_id)`. Flag each line that breaks under concurrent requests or retries, and pick its category.',
  before: "app.post('/posts/:id/like', requireUser, (req, res) => {\n  const info = db.prepare('INSERT OR IGNORE INTO likes (post_id, user_id) VALUES (?, ?)').run(req.params.id, req.user.id);\n  if (info.changes) db.prepare('UPDATE posts SET like_count = like_count + 1 WHERE id = ?').run(req.params.id);\n  res.status(204).end();\n});",
  after: "app.post('/posts/:id/like', requireUser, (req, res) => {\n  const existing = db.prepare('SELECT 1 FROM likes WHERE post_id = ? AND user_id = ?').get(req.params.id, req.user.id);\n  if (!existing) db.prepare('INSERT INTO likes (post_id, user_id) VALUES (?, ?)').run(req.params.id, req.user.id);\n  const post = db.prepare('SELECT like_count FROM posts WHERE id = ?').get(req.params.id);\n  db.prepare('UPDATE posts SET like_count = ? WHERE id = ?').run(post.like_count + 1, req.params.id);\n  res.status(204).end();\n});",
  issues: [
    { match: 'SELECT 1 FROM likes', category: 'bug', note: 'Check-then-insert: two taps both see "no like" and both insert; with the UNIQUE constraint the second one now throws a 500 instead of being ignored. Let the constraint decide (`INSERT OR IGNORE` / `ON CONFLICT DO NOTHING`).' },
    { match: 'SELECT like_count FROM posts', category: 'bug', note: 'Read-modify-write: two concurrent likes both read 10 and both write 11, losing one. Increment in SQL: `like_count = like_count + 1`.' },
    { match: 'UPDATE posts SET like_count = ? WHERE id = ?', category: 'bug', note: 'The count now goes up even when the like already existed, so a retried request or a double tap inflates it. The old code only counted when the insert changed a row.' },
  ],
  explanation: 'The original was already correct: the unique constraint was the lock, and the relative update was atomic. "Simpler" code that reads first and writes later reintroduces both races.',
  skills: ['concurrency', 'sql'],
});

const REVIEW_MIGRATION = reviewEx({
  slug: 'review-migration-diff', title: 'Review: a one-step migration file', tier: 'core', lang: 'sql',
  prompt: 'This migration ships **in the same deploy** as the new app version, while old instances keep serving traffic for a few minutes. `users` has 40 million rows. Flag each line that breaks the old version or the database, and pick its category.',
  code: "-- 0042_email_address.sql\nALTER TABLE users RENAME COLUMN email TO email_address;\nALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL;\nUPDATE users SET email_verified = 0;\nCREATE INDEX users_signup_day ON users (created_at);\nDROP TABLE legacy_sessions;",
  issues: [
    { match: 'RENAME COLUMN email TO email_address', category: 'bug', note: 'Old instances still read and write `email` and fail the moment this runs. Expand: add `email_address`, dual-write, backfill, switch reads, and drop `email` in a later release.' },
    { match: 'ADD COLUMN email_verified INTEGER NOT NULL', category: 'bug', note: 'NOT NULL with no DEFAULT fails on a table that has rows (and old code inserting without the column would fail too). Add it nullable or with a default, enforce NOT NULL after the backfill.' },
    { match: 'UPDATE users SET email_verified = 0', category: 'performance', note: 'One UPDATE over 40 million rows is a single huge transaction: long locks, a giant write-ahead log, replicas falling behind. Backfill in small batches with a cursor.' },
    { match: 'DROP TABLE legacy_sessions', category: 'bug', note: 'Contracting in the same deploy: the old version still uses this table until it is gone. Drop only after no running version reads it.' },
  ],
  explanation: 'Every safe migration step is compatible with the code running before and after it. Rename, required columns, mass updates and drops each need their own expand/contract step.',
  skills: ['migrations', 'sql'],
});

// ---------------------------------------------------------------- diagrams

const CRIT_TENANT = diagramEx({
  slug: 'critique-tenant-leak', task: 'critique', title: 'Critique: an invoicing app\'s data paths', tier: 'core',
  prompt: 'An invoicing SaaS keeps every tenant in one shared database with a `tenant_id` column on every row; the API\'s repository adds the tenant filter to every query. That shared database is the intended model.\n\nFlag each box or arrow that can leak one customer\'s data to another or let someone in without checks, and tag the problem. A flag on a healthy part counts against you.',
  given: { elements: [['web', 'client', 'Customer browsers'], ['api', 'service', 'Invoices API', 2], ['db', 'db', 'Shared database (tenant_id on every row)', 2], ['reports', 'worker', 'Nightly report job', 2], ['admin', 'service', 'Support admin panel', 2], ['mail', 'third-party', 'Email provider']],
    flows: [['web', 'api', 'sync', 'session → tenant'], ['api', 'db', 'sync', 'repository adds WHERE tenant_id = ?'], ['reports', 'db', 'sync', 'SELECT * FROM invoices WHERE due_at < now()'],
      ['reports', 'mail', 'async', 'email each customer their overdue invoices'], ['admin', 'db', 'sync', 'raw SQL console']] },
  flaws: [
    { target: 'f3', tag: 'cross-tenant', why: 'The report job queries every tenant\'s invoices with no tenant scope, then mails them out: one grouping bug sends acme\'s invoices to globex. Run the job per tenant through the same scoped repository.' },
    { target: 'admin', tag: 'no-auth', why: 'A support panel with a raw SQL console and no login, role check or audit trail can read and change any tenant\'s data. Put it behind SSO with roles, scope each session to one tenant, and log every access.' },
  ],
  hints: ['Which path to the database does not go through the scoped repository?', 'Who can open the admin panel?'],
  explanation: 'Tenant isolation is a property of every path to the data, not of the main API. Background jobs and internal tools are where leaks usually come from, because they were written to "see everything".',
  skills: ['multi-tenancy', 'security'],
});

const DIAG_CACHE = diagramEx({
  slug: 'diagram-cache-invalidation', title: 'Draw cache invalidation on the write path', tier: 'core',
  prompt: 'A tasks API caches each task and each project\'s task list in Redis in front of the database. **Draw it so the cache never serves a task the user just changed:** reads try the cache first, every write goes to the database and then evicts the task\'s key and the project\'s list key, and browsers never talk to the cache. One part does not belong.',
  parts: [['web', 'client', 'Browser'], ['api', 'service', 'Tasks API', 2], ['cache', 'cache', 'Task cache (Redis)'], ['db', 'db', 'Tasks DB'], ['refresher', 'worker', 'Nightly cache refresher']],
  constraints: [
    { rule: 'edge', from: 'web', to: 'api', label: 'Browsers call the API' },
    { rule: 'noEdge', from: 'web', to: 'cache', label: 'Browsers never talk to the cache' },
    { rule: 'edge', from: 'api', to: 'db', mode: 'sync', label: 'Writes (and cache misses) go to the database' },
    { rule: 'edge', from: 'api', to: 'cache', mode: 'sync', label: 'The API reads the cache first' },
    { rule: 'cacheInvalidated', label: 'Writes evict the cached keys (label the arrow)' },
    { rule: 'absent', node: 'refresher', label: 'No nightly refresher: writes keep the cache correct' },
  ],
  reference: { elements: ['web', 'api', 'cache', 'db'], flows: [
    ['web', 'api', 'sync', 'GET / PATCH /tasks'], ['api', 'cache', 'sync', 'get; delete task + list keys after commit'], ['api', 'db', 'sync', 'read on miss; write']] },
  hints: ['An arrow into the cache whose label says it deletes or evicts counts as invalidation.'],
  explanation: 'Invalidation lives in the same code path as the write, after the commit: delete, do not set, so a racing read refills from fresh data. A refresher on a timer only shortens how long the cache is wrong; it never makes it right.',
  skills: ['caching', 'system-design'],
});

const DIAG_WEBHOOKS = diagramEx({
  slug: 'diagram-webhook-delivery', title: 'Draw webhook delivery', tier: 'core',
  prompt: 'Creating a task must notify every subscriber\'s webhook URL with a signed delivery. A slow or broken subscriber must never slow the API, failed deliveries are retried with backoff and end in a dead-letter queue, and nothing is ever sent for a task that was not saved. One part does not belong.',
  parts: [['web', 'client', 'Browser'], ['api', 'service', 'Tasks API', 2], ['db', 'db', 'Tasks DB (tasks + outbox)'], ['relay', 'worker', 'Outbox relay'], ['jobs', 'queue', 'Delivery jobs'],
    ['dispatcher', 'worker', 'Webhook dispatcher'], ['subscriber', 'third-party', 'Subscriber endpoint'], ['dlq', 'queue', 'Dead letters'], ['resp', 'cache', 'Response cache']],
  constraints: [
    { rule: 'edge', from: 'api', to: 'db', mode: 'sync', label: 'The API saves the task and its outbox row' },
    { rule: 'before', from: 'api', first: 'db', then: 'jobs', label: 'Deliveries are queued only from saved outbox rows' },
    { rule: 'noPath', from: 'api', to: 'subscriber', mode: 'sync', label: 'The API never waits on a subscriber' },
    { rule: 'edge', from: 'jobs', to: 'dispatcher', mode: 'async', label: 'The dispatcher takes delivery jobs' },
    { rule: 'edge', from: 'dispatcher', to: 'subscriber', label: 'The dispatcher sends signed deliveries' },
    { rule: 'edge', from: 'dispatcher', to: 'dlq', label: 'Exhausted deliveries go to the dead-letter queue' },
    { rule: 'absent', node: 'resp', label: 'No cache is involved' },
    { rule: 'acyclicSync' },
  ],
  reference: { elements: ['web', 'api', 'db', 'relay', 'jobs', 'dispatcher', 'subscriber', 'dlq'], flows: [
    ['web', 'api', 'sync', 'POST /tasks'], ['api', 'db', 'sync', 'insert task + outbox row'], ['db', 'relay', 'async', 'poll unsent rows'], ['relay', 'jobs', 'async', 'one job per subscriber'],
    ['jobs', 'dispatcher', 'async'], ['dispatcher', 'subscriber', 'sync', 'POST signed body, 5 s timeout'], ['dispatcher', 'dlq', 'async', 'after the last attempt']] },
  hints: ['Which arrows must be dashed so the request never waits?', 'Where does a delivery go after its last failed attempt?'],
  explanation: 'Each subscriber gets its own job, so one dead endpoint retries alone and cannot hold up the others. The dead-letter queue keeps failed deliveries visible and replayable; subscribers dedupe by event id because a timed-out delivery may have been processed.',
  skills: ['event-driven', 'system-design'],
});

// ---------------------------------------------------------------- explain-backs

export const EXPLAIN_BACKS = {
  'data-modeling/deletes-history': explain({
    slug: 'explain-soft-delete-audit', title: 'Explain: soft deletes and an audit log',
    prompt: 'In 2–3 sentences, explain how a `deleted_at` column with a partial unique index works, why changes also go to an append-only audit table, and why both are written in one transaction.',
    solution: 'A soft delete sets deleted_at instead of removing the row, and a unique index WHERE deleted_at IS NULL lets a new account reuse the email. Each change also appends an audit row with who, when and what changed, in the same transaction as the update. Undo, support and compliance all need that history, and it must never disagree with the data.',
    rubric: [
      { id: 'soft', label: 'Describes deleted_at plus a partial unique index on live rows.' },
      { id: 'audit', label: 'Says each change appends who, when and which fields changed, in the same transaction.' },
      { id: 'why-history', label: 'Says undo, support or compliance need trustworthy history.' },
    ],
    hints: ['What happens to the unique email when an account is deleted and re-created?'],
    explanation: 'Deletes and history are product features in disguise. Getting the schema right early avoids a painful migration later.',
    skills: ['data-modeling'],
  }),
  'data-modeling/ids-json': explain({
    slug: 'explain-id-choice', title: 'Explain: choosing ids',
    prompt: 'In 2–3 sentences, compare auto-increment integers with sortable random ids (ULID or UUIDv7) for public-facing records, and say why the choice matters.',
    solution: 'Auto-increment ids are compact and fast to index, but they are guessable and reveal volume: /invoices/1042 invites trying 1041 and shows how many invoices exist. ULIDs and UUIDv7 start with a timestamp, so they still sort and index well, and the random part makes them safe to expose.',
    rubric: [
      { id: 'autoinc', label: 'Says sequential ids are compact but enumerable and leak volume.' },
      { id: 'sortable', label: 'Says ULID/UUIDv7 are time-sortable (index-friendly) and random enough to expose.' },
      { id: 'why-leak', label: 'Says enumerable public ids invite scraping and IDOR probing.' },
    ],
    hints: ['What does a competitor learn from your invoice numbers?'],
    explanation: 'Ids outlive every other schema decision. Choosing the public id format on day one saves a migration across every foreign key.',
    skills: ['data-modeling', 'security'],
  }),
  'multi-tenancy/tenant-scoping': explain({
    slug: 'explain-tenant-scoping', title: 'Explain: tenant scoping in the repository',
    prompt: 'In 2–3 sentences, explain where the tenant id comes from, where the tenant filter belongs, and why a cross-tenant id should return 404.',
    solution: 'The tenant comes from the authenticated session, never from the request body. A repository bound to that tenant adds WHERE tenant_id = ? to every query, so no handler can forget it. An id from another tenant is answered with 404, because a 403 would confirm the record exists.',
    rubric: [
      { id: 'source', label: 'Takes the tenant from the session or membership, not the request.' },
      { id: 'repository', label: 'Puts the filter in one scoped repository (or row-level security) used by every query.' },
      { id: 'why-leak', label: 'Says one missed filter leaks another customer\'s data, and 404 avoids revealing existence.' },
    ],
    hints: ['How many handlers would have to remember the filter without a repository?'],
    explanation: 'Isolation that depends on every developer remembering a WHERE clause will fail. Make the safe path the only path.',
    skills: ['multi-tenancy', 'security'],
  }),
  'multi-tenancy/authz-quotas': explain({
    slug: 'explain-policy-functions', title: 'Explain: authorization as a policy function',
    prompt: 'In 2–3 sentences, explain why authorization belongs in one `can(user, action, resource)` policy function, what it should do by default, and how per-tenant quotas fit next to it.',
    solution: 'One policy function holds the rules (roles, ownership, tenant), so every route asks the same question and a rule changes in one place. It denies by default: anything not explicitly allowed is refused. Quotas are a separate check after authorization, counted per tenant, so one large customer cannot starve the rest.',
    rubric: [
      { id: 'one-place', label: 'Puts roles and ownership rules in one policy function called from every route.' },
      { id: 'deny', label: 'Denies by default.' },
      { id: 'why-drift', label: 'Says scattered checks drift and leak, and per-tenant quotas protect other tenants.' },
    ],
    hints: ['What happens when a new action is added and nobody updates the rules?'],
    explanation: 'Authorization bugs come from inconsistency more than from wrong rules. One function, tested as a table, removes the inconsistency.',
    skills: ['authorization', 'multi-tenancy'],
  }),
  'concurrency/races-atomic': explain({
    slug: 'explain-atomic-updates', title: 'Explain: atomic statements over read-modify-write',
    prompt: 'In 2–3 sentences, explain why "read the row, change it in code, write it back" loses updates, and which two database tools replace it.',
    solution: 'Two requests can read the same value before either writes, so the second write erases the first. A relative or conditional statement (UPDATE ... SET n = n - 1 WHERE n > 0) does the check and the change in one step, and a UNIQUE constraint decides check-then-insert races. Under concurrency only the database sees both requests.',
    rubric: [
      { id: 'race', label: 'Describes two reads before either write (lost update or double insert).' },
      { id: 'tools', label: 'Names a conditional/relative UPDATE and a UNIQUE constraint as the fix.' },
      { id: 'why-db', label: 'Says only the database can serialize concurrent requests, so the check must live there.' },
    ],
    hints: ['What do two requests at the same millisecond see when they read?'],
    explanation: 'Application code cannot see the other request. Constraints and single statements are the locks you already have.',
    skills: ['concurrency', 'sql'],
  }),
  'concurrency/versions-double-submit': explain({
    slug: 'explain-version-preconditions', title: 'Explain: version columns and preconditions',
    prompt: 'In 2–3 sentences, explain how a version column (or If-Match) stops one user from silently overwriting another\'s edit, and what the client should do with the conflict.',
    solution: 'Each write states the version it was based on: UPDATE ... WHERE id = ? AND version = ? changes nothing when someone saved first. The API answers 409 (or 412 for If-Match) with the current version. The client shows the newer data and lets the user reapply the change instead of resending blindly.',
    rubric: [
      { id: 'mechanism', label: 'Describes the version check in the UPDATE (or If-Match comparison).' },
      { id: 'status', label: 'Returns 409/412 with the current version.' },
      { id: 'why-silent', label: 'Says without it the later save silently erases another user\'s change.' },
    ],
    hints: ['What did Bob\'s save do to Alice\'s stale copy?'],
    explanation: 'Lost updates between people are invisible until someone complains. Optimistic concurrency turns them into an explicit, recoverable conflict.',
    skills: ['concurrency', 'http'],
  }),
  'schema-evolution/expand-contract': explain({
    slug: 'explain-expand-contract', title: 'Explain: expand and contract',
    prompt: 'In 2–3 sentences, describe the expand/contract steps for renaming a column without downtime, and why each step ships on its own.',
    solution: 'Add the new column, write to both, backfill old rows, switch reads to the new column, then stop writing and drop the old one. Old and new app versions run side by side during a deploy, so every step must work with the code before and after it. Each step can also be rolled back alone, which a big-bang migration cannot.',
    rubric: [
      { id: 'steps', label: 'Lists add, dual-write, backfill, switch reads, drop.' },
      { id: 'compat', label: 'Says each step is compatible with the old and new versions running together.' },
      { id: 'why-rollback', label: 'Says big-bang changes need downtime and cannot roll back.' },
    ],
    hints: ['Which version of the app is running while the migration executes?'],
    explanation: 'Zero-downtime is mostly about ordering. The steps are boring on purpose.',
    skills: ['migrations'],
  }),
  'schema-evolution/backfills-flags': explain({
    slug: 'explain-backfills', title: 'Explain: resumable backfills',
    prompt: 'In 2–3 sentences, explain how to backfill a column on a large table without locking it, and what makes the backfill safe to stop and restart.',
    solution: 'Process small batches by primary key after a cursor (WHERE id > ? ORDER BY id LIMIT 1000), one short transaction each, and store the cursor in the same transaction as the batch. Each batch only fills rows that are still empty, so re-running one is harmless. A giant single UPDATE would lock the table and flood replicas.',
    rubric: [
      { id: 'batches', label: 'Uses small keyset batches, each in a short transaction.' },
      { id: 'resume', label: 'Stores the cursor with the batch and makes batches idempotent (only empty rows).' },
      { id: 'why-lock', label: 'Says one giant UPDATE locks tables or overwhelms replicas.' },
    ],
    hints: ['What happens if the job crashes after batch 312?'],
    explanation: 'Backfills are background jobs with a cursor. Treat them like any other job: idempotent, resumable, observable.',
    skills: ['migrations', 'sql'],
  }),
  'lists-search/keyset-counts': explain({
    slug: 'explain-counts', title: 'Explain: counts at scale',
    prompt: 'In 2–3 sentences, explain why an exact COUNT(*) on a large filtered list is expensive and name two alternatives a list UI can use.',
    solution: 'An exact count must visit every matching row or index entry, so on a big filtered list it is often slower than fetching the page itself. Use a capped count ("1,000+"), an estimate, or a counter maintained in the same transaction as the writes. Most screens only need "is there a next page", which LIMIT n + 1 answers.',
    rubric: [
      { id: 'cost', label: 'Says COUNT(*) visits every matching row, often costing more than the page.' },
      { id: 'alternatives', label: 'Names two of: capped count, estimate, maintained counter, LIMIT n + 1 for "has more".' },
      { id: 'why-slow', label: 'Says the count query can make a fast list slow for every user.' },
    ],
    hints: ['What does the UI actually do with "48,213 results"?'],
    explanation: 'Product requirements often ask for exact totals out of habit. Offering a cheaper answer that serves the same need is a design skill.',
    skills: ['sql', 'performance'],
  }),
  'lists-search/search-reporting': explain({
    slug: 'explain-search-reporting', title: 'Explain: search indexes and reporting tables',
    prompt: 'In 2–3 sentences, explain why full-text search and dashboards should not run as LIKE queries and big aggregates on the main tables, and what to use instead.',
    solution: 'LIKE \'%word%\' cannot use an index and a dashboard aggregate scans millions of rows, both on the database every user is waiting on. Search goes to an inverted index (a terms table or a search engine) and reports to summary tables updated with the writes or incrementally from a watermark, so the main queries stay fast.',
    rubric: [
      { id: 'problem', label: 'Says leading-wildcard LIKE and large aggregates scan the OLTP tables.' },
      { id: 'stores', label: 'Uses an inverted index for search and summary/reporting tables for dashboards.' },
      { id: 'why-everyone', label: 'Says these queries slow the primary database for every user.' },
    ],
    hints: ['Which index could serve `LIKE \'%invoice%\'`?'],
    explanation: 'Read patterns that differ from the CRUD screens deserve their own store. The summary table is the cheapest one you will ever build.',
    skills: ['sql', 'performance'],
  }),
  'side-effects/cache-invalidation': explain({
    slug: 'explain-invalidate-on-write', title: 'Explain: invalidate on write',
    prompt: 'In 2–3 sentences, explain where cache invalidation belongs, why a write should delete the cached value instead of setting it, and how the writer sees their own change.',
    solution: 'Invalidation runs in the same code path as the write, after the commit, for the record\'s key and any list keys that contain it. Deleting is safer than setting: two racing writers could leave the older value cached, while a delete makes the next read load fresh data. The writer\'s next read skips the cache or replica for a short window.',
    rubric: [
      { id: 'where', label: 'Invalidates in the write path, after commit, including list keys.' },
      { id: 'delete', label: 'Explains delete over set (racing writers can cache the older value).' },
      { id: 'why-stale', label: 'Says stale data after a save is the most reported cache bug, so the writer gets read-your-writes.' },
    ],
    hints: ['Two writers set the cache in the opposite order of their commits: what stays cached?'],
    explanation: 'Caches are easy to add and hard to keep correct. Owning invalidation in the write path is what makes them safe.',
    skills: ['caching'],
  }),
  'side-effects/webhooks-jobs': explain({
    slug: 'explain-sign-webhooks', title: 'Explain: signed webhooks',
    prompt: 'In 2–3 sentences, explain how a webhook is signed, how the receiver verifies it, and why the timestamp is part of the signature.',
    solution: 'The sender computes an HMAC-SHA256 of timestamp + "." + raw body with a secret shared with the subscriber and sends it with the timestamp. The receiver recomputes it over the exact bytes it received, compares in constant time and rejects old timestamps. Signing the timestamp stops an attacker replaying a captured delivery later.',
    rubric: [
      { id: 'sign', label: 'HMAC over timestamp and raw body with a shared secret.' },
      { id: 'verify', label: 'Receiver recomputes over the raw body, compares in constant time, checks the timestamp tolerance.' },
      { id: 'why-forge', label: 'Says unsigned webhooks can be forged and unsigned timestamps allow replays.' },
    ],
    hints: ['What stops someone resending yesterday\'s "payment succeeded" delivery?'],
    explanation: 'A webhook endpoint is a public URL that changes data. The signature is its authentication.',
    skills: ['security', 'event-driven'],
  }),
};

// ---------------------------------------------------------------- placement

const ADDED = {
  'data-modeling/deletes-history': [EST_AUDIT],
  'multi-tenancy/tenant-scoping': [CRIT_TENANT],
  'concurrency/races-atomic': [REVIEW_COUNTER],
  'schema-evolution/expand-contract': [REVIEW_MIGRATION],
  'lists-search/keyset-counts': [EST_OFFSET],
  'side-effects/cache-invalidation': [DIAG_CACHE],
  'side-effects/webhooks-jobs': [DIAG_WEBHOOKS],
};

// Core picks: one real engineering code item, plus the lesson's review or incident written where it is the design item.
const CORE = {
  'data-modeling/deletes-history': ['audited-update'],
  'data-modeling/ids-json': ['make-ulid', 'design-ids-and-json'],
  'multi-tenancy/tenant-scoping': ['project-repo'],
  'multi-tenancy/authz-quotas': ['can', 'incident-noisy-neighbor'],
  'concurrency/races-atomic': ['reserve-seat'],
  'concurrency/versions-double-submit': ['update-title', 'incident-duplicate-orders'],
  'schema-evolution/expand-contract': ['step-safe'],
  'schema-evolution/backfills-flags': ['backfill-batch', 'plan-split-name'],
  'lists-search/keyset-counts': ['page-newest'],
  'lists-search/search-reporting': ['inverted-index', 'review-reporting-plan'],
  'side-effects/cache-invalidation': ['cached-repo'],
  'side-effects/webhooks-jobs': ['verify-signature'],
};

// Retrievals of mechanisms owned by an earlier course: the lesson opens with them (tier extra).
const RETRIEVE = {
  'multi-tenancy/tenant-scoping': { 'project-repo': 'fullstack-crud/data-layer/repository-boundary' },
  'concurrency/races-atomic': { 'claim-username': 'sql-data/mutations-and-modeling/constraints-guard-integrity' },
  'schema-evolution/expand-contract': { 'run-migrations': 'fullstack-crud/data-layer/versioned-migrations' },
  'lists-search/keyset-counts': { 'cursor-codec': 'fullstack-crud/api-patterns/cursor-over-offset', 'comment-counter': 'sql-advanced/schema-integrity/normalize-then-denormalize-deliberately' },
  'concurrency/versions-double-submit': { 'parse-if-match': 'fullstack-crud/api-patterns/etags-and-idempotency-keys', 'update-title': 'fullstack-crud/data-layer/transactions-and-versions' },
  'side-effects/cache-invalidation': { 'choose-read-target': 'system-design-fundamentals/scaling-reads/replica-lag', 'quiz-delete-vs-set': 'performance-caching/caches/cache-aside-invalidate' },
  'side-effects/webhooks-jobs': { 'retry-schedule': 'async-js/patterns/timeout-retry-backoff' },
};

// ---------------------------------------------------------------- extra tests (tools/mutate.mjs survivors)

const t = (name, code) => ({ name, code });
const SQL = `${DB} ${PLAIN} `;
const USERS_AUDIT = "db.exec(\"CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER); CREATE UNIQUE INDEX users_email_active ON users(email) WHERE deleted_at IS NULL; CREATE TABLE audit_log(id INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL, entity_id INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, changes TEXT NOT NULL, at INTEGER NOT NULL);\"); ";
const TENANT_SCHEMA = "db.exec(\"CREATE TABLE projects(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL, slug TEXT NOT NULL, UNIQUE(tenant_id, slug), UNIQUE(tenant_id, id)); CREATE TABLE tasks(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL, project_id INTEGER NOT NULL, title TEXT NOT NULL, FOREIGN KEY(tenant_id, project_id) REFERENCES projects(tenant_id, id)); CREATE TABLE comments(id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES tasks(id));\"); ";
const BACKFILL_USERS = "db.exec(\"CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT NOT NULL, email_norm TEXT); INSERT INTO users(id, email) VALUES (1, ' A@X.com'), (2, 'b@x.com '), (3, 'C@x.com'), (5, 'd@X.com'), (6, 'E@x.com'), (8, 'f@x.com'), (9, 'G@x.com');\"); ";
const SALES = "db.exec('CREATE TABLE sales(id INTEGER PRIMARY KEY, day TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount > 0)); CREATE TABLE daily_sales(day TEXT PRIMARY KEY, orders INTEGER NOT NULL, revenue INTEGER NOT NULL);'); ";
const HOOK_OPTS = '{ maxAttempts: 3, baseMs: 10, capMs: 100 }';
const FAKE_CLOCK = 'const clock = { now: () => 0, advance() {} };';

export const EXTRA_TESTS = {
  'data-modeling/deletes-history/stamp-record': [
    t('works on a frozen existing record', "const existing = Object.freeze({ id: 1, title: 'A', createdAt: 1, updatedAt: 1 }); assert.deepStrictEqual(mod.stampRecord({ title: 'B' }, existing, 5), { id: 1, title: 'B', createdAt: 1, updatedAt: 5 }); assert.equal(existing.title, 'A');"),
  ],
  'data-modeling/deletes-history/audited-update': [
    t('a failing audit insert rolls the update back', SQL + USERS_AUDIT + "db.exec(\"INSERT INTO users VALUES (1, 'a@x.com', 'Ann', 1, 1, NULL); CREATE TRIGGER audit_down BEFORE INSERT ON audit_log BEGIN SELECT RAISE(ABORT, 'audit down'); END;\"); assert.throws(() => mod.auditedUpdate(db, { now: () => 9 }, 'admin', 1, { name: 'New' }), /audit down/); assert.deepStrictEqual(plain(db.prepare('SELECT name, updated_at FROM users WHERE id = 1').get()), { name: 'Ann', updated_at: 1 });"),
  ],
  'data-modeling/deletes-history/user-repo': [
    t('history is in write order, and a failing audit undoes the create', SQL + USERS_AUDIT + "db.exec('CREATE INDEX audit_by_action ON audit_log(entity, entity_id, action)'); let now = 100; const repo = mod.createUserRepo(db, { now: () => now++ }); const id = repo.create('admin', { email: 'z@x.com', name: 'Zed' }); repo.update('admin', id, { name: 'Zed 2' }); repo.remove('admin', id); assert.deepStrictEqual(repo.history(id).map((h) => h.action), ['create', 'update', 'delete']); db.exec(\"CREATE TRIGGER audit_down BEFORE INSERT ON audit_log WHEN NEW.actor = 'broken' BEGIN SELECT RAISE(ABORT, 'audit down'); END;\"); assert.throws(() => repo.create('broken', { email: 'y@x.com', name: 'Y' }), /audit down/); assert.equal(db.prepare(\"SELECT COUNT(*) AS n FROM users WHERE email = 'y@x.com'\").get().n, 0);"),
  ],
  'data-modeling/ids-json/decode-time': [
    t('the first character counts', "assert.equal(mod.decodeTime('1000000000AAAAAAAAAAAAAAAA'), 35184372088832); assert.equal(mod.decodeTime('7ZZZZZZZZZ0000000000000000'), 281474976710655);"),
  ],
  'data-modeling/ids-json/monotonic-ulid': [
    t('carries into the first random character', "const vals = [0, ...Array(15).fill(0.99)]; let i = 0; const rng = () => vals[i++ % vals.length]; const next = mod.makeMonotonicUlid({ now: () => 0 }, rng); assert.equal(next(), '0000000000' + '0' + 'Z'.repeat(15)); assert.equal(next(), '0000000000' + '1' + '0'.repeat(15));"),
  ],
  'data-modeling/ids-json/validate-prefs': [
    t('the page size bounds are inclusive', 'assert.deepStrictEqual(mod.validatePrefs({ pageSize: 10 }), []); assert.deepStrictEqual(mod.validatePrefs({ pageSize: 100 }), []); assert.deepStrictEqual(mod.validatePrefs({ pageSize: 9 }), [\'pageSize: must be an integer from 10 to 100\']);'),
  ],
  'data-modeling/ids-json/json-pref-query': [
    t('ids come back sorted even when an index scan returns another order', SQL + "db.exec('CREATE TABLE users(id INTEGER PRIMARY KEY, prefs TEXT NOT NULL); CREATE INDEX users_prefs ON users(prefs);'); const ins = db.prepare('INSERT INTO users VALUES (?, ?)'); ins.run(1, '{\"z\":1,\"theme\":\"dark\"}'); ins.run(2, '{\"a\":1,\"theme\":\"dark\"}'); ins.run(3, '{\"m\":1,\"theme\":\"dark\"}'); assert.deepStrictEqual(mod.usersWithPref(db, 'theme', 'dark'), [1, 2, 3]);"),
  ],
  'data-modeling/ids-json/normalize-tags': [
    t('tag ids follow post order; tagged posts come back sorted', SQL + "db.exec(\"CREATE TABLE posts(id INTEGER PRIMARY KEY, title TEXT, tags TEXT NOT NULL DEFAULT '[]'); INSERT INTO posts VALUES (1, 'a', '[\\\"zeta\\\"]'), (2, 'b', '[\\\"alpha\\\", \\\"zeta\\\"]');\"); mod.normalizeTags(db); assert.deepStrictEqual(plain(db.prepare('SELECT id, name FROM tags ORDER BY id').all()), [{ id: 1, name: 'zeta' }, { id: 2, name: 'alpha' }]); db.exec(\"INSERT INTO posts VALUES (0, 'late', '[]'); INSERT INTO post_tags(post_id, tag_id) VALUES (0, 1);\"); assert.deepStrictEqual(mod.postsWithTag(db, 'zeta'), [0, 1, 2]);"),
  ],
  'multi-tenancy/tenant-scoping/offboard-tenant': [
    t('a failing project delete keeps the tasks', SQL + TENANT_SCHEMA + "db.exec(\"INSERT INTO projects VALUES (1, 'acme', 'web'), (3, 'globex', 'web'); INSERT INTO tasks VALUES (1, 'acme', 1, 'a'), (2, 'globex', 3, 'b'); CREATE TRIGGER keep BEFORE DELETE ON projects WHEN OLD.tenant_id = 'acme' BEGIN SELECT RAISE(ABORT, 'locked'); END;\"); assert.throws(() => mod.deleteTenant(db, 'acme'), /locked/); assert.equal(db.prepare(\"SELECT COUNT(*) AS n FROM tasks WHERE tenant_id = 'acme'\").get().n, 1);"),
  ],
  'multi-tenancy/tenant-scoping/project-repo': [
    t('list is by id even when an index returns name order', SQL + "db.exec(\"CREATE TABLE projects(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL, name TEXT NOT NULL); CREATE INDEX projects_by_name ON projects(tenant_id, name); INSERT INTO projects VALUES (1, 'acme', 'zeta'), (2, 'acme', 'alpha'), (3, 'globex', 'mid');\"); assert.deepStrictEqual(plain(mod.projectRepo(db, 'acme').list()), [{ id: 1, name: 'zeta' }, { id: 2, name: 'alpha' }]);"),
  ],
  'multi-tenancy/tenant-scoping/task-repo': [
    t('tasks are listed by id even when an index returns title order', SQL + TENANT_SCHEMA + "db.exec(\"CREATE INDEX tasks_by_title ON tasks(tenant_id, project_id, title); INSERT INTO projects VALUES (1, 'acme', 'web'); INSERT INTO tasks VALUES (1, 'acme', 1, 'zz'), (2, 'acme', 1, 'aa');\"); assert.deepStrictEqual(plain(mod.taskRepo(db, 'acme').listTasks(1)), [{ id: 1, title: 'zz' }, { id: 2, title: 'aa' }]);"),
  ],
  'multi-tenancy/authz-quotas/decide': [
    t('another tenant\'s resource is a 404 before any role check', "assert.deepStrictEqual(mod.decide({ id: 'u1', tenantId: 't1', role: 'viewer' }, 'delete', { tenantId: 't2', ownerId: 'x' }), { allow: false, status: 404, reason: 'not found' });"),
  ],
  'multi-tenancy/authz-quotas/noisy-tenants': [
    t('the median of an even count averages the middle pair', 'assert.deepStrictEqual(mod.noisyTenants({ a: 1, b: 3, c: 5, d: 9 }, 2), [\'d\']);'),
  ],
  'multi-tenancy/authz-quotas/usage-meter': [
    t('an unknown plan is reported before bad units', "const m = mod.makeUsageMeter({ free: 10 }, { now: () => 0 }); assert.throws(() => m.record('t1', 'gold', 0), /unknown plan/);"),
  ],
  'concurrency/races-atomic/move-stock': [
    t('a failing destination write rolls back the source', SQL + "db.exec(\"CREATE TABLE stock(sku TEXT NOT NULL, warehouse TEXT NOT NULL, qty INTEGER NOT NULL CHECK(qty >= 0), PRIMARY KEY(sku, warehouse)); INSERT INTO stock VALUES ('a', 'w1', 5); CREATE TRIGGER broken BEFORE INSERT ON stock WHEN NEW.warehouse = 'broken' BEGIN SELECT RAISE(ABORT, 'warehouse offline'); END;\"); assert.throws(() => mod.moveStock(db, 'a', 'w1', 'broken', 2), /warehouse offline/); assert.equal(db.prepare(\"SELECT qty FROM stock WHERE warehouse = 'w1'\").get().qty, 5); assert.throws(() => mod.moveStock(db, 'a', 'w1', 'w1', 0), /invalid qty/);"),
  ],
  'concurrency/versions-double-submit/create-once': [
    t('a failing request record rolls back the order', SQL + "db.exec(\"CREATE TABLE orders(id INTEGER PRIMARY KEY, item TEXT NOT NULL, qty INTEGER NOT NULL); CREATE TABLE requests(request_id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, response TEXT NOT NULL); CREATE TRIGGER boom BEFORE INSERT ON requests WHEN NEW.request_id = 'boom' BEGIN SELECT RAISE(ABORT, 'store down'); END;\"); assert.throws(() => mod.createOnce(db, 'boom', { item: 'mug', qty: 1 }), /store down/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 0);"),
  ],
  'concurrency/versions-double-submit/handle-put': [
    t('a non-string If-Match fails the precondition', SQL + "db.exec(\"CREATE TABLE docs(id INTEGER PRIMARY KEY, title TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1); INSERT INTO docs VALUES (1, 'Draft', 1);\"); assert.deepStrictEqual(mod.handlePut(db, { headers: { 'if-match': 42 }, params: { id: '1' }, body: { title: 'New' } }), { status: 412, body: { error: 'precondition failed', currentVersion: 1 } });"),
  ],
  'concurrency/versions-double-submit/submit-guard': [
    t('an array and an object with the same entries differ', "const g = mod.makeSubmitGuard({ now: () => 0 }, 5000); assert.equal(g.check('u1', { tags: ['a', 'b'] }), 'accept'); assert.equal(g.check('u1', { tags: { 0: 'a', 1: 'b' } }), 'accept');"),
  ],
  'schema-evolution/expand-contract/ensure-column': [
    t('identifiers are checked first; a one-column table exists', SQL + "db.exec('CREATE TABLE one(a TEXT)'); assert.throws(() => mod.ensureColumn(db, 'bad-name', 'x', 'BLOB'), /bad identifier/); assert.equal(mod.ensureColumn(db, 'one', 'b', 'TEXT'), true); assert.equal(mod.ensureColumn(db, 'one', 'a', 'TEXT'), false);"),
  ],
  'schema-evolution/backfills-flags/backfill-batch': [
    t('the batch starts after the cursor, not at it', SQL + BACKFILL_USERS + "assert.deepStrictEqual(mod.backfillBatch(db, 3, 2), { updated: 2, lastId: 6, done: false }); assert.equal(db.prepare('SELECT email_norm FROM users WHERE id = 3').get().email_norm, null);"),
  ],
  'schema-evolution/backfills-flags/run-backfill': [
    t('resumes after the stored cursor', SQL + BACKFILL_USERS + "db.exec(\"CREATE TABLE backfill_state(name TEXT PRIMARY KEY, cursor INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0); INSERT INTO backfill_state VALUES ('email_norm', 3, 0);\"); mod.runBackfill(db, { size: 10 }); assert.equal(db.prepare('SELECT email_norm FROM users WHERE id = 3').get().email_norm, null); assert.equal(db.prepare('SELECT email_norm FROM users WHERE id = 5').get().email_norm, 'd@x.com');"),
  ],
  'schema-evolution/backfills-flags/is-enabled': [
    t('a bucket equal to the percentage is outside the rollout', "const bucket = (k, u) => { const s = k + ':' + u; let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h % 100; }; let user = null; for (let i = 1; i < 1000 && user === null; i++) if (bucket('beta', 'u' + i) === 37) user = 'u' + i; assert.ok(user, 'found a user in bucket 37'); assert.equal(mod.isEnabled({ key: 'beta', enabled: true, percent: 37 }, user), false); assert.equal(mod.isEnabled({ key: 'beta', enabled: true, percent: 38 }, user), true);"),
  ],
  'lists-search/search-reporting/inverted-index': [
    t('two-letter terms are kept', "const ix = mod.createIndex(); ix.add(1, 'db tuning'); ix.add(2, 'tuning'); assert.deepStrictEqual(ix.search('db'), [1]);"),
  ],
  'lists-search/search-reporting/sql-search': [
    t('a failing term insert rolls the post back; two-letter terms count', SQL + "db.exec(\"CREATE TABLE posts(id INTEGER PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE search_terms(term TEXT NOT NULL, post_id INTEGER NOT NULL REFERENCES posts(id), PRIMARY KEY(term, post_id)); CREATE TRIGGER boom BEFORE INSERT ON search_terms WHEN NEW.term = 'boom' BEGIN SELECT RAISE(ABORT, 'index down'); END;\"); assert.throws(() => mod.indexPost(db, 1, 'hello boom'), /index down/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM posts').get().n, 0); mod.indexPost(db, 2, 'db tuning'); assert.deepStrictEqual(mod.searchPosts(db, 'db'), [2]);"),
  ],
  'lists-search/search-reporting/record-sale': [
    t('a failing summary write rolls the sale back', SQL + SALES + "db.exec(\"CREATE TRIGGER boom BEFORE INSERT ON daily_sales WHEN NEW.day = 'boom' BEGIN SELECT RAISE(ABORT, 'summary down'); END;\"); assert.throws(() => mod.recordSale(db, { id: 9, day: 'boom', amount: 5 }), /summary down/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sales').get().n, 0);"),
  ],
  'lists-search/search-reporting/refresh-summary': [
    t('a failing watermark write rolls the summary back', SQL + SALES + "db.exec(\"CREATE TABLE summary_state(name TEXT PRIMARY KEY, last_id INTEGER NOT NULL); INSERT INTO sales VALUES (1, 'mon', 5), (2, 'tue', 7); CREATE TRIGGER boom BEFORE INSERT ON summary_state BEGIN SELECT RAISE(ABORT, 'state down'); END;\"); assert.throws(() => mod.refreshSummary(db), /state down/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM daily_sales').get().n, 0);"),
  ],
  'side-effects/webhooks-jobs/verify-signature': [
    t('a malformed signature is reported before an old timestamp', "assert.deepStrictEqual(mod.verifySignature('k', 't=100,v1=xyz', 'body', 100000), { ok: false, reason: 'malformed' });"),
  ],
  'side-effects/webhooks-jobs/deliver': [
    t('200 and 299 are success, 300 is not', `${FAKE_CLOCK} assert.equal(mod.deliver(() => 200, clock, ${HOOK_OPTS}).state, 'delivered'); assert.equal(mod.deliver(() => 299, clock, ${HOOK_OPTS}).state, 'delivered'); assert.deepStrictEqual(mod.deliver(() => 300, clock, ${HOOK_OPTS}), { state: 'failed', attempts: 1, log: [{ attempt: 1, at: 0, status: 300 }] });`),
  ],
  'side-effects/webhooks-jobs/dispatch': [
    t('a 300 is not a delivery', `${FAKE_CLOCK} const events = [{ id: 'e1', type: 'task.created', data: {} }]; const subs = [{ id: 's1', url: 'https://hooks.example/a', types: ['task.created'], secret: 'k' }]; assert.deepStrictEqual(mod.dispatch(events, subs, () => 300, clock, ${HOOK_OPTS}), [{ eventId: 'e1', subId: 's1', state: 'failed', attempts: 1 }]); assert.deepStrictEqual(mod.dispatch(events, subs, () => 299, clock, ${HOOK_OPTS}), [{ eventId: 'e1', subId: 's1', state: 'delivered', attempts: 1 }]);`),
  ],
  'side-effects/webhooks-jobs/outbox-create': [
    t('a failing outbox insert rolls back the task; the relay drains by id', SQL + "db.exec('CREATE TABLE tasks(id INTEGER PRIMARY KEY, title TEXT NOT NULL, created_at INTEGER NOT NULL); CREATE TABLE outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, topic TEXT NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL, published_at INTEGER); CREATE INDEX outbox_unpublished ON outbox(published_at, payload, topic);'); db.exec(\"CREATE TRIGGER boom BEFORE INSERT ON outbox WHEN NEW.payload LIKE '%boom%' BEGIN SELECT RAISE(ABORT, 'outbox down'); END;\"); const clock = { now: () => 7 }; assert.throws(() => mod.createTask(db, clock, { title: 'boom' }), /outbox down/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, 0); const ins = db.prepare(\"INSERT INTO outbox(topic, payload, created_at) VALUES ('t', ?, 0)\"); for (const p of ['\"c\"', '\"b\"', '\"a\"']) ins.run(p); const got = []; mod.drainOutbox(db, clock, (e) => got.push(e.payload)); assert.deepStrictEqual(got, ['c', 'b', 'a']);"),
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
      if (!ex) throw new Error(`system-design-crud: no exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`${key}/${ex.id}`); }
    }
    const wraps = RETRIEVE[key];
    if (wraps) {
      for (const slug of Object.keys(wraps)) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`system-design-crud: no exercise ${key}/${slug} to retrieve`);
      l.exercises = l.exercises.map((e) => (wraps[e.id] ? retrieve(wraps[e.id], e) : e));
      l.exercises = [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)];
    }
    seen.add(key);
  }
  for (const key of [...Object.keys(ADDED), ...Object.keys(CORE), ...Object.keys(EXPLAIN_BACKS), ...Object.keys(RETRIEVE)]) if (!seen.has(key)) throw new Error(`system-design-crud: unknown lesson ${key}`);
  const unused = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (unused.length) throw new Error(`system-design-crud: EXTRA_TESTS for unknown exercises: ${unused.join(', ')}`);
  return course;
}
