import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for Engineering Practice: debugging tickets, test writing, migrations,
// PR reviews, incident investigations, project evidence, and SLO arithmetic, practiced
// through recall, Parsons problems, completion, spot-the-bug, matching, and worked examples.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: closing a debugging ticket, writing tests that catch defects, keeping migrations recoverable, reviewing a pull request, investigating an incident, gathering project evidence, and doing the arithmetic of SLOs. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *A 99.9% availability SLO over 30 days allows how many minutes of full outage?*

1. Commit to an answer first, for example "about 8 hours".
2. Flip: the answer is **43.2 minutes**, from \`(1 - 0.999) * 30 * 24 * 60\`. About 8.8 hours is the figure for a whole **year** at 99.9%.
3. You mixed up the window, so press **Again**. That mix-up is exactly why an SLO must always name its window.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Skipping the workflow cards because they "are just judgment". Reviews and incidents have concrete checklists you can recall.
`, [
  flashcard({ slug: 'card-reproduction', front: 'What four things does a useful bug reproduction record?', back: 'The **initial data**, the **request or action**, the **observed result**, and the **result the contract requires**. Write them down before you edit any code.', explanation: 'A reproduction turns a story ("reopening fails") into a check you can run before and after the fix.', skills: ['debugging'] }),
  flashcard({ slug: 'card-presence-truthiness', front: 'Why does `done: patch.done || task.done` fail to reopen a task?', back: '`||` treats `false` as missing, so `{ done: false }` keeps the old `true`. Check **presence** (`patch.done !== undefined`), validate the type, then use the actual value.', explanation: 'Confusing presence with truthiness also breaks zero stock, empty strings, and revoked-at-0 timestamps.', skills: ['debugging', 'crud-validation'] }),
  flashcard({ slug: 'card-close-ticket', front: 'The reporter\'s exact request now works. What else do you need before closing the ticket?', back: 'A **regression test** for the reported case, the nearby edge cases (such as 0, `false`, or a second field in the same patch), and evidence that the previously working cases still pass.', explanation: 'A passing happy path is not evidence. The fix must explain both the failure and the cases that already worked.', skills: ['debugging', 'testing'] }),
  flashcard({ slug: 'card-revoked-zero', front: 'A session has `revokedAt: 0`. Why does `if (session.revokedAt)` let it through?', back: '`0` is falsy, so the check treats a real revocation timestamp as "not revoked". Test for presence instead: `session.revokedAt != null`.', explanation: 'Timestamps, counts, and prices can all be 0. Any truthiness check on them is a latent bug.', skills: ['debugging', 'authentication'] }),
  flashcard({ slug: 'card-useful-assertion', front: 'When is an assertion useful, according to the testing lesson?', back: 'When a **plausible defect makes it fail**. For each suspected bug, choose an input where the correct contract and the bug give different answers.', explanation: '`assert.equal(clamp(20), 20)` passes for both a correct clamp and an identity function, so it separates nothing.', skills: ['testing'] }),
  flashcard({ slug: 'card-good-and-bad-candidates', front: 'Why does the grader run your test suite against correct implementations too, not only broken ones?', back: 'A suite that always throws would "catch" every bug. Passing every correct implementation proves your assertions describe the contract, not just rejection.', explanation: 'A strong suite accepts all correct candidates and rejects each defective one.', skills: ['testing'] }),
  flashcard({ slug: 'card-snapshot', front: 'How do you test that a function does not mutate its input array?', back: 'Take a **deep copy before the call** (for example `structuredClone(rows)`) and `deepEqual` the input against it afterwards. `const before = rows` copies only the reference and can never detect a change.', explanation: 'The snapshot must be a separate value, or it changes along with the input.', skills: ['testing', 'immutability'] }),
  flashcard({ slug: 'card-window-boundary', front: 'A limiter counts a hit at time `t` while `now - t < windowMs`. Which test input checks the boundary?', back: 'A hit at exactly `t + windowMs`. It must **not** be counted any more, so a key at its limit is allowed again at that instant.', explanation: 'Off-by-one boundary bugs (`<=` instead of `<`) only show up at the exact boundary value.', skills: ['testing', 'rate-limiting'] }),
  flashcard({ slug: 'card-ledger-atomic', front: 'Why must a migration\'s SQL and its `_migrations` ledger insert run in one transaction?', back: 'If the process dies between them, the schema changed but the ledger did not, so the next start repeats a half-applied migration. One transaction makes both happen or neither.', explanation: 'Recording first is worse: a failed migration would be marked as done and never run again.', skills: ['schema-migrations', 'sql-transactions'] }),
  flashcard({ slug: 'card-precondition', front: 'A unique index fails because of duplicate emails. Should the migration delete the duplicates?', back: '**No.** Check the precondition first, abort with an error that reports the conflicting rows, and let a deliberate cleanup resolve them. Silently deleting customer data to make a migration pass is data loss.', explanation: 'A migration should preserve data and fail loudly; cleanup is a business decision.', skills: ['schema-migrations', 'data-integrity'] }),
  flashcard({ slug: 'card-batch-checkpoint', front: 'A backfill is too large for one transaction. How do you keep it recoverable?', back: 'Process it in **batches**, each in its own transaction that also updates a **checkpoint** (the last id done). After a failure, the next run resumes after the checkpoint instead of starting over.', explanation: 'Earlier batches stay committed, and the failed batch rolls back as a unit.', skills: ['schema-migrations'] }),
  flashcard({ slug: 'card-sqlite-rebuild', front: 'How do you add a foreign key to an existing SQLite table?', back: 'You cannot do it with `ALTER TABLE`. **Rebuild** the table: create a new table with the constraint, copy the valid rows, drop the old table, rename the new one, and recreate indexes, all in one transaction.', explanation: 'The rebuild is also the moment to decide, explicitly, what happens to orphan rows.', skills: ['schema-migrations'] }),
  flashcard({ slug: 'card-review-comment', front: 'What four parts make a review comment useful?', back: 'A **concrete failing scenario**, the **code location**, the **impact**, and a **testable correction**. Style preferences alone are not findings.', explanation: 'A reviewer who names a scenario gives the author something to reproduce and a test to add.', skills: ['code-reading'] }),
  flashcard({ slug: 'card-existence-permission', front: 'A handler runs `repo.findById(req.params.id)` and returns the result. What is the review finding?', back: 'The lookup proves **existence, not permission**. A user from another organization can read the record by guessing ids. Scope the query by the session\'s organization and add a cross-organization regression test.', explanation: 'Authentication middleware elsewhere does not authorize this particular object.', skills: ['authorization'] }),
  flashcard({ slug: 'card-severity', front: 'Which review findings should block a merge on their own?', back: 'Security and data-loss defects, such as cross-tenant access, lost money, or corrupted records. Readability suggestions should be labeled optional so they do not hide the blocker.', explanation: 'Ranking findings by user impact tells the author what must change before merging.', skills: ['code-reading'] }),
  flashcard({ slug: 'card-webhook', front: 'What three checks does a payment webhook handler need?', back: 'Verify the **HMAC signature over the raw body** (with a constant-time compare), **dedupe by event id** because delivery is at least once, and handle **out-of-order** events without moving state backwards.', explanation: 'Re-serializing the parsed JSON changes the bytes, so the signature must be checked on the raw body.', skills: ['idempotency'] }),
  flashcard({ slug: 'card-fact-hypothesis', front: 'In an incident, what separates a fact from a hypothesis?', back: 'A fact is directly **observed** (a log line, a metric, a query result). A hypothesis is an explanation that still needs a check. Write down the check that would confirm or refute each one.', explanation: '"Errors started after the deploy" is a fact; "the deploy caused it" is a hypothesis until you compare versions and schema.', skills: ['observability'] }),
  flashcard({ slug: 'card-mitigate-first', front: 'Can you mitigate before you know the root cause?', back: '**Yes.** Reduce harm first (roll back, disable a feature, shed load) while preserving evidence such as logs and the bad state. Check that the mitigation is safe, for example that the old version can read current data.', explanation: 'Restoring service and finding the cause are separate goals; the first one is usually urgent.', skills: ['observability'] }),
  flashcard({ slug: 'card-retry-storm', front: 'A worker re-enqueues failed jobs immediately with no limit. What three changes stop the retry storm?', back: '**Exponential backoff with jitter**, a **maximum attempt count** with a dead-letter queue, and honoring the provider\'s rate limit (`429`, `Retry-After`). Idempotency keys prevent the double-sends.', explanation: 'Immediate unlimited retries multiply load exactly when the dependency is already struggling.', skills: ['reliability'] }),
  flashcard({ slug: 'card-vertical-slice', front: 'What is a vertical slice in a project?', back: 'One small feature built **through every layer**: form, request, validation, database row, response, and a test. For example, "create an issue" end to end, before building every table or every screen.', explanation: 'Slices expose integration problems early, while they are still cheap to fix.' }),
  flashcard({ slug: 'card-evidence-journal', front: 'What counts as evidence in a project journal?', back: 'Commit ids, the **commands you ran and their actual output**, and demonstrations of failure paths. A plan, a mocked test, or a screenshot of the happy path alone is not evidence that the running project works.', explanation: 'The app cannot inspect your repository, so honest evidence is what makes self-assessment meaningful.', skills: ['testing'] }),
  flashcard({ slug: 'card-error-budget', front: 'What is an error budget, and how do you compute it?', back: 'The amount of failure the SLO allows: `(1 - SLO) x window`. At 99.9% over 30 days that is **43.2 minutes** of full outage, or 0.1% of requests.', explanation: 'A healthy budget means you can ship features; a spent budget means reliability work comes first.', skills: ['observability', 'reliability'] }),
  flashcard({ slug: 'card-burn-rate', front: 'Over the last hour, 1% of requests failed against a 99.9% SLO. What is the burn rate?', back: '**10**: `0.01 / (1 - 0.999)`. At that pace the 30-day budget is gone in 3 days.', explanation: 'A burn rate of 1 spends exactly the budget over the window; higher numbers spend it proportionally faster.', skills: ['observability'] }),
  flashcard({ slug: 'card-availability-compose', front: 'How does availability combine in series and in parallel?', back: '**Series** (all needed): multiply, so 99.9% x 99.9% is about 99.8%. **Parallel** (any one is enough): `1 - product of failures`, so two 99% replicas give 99.99%.', explanation: 'Every required dependency lowers availability; only redundancy can raise it above its parts.', skills: ['reliability', 'system-design'] }),
  flashcard({ slug: 'card-merge-outages', front: 'Two alerts cover minutes 100-120 and 110-135. How much downtime was there?', back: '**35 minutes**, not 45. Merge overlapping intervals into one outage, 100-135, before summing.', explanation: 'Summing overlapping alerts double counts downtime and overstates how much budget an incident used.', skills: ['observability'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **structure**: which check must come first, which lines belong inside a block, and where the function returns. For engineering work, order is often the whole bug: recording a migration before running it, or checking expiry before revocation.

Some problems include **distractors**: plausible lines that do not belong, usually a defect from one of this course's tickets. Leave them out.

### Worked example

Goal: \`checkSession(s, now)\` returns the first failure in the order revoked, expired, idle. Scrambled:

\`\`\`js
  if (now >= s.expiresAt) return { ok: false, reason: 'expired' };
function checkSession(s, now) {
  return { ok: true, session: { ...s, lastSeenAt: now } };
  if (s.revokedAt != null) return { ok: false, reason: 'revoked' };
}
  if (now - s.lastSeenAt >= s.idleMs) return { ok: false, reason: 'idle' };
\`\`\`

Reasoning: the signature first and the brace last. The contract fixes the order of the checks: revoked, then expired, then idle. The success return comes only after every check passed, and it builds a new object so the input is not mutated.

### Common mistakes

- Ignoring an order that the contract states. "Return the first failure" makes the order part of the behavior.
- Picking a distractor that looks shorter. Ask which ticket it would reopen.
- Forgetting that nothing after a \`return\` runs.
`, [
  parsonsEx({
    slug: 'parsons-apply-done', title: 'Reopen a task', difficulty: 1,
    prompt: 'Arrange the lines into `applyDone(task, patch)`: a missing `done` keeps the task as is (as a copy), a non-boolean `done` throws, and `false` is a valid value that reopens the task.',
    lines: ['function applyDone(task, patch) {', '  if (patch.done === undefined) return { ...task };', "  if (typeof patch.done !== 'boolean') throw new Error('done must be boolean');", '  return { ...task, done: patch.done };', '}'],
    distractors: ['  return { ...task, done: patch.done || task.done };'],
    hints: ['Check presence first, then type, then apply the value.', 'What does `false || true` give?'],
    explanation: 'Presence is checked with `=== undefined`, so `false` counts as supplied. The type check rejects strings such as `"no"`. The distractor is the original ticket #184 bug: `||` treats `false` as missing.',
    skills: ['debugging', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-check-session', title: 'Session checks in contract order',
    prompt: 'Arrange the lines into `checkSession(s, now)`. Return the first failure in this order: revoked (any number, including 0), expired (`now >= expiresAt`), idle (`now - lastSeenAt >= idleMs`). Otherwise return a new session with `lastSeenAt = now`.',
    lines: ['function checkSession(s, now) {', "  if (s.revokedAt != null) return { ok: false, reason: 'revoked' };", "  if (now >= s.expiresAt) return { ok: false, reason: 'expired' };", "  if (now - s.lastSeenAt >= s.idleMs) return { ok: false, reason: 'idle' };", '  return { ok: true, session: { ...s, lastSeenAt: now } };', '}'],
    distractors: ["  if (s.revokedAt) return { ok: false, reason: 'revoked' };"],
    hints: ['The prompt states the order of the checks.', 'Which revocation check still works when `revokedAt` is 0?'],
    explanation: 'The checks follow the contract order, and each uses the boundary the contract names (`>=`). `!= null` treats 0 as revoked while still accepting `null` and `undefined` as active. The success branch spreads into a new object, so the input session is never mutated and `expiresAt` never moves.',
    skills: ['debugging', 'authentication'],
  }),
  parsonsEx({
    slug: 'parsons-extension-of', title: 'The real file extension',
    prompt: 'Arrange the lines into `extensionOf(filename)`: drop any client path (both `/` and `\\` separators), reject empty names and names starting with `.`, and return the lowercased text after the **last** dot, or `null`.',
    lines: ['function extensionOf(filename) {', "  const name = filename.split('/').pop().split('\\\\').pop().trim();", "  if (name === '' || name.startsWith('.')) return null;", "  const dot = name.lastIndexOf('.');", '  if (dot === -1) return null;', '  return name.slice(dot + 1).toLowerCase();', '}'],
    distractors: ["  const dot = name.indexOf('.');"],
    hints: ['For `"invoice.pdf.exe"`, which dot marks the real extension?', 'Strip the path before looking at the name.'],
    explanation: 'Splitting on both separators removes paths such as `"../../avatar.png"`. `lastIndexOf` finds the final dot, so `"invoice.pdf.exe"` yields `"exe"` and is rejected. The distractor uses the first dot and would read `"pdf.exe"`. Lowercasing accepts `"Q3.PDF"`.',
    skills: ['debugging', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-dedupe-by-id', title: 'Dedupe at-least-once events',
    prompt: 'Arrange the lines into `dedupeById(events)`: keep only the first occurrence of each event id. Two events with the same text but different ids are different notifications.',
    lines: ['function dedupeById(events) {', '  const seen = new Set();', '  return events.filter((e) => {', '    if (seen.has(e.id)) return false;', '    seen.add(e.id);', '    return true;', '  });', '}'],
    distractors: ['    if (seen.has(e.text)) return false;'],
    hints: ['What identifies a notification: its id or its text?'],
    explanation: 'The queue may deliver the same id twice, so the id is the identity to dedupe on. `filter` returns a new array and keeps the original order. The distractor would hide a second "New comment" from a different thread, which was part of ticket #279.',
    skills: ['debugging', 'idempotency'],
  }),
  parsonsEx({
    slug: 'parsons-verify-no-mutation', title: 'A test that detects mutation',
    prompt: 'Arrange the lines into `verify(paginate)`: page 2 at limit 2 of three rows must be `[{ id: 3 }]`, and the input array must be unchanged afterwards.',
    lines: ['export function verify(paginate) {', '  const rows = [{ id: 1 }, { id: 2 }, { id: 3 }];', '  const before = structuredClone(rows);', '  assert.deepEqual(paginate(rows, 2, 2), [{ id: 3 }]);', "  assert.deepEqual(rows, before, 'paginate must not mutate rows');", '}'],
    distractors: ['  const before = rows;'],
    hints: ['The snapshot must be taken before the call, and it must be a separate value.'],
    explanation: 'The deep copy is taken before the call, then the result is checked, then the input is compared with the snapshot. The distractor copies only the reference, so `rows` and `before` change together and mutation can never be detected.',
    skills: ['testing', 'immutability'],
  }),
  parsonsEx({
    slug: 'parsons-verify-window', title: 'A boundary test for a limiter',
    prompt: 'Arrange the lines into `verify(createLimiter)`. With `max: 1` and `windowMs: 1000`, a hit at 0 is allowed, a hit at 999 is denied, and a hit at exactly 1000 is allowed again. Time must not go backwards.',
    lines: ['export function verify(createLimiter) {', '  const limiter = createLimiter({ max: 1, windowMs: 1000 });', "  assert.equal(limiter.hit('ada', 0), true);", "  assert.equal(limiter.hit('ada', 999), false);", "  assert.equal(limiter.hit('ada', 1000), true);", '}'],
    distractors: ["  assert.equal(limiter.hit('ada', 1000), false);"],
    hints: ['The injected clock is nondecreasing, so the assertions follow time order.', 'Is a hit exactly `windowMs` old still counted?'],
    explanation: 'The hits run in time order. At 999 the first hit is still inside the window, so the second is denied; at exactly 1000 it has aged out (`now - t < windowMs` is false), so the key is allowed again. The distractor encodes the off-by-one bug and would reject a correct limiter.',
    skills: ['testing', 'rate-limiting'],
  }),
  parsonsEx({
    slug: 'parsons-migrate-atomic', title: 'Migration and ledger in one transaction',
    prompt: 'Arrange the lines into `applyMigration(db, m)` (the caller has already skipped recorded ids): run the SQL and record the id in one transaction and return `true`, or roll back and rethrow.',
    lines: ['function applyMigration(db, m) {', "  db.exec('BEGIN');", '  try {', '    db.exec(m.sql);', "    db.prepare('INSERT INTO _migrations (id) VALUES (?)').run(m.id);", "    db.exec('COMMIT');", '    return true;', '  } catch (err) {', "    db.exec('ROLLBACK');", '    throw err;', '  }', '}'],
    hints: ['`BEGIN` comes before the `try`.', 'Run the SQL before recording it.'],
    explanation: 'Inside the transaction, the SQL runs before its ledger row, and the commit makes both visible together. Any failure rolls back both and rethrows the original error, so the connection is usable and the migration can be retried.',
    skills: ['schema-migrations', 'sql-transactions'],
  }),
  parsonsEx({
    slug: 'parsons-money-migration', title: 'REAL dollars to integer cents (SQL)',
    prompt: 'Arrange the SQL statements for migration `003-amount-cents`: add the new column, backfill it without losing a cent, and record the migration, all in one transaction. The old `amount` column stays for now.',
    lines: ['BEGIN;', 'ALTER TABLE invoices ADD COLUMN amount_cents INTEGER;', 'UPDATE invoices SET amount_cents = CAST(round(amount * 100) AS INTEGER);', "INSERT INTO _migrations (id) VALUES ('003-amount-cents');", 'COMMIT;'],
    distractors: ['UPDATE invoices SET amount_cents = CAST(amount * 100 AS INTEGER);'],
    hints: ['The column must exist before you fill it.', '`0.29 * 100` is `28.999999999999996`. What does a plain `CAST` do to that?'],
    explanation: 'The column is added, then backfilled, then recorded, inside one transaction. `round` before `CAST` turns 28.999... into 29; the distractor truncates and loses a cent. Keeping `amount` is the expand step; dropping it comes later, after every reader has moved.',
    skills: ['schema-migrations', 'data-integrity'],
  }),
  parsonsEx({
    slug: 'parsons-rebuild-sessions', title: 'Rebuild a table to add a foreign key (SQL)',
    prompt: 'Arrange the SQL statements that add a foreign key to `sessions` in SQLite. Orphan sessions (no matching user) are dropped, as the contract allows.',
    lines: ['BEGIN;', 'CREATE TABLE sessions_new (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);', 'INSERT INTO sessions_new SELECT s.id, s.user_id, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id;', 'DROP TABLE sessions;', 'ALTER TABLE sessions_new RENAME TO sessions;', 'COMMIT;'],
    distractors: ['ALTER TABLE sessions ADD FOREIGN KEY (user_id) REFERENCES users(id);'],
    hints: ['SQLite cannot add a constraint to an existing table.', 'Copy the rows before dropping the old table.'],
    explanation: 'SQLite has no `ALTER TABLE ... ADD FOREIGN KEY`, so the distractor fails. The rebuild creates the constrained table, copies only rows with a matching user (the `JOIN` drops orphans), drops the old table, and renames the new one. One transaction means a failure leaves the original table intact.',
    skills: ['schema-migrations'],
  }),
  parsonsEx({
    slug: 'parsons-scoped-lookup', title: 'Scope the lookup to the organization',
    prompt: 'Arrange the lines into the fixed handler from a review: load the invoice only if it belongs to the session\'s organization, and answer 404 for both missing and inaccessible invoices.',
    lines: ['async function getInvoice(req, res) {', '  const invoice = await repo.findOne({ id: req.params.id, orgId: req.user.orgId });', "  if (!invoice) return res.status(404).json({ error: 'not found' });", '  return res.json(invoice);', '}'],
    distractors: ['  const invoice = await repo.findById(req.params.id);'],
    hints: ['Where does the organization id come from: the request or the session?'],
    explanation: 'The query includes `req.user.orgId` from the verified session, so another organization\'s invoice simply is not found. Answering 404 for both cases avoids confirming that the id exists. The distractor proves existence, not permission.',
    skills: ['authorization'],
  }),
  parsonsEx({
    slug: 'parsons-verify-webhook', title: 'Verify a webhook signature',
    prompt: 'Arrange the lines into `verifyWebhook(rawBody, signature, secret)`: compute HMAC-SHA256 of the raw body as hex and compare it with the header value in constant time. Assume `createHmac` and `timingSafeEqual` come from `node:crypto`.',
    lines: ['function verifyWebhook(rawBody, signature, secret) {', "  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');", '  if (signature.length !== expected.length) return false;', '  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));', '}'],
    distractors: ["  const expected = createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex');"],
    hints: ['The provider signed the exact bytes it sent.', '`timingSafeEqual` throws when the lengths differ.'],
    explanation: 'The signature covers the raw bytes, so the HMAC must be computed over `rawBody`. Re-serialized JSON (the distractor) can differ in key order or whitespace. The length check prevents `timingSafeEqual` from throwing, and the constant-time compare avoids leaking how many characters matched.',
    skills: ['authentication'],
  }),
  parsonsEx({
    slug: 'parsons-retry-delay', title: 'Backoff with a limit',
    prompt: 'Arrange the lines into `retryDelay(attempt, baseMs, maxMs, random)`: return `null` after 5 attempts (send to the dead-letter queue); otherwise exponential backoff capped at `maxMs`, with jitter between half and the full delay. `random()` returns a number in [0, 1).',
    lines: ['function retryDelay(attempt, baseMs, maxMs, random) {', '  if (attempt >= 5) return null;', '  const exp = Math.min(maxMs, baseMs * 2 ** attempt);', '  return Math.floor(exp / 2 + random() * (exp / 2));', '}'],
    distractors: ['  const exp = 0;'],
    hints: ['Check the attempt limit first.', 'The delay doubles with every attempt, up to a cap.'],
    explanation: 'The attempt limit stops endless retries. The delay doubles each attempt and is capped, and the jitter spreads retries out so failed jobs do not all return at the same moment. The distractor is the retry storm from the incidents lesson: retry immediately, forever.',
    skills: ['reliability'],
  }),
  parsonsEx({
    slug: 'parsons-merge-outages', title: 'Merge overlapping outages',
    prompt: 'Arrange the lines into `mergeOutages(intervals)`: sort `[start, end]` pairs by start, then merge intervals that overlap or touch (`start <= last end`).',
    lines: ['function mergeOutages(intervals) {', '  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);', '  return sorted.reduce((out, [start, end]) => {', '    const last = out[out.length - 1];', '    if (last && start <= last[1]) last[1] = Math.max(last[1], end);', '    else out.push([start, end]);', '    return out;', '  }, []);', '}'],
    hints: ['Merging only works on sorted intervals.', 'The reducer must return the accumulator every time.'],
    explanation: 'Sorting a copy by start means any overlap is always with the last merged interval. Overlapping intervals extend that interval\'s end with `Math.max`, so a short alert inside a long one does not shrink it. New intervals are pushed as fresh arrays, so the input is never changed.',
    skills: ['observability'],
  }),
  parsonsEx({
    slug: 'parsons-availability', title: 'Availability of a dependency graph',
    prompt: 'Arrange the lines into `availability(node)`: a number is a component\'s availability; `{ serial: [...] }` needs all parts (multiply); `{ parallel: [...] }` needs any part (`1 - product of failures`). Nodes nest.',
    lines: ['function availability(node) {', "  if (typeof node === 'number') return node;", '  const parts = (node.serial ?? node.parallel).map(availability);', '  if (node.serial) return parts.reduce((p, a) => p * a, 1);', '  return 1 - parts.reduce((p, a) => p * (1 - a), 1);', '}'],
    distractors: ['  return parts.reduce((p, a) => p + a, 0) / parts.length;'],
    hints: ['The base case is a plain number.', 'Parallel parts fail only when all of them fail.'],
    explanation: 'Recursion handles nesting: each child is reduced to a number first. Serial parts multiply. Parallel parts fail together with probability equal to the product of their failure rates, so availability is one minus that. Averaging (the distractor) has no meaning for availability.',
    skills: ['reliability', 'recursion'],
  }),
  parsonsEx({
    slug: 'parsons-budget-remaining', title: 'Error budget remaining',
    prompt: 'Arrange the lines into `budgetReport(slo, total, bad)`: `allowed` is the number of bad requests the SLO permits, and `remaining` is the fraction of that budget still unspent (it may go negative).',
    lines: ['function budgetReport(slo, total, bad) {', '  const allowed = (1 - slo) * total;', '  const remaining = (allowed - bad) / allowed;', '  return { allowed, remaining };', '}'],
    distractors: ['  const allowed = slo * total;'],
    hints: ['The budget is what the SLO allows to fail.'],
    explanation: 'At 99.9% the allowed failures are 0.1% of all requests, so `allowed = (1 - slo) * total`. `remaining` depends on `allowed`, which fixes the order. The distractor computes the number of good requests instead of the budget.',
    skills: ['observability'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the single decision each blank represents. In this course those decisions are the ones that close or reopen tickets: \`>\` versus \`>=\`, \`round\` versus truncation, a reference versus a copy.

Type exactly what belongs in each blank. Extra spaces do not matter, and a trailing semicolon is ignored. Code blanks are case-sensitive; the vocabulary blanks at the end are not.

### Worked example

\`\`\`js
// revokedAt null or undefined means active; any number, including 0, means revoked
if (session.revokedAt ___ null) return { ok: false, reason: 'revoked' };
\`\`\`

Three candidates come to mind. \`!==\` would treat \`undefined\` as revoked, which breaks every session without the field. A truthiness check would treat 0 as active, which is ticket #245. Loose \`!=\` is true for every number and false for exactly \`null\` and \`undefined\`, so the answer is \`!=\`.

### Common mistakes

- Typing a whole line when the blank is one token.
- Choosing the operator you usually write instead of the one the comment's contract requires.
- Forgetting boundary values. Test each blank mentally with 0, an empty value, and the exact boundary.
`, [
  fillEx({
    slug: 'fill-presence-check', title: 'Presence, then type', difficulty: 1,
    prompt: 'Complete the checks so `{ done: false }` reopens a task, a missing `done` is ignored, and `{ done: "no" }` throws.',
    template: "if (patch.done !== ___) {\n  if (typeof patch.done !== '___') throw new Error('done must be boolean');\n  next.done = patch.done;\n}",
    blanks: [['undefined'], ['boolean']],
    hints: ['Presence means the field is not undefined.', 'typeof returns a type name as a string.'],
    explanation: 'Checking `!== undefined` treats `false` as supplied, which fixes the reopen bug. The type check then rejects strings, so only real booleans are applied.',
    skills: ['debugging', 'crud-validation'],
  }),
  fillEx({
    slug: 'fill-revoked-check', title: 'Revoked at timestamp 0',
    prompt: '`revokedAt` is `null` or `undefined` for an active session, and any number (including 0) for a revoked one. Complete the check.',
    template: "if (session.revokedAt ___ null) return { ok: false, reason: 'revoked' };",
    blanks: [['!=']],
    hints: ['You need an operator that treats null and undefined the same way.'],
    explanation: 'Loose `!=` is false only for `null` and `undefined`, so every number, 0 included, counts as revoked. `!==` would treat a missing field as revoked, and a truthiness check would let a 0 timestamp through.',
    skills: ['debugging', 'authentication'],
  }),
  fillEx({
    slug: 'fill-session-boundaries', title: 'Expiry and idle boundaries',
    prompt: 'A session is expired **at** `expiresAt` and idle **at** exactly `idleMs` after its last activity. Complete both comparisons.',
    template: "if (now ___ s.expiresAt) return { ok: false, reason: 'expired' };\nif (now - s.lastSeenAt ___ s.idleMs) return { ok: false, reason: 'idle' };",
    blanks: [['>='], ['>=']],
    hints: ['"At" the boundary means equal already counts.'],
    explanation: 'Both limits include the boundary instant, so both use `>=`. With `>`, the session would keep working for one extra millisecond at each boundary, which is one of the reports in ticket #245.',
    skills: ['debugging', 'authentication'],
  }),
  fillEx({
    slug: 'fill-last-dot', title: 'Extension after the last dot',
    prompt: 'Complete the extension so `"invoice.pdf.exe"` gives `"exe"` and `"Q3.PDF"` gives `"pdf"`.',
    template: "const ext = name.slice(name.___('.') + 1).___();",
    blanks: [['lastIndexOf'], ['toLowerCase']],
    hints: ['Which dot marks the real extension?', 'Normalize the case before comparing with the allowlist.'],
    explanation: '`lastIndexOf` finds the final dot, so double extensions cannot smuggle an executable past the check. Lowercasing makes `"PDF"` match the allowlist entry `"pdf"`.',
    skills: ['debugging', 'crud-validation'],
  }),
  fillEx({
    slug: 'fill-invoice-math', title: 'Tax after the discount',
    prompt: 'Complete the invoice math in integer cents: the discount comes off the subtotal, and tax is charged on what remains.',
    template: 'const discount = Math.___(subtotal * discountBps / 10000);\nconst tax = Math.round((subtotal ___ discount) * taxBps / 10000);\nconst total = subtotal - discount + tax;',
    blanks: [['round'], ['-']],
    hints: ['The result must be whole cents.', 'Tax is charged on the discounted amount.'],
    explanation: '`Math.round` keeps every amount in whole cents. Taxing `subtotal - discount` fixes ticket #231, where tax was charged on the full subtotal.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-reduce-initial', title: 'A safe subtotal',
    prompt: 'Complete the subtotal so an empty invoice gives 0 and a one-line invoice gives a number, not the line object.',
    template: 'const subtotal = lines.reduce((sum, l) => sum + l.unitCents * l.qty, ___);',
    blanks: [['0']],
    hints: ['Without a starting value, what does `reduce` return for a one-element array?'],
    explanation: 'With an initial value of 0, the callback runs for every line and an empty array returns 0. Without it, a one-line array returns the line object itself, which renders as "[object Object]", and an empty array throws.',
    skills: ['debugging', 'data-transformation'],
  }),
  fillEx({
    slug: 'fill-snapshot-test', title: 'Snapshot before the call',
    prompt: 'Complete the test so it fails when `sortIssues` mutates its input.',
    template: 'const issues = [{ id: 2 }, { id: 1 }];\nconst before = ___(issues);\nsortIssues(issues);\nassert.___(issues, before);',
    blanks: [['structuredClone'], ['deepEqual', 'deepStrictEqual']],
    hints: ['You need a deep copy, not a second reference.', 'Compare structure, not identity.'],
    explanation: '`structuredClone` makes an independent deep copy before the call, and `deepEqual` compares the contents afterwards. If `sortIssues` reorders the array in place, the comparison fails.',
    skills: ['testing', 'immutability'],
  }),
  fillEx({
    slug: 'fill-assert-throws', title: 'Assert the error path',
    prompt: 'Complete the assertion so the test fails if `applyPatch` accepts a non-boolean `done` instead of throwing.',
    template: "assert.___(() => applyPatch(task, { done: 'yes' }), Error);",
    blanks: [['throws']],
    hints: ['The function call is wrapped in an arrow so the assertion can run it.'],
    explanation: '`assert.throws` runs the function and fails unless it throws a matching error. Wrapping the call in an arrow is essential: calling `applyPatch` directly would throw before the assertion could catch it.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-separating-input', title: 'An input that separates the bug',
    prompt: '`roundCents` should round half up. A suspected bug uses `Math.floor`. Fill in the halfway input between 2 and 3 that the two versions disagree on.',
    template: 'assert.equal(roundCents(___), 3);',
    blanks: [['2.5']],
    hints: ['Floor and round agree on whole numbers and on values below the halfway point.'],
    explanation: 'At 2.5, half-up rounding gives 3 and `Math.floor` gives 2, so this assertion passes for the correct version and fails for the bug. An input like 2 or 2.2 would pass for both and prove nothing.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-limiter-boundary', title: 'The window boundary',
    prompt: 'A hit at `t` counts while `now - t < windowMs`. With `windowMs: 1000` and one allowed hit at time 0, fill in the earliest time the key is allowed again.',
    template: "const limiter = createLimiter({ max: 1, windowMs: 1000 });\nassert.equal(limiter.hit('k', 0), true);\nassert.equal(limiter.hit('k', ___), true);",
    blanks: [['1000']],
    hints: ['At what `now` does `now - 0 < 1000` first become false?'],
    explanation: 'At 1000, `1000 - 0 < 1000` is false, so the first hit no longer counts and the key is allowed. This exact value catches the `<=` bug, which would still deny the hit.',
    skills: ['testing', 'rate-limiting'],
  }),
  fillEx({
    slug: 'fill-money-backfill', title: 'Backfill integer cents (SQL)',
    prompt: 'Complete the migration SQL so `0.29` becomes `29` cents, not `28`.',
    template: 'ALTER TABLE invoices ADD ___ amount_cents INTEGER;\nUPDATE invoices SET amount_cents = CAST(___(amount * 100) AS INTEGER);',
    blanks: [['COLUMN', 'column'], ['round', 'ROUND']],
    hints: ['`0.29 * 100` is `28.999999999999996`.'],
    explanation: '`ADD COLUMN` creates the new integer column. Rounding before the cast turns 28.999... into 29; a plain `CAST` truncates toward zero and silently loses a cent.',
    skills: ['schema-migrations', 'data-integrity'],
  }),
  fillEx({
    slug: 'fill-batch-select', title: 'Next batch after the checkpoint (SQL)',
    prompt: 'Complete the batch query so a resumed backfill continues right after the checkpoint id, in a stable order.',
    template: 'SELECT id FROM docs\nWHERE id ___ ?\nORDER BY ___\nLIMIT ?',
    blanks: [['>'], ['id']],
    hints: ['The checkpoint id was already processed.', 'The order must match the checkpoint column.'],
    explanation: 'Strictly greater than skips the row the checkpoint already covers. Ordering by `id` makes batches contiguous, so the largest id in a batch is a correct checkpoint for the next run.',
    skills: ['schema-migrations'],
  }),
  fillEx({
    slug: 'fill-hmac', title: 'Sign the raw bytes',
    prompt: 'Complete the webhook check: the HMAC covers the raw request body, and the comparison must not leak timing.',
    template: "const expected = createHmac('sha256', secret).update(___).digest('hex');\nconst ok = signature.length === expected.length && ___(Buffer.from(signature), Buffer.from(expected));",
    blanks: [['rawBody'], ['timingSafeEqual', 'crypto.timingSafeEqual']],
    hints: ['Use the bytes the provider actually sent.', 'node:crypto has a constant-time comparison.'],
    explanation: 'Signing the raw body matches what the provider signed; parsed and re-serialized JSON can differ. `timingSafeEqual` compares in constant time, and the length check comes first because it throws on unequal lengths.',
    skills: ['authentication'],
  }),
  fillEx({
    slug: 'fill-backoff', title: 'Capped exponential backoff',
    prompt: 'Complete the delay: it doubles with each attempt but never exceeds `maxMs`.',
    template: 'const delay = Math.___(maxMs, baseMs * 2 ___ attempt);',
    blanks: [['min'], ['**']],
    hints: ['The cap keeps the smaller of two values.', 'JavaScript has an exponent operator.'],
    explanation: '`2 ** attempt` doubles the delay with each attempt, and `Math.min` caps it. Add jitter on top so retries from many jobs do not line up.',
    skills: ['reliability'],
  }),
  fillEx({
    slug: 'fill-error-budget', title: 'Error budget in minutes',
    prompt: 'Complete the formula so a 99.9% SLO over 30 days gives 43.2 minutes.',
    template: 'const budgetMinutes = (___ - slo) * days * 24 * ___;',
    blanks: [['1'], ['60']],
    hints: ['The budget is the fraction allowed to fail.', 'Convert hours to minutes.'],
    explanation: '`1 - 0.999` is 0.001 of the window, and 30 days is 43,200 minutes, so the budget is 43.2 minutes.',
    skills: ['observability'],
  }),
  fillEx({
    slug: 'fill-capacity', title: 'Instances for peak load',
    prompt: 'Complete the capacity formula: serve the peak plus headroom, rounding **up** to whole instances, then add spares for N+1.',
    template: 'const needed = Math.___(peakQps * (100 + headroomPct) / 100 / perInstanceQps) ___ spares;',
    blanks: [['ceil'], ['+']],
    hints: ['14.6 instances means you need 15.', 'Spares come on top of what the load needs.'],
    explanation: 'Rounding up guarantees enough capacity; rounding down would leave the fleet slightly overloaded at peak. Spares are added afterwards so losing one instance does not push the rest past their limit.',
    skills: ['capacity-estimation'],
  }),
  fillEx({
    slug: 'fill-vocab-debugging', title: 'Debugging vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Turning a bug report into a small, runnable case is called a ___. A test added so a fixed bug cannot quietly return is a ___ test. The || bug treats a supplied false as missing because it confuses presence with ___.',
    blanks: [['reproduction', 'repro'], ['regression'], ['truthiness']],
    hints: ['These terms come from the debugging lesson.'],
    explanation: 'A reproduction records data, request, observed result, and expected result. A regression test locks the fix in. Truthiness is the trap behind the reopen, zero-stock, and revoked-at-0 tickets.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-vocab-migrations', title: 'Migration vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'The _migrations table that records completed migrations is the ___. Filling a new column from existing data is called a ___. A large backfill that saves the last processed id so it can resume uses a ___.',
    blanks: [['ledger'], ['backfill'], ['checkpoint']],
    hints: ['These terms come from the migrations lesson.'],
    explanation: 'The ledger and the schema must change together. A backfill populates new columns, and a checkpoint makes a batched backfill resumable after a failure.',
    skills: ['schema-migrations'],
  }),
  fillEx({
    slug: 'fill-vocab-incidents', title: 'Incident vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'An ordered list of observations with times is the incident ___. An explanation that still needs a query or experiment to confirm is a ___. An action that reduces harm before the root cause is known is a ___.',
    blanks: [['timeline'], ['hypothesis'], ['mitigation']],
    hints: ['These terms come from the incidents lesson.'],
    explanation: 'The timeline holds facts, hypotheses explain them and need checks, and a mitigation restores service while the investigation continues.',
    skills: ['observability'],
  }),
  fillEx({
    slug: 'fill-vocab-slo', title: 'SLO vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A measured ratio such as good requests over all requests is a service level ___. The target for that ratio over a window is the service level ___. How fast the allowed failures are being spent is the burn ___.',
    blanks: [['indicator', 'sli'], ['objective', 'slo'], ['rate']],
    hints: ['These terms come from the systems view lesson.'],
    explanation: 'The SLI is what you measure, the SLO is the target for it, and the burn rate compares the current failure rate with what the budget allows.',
    skills: ['observability'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom, written the way a ticket or an incident note would describe it: what someone did, what happened, and what should have happened. Read the code, trace the example through it, and click the line that **causes** the failure. Some snippets have two faulty lines; the prompt says so.

This is the core move of the debugging lesson, practiced fast. It also covers the other workflows: a test suite that lets a bug through is itself buggy, a migration that loses a cent has a faulty line, and an incident often comes down to two lines in the wrong order.

### Worked example

\`\`\`js
function updateInventory(item, patch) {
  const next = { ...item };
  if (patch.stock) next.stock = patch.stock;
  return next;
}
\`\`\`

Ticket: "Setting stock to 0 does nothing." Trace \`updateInventory({ stock: 5 }, { stock: 0 })\`. Line 2 copies the item. On line 3, \`patch.stock\` is 0, which is falsy, so the assignment is skipped and the result still says 5. The bug is line 3: it should check presence (\`patch.stock !== undefined\`) and validate the value.

### Common mistakes

- Clicking where the wrong value **shows up** instead of where it is **created**.
- In a test suite, blaming the implementation. When a suite passes a broken candidate, the bug is in the assertion.
- In two-line bugs, picking only one of the lines that must change.
`, [
  spotEx({
    slug: 'spot-done-or', title: 'Reopening silently fails', difficulty: 1,
    prompt: 'Ticket #184: `PATCH { done: false }` on a completed task returns the task still marked `done: true`. Click the buggy line.',
    code: code`
      function applyPatch(task, patch) {
        const title = patch.title === undefined ? task.title : patch.title.trim();
        const done = patch.done || task.done;
        return { ...task, title, done };
      }`,
    bugLines: [3],
    hints: ['What is `false || true`?'],
    explanation: 'Line 3 uses `||`, which treats the supplied `false` as missing and falls back to the old `true`. Line 2 shows the right pattern: check `=== undefined` for presence, then use the actual value.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-stock-truthy', title: 'Zero stock ignored', difficulty: 1,
    prompt: 'Ticket #207: `updateInventory({ sku: "A1", stock: 5 }, { stock: 0 })` returns stock 5. Click the buggy line.',
    code: code`
      function updateInventory(item, patch) {
        const next = { ...item };
        if (patch.stock) {
          if (!Number.isSafeInteger(patch.stock) || patch.stock < 0) throw new Error('bad stock');
          next.stock = patch.stock;
        }
        return next;
      }`,
    bugLines: [3],
    hints: ['Is 0 truthy?'],
    explanation: 'Line 3 skips the whole block when `patch.stock` is 0, because 0 is falsy. Checking `patch.stock !== undefined` lets 0 through to the validation on line 4, which correctly accepts it.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-tax-base', title: 'Discounted invoices over-taxed',
    prompt: 'Ticket #231: subtotal 10000 cents, discount 10% (1000 bps), tax 8% (800 bps). Expected tax is 720; the invoice charges 800. Click the buggy line.',
    code: code`
      function totals(subtotal, rates) {
        const discount = Math.round(subtotal * rates.discountBps / 10000);
        const tax = Math.round(subtotal * rates.taxBps / 10000);
        const total = subtotal - discount + tax;
        return { subtotal, discount, tax, total };
      }`,
    bugLines: [3],
    hints: ['Which amount should tax be charged on?'],
    explanation: 'Line 3 taxes the full subtotal. Tax belongs on the discounted amount: `Math.round((subtotal - discount) * rates.taxBps / 10000)`, which is 9000 x 8% = 720. Line 4 is correct once the tax is right.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-reduce-no-initial', title: '"[object Object]" subtotal',
    prompt: 'Ticket #231, second report: a one-line invoice shows its subtotal as `"[object Object]"`, and an empty invoice throws `Reduce of empty array with no initial value`. Click the buggy line.',
    code: code`
      function subtotalOf(lines) {
        const subtotal = lines.reduce((sum, l) => sum + l.unitCents * l.qty);
        return subtotal;
      }`,
    bugLines: [2],
    hints: ['What does `reduce` return for a one-element array when no initial value is given?'],
    explanation: 'Without an initial value, `reduce` uses the first element as the accumulator. With one line, the callback never runs and the line object itself is returned; with none, it throws. Passing `0` as the second argument on line 2 fixes both.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-revoked-zero', title: 'Revoked session still works',
    prompt: 'Ticket #245: a session with `revokedAt: 0` (a test fixture) still authenticates. Click the buggy line.',
    code: code`
      function checkSession(s, now) {
        if (s.revokedAt) return { ok: false, reason: 'revoked' };
        if (now >= s.expiresAt) return { ok: false, reason: 'expired' };
        return { ok: true, session: { ...s, lastSeenAt: now } };
      }`,
    bugLines: [2],
    hints: ['Is 0 truthy?'],
    explanation: 'Line 2 treats the timestamp 0 as "not revoked" because 0 is falsy. `s.revokedAt != null` treats every number as revoked and still accepts `null` and `undefined` as active.',
    skills: ['debugging', 'authentication'],
  }),
  spotEx({
    slug: 'spot-session-boundaries', title: 'One extra millisecond, twice',
    prompt: 'Ticket #245: a session still works at exactly `expiresAt`, and an idle session still works at exactly `idleMs` after its last activity. Both should fail at those instants. Click the two buggy lines.',
    code: code`
      function checkSession(s, now) {
        if (s.revokedAt != null) return { ok: false, reason: 'revoked' };
        if (now > s.expiresAt) return { ok: false, reason: 'expired' };
        if (now - s.lastSeenAt > s.idleMs) return { ok: false, reason: 'idle' };
        return { ok: true, session: { ...s, lastSeenAt: now } };
      }`,
    bugLines: [3, 4],
    hints: ['Test each comparison with the exact boundary value.'],
    explanation: 'Both comparisons use `>`, so the boundary instant still passes. The contract says expired at `expiresAt` and idle at `idleMs`, so lines 3 and 4 need `>=`. An injected clock is what lets a test hit those exact instants.',
    skills: ['debugging', 'authentication'],
  }),
  spotEx({
    slug: 'spot-session-extends', title: 'Sessions never end',
    prompt: 'Ticket #245, third report: an active user\'s session never expires, because every request pushes the absolute expiry forward. Click the buggy line.',
    code: code`
      function touch(s, now) {
        if (now >= s.expiresAt) return { ok: false, reason: 'expired' };
        const next = { ...s, lastSeenAt: now, expiresAt: now + s.idleMs };
        return { ok: true, session: next };
      }`,
    bugLines: [3],
    hints: ['Which field should a request update, and which should never change?'],
    explanation: 'Line 3 resets `expiresAt` on every request, turning an absolute limit into a sliding one. Only `lastSeenAt` should move; `expiresAt` must stay fixed so sessions end even for active users.',
    skills: ['debugging', 'authentication'],
  }),
  spotEx({
    slug: 'spot-first-dot', title: '"invoice.pdf.exe" accepted',
    prompt: 'Ticket #262: an attachment named `invoice.pdf.exe` passed the check as a PDF. Click the buggy line.',
    code: code`
      const ALLOWED = { png: 'image/png', jpg: 'image/jpeg', pdf: 'application/pdf' };
      function checkName(name) {
        const ext = name.split('.')[1].toLowerCase();
        if (!ALLOWED[ext]) throw new Error('type not allowed');
        return { name, ext, mime: ALLOWED[ext] };
      }`,
    bugLines: [3],
    hints: ['Which part of `"invoice.pdf.exe".split(".")` is index 1?'],
    explanation: 'Line 3 takes the text after the **first** dot, `"pdf"`, so the real extension `"exe"` is never checked. Use the text after the last dot: `name.slice(name.lastIndexOf(".") + 1)`.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-dedupe-text', title: 'A second comment disappears',
    prompt: 'Ticket #279: two different events, `{ id: "e1", text: "New comment" }` and `{ id: "e2", text: "New comment" }` from another thread, appear as one entry in the digest. Click the buggy line.',
    code: code`
      function dedupe(events) {
        const seen = new Set();
        return events.filter((e) => {
          if (seen.has(e.text)) return false;
          seen.add(e.text);
          return true;
        });
      }`,
    bugLines: [4, 5],
    hints: ['What identifies a notification?', 'Both the check and the record use the same wrong key.'],
    explanation: 'Lines 4 and 5 dedupe by text, so different notifications with the same wording collapse. At-least-once delivery repeats the same **id**, so both lines should use `e.id`.',
    skills: ['debugging', 'idempotency'],
  }),
  spotEx({
    slug: 'spot-test-length-only', title: 'Suite passes a zero-based paginator',
    prompt: 'A broken `paginate` treats `page` as zero-based, so page 1 returns ids 3 and 4. Your suite still passes it. Click the line in the suite that lets the bug through.',
    code: code`
      export function verify(paginate) {
        const rows = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];
        const page = paginate(rows, 1, 2);
        assert.equal(page.length, 2);
        assert.deepEqual(paginate(rows, 3, 2), []);
      }`,
    bugLines: [4],
    hints: ['A zero-based page 1 also returns two rows. Which two?'],
    explanation: 'Line 4 checks only the length, and the zero-based bug also returns two rows for page 1 (ids 3 and 4). Asserting the contents, `assert.deepEqual(page, [{ id: 1 }, { id: 2 }])`, separates the correct contract from the bug.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-test-swallows', title: 'Suite never fails',
    prompt: 'Your suite reports success for every candidate, including an identity function that does not clamp at all. Click the buggy line.',
    code: code`
      export function verify(clamp) {
        try {
          assert.equal(clamp(0), 1);
          assert.equal(clamp(101), 100);
        } catch (err) {
          console.log('clamp failed:', err.message);
        }
      }`,
    bugLines: [6],
    hints: ['What happens to an assertion failure inside this `try`?'],
    explanation: 'The assertions do fail for the identity function, but line 6 catches the failure, logs it, and lets `verify` return normally. A test must let assertion failures propagate: rethrow on line 6, or remove the `try`/`catch` entirely.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-test-reference-snapshot', title: 'Mutation goes unnoticed',
    prompt: 'A broken `sortTasks` sorts its input array in place. Your immutability test still passes. Click the buggy line.',
    code: code`
      export function verify(sortTasks) {
        const tasks = [{ id: 2 }, { id: 1 }];
        const before = tasks;
        const sorted = sortTasks(tasks);
        assert.deepEqual(sorted, [{ id: 1 }, { id: 2 }]);
        assert.deepEqual(tasks, before);
      }`,
    bugLines: [3],
    hints: ['Are `tasks` and `before` two arrays or one?'],
    explanation: 'Line 3 copies the reference, so `before` is the same array as `tasks` and changes with it; line 6 compares the array with itself. A deep copy taken before the call, `structuredClone(tasks)`, makes the check meaningful.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-migration-no-rollback', title: 'Every migration after a failure breaks',
    prompt: 'A migration with a syntax error fails, as expected. But every later call on the same connection throws `cannot start a transaction within a transaction`, and the original error was never reported. Click the buggy line.',
    code: code`
      function migrate(db, m) {
        db.exec('BEGIN');
        try {
          db.exec(m.sql);
          db.prepare('INSERT INTO _migrations (id) VALUES (?)').run(m.id);
          db.exec('COMMIT');
          return true;
        } catch (err) {
          return false;
        }
      }`,
    bugLines: [9],
    hints: ['After the error, is the transaction still open? Did anyone see the error?'],
    explanation: 'Line 9 leaves the transaction open and swallows the original exception. It should run `db.exec("ROLLBACK")` and then `throw err`, so the connection is clean and the caller learns what failed.',
    skills: ['debugging', 'schema-migrations'],
  }),
  spotEx({
    slug: 'spot-migration-deletes', title: 'Customers vanished after a migration',
    prompt: 'After migration `002-normalized-email` ran, support reports that two customer accounts no longer exist. Their emails differed only in case. Click the buggy line.',
    code: code`
      db.exec('BEGIN');
      db.exec('ALTER TABLE users ADD COLUMN email_normalized TEXT');
      db.exec('UPDATE users SET email_normalized = lower(trim(email))');
      db.exec('DELETE FROM users WHERE id NOT IN (SELECT MIN(id) FROM users GROUP BY email_normalized)');
      db.exec('CREATE UNIQUE INDEX users_email_normalized_unique ON users(email_normalized)');
      db.prepare('INSERT INTO _migrations (id) VALUES (?)').run('002-normalized-email');
      db.exec('COMMIT');`,
    bugLines: [4],
    hints: ['Which statement removes rows instead of changing schema?'],
    explanation: 'Line 4 silently deletes customers to make the unique index succeed. The migration should check for duplicate normalized emails first and abort with an error that lists them, leaving cleanup to a deliberate process.',
    skills: ['debugging', 'data-integrity'],
  }),
  spotEx({
    slug: 'spot-cast-truncates', title: 'Missing cents',
    prompt: 'After the money migration, an invoice for `0.29` has `amount_cents = 28`, and finance reports totals one cent short on many invoices. Click the buggy line.',
    code: code`
      db.exec('BEGIN');
      db.exec('ALTER TABLE invoices ADD COLUMN amount_cents INTEGER');
      db.exec('UPDATE invoices SET amount_cents = CAST(amount * 100 AS INTEGER)');
      db.prepare('INSERT INTO _migrations (id) VALUES (?)').run('003-amount-cents');
      db.exec('COMMIT');`,
    bugLines: [3],
    hints: ['`0.29 * 100` is `28.999999999999996`. What does `CAST ... AS INTEGER` do with the fraction?'],
    explanation: 'Line 3 truncates toward zero, so a value a hair below 29 becomes 28. Rounding first, `CAST(round(amount * 100) AS INTEGER)`, gives the intended whole cents.',
    skills: ['debugging', 'data-integrity'],
  }),
  spotEx({
    slug: 'spot-backfill-restarts', title: 'Backfill starts over after a crash',
    prompt: 'A batched search backfill fails at batch 40 of 50. After the fix, the retry reprocesses batches 1 to 39 before continuing, even though each batch saved its checkpoint. Click the buggy line.',
    code: code`
      function backfillSearch(db, batchSize) {
        let lastId = 0;
        let updated = 0;
        for (;;) {
          const ids = nextIds.all(lastId, batchSize).map((r) => r.id);
          if (ids.length === 0) return updated;
          runBatch(db, ids);
          lastId = ids[ids.length - 1];
          updated += ids.length;
        }
      }`,
    bugLines: [2],
    hints: ['Where should the starting point come from on a retry?'],
    explanation: 'Line 2 always starts from 0 and never reads the saved checkpoint, so a retry repeats every committed batch. It should load `last_id` from the checkpoint table (0 only when none exists).',
    skills: ['debugging', 'schema-migrations'],
  }),
  spotEx({
    slug: 'spot-idor', title: 'Another organization\'s invoice',
    prompt: 'Review finding: a member of org B requests `GET /invoices/17`, an invoice that belongs to org A, and receives it. Authentication middleware has already set `req.user = { id, orgId }`. Click the buggy line.',
    code: code`
      async function getInvoice(req, res) {
        const invoice = await repo.findById(req.params.id);
        if (!invoice) return res.status(404).json({ error: 'not found' });
        return res.json(invoice);
      }`,
    bugLines: [2],
    hints: ['Does the lookup consider who is asking?'],
    explanation: 'Line 2 loads the invoice by id alone, which proves existence but not permission. Scoping it with `req.user.orgId` makes another organization\'s invoice return 404. The review should also request a cross-organization regression test.',
    skills: ['debugging', 'authorization'],
  }),
  spotEx({
    slug: 'spot-webhook-reserialized', title: 'Valid webhooks rejected',
    prompt: 'Payment webhooks that the provider signed correctly fail verification about half the time, depending on key order and whitespace in the payload. Click the buggy line.',
    code: code`
      function handleWebhook(req, secret) {
        const body = JSON.parse(req.rawBody);
        const expected = createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex');
        if (!safeEqual(expected, req.headers['provider-signature'])) return 401;
        return processEvent(body);
      }`,
    bugLines: [3],
    hints: ['Did the provider sign the parsed object or the bytes it sent?'],
    explanation: 'Line 3 signs a re-serialized copy of the payload, which can differ from the original bytes in key order and spacing. The HMAC must be computed over `req.rawBody`, exactly as received.',
    skills: ['debugging', 'authentication'],
  }),
  spotEx({
    slug: 'spot-cache-before-commit', title: 'Stock counts drift from the database',
    prompt: 'Incident: product pages show stock that disagrees with the database for up to 10 minutes after an order. A read that ran during the order transaction re-cached the old count. Click the two buggy lines.',
    code: code`
      function placeOrder(db, cache, id, qty) {
        db.exec('BEGIN');
        db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?').run(qty, id, qty);
        cache.delete('stock:' + id);
        db.prepare('INSERT INTO order_lines (product_id, qty) VALUES (?, ?)').run(id, qty);
        db.exec('COMMIT');
      }`,
    bugLines: [4, 6],
    hints: ['Before `COMMIT`, can other connections see the new stock?', 'Invalidation should happen after the change is visible.'],
    explanation: 'Line 4 invalidates the cache before line 6 commits. A concurrent read misses, loads the old committed stock, and caches it for the full TTL. Swapping them, so the delete runs after the commit, closes the window.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-sum-overlaps', title: 'Postmortem overstates downtime',
    prompt: 'Two monitors alerted for minutes `[100, 120]` and `[110, 135]`. The postmortem says 45 minutes of downtime; the real outage was 35 minutes. Click the buggy line.',
    code: code`
      function downtimeMinutes(alerts) {
        let total = 0;
        for (const [start, end] of alerts) {
          total += end - start;
        }
        return total;
      }`,
    bugLines: [4],
    hints: ['Minutes 110 to 120 are counted how many times?'],
    explanation: 'Line 4 adds each alert separately, so the overlapping 10 minutes are counted twice. Merge overlapping intervals first (`[100, 135]`), then sum the merged list.',
    skills: ['debugging', 'observability'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a code pattern and the bug it causes, a suspected defect and the test input that exposes it, an incident and its likely mechanism. Engineering judgment is largely pattern recognition, and putting similar-looking cases side by side trains you to tell them apart.

### Worked example

Match each defect with the input that exposes it: *zero-based paging* goes with **"page 1 must return the first rows"**, *a hit exactly \`windowMs\` old still counted* goes with **"a hit at exactly t + windowMs"**, and *input mutation* goes with **"compare the input with a snapshot"**.

Place the pairs you are sure of first. For the rest, ask what each right-hand item would actually reveal if it failed.

### Common mistakes

- Guessing early. Place the certain pairs first, then reason about what is left.
- Matching on a shared word instead of the mechanism. "Cache" appears in several incidents with different causes.
- Not reading the whole right-hand column before starting.
`, [
  matchEx({
    slug: 'match-repro-parts', title: 'Parts of a ticket workflow', difficulty: 1,
    prompt: 'Match each part of a debugging workflow with an example from ticket #207 ("stock=0 does nothing").',
    pairs: [['initial data', 'Item A1 has stock 5'], ['request', 'PATCH with { stock: 0 }'], ['observed result', 'Stock is still 5'], ['expected result', 'Stock is 0'], ['regression test', 'Assert that a stock of 0 is saved and other fields are untouched']],
    explanation: 'The first four parts form the reproduction, written before any edit. The regression test turns the reproduction into a permanent check, including nearby cases so the fix cannot quietly break them.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-bug-patterns', title: 'Code pattern to failure', difficulty: 2,
    prompt: 'Match each code pattern with the failure it causes.',
    pairs: [['`patch.done || task.done`', 'A supplied false is ignored'], ['`if (s.revokedAt)`', 'A revocation at timestamp 0 is ignored'], ["`name.split('.')[1]`", 'A double extension hides the real type'], ['`events.sort(byTime)`', "The caller's log is reordered"], ['`lines.reduce(add)` with no initial value', 'A one-item list returns the item itself'], ['`now > s.expiresAt`', 'The session works at its expiry instant']],
    hints: ['Three of these are truthiness or boundary mistakes.'],
    explanation: 'Each pattern reappears across tickets: truthiness checks drop `false` and `0`, first-dot parsing trusts the wrong extension, in-place sorting mutates input, a missing `reduce` seed breaks small inputs, and `>` instead of `>=` lets a boundary slip.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-defect-inputs', title: 'Defect to separating test', difficulty: 2,
    prompt: 'Match each suspected defect with the test that exposes it.',
    pairs: [['zero-based paging', 'Page 1 must return the first rows'], ['lost last item', 'A partial final page keeps its last row'], ['input mutation', 'Compare the input with a deep snapshot'], ['case-sensitive search', 'Query "API" must match the title "api docs"'], ['window boundary off by one', 'A hit exactly windowMs later is allowed'], ['rounding down instead of half up', 'An exact half rounds up']],
    explanation: 'A useful test chooses an input where the correct contract and the defect disagree. Each row names one plausible bug and the smallest example that makes it fail.',
    skills: ['testing'],
  }),
  matchEx({
    slug: 'match-test-smells', title: 'Test-suite smells',
    prompt: 'Match each test-suite smell with its consequence.',
    pairs: [['asserting only the length', 'Wrong elements still pass'], ['catching your own assertion errors', 'Every candidate passes'], ['a suite that always throws', 'Correct implementations fail too'], ['checking the function source text', 'A harmless refactor breaks the test'], ['`const before = input` as a snapshot', 'Mutation is never detected']],
    explanation: 'A strong suite accepts every correct implementation and rejects each defective one. Each smell breaks one side of that: it either lets bugs through or rejects good code, or it tests implementation details instead of behavior.',
    skills: ['testing'],
  }),
  matchEx({
    slug: 'match-migration-tools', title: 'Migration technique to problem', difficulty: 2,
    prompt: 'Match each migration technique with the problem it solves.',
    pairs: [['SQL and ledger in one transaction', 'A crash cannot leave a half-applied migration'], ['precondition query that aborts', 'Conflicting data is reported, not deleted'], ['batches with a checkpoint', 'A huge backfill resumes after a failure'], ['table rebuild', 'SQLite needs a new foreign key'], ['keep the old column for now', 'Old readers keep working during the move'], ['round before CAST', 'Money conversion keeps every cent']],
    explanation: 'Each technique comes from one of the migration exercises. Atomic ledgers, loud preconditions, checkpoints, rebuilds, expand/contract, and careful money conversion together keep a database recoverable.',
    skills: ['schema-migrations'],
  }),
  matchEx({
    slug: 'match-review-severity', title: 'Finding to severity', difficulty: 2,
    prompt: 'Match each review finding with how it should be classified.',
    pairs: [['Org B can read org A invoices', 'Blocker: security'], ['Two concurrent orders can oversell the last unit', 'Blocker: data integrity'], ['The fix has no regression test', 'Request changes before merge'], ['A variable could have a clearer name', 'Optional suggestion'], ['A comment asks a question about intent', 'Discussion, not a defect']],
    hints: ['Rank by user impact.'],
    explanation: 'Security and data-loss defects block a merge on their own. A missing regression test is a required change because it is the evidence the fix works. Naming and questions are useful but should be labeled so they do not hide the blockers.',
    skills: ['code-reading'],
  }),
  matchEx({
    slug: 'match-review-risks', title: 'Change type to the check a reviewer adds', difficulty: 2,
    prompt: 'Match each kind of change with the risk a reviewer should check first.',
    pairs: [['payment webhook handler', 'Signature over the raw body and duplicate delivery'], ['refresh-token rotation', 'Reuse of an old token revokes the whole family'], ['search endpoint', 'Bound parameters and organization scope'], ['upload handler', 'Server-side type check, not client metadata'], ['rewards redemption with client retries', 'Idempotency key bound to user and payload']],
    explanation: 'Each review in the course had a characteristic risk. Webhooks need authenticity and dedupe, rotation needs reuse detection, search needs injection defense and tenant scoping, uploads must not trust the client, and retried side effects need idempotency.',
    skills: ['code-reading', 'authorization'],
  }),
  matchEx({
    slug: 'match-incident-sections', title: 'Sections of an incident write-up',
    prompt: 'Match each section of an incident response with what it contains.',
    pairs: [['impact', 'Who and what was affected, and for how long'], ['timeline', 'Timed observations, facts only'], ['mitigation', 'The action that reduced harm first'], ['data repair', 'Fixing records the incident corrupted'], ['recovery criteria', 'Measurable signals that service is healthy'], ['prevention', 'Changes so this failure cannot recur silently']],
    explanation: 'A complete investigation separates what happened (impact, timeline) from what was done (mitigation, repair) and from what changes next (prevention). Recovery criteria such as error rate or queue age make "it is fixed" checkable.',
    skills: ['observability'],
  }),
  matchEx({
    slug: 'match-incident-mechanisms', title: 'Symptom to mechanism', difficulty: 2,
    prompt: 'Match each incident symptom from the course with its mechanism.',
    pairs: [['Half the users are logged out after a key rotation', 'Instances disagree on the verification keys'], ['The SMS provider is flooded and users get duplicates', 'Immediate retries with no limit or backoff'], ['The whole API slows down after a search release', 'Slow queries exhaust the connection pool'], ['Product pages show stale stock after orders', 'Cache invalidated before the commit'], ['A revoked admin keeps access on one instance', 'A missed invalidation message on that instance']],
    hints: ['Look for the shared resource or the timing gap in each case.'],
    explanation: 'Each incident had one mechanism behind a confusing symptom. Naming the mechanism points to the check that confirms it: instance configuration, retry settings, pool metrics, operation order, or per-instance cache state.',
    skills: ['observability', 'reliability'],
  }),
  matchEx({
    slug: 'match-slo-terms', title: 'Service level vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [['SLI', 'The measured ratio of good events'], ['SLO', 'The internal target for that ratio over a window'], ['SLA', 'A contract with customers, with consequences'], ['error budget', 'The failure the target still allows'], ['burn rate', 'How fast that allowance is being spent']],
    explanation: 'You measure an SLI, set an SLO for it, and may promise a looser SLA externally. The error budget is `1 - SLO` of the window, and the burn rate compares current failures with that allowance.',
    skills: ['observability'],
  }),
  matchEx({
    slug: 'match-availability-numbers', title: 'Reliability arithmetic', difficulty: 2,
    prompt: 'Match each scenario with its result.',
    pairs: [['99.9% over 30 days', '43.2 minutes of budget'], ['99.99% over 30 days', '4.32 minutes of budget'], ['API 99.9% and DB 99.9%, both required', 'About 99.8% available'], ['Two 99% replicas, either is enough', '99.99% available'], ['Burn rate 10 against a 30-day budget', 'Budget gone in 3 days']],
    hints: ['Series multiplies availabilities; parallel multiplies failure rates.'],
    explanation: 'Each extra nine divides the budget by ten. Required dependencies multiply (0.999 x 0.999 is about 0.998), redundant ones fail only together (1 - 0.01 x 0.01). A burn rate of 10 spends 30 days of budget in 3.',
    skills: ['reliability', 'capacity-estimation'],
  }),
  matchEx({
    slug: 'match-project-evidence', title: 'Project claim to evidence', difficulty: 2,
    prompt: 'Match each project claim with the evidence that actually supports it.',
    pairs: [['Blank titles show a field error', 'A labelled form showing the error message'], ['Org B cannot read org A issues', 'A real request as org B returns 404'], ['Orders are atomic', 'A forced mid-order failure leaves no partial rows'], ['The list query got faster', 'Before and after query plans on a seeded dataset'], ['Backups work', 'A restore that was actually performed and checked']],
    explanation: 'Evidence is something that would have come out differently if the claim were false. Plans, mocked tests, and happy-path screenshots do not meet that bar; real requests, injected failures, query plans, and tested restores do.',
    skills: ['testing'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active. At each checkpoint, **predict the next step before you reveal it**.

The examples here follow the course's workflows from start to finish: closing a debugging ticket, choosing assertions that catch defects, making a migration recoverable, writing a review comment, reasoning about a race, investigating an incident, and doing the SLO and capacity arithmetic for a postmortem or design review.

### Worked example

How to work each one:

1. Read the goal and the step.
2. Answer the checkpoint: what should the next step show? Use the concrete numbers or inputs given.
3. Lock in your answer, then compare it with the next step. If you were wrong, find the sentence that explains why before you continue.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you will not learn much from the example.
- Reading the final answer first. The steps teach the decisions; the answer only records them.
- Treating judgment steps (review, incident) as opinion. Each checkpoint has a reason grounded in evidence.
`, [
  stepsEx({
    slug: 'worked-reopen-ticket', title: 'Closing ticket #184 properly', difficulty: 1,
    prompt: 'Goal: fix "a completed task stays completed after `PATCH { done: false }`" and prove the fix, using `next = { ...task, done: patch.done || task.done }` as the starting code.',
    steps: [
      { text: 'Write the reproduction first. Initial data: `{ id: 1, title: "Ship", done: true }`. Request: `{ done: false }`. Observed: `done: true`. Expected: `done: false`.',
        question: 'What does `false || true` evaluate to?', options: ['`false`', '`true`'], answer: 1 },
      { text: '`||` falls back on any falsy value, so the supplied `false` is replaced by the old `true`. The cause is presence confused with truthiness. Fix: `patch.done === undefined ? task.done : patch.done`, after checking that a supplied value is a boolean.',
        question: 'Which test is the strongest addition besides the reporter\'s case?', options: ['Completing a task with `{ done: true }`', 'A patch with `{ title: "X" }` only keeps `done` unchanged, and `{ done: "no" }` throws'], answer: 1 },
      { text: 'Completing a task already worked before the fix, so it proves little. Tests for a missing field and an invalid type pin down the rest of the contract the fix touched.',
        question: 'The second report says callers can overwrite `id`. Does the reopen fix address it?', options: ['Yes, the spread handles it', 'No, `{ ...task, ...patch }` style merges must ignore unknown fields like `id`'], answer: 1 },
      { text: 'Build the result from an allowlist of writable fields (`title`, `done`) instead of spreading the patch, and add a test that `{ id: 99 }` is ignored and both inputs are unchanged. Now the ticket can close: the failing case passes, nearby edges are pinned, and existing behavior is protected.' },
    ],
    hints: ['A happy-path test that already passed before the fix is weak evidence.'],
    explanation: 'The reproduction defines the failure precisely, the cause is the `||` truthiness check, and the fix checks presence and type. Regression tests cover the reported case, nearby edges, and the second report about writable fields.',
    skills: ['debugging', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-session-check', title: 'Repairing a session check',
    prompt: 'Goal: repair `checkSession(session, now)` from ticket #245. Contract: return the first failure in the order revoked, expired, idle; otherwise return a new session with `lastSeenAt = now`, and never change `expiresAt`.',
    steps: [
      { text: 'Start with revocation. `revokedAt` is `null`/`undefined` when active and any number when revoked. The fixture uses `revokedAt: 0`.',
        question: 'Which check treats 0 as revoked and `undefined` as active?', options: ['`if (s.revokedAt)`', '`if (s.revokedAt != null)`', '`if (s.revokedAt !== null)`'], answer: 1 },
      { text: '`!= null` is false only for `null` and `undefined`. Next, expiry: the report says sessions work for 1 ms past expiry.',
        question: 'With `expiresAt: 1000` and `now: 1000`, should the session pass?', options: ['Yes', 'No, it is expired at that instant'], answer: 1 },
      { text: 'So the check is `now >= s.expiresAt`, and the idle check uses `>=` the same way. Finally the success path. The old code returned `{ ...s, lastSeenAt: now, expiresAt: now + s.idleMs }`.',
        question: 'What is wrong with that success value?', options: ['It mutates the input', 'It slides the absolute expiry, so sessions never end'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction checkSession(s, now) {\n  if (s.revokedAt != null) return { ok: false, reason: \'revoked\' };\n  if (now >= s.expiresAt) return { ok: false, reason: \'expired\' };\n  if (now - s.lastSeenAt >= s.idleMs) return { ok: false, reason: \'idle\' };\n  return { ok: true, session: { ...s, lastSeenAt: now } };\n}\n```\n\nThe clock is injected, so tests can hit each boundary exactly.' },
    ],
    hints: ['Each report in the ticket maps to one line.'],
    explanation: 'Each report in the ticket had its own line: a truthiness check on revocation, `>` instead of `>=` at the boundaries, and a success path that moved the absolute expiry. The repaired function follows the contract order and returns a new object.',
    skills: ['debugging', 'authentication'],
  }),
  stepsEx({
    slug: 'worked-choose-assertions', title: 'Assertions that catch three bugs',
    prompt: 'Goal: write `verify(paginate)` that passes a correct 1-based `paginate(rows, page, limit)` and fails three broken versions: zero-based paging, losing the last item of a partial page, and mutating `rows`.',
    steps: [
      { text: 'Use small rows whose differences matter: `[{ id: 1 }, { id: 2 }, { id: 3 }]` with `limit: 2`. The correct page 1 is ids 1 and 2.',
        question: 'What does a zero-based implementation return for page 1?', options: ['Ids 1 and 2', 'Id 3 only'], answer: 1 },
      { text: 'Zero-based page 1 skips the first two rows, so `assert.deepEqual(paginate(rows, 1, 2), [{ id: 1 }, { id: 2 }])` fails for it. Next, the lost-last-item bug.',
        question: 'Which call exposes losing the last item of a partial page?', options: ['`paginate(rows, 1, 2)`', '`paginate(rows, 2, 2)`, which must return `[{ id: 3 }]`'], answer: 1 },
      { text: 'Page 2 is the partial page, so asserting `[{ id: 3 }]` catches a version that drops it. Finally, mutation.',
        question: 'When must the snapshot be taken?', options: ['Before the first call, as a deep copy', 'After the calls, from the result'], answer: 0 },
      { text: 'Final suite:\n\n```js\nexport function verify(paginate) {\n  const rows = [{ id: 1 }, { id: 2 }, { id: 3 }];\n  const before = structuredClone(rows);\n  assert.deepEqual(paginate(rows, 1, 2), [{ id: 1 }, { id: 2 }]);\n  assert.deepEqual(paginate(rows, 2, 2), [{ id: 3 }]);\n  assert.deepEqual(paginate(rows, 3, 2), []);\n  assert.deepEqual(rows, before);\n}\n```\n\nEach assertion exists because one plausible bug makes it fail, and a correct implementation passes all of them.' },
    ],
    hints: ['List the bugs first, then pick one input per bug.'],
    explanation: 'Each assertion is chosen to separate the contract from one defect: page 1 contents catch zero-based paging, the partial page catches the lost item, and a deep snapshot catches mutation. A correct implementation passes every line.',
    skills: ['testing'],
  }),
  stepsEx({
    slug: 'worked-atomic-migration', title: 'Why the ledger belongs in the transaction',
    prompt: 'Goal: explain and fix a runner that does `db.exec(m.sql)` and then `INSERT INTO _migrations`, with no transaction. Migration 012 is `ALTER TABLE invoices ADD COLUMN paid_at TEXT; UPDATE invoices SET paid_at = settled_at;`.',
    steps: [
      { text: 'Suppose the `UPDATE` fails halfway through the script (for example, a typo in `settled_at`). The `ALTER TABLE` already ran.',
        question: 'What does the ledger say about 012?', options: ['Applied', 'Not applied'], answer: 1 },
      { text: 'The ledger insert never ran, so 012 is "not applied", but the column exists. After the typo is fixed, the next start runs 012 again.',
        question: 'What happens on that retry?', options: ['It succeeds', 'It fails with "duplicate column name: paid_at"'], answer: 1 },
      { text: 'The retry fails differently from the first run, which is confusing during an incident. The fix is one transaction around the SQL and the ledger insert, with rollback and rethrow on error.',
        question: 'Can you assume every database rolls back an `ALTER TABLE` inside a transaction?', options: ['Yes', 'No; SQLite does, but check your database\'s rules for transactional DDL'], answer: 1 },
      { text: 'With SQLite, a failure now rolls back the new column too, so the database returns to its earlier state and a fixed migration applies cleanly. For databases without transactional DDL, keep each migration to one statement or make each step safe to repeat.' },
    ],
    hints: ['Look at what changed in the schema versus what changed in the ledger.'],
    explanation: 'Without a transaction, the schema and the ledger can disagree after a partial failure, so retries fail in new ways. Wrapping both in one transaction makes failures clean, under the assumption of transactional DDL, which SQLite provides.',
    skills: ['schema-migrations', 'sql-transactions'],
  }),
  stepsEx({
    slug: 'worked-money-migration', title: 'REAL dollars to integer cents',
    prompt: 'Goal: migrate `invoices.amount REAL` to a new `amount_cents INTEGER` column without losing or inventing money.',
    steps: [
      { text: 'First a precondition: are there amounts with fractions of a cent, such as `10.005`? Rounding them would silently change money.',
        question: 'If such rows exist, what should the migration do?', options: ['Round them and continue', 'Throw an error and leave the data unchanged'], answer: 1 },
      { text: 'Fail loudly and let a person decide. If the check passes, add the column, then backfill it.',
        question: 'What does `CAST(0.29 * 100 AS INTEGER)` give?', options: ['29', '28'], answer: 1 },
      { text: '`0.29 * 100` is `28.999999999999996`, and the cast truncates. Use `CAST(round(amount * 100) AS INTEGER)`.',
        question: 'Should this migration drop the old `amount` column?', options: ['Yes, it is replaced', 'No, keep it until every reader uses amount_cents'], answer: 1 },
      { text: 'Dropping `amount` now would break any running code that still reads it. That is the contract step, done in a later migration. Final plan, in one transaction: precondition check, `ADD COLUMN amount_cents INTEGER`, rounded backfill, ledger insert, commit.' },
    ],
    hints: ['Money migrations fail loudly instead of rounding quietly.'],
    explanation: 'The precondition protects against silently changing sub-cent values, rounding before the cast avoids losing a cent to floating point, and keeping the old column is the expand step that lets old readers keep working.',
    skills: ['schema-migrations', 'data-integrity'],
  }),
  stepsEx({
    slug: 'worked-batch-backfill', title: 'A resumable backfill',
    prompt: 'Goal: fill `search_text` for 2 million docs. One transaction would hold locks for too long, so the backfill runs in batches of 1,000 with a checkpoint table `_backfill(name, last_id)`.',
    steps: [
      { text: 'Each batch selects `SELECT id FROM docs WHERE id > ? ORDER BY id LIMIT 1000` using the checkpoint `last_id` (0 at first).',
        question: 'What goes inside each batch\'s transaction?', options: ['Only the updates', 'The updates and the checkpoint upsert to the batch\'s largest id'], answer: 1 },
      { text: 'Updating and checkpointing together means the checkpoint never claims work that did not commit, and committed work is never forgotten.',
        question: 'Batch 40 fails. What is the state of batches 1 to 39?', options: ['Rolled back', 'Committed, with the checkpoint at the end of batch 39'], answer: 1 },
      { text: 'Only batch 40 rolls back. The error is rethrown so the operator sees it.',
        question: 'After the fix, where does the retry start?', options: ['At the first doc', 'At the first id after the batch 39 checkpoint'], answer: 1 },
      { text: 'The retry reads `last_id` and continues from batch 40. Batches 1 to 39 are not repeated, which matters when each batch takes real time on a live database. The function returns how many docs this call updated, so the operator can follow progress.' },
    ],
    hints: ['The checkpoint and the batch commit together.'],
    explanation: 'Batches keep transactions short, and putting the checkpoint upsert inside each batch transaction ties progress to committed work. A failure loses only the current batch, and the retry resumes right after the last checkpoint.',
    skills: ['schema-migrations'],
  }),
  stepsEx({
    slug: 'worked-review-idor', title: 'Writing a blocking review comment',
    prompt: 'Goal: review a PR that adds `PATCH /tasks/:id`. It loads the task with `repo.findById(req.params.id)`, applies `title` and `done`, and saves. Tasks belong to one organization, and `req.user.orgId` comes from a verified session.',
    steps: [
      { text: 'Start from the contract and trust boundaries. The id comes from the URL, which the caller controls. The organization comes from the session, which the caller does not control.',
        question: 'Does `findById(req.params.id)` prove the caller may edit the task?', options: ['Yes, the user is authenticated', 'No, it proves only that the task exists'], answer: 1 },
      { text: 'Authentication says who the caller is, not which records they may change. Write the concrete scenario: a member of org B sends `PATCH /tasks/17` for org A\'s task and changes its title.',
        question: 'How severe is this finding?', options: ['Blocker: cross-tenant write', 'Optional suggestion'], answer: 0 },
      { text: 'A cross-tenant write is a security defect, so it blocks the merge. The comment proposes a testable fix: load and update with `WHERE id = ? AND org_id = ?` using `req.user.orgId`, and return 404 for both missing and inaccessible tasks.',
        question: 'What evidence should the comment request?', options: ['A screenshot of a successful edit', 'A regression test where org B gets 404 and org A\'s task is unchanged'], answer: 1 },
      { text: 'Final comment: scenario (org B edits org A\'s task 17), location (the `findById` line), impact (cross-tenant data modification), fix (org-scoped lookup and update, 404 when not found), evidence (a cross-org test proving no write), and an explicit decision: **request changes**.' },
    ],
    hints: ['Name a concrete request, not just the word "authorization".'],
    explanation: 'A useful review comment names a failing scenario, points at the line, states the impact, proposes a testable fix, and asks for evidence. Cross-tenant writes block merging, and the regression test must prove that nothing was written.',
    skills: ['authorization', 'code-reading'],
  }),
  stepsEx({
    slug: 'worked-review-race', title: 'Describing a race with two requests',
    prompt: 'Goal: review an order endpoint that runs `SELECT stock FROM products WHERE id = ?`, checks `stock >= qty` in JavaScript, then runs `UPDATE products SET stock = stock - ? WHERE id = ?`. Stock may never go below zero.',
    steps: [
      { text: 'Do not just write "race condition". Describe two interleaved requests. Product 9 has stock 1. Requests A and B both want 1 unit.',
        question: 'A and B both run the `SELECT` before either runs the `UPDATE`. What do they read?', options: ['A reads 1, B reads 0', 'Both read 1'], answer: 1 },
      { text: 'Both pass the JavaScript check, then both run the `UPDATE`. Stock ends at -1, and two customers paid for one unit.',
        question: 'Which fix closes the gap without a lock held across the request?', options: ['Re-check stock in JavaScript after the UPDATE', 'Put the condition in the UPDATE: `WHERE id = ? AND stock >= ?`, then check `changes`'], answer: 1 },
      { text: 'The guarded UPDATE makes check and write one atomic statement. The second request matches no row (`changes === 0`) and gets a clear "out of stock" response.',
        question: 'The order row is inserted after the stock update. What else must hold?', options: ['Nothing more', 'The UPDATE and the order INSERT share one transaction'], answer: 1 },
      { text: 'If the order insert fails after the decrement, stock is lost without an order. One transaction couples them. The review asks for a test with two concurrent requests for the last unit, expecting exactly one success, and marks the finding as a **blocker** (data integrity).' },
    ],
    hints: ['Write out the interleaving step by step.'],
    explanation: 'Describing the interleaving makes the defect concrete and testable. A guarded UPDATE turns check-then-act into one atomic step, and a transaction couples the stock change with the order row. The requested test runs two requests for the last unit.',
    skills: ['data-integrity', 'code-reading'],
  }),
  stepsEx({
    slug: 'worked-key-rotation-incident', title: 'Random logouts after a key rotation',
    prompt: 'Goal: investigate. Each API instance reads `SIGNING_KEYS` at startup; the first key signs and all keys verify. At 13:00 an operator replaced old key K1 with new key K2 and restarted **half** of the 6 instances. Since 13:01, about half of requests from logged-in users get 401.',
    steps: [
      { text: 'List facts first. Fact: config changed at 13:00. Fact: 3 of 6 instances restarted. Fact: 401 rate rose at 13:01 to about 50%.',
        question: 'Which statement is still a hypothesis?', options: ['Three instances restarted', 'Restarted instances reject tokens signed with K1'], answer: 1 },
      { text: 'The mechanism is plausible: restarted instances only know K2, so they reject existing K1 tokens, while old instances sign new tokens with K1 that restarted instances also reject. Confirm it with a check.',
        question: 'Which check would confirm the hypothesis?', options: ['Ask users whether they were logged out', 'Group 401s by instance and by the key id in the token header'], answer: 1 },
      { text: 'If 401s come only from restarted instances, and only for K1 tokens, the hypothesis is confirmed. Now mitigate.',
        question: 'Which mitigation restores service quickest without forcing everyone to log in again?', options: ['Restart the other 3 instances with K2 only', 'Set every instance to `[K2, K1]` (sign with K2, still verify K1) and restart them all'], answer: 1 },
      { text: 'Keeping K1 for verification accepts existing tokens while new ones use K2. Recovery criteria: the 401 rate is back to baseline on every instance. Prevention: rotate in two phases (add K2 for verification everywhere, then switch signing, then remove K1 after the token lifetime) and alert on 401 rate per instance.' },
    ],
    hints: ['Separate what the logs prove from the explanation.'],
    explanation: 'The investigation separates facts from the hypothesis, confirms the mechanism with a per-instance, per-key breakdown, and mitigates by verifying with both keys. Prevention is a phased rotation so instances never disagree about which keys verify.',
    skills: ['observability', 'tokens'],
  }),
  stepsEx({
    slug: 'worked-budget-postmortem', title: 'What one incident cost',
    prompt: 'Goal: write the impact numbers for a postmortem. SLO: 99.9% availability over 30 days. Alerts fired for minutes `[100, 120]` and `[110, 135]` of the window, and the service was fully down during alerts.',
    steps: [
      { text: 'First the budget: `(1 - 0.999) * 30 * 24 * 60`.',
        question: 'How many minutes is the 30-day budget?', options: ['43.2', '432', '8.76'], answer: 0 },
      { text: 'The budget is 43.2 minutes. Next, the downtime. The alerts overlap between minutes 110 and 120.',
        question: 'How many minutes of downtime were there?', options: ['45', '35'], answer: 1 },
      { text: 'Merging gives one outage, `[100, 135]`, which is 35 minutes. Summing the alerts separately would double count 10 minutes.',
        question: 'Roughly what fraction of the monthly budget did this incident use?', options: ['About 81%', 'About 104%'], answer: 0 },
      { text: '35 / 43.2 is about 0.81. The impact section can say: "one incident used 81% of the 30-day error budget; 8.2 minutes remain." Under a typical error-budget policy, that means pausing risky releases until reliability work lands or the window rolls forward.' },
    ],
    hints: ['Merge overlapping intervals before summing.'],
    explanation: 'The budget comes from `(1 - SLO) x window`, downtime comes from merged intervals, and the ratio expresses the cost in the currency the organization agreed on. The 45-minute answer would have claimed the budget was already overspent.',
    skills: ['observability', 'reliability'],
  }),
  stepsEx({
    slug: 'worked-capacity-review', title: 'How many instances for launch?',
    prompt: 'Goal: size a fleet for launch. Expected peak: 4,500 requests per second. Load tests show one instance handles 400 rps at acceptable latency. Policy: 30% headroom above peak, plus 1 spare (N+1).',
    steps: [
      { text: 'Add headroom first: 4,500 x 1.3.',
        question: 'What is the target throughput?', options: ['5,850 rps', '4,830 rps'], answer: 0 },
      { text: 'Target 5,850 rps. Divide by the per-instance capacity: 5,850 / 400 = 14.625.',
        question: 'How should 14.625 be rounded?', options: ['Down to 14', 'Up to 15'], answer: 1 },
      { text: 'A fraction of an instance cannot exist, and 14 would run every instance above its tested limit at peak. Round up to 15. Now the spare.',
        question: 'What is the final instance count?', options: ['15', '16'], answer: 1 },
      { text: '15 + 1 spare = **16**. If one instance dies at peak, the remaining 15 still cover the target. Use integer arithmetic for the headroom (`4500 * 130 / 100`) to avoid floating point surprises, and note the assumption: the load test reflects real traffic mix.' },
    ],
    hints: ['Headroom, divide, round up, then add spares.'],
    explanation: 'Capacity planning adds headroom to the peak, divides by measured per-instance throughput, rounds up because partial instances do not exist, and adds spares so a single failure does not overload the fleet.',
    skills: ['capacity-estimation', 'scalability'],
  }),
  stepsEx({
    slug: 'worked-project-slice', title: 'Evidence for one vertical slice',
    prompt: 'Goal: record honest evidence for the first slice of the issue tracker project: "create an issue". The app cannot inspect your repository, so the journal is the evidence.',
    steps: [
      { text: 'Build the slice through every layer: a labelled form, `POST /issues`, validation, an insert scoped to the session\'s organization, and the new issue shown in the list.',
        question: 'Which journal line is evidence for "blank titles are rejected"?', options: ['"Validation is implemented"', '"Submitted a blank title: the form showed \'Title is required\' and the API returned 400 (commit a1b2c3)"'], answer: 1 },
      { text: 'Evidence names an action, an observed result, and where to find it. Next, organization isolation.',
        question: 'Which test proves org isolation?', options: ['A unit test with a mocked repository', 'A real request with an org B session that tries to create an issue in org A\'s project and gets an error, with no row inserted'], answer: 1 },
      { text: 'A mocked repository cannot show that the real query is scoped. The real request plus a database check can.',
        question: 'Rate limiting is not built yet. What should the journal say?', options: ['Leave it out', 'List it as remaining work and leave its checklist item unchecked'], answer: 1 },
      { text: 'Final journal entry: commit id, commands run (`npm test`, the curl request) with actual output, the failure-path demonstrations, one tradeoff (for example, organization taken from the session, never the body), and the honest gap (no rate limiting yet).' },
    ],
    hints: ['Evidence would have come out differently if the claim were false.'],
    explanation: 'A vertical slice is finished when every layer works together and the journal shows real results, including failure paths. Mocked tests and plans are not evidence, and unfinished work stays visibly unchecked.',
    skills: ['testing', 'authorization'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
