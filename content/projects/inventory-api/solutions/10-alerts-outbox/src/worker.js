import { randomUUID } from 'node:crypto';

/**
 * The outbox worker: claims one due row at a time, POSTs its payload to the supplier's webhook and
 * records the outcome. Everything it depends on is passed in, so a test controls the clock, the
 * randomness of the jitter and the URL.
 *
 *   db          the app's node:sqlite database
 *   now         () => milliseconds; used for leases and backoff, never Date.now()
 *   webhookUrl  where alerts are POSTed
 *   timeoutMs   how long one POST may take before it counts as a (transient) failure
 *   leaseMs     how long a claim lasts; a worker that dies mid-job loses its rows after this
 *   maxAttempts attempts before a transiently failing row is dead-lettered
 *   baseDelayMs, maxDelayMs  backoff: base * 2^(attempts - 1), capped, times a jitter factor in [0.5, 1]
 *   random      () => [0, 1), for the jitter
 */
export function createWorker({
  db, now, webhookUrl, timeoutMs = 5000, leaseMs = 30_000, maxAttempts = 5,
  baseDelayMs = 1000, maxDelayMs = 5 * 60_000, random = Math.random,
}) {
  // One statement finds a due row and takes it: a waiting row whose backoff is over, or a row whose
  // lease expired (its worker died). Two workers can never both get the same row.
  const claim = db.prepare(`
    UPDATE outbox SET status = 'sending', attempts = attempts + 1, lease_until = :leaseUntil, lease_token = :token
    WHERE id = (
      SELECT id FROM outbox
      WHERE (status = 'pending' AND available_at <= :now) OR (status = 'sending' AND lease_until <= :now)
      ORDER BY id LIMIT 1
    )
    RETURNING id, payload, idempotency_key, attempts`);
  // Only the worker that still holds the lease may finish a row; a worker whose lease ran out changes nothing.
  const finish = db.prepare(`
    UPDATE outbox SET status = :status, available_at = :availableAt, lease_until = NULL, lease_token = NULL,
      last_error = :error, sent_at = :sentAt
    WHERE id = :id AND lease_token = :token AND status = 'sending'`);

  const backoff = (attempts) => Math.round(Math.min(maxDelayMs, baseDelayMs * 2 ** (attempts - 1)) * (0.5 + random() / 2));

  /** Delivers one row. Resolves to { id, outcome: 'sent' | 'retry' | 'dead' }, or null when nothing is due. */
  async function runOnce() {
    const token = randomUUID();
    const row = claim.get({ now: now(), leaseUntil: now() + leaseMs, token });
    if (!row) return null;
    let outcome;
    let error = null;
    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': row.idempotency_key },
        body: row.payload,
        signal: AbortSignal.timeout(timeoutMs),
      });
      await response.arrayBuffer().catch(() => null);
      if (response.ok) outcome = 'sent';
      // 408 and 429 mean "try again later"; other 4xx mean the request itself is wrong and never will work.
      else if (response.status >= 500 || response.status === 408 || response.status === 429) { outcome = 'retry'; error = `HTTP ${response.status}`; }
      else { outcome = 'dead'; error = `HTTP ${response.status} (not retried)`; }
    } catch (failure) {
      // A timeout or a network error: the supplier may or may not have the alert, so retry with the same key.
      outcome = 'retry';
      error = failure?.name === 'TimeoutError' ? `no answer within ${timeoutMs} ms` : String(failure?.cause?.message ?? failure?.message ?? failure);
    }
    if (outcome === 'retry' && row.attempts >= maxAttempts) { outcome = 'dead'; error = `${error}; gave up after ${row.attempts} attempts`; }
    const at = now();
    finish.run({
      id: row.id, token, error,
      status: outcome === 'retry' ? 'pending' : outcome,
      availableAt: outcome === 'retry' ? at + backoff(row.attempts) : at,
      sentAt: outcome === 'sent' ? at : null,
    });
    return { id: row.id, outcome };
  }

  /** Runs until nothing is due. */
  async function drain() {
    let done = 0;
    while (await runOnce()) done++;
    return done;
  }

  return { runOnce, drain };
}
