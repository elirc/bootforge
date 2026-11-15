import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

const recall = lesson('recall-deck', 'Recall Deck', `
## Studying with flashcards

Flashcards train **retrieval**: pulling an idea out of memory strengthens it far more than re-reading it. Answer out loud *before* flipping, then rate yourself honestly. "I sort of knew it" is a miss.

### Worked example

Front: *"Why do materialized paths end with a slash?"* Before flipping, give the whole answer: "So a prefix match on \`/1/4/\` cannot also match \`/1/40/\`. The separator makes 'starts with' mean 'inside this subtree'." If you only said "for prefix matching", you missed the part that prevents the bug, so rate it lower.

This deck covers the whole course: parent-scoped children, delete policies, materialized paths, positions and rank keys, then junction tables, polymorphic parents, nested saves and counter caches.

### Common mistakes

- Flipping first and deciding afterwards that you knew it.
- Rating generously, so the scheduler stops showing cards you actually miss.
- Memorising the card's wording instead of explaining the idea with your own example.
`, [
  flashcard({ slug: 'card-lab-chain', front: 'What must `GET /projects/1/tasks/9` check besides "task 9 exists"?', back: 'That task 9 belongs to project 1 **and** that project 1 belongs to the caller\'s organisation (taken from the session). Either failure is a 404.', explanation: 'One JOIN query checks the whole chain.', skills: ['authorization'] }),
  flashcard({ slug: 'card-lab-rules', front: 'Give one relationship each that fits CASCADE, RESTRICT and SET NULL.', back: 'CASCADE: invoice → invoice lines. RESTRICT: customer → invoices. SET NULL: user → tasks they are assigned to.', explanation: 'Parts go with their whole; meaningful records block deletes; optional links are cleared.' }),
  flashcard({ slug: 'card-lab-cycle', front: 'How do you detect that moving a node would create a cycle, using materialized paths?', back: 'The destination\'s path starts with the node\'s path, which means the destination is the node itself or one of its descendants.', explanation: 'With slash-terminated paths it is one `startsWith`.' }),
  flashcard({ slug: 'card-lab-rank', front: 'Why can fractional rank keys always fit a new key between two neighbours?', back: 'Strings can always go one character deeper: between "i" and "j" there is "ii". Keys never end in "0", so there is always room before a key too.', explanation: 'The cost is key growth, handled by occasional rebalancing.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-lab-composite-key', front: 'Why is "check with a SELECT, then INSERT" not enough to keep a (team, user) membership unique?', back: 'Two requests can both see "no row" and both insert. Only a unique or primary key on the pair makes the database refuse the second one; `ON CONFLICT DO NOTHING` then turns that refusal into a harmless no-op.', explanation: 'Uniqueness is a property of the data, so it is enforced where the data lives.', skills: ['idempotency'] }),
  flashcard({ slug: 'card-lab-poly-jobs', front: 'With `comments(target_type, target_id)` there is no foreign key. Which three jobs does your code take over?', back: 'Checking the parent exists when a comment is created, deleting the comments in the same transaction as their parent, and sweeping for orphans that slipped through.', explanation: 'An allow-list of types comes first: it decides which table the id is checked against.' }),
  flashcard({ slug: 'card-lab-child-version', front: 'A save changes only an order\'s line items. Why must the order\'s version still go up?', back: 'The version stands for the whole aggregate. If it stayed the same, another editor holding the old version could save over line changes they never saw.', explanation: 'One version, checked and bumped inside the save\'s transaction, covers parent and children alike.', skills: ['consistency'] }),
  flashcard({ slug: 'card-lab-drift', front: 'What is "drift" in a counter cache, and what two tools deal with it?', back: 'The stored count no longer equals the real number of rows. A scheduled drift query (stored versus `COUNT`) detects it, and a batched, idempotent recount job repairs it.', explanation: 'The drift number is also a monitor: if it keeps growing, some write path is skipping the counter.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Studying with Parsons problems

A Parsons problem gives you the right lines in the wrong order, so you practise **structure** without fighting syntax. Before dragging, say the steps aloud and note which line needs a value that another line produces. Distractors are near-copies with one decisive difference: read them character by character.

### Worked example

For a subtree move the steps are: start the transaction → read both paths → reject missing or cyclic moves → update the node's parent → rewrite the paths → commit. The path rewrite needs the old path, which only exists after the read, so the read must come first. A distractor might use \`LIKE oldPath.slice(0, -1) + '%'\`; you reject it because it drops the trailing slash.

### Common mistakes

- Ordering lines by how they look rather than by what they depend on.
- Missing a distractor that differs by one token.
- Forgetting that \`ROLLBACK\` on early returns is part of the structure.
`, [
  parsonsEx({ slug: 'parsons-lab-scoped-query', title: 'A chain-checking query', prompt: 'Arrange the SQL that loads task `?` of project `?` for organisation `?`.', lines: [
    'SELECT t.id, t.title',
    'FROM tasks t',
    'JOIN projects p ON p.id = t.project_id',
    'WHERE t.id = ? AND t.project_id = ? AND p.org_id = ?',
  ], distractors: ['WHERE t.id = ? AND t.project_id = ?'], hints: ['SELECT, FROM, JOIN, WHERE.'], explanation: 'The JOIN brings in the parent so its organisation can be checked. The distractor skips the tenant check.', skills: ['sql-joins'] }),
  parsonsEx({ slug: 'parsons-lab-move-tx', title: 'Move a subtree', prompt: 'Arrange the body of `moveCategory` (error handling omitted).', lines: [
    "db.exec('BEGIN IMMEDIATE');",
    "const read = db.prepare('SELECT path FROM categories WHERE id = ?'), node = read.get(id), dest = read.get(newParentId);",
    "if (!node || !dest || dest.path.startsWith(node.path)) { db.exec('ROLLBACK'); return null; }",
    "db.prepare('UPDATE categories SET parent_id = CASE WHEN id = ? THEN ? ELSE parent_id END, path = ? || substr(path, ?) WHERE path LIKE ?').run(id, newParentId, dest.path + id + '/', node.path.length + 1, node.path + '%');",
    "db.exec('COMMIT');",
  ], distractors: ["db.prepare('UPDATE categories SET parent_id = CASE WHEN id = ? THEN ? ELSE parent_id END, path = ? || substr(path, ?) WHERE path LIKE ?').run(id, newParentId, dest.path + id + '/', node.path.length + 1, node.path.slice(0, -1) + '%');"], hints: ['Reads happen inside the transaction.'], explanation: 'Begin, read both paths, reject bad moves, update the parent and rewrite the subtree in one statement, commit. The distractor drops the trailing slash and would drag sibling subtrees such as `/1/40/` along.', skills: ['sql-transactions'] }),
  parsonsEx({ slug: 'parsons-lab-plan', title: 'Walk the cascade', prompt: 'Arrange the breadth-first walk in `planDelete`.', lines: [
    'const deletes = [entity];',
    'const seen = new Set(deletes);',
    'for (let i = 0; i < deletes.length; i++) {',
    "  for (const r of relations) if (r.parent === deletes[i] && r.onDelete === 'cascade' && !seen.has(r.child)) { seen.add(r.child); deletes.push(r.child); }",
    '}',
  ], hints: ['The Set is built from the array.'], explanation: 'The queue (`deletes`) grows while the loop walks it; `seen` stops cycles.', skills: ['problem-solving'] }),
  parsonsEx({ slug: 'parsons-lab-key', title: 'Digit-by-digit midpoint', prompt: 'Arrange the loop body of `keyBetween`.', lines: [
    'const da = i < lo.length ? DIGITS.indexOf(lo[i]) : 0, db = hi !== null && i < hi.length ? DIGITS.indexOf(hi[i]) : DIGITS.length;',
    'const mid = Math.floor((da + db) / 2); if (mid > da) return out + DIGITS[mid];',
    'out += DIGITS[da]; if (da !== db) hi = null;',
  ], hints: ['Equal digits are copied; adjacent digits go one level deeper.'], explanation: 'Read both digits, copy while equal, return the middle digit when there is room, otherwise keep `a`\'s digit and drop the upper bound.', skills: ['problem-solving'] }),
  parsonsEx({ slug: 'parsons-lab-attach', title: 'Idempotent attach', prompt: 'Arrange the body of `addMember(db, teamId, userId, role, now)`, which must be safe to retry.', lines: [
    "const { changes } = db.prepare('INSERT INTO memberships(team_id, user_id, role, joined_at) VALUES (?, ?, ?, ?) ON CONFLICT(team_id, user_id) DO NOTHING').run(teamId, userId, role, now);",
    "const row = db.prepare('SELECT role, joined_at FROM memberships WHERE team_id = ? AND user_id = ?').get(teamId, userId);",
    'return { created: changes === 1, role: row.role, joinedAt: row.joined_at };',
  ], distractors: ["const { changes } = db.prepare('INSERT OR REPLACE INTO memberships(team_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)').run(teamId, userId, role, now);"], hints: ['The row is read after the insert, so it exists either way.'], explanation: 'Insert or skip, then read what is stored, then report. The distractor replaces an existing membership, which would reset its role and join date on every retry.', skills: ['idempotency'] }),
  parsonsEx({ slug: 'parsons-lab-poly-delete', title: 'Delete a task with its comments', prompt: 'Arrange the body of `deleteTask(db, taskId)` for polymorphic comments `(target_type, target_id)`.', lines: [
    "db.exec('BEGIN IMMEDIATE');",
    'try {',
    "  const gone = db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);",
    "  if (gone.changes === 0) { db.exec('ROLLBACK'); return { ok: false, error: 'not_found' }; }",
    "  const res = db.prepare(\"DELETE FROM comments WHERE target_type = 'task' AND target_id = ?\").run(taskId);",
    "  db.exec('COMMIT');",
    '  return { ok: true, comments: res.changes };',
    "} catch (error) { db.exec('ROLLBACK'); throw error; }",
  ], distractors: ["  const res = db.prepare('DELETE FROM comments WHERE target_id = ?').run(taskId);"], hints: ['The comment cleanup only runs once the task is known to exist.'], explanation: 'Both deletes sit inside one transaction, and the cleanup names the type as well as the id. The distractor would also delete comments on a project that shares the id.', skills: ['sql-transactions'] }),
  parsonsEx({ slug: 'parsons-lab-plan-lines', title: 'Plan nested child writes', prompt: 'Arrange the loop of `planLines`. `byId` maps stored line ids to lines; `create`, `update`, `unknownIds` and the set `kept` start empty.', lines: [
    'for (const line of incoming) {',
    '  if (line.id === undefined) { create.push(line); continue; }',
    '  const old = byId.get(line.id);',
    '  if (!old) { unknownIds.push(line.id); continue; }',
    '  kept.add(line.id); if (old.sku !== line.sku || old.qty !== line.qty) update.push(line);',
    '}',
    'const removeIds = [...byId.keys()].filter((id) => !kept.has(id));',
  ], hints: ['A line without an id never reaches the lookup.', '`removeIds` needs the finished `kept` set.'], explanation: 'New lines are split off first, unknown ids second, and only known lines are compared. What was stored but never kept is removed, which can only be computed after the loop.', skills: ['data-transformation'] }),
  parsonsEx({ slug: 'parsons-lab-recount', title: 'The batched recount statement', prompt: 'Arrange the SQL that corrects the wrong counters of one batch of posts (ids after `?` up to and including `?`) and leaves correct rows unwritten.', lines: [
    'UPDATE posts',
    'SET comment_count = (SELECT COUNT(*) FROM comments c WHERE c.post_id = posts.id)',
    'WHERE id > ? AND id <= ?',
    '  AND comment_count <> (SELECT COUNT(*) FROM comments c WHERE c.post_id = posts.id);',
  ], distractors: ['SET comment_count = comment_count + (SELECT COUNT(*) FROM comments c WHERE c.post_id = posts.id)'], hints: ['UPDATE, SET, WHERE, then the extra condition.'], explanation: 'The correlated subquery gives each post its real count (0 when it has no comments), the id range limits the statement to one batch, and the last condition skips rows that are already right. The distractor adds the real count to the stored one: a delta, which is wrong the first time and worse on every rerun.', skills: ['sql-aggregation'] }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Studying with completion problems

Each blank hides one decision: a keyword, an operator, a delete rule. Read the whole template first; the surrounding lines usually rule out every answer but one. Completion problems sit between reading a finished solution and writing one from nothing: the structure is given, so all your attention goes to the token that carries the meaning. In this course that token is usually the one that separates a safe statement from a broken one (\`LEFT\` versus an inner join, \`AND order_id = ?\`, \`ON CONFLICT\`), so say why the alternative would be wrong before you type.

### Worked example

Template: \`assignee_id INTEGER REFERENCES users(id) ON DELETE ___\`. The comment says "deleting a user keeps their tasks, unassigned". CASCADE would delete the tasks and RESTRICT would block the user delete, so the blank is \`SET NULL\`.

### Common mistakes

- Answering what usually goes there instead of what this code needs.
- Ignoring constraints in the lines after the blank.
- Writing a whole clause when the blank is one keyword.
`, [
  fillEx({ slug: 'fill-lab-rules', title: 'Delete rules', prompt: 'Complete the foreign keys.', template: '-- an invoice line cannot exist without its invoice\ninvoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE ___,\n-- paid invoices must survive a customer delete\ncustomer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE ___', caseSensitive: false, blanks: [['CASCADE'], ['RESTRICT', 'NO ACTION']], hints: ['Part of a whole versus a record with meaning.'], explanation: 'Lines cascade with their invoice; invoices block customer deletes. (`NO ACTION` also blocks, with the check deferred to the end of the statement.)', skills: ['schema-design'] }),
  fillEx({ slug: 'fill-lab-subtree', title: 'The subtree query', prompt: 'Complete the query for every category under Kitchen (path `/1/4/`), Kitchen included.', template: "SELECT id FROM categories WHERE path ___ ?\n-- bound value: '/1/4/' + '___'", blanks: [['LIKE', 'like'], ['%']], hints: ['A prefix match with a wildcard.'], explanation: '`LIKE \'/1/4/%\'` matches Kitchen and everything below it, and nothing under `/1/40/`.', skills: ['schema-design'] }),
  fillEx({ slug: 'fill-lab-pragma', title: 'SQLite foreign keys', prompt: 'Complete the statement that turns on foreign-key enforcement for a SQLite connection.', template: 'PRAGMA ___ = ___;', caseSensitive: false, blanks: [['foreign_keys'], ['ON', '1', 'true']], hints: ['It is off by default, per connection.'], explanation: 'Without this pragma SQLite parses `REFERENCES` clauses but enforces nothing.', skills: ['schema-design'] }),
  fillEx({ slug: 'fill-lab-statuses', title: 'Relationship error codes', mode: 'text', prompt: 'Fill in the status codes.', template: 'Task exists but under another project in the URL: ___\nDelete blocked by a RESTRICT foreign key: ___\nMove would make a category its own ancestor: ___', blanks: [['404'], ['409'], ['409', '422', '400']], hints: ['Not found, conflict with existing data, invalid move.'], explanation: 'A mismatched parent is a missing resource (404). Dependents that block a delete conflict with current state (409). A cyclic move is commonly 409 or 422; pick one and document it.', skills: ['http-semantics'] }),
  fillEx({ slug: 'fill-lab-junction', title: 'A junction with payload', prompt: 'Complete the memberships table: one row per (team, user) pair, removed together with its team.', template: 'CREATE TABLE memberships(\n  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE ___,\n  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,\n  role TEXT NOT NULL,\n  ___ KEY (team_id, user_id)\n);', caseSensitive: false, blanks: [['CASCADE'], ['PRIMARY']], hints: ['A membership cannot outlive its team; the pair identifies the row.'], explanation: 'The cascade removes memberships with their team, and the composite primary key allows each pair once. A `UNIQUE (team_id, user_id)` constraint next to a surrogate id is the other common way to get the same guarantee.', skills: ['schema-design'] }),
  fillEx({ slug: 'fill-lab-poly-filter', title: 'Filter by the whole pair', prompt: 'Complete the query that lists the comments of one polymorphic target `{ type, id }`.', template: 'SELECT id, body FROM comments\nWHERE target_type = ? ___ target_id = ?\n-- bound values: target.___, target.id', blanks: [['AND', 'and'], ['type']], hints: ['Task 5 and project 5 are different parents.'], explanation: 'The parent is identified by type and id together. Filtering on the id alone mixes in comments of every other parent type that happens to share it.' }),
  fillEx({ slug: 'fill-lab-nested-version', title: 'Version arithmetic', mode: 'text', prompt: 'Order 1 is stored at version 3. Fill in the numbers.', template: 'A save sends version 3 and changes only one line. Stored version afterwards: ___\nA second client then saves, still sending version 3. HTTP status: ___\nThat second save fails. Stored version afterwards: ___', blanks: [['4'], ['409'], ['4']], hints: ['Every successful save bumps the version, whatever it changed.'], explanation: 'The first save bumps the version to 4 even though only a child changed. The second client\'s 3 no longer matches, so it gets a 409 and writes nothing, leaving the version at 4.', skills: ['consistency'] }),
  fillEx({ slug: 'fill-lab-drift', title: 'The drift query', prompt: 'Complete the query that returns the posts whose stored `comment_count` is wrong, including posts with no comments.', template: 'SELECT p.id, p.comment_count AS stored, COUNT(c.id) AS actual\nFROM posts p ___ JOIN comments c ON c.post_id = p.id\nGROUP BY p.id\n___ p.comment_count <> COUNT(c.id);', caseSensitive: false, blanks: [['LEFT', 'LEFT OUTER'], ['HAVING']], hints: ['Posts without comments must stay in the result.', 'The filter uses an aggregate, so it comes after grouping.'], explanation: '`LEFT JOIN` keeps posts that have no comments at all, where a stale non-zero count is a typical kind of drift. `HAVING` filters on the aggregate after grouping; `WHERE` cannot refer to `COUNT`.', skills: ['sql-aggregation'] }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Studying with spot-the-bug

Each item gives a symptom and some code. Trace the symptom's actual input through the code until state goes wrong, and click the line where the fault is **caused**. Relationship bugs are rarely syntax errors. The code runs and returns plausible data, and the fault is a boundary that is missing: a parent that was never checked, a type that was not filtered, a write outside the transaction, a counter changed without a row. So start from the data in the symptom ("project 5's comment", "the second click") and ask which line should have treated that case differently.

### Worked example

Symptom: "moving Kitchen also moved Garden". Input: Kitchen's path \`/1/4/\`, Garden's \`/1/40/\`. Trace the UPDATE's \`LIKE\` value: if the code builds \`/1/4%\`, Garden matches. The faulty line is the one that builds the pattern, not the UPDATE that runs it.

### Common mistakes

- Clicking where the wrong value surfaces instead of where it is produced.
- Fixing a different bug than the one described.
- Reasoning abstractly instead of with the symptom's data.
`, [
  spotEx({ slug: 'spot-lab-move-dest', title: 'Tasks moved into another tenant\'s project', prompt: '`moveTask` let a user move their task into a project owned by another organisation. Click the faulty line.', code: code`
    function moveTask(db, orgId, taskId, toProjectId) {
      const task = db.prepare('SELECT t.id FROM tasks t JOIN projects p ON p.id = t.project_id WHERE t.id = ? AND p.org_id = ?').get(taskId, orgId);
      if (!task) return { ok: false, error: 'not_found' };
      const dest = db.prepare('SELECT id, archived FROM projects WHERE id = ?').get(toProjectId);
      if (!dest || dest.archived) return { ok: false, error: 'bad_destination' };
      db.prepare('UPDATE tasks SET project_id = ? WHERE id = ?').run(toProjectId, taskId);
      return { ok: true };
    }
  `, bugLines: [4], hints: ['Both ends of the move need the tenant check.'], explanation: 'Line 4 loads the destination by id alone. Add `AND org_id = ?` with `orgId`, so another tenant\'s project is simply not found. (A real version also wraps the reads and the write in one transaction.)', skills: ['authorization'] }),
  spotEx({ slug: 'spot-lab-cycle', title: 'A category became its own grandparent', prompt: 'Moving *Kitchen* (`/1/4/`) under *Knives* (`/1/4/9/`) succeeded and broke the tree. Click the faulty line.', code: code`
    function canMove(nodePath, destPath) {
      if (destPath === nodePath) return false;
      return !nodePath.startsWith(destPath);
    }
  `, bugLines: [3], hints: ['Which path should be the prefix of which?'], explanation: 'Line 3 checks whether the node is inside the destination (moving to an ancestor, which is fine). It must check whether the destination is inside the node: `!destPath.startsWith(nodePath)`.', skills: ['debugging'] }),
  spotEx({ slug: 'spot-lab-rank-sort', title: 'Cards reorder on some machines', prompt: 'The board renders in a different order on machines with certain locale settings, although ranks are stored correctly. Click the faulty line.', code: code`
    function sortCards(cards) {
      return [...cards].sort((a, b) => a.rank.localeCompare(b.rank) || a.id - b.id);
    }
  `, bugLines: [2], hints: ['Which comparison did the rank algorithm assume?'], explanation: 'Line 2 compares ranks with `localeCompare`, whose ordering depends on locale and collation rules, while the keys were generated for plain code-unit order. Compare with `<`/`>` (and use a binary collation in SQL).', skills: ['debugging'] }),
  spotEx({ slug: 'spot-lab-preview-count', title: 'The preview says 0 comments', prompt: 'Deleting a project shows "also deletes 12 tasks and 0 comments", but its tasks have 30 comments. Click the faulty line.', code: code`
    function deletePreview(db, projectId) {
      const tasks = db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE project_id = ?').get(projectId).n;
      const comments = db.prepare('SELECT COUNT(*) AS n FROM comments WHERE task_id = ?').get(projectId).n;
      return { tasks, comments };
    }
  `, bugLines: [3], hints: ['What value is bound to `task_id`?'], explanation: 'Line 3 compares comments\' `task_id` with the project id. Join through tasks: `FROM comments c JOIN tasks t ON t.id = c.task_id WHERE t.project_id = ?`.', skills: ['sql-joins'] }),
  spotEx({ slug: 'spot-lab-sync-insert-all', title: 'Saving tags crashes on a kept tag', prompt: 'A post has tags 1 and 2. Saving the set `[2, 3]` fails with `UNIQUE constraint failed: post_tags.post_id, post_tags.tag_id`. Click the faulty line.', code: code`
    function syncPostTags(db, postId, tagIds, now) {
      const current = db.prepare('SELECT tag_id FROM post_tags WHERE post_id = ?').all(postId).map((r) => r.tag_id);
      const desired = [...new Set(tagIds)];
      const toAdd = desired.filter((id) => !current.includes(id));
      const toRemove = current.filter((id) => !desired.includes(id));
      for (const id of desired) db.prepare('INSERT INTO post_tags(post_id, tag_id, added_at) VALUES (?, ?, ?)').run(postId, id, now);
      for (const id of toRemove) db.prepare('DELETE FROM post_tags WHERE post_id = ? AND tag_id = ?').run(postId, id);
    }
  `, bugLines: [6], hints: ['Which list holds only the links that are missing?'], explanation: 'Line 6 inserts every desired tag, including tag 2, which is already linked. It must loop over `toAdd`. (A real version also wraps the reads and writes in one transaction.)', skills: ['debugging'] }),
  spotEx({ slug: 'spot-lab-poly-labels', title: 'A task comment is labelled with a project', prompt: 'In the activity feed, a comment on **task** 1 ("Login") is shown under the title "Web", which is the name of **project** 1. Click the faulty lines.', code: code`
    function attachLabels(rows, parents) {
      // parents: [{ type, id, label }] loaded with one query per type
      const labels = new Map();
      for (const p of parents) labels.set(p.id, p.label);
      return rows.map((r) => ({
        id: r.id,
        body: r.body,
        label: labels.get(r.target_id) ?? null,
      }));
    }
  `, bugLines: [4, 8], hints: ['Two parents share the id 1.'], explanation: 'Line 4 stores labels under the id alone, so project 1 overwrites task 1, and line 8 looks them up the same way. Both must use the pair, for example `p.type + ":" + p.id` and `r.target_type + ":" + r.target_id`.', skills: ['debugging'] }),
  spotEx({ slug: 'spot-lab-no-rollback', title: 'One failed save breaks every later request', prompt: 'A nested save hit a duplicate SKU and returned an error, as expected. Since then every request on that connection fails with `cannot start a transaction within a transaction`. Click the faulty line.', code: code`
    function saveOrder(db, input) {
      db.exec('BEGIN IMMEDIATE');
      try {
        applyLines(db, input.id, input.lines);
        db.prepare('UPDATE orders SET note = ?, version = version + 1 WHERE id = ?').run(input.note, input.id);
        db.exec('COMMIT');
        return { ok: true };
      } catch (error) {
        throw error;
      }
    }
  `, bugLines: [9], hints: ['What state is the connection in when the error leaves the function?'], explanation: 'The `catch` on line 9 rethrows without `ROLLBACK`, so the transaction opened on line 2 stays open (with the earlier line writes still pending in it). The next `BEGIN` on the same connection then fails. Roll back before rethrowing.', skills: ['sql-transactions', 'debugging'] }),
  spotEx({ slug: 'spot-lab-counter-read-write', title: 'Two comments, one increment', prompt: 'The route handler loads the post (for its permission check) and passes it to `addComment`. Two users commented on the same post at the same moment on a multi-connection database. Both comments were saved, but `comment_count` went from 5 to 6. Click the faulty line.', code: code`
    function addComment(db, post, body) {
      db.exec('BEGIN');
      try {
        db.prepare('INSERT INTO comments(post_id, body) VALUES (?, ?)').run(post.id, body);
        db.prepare('UPDATE posts SET comment_count = ? WHERE id = ?').run(post.comment_count + 1, post.id);
        db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    }
  `, bugLines: [5], hints: ['Both requests were handed a post that said 5.'], explanation: 'Line 5 writes a value computed from a count that was loaded before the transaction, so both requests write 6. Make the update relative: `SET comment_count = comment_count + 1 WHERE id = ?`, and the database applies each increment to the current value.', skills: ['consistency', 'debugging'] }),
]);

const matching = lesson('matching', 'Matching', `
## Studying with matching

Matching practises **discrimination**: telling apart ideas that sound alike. The ordering models and tree models in this course all "store an order" or "store a hierarchy". The skill is knowing which operation each one makes cheap. Before choosing, name that one property for every left item. The later modules add more look-alikes: three ways to store a polymorphic parent, counters kept by triggers or by application code, a diff-based sync next to a full replace. Each pair solves the same problem and fails in a different way, and telling them apart by their failure is what the matching sets below ask for.

### Worked example

Left: *"Gapped integers"*. Unique property: one write per move **until** the gap runs out and a renumber is needed. "Always one write" describes rank keys instead. Matching on "one write" alone picks wrong; matching on "until a renumber" picks right.

### Common mistakes

- Matching on shared words instead of meaning.
- Forcing the last items to fit after locking early guesses.
- Not reading every right-hand option first.
`, [
  matchEx({ slug: 'match-lab-status', title: 'Situation → response', prompt: 'Match each situation to the API response.', pairs: [['Child under the wrong parent in the URL', '404 Not Found'], ['Delete blocked by dependents', '409 has_dependents'], ['Moved successfully', '200 with the new position'], ['Destination project is archived', '409 destination_archived']], hints: ['Missing versus conflicting.'], explanation: 'A wrong parent is a missing resource; blocked deletes and archived destinations conflict with current state and should say why.' }),
  matchEx({ slug: 'match-lab-trees', title: 'Tree task → technique', prompt: 'Match each hierarchy task to the technique this course used.', pairs: [['Everything under Kitchen', 'path LIKE prefix plus %'], ['Breadcrumbs', 'split the path into ids'], ['Prevent cycles', 'destination path must not start with node path'], ['Move a subtree', 'one UPDATE with substr and ||']], hints: ['Each is a single expression over paths.'], explanation: 'Materialized paths turn hierarchy questions into string operations on one column (use GLOB or a range for an index-friendly prefix lookup in SQLite).' }),
  matchEx({ slug: 'match-lab-bugs', title: 'Symptom → cause', prompt: 'Match each symptom to its cause.', pairs: [['Sibling subtree dragged along', 'prefix without the trailing slash'], ['Cross-tenant child read', 'parent checked but not its org'], ['Children left after delete', 'foreign keys not enabled'], ['Duplicate positions after a move', 'shift range excludes the target'], ['Order differs by locale', 'localeCompare on rank keys']], hints: ['Each cause is one line in this course.'], explanation: 'Each relationship bug in this course comes from one missing boundary: a separator, a scope, a pragma, an inclusive range, a collation.' }),
  matchEx({ slug: 'match-lab-moves', title: 'Move API → robustness', prompt: 'Match each move API with how it behaves when someone else edits the list at the same time.', pairs: [['position: 3', 'lands wherever index 3 now is'], ['beforeId: 12', 'lands next to the neighbour the user saw'], ['full reordered id array', 'overwrites the other user\'s change'], ['afterId plus server-computed rank', 'one write, intent preserved']], hints: ['Which ones carry the user\'s intent?'], explanation: 'Neighbour-relative moves with server-side ranks preserve intent and write one row; indexes and whole arrays do not survive concurrency.' }),
  matchEx({ slug: 'match-lab-junction-bugs', title: 'Many-to-many symptom → cause', prompt: 'Match each symptom to its cause.', pairs: [['A double click creates two memberships', 'no unique key on the pair'], ['A retried invite returns a 500', 'SELECT first, INSERT second'], ['3 members and 2 documents show as 6 of each', 'two joined relations counted without DISTINCT'], ['Every tag shows "added today" after one edit', 'delete-all-insert-all sync'], ['An owner of team A edits team B\'s documents', 'team id read from the request body']], hints: ['Each cause is one design shortcut.'], explanation: 'Junction bugs come from treating the link as disposable: no key, no conflict handling, rows rewritten instead of diffed, and authorization that does not walk through the link the record actually has.' }),
  matchEx({ slug: 'match-lab-poly-techniques', title: 'Polymorphic task → technique', prompt: 'Match each task on `comments(target_type, target_id)` to the technique this course used.', pairs: [['Refuse a comment on type "user"', 'server-side allow-list of types'], ['Comments disappear with their task', 'two deletes in one transaction'], ['Find comments whose parent is gone', 'anti-join against each parent table'], ['Titles for a mixed feed in three queries', 'group ids by type, one IN query each'], ['Parent references the database enforces', 'one nullable FK column per parent']], hints: ['Four compensate for the missing foreign key; one avoids losing it.'], explanation: 'The (type, id) pair trades referential integrity for flexibility, and each technique buys part of it back. The last option is the alternative model that keeps real foreign keys.', skills: ['data-integrity'] }),
  matchEx({ slug: 'match-lab-nested-mistakes', title: 'Nested-save mistake → consequence', prompt: 'Match each mistake in a "save order with lines" handler to what goes wrong.', pairs: [['Child writes outside the transaction', 'half-saved order after an error'], ['Version bumped only for parent fields', 'stale line edits overwrite silently'], ['UPDATE line WHERE id = ? only', 'lines of other orders can be edited'], ['Response is just { ok: true }', 'client lacks new ids and version'], ['Unknown line id treated as new', 'an edited line is duplicated']], hints: ['Atomicity, concurrency, ownership, freshness, identity.'], explanation: 'Each mistake drops one guarantee of an aggregate save. Together the five fixes are the whole recipe: one transaction, one version, scoped child ids, a returned aggregate and strict id handling.' }),
  matchEx({ slug: 'match-lab-rollup-terms', title: 'Rollup term → meaning', prompt: 'Match each term to its meaning.', pairs: [['Counter cache', 'a count stored on the parent row'], ['Drift', 'stored value disagrees with the rows'], ['Recount job', 'overwrites wrong values in batches'], ['Relative update', 'new value computed inside the statement'], ['Trigger', 'runs for every write to the table']], hints: ['Two are about keeping the value right, two about fixing it.'], explanation: 'A counter cache is the stored value; relative updates and triggers keep it right as rows change; the drift check and the recount job find and repair the cases they miss.', skills: ['caching'] }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Studying with worked examples

Each worked example reveals an expert solution step by step and asks you to **predict the next step** first. Commit to an answer before you click, even a guess; a wrong prediction is the most useful moment, so re-read that step. The examples here follow one request through several statements, because that is where relationship features go wrong: between the check and the write, between the first child and the last, between the row and its counter. At each checkpoint, picture the database as it is at that instant, including what a second request would see.

### Worked example

Step: "The admin deletes customer 7, who has invoices; the FK is \`ON DELETE RESTRICT\`." Checkpoint: "What does the API return?" Predict with the course's rule (blocked deletes conflict with state): \`409 has_dependents\`. The reveal confirms it and suggests archiving instead.

### Common mistakes

- Clicking through without predicting.
- Treating a wrong prediction as failure instead of a cue to slow down.
- Skipping the last step, which shows the finished solution.
`, [
  stepsEx({ slug: 'worked-lab-move-task', title: 'Moving a task between projects', prompt: 'Task 100 (project 1, org 10) is moved to project 2 (org 10), which has tasks at positions 1 and 2.', steps: [
    { text: 'The transaction starts and the task is loaded through its project, checking org 10.', question: 'What does the destination lookup check?', options: ['Exists, same org, not archived', 'Exists only', 'Same name as the source project, so the task keeps its context'], answer: 0 },
    { text: 'Project 2 passes all three checks.', question: 'Which position does task 100 get?', options: ['3', '1', '2'], answer: 0 },
    { text: 'Max position 2 plus 1 gives 3. The UPDATE runs and the transaction commits, so concurrent moves cannot pick the same end position.' },
  ], hints: ['Both ends are checked; the end is max + 1.'], explanation: 'Moves are authorization plus ordering inside one transaction.', skills: ['authorization'] }),
  stepsEx({ slug: 'worked-lab-plan-delete', title: 'Planning a user delete', prompt: 'Relations: user → session (cascade), user → task.assignee (set null), user → message.author (restrict).', steps: [
    { text: 'Walk the cascade edges from user.', question: 'Which types are deleted?', options: ['user and session', 'user, session and task', 'user only'], answer: 0 },
    { text: 'Sessions go with the user. Next, the set-null edge.', question: 'What happens to the tasks?', options: ['assignee becomes null', 'they are deleted', 'the delete is blocked'], answer: 0 },
    { text: 'Tasks stay and become unassigned. The restrict edge blocks the delete while the user has authored messages, so the UI should offer deactivation (anonymising the author) instead of a hard delete.' },
  ], hints: ['Cascade, then set null, then restrict.'], explanation: 'Planning from the relationship graph produces the exact confirmation text and the blocker.', skills: ['schema-design'] }),
  stepsEx({ slug: 'worked-lab-renumber', title: 'No room between neighbours', prompt: 'Items X(1), Y(2), Z(3) with gapped logic; move Z before Y.', steps: [
    { text: 'prev is X at 1, next is Y at 2.', question: 'Is there an integer strictly between 1 and 2?', options: ['No', 'Yes, 1.5', 'Yes, 2'], answer: 0 },
    { text: 'There is no room, so renumber the list in order: X 1000, Y 2000, Z 3000.', question: 'What position does Z get now?', options: ['1500', '2500', '1000'], answer: 0 },
    { text: 'The midpoint of 1000 and 2000 is 1500, and the new order is X, Z, Y. All of this happens in one transaction, and renumbering is rare once gaps exist.' },
  ], hints: ['Renumber, then take the midpoint.'], explanation: 'The fallback keeps the one-write fast path honest.', skills: ['data-transformation'] }),
  stepsEx({ slug: 'worked-lab-keys', title: 'Inserting between adjacent keys', prompt: 'Ranks: A "i", B "j". Insert C between them.', steps: [
    { text: 'The first digits differ: i (18) and j (19).', question: 'Is there a digit strictly between them?', options: ['No', 'Yes', 'Only for uppercase letters'], answer: 0 },
    { text: 'They are adjacent, so keep "i" and continue with no upper bound.', question: 'What comes next?', options: ['The middle digit "i", giving "ii"', 'The digit "0", giving "i0"', 'The digit "z", giving "iz"'], answer: 0 },
    { text: 'With no upper bound, the middle of 0..36 is 18, so the key is "ii", and "i" < "ii" < "j". A trailing "0" is never produced, so there is always room before a key too.' },
  ], hints: ['Adjacent digits mean one level deeper.'], explanation: 'This is exactly how decimals work: between 0.8 and 0.9 lies 0.85.', skills: ['problem-solving'] }),
  stepsEx({ slug: 'worked-lab-retried-invite', title: 'An invite that is sent twice', prompt: 'A flaky network makes the client send `PUT /teams/10/members/3` with `{ "role": "viewer" }` twice. `memberships` has primary key `(team_id, user_id)` and the handler uses `INSERT ... ON CONFLICT DO NOTHING`.', steps: [
    { text: 'The first request inserts the row: `changes` is 1.', question: 'What status does the first request return?', options: ['200', '201', '204'], answer: 1 },
    { text: 'A membership was created, so 201. The second, identical request arrives.', question: 'What does its INSERT do?', options: ['Throws a key violation', 'Adds a second row', 'Nothing; changes is 0'], answer: 2 },
    { text: 'The conflict clause skips the insert. The handler reads the stored row and answers 200 with it.', question: 'The retry had said `"role": "owner"` instead. What is the stored role now?', options: ['viewer', 'owner', 'both, in two rows'], answer: 0 },
    { text: 'Still viewer: attach means "make sure the pair exists" and never rewrites payload. Changing a role is a separate, explicit operation with its own authorization (and its own "keep one owner" rule).' },
  ], hints: ['Attach is idempotent and never edits an existing link.'], explanation: 'The key plus the conflict clause make retries harmless, and keeping role changes out of attach keeps a retry from escalating anything.', skills: ['idempotency'] }),
  stepsEx({ slug: 'worked-lab-poly-delete', title: 'Deleting a project that has comments', prompt: 'Comments are stored as `(target_type, target_id)`. Project 5 has 4 comments; task 5 has 2. An admin deletes project 5.', steps: [
    { text: 'The handler opens a transaction and deletes the row from `projects`.', question: 'What happens to the 4 comments at this point?', options: ['The database cascades to them', 'Nothing yet', 'The delete is refused'], answer: 1 },
    { text: 'There is no foreign key, so the database does nothing. The handler must delete them itself.', question: 'Which condition does its DELETE need?', options: ['target_id = 5', "target_type = 'project'", 'both of these'], answer: 2 },
    { text: 'With the id alone, task 5\'s comments would go too; with the type alone, every project\'s comments would. Both conditions together remove exactly 4 rows.', question: 'The comment delete throws. Does project 5 still exist afterwards?', options: ['Yes, the transaction rolls back', 'No, it was already deleted', 'Only until the next request'], answer: 0 },
    { text: 'Both deletes share the transaction, so the project is back and nothing is orphaned. A nightly orphan sweep still runs, because some other delete path may not be this careful.' },
  ], hints: ['The application does the cascade by hand.'], explanation: 'Type and id identify the children, one transaction ties their fate to the parent, and the sweep covers the paths that forget.', skills: ['data-integrity'] }),
  stepsEx({ slug: 'worked-lab-nested-conflict', title: 'Two editors, one order', prompt: 'Order 1 is at version 3 with lines 11 and 12. Ana and Ben both open it. Ana changes the quantity of line 11 and saves. Then Ben, who deleted line 12 in his copy, saves.', steps: [
    { text: 'Ana\'s save sends version 3. It matches, line 11 is updated, and the transaction commits.', question: 'What is the stored version now?', options: ['3', '4', '5'], answer: 1 },
    { text: 'Version 4: every successful save bumps it, even a child-only one. Ben\'s request arrives with version 3 and lines `[11 (old quantity)]`.', question: 'What does the server answer?', options: ['200, and line 12 is deleted', '409 with the current version', '422 because line 12 is missing'], answer: 1 },
    { text: 'The versions differ, so nothing is written and Ben gets a 409. Without the bump his save would have matched, deleted line 12 and put the old quantity back on line 11.', question: 'What should Ben\'s client do next?', options: ['Resend the same lines with version 4', 'Reload, then reapply his change', 'Drop the version field'], answer: 1 },
    { text: 'Ben reloads version 4 (with Ana\'s quantity), deletes line 12 again and saves with version 4. Blindly resending with the new number would defeat the check: the version is a promise that the client has seen that state.' },
  ], hints: ['One version covers the order and its lines.'], explanation: 'The parent version makes concurrent child edits visible as conflicts instead of silent overwrites.', skills: ['consistency'] }),
  stepsEx({ slug: 'worked-lab-recount', title: 'A recount job in batches', prompt: 'A table has posts with ids 1, 2, 3, 7 and 9. Posts 2 and 9 have a wrong `comment_count`. The job calls `repairCounts(db, afterId, 2)` starting with `afterId = 0`.', steps: [
    { text: 'The first batch examines posts 1 and 2 and corrects post 2.', question: 'What does the first call return?', options: ['fixed 2, next 2', 'fixed 1, next 2', 'fixed 1, next 3'], answer: 1 },
    { text: 'One row was wrong, and the cursor is the last id examined: `{ fixed: 1, nextAfterId: 2 }`. The second batch examines posts 3 and 7; both are right.', question: 'What does the second call return?', options: ['fixed 0, next 7', 'fixed 0, next null', 'fixed 2, next 7'], answer: 0 },
    { text: 'Nothing to fix, but the batch was full, so the cursor moves to 7. The third batch finds only post 9 and corrects it.', question: 'What does the third call return?', options: ['fixed 1, next 9', 'fixed 1, next 11', 'fixed 1, next null'], answer: 2 },
    { text: 'A short batch means the table is finished: `{ fixed: 1, nextAfterId: null }`. The job logs "fixed 2". Run again tomorrow it logs "fixed 0", unless some write path is still leaking.' },
  ], hints: ['The cursor is an id, not a row count.', 'A batch shorter than the batch size ends the job.'], explanation: 'Small transactions, an id cursor and writes only where values differ make the job safe to run on a live table and to rerun at any time.', skills: ['background-jobs'] }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
