import { writtenEx, quiz, code } from '../_lib.mjs';
import { ref, rubric } from './_shared.mjs';

export const scenarios = `
### More incidents, different shapes

Five more investigations follow, and each fails in a different way: a signing-key rotation that logs out half the users depending on which instance answers, a notification retry storm that both floods a provider and double-sends, a search release that slows the whole API through connection-pool exhaustion, and an inventory cache that drifts from the database because invalidation runs before commit, and a revoked admin who keeps access on one instance after a missed invalidation message. In each report, separate what the logs prove from what you suspect, and state the check that would confirm or refute each hypothesis.
`;

export const warmup = quiz({
  slug: 'quiz-fact-or-hypothesis',
  title: 'Fact or hypothesis?',
  prompt: 'During an incident you have these notes. Which one is a confirmed fact rather than a hypothesis?',
  options: [
    'The v8 release caused the errors, since they started during its rollout',
    'At 10:02, GET /orders errors went from 0.1% to 38%; v8 began at 10:01',
    'Rolling back to v7 will bring the error rate on GET /orders back to normal',
    'The database is overloaded, because order queries are the slowest we run',
  ],
  answer: 1,
  skills: ['operations'],
  hints: ['Which note is a direct observation with a time and a measurement?'],
  explanation: 'The timed, measured error-rate change is an observation. "The release caused it", "rollback will fix it", and "the database is overloaded" are hypotheses that the observation suggests, and each needs its own evidence, such as comparing versions, checking database metrics, or confirming that the old version can read the current schema. Keeping the two lists separate prevents a confident wrong fix.',
});

export const exercises = [
  writtenEx({
    slug: 'investigate-key-rotation', title: 'Investigate random logouts after a signing-key rotation', format: 'incident', skills: ['operations', 'tokens'], reviewOf: ref('incidents', 'investigate-duplicate-import'),
    prompt: code`
      Access tokens are JWTs signed with HS256. Each API instance reads SIGNING_KEYS from its environment at startup: a list whose FIRST key signs
      and whose keys ALL verify. At 13:00 an operator changed the config to remove the old key K1 and add K2, then restarted instances one at a time.
      Six instances sit behind a round-robin load balancer. Access tokens live 15 minutes; refresh tokens are opaque database rows (not JWTs).

      Observations:
      13:02 401 rate on authenticated endpoints rises from 0.2% to 31%
      13:04 support: "I keep getting logged out, then it works, then logged out again"
      13:05 instances api-1..api-3 report config hash B (keys: [K2]); api-4..api-6 report hash A (keys: [K1])
      13:06 sample of failing requests: tokens with kid=K1 rejected by api-1..3; tokens with kid=K2 rejected by api-4..6
      13:07 refresh endpoint error rate normal; database healthy; no deploy of application code today

      Write an incident report: the confirmed mechanism, why users flap between working and logged out, immediate mitigation, what to verify before
      declaring recovery, and a safe rotation procedure. Note any remaining uncertainty.
    `,
    starter: 'Impact and timeline:\n\nConfirmed mechanism:\n\nMitigation:\n\nRecovery verification:\n\nSafe rotation procedure:\n',
    solution: 'Mechanism: the rotation removed K1 in the same step that introduced K2, and it rolled out gradually. Restarted instances (api-1..3) sign and verify only with K2, while the others still sign and verify only with K1. Round-robin sends consecutive requests to both groups, so a token signed by one group fails on the other. That explains the flapping and the roughly 50% failure rate among sessions that were active during the rollout, which shows up as 31% of all authenticated requests. The sampled kid and instance pairs confirm it; the refresh path is healthy because refresh tokens are database rows. Mitigation: stop the rolling restart. Set every instance to SIGNING_KEYS=[K2, K1], so it signs with K2 and verifies both, and roll that out. Alternatively, revert everything to [K1] if K2 cannot be distributed quickly. Do not just revert the three updated instances: tokens they already signed with K2 would then fail everywhere. Verify that all six instances report the same config hash, the 401 rate is back to baseline, tokens signed with both K1 and K2 verify on every instance (a synthetic check against each instance directly), and no forced logouts are reported after the window. Uncertainty: whether any other service, such as a websocket gateway, also verifies these tokens with its own key list; check its logs. Safe procedure: (1) add K2 as verify-only everywhere and confirm; (2) switch signing to K2, keeping K1 for verification; (3) wait at least one access-token lifetime (15 minutes) plus clock skew; (4) remove K1. Add a deploy gate that checks config-hash convergence, and alert on a 401 spike per instance.',
    rubric: rubric([
      ['mechanism', 'Explains that removing the old key during a gradual rollout split instances into two incompatible verifier groups, and links round-robin to the flapping.'],
      ['evidence', 'Uses the config hashes and the kid/instance sample as confirmation, and explains why refresh stayed healthy.'],
      ['mitigation', 'Proposes converging every instance on a key list that verifies both keys, and warns against a partial revert.'],
      ['verification', 'Names config convergence, 401 baseline, and cross-instance verification of both keys as recovery checks, and notes remaining uncertainty.'],
      ['procedure', 'Gives a phased rotation: add verify-only, switch signing, wait out the token lifetime, then remove the old key.'],
    ]),
    hints: ['Plot which instance signed a token against which instance verifies it.', 'Rotation needs a period in which BOTH keys verify everywhere.'],
    explanation: 'Key rotation is a distributed state change: a moment in which two instances disagree on which keys are valid is enough to break sessions. The flapping symptom points straight at load balancing across inconsistent instances. A phased procedure that overlaps verification for at least one token lifetime prevents the whole class of incident.',
  }),
  writtenEx({
    slug: 'investigate-notification-storm', title: 'Investigate a notification retry storm', format: 'incident', skills: ['operations', 'idempotency'], reviewOf: ref('incidents', 'investigate-key-rotation'),
    prompt: code`
      A worker sends SMS notifications through a provider API. On any error it re-enqueues the job immediately with no delay, and there is no attempt limit.
      The provider allows 50 requests per second per account and returns 429 above that. The client timeout is 2 s.

      Observations:
      09:10 provider latency rises; some sends take 3-5 s and SUCCEED on the provider side after our 2 s timeout
      09:12 queue depth grows from 200 to 48,000; workers autoscale from 4 to 40
      09:13 provider responses: 92% 429 Too Many Requests
      09:15 support: customers received the same 2FA code SMS 3-6 times; some received no code at all
      09:16 provider dashboard: our account flagged for abuse; daily spend at 7x normal
      Each job has a stable notification id; the provider accepts an Idempotency-Key header (deduplicates for 24 h) but we do not send it.

      Write an incident report: the feedback loop, why some customers get duplicates while others get nothing, containment that stops the harm now,
      recovery steps (including what to do with the 48,000 queued jobs, many of them expired 2FA codes), and durable prevention.
    `,
    starter: 'Impact:\n\nMechanism / feedback loop:\n\nContainment now:\n\nRecovery and backlog:\n\nPrevention:\n',
    solution: 'Mechanism: provider latency exceeded our 2 s timeout, so requests that the provider later completed were counted as failures and retried immediately. That is the source of the duplicate SMS, made possible because no Idempotency-Key was sent. Immediate retries without backoff or a limit multiplied the load, autoscaling to 40 workers amplified it further, and the provider began returning 429 for 92% of requests. Those 429s were retried instantly as well, a positive feedback loop. Customers whose jobs kept losing the race against the rate limit received nothing, while customers whose timed-out requests had actually succeeded received several copies. Containment: pause or scale the SMS workers down to a rate under 50 per second (a global token bucket, not per worker); stop autoscaling on queue depth for this queue; contact the provider about the abuse flag. Recovery: do not replay the backlog blindly. Drop or expire jobs whose payload has a TTL, such as 2FA codes older than their validity window, because users will request new codes. Deduplicate the remaining jobs by notification id. Resume with Idempotency-Key = notification id at a rate below the limit. Verify the duplicate rate (sends per notification id) is about 1, queue age is falling, 429s are near 0, spend is back to normal, and a 2FA canary succeeds. Prevention: send an idempotency key on every request; use exponential backoff with jitter and honour Retry-After; cap attempts and dead-letter after the limit; add a per-account rate limiter shared across workers; give message types a TTL; set the client timeout from the provider latency SLO and treat a timeout as unknown, not failed; and alert on 429 rate and on sends per notification.',
    rubric: rubric([
      ['loop', 'Explains the timeout to immediate retry to 429 to more retries loop, amplified by autoscaling.'],
      ['duplicates', 'Explains that timed-out requests which actually succeeded caused duplicates and that a missing idempotency key let them through, while rate-limited jobs starved others.'],
      ['containment', 'Throttles below the provider limit with a shared limiter and stops autoscaling on queue depth.'],
      ['backlog', 'Expires stale 2FA jobs, deduplicates by notification id, and resumes with idempotency keys while measuring the duplicate rate.'],
      ['prevention', 'Adds backoff with jitter, Retry-After, attempt caps with a dead-letter queue, TTLs, a shared rate limit, and alerts.'],
    ]),
    hints: ['A timeout means "unknown outcome", not "failed".', 'Which part of the system turned a slowdown into a flood?'],
    explanation: 'Retry storms are feedback loops: each failure creates more load, which creates more failures. Idempotency keys make the unknown outcome of a timeout safe to retry, and backoff plus a shared rate limit stop retries from feeding the loop. Expiring time-sensitive work is part of recovery, because delivering a stale 2FA code late is worse than not delivering it.',
  }),
  writtenEx({
    slug: 'investigate-search-latency', title: 'Investigate an API-wide slowdown after a search release', format: 'incident', skills: ['operations', 'schema-design'], reviewOf: ref('incidents', 'investigate-notification-storm'),
    prompt: code`
      Release v31 added "search in body" to GET /search. Its query: SELECT ... FROM articles WHERE org_id = ? AND (title LIKE '%' || ? || '%' OR body LIKE '%' || ? || '%')
      ORDER BY updated_at DESC LIMIT 20. articles has 4 million rows; indexes exist on (org_id) and (id). The API uses a single database connection pool of 20.

      Observations:
      15:00 v31 deployed
      15:08 p95 latency: /search 9.8 s (was 180 ms); /orders 6.1 s; /login 5.5 s (neither changed in v31)
      15:08 pool metrics: 20/20 connections in use, 140 requests waiting for a connection
      15:09 database CPU 96%; slow-query log dominated by the new search query, 4-11 s each
      15:10 EXPLAIN shows SCAN using index on org_id, then a temporary B-tree for ORDER BY
      15:11 the largest org has 1.2 M articles; small orgs' searches are fast

      Write an incident report: why unrelated endpoints slowed down, immediate mitigation, the investigation that confirms the cause,
      the medium-term fix for the query and schema, and guardrails that would have contained the blast radius.
    `,
    starter: 'Impact:\n\nMechanism:\n\nMitigation:\n\nConfirmation:\n\nFix and guardrails:\n',
    solution: "Mechanism: the new body search uses a leading-wildcard LIKE, which cannot use a B-tree index. For large orgs the database scans every org row (up to 1.2 M) and then sorts the matches with a temporary B-tree. Each query holds a pooled connection for 4-11 s. Twenty concurrent searches are enough to occupy the whole shared pool, so /orders and /login wait for a connection even though their own queries are fast. That is head-of-line blocking on a shared resource, not a regression in those endpoints. Mitigation: turn off body search with a feature flag, or roll back to v30 (the release had no schema change, so rollback is safe). Then watch the pool wait queue drain and p95 recover on all endpoints. If a rollback is slow, also set a statement timeout for the search route and cap concurrent searches. Confirm: compare the slow-query log before and after the flag; correlate pool saturation with search QPS; run EXPLAIN for small and large orgs; reproduce on a staging copy with the largest org's row count. Fix: use a real full-text index (FTS5 in SQLite, tsvector with GIN in Postgres) instead of LIKE '%term%'. Add a composite index (org_id, updated_at DESC) for the default ordering, require a minimum term length, and paginate with a cursor. Guardrails: a separate pool or concurrency limit (bulkhead) for search so it cannot starve login; per-statement timeouts; load tests or EXPLAIN checks in CI for new queries against production-sized data; feature-flagged rollout of expensive queries; and alerts on pool wait time, not just CPU.",
    rubric: rubric([
      ['mechanism', 'Explains that a leading-wildcard LIKE plus the sort scans large orgs, and that long-held connections exhausted the shared pool.'],
      ['blast-radius', 'Explicitly explains why /orders and /login slowed down even though they did not change (pool contention).'],
      ['mitigation', 'Disables or rolls back the feature, checks rollback safety, and adds timeouts or concurrency caps.'],
      ['confirmation', 'Lists concrete checks: EXPLAIN for large vs small orgs, slow log before and after, and pool metrics correlated with search traffic.'],
      ['fix', 'Proposes a full-text index, a composite index for ordering, pagination, and bulkhead or timeout guardrails.'],
    ]),
    hints: ['/login did not change. What does it share with /search?', 'Can an index on org_id help with LIKE \'%term%\' on the body?'],
    explanation: 'One slow query becomes an outage when it holds a shared resource such as a connection pool, so the blast radius matters as much as the query plan. Rolling back stops the bleeding; full-text indexing fixes the access path; bulkheads and timeouts keep the next slow query local. Data volume per tenant explains why the problem never showed up in small test orgs.',
  }),
  writtenEx({
    slug: 'investigate-inventory-drift', title: 'Investigate stock counts that disagree with the database', format: 'incident', skills: ['operations', 'caching', 'data-integrity'], reviewOf: ref('incidents', 'investigate-search-latency'),
    prompt: code`
      Product pages read stock through a cache-aside layer (TTL 10 minutes). The order service does, in this order:
        1. BEGIN  2. UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?  3. cache.delete('stock:' + id)  4. INSERT order lines  5. COMMIT
      Reads: on a miss, read stock from the database (READ COMMITTED) and cache it.

      Observations (Black Friday):
      10:00 support: product pages show "12 in stock" but checkout says "out of stock"
      10:05 for product 77: database stock = 0; cache stock:77 = 12, written at 09:58:41.120
      10:06 order logs: an order for product 77 began a transaction at 09:58:41.050 and committed at 09:58:41.300
      10:07 reconciliation: 230 products have cached stock above database stock; no product shows database stock below 0
      10:08 conversions down 18%; no oversells found

      Write an incident report: the race that produced stale cache entries, why no oversell happened, impact, mitigation for the stale entries now,
      the fix to the write path, and how you would verify it and detect drift in the future.
    `,
    starter: 'Impact:\n\nRace explanation (with timeline):\n\nWhy no oversell:\n\nMitigation:\n\nFix and verification:\n',
    solution: 'Race: the order transaction deletes the cache key at step 3, before COMMIT. Between the delete and the commit, a product-page read misses the cache, reads the database under READ COMMITTED, sees the OLD committed stock (12), and writes it back to the cache at 09:58:41.120. The transaction commits at .300, and the stale 12 then lives for the full 10-minute TTL. Further orders at a high rate keep repeating the race. The timestamps for product 77 match this interleaving exactly. No oversell: checkout relies on the guarded UPDATE (stock >= ?) against the database, which is authoritative, so stale cache values only mislead the UI. The impact is customer confusion and lost conversions (18%), not data corruption. Mitigation now: purge or refresh the cache for the 230 drifted products (or the entire stock:* namespace), lower the TTL for stock during the event, or bypass the cache for products with low stock. Fix: invalidate AFTER commit (an after-commit hook) and, to close the remaining window where a reader fetched just before commit, either delete again after a short delay or write versioned values (cache value plus a stock version, so readers only set the cache when their version is newer). Alternatively, treat the cache as display-only and show "low stock" or "check availability" below a threshold. Verify with a deterministic test that interleaves read-miss, delete, and commit; a load test at peak order rate; and a reconciliation job that compares cache and database for a sample every minute and alerts on drift above a threshold, with drift tracked as a metric.',
    rubric: rubric([
      ['race', 'Explains with a timeline that invalidating before commit lets a reader re-cache the old committed value.'],
      ['authority', 'Explains why the guarded database update prevented oversells and classifies the impact as UI or conversion loss.'],
      ['mitigation', 'Purges or refreshes drifted keys and reduces exposure (TTL, bypass at low stock) during the event.'],
      ['fix', 'Moves invalidation after commit and addresses the remaining window (versioning, delayed second delete, or display-only semantics).'],
      ['detection', 'Proposes a deterministic interleaving test and ongoing cache vs database reconciliation with alerts.'],
    ]),
    hints: ['Put the transaction steps and the reader\'s miss on one timeline with the given timestamps.', 'Which value is authoritative at checkout?'],
    explanation: 'Cache invalidation inside a transaction runs before the new value is visible to other readers, so a concurrent miss can resurrect the old one. Recognising that the database guard held tells you the severity and keeps the response proportionate. After-commit invalidation plus reconciliation turns an invisible drift into a measured, alertable quantity.',
  }),
  writtenEx({
    slug: 'investigate-revoked-access', title: 'Investigate a revoked admin who kept access on one instance', format: 'incident', difficulty: 2, skills: ['operations', 'caching', 'authorization'], reviewOf: ref('incidents', 'investigate-inventory-drift'),
    prompt: code`
      Each of 4 API instances caches a user's permissions in an in-process LRU (TTL 30 minutes). When an admin changes a role, the admin service
      commits the change and then publishes "perm-invalidate:<userId>" on a Redis pub/sub channel; every instance subscribes at startup and drops
      that user's cache entry when the message arrives. Pub/sub messages are not stored: a subscriber that is disconnected misses them.

      Observations:
      13:58:02 Redis maintenance failover: replica promoted; client connections dropped 13:58:02 to 13:58:09
      13:58:05 api-2 log: "redis subscriber error: connection reset" (no later "resubscribed" line)
      13:58:09 api-1, api-3, api-4 logs: "resubscribed to perm-invalidate"
      14:10:03 user 512 removed from role finance-admin; database commit OK; publish returned receivers=3 (it is normally 4)
      14:10:04 onwards: api-1, api-3, api-4 return 403 to user 512 for /reports/payroll
      14:12 to 14:38 audit log: user 512 exported the payroll report 4 times; all 4 requests were served by api-2
      14:41:20 api-2 returns 403 to user 512 (its cached entry was created at 14:09:40, so the 30-minute TTL expired at 14:39:40)
      14:50 security asks how long revoked permissions can stay active and who else is affected

      Write an incident report: impact, the confirmed mechanism, what is still a hypothesis and how to check it, immediate mitigation (including who
      else may be affected), the fix, and how you would verify it and detect a recurrence.
    `,
    starter: 'Impact:\n\nConfirmed mechanism (with timeline):\n\nHypotheses and checks:\n\nMitigation and affected users:\n\nFix, verification, and detection:\n',
    solution: "Impact: a security incident, not a performance one. User 512 kept finance-admin access on api-2 for up to about 30 minutes after revocation (14:10:03 until the entry expired at 14:39:40) and exported the payroll report 4 times. Every other permission change since 13:58 may also be stale on api-2, which matters most for revocations. Confirmed mechanism: during the Redis failover, api-2's subscriber connection reset and never resubscribed (no resubscribed line, and the publish at 14:10:03 reached only 3 receivers). Because pub/sub does not store messages, api-2 never dropped its cached permissions, so it kept serving its cached entry until the TTL expired. The other instances received the message and denied access at 14:10:04. Hypotheses to check: that api-2's subscriber is still disconnected now (PUBSUB NUMSUB for the channel, a subscriber health metric, or a test invalidation); that the missing reconnect is a client-library behaviour after failover (reproduce in staging by killing the Redis connection); and whether any other instance or service missed messages during the 13:58:02 to 13:58:09 gap (compare role changes in that window with cache contents). Mitigation: restart api-2 or flush every permission cache on every instance now; list every role and membership change since 13:58:02 and review requests served by api-2 for those users; treat the 4 payroll exports as a data exposure (preserve the audit log, inform security and the data owner, decide on notification); temporarily lower the TTL for sensitive permissions. Fix: stop relying on fire-and-forget delivery for correctness. Store a permission version on the user row, bumped in the same transaction as the role change, and check it per request so stale cached entries are discarded; or use a durable stream with offsets so a reconnecting instance replays missed invalidations; and on any subscriber reconnect, flush the whole permission cache. Make the instance report unhealthy when its subscriber is down, and re-check the primary database for high-risk actions such as payroll exports. Verification: a test that disconnects one instance's subscriber, revokes a role, and asserts 403 on that instance within the defined bound; a staging Redis failover drill. Detection: alert when publish receivers are fewer than the running instance count, a subscriber-connected metric per instance, and a periodic job comparing cached permission versions with the database.",
    rubric: rubric([
      ['impact', 'Classifies this as a security incident and quantifies the exposure window and the payroll exports, including other changes since 13:58 on api-2.'],
      ['mechanism', 'Links the failover, the missing resubscribe, receivers=3, and the TTL expiry into one timeline, explaining that pub/sub does not replay missed messages.'],
      ['hypotheses', 'Separates confirmed facts from unproven causes and names a concrete check for each.'],
      ['mitigation', 'Flushes caches or restarts api-2 now, audits every permission change and api-2 request since the failover, and escalates the data exposure.'],
      ['fix-detection', 'Proposes versioned permissions, a durable invalidation stream, or flush-on-reconnect, plus a disconnect test and an alert on missing receivers.'],
    ]),
    hints: ['Compare the receivers count at 14:10:03 with the log lines from 13:58.', 'Ask what api-2 knew about user 512 between 14:10 and 14:39, and where that knowledge came from.'],
    explanation: 'Cache invalidation that depends on a message nobody stores will eventually miss one, and for permissions a missed message means a revoked user keeps access. Unlike the inventory race, the ordering of commit and invalidation was correct; one subscriber was silently deaf. Tying correctness to a version stored with the data, rather than to message delivery, bounds the damage, and alerting on the receivers count makes the failure visible.',
  }),
];
