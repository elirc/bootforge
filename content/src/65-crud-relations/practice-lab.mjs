import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

const recall = lesson('recall-deck', 'Recall Deck', `
## Studying with flashcards

Flashcards train **retrieval**: pulling an idea out of memory strengthens it far more than re-reading it. Answer out loud *before* flipping, then rate yourself honestly. "I sort of knew it" is a miss.

### Worked example

Front: *"Why do materialized paths end with a slash?"* Before flipping, give the whole answer: "So a prefix match on \`/1/4/\` cannot also match \`/1/40/\`. The separator makes 'starts with' mean 'inside this subtree'." If you only said "for prefix matching", you missed the part that prevents the bug, so rate it lower.

This deck covers the whole course: parent-scoped children, delete policies, materialized paths, positions and rank keys.

### Common mistakes

- Flipping first and deciding afterwards that you knew it.
- Rating generously, so the scheduler stops showing cards you actually miss.
- Memorising the card's wording instead of explaining the idea with your own example.
`, [
  flashcard({ slug: 'card-lab-chain', front: 'What must `GET /projects/1/tasks/9` check besides "task 9 exists"?', back: 'That task 9 belongs to project 1 **and** that project 1 belongs to the caller\'s organisation (taken from the session). Either failure is a 404.', explanation: 'One JOIN query checks the whole chain.', skills: ['authorization'] }),
  flashcard({ slug: 'card-lab-rules', front: 'Give one relationship each that fits CASCADE, RESTRICT and SET NULL.', back: 'CASCADE: invoice → invoice lines. RESTRICT: customer → invoices. SET NULL: user → tasks they are assigned to.', explanation: 'Parts go with their whole; meaningful records block deletes; optional links are cleared.' }),
  flashcard({ slug: 'card-lab-cycle', front: 'How do you detect that moving a node would create a cycle, using materialized paths?', back: 'The destination\'s path starts with the node\'s path, which means the destination is the node itself or one of its descendants.', explanation: 'With slash-terminated paths it is one `startsWith`.' }),
  flashcard({ slug: 'card-lab-rank', front: 'Why can fractional rank keys always fit a new key between two neighbours?', back: 'Strings can always go one character deeper: between "i" and "j" there is "ii". Keys never end in "0", so there is always room before a key too.', explanation: 'The cost is key growth, handled by occasional rebalancing.', skills: ['data-transformation'] }),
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
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Studying with completion problems

Each blank hides one decision: a keyword, an operator, a delete rule. Read the whole template first; the surrounding lines usually rule out every answer but one.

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
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Studying with spot-the-bug

Each item gives a symptom and some code. Trace the symptom's actual input through the code until state goes wrong, and click the line where the fault is **caused**.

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
]);

const matching = lesson('matching', 'Matching', `
## Studying with matching

Matching practises **discrimination**: telling apart ideas that sound alike. The ordering models and tree models in this course all "store an order" or "store a hierarchy". The skill is knowing which operation each one makes cheap. Before choosing, name that one property for every left item.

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
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Studying with worked examples

Each worked example reveals an expert solution step by step and asks you to **predict the next step** first. Commit to an answer before you click, even a guess; a wrong prediction is the most useful moment, so re-read that step.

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
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
