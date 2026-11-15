import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole task tracker project, reviewed through the teaching-method formats.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about the task tracker you built. **Answer it in your head, or out loud, before you flip.** Pulling the answer out of memory is the practice. Rereading your old solutions feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or it was wrong. The card comes back tomorrow.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Which status code does \`PATCH /tasks/:id\` return when the \`If-Match\` version is stale?*

1. Commit to an answer first, for example "412".
2. Flip: this project answers \`409 Conflict\` with code \`version_conflict\` and the current version.
3. You were close but wrong for this API, so press **Again**. Noticing the gap between "a reasonable answer" and "what this project decided" is exactly what the card is for.

The cards follow the project in order: domain model, persistence, handlers, auth, lists, and tests.

### Common mistakes

- Flipping immediately. Without a committed answer there was no retrieval.
- Rating "Got it" for something you only recognized after flipping. Recognition is not recall.
- Skipping cards that feel easy. Quick, confident answers are cheap to confirm.
`, [
  flashcard({ slug: 'card-server-owned', front: 'Which task fields may a client never set directly?', back: '`id`, `ownerId`, `status` on create, `version`, `createdAt`, `updatedAt`, and `completedAt`. The server sets them from the database, the signed-in user, the status rules, and the injected clock.', explanation: 'Building tasks field by field from validated input is what keeps these fields out of the client\'s reach (mass assignment).' }),
  flashcard({ slug: 'card-result-shape', front: 'What shape does every validator in the project return?', back: '`{ ok: true, value }` with normalized input, or `{ ok: false, errors }` mapping each bad field to a message.', explanation: 'One shape lets every handler branch on `result.ok` and pass `errors` straight into a 400 response.' }),
  flashcard({ slug: 'card-transitions', front: 'List the allowed status moves.', back: '`todo → doing`, `todo → done`, `doing → todo`, `doing → done`, `done → todo` (reopen). Nothing else, including staying in the same status.', explanation: 'Keeping the moves in one table means `canTransition`, error messages, and UI buttons all agree.' }),
  flashcard({ slug: 'card-tags-table', front: 'Why do tags live in a `task_tags` table instead of a text column?', back: 'One row per tag allows exact filtering (`tag = ?`), a composite primary key `(task_id, tag)` that forbids duplicates per task, and a cascade that deletes tags with their task.', explanation: 'A comma-separated column would need `LIKE` filters, which match "homework" when you search for "work".' }),
  flashcard({ slug: 'card-versioned-update', front: 'How does the repository detect a lost update?', back: '`UPDATE ... WHERE id = ? AND version = ?` with the version the client read. If `changes` is 0, someone else changed the task first.', explanation: 'The check and the write are one atomic statement, so two writers cannot both win.' }),
  flashcard({ slug: 'card-201-location', front: 'What does a successful `POST /tasks` return?', back: '`201 Created`, a `Location: /tasks/<id>` header, and the stored task (with its id and defaults) as the body.', explanation: 'The client learns where the task lives and its server-set fields without a second request.' }),
  flashcard({ slug: 'card-404-405', front: 'When does the router answer 404, and when 405?', back: '404 when no route pattern matches the path. 405 when the path matches but not with this method; it must include an `Allow` header listing the methods that work.', explanation: 'Collecting the methods of path-matching routes during the scan gives both the decision and the `Allow` header.' }),
  flashcard({ slug: 'card-token-hash', front: 'What does the `sessions` table store instead of the token, and why?', back: 'The SHA-256 hex hash of the token. If the table leaks, the hashes cannot be used to sign in.', explanation: 'Long random tokens make a fast hash safe; slow hashes like scrypt are for passwords people choose.' }),
  flashcard({ slug: 'card-hide-existence', front: 'A user requests a task they cannot read. 403 or 404?', back: '404, identical to a missing task, so they cannot learn the task exists. 403 is only for users who can read the task but not perform this action.', explanation: 'Scoping queries by owner makes this automatic: a task that is not yours is simply not found.' }),
  flashcard({ slug: 'card-keyset', front: 'What does a keyset cursor for the task list contain, and why the `id`?', back: 'The last row\'s `(created_at, id)`, base64url-encoded JSON. The `id` breaks ties between tasks created in the same millisecond, so none are skipped.', explanation: 'The next page is "rows strictly after this key", which inserts elsewhere cannot shift.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a working piece of the project, scrambled. You put them back in order. It isolates **structure**: which guard runs first, what belongs inside a transaction, where the response is sent. You do not have to recall every bit of syntax.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: the start of \`GET /tasks/:id\`. Scrambled:

\`\`\`js
  const task = repo.get(id);
  if (id === null) return sendError(res, 400, "invalid_id", "bad id");
  const id = parseId(req.params.id);
  if (!task) return sendError(res, 404, "not_found", "task not found");
\`\`\`

Reasoning: you cannot check \`id\` before it exists, so \`parseId\` comes first, then its guard. The lookup needs a valid id, so it follows, and the 404 guard needs the lookup result. Each line depends on the one before it, so there is exactly one valid order.

### Common mistakes

- Ignoring indentation. Deeper lines live inside a block.
- Putting a write before the checks that should protect it.
- Using a distractor that "looks safer" without checking what it actually does.
`, [
  parsonsEx({
    slug: 'parsons-normalize-tags', title: 'Normalize tags',
    prompt: 'Arrange the lines into `normalizeTags(tags)`: trim, lowercase, drop empties, de-duplicate in first-seen order.',
    lines: ['function normalizeTags(tags) {', '  const out = [];', '  for (const raw of tags) {', '    const tag = raw.trim().toLowerCase();', '    if (tag && !out.includes(tag)) out.push(tag);', '  }', '  return out;', '}'],
    distractors: ['    if (!out.includes(raw)) out.push(raw);'],
    hints: ['Duplicates must be checked after normalizing.'],
    explanation: 'Normalizing before the duplicate check is what makes `"Work"` and `"work "` the same tag. The distractor compares raw values, so it would keep both.',
  }),
  parsonsEx({
    slug: 'parsons-insert-with-tags', title: 'Insert a task with its tags',
    prompt: 'Arrange the lines into `insertTask(db, task)` so the task and its tags are saved together or not at all.',
    lines: [
      'function insertTask(db, task) {',
      '  db.exec("BEGIN");',
      '  try {',
      '    const id = Number(insertRow.run(task.ownerId, task.title, task.createdAt).lastInsertRowid);',
      '    for (const tag of task.tags) insertTag.run(id, tag);',
      '    db.exec("COMMIT");',
      '    return id;',
      '  } catch (err) {',
      '    db.exec("ROLLBACK");',
      '    throw err;',
      '  }',
      '}',
    ],
    hints: ['The tag rows need the id of the new task.', 'COMMIT only after every insert succeeded.'],
    explanation: 'The task row comes first because the tag rows need its id. Commit happens after the loop; any failure jumps to the catch block, which rolls back the task row as well and rethrows.',
  }),
  parsonsEx({
    slug: 'parsons-create-handler', title: 'POST /tasks',
    prompt: 'Arrange the lines into the create handler.',
    lines: [
      'return (req, res) => {',
      '  const result = validate(req.body);',
      '  if (!result.ok) return sendError(res, 400, "validation_failed", "invalid task", result.errors);',
      '  const task = makeTask(result.value, { ownerId: req.user.id, now: clock.now() });',
      '  const created = repo.create(task);',
      '  res.status(201).set("Location", `/tasks/${created.id}`).json(created);',
      '};',
    ],
    distractors: ['  const task = makeTask(req.body, { ownerId: req.body.ownerId, now: clock.now() });'],
    hints: ['Identity comes from authentication. Input comes from the validator.'],
    explanation: 'Validate, build from `result.value` with the owner from `req.user`, store, then respond `201` with `Location`. The distractor uses the raw body and a client-supplied owner, which is mass assignment.',
  }),
  parsonsEx({
    slug: 'parsons-patch-guards', title: 'PATCH guard order',
    prompt: 'Arrange the guards of `PATCH /tasks/:id` from cheapest to most expensive, ending with the write. Check the path id before the If-Match header.',
    lines: [
      'const id = parseId(req.params.id);',
      'if (id === null) return sendError(res, 400, "invalid_id", "bad id");',
      'const expected = parseIfMatch(req.headers["if-match"]);',
      'if (expected === null) return sendError(res, 428, "precondition_required", "send If-Match");',
      'const task = repo.get(id);',
      'if (!task) return sendError(res, 404, "not_found", "task not found");',
      'if (task.version !== expected) return sendError(res, 409, "version_conflict", "reload");',
      'const saved = repo.update(id, changes);',
    ],
    hints: ['Header and path checks need no database.', 'You can only compare versions after loading the task.'],
    explanation: 'Free checks (id, If-Match) come before the lookup, the 404 needs the lookup, the version comparison needs the task, and the write comes last so a rejected request changes nothing.',
  }),
  parsonsEx({
    slug: 'parsons-auth-step', title: 'The auth step',
    prompt: 'Arrange the lines into the authentication step.',
    lines: [
      'function requireAuth(req, res, next) {',
      '  const token = parseBearer(req.headers.authorization);',
      '  const session = token ? findSession(hashToken(token)) : null;',
      '  if (!session || session.expiresAt <= clock.now()) return unauthorized(res);',
      '  req.user = { id: session.userId };',
      '  next();',
      '}',
    ],
    distractors: ['  const session = token ? findSession(token) : null;'],
    hints: ['The table stores hashes.'],
    explanation: 'Parse the header, hash the token, look up the hash, reject missing or expired sessions, then set `req.user` and continue. The distractor looks up the raw token, which never matches a stored hash.',
  }),
  parsonsEx({
    slug: 'parsons-keyset-page', title: 'One keyset page',
    prompt: 'Arrange the lines that turn the fetched rows into a page with a `nextCursor`.',
    lines: [
      'const rows = stmt.all(...params, limit + 1);',
      'const data = rows.slice(0, limit);',
      'const last = data.at(-1);',
      'return { data, nextCursor: rows.length > limit ? encodeCursor(last.created_at, last.id) : null };',
    ],
    distractors: ['const last = rows.at(-1);'],
    hints: ['The cursor points at the last row you return, not the extra probe row.'],
    explanation: 'Fetch one extra row to learn whether more exist, return only `limit` rows, and build the cursor from the last returned row. Using `rows.at(-1)` would skip the probe row on the next page.',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished piece of the project with a few blanks. Each blank is one decision: an operator, a status code, a SQL keyword. They sit between reading code and writing it.

Type exactly what belongs in each blank. Extra spaces do not matter.

### Worked example

\`\`\`js
const r = db.prepare('UPDATE tasks SET title = ? WHERE id = ? AND ___ = ?')
  .run(title, id, expectedVersion);
if (r.___ === 0) return conflict(res);
\`\`\`

The third parameter is \`expectedVersion\`, so the first blank is the column it guards: \`version\`. The second blank reads how many rows the statement changed. In \`node:sqlite\` that property is \`changes\`. Zero changed rows means another writer bumped the version first.

### Common mistakes

- Typing a whole expression when the blank is one token.
- Forgetting that SQL keywords are fine in any case, but JavaScript names are case-sensitive.
- Picking an answer that would work "in general" instead of what this project decided (for example 412 instead of 409).
`, [
  fillEx({
    slug: 'fill-defaults', title: 'Defaults with ??',
    prompt: 'Complete `makeTask` defaults so a missing priority becomes `"medium"` and every new task starts as `todo`.',
    template: "priority: input.priority ___ 'medium',\nstatus: '___',\nversion: ___,",
    blanks: [['??'], ['todo'], ['1']],
    hints: ['One operator replaces only null and undefined.'],
    explanation: '`??` fills a default only for missing values. New tasks always start in `todo` with version 1, whatever the client sends.',
  }),
  fillEx({
    slug: 'fill-date-check', title: 'Real dates',
    prompt: 'Complete the calendar check in `isValidDate`.',
    template: "const [y, m, d] = s.split('-').map(Number);\nconst date = new Date(Date.___(y, m - ___, d));\nreturn date.getUTCDate() === d && date.getUTCMonth() === m - 1;",
    blanks: [['UTC'], ['1']],
    hints: ['Months are 0-based. Use the time-zone-free constructor.'],
    explanation: '`Date.UTC` avoids local time zone shifts, and months are 0-based, so `m - 1`. Reading the parts back catches roll-overs like February 30.',
  }),
  fillEx({
    slug: 'fill-schema-words', title: 'Schema keywords',
    prompt: 'Complete the `task_tags` table.',
    template: 'CREATE TABLE task_tags(\n  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE ___,\n  tag TEXT NOT NULL,\n  ___ KEY(task_id, tag)\n);',
    blanks: [['CASCADE', 'cascade'], ['PRIMARY', 'primary']],
    hints: ['Tags should disappear with their task, and never repeat within one task.'],
    explanation: '`ON DELETE CASCADE` removes tag rows with their task, and the composite `PRIMARY KEY(task_id, tag)` forbids the same tag twice on one task.',
  }),
  fillEx({
    slug: 'fill-versioned-update', title: 'Versioned update',
    prompt: 'Complete the optimistic concurrency check.',
    template: "const r = db.prepare('UPDATE tasks SET title = ?, version = version + 1 WHERE id = ? AND ___ = ?')\n  .run(title, id, expectedVersion);\nif (r.___ === 0) return { ok: false, reason: 'conflict' };",
    blanks: [['version'], ['changes']],
    hints: ['Which column does `expectedVersion` guard? What does `run()` report?'],
    explanation: 'Putting the expected version in the WHERE clause makes the check atomic with the write, and `changes === 0` signals that another writer got there first.',
  }),
  fillEx({
    slug: 'fill-delete-response', title: 'Delete response',
    prompt: 'Complete the end of the delete handler.',
    template: 'if (!repo.remove(id)) return sendError(res, ___, "not_found", "task not found");\nres.status(___).___();',
    blanks: [['404'], ['204'], ['end']],
    hints: ['A successful delete has no body.'],
    explanation: 'A missing task is a 404. A successful delete is `204 No Content`, ended without a JSON body.',
  }),
  fillEx({
    slug: 'fill-status-vocab', title: 'Status code vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A request with no valid token gets 401 ___. A signed-in viewer who tries to delete gets 403 ___. A PATCH without If-Match gets 428 Precondition ___.',
    blanks: [['Unauthorized', 'unauthorised'], ['Forbidden'], ['Required']],
    hints: ['These are the official reason phrases.'],
    explanation: '401 Unauthorized means "we do not know who you are", 403 Forbidden means "we know, and no", and 428 Precondition Required asks the client to send `If-Match`.',
  }),
  fillEx({
    slug: 'fill-owner-scope', title: 'Scope by owner',
    prompt: 'Complete the query so users only ever see their own tasks.',
    template: "db.prepare('SELECT * FROM tasks WHERE id = ? AND ___ = ?').get(id, req.___.id);",
    blanks: [['owner_id'], ['user']],
    hints: ['The owner column, and where the authenticated identity lives on the request.'],
    explanation: 'Adding `owner_id = ?` bound to `req.user.id` makes someone else\'s task indistinguishable from a missing one, with no separate check to forget.',
  }),
  fillEx({
    slug: 'fill-keyset-where', title: 'Keyset condition',
    prompt: 'Complete the "strictly after the cursor" condition for ordering by `(created_at, id)`.',
    template: 'WHERE owner_id = ? AND (created_at ___ ? OR (created_at = ? AND id ___ ?))\nORDER BY created_at, ___',
    blanks: [['>'], ['>'], ['id']],
    hints: ['Later timestamps, or the same timestamp with a larger id.'],
    explanation: 'Rows come after the cursor if they are newer, or equally new with a larger id. Ordering by the same two columns makes the cursor condition match the page order exactly.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes from the task tracker, with a description of how it misbehaves. Trace it with the example in your head and click the line that **causes** the bug.

Locating a fault quickly is its own skill. On a real project you read far more code than you write, and most bugs live in the boundaries this course focused on: validation, SQL, status codes, and access checks.

### Worked example

\`\`\`js
function isOverdue(task, today) {
  if (task.status === 'done' || task.dueDate === null) return false;
  return task.dueDate <= today;
}
\`\`\`

Symptom: \`isOverdue({ status: 'todo', dueDate: '2026-10-17' }, '2026-10-17')\` returns \`true\`, but a task due today is not overdue yet. Line 2 correctly skips finished and undated tasks. Line 3 uses \`<=\` where it should use \`<\`, so line 3 is the answer. When a prompt says more than one line is wrong, select all of them.

### Common mistakes

- Clicking where the wrong value *shows up* (often a \`return\`) instead of where it is *created*.
- Stopping at the first suspicious line when the prompt says two lines are wrong.
`, [
  spotEx({
    slug: 'spot-unknown-fields', title: 'Typos go unnoticed',
    prompt: '`validateNewTask({ titel: "Plan" })` reports only `title is required` and says nothing about `titel`. The unknown-field check exists. Click the buggy line.',
    code: code`
      const ALLOWED = ['title', 'description', 'priority', 'dueDate', 'tags'];
      function unknownFields(body) {
        return Object.keys(body).filter((k) => ALLOWED.includes(k));
      }`,
    bugLines: [3],
    hints: ['Which keys does the filter keep?'],
    explanation: 'Line 3 keeps the keys that **are** allowed, the opposite of what an unknown-field check needs. Negate the condition: `!ALLOWED.includes(k)`.',
    skills: ['crud-validation'],
  }),
  spotEx({
    slug: 'spot-completed-at', title: 'Reopened but still completed',
    prompt: 'After moving a task from `done` back to `todo`, it still has its old `completedAt`, so "completed this week" reports count it. Click the buggy line.',
    code: code`
      function applyStatus(task, to, now) {
        if (!canTransition(task.status, to)) return { ok: false, error: 'invalid transition' };
        const next = { ...task, status: to, version: task.version + 1, updatedAt: now };
        if (to === 'done') next.completedAt = now;
        return { ok: true, task: next };
      }`,
    bugLines: [4],
    hints: ['What should `completedAt` be for any status other than done?'],
    explanation: 'Line 4 only handles becoming done; leaving done keeps the old value from the spread. It should always derive the field: `next.completedAt = to === "done" ? now : null`.',
    skills: ['reducers'],
  }),
  spotEx({
    slug: 'spot-missing-rollback', title: 'Stuck in a transaction',
    prompt: 'After one `insertTask` fails on a duplicate tag, every later call throws `cannot start a transaction within a transaction`. Click the buggy line.',
    code: code`
      function insertTask(db, task) {
        db.exec('BEGIN');
        try {
          const id = insertRow(db, task);
          for (const tag of task.tags) insertTag(db, id, tag);
          db.exec('COMMIT');
          return id;
        } catch (err) {
          throw err;
        }
      }`,
    bugLines: [9],
    hints: ['What should happen to the open transaction when something fails?'],
    explanation: 'The catch block on line 9 rethrows without `db.exec("ROLLBACK")`, so the transaction stays open and the next `BEGIN` fails. Roll back first, then rethrow.',
    skills: ['sql-transactions', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-string-id', title: 'Every task is missing',
    prompt: 'The fake repo stores tasks in a `Map` keyed by number. `GET /tasks/1` answers 404 even though task 1 exists. Click the buggy line.',
    code: code`
      function makeGetTask({ repo }) {
        return (req, res) => {
          const id = req.params.id;
          const task = repo.get(id);
          if (!task) return sendError(res, 404, 'not_found', 'task not found');
          res.status(200).json(task);
        };
      }`,
    bugLines: [3],
    hints: ['What type are path params?'],
    explanation: 'Path params are strings, and `map.get("1")` does not find the key `1`. Line 3 must parse the id (`parseId(req.params.id)`) and answer 400 when it is not a valid number.',
    skills: ['http-semantics'],
  }),
  spotEx({
    slug: 'spot-no-op-version', title: 'False conflicts',
    prompt: 'Saving a task without changing anything bumps its version, so a teammate who loaded it a moment ago gets `409 version_conflict` on their real edit. Click the buggy line.',
    code: code`
      function applyPatch(task, patch, now) {
        const changed = Object.keys(patch).filter((k) => task[k] !== patch[k]);
        const next = { ...task, ...patch };
        next.version = task.version + 1;
        next.updatedAt = now;
        return { ok: true, changed: changed.length > 0, task: next };
      }`,
    bugLines: [4],
    hints: ['The function computes `changed` but always does one thing regardless.'],
    explanation: 'Line 4 bumps the version unconditionally. When `changed` is empty, the function should return the original task untouched (no version bump, no `updatedAt` change).',
    skills: ['consistency'],
  }),
  spotEx({
    slug: 'spot-leaky-500', title: 'Error details leak',
    prompt: 'When SQLite fails, clients receive `{ error: { code: "internal", message: "SQLITE_CONSTRAINT: UNIQUE constraint failed: users.email" } }`. Click the buggy line.',
    code: code`
      function toHttpError(err) {
        const known = { not_found: 404, validation_failed: 400, version_conflict: 409 };
        if (Object.hasOwn(known, err.code)) {
          return { status: known[err.code], body: { error: { code: err.code, message: err.message } } };
        }
        return { status: 500, body: { error: { code: 'internal', message: err.message } } };
      }`,
    bugLines: [6],
    hints: ['Known errors may keep their message. What about unknown ones?'],
    explanation: 'Line 6 copies the internal error message into the 500 response, exposing table and column names. Unexpected errors should be logged on the server and answered with a fixed message such as `"internal error"`.',
    skills: ['error-contracts'],
  }),
  spotEx({
    slug: 'spot-expiry-direction', title: 'Sessions never expire',
    prompt: 'A session whose `expiresAt` was last month still signs the user in, while brand-new sessions get 401. Click the buggy line.',
    code: code`
      function findSession(db, token, now) {
        const row = db.prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?')
          .get(hashToken(token));
        if (!row || row.expires_at > now) return null;
        return { userId: row.user_id };
      }`,
    bugLines: [4],
    hints: ['Which sessions should be rejected: past or future expiry?'],
    explanation: 'Line 4 rejects sessions whose expiry is in the future and accepts expired ones. The check must be `row.expires_at <= now`.',
    skills: ['authentication'],
  }),
  spotEx({
    slug: 'spot-tag-join-dupes', title: 'Tasks appear twice',
    prompt: 'Searching your tasks for "report" returns a task tagged `work` and `q4` twice, while a task with no tags appears once. Click the line that causes the duplicates.',
    code: code`
      function listTasks(db, ownerId, q) {
        return db.prepare(
          'SELECT tasks.id, tasks.title FROM tasks ' +
          'LEFT JOIN task_tags ON task_tags.task_id = tasks.id ' +
          "WHERE tasks.owner_id = ? AND tasks.title LIKE ? ESCAPE '\\\\' " +
          'ORDER BY tasks.id'
        ).all(ownerId, '%' + escapeLike(q) + '%');
      }`,
    bugLines: [4],
    hints: ['Nothing in the query uses the tags table. What does joining it do?'],
    explanation: 'Line 4 joins `task_tags`, producing one row per tag, even though the query never uses tag columns. Remove the join; when a tag filter is needed, use an `EXISTS` subquery, which never multiplies rows.',
    skills: ['sql-joins', 'debugging'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises link related ideas across the project: a layer and its job, a symptom and its cause, a code and its meaning. Seeing them side by side helps you tell apart things that are easy to confuse, like 401 and 403, or a filter and a sort.

### Worked example

Match each project layer with its job:

- domain module → "rules with no I/O"
- repository → "the only code that writes SQL"
- handler → "turns HTTP into calls and responses"

Start with the pairs you are sure of. Each one you place narrows the remaining choices, so the last few often solve themselves.

### Common mistakes

- Guessing early instead of placing the sure pairs first.
- Matching on a shared word ("token", "version") instead of the actual meaning.
- Not rereading the left item after narrowing the options; small words like "not" matter.
`, [
  matchEx({
    slug: 'match-layers', title: 'Project layers',
    prompt: 'Match each part of the project with its job.',
    pairs: [
      ['Domain module', 'Rules and validation with no I/O'],
      ['Repository', 'The only code that runs SQL'],
      ['Handler', 'Maps a request to calls and a response'],
      ['Router', 'Picks the handler and fills params'],
      ['Auth step', 'Sets the signed-in user on the request'],
    ],
    hints: ['Which layer is the only one that knows about tables?'],
    explanation: 'Each layer has one job, which is why each could be tested with simple fakes: the domain with plain values, the repository with in-memory SQLite, and handlers with a fake repo and recorder.',
  }),
  matchEx({
    slug: 'match-error-codes', title: 'Error codes and statuses', difficulty: 2,
    prompt: 'Match each error code in the project with its HTTP status.',
    pairs: [
      ['`validation_failed`', '400'],
      ['`unauthorized`', '401'],
      ['`forbidden`', '403'],
      ['`not_found`', '404'],
      ['`version_conflict`', '409'],
      ['`precondition_required`', '428'],
    ],
    hints: ['Two of these are about identity and permission.'],
    explanation: 'Stable codes plus matching statuses tell the client what to do: fix input, sign in, give up, reload and retry, or send `If-Match`.',
  }),
  matchEx({
    slug: 'match-symptom-cause', title: 'Symptoms and causes', difficulty: 2,
    prompt: 'Match each symptom with its most likely cause.',
    pairs: [
      ['Search for "100%" matches "1000"', 'LIKE wildcards not escaped'],
      ['Page 3 repeats a task from page 2', 'Offset paging while rows are inserted'],
      ['Ben can rename Ana\'s task', 'UPDATE not scoped by owner'],
      ['Valid tokens always get 401', 'Lookup uses the raw token, not its hash'],
      ['GET /tasks/stats returns 400', 'Parameter route registered first'],
    ],
    hints: ['Each symptom points at a specific layer.'],
    explanation: 'Each bug lives at a boundary the course covered: search escaping, paging strategy, authorization in SQL, token storage, and route order.',
  }),
  matchEx({
    slug: 'match-test-tools', title: 'Testing tools',
    prompt: 'Match each testing tool from the project with what it gives you.',
    pairs: [
      ['Fake clock', 'Exact, controllable timestamps'],
      ['Fake repo', 'Handler tests without a database'],
      ['Response recorder', 'Status, body and headers to assert on'],
      ['Task builder', 'Valid tasks with only the fields you care about'],
      ['In-memory SQLite', 'Real SQL behavior with no files'],
    ],
    hints: ['Which one replaces Date.now()?'],
    explanation: 'Every dependency the project injects (clock, repo, res) has a fake, so each layer can be tested quickly and deterministically. Real SQLite in memory keeps repository tests honest without touching disk.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through a solution one step at a time. Studying them is one of the fastest ways to learn a new kind of problem, and it works best when you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively.

### Worked example

These examples trace whole requests through the project, crossing several layers each time. Use this routine on each one:

1. Read the step and picture where you are: domain, repository, handler, or router.
2. Answer the checkpoint: what should happen next, and which status or value results?
3. Lock in your answer, then compare with the next step. If you were wrong, find the exact rule you missed.

### Common mistakes

- Clicking through without predicting. You will recognize the steps but not be able to produce them.
- Predicting "an error" without naming which status. The project makes specific choices; recall them.
- Skipping the final step. It shows the finished code and is worth rereading slowly.
`, [
  stepsEx({
    slug: 'worked-trace-create', title: 'Tracing POST /tasks end to end',
    prompt: 'Ana (user 1) sends `POST /tasks` with `Authorization: Bearer tok-ana` and body `{ "title": "  Plan  trip ", "ownerId": 2, "tags": ["Work", "work"] }`. Trace the request.',
    steps: [
      { text: 'The router matches `POST /tasks`. The auth step parses the bearer token, hashes it, and finds Ana\'s live session.',
        question: 'What does the auth step set?', options: ['`req.user = { id: 1 }`', '`req.user = { id: 2 }` from the body', 'Nothing; handlers read the token themselves'], answer: 0 },
      { text: 'The auth step sets `req.user = { id: 1 }`. Next, `validateNewTask` runs on the body.',
        question: 'What does the validator do with `ownerId: 2`?', options: ['Accepts it', 'Reports `ownerId: "unknown field"`, so the request fails with 400'], answer: 1 },
      { text: '`ownerId` is not an allowed field, so the validator returns `{ ok: false, errors: { ownerId: "unknown field" } }` and the handler answers `400 validation_failed`. Nothing is written. Suppose Ana resends without `ownerId`.',
        question: 'What title and tags does the stored task get?', options: ['`"  Plan  trip "` and `["Work", "work"]`', '`"Plan trip"` and `["work"]`'], answer: 1 },
      { text: 'Normalization trims and collapses the title and lowercases and de-duplicates tags. The repository inserts the task and its tag in one transaction and returns id 12. The handler answers `201` with `Location: /tasks/12` and the stored task, `ownerId: 1`, `status: "todo"`, `version: 1`.' },
    ],
    hints: ['Identity only comes from the session.'],
    explanation: 'Each layer adds one guarantee: auth fixes identity, validation rejects unknown fields and normalizes values, the repository stores atomically, and the handler reports `201` with `Location`.',
    skills: ['http-semantics', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-trace-conflict', title: 'Two editors, one task',
    prompt: 'Task 7 is at version 3. Ana and Ben both load it. Ana sends `PATCH /tasks/7` with `If-Match: "3"` and `{ "priority": "high" }`; then Ben sends `If-Match: "3"` and `{ "title": "Renamed" }`.',
    steps: [
      { text: 'Ana\'s request: id parses, If-Match parses to 3, the body validates, task 7 loads with version 3, and the versions match.',
        question: 'What does Ana get back?', options: ['200 with version 4 and ETag "4"', '409 version_conflict, because Ben loaded it too', '204 No Content'], answer: 0 },
      { text: '`applyPatch` changes priority, bumps the version to 4, and the repo saves with `WHERE id = 7 AND version = 3`. Ana gets `200`, `ETag: "4"`. Now Ben\'s request arrives with `If-Match: "3"`.',
        question: 'What does Ben get?', options: ['200, and his title overwrites Ana\'s priority', '409 version_conflict with currentVersion 4'], answer: 1 },
      { text: 'The stored version is 4, not 3, so the handler answers `409` with `currentVersion: 4` and writes nothing. Ben\'s client reloads the task.',
        question: 'Ben resends with `If-Match: "4"`. What happens to Ana\'s priority change?', options: ['It is kept; Ben only changes the title', 'It is lost'], answer: 0 },
      { text: 'Ben\'s retry is based on version 4, which already contains `priority: "high"`, and his patch only sends `title`. The result is version 5 with both changes. Without the version check, Ben\'s first save could have silently overwritten Ana\'s.' },
    ],
    hints: ['Compare the If-Match version with the stored version at the moment each request runs.'],
    explanation: 'Optimistic concurrency turns a silent lost update into a visible conflict. The losing client reloads and retries on top of the latest version, so both edits survive.',
    skills: ['consistency', 'http-semantics'],
  }),
  stepsEx({
    slug: 'worked-trace-access', title: 'Who may touch task 31?',
    prompt: 'Task 31 belongs to Ben. Ana is shared as `viewer`. Cy has no share. Dee is an admin. Trace a few requests.',
    steps: [
      { text: 'Ana sends `GET /tasks/31`. Her permissions are the viewer set: read only.',
        question: 'What does Ana get?', options: ['200 with the task', '403 because she is not the owner', '404 as if it did not exist'], answer: 0 },
      { text: 'Viewers may read, so `200`. Now Ana sends `DELETE /tasks/31`.',
        question: 'What does Ana get for the delete?', options: ['404', '403'], answer: 1 },
      { text: 'Ana can see the task but may not delete it, so `403 forbidden` is honest. Now Cy sends `GET /tasks/31`.',
        question: 'What does Cy get?', options: ['403', '404'], answer: 1 },
      { text: 'Cy cannot read the task at all, so the API answers `404`, exactly as for a missing task. Finally, Dee (admin) sends `PATCH /tasks/31`: admins may read and delete but not update, and she can read it, so she gets `403`.' },
    ],
    hints: ['First ask: can this user read the task at all?'],
    explanation: 'The policy computes the user\'s permission set, then answers: allowed, 403 if they can read but not act, or 404 if they cannot read. That hides other users\' tasks while staying honest with collaborators.',
    skills: ['authorization'],
  }),
  stepsEx({
    slug: 'worked-trace-list', title: 'GET /tasks with filters and a cursor',
    prompt: 'Ana requests `GET /tasks?tag=work&sort=priority&limit=2`. Trace how the query becomes SQL and a page.',
    steps: [
      { text: '`parseListQuery` validates every parameter: `tag` matches the pattern, `sort` is in the allowed list, `limit` is the string "2", converted to the number 2.',
        question: 'If the request had said `sort=owner_id`, what would happen?', options: ['400 with `sort: "invalid sort"`', 'The list would be sorted by owner_id'], answer: 0 },
      { text: 'Unknown sort names are rejected before any SQL exists. Next, `buildWhere` produces `owner_id = ? AND EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = tasks.id AND tt.tag = ?)` with params `[1, "work"]`.',
        question: 'How does `priority` reach the ORDER BY?', options: ['As a `?` placeholder', 'Through a whitelist mapping to a CASE expression'], answer: 1 },
      { text: 'The whitelist maps `priority` to `CASE priority WHEN \'high\' THEN 0 WHEN \'medium\' THEN 1 ELSE 2 END ASC, id ASC`. The query fetches `limit + 1 = 3` rows and gets 3.',
        question: 'What does the response contain?', options: ['3 tasks and no cursor, since all rows fit', '2 tasks and a nextCursor', '2 tasks and no cursor'], answer: 1 },
      { text: 'The third row only proves there is more, so the response holds 2 tasks and a `nextCursor`. (Keyset cursors in this project are built for the default `created_at, id` order; a cursor for a priority sort would need the priority rank in its key as well.) The client sends the cursor back to get the next page.' },
    ],
    hints: ['User input never becomes SQL text; it becomes params or whitelist choices.'],
    explanation: 'Validation narrows every parameter to known values, filters become placeholder fragments, sort becomes a whitelisted ORDER BY, and the limit + 1 probe decides whether a cursor is needed.',
    skills: ['pagination', 'injection-defense'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
