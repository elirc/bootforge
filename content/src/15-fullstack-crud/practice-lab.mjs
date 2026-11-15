import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for Full-Stack CRUD Patterns: the whole capstone (pagination, filtering, auth,
// caching, repositories, SQL, transactions, migrations, validation, services, optimistic UI,
// and the systems view) practiced through recall, Parsons problems, completion, spot-the-bug,
// matching, and worked examples.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: paging and filtering a list, reading a bearer token, caching with ETags, wrapping storage in a repository, writing parameterized SQL, keeping writes atomic, running migrations, validating bodies, returning Results from services, and showing optimistic UI. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *A list has 21 rows and the page size is 10. How many pages are there, and which expression computes it?*

1. Commit to an answer first, for example "2, from \`21 / 10\` rounded".
2. Flip: the answer is **3**, from \`Math.ceil(21 / 10)\`. The 21st row needs a page of its own.
3. You were wrong, so press **Again**. The next time this card appears you will reach for \`Math.ceil\` without thinking.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Skipping cards from the data layer because they "feel like SQL". The capstone needs every layer.
`, [
  flashcard({ slug: 'card-next-or-respond', front: 'What are the only two legal outcomes of a middleware `(req, res, next)`?', back: 'It either **sends a response** (and returns) or **calls `next()`**. Never both, and never neither. Doing both makes the handler try to respond a second time; doing neither leaves the request hanging.', explanation: 'Every stage of the capstone (auth, validation, service) follows this rule, which is why guards end with `return` after responding.', skills: ['higher-order-functions'] }),
  flashcard({ slug: 'card-offset-vs-cursor', front: 'What is the main trade-off between offset pagination and cursor (keyset) pagination?', back: 'Offset (`?page=3&limit=20`) supports jumping to any page but drifts when rows are inserted while the user browses. A cursor encodes the last row seen, so it stays stable under inserts but cannot jump to page 7.', explanation: 'A cursor identifies a *row*, not a position, which is exactly why new rows ahead of it cannot shift the next page.', skills: ['pagination'] }),
  flashcard({ slug: 'card-clamp-limit', front: 'Why must the server clamp `?limit=` to a range such as 1 to 100?', back: 'The query string is untrusted input. Without a clamp, one request with `?limit=100000` makes the server load and serialize a hundred thousand rows.', explanation: 'Clamping is a server-side defense. The client UI may never send a big limit, but anyone can type one into a URL.', skills: ['pagination', 'crud-validation'] }),
  flashcard({ slug: 'card-total-pages', front: 'How do you compute `totalPages` from `total` rows and a page size `limit`?', back: '`Math.ceil(total / limit)`. With 21 rows at limit 10 that is 3, because the last partial page still counts.', explanation: 'Plain division gives 2.1 and `Math.floor` gives 2, which hides the last row.', skills: ['pagination'] }),
  flashcard({ slug: 'card-whitelist', front: 'Why validate `?sort=` and filter fields against an allowlist?', back: 'Otherwise a client can sort or filter by any column, including private ones like `passwordHash`, and probe their values, or inject SQL. Parse first, then reject unknown fields, listing **all** of them in one error.', explanation: 'An allowlist is the boundary between "fields you chose to expose" and "everything in the table".', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-sort-mutates', front: 'What does `rows.sort(compare)` do to the `rows` array, and how do you avoid it?', back: 'It sorts the array **in place** and returns the same array. Copy first: `[...rows].sort(compare)`.', explanation: 'Sorting a repository result or a caller\'s array in place silently changes data other code is still using.', skills: ['immutability'] }),
  flashcard({ slug: 'card-bearer-scheme', front: 'Why is `header.split(" ")[1]` not enough to read a bearer token?', back: 'It accepts any scheme, such as `Basic xyz`. Check that the scheme is exactly `Bearer` and that a token is present before using it.', explanation: 'Parsing the header strictly turns a malformed or wrong-scheme header into a clean 401 instead of a confusing lookup.', skills: ['tokens'] }),
  flashcard({ slug: 'card-unsigned-token', front: 'The course token is `base64url(JSON.stringify({ sub, exp }))`. What can an attacker do with it?', back: 'Read it **and forge it**: decode, change `sub` to another user, re-encode. Real JWTs add a cryptographic signature; the parsing and expiry logic stay the same.', explanation: 'Encoding is not encryption and not signing. Only a signature makes a token trustworthy.', skills: ['tokens'] }),
  flashcard({ slug: 'card-inject-clock', front: 'Why does `isExpired(token, nowMs)` take the current time as an argument?', back: 'So tests can pass any instant and get exact answers. A function that calls `Date.now()` inside cannot be tested at the boundary without waiting or faking global time.', explanation: 'The same "inject the clock" rule appears again in the TTL cache and the service factory.', skills: ['tokens'] }),
  flashcard({ slug: 'card-salted-hash', front: 'Why add a random salt before hashing a password?', back: 'So two users with the same password get different hashes. That defeats precomputed rainbow tables and hides which accounts share a password. Store `salt:hash` from a slow password hash such as scrypt, never the password.', explanation: 'Verification recomputes the hash with the stored salt and compares it to the stored hash with `timingSafeEqual`.', skills: ['hashing'] }),
  flashcard({ slug: 'card-304-no-body', front: 'What does a `304 Not Modified` response contain?', back: 'Headers only (such as the ETag) and **no body**. The client already has the content; the 304 tells it to reuse its cached copy.', explanation: 'Sending the body with a 304 defeats the purpose of the conditional request, which is to save the transfer.', skills: ['http-semantics', 'caching'] }),
  flashcard({ slug: 'card-idempotency-key', front: 'What does the server key its idempotency store on, and why not the request body?', back: 'On the client\'s **`Idempotency-Key`** header. Keying on the body would merge two legitimate identical orders into one. The key identifies one intended action and its retries.', explanation: 'The first response is stored under the key and replayed for retries, so a timeout-and-retry never creates a second order.', skills: ['idempotency'] }),
  flashcard({ slug: 'card-repo-copies', front: 'A repository copies rows on the way **in** and on the way **out**. What does each copy protect against?', back: 'Copy in: the caller later mutating its seed array. Copy out: a caller mutating a returned object. Either way, the store changes only through `insert`, `update`, and `remove`.', explanation: 'Returning the stored object itself turns every caller into a hidden writer. `{ ...row }` is shallow, so rows stay flat.', skills: ['repository-pattern', 'immutability'] }),
  flashcard({ slug: 'card-order-by-paging', front: 'Why must a paginated SQL query include `ORDER BY`?', back: 'Without it SQL guarantees no row order, so the same `LIMIT ? OFFSET ?` can return different rows on different requests, and pages can overlap or skip rows.', explanation: 'Order by a unique column (or end with one, such as `id`) so the order is total and repeatable.', skills: ['pagination'] }),
  flashcard({ slug: 'card-like-param', front: 'How do you write a SQL `LIKE` search for user text without string concatenation in JavaScript?', back: 'Bind the text and build the pattern in SQL: `WHERE title LIKE \'%\' || ? || \'%\'`. The value travels as a parameter, so it can never change the SQL text.', explanation: 'Pasting the search term into the SQL string is an injection hole even when it sits inside quotes.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-upsert', front: 'In `INSERT ... ON CONFLICT(key) DO UPDATE SET value = excluded.value`, what is `excluded`?', back: 'The row that **would have been inserted**. On a key conflict, the existing row is updated with the new value instead of failing.', explanation: 'One statement covers both "new key" and "existing key", so there is no read-then-write gap.' }),
  flashcard({ slug: 'card-check-inside-tx', front: 'Why must a balance check happen **after** `BEGIN`, not before it?', back: 'A check before `BEGIN` leaves a gap where another writer can spend the same money. Inside the transaction, the check and the writes are one atomic unit.', explanation: 'Check-then-act across a gap is the classic double-spend. Moving the check inside the transaction closes the gap.', skills: ['sql-transactions'] }),
  flashcard({ slug: 'card-optimistic-version', front: 'An update runs `... WHERE id = ? AND version = ?` and reports `changes === 0`. What happened, and what should the API return?', back: 'Someone else updated the row first, so its version moved on. Return **409 Conflict** and let the client re-fetch and retry.', explanation: 'Optimistic concurrency detects conflicts at write time without holding locks. The version in the `WHERE` is the whole mechanism.', skills: ['data-integrity'] }),
  flashcard({ slug: 'card-no-edit-migration', front: 'You find a typo in a migration that has already run in production. What do you do?', back: 'Write a **new** migration that fixes it. Editing the applied file never re-runs it, so databases that ran the old text now disagree with the code.', explanation: 'Migrations are append-only history. The ledger records ids, not file contents.', skills: ['schema-migrations'] }),
  flashcard({ slug: 'card-expand-contract', front: 'What is the expand/contract approach to a column rename?', back: '**Expand**: add the new column. Migrate data and deploy code that uses it. **Contract**: drop the old column only after nothing reads it.', explanation: 'A rename in one step breaks every running instance that still reads the old name.', skills: ['schema-migrations'] }),
  flashcard({ slug: 'card-absence', front: 'In the validation pipeline, how do you test whether an optional field is absent?', back: '`value === undefined`. A falsy check like `!value` also rejects `0`, `""`, and `false`, which can be valid values.', explanation: 'Absence and falsiness are different questions. The spec rules apply only after absence is ruled out.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-service-codes', front: 'A service returns `err("NOT_FOUND", "...")`. Where does the 404 come from?', back: 'From a small mapping at the HTTP boundary (`NOT_FOUND` to 404, `CONFLICT` to 409, `VALIDATION` to 400). The service never knows about status codes or `res`.', explanation: 'Keeping HTTP out of the service lets a CLI, a queue worker, or a test reuse it unchanged.', skills: ['error-contracts'] }),
  flashcard({ slug: 'card-derive-projection', front: 'In optimistic UI, why is the visible list derived with `project(state)` instead of stored?', back: 'Because rollback is then just **removing the failed op** from `pending`. The next projection no longer includes it. A stored list would need a hand-written "undo" for every op.', explanation: 'Derived state cannot drift from its sources: `serverItems` plus the pending ops fully determine the screen.', skills: ['reducers'] }),
  flashcard({ slug: 'card-params-strings', front: 'What is the type of `params.id` after matching `/todos/:id` against `/todos/42`?', back: 'A **string**, `"42"`. Convert it with `Number` before comparing to numeric ids, or `findById("42")` misses the row under strict equality.', explanation: 'Everything parsed from a URL is text until your handler converts it.' }),
  flashcard({ slug: 'card-outbox', front: 'What problem does the transactional outbox pattern solve?', back: 'The gap between committing and publishing. The message is inserted into an outbox table **in the same transaction** as the business change, and a separate relay publishes it later. The commit and the message then succeed or fail together.', explanation: 'Publishing after commit can lose the message in a crash; publishing before commit can announce an order that rolled back.', skills: ['consistency'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **structure**: what must happen first, which lines belong inside a block, and where the function returns. You do not have to recall the syntax from scratch.

Some problems include **distractors**: plausible lines that do not belong, often the exact bug this course warned you about. Leave them out.

### Worked example

Goal: a middleware that rejects requests without an \`x-user\` header. Scrambled:

\`\`\`js
  next();
    return;
function requireUser(req, res, next) {
  req.user = req.headers['x-user'];
    res.status(401).json({ error: 'login required' });
  }
}
  if (!req.headers['x-user']) {
\`\`\`

Reasoning: the signature comes first and the final \`}\` last. The guard opens next. Inside it, the 401 response comes before \`return\`, because nothing after a \`return\` runs. After the guard closes, attach the user and only then call \`next()\`, so later stages can read \`req.user\`. The indentation tells you which lines are inside the guard.

### Common mistakes

- Ignoring indentation. Deeper lines live inside blocks.
- Putting \`next()\` before the work it depends on. Once \`next()\` runs, the next stage sees whatever \`req\` holds at that moment.
- Grabbing a distractor because it is shorter. Ask what bug it would cause.
`, [
  parsonsEx({
    slug: 'parsons-require-user', title: 'Auth guard middleware', difficulty: 1,
    prompt: 'Arrange the lines into `requireUser(req, res, next)`: respond 401 and stop when the `x-user` header is missing; otherwise store it on `req.user` and pass control on.',
    lines: ['function requireUser(req, res, next) {', "  if (!req.headers['x-user']) {", "    res.status(401).json({ error: 'login required' });", '    return;', '  }', "  req.user = req.headers['x-user'];", '  next();', '}'],
    hints: ['A middleware either responds or calls `next()`, never both.', 'The next stage reads `req.user`, so set it before `next()`.'],
    explanation: 'The guard responds with 401 and returns, so the handler never runs for an anonymous request. On success the user is attached to `req` first, and `next()` comes last so later stages can rely on it.',
    skills: ['higher-order-functions', 'authorization'],
  }),
  parsonsEx({
    slug: 'parsons-parse-limit', title: 'Defensive page size',
    prompt: 'Arrange the lines into `parseLimit(raw)`: parse the query value, default to 20 when it is not a number, then clamp the result to 1..100.',
    lines: ['function parseLimit(raw) {', '  let limit = Number.parseInt(raw, 10);', '  if (Number.isNaN(limit)) limit = 20;', '  limit = Math.min(100, Math.max(1, limit));', '  return limit;', '}'],
    distractors: ['  limit = Math.max(100, Math.min(1, limit));'],
    hints: ['`Math.max(1, NaN)` is `NaN`. Which line must run before the clamp?', 'The clamp raises small values to 1 and lowers big values to 100.'],
    explanation: 'The default must come before the clamp, because clamping `NaN` still gives `NaN`. `Math.max(1, limit)` lifts the lower bound and `Math.min(100, ...)` caps the upper bound. The distractor swaps them and returns 100 for almost everything.',
    skills: ['pagination', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-page-meta', title: 'Page metadata', difficulty: 1,
    prompt: 'Arrange the lines into `pageMeta(total, page, limit)`, which returns `{ total, page, limit, totalPages, hasNext }`.',
    lines: ['function pageMeta(total, page, limit) {', '  const totalPages = Math.ceil(total / limit);', '  const hasNext = page < totalPages;', '  return { total, page, limit, totalPages, hasNext };', '}'],
    distractors: ['  const totalPages = total / limit;'],
    hints: ['21 rows at limit 10 is how many pages?', '`hasNext` uses `totalPages`, so which comes first?'],
    explanation: '`Math.ceil` counts the final partial page, so 21 rows at 10 per page is 3 pages. `hasNext` depends on `totalPages`, which fixes the order. The distractor would produce 2.1 pages.',
    skills: ['pagination'],
  }),
  parsonsEx({
    slug: 'parsons-decode-cursor', title: 'Decode a cursor defensively',
    prompt: 'Arrange the lines into `decodeCursor(cursor)`: decode base64url text of the form `"id:42"` and return the positive integer id, or `null` for anything malformed. It must never throw.',
    lines: ['function decodeCursor(cursor) {', '  try {', "    const text = Buffer.from(cursor, 'base64url').toString();", "    if (!text.startsWith('id:')) return null;", '    const id = Number(text.slice(3));', '    return Number.isInteger(id) && id > 0 ? id : null;', '  } catch {', '    return null;', '  }', '}'],
    hints: ['Everything that can fail goes inside the `try`.', 'Check the prefix before slicing it off.'],
    explanation: 'The cursor comes from the client, so the whole decode sits in a `try` and every failure becomes `null`. The prefix check runs before `slice(3)`, and the final check rejects `NaN`, decimals, and non-positive ids.',
    skills: ['pagination', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-parse-sort', title: 'Parse a sort string',
    prompt: 'Arrange the lines into `parseSort(raw)`: `"createdAt:desc,name"` becomes `[{ field: "createdAt", dir: "desc" }, { field: "name", dir: "asc" }]`. Any direction other than exactly `"desc"` means `"asc"`.',
    lines: ['function parseSort(raw) {', "  return raw.split(',').map((part) => {", "    const [field, dir] = part.split(':');", "    return { field, dir: dir === 'desc' ? 'desc' : 'asc' };", '  });', '}'],
    distractors: ["    return { field, dir: dir || 'asc' };"],
    hints: ['Split on commas for orderings, then on colons for direction.', 'What would `"name:DROP"` produce with `dir || "asc"`?'],
    explanation: 'Commas separate orderings and a colon separates field from direction. The strict comparison means only `"desc"` sorts descending; the distractor would pass any garbage direction straight through.',
    skills: ['crud-validation', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-parse-bearer', title: 'Parse the Authorization header',
    prompt: 'Arrange the lines into `parseBearer(header)`: return the token from `"Bearer abc"`, and `null` for a missing header, another scheme such as `"Basic abc"`, or a missing token.',
    lines: ['function parseBearer(header) {', "  if (typeof header !== 'string') return null;", "  const [scheme, token] = header.split(' ');", "  if (scheme !== 'Bearer' || !token) return null;", '  return token;', '}'],
    distractors: ["  const token = header.split(' ')[1];"],
    hints: ['A missing header is `undefined`, and `undefined.split` throws.', 'The distractor never looks at the scheme.'],
    explanation: 'The type guard comes first so a missing header returns `null` instead of throwing. Destructuring gives both parts, and the scheme check rejects `Basic` credentials. The distractor accepts any scheme.',
    skills: ['tokens'],
  }),
  parsonsEx({
    slug: 'parsons-verify-password', title: 'Verify a salted hash',
    prompt: 'Arrange the lines into `verifyPassword(password, stored)`. `stored` is `"salt:hexkey"`, where the key is the hex of `scryptSync(password, salt, 64)`. Assume `scryptSync` and `timingSafeEqual` are imported from `node:crypto`.',
    lines: ['function verifyPassword(password, stored) {', "  const [salt, hash] = stored.split(':');", "  const expected = Buffer.from(hash, 'hex');", '  const candidate = scryptSync(password, salt, expected.length);', '  return expected.length === 64 && timingSafeEqual(candidate, expected);', '}'],
    distractors: ["  return candidate.toString('hex') === hash;"],
    hints: ['You need the stored salt before you can recompute anything.', 'The candidate key is derived with the same length as the stored one, so that length must be known first.'],
    explanation: 'Verification never decrypts anything. It splits out the stored salt, decodes the stored key, derives a key of the same length from the attempt with that same salt, and compares the bytes with `timingSafeEqual`, which takes the same time wherever the first difference is. The `=== 64` check rejects an empty or truncated stored key (an empty key would otherwise "match" an empty candidate). The distractor compares with `===`, which stops at the first differing character and leaks timing.',
    skills: ['hashing'],
  }),
  parsonsEx({
    slug: 'parsons-conditional-get', title: 'Conditional GET',
    prompt: 'Arrange the lines into `handleConditional(req, res, body)`: always send the ETag header; answer 304 with no body when `If-None-Match` matches, otherwise 200 with the body.',
    lines: ['function handleConditional(req, res, body) {', '  const etag = etagFor(body);', "  res.setHeader('ETag', etag);", "  if (req.headers['if-none-match'] === etag) {", '    res.status(304).end();', '    return;', '  }', '  res.status(200).json(body);', '}'],
    distractors: ['    res.status(304).json(body);'],
    hints: ['Both responses should carry the ETag, so set it before branching.', 'What does a 304 contain?'],
    explanation: 'The ETag is computed and set before the branch, so the client gets it either way. A match means the client\'s copy is current: 304 with no body, then return. The distractor sends the body anyway and wastes the transfer.',
    skills: ['http-semantics', 'caching'],
  }),
  parsonsEx({
    slug: 'parsons-sql-page', title: 'A page of one user\'s todos (SQL)',
    prompt: 'Arrange the SQL lines into a query for one page of a user\'s todos, in a stable order, with every value bound as a parameter.',
    lines: ['SELECT id, title, done', 'FROM todos', 'WHERE user_id = ?', 'ORDER BY id', 'LIMIT ? OFFSET ?'],
    distractors: ["WHERE user_id = '${userId}'"],
    hints: ['SQL clauses have a fixed order: SELECT, FROM, WHERE, ORDER BY, LIMIT.', 'Request values never go into the SQL text.'],
    explanation: 'The clause order is fixed by SQL grammar. `ORDER BY id` makes the pages repeatable, and `LIMIT ? OFFSET ?` takes the page size and `(page - 1) * limit` as parameters. The distractor pastes a value into the SQL text, which is an injection hole.',
    skills: ['injection-defense', 'pagination'],
  }),
  parsonsEx({
    slug: 'parsons-with-transaction', title: 'withTransaction helper',
    prompt: 'Arrange the lines into `withTransaction(db, work)`: run `work()` inside a transaction, commit and return its result, or roll back and rethrow if it throws.',
    lines: ['function withTransaction(db, work) {', "  db.exec('BEGIN');", '  try {', '    const result = work();', "    db.exec('COMMIT');", '    return result;', '  } catch (err) {', "    db.exec('ROLLBACK');", '    throw err;', '  }', '}'],
    hints: ['`BEGIN` happens before the `try`.', 'Commit only after `work()` has finished without throwing.'],
    explanation: '`BEGIN` opens the transaction, and the commit runs only if `work()` returns normally. Any exception rolls back first and is then rethrown, so the caller still sees the original error and no partial writes survive.',
    skills: ['sql-transactions', 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-optimistic-update', title: 'Optimistic concurrency',
    prompt: 'Arrange the lines into `renameDoc(db, id, title, version)`: update only if the row still has the version the client read, and return `{ status: 409 }` when someone else updated it first.',
    lines: ['function renameDoc(db, id, title, version) {', "  const result = db.prepare('UPDATE docs SET title = ?, version = version + 1 WHERE id = ? AND version = ?').run(title, id, version);", '  if (result.changes === 0) return { status: 409 };', '  return { status: 200 };', '}'],
    distractors: ["  const result = db.prepare('UPDATE docs SET title = ?, version = version + 1 WHERE id = ?').run(title, id);"],
    hints: ['Where does the version the client read appear in the SQL?'],
    explanation: 'The version in the `WHERE` clause is the whole mechanism: if another writer bumped it, no row matches and `changes` is 0, which becomes a 409. The distractor bumps the version but never checks it, so the last write silently wins.',
    skills: ['data-integrity'],
  }),
  parsonsEx({
    slug: 'parsons-pending-migrations', title: 'Which migrations still need to run?',
    prompt: 'Arrange the lines into `pendingMigrations(db, migrations)`: read applied ids from `_migrations` and return the migrations that have not run yet, in their original order.',
    lines: ['function pendingMigrations(db, migrations) {', "  const rows = db.prepare('SELECT id FROM _migrations').all();", '  const applied = new Set(rows.map((r) => r.id));', '  return migrations.filter((m) => !applied.has(m.id));', '}'],
    distractors: ['  return migrations.filter((m) => applied.has(m.id));'],
    hints: ['Read the ledger, build a set, then filter.', 'You want the ones the ledger does NOT contain.'],
    explanation: 'The ledger rows become a `Set` for fast lookups, and `filter` keeps the original order of the migration list. The distractor returns the migrations that already ran, the exact opposite.',
    skills: ['schema-migrations'],
  }),
  parsonsEx({
    slug: 'parsons-validate-body', title: 'Collect every field error',
    prompt: 'Arrange the lines into `validate(body, spec)`. `fieldErrors(value, rules)` returns an array of messages. Return `{ ok: true }` when nothing failed, otherwise `{ ok: false, errors }` with every failing field.',
    lines: ['function validate(body, spec) {', '  const errors = {};', '  for (const [field, rules] of Object.entries(spec)) {', '    const list = fieldErrors(body[field], rules);', '    if (list.length > 0) errors[field] = list;', '  }', '  return Object.keys(errors).length === 0 ? { ok: true } : { ok: false, errors };', '}'],
    distractors: ['    if (list.length > 0) return { ok: false, errors: list };'],
    hints: ['The client should be able to fix the whole form in one round trip.'],
    explanation: 'Errors are collected per field into one object and returned after the loop, so the client sees every problem at once. The distractor returns on the first failing field and loses the field name.',
    skills: ['crud-validation', 'error-contracts'],
  }),
  parsonsEx({
    slug: 'parsons-project-state', title: 'Project what the user sees',
    prompt: 'Arrange the lines into `project(state)`: start from `state.serverItems` and apply every op in `state.pending` in order with `applyOp(items, op)`.',
    lines: ['function project(state) {', '  let items = state.serverItems;', '  for (const op of state.pending) {', '    items = applyOp(items, op);', '  }', '  return items;', '}'],
    distractors: ['  const items = state.serverItems;'],
    hints: ['`items` is reassigned inside the loop.'],
    explanation: 'The projection replays pending ops over the confirmed server list. `items` must be `let` because each step reassigns it to the new array `applyOp` returns. Nothing is mutated, so rollback is just removing an op.',
    skills: ['reducers', 'immutability'],
  }),
  parsonsEx({
    slug: 'parsons-send-result', title: 'Result to response',
    prompt: 'Arrange the lines into `sendResult(res, result)`: a failed Result responds with `statusFor(result.error.code)` and the error; a successful one responds 200 with the value.',
    lines: ['function sendResult(res, result) {', '  if (!result.ok) {', '    res.status(statusFor(result.error.code)).json({ error: result.error });', '    return;', '  }', '  res.status(200).json(result.value);', '}'],
    hints: ['One request, one response. What stops the 200 from also running?'],
    explanation: 'The failure branch maps the domain code to a status at the HTTP boundary and returns, so the success response never follows it. The service itself never saw a status code.',
    skills: ['error-contracts'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the single decision each blank represents, such as which operator, which status code, or which SQL keyword.

Type exactly what belongs in each blank. Extra spaces do not matter, and a trailing semicolon is ignored. Code blanks are case-sensitive; the vocabulary blanks at the end are not.

### Worked example

\`\`\`js
const offset = (page ___ 1) * limit;
const totalPages = Math.___(total / limit);
\`\`\`

The first blank: page 1 must skip zero rows, so the expression needs \`page - 1\`. The blank is \`-\`. The second blank: 21 rows at limit 10 is 3 pages, so the division must round **up**. \`Math.floor\` and \`Math.round\` both give 2, so the answer is \`ceil\`.

Check each answer against a concrete input before moving on. Page 1 with limit 10 gives offset 0; page 3 gives 20.

### Common mistakes

- Typing a whole line when the blank is one token.
- Forgetting that code is case-sensitive: \`Bearer\` is not \`bearer\`.
- Answering from memory of a similar line instead of the surrounding code. The comments and names in the template tell you what the blank must do.
`, [
  fillEx({
    slug: 'fill-middleware-exit', title: 'Respond or continue', difficulty: 1,
    prompt: 'Complete the middleware so an anonymous request stops after the 401 and an authenticated one reaches the next stage.',
    template: "function requireUser(req, res, next) {\n  if (!req.headers['x-user']) {\n    res.status(401).json({ error: 'login required' });\n    ___;\n  }\n  req.user = req.headers['x-user'];\n  ___();\n}",
    blanks: [['return'], ['next']],
    hints: ['After responding, the function must stop.', 'The last line hands control to the following stage.'],
    explanation: '`return` ends the middleware right after the 401, so the handler never runs for that request. On the success path, `next()` passes control on with `req.user` already set.',
    skills: ['higher-order-functions'],
  }),
  fillEx({
    slug: 'fill-offset-pages', title: 'Offset arithmetic', difficulty: 1,
    prompt: 'Complete the offset and page count. Page 1 skips nothing, and 21 rows at limit 10 must give 3 pages.',
    template: 'const offset = (page ___ 1) * limit;\nconst totalPages = Math.___(total / limit);',
    blanks: [['-'], ['ceil']],
    hints: ['Page 1 must produce offset 0.', 'The last partial page still counts.'],
    explanation: '`(page - 1) * limit` gives 0 for page 1, 10 for page 2, and so on. `Math.ceil` rounds 2.1 up to 3, so the final partial page is reachable.',
    skills: ['pagination'],
  }),
  fillEx({
    slug: 'fill-clamp-limit', title: 'Clamp the page size',
    prompt: 'Complete the clamp so any `limit` ends up between 1 and 100 inclusive.',
    template: 'limit = Math.___(100, Math.___(1, limit));',
    blanks: [['min'], ['max']],
    hints: ['The inner call raises anything below 1 up to 1.', 'The outer call caps anything above 100.'],
    explanation: '`Math.max(1, limit)` lifts small and negative values to 1, and `Math.min(100, ...)` caps the result at 100. Reading inside out: first the floor, then the ceiling.',
    skills: ['pagination', 'crud-validation'],
  }),
  fillEx({
    slug: 'fill-keyset-filter', title: 'Rows after the cursor',
    prompt: 'Rows are sorted by ascending `id`. Complete the keyset step so the next page starts **after** the cursor row, without repeating it.',
    template: 'const after = rows.filter((r) => r.id ___ cursorId);\nconst data = after.slice(0, ___);',
    blanks: [['>'], ['limit']],
    hints: ['The cursor row was the last row of the previous page.', 'The page holds at most `limit` rows.'],
    explanation: 'Strictly greater than skips the row the cursor points at, which the client has already seen. `slice(0, limit)` takes the first page of what remains.',
    skills: ['pagination'],
  }),
  fillEx({
    slug: 'fill-sort-copy', title: 'Sort without mutating',
    prompt: 'Complete `sortRows` so it returns a sorted copy and leaves the caller\'s array untouched.',
    template: 'function sortRows(rows, compare) {\n  return [___rows].___(compare);\n}',
    blanks: [['...'], ['sort']],
    hints: ['Spread the rows into a new array first.'],
    explanation: '`[...rows]` creates a new array, and `sort` then reorders only that copy. Calling `rows.sort` directly would reorder the caller\'s array in place.',
    skills: ['immutability', 'data-transformation'],
  }),
  fillEx({
    slug: 'fill-bearer-check', title: 'Bearer scheme',
    prompt: 'Complete the check so only `Authorization: Bearer <token>` headers with a non-empty token are accepted.',
    template: "const [scheme, token] = header.split(' ');\nif (scheme ___ 'Bearer' || ___token) return null;\nreturn token;",
    blanks: [['!==', '!='], ['!']],
    hints: ['Reject when the scheme is anything other than Bearer.', 'Also reject when the token is missing.'],
    explanation: '`scheme !== "Bearer"` rejects `Basic` and other schemes, and `!token` rejects a header such as `"Bearer"` with nothing after it. Both cases return `null`, which the caller turns into a 401.',
    skills: ['tokens'],
  }),
  fillEx({
    slug: 'fill-is-expired', title: 'Expiry with an injected clock',
    prompt: 'A token expires at the instant `exp`: at `nowMs === exp` it is already expired. Complete `isExpired`.',
    template: 'function isExpired(payload, ___) {\n  return payload.exp ___ nowMs;\n}',
    blanks: [['nowMs'], ['<=']],
    hints: ['The clock arrives as a parameter.', 'Equal to the expiry instant counts as expired.'],
    explanation: 'Taking `nowMs` as a parameter makes the function deterministic in tests. `exp <= nowMs` treats the exact expiry instant as expired, matching the course contract.',
    skills: ['tokens'],
  }),
  fillEx({
    slug: 'fill-ttl-fresh', title: 'Is the cache entry fresh?',
    prompt: 'An entry stored at `storedAt` with `ttlMs` is fresh strictly before `storedAt + ttlMs`. Complete `isFresh`.',
    template: 'function isFresh(entry, nowMs) {\n  return nowMs ___ entry.storedAt ___ entry.ttlMs;\n}',
    blanks: [['<'], ['+']],
    hints: ['The expiry instant is the store time plus the lifetime.'],
    explanation: 'The entry expires at `storedAt + ttlMs`, and it is fresh only while `nowMs` is strictly less than that. At the expiry instant it must behave like a missing entry.',
    skills: ['caching'],
  }),
  fillEx({
    slug: 'fill-repo-copy-out', title: 'Copy rows out of the repository',
    prompt: 'Complete `findById` so callers get a copy of the row, or `null` when it does not exist.',
    template: 'findById(id) {\n  const row = rows.find((r) => r.id === id);\n  return row ? { ___row } : ___;\n}',
    blanks: [['...'], ['null']],
    hints: ['Spread the stored row into a new object.', 'The course returns a specific value for "not found".'],
    explanation: 'Spreading the row returns a fresh object, so a caller who edits it cannot change the store. `null` is the repository\'s answer for a missing id.',
    skills: ['repository-pattern', 'immutability'],
  }),
  fillEx({
    slug: 'fill-sql-like', title: 'Parameterized LIKE',
    prompt: 'Complete the SQL so the search term is bound as a parameter and matched anywhere in the title.',
    template: "SELECT id, title FROM todos\nWHERE title LIKE '%' ___ ? ___ '%'\nORDER BY id",
    blanks: [['||'], ['||']],
    hints: ['SQLite joins strings with a two-character operator.'],
    explanation: '`||` is SQL string concatenation, so the pattern is built inside SQL around the bound value. The search term never becomes part of the SQL text, which is what prevents injection.',
    skills: ['injection-defense'],
  }),
  fillEx({
    slug: 'fill-upsert', title: 'Upsert a setting',
    prompt: 'Complete the upsert: insert a new key, or update the value when the key already exists.',
    template: 'INSERT INTO settings (key, value) VALUES (?, ?)\nON ___(key) DO UPDATE SET value = ___.value',
    blanks: [['CONFLICT', 'conflict'], ['excluded', 'EXCLUDED']],
    hints: ['The clause names the situation where the key already exists.', 'A special table name holds the row that would have been inserted.'],
    explanation: '`ON CONFLICT(key)` handles the duplicate-key case, and `excluded.value` refers to the value from the attempted insert. One statement covers both outcomes with no read-then-write gap.',
  }),
  fillEx({
    slug: 'fill-transaction-words', title: 'Transaction keywords',
    prompt: 'Complete the transfer with the three transaction statements.',
    template: "db.exec('___');\ntry {\n  debit.run(cents, from);\n  credit.run(cents, to);\n  db.exec('___');\n} catch (err) {\n  db.exec('___');\n  throw err;\n}",
    blanks: [['BEGIN', 'BEGIN TRANSACTION'], ['COMMIT'], ['ROLLBACK']],
    hints: ['Open, make permanent, undo.'],
    explanation: '`BEGIN` opens the transaction, `COMMIT` makes both updates visible together, and `ROLLBACK` undoes everything if either update throws. There is never a state where only the debit survived.',
    skills: ['sql-transactions'],
  }),
  fillEx({
    slug: 'fill-version-check', title: 'Optimistic update',
    prompt: 'Complete the optimistic update and the conflict check.',
    template: "const result = db.prepare('UPDATE docs SET title = ?, version = version + 1 WHERE id = ? AND ___ = ?').run(title, id, readVersion);\nif (result.___ === 0) return { status: 409 };",
    blanks: [['version'], ['changes']],
    hints: ['The client sends back the version it read.', 'The run result reports how many rows the statement touched.'],
    explanation: 'Requiring the read version in the `WHERE` makes the update fail when someone else bumped it. `result.changes` is 0 in that case, which becomes a 409 Conflict.',
    skills: ['data-integrity'],
  }),
  fillEx({
    slug: 'fill-idempotent-seed', title: 'Idempotent seed', difficulty: 1,
    prompt: 'Complete the seed statement so running setup twice neither fails on the primary key nor duplicates the row.',
    template: "INSERT OR ___ INTO users (id, name) VALUES (1, 'Ada')",
    blanks: [['IGNORE', 'ignore']],
    hints: ['The statement should quietly skip a row whose key already exists.'],
    explanation: '`INSERT OR IGNORE` skips the insert when the primary key already exists, so re-running setup is harmless.',
    skills: ['schema-migrations'],
  }),
  fillEx({
    slug: 'fill-field-absence', title: 'Absent versus wrong type',
    prompt: 'Complete the first two checks of `fieldErrors` so `0` is never reported as missing, and a wrong type stops further checks.',
    template: "if (value ___ undefined) return rules.required ? ['required'] : [];\nif (rules.type && typeof value !== rules.___) return ['expected ' + rules.type];",
    blanks: [['==='], ['type']],
    hints: ['Absence means exactly one value.', 'The spec stores the expected type name under a key.'],
    explanation: '`value === undefined` detects absence without rejecting `0`, `""`, or `false`. The second line compares `typeof value` with `rules.type` and returns early, so range checks never run on a value of the wrong type.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-status-codes', title: 'Pin the status codes', difficulty: 1,
    prompt: 'Fill in the status code for each capstone response.',
    template: '// POST /todos created a row\nres.status(___).json(todo);\n// DELETE /todos/7 succeeded, no body\nres.status(___).end();\n// GET /todos/999 does not exist\nres.status(___).json({ error: "not found" });',
    blanks: [['201'], ['204'], ['404']],
    hints: ['Created, No Content, Not Found.'],
    explanation: '201 Created acknowledges a new resource, 204 No Content is success with deliberately no body, and 404 Not Found is a missing id. The capstone tests pin each number because clients key behavior off them.',
    skills: ['http-semantics'],
  }),
  fillEx({
    slug: 'fill-vocab-pagination', title: 'Paging vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Paging with ?page=3&limit=20 is called ___ pagination. An opaque token that encodes the last row seen is called a ___. Limiting a client-supplied page size to a safe range is called ___ it.',
    blanks: [['offset'], ['cursor'], ['clamping']],
    hints: ['These terms come from the pagination lesson.'],
    explanation: 'Offset pagination skips a computed number of rows. A cursor identifies the last row the client saw, so the next page starts after it. Clamping keeps an untrusted limit inside safe bounds.',
    skills: ['pagination'],
  }),
  fillEx({
    slug: 'fill-vocab-consistency', title: 'Consistency vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A transaction makes a group of writes ___: all of them happen or none do. Undoing an open transaction is called a ___. Detecting a concurrent edit with a version column instead of a lock is called ___ concurrency.',
    blanks: [['atomic'], ['rollback'], ['optimistic']],
    hints: ['These terms come from the transactions lesson.'],
    explanation: 'Atomicity is the all-or-nothing guarantee. A rollback discards every change since `BEGIN`. Optimistic concurrency assumes conflicts are rare and detects them at write time through the version in the `WHERE` clause.',
    skills: ['sql-transactions'],
  }),
  fillEx({
    slug: 'fill-vocab-migrations', title: 'Migration vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'The _migrations table that records which migrations have run is the migration ___. To rename a column safely, you first ___ (add the new column), move data and code, and only later ___ (drop the old one).',
    blanks: [['ledger', 'history'], ['expand'], ['contract']],
    hints: ['These terms come from the migrations lesson.'],
    explanation: 'The ledger is how the runner knows what to skip. Expand/contract keeps old and new code working during the transition, because nothing is removed until nothing reads it.',
    skills: ['schema-migrations'],
  }),
  fillEx({
    slug: 'fill-vocab-systems', title: 'Systems vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'An app server that keeps no per-user data between requests is called ___. Writing a message into a table in the same transaction as the business change is the transactional ___ pattern. A copy of the database that lags behind the primary is a read ___.',
    blanks: [['stateless'], ['outbox'], ['replica']],
    hints: ['These terms come from the systems view lesson.'],
    explanation: 'Stateless instances are interchangeable, so a load balancer can send any request anywhere. The outbox ties the message to the commit. Read replicas spread read load but can serve slightly stale data.',
    skills: ['scalability'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: an input, the wrong result, and what should have happened. Read the code, trace the example through it, and click the line that **causes** the bug. Some snippets have two faulty lines; the prompt says so.

In a full-stack app the symptom often appears far from the cause. A wrong page count shows up in the UI, but the cause is one arithmetic line in the API. A stale price shows up on a product page, but the cause is the order of two lines in a write path. Practicing this jump from symptom to cause is the point of this lesson.

### Worked example

\`\`\`js
function pageMeta(total, limit) {
  const totalPages = Math.floor(total / limit);
  return { total, totalPages };
}
\`\`\`

Symptom: with 21 todos and a limit of 10, the UI shows "Page 1 of 2", and the 21st todo can never be reached. Trace it: \`21 / 10\` is 2.1, and \`Math.floor\` drops the fraction, giving 2. The bug is line 2. It should use \`Math.ceil\`.

### Common mistakes

- Clicking where the wrong value **shows up** (the \`return\`) instead of where it is **created**.
- Stopping at the first suspicious line without tracing the given input through it.
- In two-line bugs, picking only one of the lines that must change.
`, [
  spotEx({
    slug: 'spot-next-after-respond', title: 'Responding twice', difficulty: 1,
    prompt: 'An anonymous request gets a 401, and then the server logs `Cannot set headers after they are sent` because the route handler also runs. Click the buggy line.',
    code: code`
      function requireUser(req, res, next) {
        if (!req.headers['x-user']) {
          res.status(401).json({ error: 'login required' });
          next();
          return;
        }
        req.user = req.headers['x-user'];
        next();
      }`,
    bugLines: [4],
    hints: ['A middleware may respond or call `next()`, not both.'],
    explanation: 'Line 4 hands the request to the handler after a response was already sent, so the handler tries to respond a second time. Removing that call leaves the guard as "respond, then return".',
    skills: ['debugging', 'higher-order-functions'],
  }),
  spotEx({
    slug: 'spot-total-pages-floor', title: 'The missing last page', difficulty: 1,
    prompt: 'With 21 todos and `limit = 10`, the pager says "Page 1 of 2" and the 21st todo is unreachable. Click the buggy line.',
    code: code`
      function pageMeta(total, page, limit) {
        const totalPages = Math.floor(total / limit);
        const hasNext = page < totalPages;
        return { total, page, limit, totalPages, hasNext };
      }`,
    bugLines: [2],
    hints: ['What is `21 / 10`, and what does `Math.floor` do to it?'],
    explanation: '`Math.floor(2.1)` is 2, so the partial third page disappears and `hasNext` is false on page 2. `Math.ceil` counts the partial page. Line 3 is correct once `totalPages` is right.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-keyset-repeat', title: 'A row on two pages',
    prompt: 'Rows are sorted by `id`. Page 1 ends with id 3, and page 2 starts with id 3 again. Click the buggy line.',
    code: code`
      function cursorPage(rows, cursorId, limit) {
        const start = cursorId === null ? rows : rows.filter((r) => r.id >= cursorId);
        const data = start.slice(0, limit);
        const more = start.length > limit;
        return { data, nextCursor: more ? data[data.length - 1].id : null };
      }`,
    bugLines: [2],
    hints: ['The cursor is the id of the last row the client already has.'],
    explanation: 'The filter on line 2 keeps the cursor row itself because of `>=`, so each page repeats the last row of the previous one. Rows strictly after the cursor (`>`) form the next page.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-sort-in-place', title: 'The repository changed order',
    prompt: 'After one request sorts todos by title, every later `repo.findAll()` call also comes back sorted by title instead of by id. In this buggy app, `findAll` returns its internal array. Click the buggy line in the helper.',
    code: code`
      function listSorted(repoRows, field) {
        const sorted = repoRows.sort((a, b) => (a[field] < b[field] ? -1 : a[field] > b[field] ? 1 : 0));
        return sorted;
      }`,
    bugLines: [2],
    hints: ['Does `sort` return a new array?'],
    explanation: '`Array.prototype.sort` reorders the array in place, so line 2 rewrites the shared array. Sorting a copy (`[...repoRows].sort(...)`) leaves the original order alone. The repository module adds a second defense: `findAll` should copy rows out.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-whitelist-first-error', title: 'Only one unknown field reported',
    prompt: '`validateFields(["secret", "cost", "title"], ["title", "done"])` returns `{ ok: false, unknown: ["secret"] }`. The client fixes it, retries, and only then learns about `"cost"`. Click the buggy line.',
    code: code`
      function validateFields(requested, allowed) {
        const unknown = [];
        for (const field of requested) {
          if (!allowed.includes(field)) return { ok: false, unknown: [field] };
        }
        return unknown.length ? { ok: false, unknown } : { ok: true };
      }`,
    bugLines: [4],
    hints: ['The `unknown` array is declared but never filled.'],
    explanation: 'Line 4 returns on the first unknown field, so the client needs one round trip per mistake. It should push the field into `unknown` and let line 6 report the whole list at once.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-bearer-any-scheme', title: 'Basic credentials accepted',
    prompt: 'A request with `Authorization: Basic YWRhOnB3` is treated as a token lookup for `"YWRhOnB3"` instead of being rejected. Click the buggy line.',
    code: code`
      function parseBearer(header) {
        if (typeof header !== 'string') return null;
        const token = header.split(' ')[1];
        if (!token) return null;
        return token;
      }`,
    bugLines: [3],
    hints: ['Which part of the header is never checked?'],
    explanation: 'Line 3 takes the second word without looking at the first, so any scheme passes. Destructure both parts and require `scheme === "Bearer"` before returning the token.',
    skills: ['debugging', 'tokens'],
  }),
  spotEx({
    slug: 'spot-expiry-boundary', title: 'Valid for one extra millisecond',
    prompt: 'A token with `exp: 1000` should be expired at `nowMs = 1000`, but `isExpired(payload, 1000)` returns `false`. Click the buggy line.',
    code: code`
      function isExpired(payload, nowMs) {
        if (typeof payload.exp !== 'number') return true;
        return payload.exp < nowMs;
      }`,
    bugLines: [3],
    hints: ['Test the exact boundary: is `1000 < 1000` true?'],
    explanation: 'At the boundary, `1000 < 1000` is false, so the token stays valid at its expiry instant. The contract is `exp <= nowMs`. Boundary bugs like this are why the course injects the clock: a test can pass exactly 1000.',
    skills: ['debugging', 'tokens'],
  }),
  spotEx({
    slug: 'spot-verify-new-salt', title: 'Correct password rejected',
    prompt: 'Users can sign up, but every login fails, even with the right password. `stored` looks like `"a1b2:9f8e..."`. Click the buggy line.',
    code: code`
      function verifyPassword(password, stored) {
        const hash = stored.split(':')[1];
        const salt = randomSalt();
        const expected = Buffer.from(hash, 'hex');
        const candidate = scryptSync(password, salt, 64);
        return candidate.length === expected.length && timingSafeEqual(candidate, expected);
      }`,
    bugLines: [3],
    hints: ['Where should the salt for verification come from?'],
    explanation: 'Line 3 generates a fresh random salt, so the recomputed scrypt key never matches. A new random salt belongs in sign-up (hashing); verification must reuse the salt stored with the hash: `const [salt, hash] = stored.split(":")`. The constant-time comparison on the last line is correct; it just compares against a key derived from the wrong salt.',
    skills: ['debugging', 'hashing'],
  }),
  spotEx({
    slug: 'spot-ttl-stale-once', title: 'Stale value served after expiry',
    prompt: 'With `ttlMs = 1000`, a value stored at time 0 is still returned by `cacheGet` at time 5000. The next call returns `undefined`. Click the buggy line.',
    code: code`
      function cacheGet(store, key, nowMs, ttlMs) {
        const entry = store.get(key);
        if (!entry) return undefined;
        if (nowMs >= entry.storedAt + ttlMs) store.delete(key);
        return entry.value;
      }`,
    bugLines: [4],
    hints: ['After deleting the expired entry, what does the function return?'],
    explanation: 'Line 4 deletes the expired entry but falls through to line 5 and returns its value anyway. An expired entry must act exactly like a missing one: delete it and return `undefined` in the same branch.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-idempotency-body-key', title: 'Second order swallowed',
    prompt: 'A customer deliberately orders the same item twice, with two different `Idempotency-Key` headers. The second order returns the first order\'s response and is never created. Click the buggy line.',
    code: code`
      function handleOrder(req, res, store, createOrder) {
        const key = JSON.stringify(req.body);
        if (store.has(key)) return res.status(200).json(store.get(key));
        const order = createOrder(req.body);
        store.set(key, order);
        res.status(201).json(order);
      }`,
    bugLines: [2],
    hints: ['What identifies "the same action, retried"?'],
    explanation: 'Line 2 keys the store on the body, so two legitimate identical orders collapse into one. The key must be the client\'s `Idempotency-Key` header, which stays the same for retries of one action and differs for separate actions.',
    skills: ['debugging', 'idempotency'],
  }),
  spotEx({
    slug: 'spot-repo-leaks-reference', title: 'Who changed this row?',
    prompt: 'A view helper does `todo.title = todo.title.toUpperCase()` on a todo it got from `repo.findById(1)`. From then on, every call to `findById(1)` returns the uppercased title. Click the buggy line.',
    code: code`
      function makeRepo(seed) {
        const rows = seed.map((r) => ({ ...r }));
        return {
          findById(id) {
            const row = rows.find((r) => r.id === id);
            return row ?? null;
          },
        };
      }`,
    bugLines: [6],
    hints: ['Is the returned object a copy or the stored object?'],
    explanation: 'Line 6 returns the stored object itself, so the caller\'s mutation lands in the repository. Returning `row ? { ...row } : null` hands out a copy. Line 2 already copies rows in, which is correct.',
    skills: ['debugging', 'repository-pattern'],
  }),
  spotEx({
    slug: 'spot-sql-concat', title: 'Search breaks on an apostrophe',
    prompt: 'Searching for `O\'Brien` throws `SQLITE_ERROR: near "Brien": syntax error`. Worse, a crafted search term can change the query. Click the buggy line.',
    code: code`
      function searchTodos(db, term) {
        const sql = "SELECT id, title FROM todos WHERE title LIKE '%" + term + "%' ORDER BY id";
        return db.prepare(sql).all();
      }`,
    bugLines: [2],
    hints: ['Where does the user\'s text end up?'],
    explanation: 'Line 2 pastes user text into the SQL string, so the apostrophe ends the literal early. Bind it instead: `WHERE title LIKE \'%\' || ? || \'%\'`, with `.all(term)` on line 3. The syntax error is the harmless version of an injection hole.',
    skills: ['debugging', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-count-unscoped', title: 'Wrong total in the page meta',
    prompt: 'Ada (user 1) has 3 todos. Her list shows the right 3 rows, but `meta.total` says 7, so the pager offers pages she cannot fill. Click the buggy line.',
    code: code`
      function listPage(db, userId, page, limit) {
        const rows = db.prepare('SELECT id, title FROM todos WHERE user_id = ? ORDER BY id LIMIT ? OFFSET ?').all(userId, limit, (page - 1) * limit);
        const { total } = db.prepare('SELECT COUNT(*) AS total FROM todos').get();
        return { rows, meta: { total, page, limit } };
      }`,
    bugLines: [3],
    hints: ['Do the two queries count the same set of rows?'],
    explanation: 'Line 3 counts every user\'s todos, while line 2 only lists Ada\'s. The count query needs the same filter: `WHERE user_id = ?` bound to `userId`. Totals and pages must describe the same set.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-tx-dangling', title: 'Cannot start a transaction',
    prompt: 'After one transfer fails with "insufficient funds", the next transfer on the same connection throws `cannot start a transaction within a transaction`. Click the buggy line.',
    code: code`
      function transfer(db, from, to, cents) {
        db.exec('BEGIN');
        try {
          const row = getBalance.get(from);
          if (!row || row.balance_cents < cents) return { ok: false, error: 'insufficient funds' };
          debit.run(cents, from);
          credit.run(cents, to);
          db.exec('COMMIT');
          return { ok: true };
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      }`,
    bugLines: [5],
    hints: ['Which exit path leaves the transaction open?'],
    explanation: 'Line 5 returns from inside the transaction without `ROLLBACK`, so the transaction is still open when the next `BEGIN` runs. The business-rule failure must roll back before returning, just like the `catch` does.',
    skills: ['debugging', 'sql-transactions'],
  }),
  spotEx({
    slug: 'spot-version-not-checked', title: 'Last write silently wins',
    prompt: 'Two editors open doc 5 at version 3. Both save. Both get 200, and the first editor\'s title is lost. The version column does go up. Click the buggy line.',
    code: code`
      function renameDoc(db, id, title, readVersion) {
        const stmt = db.prepare('UPDATE docs SET title = ?, version = version + 1 WHERE id = ?');
        const result = stmt.run(title, id);
        if (result.changes === 0) return { status: 409 };
        return { status: 200 };
      }`,
    bugLines: [2, 3],
    hints: ['Where should `readVersion` be used?', 'The SQL needs another condition, and the run call needs another argument.'],
    explanation: 'The `WHERE` on line 2 never checks the version the editor read, and line 3 never passes it, so both updates match the row. Adding `AND version = ?` and passing `readVersion` makes the second save match nothing and return 409. The bump alone detects nothing.',
    skills: ['debugging', 'data-integrity'],
  }),
  spotEx({
    slug: 'spot-migration-record-first', title: 'A migration that never runs',
    prompt: 'Migration `0003` has a typo and fails on its first run. After the typo is fixed in a new deploy, `0003` is skipped forever and the column never appears. There is no transaction here. Click the two buggy lines.',
    code: code`
      function runMigrations(db, migrations, applied) {
        for (const m of migrations) {
          if (applied.has(m.id)) continue;
          db.prepare('INSERT INTO _migrations (id) VALUES (?)').run(m.id);
          db.exec(m.sql);
        }
      }`,
    bugLines: [4, 5],
    hints: ['What is in the ledger when `db.exec` throws?', 'Two lines need to trade places.'],
    explanation: 'Line 4 records the migration before line 5 runs it, so a failing migration is still marked as applied. Swapping them records only migrations that succeeded. Wrapping both in one transaction is better still, so a crash between them cannot split them either.',
    skills: ['debugging', 'schema-migrations'],
  }),
  spotEx({
    slug: 'spot-validate-before-sanitize', title: 'Padded username rejected',
    prompt: 'A signup with `{ username: "  alice  " }` fails the pattern `^[a-z]+$` with "invalid format", even though the pipeline trims strings. Click the two buggy lines.',
    code: code`
      function cleanAndValidate(body, spec) {
        const result = validate(body, spec);
        const clean = sanitize(body, spec);
        if (!result.ok) return result;
        return { ok: true, value: clean };
      }`,
    bugLines: [2, 3],
    hints: ['Which version of the body does `validate` see?', 'Swap two lines, then validate the cleaned body.'],
    explanation: 'Line 2 validates the raw body before line 3 trims it, so the spaces fail the pattern. Sanitize first, then validate the cleaned value: `const clean = sanitize(body, spec); const result = validate(clean, spec);`.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-applyop-mutates', title: 'Rollback does not roll back',
    prompt: 'An optimistic `{ type: "update", id: 1, patch: { done: true } }` is rejected by the server and removed from `pending`. The todo still shows as done. Click the buggy line.',
    code: code`
      function applyOp(items, op) {
        if (op.type === 'update') {
          const item = items.find((it) => it.id === op.id);
          Object.assign(item, op.patch);
          return items;
        }
        return items;
      }`,
    bugLines: [4],
    hints: ['Which object does `Object.assign` change?'],
    explanation: 'Line 4 writes the patch into the object that lives in `serverItems`, so the confirmed state itself changed. Removing the op cannot undo that. The pure version is `items.map((it) => (it.id === op.id ? { ...it, ...op.patch } : it))`.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-param-string', title: '404 for a todo that exists',
    prompt: '`GET /todos/2` returns 404, but todo 2 is in the repository with `id: 2` (a number). Click the buggy line.',
    code: code`
      function getTodo(req, res, repo) {
        const params = matchRoute('/todos/:id', req.path);
        const todo = repo.findById(params.id);
        if (!todo) return res.status(404).json({ error: 'not found' });
        res.status(200).json(todo);
      }`,
    bugLines: [3],
    hints: ['What type is `params.id`?'],
    explanation: '`matchRoute` captures `"2"` as a string, and the repository compares ids with `===`, so `"2" === 2` fails. Line 3 should convert: `repo.findById(Number(params.id))`, ideally after checking that the id is a valid integer.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-cache-aside-order', title: 'Old price comes back',
    prompt: 'An admin changes a price from 10 to 12. Occasionally, a product page shows 10 for the full 10-minute TTL afterwards: a read that ran between the two writes cached the old row again. Click the two buggy lines.',
    code: code`
      function updatePrice(db, cache, id, cents) {
        cache.delete('product:' + id);
        db.prepare('UPDATE products SET price_cents = ? WHERE id = ?').run(cents, id);
        return { ok: true };
      }`,
    bugLines: [2, 3],
    hints: ['A read between the two lines finds no cache entry. What does it load and store?', 'Write the database first, then invalidate.'],
    explanation: 'Deleting the cache entry first opens a window: a read misses, loads the old price from the database, and caches it again before the update lands. Swapping lines 2 and 3 (write, then invalidate) is the cache-aside rule from the systems view lesson.',
    skills: ['debugging', 'caching'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a situation and its status code, a header and its job, a layer and its responsibility. A capstone course has many look-alike pieces. Seeing them side by side is how you learn to tell them apart, for example \`no-cache\` from \`no-store\`, or 401 from 404.

### Worked example

Match each situation with its status code: *a new todo was created* goes with **201**, *the todo id does not exist* with **404**, and *the request had no token* with **401**.

Start with the pairs you are sure of. Each one you place removes an option and narrows the rest. If two options still look alike, name the difference out loud. "401 means we do not know who you are; 403 means we know and the answer is no."

### Common mistakes

- Guessing early. Place the certain pairs first, then reason about what is left.
- Matching on a shared word instead of the meaning. Two items can both say "cache" and do opposite things.
- Not reading the whole right-hand column before starting.
`, [
  matchEx({
    slug: 'match-status-codes', title: 'Situation to status code',
    prompt: 'Match each situation with the status code the capstone API returns.',
    pairs: [['A new todo was created', '201'], ['A delete succeeded and there is no body', '204'], ['The ETag still matches the client copy', '304'], ['The body failed validation', '400'], ['No valid bearer token was sent', '401'], ['The todo id does not exist', '404'], ['The row version changed since it was read', '409']],
    hints: ['Start with the most familiar: 201 and 404.'],
    explanation: 'Each code tells the client what to do next. 201 and 204 are successes with and without a body, 304 says to reuse the cached copy, 400 says to fix the request, 401 says to authenticate, 404 says the resource is gone, and 409 says to re-fetch and retry.',
    skills: ['http-semantics'],
  }),
  matchEx({
    slug: 'match-pagination-terms', title: 'Pagination pieces',
    prompt: 'Match each pagination term with its meaning.',
    pairs: [['offset', 'Rows to skip, computed as (page - 1) * limit'], ['cursor', 'Opaque token naming the last row the client saw'], ['clamp', 'Forcing the page size into a safe range'], ['totalPages', 'Math.ceil of total divided by limit'], ['hasNext', 'Whether a later page exists']],
    explanation: 'Offset and cursor are the two ways to say where a page starts. Clamping protects the server from huge limits. `totalPages` and `hasNext` are the metadata the UI needs to draw a pager.',
    skills: ['pagination'],
  }),
  matchEx({
    slug: 'match-auth-parts', title: 'Token and password parts',
    prompt: 'Match each part with its role.',
    pairs: [['`sub`', 'Who the token identifies'], ['`exp`', 'Instant after which the token is invalid'], ['`Bearer`', 'Authorization scheme the API accepts'], ['salt', 'Random value that makes equal passwords hash differently'], ['signature', 'What stops a client from forging a token']],
    hints: ['Two of these live inside the token payload.'],
    explanation: '`sub` and `exp` are payload claims. `Bearer` is the header scheme. A salt protects stored password hashes, and a signature is the part the course token deliberately lacks, which is why it can be forged.',
    skills: ['tokens'],
  }),
  matchEx({
    slug: 'match-cache-headers', title: 'Caching and retry headers', difficulty: 2,
    prompt: 'Match each header or directive with its job.',
    pairs: [['`ETag`', 'Fingerprint of the response body'], ['`If-None-Match`', 'Client echoes the fingerprint it holds'], ['`Cache-Control: no-store`', 'Never keep a copy at all'], ['`Cache-Control: no-cache`', 'Keep a copy but revalidate before each use'], ['`Cache-Control: max-age=60`', 'Copy is fresh for one minute'], ['`Idempotency-Key`', 'Lets a retried POST replay the first result']],
    hints: ['`no-cache` does not mean "do not cache".'],
    explanation: '`ETag` and `If-None-Match` form the conditional GET that produces 304s. `no-store` forbids storing, while `no-cache` allows storing but requires revalidation. `max-age` sets freshness, and `Idempotency-Key` makes POST retries safe.',
    skills: ['http-semantics', 'caching'],
  }),
  matchEx({
    slug: 'match-repo-methods', title: 'Repository methods',
    prompt: 'Match each repository method with its contract in this course.',
    pairs: [['`findAll()`', 'Copies of every row'], ['`findById(id)`', 'A copy of one row, or null'], ['`insert(row)`', 'Adds a row and assigns the next id'], ['`update(id, patch)`', 'Merges a patch but never changes the id'], ['`remove(id)` (soft)', 'Sets deletedAt and hides the row from reads']],
    explanation: 'Every read hands out copies, so callers cannot change the store. Writes go through `insert`, `update`, and `remove`, where ids are protected and soft deletion keeps the row for auditing.',
    skills: ['repository-pattern'],
  }),
  matchEx({
    slug: 'match-sql-purpose', title: 'SQL for each endpoint need', difficulty: 2,
    prompt: 'Match each endpoint need with the SQL that serves it.',
    pairs: [['A page of rows', 'ORDER BY id LIMIT ? OFFSET ?'], ['The total for the page meta', 'SELECT COUNT(*) with the same WHERE'], ['Each todo with its owner name', 'JOIN users ON users.id = todos.user_id'], ['Open todos per user', 'GROUP BY user_id with a filtered count'], ['Insert or overwrite a setting', 'ON CONFLICT(key) DO UPDATE'], ['Title search', "LIKE '%' || ? || '%'"]],
    hints: ['The total must count the same set of rows the page lists.'],
    explanation: 'Each list endpoint needs a stable ordered page plus a count with the same filter. Joins bring in related rows, `GROUP BY` produces per-owner numbers, upserts handle "new or existing" in one statement, and the bound `LIKE` pattern keeps search safe.',
    skills: ['sql-joins', 'sql-aggregation'],
  }),
  matchEx({
    slug: 'match-consistency-tools', title: 'Consistency tools',
    prompt: 'Match each tool with the problem it solves.',
    pairs: [['`BEGIN` ... `COMMIT`', 'Several writes must succeed or fail together'], ['`ROLLBACK` in the catch', 'An error must leave no partial writes'], ['`WHERE version = ?`', 'Detect that someone else edited the row first'], ['`WHERE stock >= ?` in the UPDATE', 'Never sell more units than exist'], ['integer cents', 'Money totals that never drift']],
    explanation: 'Transactions give atomicity, and the rollback path enforces it on errors. A version check detects lost updates, a guarded decrement keeps stock from going negative even under concurrency, and integer cents avoid floating point drift.',
    skills: ['sql-transactions', 'data-integrity'],
  }),
  matchEx({
    slug: 'match-migration-changes', title: 'Migration changes and their risk', difficulty: 2,
    prompt: 'Match each schema change with how it behaves while old app code is still running.',
    pairs: [['Add a new table', 'Safe: old code ignores it'], ['Add a column with a default', 'Safe: old inserts still work'], ['Drop a column old code reads', 'Breaks old code immediately'], ['Rename a column', 'Needs expand, migrate, then contract'], ['Edit an already-applied migration file', 'Databases silently drift apart']],
    hints: ['Ask: does anything currently running read or write the thing that changes?'],
    explanation: 'Additive changes are safe because old code never notices them. Removing or renaming something that live code uses breaks it at once, so renames go through expand/contract. Editing applied history never re-runs, so the schema and the files disagree.',
    skills: ['schema-migrations'],
  }),
  matchEx({
    slug: 'match-validation-rules', title: 'Validation rules and messages',
    prompt: 'Match each spec rule with the error it produces for a bad value.',
    pairs: [['`required: true`', 'required'], ["`type: 'number'`", 'expected number'], ['`min: 0`', 'must be >= 0'], ["`enum: ['todo', 'done']`", 'must be one of: todo, done'], ["`pattern: '^[a-z]+$'`", 'invalid format']],
    explanation: 'Each rule contributes its own message, and the pipeline collects them per field so the client can show them next to the right input. Absence is checked first and a wrong type stops further checks.',
    skills: ['crud-validation'],
  }),
  matchEx({
    slug: 'match-capstone-layers', title: 'Who does what in the capstone', difficulty: 2,
    prompt: 'Match each layer with its single responsibility.',
    pairs: [['route matcher', 'Turns the path into a handler and string params'], ['auth middleware', 'Rejects anonymous requests with 401'], ['validation middleware', 'Rejects bad bodies with 400 and field errors'], ['service', 'Applies business rules and returns a Result'], ['repository', 'Reads and writes storage, handing out copies'], ['response helper', 'Maps the Result to a status and JSON body']],
    hints: ['Only one layer knows about business rules; only one knows about storage.'],
    explanation: 'Each layer has one job, and the request passes through them in order. Because the service returns a Result and never touches `res`, the response helper is the only place where domain codes become HTTP statuses.',
    skills: ['error-contracts'],
  }),
  matchEx({
    slug: 'match-optimistic-lifecycle', title: 'Optimistic UI lifecycle',
    prompt: 'Match each moment or piece with what happens to the client state.',
    pairs: [['User clicks "add"', 'Op joins pending; item appears at once'], ['Server confirms', 'Op leaves pending; item arrives in serverItems'], ['Server rejects', 'Op leaves pending; item disappears'], ['temp id such as tmp-1', 'Placeholder until the server assigns the real id'], ['`project(state)`', 'Replays pending ops over serverItems']],
    explanation: 'The visible list is always derived. Adding an op shows the change immediately, confirmation moves it into server state, and rejection simply drops the op, which is the rollback. Temp ids exist only until reconciliation.',
    skills: ['reducers'],
  }),
  matchEx({
    slug: 'match-systems-hops', title: 'Production hops', difficulty: 2,
    prompt: 'Match each production component with the course pattern it scales up.',
    pairs: [['CDN and browser cache', 'ETags, 304, and Cache-Control'], ['many app instances', 'Stateless handlers behind a load balancer'], ['Redis-style cache tier', 'TTL cache moved out of process'], ['read replica', 'SQL reads that may lag behind writes'], ['outbox table', 'Message written in the business transaction'], ['queue consumer', 'Idempotency store, because messages can repeat']],
    hints: ['Each hop maps to a lesson you already completed.'],
    explanation: 'The systems view showed that every machine in a production request path runs a pattern from this course. Caches reuse the ETag and TTL lessons, instances must be stateless, replicas bring lag, the outbox ties messages to commits, and consumers must be idempotent.',
    skills: ['system-design', 'scalability'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active. At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively.

The examples here follow requests through the capstone stack: parsing a page request, checking a token, answering a conditional GET, replaying an idempotent POST, moving money in a transaction, resolving an edit conflict, running migrations, validating a body, rolling back optimistic UI, and keeping a message consistent with its commit.

### Worked example

How to work each one:

1. Read the goal and the step.
2. Answer the checkpoint: what should the next step show? Use a concrete input, such as page 3 with limit 10.
3. Lock in your answer, then compare it with the next step. If you were wrong, find the sentence that explains why before you continue.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you will not learn much from the example.
- Reading the final code first. The steps teach the decisions; the code only records them.
- Ignoring edge cases in the checkpoints. They are usually the part that breaks in production.
`, [
  stepsEx({
    slug: 'worked-page-envelope', title: 'A list response envelope', difficulty: 1,
    prompt: 'Goal: `listTodos(rows, query)` returns `{ data, meta: { page, limit, total, totalPages } }`. The query values are strings or missing.',
    steps: [
      { text: 'Parse first. `Number.parseInt(query.page, 10)` turns `"3"` into 3, and both `"abc"` and a missing value into `NaN`. A `NaN` or a page below 1 becomes 1. The limit defaults to 20 and is clamped to 1..100.',
        question: 'With `page = 3` and `limit = 10`, how many rows should be skipped?', options: ['20', '30', '10'], answer: 0 },
      { text: 'Skip `(page - 1) * limit` = 20 rows, so page 3 starts at the 21st row. In memory that is `rows.slice(offset, offset + limit)`.',
        question: 'With 25 rows, what is `totalPages` at limit 10?', options: ['2', '2.5', '3'], answer: 2 },
      { text: '`Math.ceil(25 / 10)` is 3. The third page holds the last 5 rows.',
        question: 'What should page 9 return for those 25 rows?', options: ['An error', 'An empty `data` array with the same meta', 'The last page again'], answer: 1 },
      { text: 'A page past the end is not an error. `slice` returns `[]`, and the meta still tells the client how many pages exist. Final version:\n\n```js\nfunction listTodos(rows, query) {\n  const { page, limit } = parsePagination(query);\n  const offset = (page - 1) * limit;\n  const data = rows.slice(offset, offset + limit);\n  return { data, meta: { page, limit, total: rows.length, totalPages: Math.ceil(rows.length / limit) } };\n}\n```' },
    ],
    hints: ['Parse and clamp before doing any arithmetic.'],
    explanation: 'Defensive parsing turns untrusted strings into safe numbers, the offset formula maps a page to a slice, and `Math.ceil` counts the final partial page. Returning an empty page past the end keeps the contract simple for clients.',
    skills: ['pagination', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-cursor-page', title: 'Cursor paging step by step',
    prompt: 'Goal: `cursorPage(rows, cursorId, limit)` for rows sorted by `id`. Return `{ data, nextCursor }`, where `nextCursor` is the last id on the page, or `null` when nothing remains.',
    steps: [
      { text: 'Rows have ids 1 to 7 and `limit` is 3. With no cursor, the first page is ids 1, 2, 3.',
        question: 'The client sends `cursorId = 3`. Which rows form the next page?', options: ['3, 4, 5', '4, 5, 6', '6, 7'], answer: 1 },
      { text: 'The cursor names the last row the client has, so filter with `r.id > cursorId`, then take `limit` rows: 4, 5, 6.',
        question: 'How do you know whether to return a `nextCursor`?', options: ['Check whether more matching rows remain after this page', 'Always return the last id'], answer: 0 },
      { text: 'If the filtered list is longer than `limit`, another page exists, so `nextCursor` is the last id on this page (6). After cursor 6 only id 7 remains.',
        question: 'What does the page after cursor 6 return?', options: ['`{ data: [7], nextCursor: 7 }`', '`{ data: [7], nextCursor: null }`'], answer: 1 },
      { text: 'Only one row matches, which is not more than `limit`, so `nextCursor` is `null`. Final version:\n\n```js\nfunction cursorPage(rows, cursorId, limit) {\n  const after = cursorId === null ? rows : rows.filter((r) => r.id > cursorId);\n  const data = after.slice(0, limit);\n  const nextCursor = after.length > limit ? data[data.length - 1].id : null;\n  return { data, nextCursor };\n}\n```\n\nA new row inserted at the front of the list cannot shift these pages, because each page starts after a specific id.' },
    ],
    hints: ['A cursor names a row, not a position.'],
    explanation: 'Filtering strictly after the cursor id makes each page start right after the last row the client saw. Comparing the remaining count with `limit` decides whether another page exists, and inserts elsewhere cannot shift the pages.',
    skills: ['pagination'],
  }),
  stepsEx({
    slug: 'worked-require-auth', title: 'From header to req.user',
    prompt: 'Goal: `requireAuth(nowMs)` returns a middleware that reads `Authorization: Bearer <token>`, rejects bad or expired tokens with 401, and sets `req.user = payload.sub`.',
    steps: [
      { text: 'Parse the header strictly: split into scheme and token, and accept only the `Bearer` scheme with a token present.',
        question: 'What should happen for `Authorization: Basic abc`?', options: ['401 and stop', 'Try to read `abc` as a token'], answer: 0 },
      { text: 'Any other scheme is a 401. Next, decode the token with `readToken`, which returns `null` for bad base64, bad JSON, or the wrong shape.',
        question: 'A token decodes fine, but `exp` is 1000 and `nowMs` is 1000. Is it accepted?', options: ['Yes, it expires after 1000', 'No, `exp <= nowMs` means expired'], answer: 1 },
      { text: 'At the boundary the token is already expired, so it is a 401 too. Unreadable and expired tokens get the same status, but the server can log them differently.',
        question: 'Why does the factory take `nowMs` instead of calling `Date.now()`?', options: ['So tests can check the exact boundary', 'Because `Date.now()` is slow'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction requireAuth(nowMs) {\n  return (req, res, next) => {\n    const token = parseBearer(req.headers.authorization);\n    const payload = token ? readToken(token) : null;\n    if (!payload || payload.exp <= nowMs) {\n      res.status(401).json({ error: \'unauthorized\' });\n      return;\n    }\n    req.user = payload.sub;\n    next();\n  };\n}\n```' },
    ],
    hints: ['There are three ways to fail: bad header, unreadable token, expired token.'],
    explanation: 'The middleware checks the header, the token shape, and the expiry in that order, and every failure is a 401 that stops the chain. Injecting the clock makes the boundary testable, and only a fully valid token reaches `next()` with `req.user` set.',
    skills: ['tokens', 'authorization'],
  }),
  stepsEx({
    slug: 'worked-etag-flow', title: 'Three requests and an ETag',
    prompt: 'Goal: trace a client fetching `GET /todos/1` three times against a handler that sets an ETag and honors `If-None-Match`.',
    steps: [
      { text: 'Request 1 has no `If-None-Match`. The server hashes the body, sets `ETag: "a1..."`, and answers 200 with the todo.',
        question: 'Request 2 sends `If-None-Match: "a1..."` and nothing changed. What comes back?', options: ['200 with the body', '304 with no body', '404'], answer: 1 },
      { text: 'The fingerprints match, so the server answers 304 with the ETag header and **no body**. The client reuses its cached copy. Then someone renames the todo.',
        question: 'Request 3 sends the same `If-None-Match: "a1..."`. What comes back?', options: ['304, because the client has a copy', '200 with the new body and a different ETag'], answer: 1 },
      { text: 'Any change to the body produces a completely different hash, so the old fingerprint no longer matches. The server sends 200, the new body, and the new ETag, which the client stores for next time.\n\nThe server did the same work each time (load and hash). What the 304 saved was the transfer, which matters most for large bodies on slow networks.' },
    ],
    hints: ['Same body, same hash; any change, different hash.'],
    explanation: 'The ETag is a fingerprint of the body. A matching `If-None-Match` gives a 304 with no body, and any change to the resource gives a new fingerprint and a full 200. The saving is bandwidth, not server work.',
    skills: ['http-semantics', 'caching'],
  }),
  stepsEx({
    slug: 'worked-idempotent-post', title: 'A retried order',
    prompt: 'Goal: `store.execute(key, fn)` runs `fn` once per idempotency key and replays the stored result for repeats. Trace a mobile client on a flaky network.',
    steps: [
      { text: 'The client sends `POST /orders` with `Idempotency-Key: k-1`. The store has no entry for `k-1`, so it runs `fn`, which creates order 501, and stores `{ status: 201, body: order 501 }` under `k-1`.',
        question: 'The response is lost in a timeout, so the client retries with the same key. What happens?', options: ['A second order, 502, is created', 'The stored response for order 501 is replayed'], answer: 1 },
      { text: 'The key is already stored, so `fn` does not run again. The client gets the original 201 with order 501, and the customer is charged once.',
        question: 'Later, the customer orders the same item again with a new key, `k-2`. What happens?', options: ['The order is replayed, because the body is identical', 'A new order is created, because the key is new'], answer: 1 },
      { text: 'A new key means a new intended action, so a new order is created even though the body matches. That is why the store keys on the client header, not the body.',
        question: 'Two requests with `k-1` arrive at the same moment, before either finishes. What must the store avoid?', options: ['Running `fn` twice', 'Returning 201 twice'], answer: 0 },
      { text: 'Both callers may get the same 201; that is fine. Running `fn` twice is the real bug. A production store records the key **before** running `fn` (or uses a unique constraint), so the second request waits for or replays the first result.' },
    ],
    hints: ['The key identifies one intended action and all of its retries.'],
    explanation: 'Idempotency keys make retries safe: the first execution is stored and replayed, while a new key is a new action. Concurrent duplicates are the hard case, so real stores reserve the key atomically before running the side effect.',
    skills: ['idempotency'],
  }),
  stepsEx({
    slug: 'worked-transfer-tx', title: 'Moving money atomically',
    prompt: 'Goal: `transfer(db, from, to, cents)` moves money between accounts. It returns `{ ok: false }` for insufficient funds and never leaves half a transfer behind.',
    steps: [
      { text: 'A transfer is two UPDATEs: debit `from`, credit `to`. If the process crashes between them, money disappears.',
        question: 'Where should the balance check go?', options: ['Before `BEGIN`, to fail fast', 'After `BEGIN`, inside the transaction'], answer: 1 },
      { text: 'A check before `BEGIN` leaves a gap where a concurrent transfer can spend the same money. Inside the transaction, the check and both writes are one unit.',
        question: 'The balance is too low. What must happen before returning `{ ok: false }`?', options: ['`ROLLBACK`', 'Nothing; no writes happened yet'], answer: 0 },
      { text: 'Even with no writes yet, the transaction is open. Returning without `ROLLBACK` leaves it dangling, and the next `BEGIN` on that connection fails.',
        question: 'An UPDATE throws because of a constraint. What should the `catch` do?', options: ['Roll back and return `{ ok: false }`', 'Roll back and rethrow the error'], answer: 1 },
      { text: 'Expected business outcomes return a value; unexpected errors roll back and rethrow so the caller sees them. Final version:\n\n```js\nfunction transfer(db, from, to, cents) {\n  db.exec(\'BEGIN\');\n  try {\n    const row = getBalance.get(from);\n    if (!row || row.balance_cents < cents) {\n      db.exec(\'ROLLBACK\');\n      return { ok: false, error: \'insufficient funds\' };\n    }\n    debit.run(cents, from);\n    credit.run(cents, to);\n    db.exec(\'COMMIT\');\n    return { ok: true };\n  } catch (err) {\n    db.exec(\'ROLLBACK\');\n    throw err;\n  }\n}\n```' },
    ],
    hints: ['Every exit path from inside the transaction must either commit or roll back.'],
    explanation: 'The check runs inside the transaction to close the double-spend gap, and every exit path ends the transaction: commit on success, rollback on a business failure, and rollback plus rethrow on an unexpected error.',
    skills: ['sql-transactions', 'error-handling'],
  }),
  stepsEx({
    slug: 'worked-edit-conflict', title: 'Two editors, one document',
    prompt: 'Goal: trace optimistic concurrency. Doc 5 is at version 3. Ana and Ben both load it, then both save a new title with `UPDATE docs SET title = ?, version = version + 1 WHERE id = ? AND version = ?`.',
    steps: [
      { text: 'Ana saves first, sending version 3. The row is still at version 3, so the `WHERE` matches.',
        question: 'What are `changes` and the new version after Ana\'s save?', options: ['changes 1, version 4', 'changes 0, version 3'], answer: 0 },
      { text: 'One row changed and the version is now 4. Ben saves next, also sending version 3, because that is what he loaded.',
        question: 'What happens to Ben\'s update?', options: ['It matches and overwrites Ana\'s title', 'It matches no row, so `changes` is 0'], answer: 1 },
      { text: 'The row is at version 4, so `version = 3` matches nothing. The API turns `changes === 0` into **409 Conflict**.',
        question: 'What should Ben\'s client do with the 409?', options: ['Retry the same request until it succeeds', 'Re-fetch the doc (version 4), show Ana\'s change, and let Ben decide'], answer: 1 },
      { text: 'Retrying with version 3 can never succeed. Re-fetching gives Ben version 4 and Ana\'s title; if he still wants his title, he saves with version 4. No locks were held while either person was typing.' },
    ],
    hints: ['The version in the `WHERE` is the version the editor read.'],
    explanation: 'Optimistic concurrency detects the lost-update problem at write time. The first save wins and bumps the version, the second save matches no row and gets a 409, and the client resolves the conflict with fresh data instead of blindly retrying.',
    skills: ['data-integrity'],
  }),
  stepsEx({
    slug: 'worked-migration-runner', title: 'A runner that survives a crash',
    prompt: 'Goal: design `runMigrations(db, migrations)` so every database converges on the same schema, even if the process dies halfway.',
    steps: [
      { text: 'The database keeps a ledger: `_migrations(id)`. On startup, read the applied ids into a `Set` and skip those migrations.',
        question: 'For each pending migration, which order is right?', options: ['Run the SQL, then record the id', 'Record the id, then run the SQL'], answer: 0 },
      { text: 'Recording first would mark a failing migration as done, so it would never run again. Run, then record.',
        question: 'The process crashes after the SQL ran but before the id was recorded. What happens on the next start?', options: ['The migration is skipped', 'The migration runs again and may fail, for example "table already exists"'], answer: 1 },
      { text: 'Without a transaction, the schema changed but the ledger did not, so the runner repeats a half-applied migration. Wrap each migration\'s SQL and its ledger insert in one transaction (SQLite supports transactional DDL).',
        question: 'Migration 0002 has a typo, but it already ran in production. How do you fix it?', options: ['Edit the 0002 file', 'Add a new migration, 0003, that corrects it'], answer: 1 },
      { text: 'Applied migrations never re-run, so editing 0002 would leave production on the old text and new databases on the new one. Final core:\n\n```js\nfor (const m of migrations) {\n  if (applied.has(m.id)) continue;\n  db.exec(\'BEGIN\');\n  try {\n    db.exec(m.sql);\n    record.run(m.id);\n    db.exec(\'COMMIT\');\n  } catch (err) {\n    db.exec(\'ROLLBACK\');\n    throw err;\n  }\n}\n```' },
    ],
    hints: ['The schema change and the ledger entry must travel together.'],
    explanation: 'The ledger tells the runner what to skip, and running before recording keeps failures retryable. A transaction around each migration and its ledger insert prevents half-applied states, and fixes always go in new migrations.',
    skills: ['schema-migrations', 'sql-transactions'],
  }),
  stepsEx({
    slug: 'worked-validation-pipeline', title: 'Validating a todo body',
    prompt: 'Goal: run `{ title: "  ", priority: "7", status: "later" }` through sanitize then validate, with spec `title: required string`, `priority: number 0..5`, `status: enum todo/doing/done`. Sanitizing trims strings and coerces number fields.',
    steps: [
      { text: 'Sanitize first. `title` is trimmed to `""`. `priority` is a number field, so `"7"` becomes 7. `status` stays `"later"`.',
        question: 'Is an empty title `""` "absent" under the rule `value === undefined`?', options: ['Yes', 'No, it is present but empty'], answer: 1 },
      { text: 'It is present, so `required` does not fire. It passes the type check too. A real spec adds `minLength: 1` or a pattern to reject blank titles. Next, `priority: 7` against `max: 5`.',
        question: 'What error does `priority` get?', options: ['expected number', 'must be <= 5'], answer: 1 },
      { text: 'After coercion the type is right, so the range rule fires: `must be <= 5`. Without sanitizing, the string `"7"` would have failed with `expected number` instead.',
        question: 'Does the validator stop after the `priority` error?', options: ['Yes, it returns the first error', 'No, it also checks `status`'], answer: 1 },
      { text: 'All fields are checked, so the result is:\n\n```js\n{ ok: false, errors: {\n  priority: [\'must be <= 5\'],\n  status: [\'must be one of: todo, doing, done\'],\n} }\n```\n\nThe validation middleware returns this as a 400, and the form shows each message next to its field.' },
    ],
    hints: ['Sanitizing changes what the validator sees.'],
    explanation: 'Sanitizing before validating means the validator judges the cleaned values, so `"7"` is checked as a number. Absence means `undefined` only, which is why a blank title needs its own rule. Collecting every field error lets the client fix the form in one pass.',
    skills: ['crud-validation', 'error-contracts'],
  }),
  stepsEx({
    slug: 'worked-optimistic-rollback', title: 'Optimistic add, then failure',
    prompt: 'Goal: trace the client state when a user adds a todo optimistically and the server rejects it. `serverItems` is `[{ id: 1, title: "Buy milk" }]` and `pending` is empty.',
    steps: [
      { text: 'The user adds "Call Bo". The client mints temp id `tmp-1` and enqueues `{ opId: "op-1", type: "add", item: { id: "tmp-1", title: "Call Bo" } }`.',
        question: 'What does `project(state)` show now?', options: ['Only "Buy milk"', '"Buy milk" and "Call Bo"'], answer: 1 },
      { text: 'The projection replays the pending add over `serverItems`, so both items appear instantly, even though the request is still in flight.',
        question: 'The server responds 400 (title too short in this app). How does the client roll back?', options: ['Find "Call Bo" in the displayed list and delete it', 'Remove op-1 from `pending`'], answer: 1 },
      { text: 'Removing the op is the whole rollback. The next projection replays nothing over `serverItems`, so "Call Bo" disappears. A failure note can be shown separately.',
        question: 'If the server had accepted it with id 42, what would replace `tmp-1`?', options: ['The client renames `tmp-1` to 42 in place', 'The op leaves `pending`, and the next `serverItems` contains the item with id 42'], answer: 1 },
      { text: 'On success the confirmed state arrives from the server, carrying the real id, and the op leaves `pending`. In both outcomes the client only edits `pending` and `serverItems`; the visible list is always derived.' },
    ],
    hints: ['Derived state cannot drift from its sources.'],
    explanation: 'Because the visible list is projected from `serverItems` plus pending ops, an optimistic change appears instantly, a rejection is undone by dropping the op, and a confirmation is reconciled by the server state with the real id.',
    skills: ['reducers', 'immutability'],
  }),
  stepsEx({
    slug: 'worked-stateless-instances', title: 'Why the in-memory API breaks at scale',
    prompt: 'Goal: explain what happens when `makeApi()` from the capstone, which keeps todos in a closure-held `Map`, runs as two instances behind a round-robin load balancer.',
    steps: [
      { text: 'Request 1, `POST /todos`, goes to instance A. A stores todo 1 in its own `Map` and returns 201.',
        question: 'Request 2, `GET /todos/1`, goes to instance B. What does it return?', options: ['200 with todo 1', '404, because B\'s Map is empty'], answer: 1 },
      { text: 'Each instance has its own memory, so B has never seen todo 1. The user sees their new todo vanish and reappear depending on which instance answers.',
        question: 'What is the fix?', options: ['Sticky sessions so each user always hits the same instance', 'Move the state to a shared store, such as the database, so instances hold no data'], answer: 1 },
      { text: 'Sticky sessions hide the problem until an instance restarts or is removed, and then that user\'s data is gone. A shared store makes the instances interchangeable.',
        question: 'Which other capstone state has the same problem?', options: ['A rate-limit counter in a module-level variable', 'The route table'], answer: 0 },
      { text: 'Per-user counters, sessions, and idempotency keys all need a shared store. The route table is fine: it is the same code on every instance and never changes per request. Rule of thumb: configuration may live in memory; data a later request needs may not.' },
    ],
    hints: ['Each instance has its own memory.'],
    explanation: 'A closure-held `Map` is per process, so a load balancer that spreads requests makes data appear and disappear. Moving data that later requests need into a shared store makes instances stateless and interchangeable; static configuration can stay in memory.',
    skills: ['scalability', 'closures'],
  }),
  stepsEx({
    slug: 'worked-outbox', title: 'Order email with an outbox',
    prompt: 'Goal: placing an order must decrement stock, insert the order, and eventually send a confirmation email exactly when the order really exists.',
    steps: [
      { text: 'First attempt: commit the transaction, then call `queue.publish("order-placed")`.',
        question: 'The process crashes right after `COMMIT`. What happens?', options: ['The order exists but no email is ever sent', 'The order rolls back'], answer: 0 },
      { text: 'The commit is durable, but the publish never ran, so the email is lost. Second attempt: publish first, then commit.',
        question: 'The publish succeeds, then the stock check fails and the transaction rolls back. What happens?', options: ['Nothing is sent', 'The customer gets an email about an order that does not exist'], answer: 1 },
      { text: 'Neither order works, because the database and the queue cannot commit together. The outbox fixes this: inside the same transaction, `INSERT INTO outbox (topic, payload) VALUES (?, ?)`.',
        question: 'A relay publishes outbox rows and marks them sent. It crashes after publishing but before marking. What happens on restart?', options: ['The message is lost', 'The message is published again, so the email worker must be idempotent'], answer: 1 },
      { text: 'The outbox gives at-least-once delivery: the message exists if and only if the order committed, but it may be delivered twice. The consumer dedupes by message id, using the idempotency store pattern from earlier in the course.\n\n```js\ndb.exec(\'BEGIN\');\n// ... guarded stock decrement and order insert ...\ndb.prepare(\'INSERT INTO outbox (topic, payload) VALUES (?, ?)\').run(\'order-placed\', JSON.stringify({ orderId }));\ndb.exec(\'COMMIT\');\n```' },
    ],
    hints: ['A database commit and a queue publish cannot be made atomic directly.'],
    explanation: 'Publishing after commit can lose the message, and publishing before commit can announce a rolled-back order. Writing the message into an outbox table in the same transaction ties it to the commit; the relay then delivers at least once, so consumers must be idempotent.',
    skills: ['consistency', 'idempotency'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
