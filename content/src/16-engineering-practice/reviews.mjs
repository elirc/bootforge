import { writtenEx, quiz, code } from '../_lib.mjs';
import { ref, rubric } from './_shared.mjs';

export const scenarios = `
### More diffs to review

Five more pull requests follow, each in a different domain with a different kind of risk: refresh-token rotation (token storage and reuse detection), a search endpoint (SQL built from strings, plus tenant scoping), a payment webhook (authenticity, duplicate delivery, and money types), an upload handler (trusted client metadata and orphaned records), and a rewards redemption endpoint (client retries, idempotency keys, and an external side effect). Every prompt includes the real diff with + and - lines. Cite the lines you are commenting on, rank your findings by impact, and give an explicit merge decision.
`;

export const warmup = quiz({
  slug: 'quiz-blocking-finding',
  title: 'Which finding blocks the merge?',
  prompt: 'You review a PR and write four comments. Which one should block merging on its own?',
  options: [
    'Variable name "d" could be more descriptive',
    'GET /invoices/:id loads by id only, so a member of org A can read an org B invoice by guessing ids',
    'This lookup helper could be moved to utils/ so the invoice and payment routes share one implementation',
    'Prefer async/await over .then() chains here',
  ],
  answer: 1,
  skills: ['authorization'],
  hints: ['Rank comments by user impact: security and data loss come first.'],
  explanation: 'A cross-tenant read is a concrete security defect with a specific exploit scenario, so it blocks the merge regardless of how clean the rest is. The other comments are style or structure preferences; they can be non-blocking suggestions. Mixing them together without severity labels buries the finding that matters.',
});

export const exercises = [
  writtenEx({
    slug: 'review-refresh-rotation', title: 'Review a refresh-token rotation change', format: 'pr-review', skills: ['tokens', 'authorization'], reviewOf: ref('reviews', 'review-order-create'),
    prompt: code`
      PR #88 adds refresh-token rotation. Product contract: access tokens live 15 minutes; refresh tokens live 30 days, can be used ONCE, and are
      rotated on every refresh. If an already-used refresh token is presented again, assume it was stolen and revoke that whole token family.
      Logging out revokes the family. Tokens are opaque random strings; the server stores whatever it needs to verify them.

      ~~~diff
       // routes/auth.js
      +app.post('/auth/refresh', async (req, res) => {
      +  const { refreshToken } = req.body;
      +  const row = await db.one('SELECT * FROM refresh_tokens WHERE token = ?', [refreshToken]);
      +  if (!row) return res.status(401).json({ error: 'invalid' });
      +  if (row.expires_at < Date.now()) return res.status(401).json({ error: 'expired' });
      +  const next = crypto.randomBytes(32).toString('hex');
      +  await db.run('INSERT INTO refresh_tokens(token, user_id, family_id, expires_at) VALUES (?,?,?,?)',
      +    [next, row.user_id, row.family_id, Date.now() + 30 * DAY]);
      +  logger.info('refreshed', { user: row.user_id, token: refreshToken, next });
      +  return res.json({ accessToken: signAccess(row.user_id), refreshToken: next });
      +});
       // migrations/014_refresh_tokens.sql
      +CREATE TABLE refresh_tokens(token TEXT PRIMARY KEY, user_id INTEGER, family_id TEXT, expires_at INTEGER);
      ~~~

      PR tests: a valid refresh returns 200 with a new refresh token; an unknown token returns 401.
      Write a review with prioritized findings tied to lines, a corrected design, at least four regression tests, and a merge decision.
    `,
    starter: 'Recommendation:\n\nFindings (severity, line, scenario):\n\nCorrected design:\n\nRegression tests:\n',
    solution: 'Request changes. (1) Blocking: the old token is never marked used or revoked, so a stolen refresh token keeps working for 30 days in parallel with the real user. Rotation without invalidating the old token gives no protection. Mark the presented row used_at in the same transaction that inserts its successor, using a conditional UPDATE ... WHERE token_hash=? AND used_at IS NULL AND revoked_at IS NULL that must change exactly one row, so two concurrent refreshes cannot both succeed. (2) Blocking: reuse detection is missing. If the presented token exists but is already used, revoke every token in its family_id and return 401; that is the contract signal for theft. (3) Blocking: tokens are stored and logged in plaintext. A database read or a log reader becomes an account takeover. Store a SHA-256 hash of the high-entropy token, look it up by hash, and remove both tokens from the log line, which should log only the user and family ids. (4) The schema lacks NOT NULL and a foreign key on user_id, and has no used_at or revoked_at columns. Add them and an index on family_id. (5) Date.now() is read directly; inject a clock so the expiry boundary is testable. Use expires_at <= now for expiry. Tests: refresh rotates and the old token then fails; replaying a used token revokes the whole family so the newest token also fails; two concurrent refreshes with the same token yield exactly one success; an expired token returns 401 at the exact boundary; logout revokes the family; logs and stored rows never contain the raw token.',
    rubric: rubric([
      ['single-use', 'Identifies that the old refresh token stays valid and requires an atomic, conditional mark-used step coupled with issuing the successor.'],
      ['reuse', 'Requires reuse detection that revokes the entire token family when a used token is replayed.'],
      ['secrets', 'Flags plaintext storage and logging of tokens and proposes hashing at rest and redacted logs.'],
      ['concurrency', 'Describes two concurrent refreshes with the same token and how the design allows only one to succeed.'],
      ['tests', 'Lists replay, family revocation, concurrent refresh, expiry boundary, and logout tests, and states a request-changes decision.'],
    ]),
    hints: ['What happens to the old token after a successful refresh?', 'Ask what an attacker with read access to the logs or the table could do.'],
    explanation: 'Rotation only helps when the previous token dies at the moment its successor is issued, and when reuse of a dead token is treated as a signal rather than a plain 401. Storing hashes means a leaked table is not a list of live credentials. The concurrency scenario is the subtle one: without a conditional update, two parallel refreshes both pass the read check.',
  }),
  writtenEx({
    slug: 'review-search-endpoint', title: 'Review a search endpoint built from strings', format: 'pr-review', skills: ['injection-defense', 'authorization'], reviewOf: ref('reviews', 'review-refresh-rotation'),
    prompt: code`
      PR #93 adds article search for a multi-tenant help center. req.user.orgId comes from a verified session. Contract: members search only
      their own org's articles; sort is "relevance" or "newest"; page size defaults to 20 and is at most 50; the response never includes drafts
      unless the caller has role "editor".

      ~~~diff
       // routes/search.js
      +app.get('/search', requireSession, async (req, res) => {
      +  const { q = '', sort = 'created_at', limit = 20, orgId } = req.query;
      +  const sql = "SELECT id, title, body, status FROM articles WHERE org_id = " + (orgId || req.user.orgId) +
      +    " AND title LIKE '%" + q + "%' ORDER BY " + sort + " DESC LIMIT " + limit;
      +  const rows = await db.all(sql);
      +  res.json(rows);
      +});
      ~~~

      PR test: searching "billing" as a member of org 1 returns that org's matching articles.
      Write a review with concrete exploit inputs, the corrected query and validation, regression tests, and a merge decision.
    `,
    starter: 'Recommendation:\n\nFindings with example inputs:\n\nCorrected handler sketch:\n\nRegression tests:\n',
    solution: "Request changes. (1) Blocking, SQL injection: q is concatenated into the SQL, so q = \"%' UNION SELECT id, email, password_hash, role FROM users --\" returns other tables. Use placeholders: title LIKE ? with the parameter '%' + escaped(q) + '%' and ESCAPE '\\', so user-supplied % and _ are literal. (2) Blocking, injection through ORDER BY and LIMIT: identifiers and keywords cannot be parameterized, so map sort through an allowlist {relevance: <relevance expression>, newest: 'created_at DESC'} and reject anything else with 400. Parse limit as an integer, default 20, clamp or reject outside 1..50, and bind it as a parameter. (3) Blocking, tenant bypass: the orgId query parameter overrides the session, so ?orgId=2 reads another tenant. Always use req.user.orgId and ignore or reject a client orgId. (4) Drafts leak: add AND (status = 'published' OR :isEditor), with isEditor derived from the server-side role. (5) Do not return full bodies in a list response; return a snippet. Tests: a quote character in q returns results without a SQL error, and a UNION payload returns no foreign columns; q='%' matches only titles that contain a literal percent sign; ?orgId=2 still returns only org 1 rows; sort=\"id; DROP TABLE articles\" returns 400; limit=1000 is capped or rejected; a member never sees drafts and an editor does. The existing test covers none of the trust boundaries.",
    rubric: rubric([
      ['parameters', 'Shows a concrete injection input through q and requires parameterized LIKE with escaped wildcards.'],
      ['identifiers', 'Explains that ORDER BY and LIMIT cannot be bound as values, and requires an allowlist for sort plus integer validation and bounds for limit.'],
      ['tenant', 'Identifies the orgId override as a cross-tenant read and requires the session org only.'],
      ['drafts', 'Requires draft filtering based on the server-side role.'],
      ['tests', 'Lists injection, wildcard, cross-org, invalid-sort, oversized-limit, and draft-visibility tests with a request-changes decision.'],
    ]),
    hints: ['Try writing the exact q value that would close the quote.', 'Which parts of a SQL statement can a placeholder NOT stand in for?'],
    explanation: 'Placeholders protect values, but sort columns and directions are syntax, so they need an allowlist instead. A query parameter that silently overrides the session org is an authorization bug even when every value is safely bound. Concrete payloads in a review make the severity undeniable and give the author ready-made regression tests.',
  }),
  writtenEx({
    slug: 'review-upload-handler', title: 'Review an upload handler that trusts the client', format: 'pr-review', skills: ['crud-validation', 'injection-defense', 'data-integrity'], reviewOf: ref('reviews', 'review-search-endpoint'),
    prompt: code`
      PR #101 adds avatar and attachment uploads. Contract: images (png/jpeg) up to 2 MB for avatars and PDFs up to 10 MB for attachments.
      Files go to object storage under the org's prefix. A metadata row exists only for files that were actually stored.
      Users may upload only for their own org; req.user = { id, orgId } is verified.

      ~~~diff
       // routes/uploads.js
      +app.post('/uploads', requireSession, async (req, res) => {
      +  const { filename, contentType, kind } = req.query;
      +  const body = await readWholeBody(req);
      +  if (body.length > 10 * 1024 * 1024) return res.status(413).end();
      +  const row = await db.insert('uploads', { org_id: req.user.orgId, name: filename, type: contentType, kind, size: body.length });
      +  await storage.put(req.user.orgId + '/' + filename, body, { contentType });
      +  res.status(201).json(row);
      +});
      ~~~

      PR test: uploading "cat.png" with contentType image/png returns 201 and a row.
      Write a prioritized review naming each trust boundary, a corrected flow, regression tests, and a merge decision.
    `,
    starter: 'Recommendation:\n\nFindings:\n\nCorrected flow:\n\nRegression tests:\n',
    solution: "Request changes. (1) Blocking, path injection: filename goes straight into the storage key, so filename=../other-org/logo.png or a name with control characters escapes the org prefix or overwrites files. Generate the key on the server, for example orgId/uploadId plus a normalized extension, and store the original display name separately after sanitizing it. (2) Blocking, trusted metadata: contentType and kind come from the client. A .html file declared as image/png is served back with an attacker-chosen type, which enables stored XSS. Validate kind against {avatar, attachment}, derive the allowed type from the extension, check the file's magic bytes, and serve with the validated type plus Content-Disposition: attachment for PDFs. (3) Size limits: the size is checked only after readWholeBody buffers the entire request, so a 5 GB upload exhausts memory, and the per-kind limits (2 MB for avatars) are ignored. Enforce a streaming limit at the per-kind maximum and reject with 413 early, using Content-Length only as a hint. (4) Data integrity: the row is inserted before storage.put, so a storage failure leaves a row pointing at nothing. Write the object first under a generated key and then insert the row, or insert it as pending and mark it stored after put succeeds. Add a cleanup job for orphaned objects or pending rows. (5) Test only a happy path. Tests: a traversal filename stays under the org prefix; a mismatched extension or magic bytes returns 415; an avatar just over 2 MB returns 413 without buffering the full body; an injected storage failure leaves no row; an unknown kind returns 400; a valid PDF stores and serves with the validated type.",
    rubric: rubric([
      ['storage-key', 'Identifies filename-based path traversal and requires a server-generated storage key.'],
      ['content-type', 'Explains why the client contentType and kind cannot be trusted, and requires allowlists plus content sniffing or extension checks.'],
      ['limits', 'Notes that whole-body buffering happens before the size check and that the per-kind limits are missing; requires streaming enforcement.'],
      ['ordering', 'Explains the orphaned row when storage fails and proposes write ordering or pending status plus cleanup.'],
      ['tests', 'Lists traversal, type-mismatch, size-limit, storage-failure, and invalid-kind tests with a request-changes decision.'],
    ]),
    hints: ['List every value that came from the client and ask what each one controls.', 'What does the database say if storage.put throws?'],
    explanation: 'Upload handlers concentrate untrusted input: names become paths, declared types become response headers, and sizes become memory. Each needs a server-side decision rather than a pass-through. The ordering finding is a data-integrity issue that no validation fixes; it needs either a write order or a state machine with cleanup.',
  }),
  writtenEx({
    slug: 'review-payment-webhook', title: 'Review a payment webhook handler', format: 'pr-review', skills: ['data-integrity', 'idempotency'], reviewOf: ref('reviews', 'review-upload-handler'),
    prompt: code`
      PR #117 handles the payment provider's webhooks. Provider docs: events are signed with HMAC-SHA256 over the raw body using a shared secret
      (header Provider-Signature); each event has a unique id; delivery is at least once and may be out of order; the provider retries any non-2xx
      response with backoff for 3 days. Amounts are integers in minor units. Contract: a paid invoice credits the customer's balance exactly once.

      ~~~diff
       // routes/webhooks.js
      +app.post('/webhooks/payments', express.json(), async (req, res) => {
      +  const event = req.body;
      +  if (event.type === 'invoice.paid') {
      +    const amount = event.data.amount / 100;
      +    await db.run('UPDATE customers SET balance = balance + ? WHERE id = ?', [amount, event.data.customerId]);
      +    await db.run("UPDATE invoices SET status = 'paid' WHERE id = ?", [event.data.invoiceId]);
      +  } else {
      +    throw new Error('unhandled event ' + event.type);
      +  }
      +  res.sendStatus(200);
      +});
      ~~~

      PR test: posting an invoice.paid event credits the balance and returns 200.
      Write a prioritized review: authenticity, duplicate and out-of-order delivery, money handling, the error and retry contract, tests, and a decision.
    `,
    starter: 'Recommendation:\n\nFindings:\n\nCorrected handler design:\n\nRegression tests:\n',
    solution: "Request changes. (1) Blocking, authenticity: there is no signature check, so anyone can POST a fake invoice.paid event and credit any balance. Verify the HMAC over the RAW body (express.json() discards it, so use a raw body parser for this route) with a constant-time comparison, and reject a missing or invalid signature with 400 or 401 before parsing. (2) Blocking, duplicate delivery: at-least-once delivery means the same event can arrive twice and credit twice. Record event.id in a processed_events table with a UNIQUE constraint inside the same transaction as the balance and invoice updates. On a duplicate key, return 200 without reapplying. Alternatively, make the effect conditional: UPDATE invoices SET status='paid' WHERE id=? AND status<>'paid', and credit only if exactly one row changed. (3) Blocking, atomicity: the two updates are separate statements, so a crash between them credits the balance but leaves the invoice unpaid, and the retry credits again. Wrap the effects in one transaction. (4) Money: dividing by 100 converts minor units into fractional floats. Keep integers end to end. Also verify that the amount and customer match the invoice we issued rather than trusting the event payload. (5) Retry contract: throwing on unknown event types returns 500 for every event type we do not handle, and the provider retries them for 3 days. Acknowledge unknown types with 2xx and log them. Return non-2xx only for transient failures where a retry can help. For out-of-order delivery, ignore a stale event such as invoice.payment_failed that arrives after paid, based on invoice state. Tests: an invalid or missing signature makes no changes; the same event delivered twice credits once; two concurrent deliveries credit once; an injected failure after the credit rolls back both updates; amounts stay integers; an unknown type returns 200 with no changes; payment_failed after paid does not revert the invoice.",
    rubric: rubric([
      ['signature', 'Requires HMAC verification over the raw body with constant-time comparison, before any effect.'],
      ['idempotency', 'Explains double credit under at-least-once delivery and requires a durable unique event id or a conditional state transition inside the transaction.'],
      ['atomicity', 'Identifies the crash between the two updates and wraps the effects in one transaction.'],
      ['retry-contract', 'Explains that throwing on unknown types triggers days of retries; acknowledges them and reserves non-2xx for transient failures.'],
      ['money-tests', 'Keeps integer minor units and lists signature, duplicate, concurrent, rollback, unknown-type, and out-of-order tests with a request-changes decision.'],
    ]),
    hints: ['Who can call this URL, and how would you know the provider sent it?', 'Read the provider docs line by line: "at least once" and "retries any non-2xx" each imply a finding.'],
    explanation: 'Webhooks are public endpoints driven by someone else\'s retry policy, so the handler must authenticate the sender, tolerate duplicates, and choose status codes on purpose. A unique processed-event id inside the same transaction turns at-least-once delivery into an exactly-once effect. The unknown-type finding shows that the error contract matters as much as the happy path.',
  }),
  writtenEx({
    slug: 'review-rewards-redeem', title: 'Review a rewards redemption endpoint with client retries', format: 'pr-review', difficulty: 2, skills: ['idempotency', 'data-integrity'], reviewOf: ref('reviews', 'review-payment-webhook'),
    prompt: code`
      PR #203 adds points redemption. The mobile app retries a redemption up to 3 times when the request times out on a flaky network.
      Product contract: one tap redeems a reward exactly once, even if the request is retried; the cost comes from the reward catalog;
      a user can never go below 0 points; vouchers come from an external provider (vouchers.issue), which accepts its own idempotency key.
      The API runs on 4 instances behind a load balancer and is redeployed several times a day.

      ~~~diff
       // server/routes/rewards.js
      +const seen = new Map(); // idempotency cache
      +app.post('/rewards/redeem', requireUser, async (req, res) => {
      +  const key = req.get('Idempotency-Key');
      +  if (seen.has(key)) return res.json(seen.get(key));
      +  const { rewardId, points } = req.body;
      +  const user = await db.get('SELECT points FROM users WHERE id = ?', [req.user.id]);
      +  if (user.points < points) return res.status(400).json({ error: 'insufficient points' });
      +  await db.run('UPDATE users SET points = ? WHERE id = ?', [user.points - points, req.user.id]);
      +  const voucher = await vouchers.issue(rewardId, req.user.id);
      +  const result = { voucherCode: voucher.code, remaining: user.points - points };
      +  seen.set(key, result);
      +  res.status(201).json(result);
      +});
       // app/src/api/rewards.ts
      +export function redeem(rewardId: string, points: number) {
      +  return retry(3, () =>
      +    api.post('/rewards/redeem', { rewardId, points }, { headers: { 'Idempotency-Key': crypto.randomUUID() } }));
      +}
      ~~~

      PR test: redeeming a 500-point reward with 800 points returns 201, a voucher code, and remaining 300.
      Write a prioritized review: retry and key handling, where the idempotency record lives, concurrency, trusted input, the external call, tests, and a decision.
    `,
    starter: 'Recommendation:\n\nFindings (severity, line, scenario):\n\nCorrected design:\n\nRegression tests:\n',
    solution: "Request changes. (1) Blocking, client key: crypto.randomUUID() runs inside the retry callback, so every retry sends a NEW key and the server treats each attempt as a fresh redemption. A timeout after the server committed therefore redeems twice. Generate the key once per user tap, outside retry(), and reuse it for every attempt. (2) Blocking, key storage: the Map lives in one process. It is empty after each redeploy, it is not shared by the 4 instances (a retry routed to another instance redeems again), and it grows without bound. It is also not scoped to the user: user B sending user A's key receives A's voucher code, and a request with no header uses the key undefined, so every header-less request after the first gets the first user's voucher. Store redemptions in a table with UNIQUE(user_id, idempotency_key), a fingerprint of the payload (reward id), a status, and the stored result; require the header (400 when missing); return the stored result on replay and 409 when the same key arrives with a different payload. (3) Blocking, lost update: the read-then-write sets points to a value computed from a stale read, so two concurrent requests both see 800 and both write 300, giving two vouchers for one deduction. Use a guarded UPDATE users SET points = points - ? WHERE id = ? AND points >= ? and require exactly one changed row, inside the same transaction that inserts the redemption row. (4) Blocking, trusted input: points comes from the client, so a user can redeem any reward for 1 point, and a negative value mints points. Look the cost up from the catalog by rewardId. (5) External call: points are deducted, then vouchers.issue runs outside any transaction. If it fails, the user loses points with no voucher and the result is never stored, so a retry deducts again. Record the redemption as pending in the transaction, call the provider with the redemption id as its idempotency key, then mark it issued with the code; a failure leaves a pending row that a retry or a sweeper completes or refunds. Concurrent requests with the same key must wait for or replay the in-flight row, which the unique constraint enforces. Tests: a retried request with the same key redeems once and returns the same code; a retry routed to a fresh process or sent after a restart replays; the same key with a different reward returns 409; another user's key does not leak a voucher; a missing header returns 400; two concurrent redemptions that together exceed the balance yield one success and points never go negative; a client-supplied points value is ignored; a provider failure leaves a pending record and no lost points; the client sends the same key on every retry.",
    rubric: rubric([
      ['client-key', 'Spots that the key is regenerated on every retry attempt and requires one key per user action, reused across retries.'],
      ['durable-scope', 'Explains why an in-process Map fails across instances and restarts, and requires a durable record scoped to the user with a payload fingerprint and a missing-key rule.'],
      ['lost-update', 'Describes two concurrent redemptions with a stale read and requires a guarded, conditional decrement in the same transaction as the redemption record.'],
      ['trusted-input', 'Flags the client-supplied points value, including negative values, and takes the cost from the catalog.'],
      ['external-effect', 'Addresses a provider failure after the deduction with a pending state, the provider idempotency key, and completion or refund.'],
      ['tests-decision', 'Lists retry, restart, mismatched-payload, cross-user, concurrency, and provider-failure tests with a request-changes decision.'],
    ]),
    hints: ['Trace one tap that times out after the server committed: what key does the second attempt send, and which instance receives it?', 'For each line, ask which value the client controls and which value another concurrent request could change.'],
    explanation: 'Client retries create the same duplicate-delivery problem as provider webhooks, but here the client creates the key, so a key generated per attempt defeats idempotency before the server sees it. An idempotency record only works when it is durable, shared by every instance, scoped to the caller, and written in the same transaction as the effect. The external voucher call adds a step that cannot be rolled back, which is why it needs an explicit pending state rather than a hopeful sequence of awaits.',
  }),
];
