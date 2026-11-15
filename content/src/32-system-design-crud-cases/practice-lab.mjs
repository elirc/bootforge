import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for CRUD System Design Case Studies: the six case studies reviewed through the
// teaching-method formats (see content/CONTENT_GUIDE.md, "Practice Lab module").
// Nothing here is executed by the grader; SQL and JS snippets are read, ordered or completed.

const SCHEMA = 'schema-design';
const TXN = 'sql-transactions';
const AUTHZ = 'authorization';
const CONS = 'consistency';
const BUG = 'debugging';

// ---------------------------------------------------------------- recall deck
const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from the six case studies: the flash-sale shop, hotel bookings, the multi-tenant project tracker, the admin dashboard, collaborative record editing, and the public API with webhooks. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Two half-open ranges \`[s1, e1)\` and \`[s2, e2)\`. When do they overlap?*

1. Commit to an answer first, for example: "when one starts inside the other".
2. Flip: they overlap exactly when \`s1 < e2 AND s2 < e1\`, each starts before the other ends. Back-to-back stays (\`e1 = s2\`) do not overlap.
3. Your answer misses the case where one range contains the other entirely, so press **Again**. The two-comparison rule covers every case at once, which is why it is worth memorizing exactly.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Remembering a mechanism without its case. Tie each answer to the product it came from: "the shop", "the hotel", "the tracker".
`, [
  flashcard({ slug: 'card-oversell-rule', front: 'In the flash-sale shop, which statement makes "never sell more units than exist" hold under concurrency?', back: '`UPDATE products SET stock = stock - ? WHERE sku = ? AND stock >= ?`, then check `changes`. The check and the decrement are one statement, so two buyers of the last unit cannot both succeed.', explanation: 'A `CHECK(stock >= 0)` on the table is the second line of defense if some code path forgets the guard.', skills: [CONS] }),
  flashcard({ slug: 'card-flash-sale-estimate', front: 'A flash sale brings 60,000 orders in 10 minutes, 3 lines per order. Estimate the stock-decrement rate.', back: '60,000 / 600 s = 100 orders per second, times 3 lines = about 300 decrements per second, mostly on a few hot SKUs. One primary handles that if each decrement is a single short statement.', explanation: 'The estimate shows the bottleneck is not raw throughput but the read-think-write round trip on hot rows.', skills: ['capacity-estimation'] }),
  flashcard({ slug: 'card-price-snapshot', front: 'Why does `order_lines` store `price_cents`, and where must that price come from?', back: 'It is a price snapshot: the order keeps the price paid even if the product price changes later. It must be read from `products` on the server, never taken from the client.', explanation: 'Trusting a client-sent price lets anyone buy at any price they choose.', skills: [SCHEMA, 'crud-validation'] }),
  flashcard({ slug: 'card-state-machine-data', front: 'Why write an order\'s allowed transitions as data, such as `{ pending: { pay: "paid" } }`?', back: 'One place to read the rules, one function to test, and a clear error for everything else, such as "you cannot cancel a shipped order; start a return".', explanation: 'An order status is a reducer: `(status, event) -> status`, and illegal events are rejected instead of applied.', skills: ['reducers'] }),
  flashcard({ slug: 'card-status-cas', front: 'How do you stop a "ship" from being applied to an order that was just cancelled?', back: 'Compare-and-set on the status: `UPDATE orders SET status = \'shipped\' WHERE id = ? AND status = \'paid\'`. If a cancel won, `changes` is 0 and the ship fails loudly.', explanation: 'The expected old status plays the role of a version column.', skills: [CONS] }),
  flashcard({ slug: 'card-sweeper-trust', front: 'Cart reservations expire and a sweeper job releases them every minute. What must checkout still do?', back: 'Refuse expired reservations itself (`expires_at > now`), because an expired row stays in the table until the sweeper runs. Correctness cannot depend on a background job\'s timing.', explanation: 'The sweeper tidies data; the rule is enforced on the request path.' }),
  flashcard({ slug: 'card-half-open', front: 'Why does the booking app store stays as half-open ranges `[start_at, end_at)`?', back: 'So a stay that ends at 11:00 and another that starts at 11:00 do not overlap. Closed intervals (`<=`) would make every back-to-back stay conflict.', explanation: 'Half-open ranges also tile cleanly: one stay\'s end is exactly the next stay\'s start.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-overlap-rule', front: 'Write the SQL condition for "existing booking overlaps the new range `[start, end)`".', back: '`start_at < :end AND :start < end_at`. Each range starts before the other ends. Note the parameter order: the new end goes with `start_at`, the new start with `end_at`.', explanation: 'Swapping the parameters is a common bug that misses bookings overlapping on one side.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-active-booking', front: 'When is a booking "active" (blocking the room) at time `now`?', back: 'When `status = \'confirmed\'`, or `status = \'held\' AND hold_expires_at > now`. Cancelled bookings and expired holds never block.', explanation: 'Defining "active" by time means an expired hold frees the room immediately, without waiting for a cleanup job.' }),
  flashcard({ slug: 'card-store-utc', front: 'How should the hotel app store and display times?', back: 'Store UTC instants. Convert with the **hotel\'s** time zone when booking and displaying, never the server\'s zone, and never store a local wall-clock time without its zone.', explanation: 'A hotel\'s "check-in from 15:00" is local time; the database only stores instants.', skills: ['timestamps'] }),
  flashcard({ slug: 'card-dst', front: 'Why is a UTC offset not a time zone?', back: 'Offsets change with daylight saving time: New York is UTC-5 in winter and UTC-4 in summer. On spring-forward night 02:30 never happens; on fall-back night 01:30 happens twice.', explanation: 'Real systems use the IANA zone database; the course simulated it with a transition table.', skills: ['timestamps', 'date-math'] }),
  flashcard({ slug: 'card-double-booking-defenses', front: 'Rank the defenses against double bookings from strongest to weakest.', back: '1. The database enforces it (a `PRIMARY KEY(resource, slot_start)` for fixed slots, an exclusion constraint for ranges on Postgres). 2. Serialize writers for that room (`BEGIN IMMEDIATE`, `SELECT ... FOR UPDATE`, SERIALIZABLE). 3. Application-level locks.', explanation: 'App-level locks are easy to get wrong once several servers run.', skills: [CONS] }),
  flashcard({ slug: 'card-tenant-index', front: 'In the shared-schema tracker, why should indexes lead with `workspace_id`, as in `(workspace_id, status)`?', back: 'So each tenant\'s queries touch only that tenant\'s slice. If one enterprise tenant holds 40% of the rows, an index on `(status)` alone makes every small tenant pay for the big one.', explanation: 'The tenant column is the natural first key: almost every query filters on it.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-composite-keys-tracker', front: 'How does the tracker schema stop a task in `acme` from pointing at a `globex` project?', back: '`projects` is keyed by `(workspace_id, id)`, and tasks use `FOREIGN KEY(workspace_id, project_id) REFERENCES projects(workspace_id, id)`. The database refuses the cross-tenant link.', explanation: 'Composite keys put tenant isolation in the schema, not only in code.', skills: [SCHEMA, AUTHZ] }),
  flashcard({ slug: 'card-invite-hash', front: 'What does the database store for an invite link, and what does accepting check?', back: 'Only `sha256(token)`. Accepting checks the hash, expiry, single use (`accepted_at IS NULL`), and that the logged-in user\'s email matches the invite.', explanation: 'Invite tokens are bearer secrets: a leaked database must not hand out working links.', skills: ['tokens'] }),
  flashcard({ slug: 'card-limit-in-txn', front: 'Where must a plan limit (2 projects on Free) be checked?', back: 'Inside the same transaction that inserts the row, so two concurrent "create project" requests cannot both squeeze under the limit.', explanation: 'A limit checked outside the insert transaction is check-then-act again.', skills: [TXN, CONS] }),
  flashcard({ slug: 'card-summary-hot-row', front: 'What is the cost of maintaining a daily summary row in every order\'s transaction?', back: 'Every write also updates today\'s row, a hot spot at high write rates. The alternative is incremental refresh from a watermark: cheap writes, slightly stale dashboard.', explanation: 'Either way, keep a rebuild path and a drift check, because summaries are derived data.', skills: [TXN] }),
  flashcard({ slug: 'card-summary-size', front: '2 million orders per day. How many rows does a daily summary table hold per year, versus the raw table?', back: 'The summary holds 365 rows a year. The raw table grows by 730 million rows a year.', explanation: 'A dashboard reading 365 rows loads in milliseconds; summing 730 million rows on every refresh does not.', skills: ['capacity-estimation'] }),
  flashcard({ slug: 'card-export-job', front: 'How should "export all orders as CSV" work for millions of rows?', back: '`POST /exports` inserts a job row and returns 202. A worker processes it in chunks with a keyset cursor saved after each chunk, so a crash resumes. The client polls or gets an email.', explanation: 'Inside a request it would hit the load balancer timeout and be lost on any deploy.', skills: ['background-jobs'] }),
  flashcard({ slug: 'card-csv-injection', front: 'Why prefix user-controlled CSV cells that start with `=`, `+`, `-` or `@`?', back: 'Spreadsheets execute such cells as formulas. Prefixing a single quote makes them plain text, so a customer named `=HYPERLINK(...)` cannot run anything on the finance team\'s laptops.', explanation: 'CSV also needs quoting: fields with commas, quotes or newlines are wrapped in quotes with inner quotes doubled.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-fingerprint', front: 'How do you decide which slow query to fix first?', back: 'Group slow-log entries by fingerprint (literals replaced by `?`) and rank by total time per fingerprint, then check `EXPLAIN QUERY PLAN` for scans.', explanation: 'A 50 ms query run 10,000 times costs more than one 2-second query.', skills: ['observability'] }),
  flashcard({ slug: 'card-three-way-merge', front: 'State the per-key rules of a three-way merge (base, mine, theirs).', back: 'Mine equals theirs: take it. Mine equals base: take theirs. Theirs equals base: take mine. Otherwise conflict: keep theirs and report the key. An `undefined` result means the key is deleted.', explanation: 'The base is what makes it possible to tell who changed what; a two-way merge cannot.', skills: [CONS] }),
  flashcard({ slug: 'card-field-strategies', front: 'Give a merge strategy for: presence status, tags, a counter, and a text field both users changed.', back: 'Presence: last writer wins. Tags: merge adds and removes as a set. Counter: add the deltas. Same text field changed by both: ask a human.', explanation: 'Different fields deserve different conflict rules; one global rule is wrong for some of them.', skills: [CONS] }),
  flashcard({ slug: 'card-undo-shared', front: 'On a shared record, why is "undo my last change" not "restore the previous version"?', back: 'Restoring a whole version also reverts other people\'s later edits. Undo should revert only the fields your version changed, and only if nobody changed them since.', explanation: 'Undo across users is a targeted, field-level operation.', skills: [CONS] }),
  flashcard({ slug: 'card-api-key-anatomy', front: 'In `bf_live_a1b2c3d4_<secret>`, what is each part for, and what is stored?', back: '`live` is the environment. The prefix `a1b2c3d4` is public and unique: indexed lookup, dashboard display, secret scanning. Only the SHA-256 hash of the long random secret is stored.', explanation: 'A fast hash is fine for a 24+ character random secret, unlike for passwords.', skills: ['tokens'] }),
  flashcard({ slug: 'card-limit-by-key', front: 'Why rate-limit a public API per API key rather than per IP address?', back: 'Many customers share one NAT IP, and one customer may call from many IPs. The key identifies the customer and their plan.', explanation: 'A token bucket per key, sized by plan, is fair to each customer.', skills: ['rate-limiting'] }),
  flashcard({ slug: 'card-pinned-version', front: 'How does a webhook platform evolve its payload format without breaking old integrations?', back: 'Each subscription pins a payload version (`v1`, `v2`). Events are stored once in the current shape and converted down to the subscriber\'s version at delivery time.', explanation: 'Old integrations keep receiving the shape they were built for until they opt in to the new one.' }),
]);

// ---------------------------------------------------------------- parsons
const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. In these case studies the order carries the design: decrement before reserving, insert the event before its deliveries, read the snapshot before writing the merge, guard the formula before quoting.

Some problems include **distractors**: plausible lines that do not belong. They are usually the unsafe version of a correct line: an absolute write, a closed interval, an unscoped lookup, a raw token. Leave them out.

### Worked example

Goal: release expired cart reservations and give their stock back, atomically. Scrambled:

\`\`\`js
  db.exec('COMMIT');
  const gone = db.prepare('DELETE FROM reservations WHERE expires_at <= ? RETURNING sku, qty').all(now);
  db.exec('BEGIN');
  for (const r of gone) db.prepare('UPDATE products SET stock = stock + ? WHERE sku = ?').run(r.qty, r.sku);
\`\`\`

Reasoning: the transaction opens first. The loop uses \`gone\`, so the DELETE comes before it. \`COMMIT\` closes the transaction. A distractor with \`stock = stock - ?\` would take units away instead of giving them back.

### Common mistakes

- Ignoring data dependencies. If a line uses a variable, the line that creates it must come earlier.
- Picking the shorter distractor. The safe line usually carries the extra condition: \`AND stock >= ?\`, \`AND workspace_id = ?\`, \`AND accepted_at IS NULL\`.
`, [
  parsonsEx({
    slug: 'parsons-reserve-cart', title: 'Reserve a whole cart or nothing',
    prompt: 'Arrange the lines into `reserveCart`. For each line it decrements stock atomically, then inserts the reservation. If any SKU is short, nothing stays reserved.',
    lines: [
      'function reserveCart(db, cartId, lines, expiresAt) {',
      "  db.exec('BEGIN');",
      '  try {',
      '    for (const { sku, qty } of lines) {',
      "      const r = db.prepare('UPDATE products SET stock = stock - ? WHERE sku = ? AND stock >= ?').run(qty, sku, qty);",
      "      if (r.changes !== 1) throw new Error('out of stock: ' + sku);",
      "      db.prepare('INSERT INTO reservations(cart_id, sku, qty, expires_at) VALUES (?, ?, ?, ?)').run(cartId, sku, qty, expiresAt);",
      '    }',
      "    db.exec('COMMIT');",
      '  } catch (err) {',
      "    db.exec('ROLLBACK');",
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ["      const r = db.prepare('UPDATE products SET stock = ? WHERE sku = ?').run(qty, sku);"],
    hints: ['Insert the reservation only after the decrement succeeded.', 'A failure on the third SKU must undo the first two.'],
    explanation: 'Each line is a guarded relative decrement whose `changes` is checked before the reservation is inserted. Any shortage throws into the catch, and the ROLLBACK undoes every earlier line. The distractor writes an absolute stock value, which is both wrong and racy.',
    skills: [TXN, CONS],
  }),
  parsonsEx({
    slug: 'parsons-next-status', title: 'Transitions as data',
    prompt: 'Given `TRANSITIONS = { pending: { pay: "paid", cancel: "cancelled", expire: "cancelled" }, paid: { ship: "shipped", cancel: "cancelled" } }`, arrange `nextStatus(status, event)`. Illegal events must throw, including any event on a shipped or cancelled order.',
    lines: ['function nextStatus(status, event) {', '  const to = TRANSITIONS[status]?.[event];', "  if (!to) throw new Error('cannot ' + event + ' a ' + status + ' order');", '  return to;', '}'],
    distractors: ['  return TRANSITIONS[status]?.[event] ?? status;'],
    hints: ['Terminal states have no entry in the table at all.', 'An illegal event must not be silently ignored.'],
    explanation: 'Optional chaining returns `undefined` for terminal states and unknown events, and the guard turns that into a clear error. The distractor silently keeps the old status, so "cancel a shipped order" would appear to succeed.',
    skills: ['reducers'],
  }),
  parsonsEx({
    slug: 'parsons-sweep-expired', title: 'Sweep expired reservations',
    prompt: 'Arrange the lines into `sweepExpired(db, now)`. It deletes expired reservations, gives their units back, and returns how many it released, all in one transaction.',
    lines: [
      'function sweepExpired(db, now) {',
      "  db.exec('BEGIN');",
      "  const gone = db.prepare('DELETE FROM reservations WHERE expires_at <= ? RETURNING sku, qty').all(now);",
      '  for (const r of gone) {',
      "    db.prepare('UPDATE products SET stock = stock + ? WHERE sku = ?').run(r.qty, r.sku);",
      '  }',
      "  db.exec('COMMIT');",
      '  return gone.length;',
      '}',
    ],
    distractors: ["    db.prepare('UPDATE products SET stock = stock - ? WHERE sku = ?').run(r.qty, r.sku);"],
    hints: ['In this module, `stock` means units still available to sell.'],
    explanation: '`DELETE ... RETURNING` removes the expired rows and hands back what they held, so the loop restocks exactly those units. Doing both in one transaction means a crash cannot delete a reservation without restocking it. Releasing gives units back, so the update adds.',
    skills: [TXN],
  }),
  parsonsEx({
    slug: 'parsons-overlap-query', title: 'Find conflicting bookings',
    prompt: 'Arrange the SQL that finds active bookings overlapping `[start, end)` for one room. Parameters in order: room id, new end, new start, now.',
    lines: ['SELECT id FROM bookings', 'WHERE room_id = ?', '  AND start_at < ?', '  AND ? < end_at', "  AND (status = 'confirmed' OR (status = 'held' AND hold_expires_at > ?))", 'ORDER BY id;'],
    distractors: ['  AND start_at <= ?'],
    hints: ['The parameter order fixes which comparison comes first.', 'Half-open ranges use strict comparisons.'],
    explanation: 'Two half-open ranges overlap when each starts before the other ends. With the parameters ordered room, end, start, now, the `start_at < ?` line must come before `? < end_at`. Cancelled bookings and expired holds are excluded. The `<=` distractor would make back-to-back stays conflict.',
    skills: [SCHEMA],
  }),
  parsonsEx({
    slug: 'parsons-free-rooms', title: 'Which rooms are free?',
    prompt: 'Arrange the anti-join that lists rooms in one hotel with no confirmed booking overlapping `[start, end)`. Parameters: hotel, new end, new start.',
    lines: ['SELECT r.id FROM rooms r', 'WHERE r.hotel = ?', '  AND NOT EXISTS (', '    SELECT 1 FROM bookings b', '    WHERE b.room_id = r.id AND b.start_at < ? AND ? < b.end_at', "      AND b.status = 'confirmed'", '  )', 'ORDER BY r.id;'],
    distractors: ['  AND EXISTS ('],
    hints: ['"Free" means no overlapping booking exists.'],
    explanation: '`NOT EXISTS` keeps rooms for which the correlated subquery finds no overlapping confirmed booking: an anti-join. The subquery is correlated on `b.room_id = r.id`. The `EXISTS` distractor would list exactly the busy rooms.',
    skills: [SCHEMA, 'sql-joins'],
  }),
  parsonsEx({
    slug: 'parsons-book-slot', title: 'Fixed slots enforced by a key',
    prompt: 'Arrange `bookSlot`. `slot_bookings` has `PRIMARY KEY(resource, slot_start)`. A taken slot returns `{ ok: false, reason: "taken" }`; any other database error is rethrown.',
    lines: [
      'function bookSlot(db, resource, slotStart, guest) {',
      '  try {',
      "    db.prepare('INSERT INTO slot_bookings(resource, slot_start, guest) VALUES (?, ?, ?)').run(resource, slotStart, guest);",
      '    return { ok: true };',
      '  } catch (err) {',
      '    if (!/UNIQUE|PRIMARY/.test(err.message)) throw err;',
      "    return { ok: false, reason: 'taken' };",
      '  }',
      '}',
    ],
    distractors: ["    const taken = db.prepare('SELECT 1 FROM slot_bookings WHERE resource = ? AND slot_start = ?').get(resource, slotStart);"],
    hints: ['No SELECT is needed: the key decides.'],
    explanation: 'The primary key makes the second insert for a slot fail however requests interleave, so there is no check-then-insert window. Only the key violation means "taken". The SELECT distractor reintroduces the race.',
    skills: [CONS],
  }),
  parsonsEx({
    slug: 'parsons-authorize-member', title: 'Authorize a workspace member',
    prompt: 'Arrange `authorizeMember`. Non-members get 404, members whose role cannot perform the action get 403, and allowed members get 200 with their role. `can(role, action)` is the role matrix.',
    lines: [
      'function authorizeMember(db, workspaceId, userId, action) {',
      "  const m = db.prepare('SELECT role FROM memberships WHERE workspace_id = ? AND user_id = ?').get(workspaceId, userId);",
      '  if (!m) return { status: 404 };',
      '  if (!can(m.role, action)) return { status: 403 };',
      '  return { status: 200, role: m.role };',
      '}',
    ],
    distractors: ["  const m = db.prepare('SELECT role FROM memberships WHERE user_id = ?').get(userId);"],
    hints: ['A user can belong to several workspaces with different roles.'],
    explanation: 'The membership lookup is scoped to the workspace, so a user\'s admin role in one workspace never applies in another. Non-members get 404, which leaks nothing; members get 403 only for actions their role forbids. The distractor returns whichever membership row comes first.',
    skills: [AUTHZ],
  }),
  parsonsEx({
    slug: 'parsons-accept-invite', title: 'Accept an invite',
    prompt: 'Arrange `acceptInvite`. It looks the invite up by token hash, rejects unknown, used or expired invites and email mismatches, and marks it used exactly once.',
    lines: [
      'function acceptInvite(db, token, user, now) {',
      "  const hash = createHash('sha256').update(token).digest('hex');",
      "  const inv = db.prepare('SELECT * FROM invites WHERE token_hash = ?').get(hash);",
      '  if (!inv || inv.accepted_at !== null || inv.expires_at <= now) return { ok: false };',
      '  if (inv.email !== user.email) return { ok: false };',
      "  const r = db.prepare('UPDATE invites SET accepted_at = ? WHERE id = ? AND accepted_at IS NULL').run(now, inv.id);",
      '  if (r.changes !== 1) return { ok: false };',
      '  return { ok: true, workspaceId: inv.workspace_id, role: inv.role };',
      '}',
    ],
    distractors: ["  const inv = db.prepare('SELECT * FROM invites WHERE token_hash = ?').get(token);"],
    hints: ['The database only knows the hash.', 'Reading `inv.email` requires knowing `inv` exists.'],
    explanation: 'The token is hashed before lookup because only the hash is stored. The first guard handles missing, used and expired invites before `inv.email` is read. The conditional UPDATE with `accepted_at IS NULL` makes acceptance single-use even if two requests race. The distractor looks up the raw token, which never matches.',
    skills: ['tokens', CONS],
  }),
  parsonsEx({
    slug: 'parsons-csv-field', title: 'A safe CSV field',
    prompt: 'Arrange `csvField(value)`: null becomes empty, values starting with `=`, `+`, `-` or `@` get a leading single quote, and values with a quote, comma or newline are wrapped in quotes with inner quotes doubled.',
    lines: [
      'function csvField(value) {',
      "  let s = value === null || value === undefined ? '' : String(value);",
      '  if (/^[=+\\-@]/.test(s)) s = "\'" + s;',
      '  if (/[",\\n]/.test(s)) s = \'"\' + s.replace(/"/g, \'""\') + \'"\';',
      '  return s;',
      '}',
    ],
    distractors: ['  if (/[",\\n]/.test(s)) s = \'"\' + s + \'"\';'],
    hints: ['If you quote first, the string starts with a quote and the formula check never fires.', 'Inner quotes must be doubled.'],
    explanation: 'The formula guard runs on the raw text, so a value like `=HYPERLINK(...)` becomes `\'=HYPERLINK(...)`. Quoting comes last and doubles inner quotes, which is how CSV escapes them. The distractor wraps in quotes without doubling, so a value containing a quote breaks the row.',
    skills: ['injection-defense'],
  }),
  parsonsEx({
    slug: 'parsons-export-chunk', title: 'One export chunk with a cursor',
    prompt: 'Arrange `exportChunk`. It reads the next rows after the job cursor, appends their CSV, and saves the new cursor and row count in one statement. It returns `false` when there is nothing left.',
    lines: [
      'function exportChunk(db, job, size) {',
      "  const rows = db.prepare('SELECT id, customer, amount_cents FROM orders WHERE id > ? ORDER BY id LIMIT ?').all(job.cursor, size);",
      '  if (rows.length === 0) return false;',
      "  const csv = rows.map((r) => [r.id, r.customer, r.amount_cents].map(csvField).join(',')).join('\\n') + '\\n';",
      "  db.prepare('UPDATE export_jobs SET cursor = ?, output = output || ?, rows_written = rows_written + ? WHERE id = ?').run(rows.at(-1).id, csv, rows.length, job.id);",
      '  return true;',
      '}',
    ],
    distractors: ["  const rows = db.prepare('SELECT id, customer, amount_cents FROM orders ORDER BY id LIMIT ? OFFSET ?').all(size, job.rows_written);"],
    hints: ['Each chunk should cost the same, however deep the export is.'],
    explanation: 'The keyset query seeks past the last exported id, so chunk cost stays flat and concurrent inserts cannot shift rows. The cursor is the last row\'s id, saved together with the CSV it produced, so a crash can neither duplicate nor skip rows. The OFFSET distractor rescans earlier rows on every chunk.',
    skills: ['background-jobs', 'pagination'],
  }),
  parsonsEx({
    slug: 'parsons-save-record', title: 'Save a record version with history',
    prompt: 'Arrange `saveRecord`. It writes only if the record is still at `expected`, stores the new snapshot in `record_history` in the same transaction, and throws `conflict` otherwise.',
    lines: [
      'function saveRecord(db, id, data, userId, at, expected) {',
      "  db.exec('BEGIN');",
      '  try {',
      "    const r = db.prepare('UPDATE records SET data = ?, version = version + 1, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?').run(JSON.stringify(data), userId, at, id, expected);",
      "    if (r.changes === 0) throw new Error('conflict');",
      "    db.prepare('INSERT INTO record_history(record_id, version, data, updated_by, at) VALUES (?, ?, ?, ?, ?)').run(id, expected + 1, JSON.stringify(data), userId, at);",
      "    db.exec('COMMIT');",
      '    return { ok: true, version: expected + 1 };',
      '  } catch (err) {',
      "    db.exec('ROLLBACK');",
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ["    const r = db.prepare('UPDATE records SET data = ?, version = version + 1, updated_by = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(data), userId, at, id);"],
    hints: ['History is only written for a save that actually happened.'],
    explanation: 'The compare-and-set on `version` refuses a save based on a stale copy. Only after it succeeds is the snapshot written, under the new version number, in the same transaction. The distractor drops the version check, which brings back silent lost updates.',
    skills: [CONS, TXN],
  }),
  parsonsEx({
    slug: 'parsons-authenticate-key', title: 'Authenticate an API key',
    prompt: 'Arrange `authenticateKey`. It validates the `bf_<env>_<prefix>_<secret>` format, finds the unrevoked key by prefix, and compares the secret\'s SHA-256 hash in constant time.',
    lines: [
      'function authenticateKey(db, key) {',
      '  const m = /^bf_(live|test)_([a-z0-9]{8})_([A-Za-z0-9]{24,})$/.exec(key);',
      '  if (!m) return null;',
      "  const row = db.prepare('SELECT id, secret_hash FROM api_keys WHERE prefix = ? AND revoked_at IS NULL').get(m[2]);",
      '  if (!row) return null;',
      "  return timingSafeEqual(createHash('sha256').update(m[3]).digest(), Buffer.from(row.secret_hash, 'hex')) ? row.id : null;",
      '}',
    ],
    distractors: ["  const row = db.prepare('SELECT id FROM api_keys WHERE secret = ?').get(m[3]);"],
    hints: ['The prefix is public and indexed; the secret is never stored.'],
    explanation: 'The format check rejects junk before any query. The prefix finds at most one live candidate through its UNIQUE index, and the secret is hashed and compared with `timingSafeEqual` so timing reveals nothing. The distractor requires storing raw secrets.',
    skills: ['tokens'],
  }),
  parsonsEx({
    slug: 'parsons-take-token', title: 'A token bucket per API key',
    prompt: 'Arrange `takeToken(bucket, now, rate, capacity)`. Refill by elapsed seconds times `rate`, never above `capacity`, record the time, then spend one token if available.',
    lines: [
      'function takeToken(bucket, now, rate, capacity) {',
      '  bucket.tokens = Math.min(capacity, bucket.tokens + ((now - bucket.updatedAt) / 1000) * rate);',
      '  bucket.updatedAt = now;',
      '  if (bucket.tokens < 1) return false;',
      '  bucket.tokens -= 1;',
      '  return true;',
      '}',
    ],
    distractors: ['  bucket.tokens = bucket.tokens + ((now - bucket.updatedAt) / 1000) * rate;'],
    hints: ['The refill reads `updatedAt`, so update it afterwards.', 'A rejected request must still record the refill time.'],
    explanation: 'The refill uses the old `updatedAt`, then the timestamp moves to `now` before any early return, so time is never counted twice. The cap keeps a quiet client from banking a huge burst. The distractor has no cap: after a quiet night a client could fire thousands of requests at once.',
    skills: ['rate-limiting'],
  }),
  parsonsEx({
    slug: 'parsons-enqueue-event', title: 'Publish an event with its deliveries',
    prompt: 'Arrange `enqueueEvent`. It stores the event and one pending delivery per matching subscription in one transaction. Nothing is sent over the network here.',
    lines: [
      'function enqueueEvent(db, event, now) {',
      "  db.exec('BEGIN');",
      '  try {',
      "    db.prepare('INSERT INTO events(id, type, payload, created_at) VALUES (?, ?, ?, ?)').run(event.id, event.type, JSON.stringify(event.data), now);",
      '    for (const sub of matchingSubscriptions(db, event.type)) {',
      "      db.prepare('INSERT INTO deliveries(event_id, subscription_id, next_attempt_at) VALUES (?, ?, ?)').run(event.id, sub.id, now);",
      '    }',
      "    db.exec('COMMIT');",
      '  } catch (err) {',
      "    db.exec('ROLLBACK');",
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ["      sendNow(sub.url, event);"],
    hints: ['Deliveries reference the event row by foreign key.'],
    explanation: 'The event row comes first because each delivery references it. All rows commit together, so every matching subscriber gets exactly one delivery row (the `UNIQUE(event_id, subscription_id)` constraint backs that up). A worker sends due deliveries later; sending inline would let a slow receiver slow the API and lose events on a crash.',
    skills: ['background-jobs', TXN],
  }),
  parsonsEx({
    slug: 'parsons-after-attempt', title: 'Decide what happens after a delivery attempt',
    prompt: 'Arrange `afterAttempt`. A 2xx marks the delivery delivered, reaching `maxAttempts` marks it dead, and anything else schedules a retry at `now + base * 2^(attempts - 1)`.',
    lines: [
      'function afterAttempt(delivery, status, now, base, maxAttempts) {',
      '  const attempts = delivery.attempts + 1;',
      "  if (status >= 200 && status < 300) return { status: 'delivered', attempts };",
      "  if (attempts >= maxAttempts) return { status: 'dead', attempts };",
      "  return { status: 'pending', attempts, nextAttemptAt: now + base * 2 ** (attempts - 1) };",
      '}',
    ],
    distractors: ["  return { status: 'pending', attempts, nextAttemptAt: now + base };"],
    hints: ['A successful final attempt must still count as delivered.'],
    explanation: 'The success check comes before the dead check, so a delivery that succeeds on its last allowed attempt is delivered, not dead. Retries back off exponentially. The distractor retries at a fixed interval, which hammers a struggling receiver.',
    skills: ['reliability', 'background-jobs'],
  }),
]);

// ---------------------------------------------------------------- fill in the blanks
const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished query, schema or function from one of the case studies, with a few blanks. Each blank is one decision that makes the design hold: the comparison that prevents overselling, the column an index must lead with, the hash an invite stores.

Type exactly what belongs in each blank. Spacing does not matter. Code blanks are case-sensitive, so type SQL keywords in capitals as the snippet does. Text blanks (prose) ignore case.

### Worked example

\`\`\`sql
SELECT id FROM bookings
WHERE room_id = ? AND start_at ___ ? AND ? ___ end_at;
\`\`\`

The bookings are half-open ranges, and two ranges overlap when each starts before the other ends. Both blanks are \`<\`, strict, because a stay ending at 11:00 must not conflict with one starting at 11:00. Writing \`<=\` is the closed-interval bug that makes back-to-back stays look double-booked.

### Common mistakes

- Typing a whole clause when the blank is one token.
- Lowercase keywords in a code blank when the snippet uses capitals.
- Mixing up the direction of a comparison: "still active" is \`expires_at > now\`, "expired" is \`expires_at <= now\`.
`, [
  fillEx({
    slug: 'fill-conditional-decrement', title: 'The anti-oversell statement',
    prompt: 'Complete the statement so stock never goes below zero, however many buyers race for the same SKU.',
    template: 'UPDATE products SET stock = stock ___ ?\nWHERE sku = ? AND stock ___ ?;',
    blanks: [['-'], ['>=']],
    hints: ['Buying takes units away.', 'A buyer of 3 units needs at least 3 available.'],
    explanation: 'The relative decrement applies to the current value, and `stock >= ?` makes the statement match only when enough units remain. If it matches nothing, `changes` is 0 and the request reports "out of stock".',
    skills: [CONS],
  }),
  fillEx({
    slug: 'fill-flash-sale-math', title: 'Flash-sale estimate', mode: 'text',
    prompt: 'Fill each blank with a number.',
    template: '60,000 orders in 10 minutes is ___ orders per second. With 3 lines per order, that is about ___ stock decrements per second.',
    blanks: [['100'], ['300']],
    hints: ['10 minutes is 600 seconds.'],
    explanation: '60,000 / 600 = 100 orders per second, and each order decrements 3 SKUs, so about 300 conditional updates per second. That is easy for one primary when each is a single short statement.',
    skills: ['capacity-estimation'],
  }),
  fillEx({
    slug: 'fill-status-cas', title: 'Ship only a paid order',
    prompt: 'Complete the compare-and-set so a ship cannot overwrite a cancel that landed first.',
    template: "UPDATE orders SET status = 'shipped', updated_at = ?\nWHERE id = ? AND status = ___;",
    blanks: [["'paid'"]],
    hints: ['Use the status the order must still have, as a SQL string literal.'],
    explanation: 'Including the expected old status means the update applies only if the order is still paid. If a cancel won the race, `changes` is 0 and the ship fails loudly instead of shipping a cancelled order.',
    skills: [CONS],
  }),
  fillEx({
    slug: 'fill-status-check', title: 'Constrain the status column',
    prompt: 'Make the database reject any status outside the state machine.',
    template: "status TEXT NOT NULL DEFAULT 'pending'\n  ___(status ___ ('pending','paid','shipped','cancelled'))",
    blanks: [['CHECK', 'check'], ['IN', 'in']],
    hints: ['A table constraint that tests a condition on every write.'],
    explanation: '`CHECK(status IN (...))` makes the database refuse typos and invented states, a backstop for the transition function in code.',
    skills: [SCHEMA],
  }),
  fillEx({
    slug: 'fill-live-reservations', title: 'Checkout ignores expired reservations',
    prompt: 'Checkout must refuse expired reservations even if the sweeper has not run yet. Select only the ones still active at `now`.',
    template: 'SELECT sku, qty FROM reservations\nWHERE cart_id = ? AND expires_at ___ ?;',
    blanks: [['>']],
    hints: ['Active means the expiry is still in the future.'],
    explanation: '`expires_at > now` selects reservations that have not expired. Enforcing it on the request path means correctness does not depend on when the sweeper last ran.',
  }),
  fillEx({
    slug: 'fill-overlap', title: 'Half-open overlap',
    prompt: 'Complete the overlap test for half-open ranges. Parameters: room id, new end, new start.',
    template: 'SELECT id FROM bookings\nWHERE room_id = ? AND start_at ___ ? AND ? ___ end_at;',
    blanks: [['<'], ['<']],
    hints: ['Each range must start strictly before the other ends.'],
    explanation: 'Strict comparisons are what make back-to-back stays legal: a stay ending at 11:00 and another starting at 11:00 do not overlap. With `<=`, they would.',
    skills: [SCHEMA],
  }),
  fillEx({
    slug: 'fill-anti-join', title: 'Rooms with no conflict',
    prompt: 'Complete the anti-join that lists free rooms.',
    template: "SELECT r.id FROM rooms r\nWHERE r.hotel = ?\n  AND NOT ___ (\n    SELECT 1 FROM bookings b\n    WHERE b.room_id = r.id AND b.start_at < ? AND ? < b.end_at AND b.status = 'confirmed'\n  );",
    blanks: [['EXISTS', 'exists']],
    hints: ['The subquery returns a row when a conflict exists.'],
    explanation: '`NOT EXISTS` keeps rooms whose correlated subquery finds no overlapping booking. It stops at the first conflict it finds, which an index on `(room_id, start_at)` makes cheap.',
    skills: ['sql-joins'],
  }),
  fillEx({
    slug: 'fill-booking-vocab', title: 'Booking vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Bookings are stored as half-___ ranges, so back-to-back stays do not overlap. Times are stored as ___ instants and converted with the hotel\'s zone for display. A short block on a room while the guest pays is called a ___.',
    blanks: [['open'], ['utc'], ['hold']],
    hints: ['These terms come from the booking case study.'],
    explanation: 'Half-open ranges `[start, end)` tile without overlapping. UTC instants avoid ambiguity, and local time is a display concern. A hold blocks the room until `hold_expires_at`, after which it frees itself.',
  }),
  fillEx({
    slug: 'fill-slot-key', title: 'One booking per slot',
    prompt: 'Complete the table so the database itself refuses a second booking for the same resource and slot.',
    template: 'CREATE TABLE slot_bookings(resource TEXT NOT NULL, slot_start INTEGER NOT NULL,\n  guest TEXT NOT NULL, PRIMARY KEY(___, ___));',
    blanks: [['resource'], ['slot_start']],
    hints: ['Which pair of columns must be unique?'],
    explanation: 'A composite primary key on `(resource, slot_start)` means whoever inserts second gets a constraint error, regardless of how application code interleaves. Fixed slots make this the strongest and simplest defense.',
    skills: [CONS, SCHEMA],
  }),
  fillEx({
    slug: 'fill-tenant-index', title: 'An index for a shared schema',
    prompt: 'Index the tracker\'s "tasks by status" query so small tenants do not pay for the biggest one.',
    template: 'CREATE INDEX tasks_ws_status ON tasks(___, status);',
    blanks: [['workspace_id']],
    hints: ['Almost every query filters on the tenant first.'],
    explanation: 'Leading with `workspace_id` confines each query to one tenant\'s slice of the index. An index on `status` alone would mix every tenant\'s rows together.',
    skills: [SCHEMA],
  }),
  fillEx({
    slug: 'fill-invite-hash', title: 'Store the hash, not the token',
    prompt: 'Complete invite creation so a leaked database does not contain working invite links.',
    template: "const tokenHash = createHash('___').update(token).digest('hex');\ndb.prepare('INSERT INTO invites(workspace_id, email, role, token_hash, invited_by, expires_at) VALUES (?, ?, ?, ?, ?, ?)')\n  .run(ws, email, role, ___, by, now + WEEK);",
    blanks: [['sha256'], ['tokenHash']],
    hints: ['The course uses SHA-256.', 'Which variable must reach the database?'],
    explanation: 'Only the SHA-256 hash is stored; the raw token goes in the emailed link. Accepting hashes the presented token and looks up the hash. A random token has enough entropy that a fast hash is safe.',
    skills: ['tokens'],
  }),
  fillEx({
    slug: 'fill-invite-single-use', title: 'Single-use invites',
    prompt: 'Mark the invite used so that two simultaneous accepts cannot both succeed.',
    template: 'UPDATE invites SET accepted_at = ?\nWHERE id = ? AND accepted_at ___;',
    blanks: [['IS NULL', 'is null']],
    hints: ['Unused invites have no acceptance time.'],
    explanation: 'The conditional update only matches an unused invite, so the second of two racing accepts changes zero rows and is refused. Checking `accepted_at` in JavaScript first would be check-then-act.',
    skills: ['tokens', CONS],
  }),
  fillEx({
    slug: 'fill-activity-feed', title: 'Keyset-paginate the activity feed',
    prompt: 'The feed shows newest first and grows at the top. Fetch the page after the cursor.',
    template: 'SELECT id, verb, data, at FROM activity\nWHERE workspace_id = ? AND id ___ ?\nORDER BY id ___\nLIMIT ?;',
    blanks: [['<'], ['DESC', 'desc']],
    hints: ['Older items have smaller ids.'],
    explanation: 'Newest first means descending ids, and the next page holds ids smaller than the last one shown. Unlike OFFSET, new activity at the top cannot shift items between pages. The index on `(workspace_id, id)` serves it.',
    skills: ['pagination'],
  }),
  fillEx({
    slug: 'fill-day-bucket', title: 'UTC day number',
    prompt: 'Compute the UTC day number used as the `daily_sales` key from an epoch-millisecond timestamp.',
    template: 'const day = Math.___(createdAt / ___);',
    blanks: [['floor'], ['86400000', '86_400_000', '24 * 60 * 60 * 1000', '1000 * 60 * 60 * 24']],
    hints: ['How many milliseconds are in a day?', 'An order at 18:00 still belongs to the same day.'],
    explanation: 'There are 86,400,000 ms in a day, and `Math.floor` keeps every instant of a day in the same bucket. `Math.round` would push afternoon orders into the next day.',
    skills: ['timestamps'],
  }),
  fillEx({
    slug: 'fill-csv-quote', title: 'Escape a CSV field',
    prompt: 'Wrap fields containing a quote, comma or newline in double quotes, doubling any inner quotes.',
    template: "if (/[\",\\n]/.test(s)) s = '\"' + s.___(/\"/g, ___) + '\"';",
    blanks: [['replace', 'replaceAll'], ["'\"\"'", '"\\"\\""', '`""`']],
    hints: ['CSV escapes a quote by writing it twice.'],
    explanation: '`s.replace(/"/g, \'""\')` doubles every inner quote, and the surrounding quotes keep commas and newlines inside one field. Naive `join(",")` breaks on the first customer whose name contains a comma.',
    skills: ['injection-defense'],
  }),
  fillEx({
    slug: 'fill-reporting-vocab', title: 'Reporting vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word or number.',
    template: 'POST /exports returns ___ Accepted and inserts a job row. A worker processes the export in ___, saving a cursor after each one. Slow queries are grouped by ___, the query text with literals replaced by ?.',
    blanks: [['202'], ['chunks', 'batches'], ['fingerprint']],
    hints: ['These terms come from the exports and slow-queries lesson.'],
    explanation: '202 tells the client the work was accepted for later. Chunks with a saved cursor make a long export resumable. Fingerprints let you rank query shapes by total time.',
    skills: ['background-jobs', 'observability'],
  }),
  fillEx({
    slug: 'fill-merge-rules', title: 'Three-way merge rules', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'If my value equals the base, take ___. If their value equals the base, take ___. If both changed the key to different values, it is a ___.',
    blanks: [['theirs'], ['mine'], ['conflict']],
    hints: ['Whoever changed a key from the base wins that key.'],
    explanation: 'The base tells you who changed what: an unchanged side defers to the side that changed. When both changed the key differently, the merge keeps the saved value and reports a conflict for a human.',
    skills: [CONS],
  }),
  fillEx({
    slug: 'fill-key-lookup', title: 'Look up an API key',
    prompt: 'Find the candidate key row by its public part, skipping revoked keys.',
    template: 'SELECT id, secret_hash FROM api_keys\nWHERE ___ = ? AND revoked_at ___;',
    blanks: [['prefix'], ['IS NULL', 'is null']],
    hints: ['The public, unique, indexed part of the key.', 'Revoked keys have a revocation time.'],
    explanation: 'The prefix is unique and indexed, so the lookup finds at most one candidate without storing the secret. Filtering `revoked_at IS NULL` makes revocation take effect immediately.',
    skills: ['tokens'],
  }),
  fillEx({
    slug: 'fill-retry-after', title: 'Seconds until the next token',
    prompt: 'A key\'s bucket has `tokens` (less than 1) and refills at `rate` tokens per second. Compute the `Retry-After` value in whole seconds.',
    template: 'const retryAfter = Math.___((1 - tokens) / ___);',
    blanks: [['ceil'], ['rate']],
    hints: ['Rounding down could tell the client to retry too early.'],
    explanation: 'The bucket needs `1 - tokens` more tokens, which takes `(1 - tokens) / rate` seconds. Rounding up guarantees a token is available when the client retries.',
    skills: ['rate-limiting', 'http-semantics'],
  }),
  fillEx({
    slug: 'fill-backoff', title: 'Schedule the next delivery attempt',
    prompt: 'After a failed attempt, schedule the next one with exponential backoff: `base` after the 1st failure, `2 * base` after the 2nd, `4 * base` after the 3rd.',
    template: 'const attempts = delivery.attempts + 1;\nconst nextAttemptAt = now + base * 2 ** (attempts ___ 1);',
    blanks: [['-']],
    hints: ['After the first failure, `attempts` is 1 and the delay should be `base`.'],
    explanation: 'With `attempts - 1` as the exponent, the delays are base, 2·base, 4·base and so on. Production code also caps the delay and adds jitter, and gives up into the dead-letter state after the maximum number of attempts.',
    skills: ['reliability'],
  }),
]);

// ---------------------------------------------------------------- spot the bug
const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes from one of the case studies, with a symptom: two buyers racing, a guest who cannot book a back-to-back stay, a dashboard that disagrees with the orders table. Trace the code with that scenario and click the line that **causes** the failure. Some snippets need two lines changed; the prompt says so.

Most of these bugs pass a single-user test. They appear only with two requests at once, a crash at the wrong moment, a day with daylight saving time, or data from a hostile user.

### Worked example

\`\`\`js
function confirmHold(db, bookingId, now) {
  const r = db.prepare("UPDATE bookings SET status = 'confirmed' WHERE id = ? AND status = 'held'").run(bookingId);
  return r.changes === 1;
}
\`\`\`

Symptom: a guest pays 20 minutes after their 10-minute hold expired, and the room is now double-booked. Trace it: after expiry the hold no longer blocks the room, so someone else booked it. The UPDATE on line 2 still matches, because it only checks \`status = 'held'\`. The fix belongs on line 2: add \`AND hold_expires_at > ?\` and bind \`now\`. The unused \`now\` parameter was the clue.

### Common mistakes

- Clicking where the wrong value shows up (the return, the response) instead of where it is created.
- Trusting a check that runs in a different statement from the write. Under concurrency, the world changes in between.
`, [
  spotEx({
    slug: 'spot-stock-no-guard', title: 'The last mug, twice',
    prompt: 'Stock is 1. Two buyers interleave: A reads 1, B reads 1, A updates, B updates. B gets `CHECK constraint failed: stock >= 0` instead of a clean `false`. Click the buggy line.',
    code: code`
      function takeStock(db, sku, qty) {
        const p = db.prepare('SELECT stock FROM products WHERE sku = ?').get(sku);
        if (p.stock < qty) return false;
        const r = db.prepare('UPDATE products SET stock = stock - ? WHERE sku = ?').run(qty, sku);
        return r.changes === 1;
      }`,
    bugLines: [4],
    hints: ['Both buyers passed the check on line 3 with the same stale value.'],
    explanation: 'The check on line 3 used a value read before the other buyer\'s write, so the UPDATE on line 4 runs anyway; only the table\'s CHECK constraint stops stock going negative. Adding `AND stock >= ?` to line 4 makes check and write one statement, so B changes zero rows and returns `false`. Lines 2-3 then become optional.',
    skills: [BUG, CONS],
  }),
  spotEx({
    slug: 'spot-client-price', title: 'Mugs for one cent', difficulty: 1,
    prompt: 'A customer edits the checkout request to send `priceCents: 1` for each line, and their order total comes out as a few cents. Click the buggy line.',
    code: code`
      function orderTotal(db, lines) {
        let total = 0;
        for (const line of lines) {
          const p = db.prepare('SELECT price_cents FROM products WHERE sku = ?').get(line.sku);
          if (!p) throw new Error('unknown sku ' + line.sku);
          total += line.priceCents * line.qty;
        }
        return total;
      }`,
    bugLines: [6],
    hints: ['The real price was loaded. Is it used?'],
    explanation: 'Line 6 multiplies by the price the client sent instead of `p.price_cents` from the database. Prices and totals must always be computed on the server; the same server price is what gets snapshotted into `order_lines`.',
    skills: [BUG, 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-ship-no-cas', title: 'A cancelled order ships',
    prompt: 'A customer cancels a paid order at the same moment the warehouse ships it. The cancel commits between the SELECT and the UPDATE, and the order ends up `shipped`. Click the buggy line.',
    code: code`
      function shipOrder(db, orderId, now) {
        const o = db.prepare('SELECT status FROM orders WHERE id = ?').get(orderId);
        if (o.status !== 'paid') throw new Error('cannot ship ' + o.status);
        const r = db.prepare("UPDATE orders SET status = 'shipped', updated_at = ? WHERE id = ?").run(now, orderId);
        if (r.changes === 0) throw new Error('concurrent update');
      }`,
    bugLines: [4],
    hints: ['The check on line 3 used an old read. Does the write repeat the check?'],
    explanation: 'Line 4 updates by id only, so it overwrites the cancel. Adding `AND status = \'paid\'` makes it a compare-and-set: if the cancel won, `changes` is 0 and line 5 finally does its job.',
    skills: [BUG, CONS],
  }),
  spotEx({
    slug: 'spot-terminal-transition', title: 'Cancelling a shipped order',
    prompt: '`nextStatus("shipped", "cancel")` returns `"cancelled"`. Shipped orders are terminal: the customer must start a return instead. Click the buggy line.',
    code: code`
      const TRANSITIONS = {
        pending: { pay: 'paid', cancel: 'cancelled', expire: 'cancelled' },
        paid: { ship: 'shipped', cancel: 'cancelled' },
        shipped: { cancel: 'cancelled' },
      };
      function nextStatus(status, event) {
        const to = TRANSITIONS[status]?.[event];
        if (!to) throw new Error('cannot ' + event + ' a ' + status + ' order');
        return to;
      }`,
    bugLines: [4],
    hints: ['Which states should have no outgoing transitions at all?'],
    explanation: 'Line 4 gives the terminal `shipped` state an outgoing `cancel` transition. Removing it makes the lookup return `undefined`, so line 8 throws a clear error. With rules as data, the bug and the fix are both one line in one place.',
    skills: [BUG, 'reducers'],
  }),
  spotEx({
    slug: 'spot-checkout-trusts-sweeper', title: 'Checking out an expired cart',
    prompt: 'A cart\'s reservations expired five minutes ago, but the sweeper has not run yet. Checkout still accepts the cart and its stale reservations. Click the buggy line.',
    code: code`
      function activeReservations(db, cartId, now) {
        return db.prepare('SELECT sku, qty FROM reservations WHERE cart_id = ?').all(cartId);
      }`,
    bugLines: [2],
    hints: ['One parameter is never used.'],
    explanation: 'Line 2 ignores `now`, so it returns expired rows the sweeper has not removed yet. Adding `AND expires_at > ?` enforces expiry on the request path, so correctness never depends on the sweeper\'s timing.',
    skills: [BUG],
  }),
  spotEx({
    slug: 'spot-overlap-closed', title: 'Back-to-back stays rejected',
    prompt: 'A room is booked for `[100, 200)`. A guest tries to book `[200, 300)`, starting exactly when the first stay ends, and the query reports a conflict. Click the two buggy lines.',
    code: code`
      const conflicts = db.prepare(
        'SELECT id FROM bookings WHERE room_id = ? ' +
        'AND start_at <= ? ' +
        'AND ? <= end_at ' +
        "AND status = 'confirmed'"
      ).all(roomId, end, start);`,
    bugLines: [3, 4],
    hints: ['Bookings are half-open ranges.', 'Is 200 < 200?'],
    explanation: 'Lines 3 and 4 use closed comparisons, so `200 <= 200` counts touching ranges as overlapping. Half-open ranges need strict `<` on both lines; then `[100, 200)` and `[200, 300)` no longer conflict, while real overlaps still do.',
    skills: [BUG, SCHEMA],
  }),
  spotEx({
    slug: 'spot-overlap-params', title: 'A conflict the query misses',
    prompt: 'A room is booked for `[100, 200)`. A request for `[50, 150)` clearly overlaps, but the conflict query returns no rows. Click the buggy line.',
    code: code`
      function findConflicts(db, roomId, start, end) {
        return db.prepare(
          "SELECT id FROM bookings WHERE room_id = ? AND start_at < ? AND ? < end_at AND status = 'confirmed'"
        ).all(roomId, start, end);
      }`,
    bugLines: [4],
    hints: ['Which value should `start_at` be compared with?'],
    explanation: 'The SQL is right but line 4 binds the parameters in the wrong order: `start_at < 50` is false, so the overlap is missed. The new **end** goes with `start_at` and the new **start** with `end_at`: `.all(roomId, end, start)`.',
    skills: [BUG, SCHEMA],
  }),
  spotEx({
    slug: 'spot-confirm-expired-hold', title: 'Paying for someone else\'s room',
    prompt: 'A guest\'s hold expired at 1,000. At 1,500 another guest booked the room. At 2,000 the first guest\'s payment arrives, `confirmHold(db, id, 2000)` returns `true`, and the room is double-booked. Click the buggy line.',
    code: code`
      function confirmHold(db, bookingId, now) {
        const r = db.prepare("UPDATE bookings SET status = 'confirmed', hold_expires_at = NULL WHERE id = ? AND status = 'held'").run(bookingId);
        return r.changes === 1 ? { ok: true } : { ok: false, reason: 'hold expired' };
      }`,
    bugLines: [2],
    hints: ['When does a hold stop counting as active?'],
    explanation: 'Line 2 confirms any held booking, even one whose hold already expired and stopped blocking the room. Adding `AND hold_expires_at > ?` with `now` bound refuses late confirmations; the payment is then refunded or the guest is offered another room.',
    skills: [BUG, CONS],
  }),
  spotEx({
    slug: 'spot-fixed-offset', title: 'Check-in an hour early in summer',
    prompt: 'A New York hotel stores `offsetMinutes: -300`. In July, a check-in at 19:00 UTC displays as `14:00`, but local time is 15:00. Click the buggy line.',
    code: code`
      function hotelLocalTime(utcMs, hotel) {
        const local = new Date(utcMs + hotel.offsetMinutes * 60000);
        return local.toISOString().slice(11, 16);
      }`,
    bugLines: [2],
    hints: ['Is New York always UTC-5?'],
    explanation: 'Line 2 applies one fixed offset all year. New York is UTC-4 in summer, so the offset must be looked up for the instant being converted, from the zone\'s transition table (the IANA database in real systems).',
    skills: [BUG, 'timestamps'],
  }),
  spotEx({
    slug: 'spot-membership-unscoped', title: 'Admin everywhere',
    prompt: 'Ana is an admin in `acme` and a viewer in `globex`. In globex she is allowed to delete projects. Click the buggy line.',
    code: code`
      function authorizeMember(db, workspaceId, userId, action) {
        const m = db.prepare('SELECT role FROM memberships WHERE user_id = ?').get(userId);
        if (!m) return { status: 404 };
        if (!can(m.role, action)) return { status: 403 };
        return { status: 200, role: m.role };
      }`,
    bugLines: [2],
    hints: ['A user can have several membership rows.'],
    explanation: 'Line 2 finds any membership for the user, here her acme admin row, and ignores `workspaceId`. Filtering `WHERE workspace_id = ? AND user_id = ?` uses the role she has in the workspace being accessed.',
    skills: [BUG, AUTHZ],
  }),
  spotEx({
    slug: 'spot-invite-raw-token', title: 'Working links in a leaked backup',
    prompt: 'A database backup leaks, and an attacker joins workspaces by pasting values from the `token_hash` column into invite links. Click the buggy line.',
    code: code`
      function createInvite(db, ws, email, role, by, token, now) {
        const tokenHash = createHash('sha256').update(token).digest('hex');
        db.prepare('INSERT INTO invites(workspace_id, email, role, token_hash, invited_by, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
          .run(ws, email, role, token, by, now + 7 * 86400000);
        return token;
      }`,
    bugLines: [4],
    hints: ['The hash is computed. Is it the value stored?'],
    explanation: 'Line 4 binds the raw `token` into the `token_hash` column, so the database holds working secrets. Binding `tokenHash` means a leak reveals only hashes, which cannot be turned back into links.',
    skills: [BUG, 'tokens'],
  }),
  spotEx({
    slug: 'spot-activity-after-commit', title: 'Gaps in the activity feed',
    prompt: 'The process crashed right after a status change. The task shows `done`, but the activity feed never mentions it. Click the two lines that must swap.',
    code: code`
      function setStatus(db, ws, actor, id, status, now) {
        db.exec('BEGIN');
        const t = db.prepare('SELECT status FROM tasks WHERE workspace_id = ? AND id = ?').get(ws, id);
        db.prepare('UPDATE tasks SET status = ? WHERE workspace_id = ? AND id = ?').run(status, ws, id);
        db.exec('COMMIT');
        db.prepare('INSERT INTO activity(workspace_id, actor_id, verb, entity, entity_id, data, at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(ws, actor, 'task.status', 'task', String(id), JSON.stringify({ from: t.status, to: status }), now);
      }`,
    bugLines: [5, 6],
    hints: ['Which write is outside the transaction?'],
    explanation: 'The activity insert on line 6 runs after the COMMIT on line 5, so a crash between them leaves a change with no history. Swapping them puts the activity row inside the transaction, and the feed can never disagree with the data. (Production code would also wrap this in try/catch with ROLLBACK.)',
    skills: [BUG, TXN],
  }),
  spotEx({
    slug: 'spot-refund-sign', title: 'Refunds increase revenue', difficulty: 1,
    prompt: 'After refunding a $50 order, that day\'s revenue on the dashboard goes **up** by $50. Click the buggy line.',
    code: code`
      function refundSummary(db, order) {
        const day = Math.floor(order.created_at / 86400000);
        db.prepare('UPDATE daily_sales SET orders = orders - 1, revenue_cents = revenue_cents + ? WHERE day = ?')
          .run(order.amount_cents, day);
      }`,
    bugLines: [3],
    hints: ['The order count goes down. What about revenue?'],
    explanation: 'Line 3 decrements the order count but adds the refunded amount to revenue. It must subtract: `revenue_cents = revenue_cents - ?`. Refunds change past days, which is why summaries need both correct write paths and a drift check against the raw orders.',
    skills: [BUG],
  }),
  spotEx({
    slug: 'spot-export-cursor-count', title: 'An export that never ends',
    prompt: 'Orders 1-6, chunk size 2. The export\'s output reads ids 1, 2, 3, 4, 3, 4, 3, 4... and the job never finishes. Click the buggy line.',
    code: code`
      function exportChunk(db, job, size) {
        const rows = db.prepare('SELECT id, customer, amount_cents FROM orders WHERE id > ? ORDER BY id LIMIT ?').all(job.cursor, size);
        if (rows.length === 0) return false;
        const csv = rows.map((r) => [r.id, r.customer, r.amount_cents].map(csvField).join(',')).join('\\n') + '\\n';
        db.prepare('UPDATE export_jobs SET cursor = ?, output = output || ? WHERE id = ?').run(rows.length, csv, job.id);
        return true;
      }`,
    bugLines: [5],
    hints: ['What value is saved as the cursor?'],
    explanation: 'Line 5 saves `rows.length` (always 2) as the cursor. That happens to be right after the first chunk, but after the second chunk the cursor drops back to 2, so ids 3 and 4 repeat forever. The cursor must be the last exported id, `rows.at(-1).id`, which the keyset query on line 2 expects.',
    skills: [BUG, 'pagination'],
  }),
  spotEx({
    slug: 'spot-csv-formula-dash', title: 'A formula that slips through',
    prompt: 'A customer named `-2+3+cmd|calc` appears in a CSV export, and the spreadsheet treats the cell as a formula. Click the buggy line.',
    code: code`
      function csvField(value) {
        let s = value === null || value === undefined ? '' : String(value);
        if (/^[=+@]/.test(s)) s = "'" + s;
        if (/[",\\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
        return s;
      }`,
    bugLines: [3],
    hints: ['Which leading characters do spreadsheets treat as formulas?'],
    explanation: 'Line 3\'s character class misses `-`. Spreadsheets treat cells starting with `=`, `+`, `-` or `@` as formulas, so the guard must be `/^[=+\\-@]/`.',
    skills: [BUG, 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-merge-branches', title: 'A merge that undoes both edits',
    prompt: 'Base `{ email: "a@old", stage: "lead" }`. Ana saved `email: "a@new"` (theirs). Ben, based on the base, changed `stage: "won"` (mine). The merge returns `{ email: "a@old", stage: "lead" }`, losing both edits. Click the two buggy lines.',
    code: code`
      function mergeKey(base, mine, theirs) {
        const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
        if (same(mine, theirs)) return { value: mine };
        if (same(mine, base)) return { value: mine };
        if (same(theirs, base)) return { value: theirs };
        return { value: theirs, conflict: true };
      }`,
    bugLines: [4, 5],
    hints: ['If my value equals the base, who changed the key?'],
    explanation: 'When mine equals the base, only they changed the key, so line 4 must take **theirs**. When theirs equals the base, only I changed it, so line 5 must take **mine**. As written, each branch keeps the unchanged side, which reverts every one-sided edit.',
    skills: [BUG, CONS],
  }),
  spotEx({
    slug: 'spot-merge-key-union', title: 'A new field disappears',
    prompt: 'Ana added `phone: "555"` (theirs). Ben, based on the base, changed `stage` (mine). The merged record has Ben\'s stage but no `phone`. Click the buggy line.',
    code: code`
      function threeWayMerge(base, mine, theirs) {
        const merged = {};
        const conflicts = [];
        for (const key of Object.keys(mine)) {
          const r = mergeKey(base[key], mine[key], theirs[key]);
          if (r.conflict) conflicts.push(key);
          if (r.value !== undefined) merged[key] = r.value;
        }
        return { merged, conflicts };
      }`,
    bugLines: [4],
    hints: ['Which keys does the loop visit?'],
    explanation: 'Line 4 loops over `mine` only, so keys that exist only in theirs (or only in the base) are never merged. The loop must cover the union: `new Set([...Object.keys(base), ...Object.keys(mine), ...Object.keys(theirs)])`.',
    skills: [BUG, CONS],
  }),
  spotEx({
    slug: 'spot-revoked-key', title: 'A revoked key still works',
    prompt: 'A customer revokes a leaked API key in the dashboard (`revoked_at` is set), but requests with that key keep succeeding. Click the buggy line.',
    code: code`
      function authenticateKey(db, key) {
        const m = /^bf_(live|test)_([a-z0-9]{8})_([A-Za-z0-9]{24,})$/.exec(key);
        if (!m) return null;
        const row = db.prepare('SELECT id, secret_hash FROM api_keys WHERE prefix = ?').get(m[2]);
        if (!row) return null;
        return timingSafeEqual(createHash('sha256').update(m[3]).digest(), Buffer.from(row.secret_hash, 'hex')) ? row.id : null;
      }`,
    bugLines: [4],
    hints: ['Where should revocation be enforced?'],
    explanation: 'The lookup on line 4 ignores `revoked_at` (and `expires_at`). Adding `AND revoked_at IS NULL` makes revocation effective on the very next request.',
    skills: [BUG, 'tokens'],
  }),
  spotEx({
    slug: 'spot-bucket-no-cap', title: 'A burst after a quiet night',
    prompt: 'A key\'s bucket has capacity 10 and refills 1 token per second. After 8 idle hours, a script fires 28,810 requests in a row and every one is allowed. Click the buggy line.',
    code: code`
      function takeToken(bucket, now, rate, capacity) {
        bucket.tokens = bucket.tokens + ((now - bucket.updatedAt) / 1000) * rate;
        bucket.updatedAt = now;
        if (bucket.tokens < 1) return false;
        bucket.tokens -= 1;
        return true;
      }`,
    bugLines: [2],
    hints: ['`capacity` is a parameter. Where is it used?'],
    explanation: 'Line 2 refills without a ceiling, so idle time banks unlimited tokens. Wrapping it in `Math.min(capacity, ...)` limits any burst to the bucket size, which is the whole point of a token bucket.',
    skills: [BUG, 'rate-limiting'],
  }),
  spotEx({
    slug: 'spot-sign-serialization', title: 'Every signature rejected',
    prompt: 'Every receiver rejects every webhook with "invalid signature", even though secrets match and clocks are in sync. Click the buggy line.',
    code: code`
      function buildDelivery(event, secret, now) {
        const body = JSON.stringify(event);
        const ts = Math.floor(now / 1000);
        const sig = createHmac('sha256', secret).update(ts + '.' + body).digest('hex');
        return { headers: { 'webhook-id': event.id, 'webhook-signature': 't=' + ts + ',v1=' + sig }, body: JSON.stringify(event, null, 2) };
      }`,
    bugLines: [5],
    hints: ['Are the signed bytes the same as the sent bytes?'],
    explanation: 'Line 5 sends a pretty-printed serialization, different bytes from the compact `body` that was signed. Serialize once and send exactly the signed string: `body: body`.',
    skills: [BUG],
  }),
]);

// ---------------------------------------------------------------- matching
const matching = lesson('matching', 'Matching', `
## Connect failures to mitigations

Most matching sets in this lab pair a **failure** seen in one of the case studies with the **mitigation** that prevents it. Others pair a situation with its outcome: a state-machine event with its next state, a merge input with its result, a field with its conflict strategy. Linking them side by side helps you tell apart mechanisms that sound alike.

### Worked example

Match three booking failures: *back-to-back stays rejected*, *rooms look sold out after holds lapse*, *check-in time off by an hour in summer*.

- Rejecting stays that only touch is a boundary problem, so the cause is **closed intervals** (\`<=\`); the fix is half-open ranges with \`<\`.
- Rooms that stay blocked after a hold lapses mean the query counts **expired holds as active**; the fix is \`hold_expires_at > now\` in the active-booking rule.
- An hour off only in summer is a **daylight saving** problem: a fixed UTC offset instead of the hotel's time zone rules.

Notice how the symptom's detail (touching ranges, "after holds lapse", "only in summer") points straight at the mechanism.

### Common mistakes

- Matching on a shared word ("expired", "cache") instead of the actual mechanism.
- Guessing early. Place the pairs you are sure of first, then reason about the rest.
`, [
  matchEx({
    slug: 'match-shop-failures', title: 'Shop failures and fixes', difficulty: 2,
    prompt: 'Match each e-commerce failure with the mitigation that prevents it.',
    pairs: [['Two buyers both get the last unit', 'Conditional decrement with stock >= qty'], ['A second writer overwrites stock with a stale number', 'Relative update: stock = stock - qty'], ['The third SKU fails and the first two stay reserved', 'Reserve the whole cart in one transaction'], ['A customer pays a price they typed in', 'Read prices from products on the server'], ['A cancel and a ship race on one order', 'Expected old status in the UPDATE WHERE'], ['An expired cart checks out before the sweeper runs', 'Checkout filters expires_at > now']],
    hints: ['Each fix moves a decision into the database or onto the request path.'],
    explanation: 'Overselling and lost updates are fixed by conditional, relative updates. Partial reservations need a transaction, prices must come from the server, status races need compare-and-set, and expiry must be enforced at checkout rather than left to a background job.',
    skills: [CONS],
  }),
  matchEx({
    slug: 'match-order-transitions', title: 'The order state machine',
    prompt: 'Match each state and event with the result.',
    pairs: [['pending + pay', 'paid'], ['paid + ship', 'shipped'], ['pending + expire', 'cancelled'], ['shipped + cancel', 'rejected: start a return instead'], ['cancelled + pay', 'rejected: the order is closed']],
    hints: ['Shipped and cancelled are terminal states.'],
    explanation: 'Pending orders can be paid, cancelled or expired; paid orders can ship or be cancelled. Shipped and cancelled are terminal, so every event on them is rejected with a clear message.',
    skills: ['reducers'],
  }),
  matchEx({
    slug: 'match-booking-terms', title: 'Booking vocabulary',
    prompt: 'Match each term from the booking case study with its meaning.',
    pairs: [['Half-open range', 'Includes its start, excludes its end'], ['Active booking', 'Confirmed, or held with an unexpired hold'], ['Hold', 'Blocks the room for a few minutes while the guest pays'], ['Anti-join', 'Rows with no matching row in another table'], ['Transition table', 'When a zone\'s UTC offset changes'], ['UTC instant', 'A point in time with no local zone attached']],
    explanation: 'These are the building blocks of the booking design: half-open ranges for clean overlaps, an active rule driven by time, holds for the payment window, NOT EXISTS for availability, and UTC storage with zone rules for display.',
  }),
  matchEx({
    slug: 'match-double-booking-defenses', title: 'Double-booking defenses', difficulty: 2,
    prompt: 'Match each situation with the defense that fits it.',
    pairs: [['Fixed appointment slots', 'PRIMARY KEY(resource, slot_start)'], ['Arbitrary ranges on Postgres', 'An exclusion constraint on the time range'], ['SQLite with one writer at a time', 'BEGIN IMMEDIATE around check and insert'], ['Postgres, serializing one room', 'SELECT ... FOR UPDATE on the room row'], ['An in-memory lock in each app server', 'Fails once several servers run']],
    hints: ['The strongest defenses are enforced by the database itself.'],
    explanation: 'Keys and exclusion constraints let the database refuse the second booking outright. Serializing writers per room works when ranges cannot be expressed as keys. Locks inside one process do nothing for requests on another server.',
    skills: [CONS],
  }),
  matchEx({
    slug: 'match-booking-bugs', title: 'Booking symptoms and causes', difficulty: 2,
    prompt: 'Match each booking symptom with its cause.',
    pairs: [['Back-to-back stays are rejected', 'Closed intervals with <='], ['Rooms look sold out after holds lapse', 'Expired holds counted as active'], ['Check-in shows an hour off in summer', 'One fixed UTC offset all year'], ['Times shift when the app moves to a new server', 'Converting with the server time zone'], ['Two guests book the same room at once', 'Check-then-insert with no constraint'], ['An overlap on one side is missed', 'Start and end parameters swapped']],
    explanation: 'Each symptom points to one mechanism: interval boundaries, the active-booking rule, zone rules, the conversion zone, missing database enforcement, or parameter order in the overlap test.',
    skills: [BUG],
  }),
  matchEx({
    slug: 'match-tracker-defenses', title: 'Tracker threats and defenses', difficulty: 2,
    prompt: 'Match each multi-tenant risk with its defense.',
    pairs: [['A guessed task id reads another company\'s task', 'Scoped repository with WHERE workspace_id'], ['A task is linked to another workspace\'s project', 'Composite foreign key with workspace_id'], ['Small tenants slow down because of one huge tenant', 'Indexes that lead with workspace_id'], ['A leaked backup yields working invite links', 'Store only sha256 of each token'], ['One invite link is accepted twice', 'UPDATE ... WHERE accepted_at IS NULL'], ['Two creates both slip under the plan limit', 'Check the limit inside the insert transaction']],
    explanation: 'Tenant isolation is enforced in the repository and the schema, fairness through tenant-first indexes, invite safety through hashing and single-use updates, and plan limits by checking inside the same transaction as the insert.',
    skills: [AUTHZ],
  }),
  matchEx({
    slug: 'match-plan-limits', title: 'Plan limits',
    prompt: 'Match each plan with its limits in the tracker case study.',
    pairs: [['free', '3 members, 2 projects'], ['pro', '25 members, 50 projects'], ['enterprise', 'Unlimited (stored as null)']],
    explanation: 'Limits live in one table of data. `null` means unlimited, so the check skips enterprise workspaces instead of comparing against a magic large number.',
  }),
  matchEx({
    slug: 'match-summary-strategies', title: 'Keeping reports fresh', difficulty: 2,
    prompt: 'Match each reporting technique with its tradeoff or role.',
    pairs: [['Summary updated in the write transaction', 'Always exact, but a hot row on busy days'], ['Incremental refresh from a watermark', 'Cheap writes, slightly stale dashboard'], ['Rebuild from the orders table', 'The repair path when a summary is wrong'], ['Drift check', 'Detects days where summary and raw data disagree'], ['Raw GROUP BY on every dashboard load', 'Fine at first, scans billions of rows later']],
    explanation: 'Summaries trade freshness against write cost. Whichever you choose, derived data drifts, so a drift check and a rebuild from the source of truth are part of the design.',
    skills: [TXN],
  }),
  matchEx({
    slug: 'match-export-failures', title: 'Exports and slow queries', difficulty: 2,
    prompt: 'Match each problem with its fix.',
    pairs: [['The export hits the load balancer timeout', 'A background job that returns 202'], ['A crash restarts the export from zero', 'Save a cursor after each chunk'], ['Each chunk is slower than the last', 'Keyset WHERE id > cursor, not OFFSET'], ['A customer name with a comma splits a column', 'Quote the field and double inner quotes'], ['A name like =HYPERLINK(...) runs as a formula', 'Prefix the cell with a single quote'], ['Not sure which slow query to fix first', 'Rank fingerprints by total time']],
    explanation: 'Long exports belong in resumable, chunked jobs with keyset cursors. CSV needs both quoting and a formula-injection guard. Slow-query work starts from total time per fingerprint, not the single worst run.',
    skills: ['background-jobs'],
  }),
  matchEx({
    slug: 'match-merge-outcomes', title: 'Three-way merge outcomes', difficulty: 2,
    prompt: 'For one key, match the base / mine / theirs values with the merge result.',
    pairs: [['base "lead", mine "lead", theirs "won"', 'Take theirs'], ['base "lead", mine "won", theirs "lead"', 'Take mine'], ['base "lead", mine "won", theirs "won"', 'Same value on both sides'], ['base "lead", mine "won", theirs "lost"', 'Conflict: keep theirs and report it'], ['base "x", mine missing, theirs "x"', 'Delete the key']],
    hints: ['Whoever changed the key from the base wins it.'],
    explanation: 'A side equal to the base did not change the key, so the other side wins. Equal changes agree. Different changes are a conflict that keeps the saved value. When I deleted a key nobody else touched, the merged result is `undefined`, which means the key is removed.',
    skills: [CONS],
  }),
  matchEx({
    slug: 'match-field-strategies', title: 'Conflict strategy per field',
    prompt: 'Match each kind of field with a sensible conflict strategy.',
    pairs: [['Presence status or "last viewed at"', 'Last writer wins'], ['Independent fields edited by different people', 'Three-way merge'], ['Tags', 'Merge adds and removes as a set'], ['A counter', 'Add both deltas'], ['A notes field both users rewrote', 'Ask a human to resolve']],
    explanation: 'Only the latest value matters for presence, so LWW is fine. Independent fields merge cleanly, sets merge by operations, counters by deltas. Two rewrites of the same text cannot be merged automatically.',
    skills: [CONS],
  }),
  matchEx({
    slug: 'match-api-platform', title: 'API platform mechanisms', difficulty: 2,
    prompt: 'Match each mechanism with the problem it solves.',
    pairs: [['Public key prefix', 'Indexed lookup and secret scanning'], ['Storing only the secret hash', 'A leaked database holds no working keys'], ['timingSafeEqual', 'Response time reveals nothing'], ['Token bucket per key', 'One script cannot starve other customers'], ['webhook-id header', 'Receivers can dedupe redeliveries'], ['Pinned payload version', 'Old integrations keep their shape'], ['Dead letter plus redrive', 'Recover once a receiver is fixed']],
    explanation: 'Keys are designed for safe lookup and safe storage, limits are per customer, and webhook delivery is built for at-least-once semantics, schema evolution and long outages.',
    skills: ['tokens', 'reliability'],
  }),
]);

// ---------------------------------------------------------------- worked examples
const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved case

A worked example walks through an expert solution one step at a time. Here each one is a slice of a case study: estimating a flash sale, deriving the overlap query, walking a three-way merge, designing an API key. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively. When your prediction is wrong, find the fact you were missing; that fact is the lesson.

### Worked example

This lesson's exercises *are* the worked examples. Try this routine on each one:

1. Read the requirement and name the non-functional rule that cannot bend (no overselling, no double bookings, tenant isolation, no silent lost updates).
2. At each checkpoint, commit to an answer before you look.
3. At the end, say in one sentence which mechanism enforces the rule, and where it lives (a statement, a constraint, a transaction, a job).

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Remembering the final code but not the requirement it protects. Design reviews start from the requirement.
`, [
  stepsEx({
    slug: 'worked-flash-sale', title: 'Sizing and securing a flash sale',
    prompt: 'Goal: a shop expects 60,000 orders in a 10-minute flash sale, about 3 lines per order, mostly on a few hot SKUs. Never sell more units than exist.',
    steps: [
      { text: 'Estimate first. 10 minutes is 600 seconds.',
        question: 'Roughly how many stock decrements per second?', options: ['About 30', 'About 300', 'About 3,000'], answer: 1 },
      { text: '60,000 / 600 = 100 orders per second, times 3 lines = about 300 decrements per second. One primary can do that, if each decrement is short. The current code reads stock, compares in JavaScript, then writes `stock - qty`.',
        question: 'What goes wrong at 300 per second on a hot SKU?', options: ['Nothing, because the stock check in code already prevents any overselling at all', 'Two requests read the same stock, both pass, and units are oversold or lost', 'The database refuses concurrent reads'], answer: 1 },
      { text: 'Read-think-write is check-then-act: both requests see the same value. Replace it with one statement: `UPDATE products SET stock = stock - ? WHERE sku = ? AND stock >= ?`.',
        question: 'How does the code know a buyer lost the race for the last unit?', options: ['The UPDATE throws', '`changes` is 0', 'It re-reads the stock afterwards'], answer: 1 },
      { text: 'Final design: one conditional, relative decrement per line, all lines of an order in one short transaction, `CHECK(stock >= 0)` as a backstop, and prices read from `products` on the server. No network calls inside the transaction, so locks on hot rows are held for microseconds.' },
    ],
    hints: ['The estimate tells you the load is fine; the race tells you the code is not.'],
    explanation: 'The flash-sale load is modest for one database, but read-think-write on hot rows breaks the core requirement. A conditional relative UPDATE makes the database decide atomically, and short transactions keep hot rows available.',
    skills: ['capacity-estimation', CONS],
  }),
  stepsEx({
    slug: 'worked-cancel-vs-ship', title: 'A cancel racing a ship',
    prompt: 'Goal: an order is `paid`. The customer clicks Cancel at the same moment the warehouse scans it for shipping. Exactly one must win, and the history must say which.',
    steps: [
      { text: 'Both handlers read `status = \'paid\'`, both pass their checks, and both run `UPDATE orders SET status = ? WHERE id = ?`.',
        question: 'What is the final status?', options: ['Whichever UPDATE ran last', 'Always cancelled', 'An error is raised by SQLite'], answer: 0 },
      { text: 'Last writer wins, so the order may ship after the customer was told it was cancelled. Put the expected old status in the WHERE: `... WHERE id = ? AND status = \'paid\'`.',
        question: 'The cancel commits first. What does the ship UPDATE report?', options: ['`changes = 1`', '`changes = 0`'], answer: 1 },
      { text: 'The ship matches nothing and throws "concurrent update"; the warehouse UI shows the order was cancelled. The cancel also has to restock.',
        question: 'Where does the restock happen?', options: ['In a separate request sent after the cancel has been committed and acknowledged', 'In the same transaction as the status change and its order_events row', 'In the nightly sweeper'], answer: 1 },
      { text: 'Final design: the status change, an `order_events` row (from, to, at) and the restock all commit in one transaction, guarded by compare-and-set on the old status. A crash can never restock twice or not at all, and the event log records exactly which transition won.' },
    ],
    hints: ['Use the status itself as a version.'],
    explanation: 'Compare-and-set on the status turns a silent last-writer-wins race into a clean failure for the loser. Writing the event row and the restock in the same transaction keeps history and stock consistent with the status.',
    skills: [CONS, TXN],
  }),
  stepsEx({
    slug: 'worked-overlap-derivation', title: 'Deriving the overlap query',
    prompt: 'Goal: find bookings for one room that overlap a requested half-open range `[start, end)`.',
    steps: [
      { text: 'List the cases where an existing booking `[s, e)` does **not** overlap: it ends at or before the new start (`e <= start`), or it starts at or after the new end (`s >= end`).',
        question: 'What is "overlap" then?', options: ['`e <= start OR s >= end`', 'NOT (`e <= start OR s >= end`), which is `s < end AND start < e`', '`s >= start AND e <= end`, meaning the existing booking lies fully inside the new one'], answer: 1 },
      { text: 'Negating the two "no overlap" cases gives `s < end AND start < e`: each range starts before the other ends. In SQL: `start_at < ? AND ? < end_at`.',
        question: 'With placeholders in that order, which values are bound?', options: ['start, then end', 'end, then start'], answer: 1 },
      { text: 'The first placeholder compares with `start_at`, so it gets the new **end**; the second gets the new **start**. Now check the boundary: existing `[100, 200)`, new `[200, 300)`.',
        question: 'Do they overlap under this rule?', options: ['Yes, they share 200', 'No, because 200 < 200 is false'], answer: 1 },
      { text: 'Final query:\n\n```sql\nSELECT id FROM bookings\nWHERE room_id = ? AND start_at < ? AND ? < end_at\n  AND (status = \'confirmed\' OR (status = \'held\' AND hold_expires_at > ?))\n```\n\nBound as `(roomId, end, start, now)`. The index on `(room_id, start_at)` lets the database jump to one room\'s bookings.' },
    ],
    hints: ['It is easier to describe when two ranges do not overlap.'],
    explanation: 'Overlap is the negation of "ends before" or "starts after", which simplifies to two strict comparisons. Strictness keeps back-to-back stays legal, and the active-booking filter ignores cancelled bookings and expired holds.',
    skills: [SCHEMA],
  }),
  stepsEx({
    slug: 'worked-hold-flow', title: 'Hold, pay, confirm',
    prompt: 'Goal: a guest holds a room for 10 minutes while paying. If payment does not finish, the room frees itself. Two guests must never end up with the same room.',
    steps: [
      { text: 'Placing a hold inserts a booking with `status = \'held\'` and `hold_expires_at = now + 10 min`, after checking for active conflicts in the same write transaction.',
        question: 'The hold expires at 10:10 and the cleanup job runs at 10:15. Is the room bookable at 10:12?', options: ['No, the hold row still exists', 'Yes, an expired hold is not active'], answer: 1 },
      { text: 'Because "active" is defined as `hold_expires_at > now`, the hold stopped blocking at 10:10. The cleanup job only tidies the status column. At 10:12 another guest books the room.',
        question: 'At 10:14 the first guest\'s payment succeeds. What should confirm do?', options: ['Confirm, the guest paid', 'Refuse, because the hold expired, and refund or offer another room'], answer: 1 },
      { text: 'Confirm must be conditional: `UPDATE bookings SET status = \'confirmed\', hold_expires_at = NULL WHERE id = ? AND status = \'held\' AND hold_expires_at > ?`.',
        question: 'Two guests place holds on the same room at the same instant. What stops both inserts from succeeding?', options: ['Nothing; holds are temporary', 'Serializing the conflict check and insert per room (BEGIN IMMEDIATE, a row lock, or a constraint)'], answer: 1 },
      { text: 'Final flow: hold (conflict check and insert serialized) → pay → conditional confirm that refuses expired holds → cleanup job marks lapsed holds. Time-based activity frees rooms instantly, and conditional writes keep late payments from double-booking.' },
    ],
    hints: ['A hold is a lease: it ends at a time, not when a job notices.'],
    explanation: 'Defining activity by `hold_expires_at > now` frees rooms immediately when holds lapse. Confirmation must re-check the deadline in the same statement, and hold placement must be serialized per room so two holds cannot both pass the conflict check.',
    skills: [CONS],
  }),
  stepsEx({
    slug: 'worked-dst-checkin', title: 'Check-in time across daylight saving',
    prompt: 'Goal: a New York hotel shows check-in from 15:00 local. Zone rules (simplified): UTC-5 in winter, UTC-4 from the March transition until the November transition.',
    steps: [
      { text: 'A guest checks in on 10 July. The hotel config stores a single `offsetMinutes: -300` (UTC-5).',
        question: 'Converting 15:00 local with -300, which UTC instant is stored?', options: ['19:00 UTC', '20:00 UTC', '15:00 UTC'], answer: 1 },
      { text: '15:00 + 5 hours = 20:00 UTC. But in July New York is UTC-4, so 15:00 local is really 19:00 UTC. The stored instant is an hour late.',
        question: 'What should the conversion use instead of a fixed offset?', options: ['The server\'s own time zone, whatever the operating system is configured with', 'The offset in force at that instant, from the zone\'s transition table', 'Always UTC-4'], answer: 1 },
      { text: 'A transition table lists `{ from, offsetMinutes }` entries; the conversion picks the last entry whose `from` is at or before the instant. Real systems use the IANA database.',
        question: 'On fall-back night, 01:30 local happens twice. What must a booking at "01:30 local" decide?', options: ['Nothing, it is unambiguous', 'Which of the two instants is meant (for example, the earlier one)'], answer: 1 },
      { text: 'Rules: store UTC instants; convert with the hotel\'s zone rules, never the server\'s zone or one fixed offset; handle the spring-forward gap (02:30 does not exist) and the fall-back repeat (01:30 happens twice) explicitly.' },
    ],
    hints: ['An offset is a property of an instant in a zone, not of the zone itself.'],
    explanation: 'Fixed offsets are wrong for half the year in zones with daylight saving. Converting with the offset in force at each instant fixes display and storage, and the two transition nights need explicit rules for missing and repeated local times.',
    skills: ['timestamps', 'date-math'],
  }),
  stepsEx({
    slug: 'worked-tracker-schema', title: 'A tenant-safe tracker schema',
    prompt: 'Goal: design the projects and tasks tables for a shared-schema SaaS tracker with 5,000 workspaces, where one enterprise tenant holds 40% of all tasks.',
    steps: [
      { text: 'Every tenant-owned row gets `workspace_id`. Projects use `PRIMARY KEY(workspace_id, id)`.',
        question: 'How should `tasks` reference its project?', options: ['`FOREIGN KEY(project_id) REFERENCES projects(id)` plus a CHECK on workspace_id', '`FOREIGN KEY(workspace_id, project_id) REFERENCES projects(workspace_id, id)`', 'No foreign key; check in code'], answer: 1 },
      { text: 'The composite foreign key makes the database refuse a task in acme pointing at a globex project. Next, the "tasks by status" query.',
        question: 'Which index serves `WHERE workspace_id = ? AND status = ?` fairly for small tenants?', options: ['`(status)`', '`(workspace_id, status)`', '`(status, id)`'], answer: 1 },
      { text: 'Leading with `workspace_id` confines each query to one tenant\'s slice, so the enterprise tenant\'s 4 million rows never slow anyone else. In code, handlers receive a repository bound to the session\'s workspace.',
        question: 'A user in acme requests task 3, which belongs to globex. What does the API return?', options: ['403 Forbidden', '404 Not Found', '200 with the task'], answer: 1 },
      { text: 'Final design: `workspace_id` on every row, composite primary and foreign keys, tenant-first indexes, a scoped repository built from the session, and 404 for anything outside the workspace. Isolation is enforced by the schema and by structure, not by remembering.' },
    ],
    hints: ['Put the tenant into keys, indexes and the repository.'],
    explanation: 'Composite keys make cross-tenant links impossible, tenant-first indexes keep large tenants from hurting small ones, and a scoped repository returning 404 hides other tenants completely.',
    skills: [SCHEMA, AUTHZ],
  }),
  stepsEx({
    slug: 'worked-invite-flow', title: 'Designing workspace invites',
    prompt: 'Goal: an admin invites `ben@x.io` as a member. Ben gets a link, and accepting it adds him to the workspace. A leaked database must not leak working links.',
    steps: [
      { text: 'Creating the invite generates a long random token for the emailed link.',
        question: 'What goes in the `invites` table?', options: ['The token', '`sha256(token)` plus email, role, inviter and expiry', 'An encrypted token with the key in the same database'], answer: 1 },
      { text: 'Only the hash is stored, so a leaked table holds nothing usable. When Ben clicks the link, the server hashes the presented token and looks up `token_hash`.',
        question: 'Which checks must pass before Ben joins?', options: ['Only that the hash matches', 'Hash matches, not expired, not used yet, and the logged-in email equals the invite email'], answer: 1 },
      { text: 'All four checks matter; the email check stops a forwarded link from being used by someone else. Two browser tabs submit the same link at once.',
        question: 'How do you make sure only one acceptance counts?', options: ['Check `accepted_at` in JavaScript first', '`UPDATE invites SET accepted_at = ? WHERE id = ? AND accepted_at IS NULL` and check `changes`'], answer: 1 },
      { text: 'Final flow: hash-only storage → lookup by hash → expiry, single-use and email checks → conditional `accepted_at` update, the membership insert and the plan member-limit check in one transaction → an activity row ("ben joined") in that same transaction.' },
    ],
    hints: ['Treat invite tokens like password-reset tokens.'],
    explanation: 'Invite tokens are bearer secrets, so only their hash is stored. Acceptance checks validity and identity, and a conditional update makes the link single-use under concurrency. Joining, the plan limit and the activity row commit together.',
    skills: ['tokens', CONS],
  }),
  stepsEx({
    slug: 'worked-dashboard-summary', title: 'Making the revenue dashboard fast',
    prompt: 'Goal: the admin dashboard shows revenue per day for the last year. There are 2 million orders per day, and 200 admins refresh it every 30 seconds.',
    steps: [
      { text: 'Today the dashboard runs `SELECT day, SUM(amount_cents) FROM orders GROUP BY day` over a year of rows.',
        question: 'Roughly how many rows does each load scan?', options: ['About 365', 'About 730 million', 'About 2 million'], answer: 1 },
      { text: '2 million per day for a year is 730 million rows per load, many times a minute, on the same database that serves checkout. Add a `daily_sales` table with one row per day.',
        question: 'How big is that table after a year?', options: ['365 rows', '730 million rows', '2 million rows'], answer: 0 },
      { text: 'Option A: upsert the day\'s row inside each order\'s transaction. Always exact, but at 23 orders per second every write also touches today\'s row.',
        question: 'What is option B, and its cost?', options: ['Refresh incrementally from a watermark (last processed id): cheap writes, slightly stale numbers', 'Cache the raw query for a year: no cost'], answer: 0 },
      { text: 'Either way, refunds change past days and must adjust their summary rows. Add a drift check (compare a day\'s summary with a fresh aggregate) and a rebuild path that recomputes a day from `orders`. The dashboard then reads 365 rows instead of 730 million.' },
    ],
    hints: ['Estimate rows scanned per load before choosing a design.'],
    explanation: 'A summary table turns a scan of hundreds of millions of rows into a read of 365. Maintaining it in the write transaction is exact but creates a hot row; incremental refresh is cheaper but stale. Refunds, drift checks and rebuilds keep it honest.',
    skills: ['capacity-estimation', TXN],
  }),
  stepsEx({
    slug: 'worked-export-job', title: 'A CSV export that survives deploys',
    prompt: 'Goal: finance clicks "Export all orders" for 50 million rows. The export must not time out, must survive a deploy halfway through, and must be safe to open in a spreadsheet.',
    steps: [
      { text: 'Generating the CSV inside the request would take minutes and use a lot of memory.',
        question: 'What should `POST /exports` return?', options: ['200 with the whole CSV file', '202 Accepted with a job id', '504 Gateway Timeout'], answer: 1 },
      { text: 'The request inserts an `export_jobs` row (status queued, cursor 0) and returns 202. A worker processes it in chunks.',
        question: 'How does each chunk select its rows?', options: ['`LIMIT 10000 OFFSET rows_written`', '`WHERE id > cursor ORDER BY id LIMIT 10000`'], answer: 1 },
      { text: 'The keyset query keeps every chunk equally cheap. After each chunk the worker saves the new cursor (the last id) and the CSV text together, so a deploy that kills the worker resumes at the last saved chunk.',
        question: 'A customer is named `=HYPERLINK("http://evil")`. What does the CSV writer do?', options: ['Write it as is, since CSV has no formulas of its own', 'Prefix it with a single quote so it is plain text', 'Drop the row'], answer: 1 },
      { text: 'Final design: 202 plus a job row → worker with keyset chunks → cursor and output saved per chunk → `csvField` quotes commas, quotes and newlines and neutralizes `=`, `+`, `-`, `@` → status `done` and a notification. The client polls the job or gets an email.' },
    ],
    hints: ['Treat the export as a job with resumable state.'],
    explanation: 'Moving the export into a chunked background job avoids timeouts, keyset cursors keep chunks cheap, and saving the cursor with each chunk makes it resumable. CSV escaping plus a formula guard keeps hostile data from running in spreadsheets.',
    skills: ['background-jobs', 'injection-defense'],
  }),
  stepsEx({
    slug: 'worked-three-way-merge', title: 'Merging two salespeople\'s edits',
    prompt: 'Goal: Ana and Ben both open contact c1 at version 2: `{ email: "a@old", stage: "lead", phone: "1" }`. Ana changes the email and saves (version 3). Ben, still on version 2, changes the stage and saves.',
    steps: [
      { text: 'Ben\'s save says it was based on version 2, but the record is at version 3, so the compare-and-set fails.',
        question: 'Which three versions does the server merge?', options: ['Base = version 2 (from record_history), mine = Ben\'s save, theirs = version 3', 'Mine and theirs only', 'Version 1, 2 and 3'], answer: 0 },
      { text: 'The base comes from `record_history`. Walk the keys. `email`: base "a@old", mine "a@old", theirs "a@new".',
        question: 'What does `email` become?', options: ['"a@old"', '"a@new"', 'A conflict'], answer: 1 },
      { text: 'Mine equals base, so only Ana changed it: take theirs, "a@new". `stage`: base "lead", mine "won", theirs "lead".',
        question: 'What does `stage` become?', options: ['"lead"', '"won"', 'A conflict'], answer: 1 },
      { text: 'Theirs equals base, so only Ben changed it: take mine, "won". `phone` is equal everywhere. No conflicts.',
        question: 'How is the merged record saved?', options: ['Overwrite unconditionally', 'Save it as version 4 with `WHERE version = 3`, so another save landing mid-merge is detected'], answer: 1 },
      { text: 'Result: `{ email: "a@new", stage: "won", phone: "1" }` saved as version 4 with a history snapshot. Both edits survive and nobody sees a dialog. Had both changed `email` differently, the merge would keep Ana\'s saved value and report `email` for Ben to resolve.' },
    ],
    hints: ['For each key, ask who changed it from the base.'],
    explanation: 'A three-way merge uses the base to tell who changed each key, so independent edits both survive. The merged result is still written with a version check, because another save may land while the merge runs.',
    skills: [CONS],
  }),
  stepsEx({
    slug: 'worked-api-key-lifecycle', title: 'Designing API keys',
    prompt: 'Goal: customers create API keys in a dashboard and call `/v1/orders`. A leaked database must not leak working keys, and a leaked key must be easy to find and replace.',
    steps: [
      { text: 'A key looks like `bf_live_a1b2c3d4_<32 random characters>`.',
        question: 'What is the prefix `a1b2c3d4` for?', options: ['Nothing, it is decoration', 'Public, unique, indexed lookup; dashboard display; secret scanners can spot leaked keys', 'It encrypts the secret'], answer: 1 },
      { text: 'The prefix finds the row without storing the secret. The database keeps only `sha256(secret)`.',
        question: 'Why is a fast hash acceptable here, unlike for passwords?', options: ['Speed does not matter', 'A long random secret has far too much entropy to brute-force', 'SHA-256 cannot be computed by attackers without the server\'s own key'], answer: 1 },
      { text: 'Authentication: check the format, look up by prefix with `revoked_at IS NULL`, hash the presented secret, compare with `timingSafeEqual`.',
        question: 'A key leaks in a public repo. How does the customer replace it without downtime?', options: ['Revoke it immediately, then create a new one', 'Rotate: create a new key, deploy it, then revoke the old one (or give it a short expiry)'], answer: 1 },
      { text: 'Final design: prefix plus hashed secret, scopes per key, per-key token buckets sized by plan (not per IP), `last_used_at` and a request log for usage reports, and rotation by overlapping an old and a new key for a short window.' },
    ],
    hints: ['Design for the leak: of the database, and of a single key.'],
    explanation: 'A public prefix enables lookup and leak detection while the secret is stored only as a hash. Constant-time comparison closes timing leaks, and rotation with a short overlap lets customers replace keys without downtime.',
    skills: ['tokens', 'rate-limiting'],
  }),
  stepsEx({
    slug: 'worked-webhook-delivery', title: 'A webhook delivery pipeline',
    prompt: 'Goal: when an order is created, every matching subscription receives a signed event in its pinned payload version, even if its endpoint is down for hours.',
    steps: [
      { text: 'Publishing writes an `events` row and one `deliveries` row per active subscription whose patterns match (`order.created`, `order.*`, `*`), all in one transaction.',
        question: 'Why not POST to each subscriber right there?', options: ['It is faster', 'A slow receiver would slow the API, and a crash would lose the event'], answer: 1 },
      { text: 'A worker picks due deliveries, converts the event to the subscription\'s version (v1 or v2), signs `t + "." + body` and sends `webhook-id` and `webhook-signature` headers.',
        question: 'The receiver answers 503. What happens?', options: ['Retry immediately in a loop', 'Log the attempt and schedule a retry with exponential backoff', 'Mark it delivered'], answer: 1 },
      { text: 'Each attempt goes into `delivery_attempts`, and `next_attempt_at` backs off. After the maximum number of attempts, the delivery is marked `dead`.',
        question: 'The customer fixes their endpoint the next day. What now?', options: ['The events are lost', 'They redrive dead deliveries, which go back to pending with attempts reset'], answer: 1 },
      { text: 'Full pipeline: event + deliveries in one transaction → worker sends due deliveries in the pinned version, signed over the exact bytes sent → attempt log → backoff → dead letter → redrive. Receivers verify the signature and timestamp, dedupe by `webhook-id`, and respond quickly before doing slow work.' },
    ],
    hints: ['Treat delivery as data: rows with a status, attempts and a next attempt time.'],
    explanation: 'Storing deliveries as rows makes webhooks durable and observable. Workers retry with backoff, give up into a dead-letter state that customers can redrive, and sign exactly the bytes they send in each subscription\'s pinned version.',
    skills: ['background-jobs', 'reliability'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
