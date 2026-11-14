import { lesson, module_, codeEx, quiz, flashcard, spotEx, matchEx, stepsEx, writtenEx, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, DB, USABLE, HOUSE_LINK } from '../_crud.mjs';
import { ticketResolveComments, ticketCascadeOrphans } from './_tickets.mjs';
import multiTenancy from './tenancy.mjs';

const TAGS_SQL = "db.exec(\"CREATE TABLE posts(id INTEGER PRIMARY KEY, title TEXT NOT NULL); CREATE TABLE tags(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE); CREATE TABLE post_tags(post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, tag_id INTEGER NOT NULL REFERENCES tags(id), PRIMARY KEY(post_id, tag_id)); INSERT INTO posts VALUES (1,'Intro'),(2,'Deep dive'); INSERT INTO tags VALUES (1,'js'),(2,'node'),(3,'web'); INSERT INTO post_tags VALUES (1,1),(1,2),(1,3),(2,1);\"); const names = (p) => db.prepare('SELECT t.name FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = ? ORDER BY t.name').all(p).map((r) => r.name);";

const { t, ref, S, has } = crudHelpers('crud-relations');
const M = 'parent-child';

const ORG_SQL = "db.exec(\"CREATE TABLE projects(id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL, name TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0); CREATE TABLE tasks(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id), title TEXT NOT NULL, position INTEGER NOT NULL); INSERT INTO projects VALUES (1,10,'Web',0),(2,10,'Mobile',0),(3,20,'Other org',0),(4,10,'Old',1); INSERT INTO tasks VALUES (100,1,'Login',1),(101,1,'Signup',2),(102,2,'Push',1),(103,3,'Secret',1);\");";

// ---------- Lesson 1: scoping children to parents ----------

const scoped = lesson('scoped-children', 'Scoping Children to Parents', `
## The URL makes a promise

\`GET /projects/1/tasks/102\` promises "task 102 **of project 1**". The handler has to check the whole chain, not just that task 102 exists:

1. the task belongs to project 1, and
2. project 1 belongs to the caller's organisation.

If either link fails, answer **404**, exactly as if the task did not exist. A 403 would confirm that task 102 is real, and a 200 would serve task 102 from project 2 under project 1's URL, or worse, from another tenant. (This is the "missing or not yours" row of the ${HOUSE_LINK}.)

### Worked example: one query checks the chain

\`\`\`sql
SELECT t.id, t.title, t.project_id
FROM tasks t
JOIN projects p ON p.id = t.project_id
WHERE t.id = ? AND t.project_id = ? AND p.org_id = ?
\`\`\`

Line by line: the JOIN brings in the parent so its \`org_id\` can be checked. \`t.project_id = ?\` binds the task to the project in the URL. \`p.org_id = ?\` comes from the **authenticated session**, never from the request. A single query means there is no window between "check" and "load" in which the task could move.

### Moving a child to another parent

\`PATCH /tasks/102 { "projectId": 4 }\` is not a plain field edit. The caller must be allowed to write to **both** the source and the destination parent, the destination must accept children (an archived project should not), and the task usually needs a new \`position\` at the end of the destination list. Do it in one transaction. (*System Design for CRUD Apps* has a tenant-checked repository move; here the move also re-positions the task and enforces a destination rule.)

### Many-to-many children: replace the set as a diff

A post's tags (or a task's labels) are links in a join table, \`post_tags(post_id, tag_id)\`, with a composite primary key so a link exists once. When the editor saves the tag field, do not delete every link and insert them again. Compute the difference (\`add\` = wanted but not linked, \`remove\` = linked but not wanted) and apply it in one transaction: \`DELETE FROM post_tags WHERE post_id = ? AND tag_id NOT IN (?, ...)\`, then \`INSERT OR IGNORE\` for each wanted tag. Unchanged links are never touched, and readers never see the post without its tags.

### Common mistakes

- Loading the child by id alone and ignoring the parent in the URL.
- Taking the organisation id from the body or query string.
- Answering 403 for "exists but not yours", which leaks existence.
- Moving a child without checking access to the destination parent.
`, [
  quiz({
    slug: 'quiz-parent-mismatch',
    prompt: 'Task 102 exists in project 2. Both projects belong to your organisation. You request `GET /projects/1/tasks/102`. What should the API answer?',
    options: [
      '404, because task 102 is not a task of project 1',
      '200 with task 102, because you may see it',
      '301 redirect to `/projects/2/tasks/102`, the task\'s canonical location',
      '403, because the task is in a different project',
    ],
    answer: 0,
    hints: ['The URL names a specific parent.'],
    explanation: 'The resource `/projects/1/tasks/102` does not exist, so 404 is accurate. Serving it anyway lets clients build wrong links that seem to work, and makes it easy to forget the parent check where it matters (across tenants).',
    skills: ['authorization', 'http-semantics'],
  }),
  codeEx({
    slug: 'get-scoped-task',
    tier: 'core',
    title: 'Load a child through its parent (real SQLite)',
    prompt: 'Export `getTask(db, orgId, projectId, taskId)` for `projects(id, org_id, name, archived)` and `tasks(id, project_id, title, position)`. Return `{ id, title, projectId }` for the task only when it belongs to `projectId` AND that project belongs to `orgId`; otherwise `null`. Use ONE query with placeholders.',
    starter: S('getTask(db, orgId, projectId, taskId)'),
    solution: `export function getTask(db, orgId, projectId, taskId) {
  const row = db.prepare('SELECT t.id, t.title, t.project_id FROM tasks t JOIN projects p ON p.id = t.project_id WHERE t.id = ? AND t.project_id = ? AND p.org_id = ?').get(taskId, projectId, orgId);
  return row ? { id: row.id, title: row.title, projectId: row.project_id } : null;
}`,
    tests: [
      t('found through the right parent', `${has('getTask')} ${DB} ${ORG_SQL} assert.deepStrictEqual(mod.getTask(db, 10, 1, 101), { id: 101, title: 'Signup', projectId: 1 });`),
      t('wrong parent in the URL', `${has('getTask')} ${DB} ${ORG_SQL} assert.equal(mod.getTask(db, 10, 1, 102), null);`),
      t('another tenant, even with a matching parent', `${has('getTask')} ${DB} ${ORG_SQL} assert.equal(mod.getTask(db, 10, 3, 103), null); assert.deepStrictEqual(mod.getTask(db, 20, 3, 103), { id: 103, title: 'Secret', projectId: 3 });`),
      t('values are bound, not concatenated', `${has('getTask')} ${DB} ${ORG_SQL} const sqls = []; const orig0 = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return orig0(sql); }; mod.getTask(db, 10, 1, 101); assert.ok(sqls.every((s) => !/\\b(101|10)\\b/.test(s)), 'use placeholders: ' + sqls.join(' | '));`),
      t('one query', `${has('getTask')} ${DB} ${ORG_SQL} let n = 0; const orig = db.prepare.bind(db); db.prepare = (sql) => { n++; return orig(sql); }; mod.getTask(db, 10, 1, 100); assert.equal(n, 1, 'check the chain in a single query');`),
    ],
    hints: ['JOIN the parent so you can filter on its `org_id`.', 'Three conditions: task id, task\'s project, project\'s org.'],
    explanation: 'Checking the whole ownership chain in one query is both safer (no gap between check and load) and faster. The org id comes from the session, so a forged project id in the URL simply finds nothing.',
    skills: ['authorization', 'sql-joins'],
    reviewOf: ref(M, 'scoped-children', 'move-task'),
  }),
  codeEx({
    slug: 'move-task',
    title: 'Challenge: move a task to another project (real SQLite)',
    difficulty: 3,
    prompt: `Export \`moveTask(db, orgId, taskId, toProjectId)\` for the same tables. In ONE transaction:

1. Load the task and its current project; missing, or the project is not in \`orgId\` → \`{ ok: false, error: 'not_found' }\`.
2. Load the destination; missing or not in \`orgId\` → \`{ ok: false, error: 'destination_not_found' }\`; archived → \`{ ok: false, error: 'destination_archived' }\`.
3. Same project → \`{ ok: true, position: <current position> }\` with no write.
4. Otherwise set \`project_id = toProjectId\` and \`position = (max position in the destination) + 1\` (1 if it is empty), and return \`{ ok: true, position }\`.

Roll back on any error path or exception and leave the connection usable. Use placeholders.`,
    starter: S('moveTask(db, orgId, taskId, toProjectId)'),
    solution: `export function moveTask(db, orgId, taskId, toProjectId) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const task = db.prepare('SELECT t.id, t.project_id, t.position FROM tasks t JOIN projects p ON p.id = t.project_id WHERE t.id = ? AND p.org_id = ?').get(taskId, orgId);
    if (!task) { db.exec('ROLLBACK'); return { ok: false, error: 'not_found' }; }
    const dest = db.prepare('SELECT id, archived FROM projects WHERE id = ? AND org_id = ?').get(toProjectId, orgId);
    if (!dest) { db.exec('ROLLBACK'); return { ok: false, error: 'destination_not_found' }; }
    if (dest.archived) { db.exec('ROLLBACK'); return { ok: false, error: 'destination_archived' }; }
    if (task.project_id === toProjectId) { db.exec('ROLLBACK'); return { ok: true, position: task.position }; }
    const { m } = db.prepare('SELECT COALESCE(MAX(position), 0) AS m FROM tasks WHERE project_id = ?').get(toProjectId);
    const position = m + 1;
    db.prepare('UPDATE tasks SET project_id = ?, position = ? WHERE id = ?').run(toProjectId, position, taskId);
    db.exec('COMMIT');
    return { ok: true, position };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}`,
    tests: [
      t('moves to the end of the destination', `${has('moveTask')} ${DB} ${ORG_SQL} assert.deepStrictEqual(mod.moveTask(db, 10, 100, 2), { ok: true, position: 2 }); assert.deepStrictEqual(plain(db.prepare('SELECT project_id, position FROM tasks WHERE id = 100').get()), { project_id: 2, position: 2 }); ${USABLE}`),
      t('end position is max + 1, not count + 1', `${has('moveTask')} ${DB} ${ORG_SQL} db.exec('UPDATE tasks SET position = 5 WHERE id = 102'); db.exec("INSERT INTO tasks VALUES (104,2,'Badge',1)"); assert.deepStrictEqual(mod.moveTask(db, 10, 100, 2), { ok: true, position: 6 });`),
      t('reads and write happen inside one transaction', `${has('moveTask')} ${DB} ${ORG_SQL} const log = []; const exec0 = db.exec.bind(db); const prep0 = db.prepare.bind(db); db.exec = (sql) => { log.push('exec ' + sql.trim().split(/\\s+/)[0].toUpperCase()); return exec0(sql); }; db.prepare = (sql) => { log.push(/^\\s*SELECT/i.test(sql) ? 'select' : 'write'); return prep0(sql); }; mod.moveTask(db, 10, 100, 2); assert.equal(log[0], 'exec BEGIN', 'BEGIN before the first read: ' + log.join(', ')); assert.equal(log.at(-1), 'exec COMMIT'); log.length = 0; mod.moveTask(db, 10, 100, 4); assert.equal(log[0], 'exec BEGIN'); assert.equal(log.at(-1), 'exec ROLLBACK', 'error paths must roll back'); ${USABLE}`),
      t('values are bound, not concatenated', `${has('moveTask')} ${DB} ${ORG_SQL} const sqls = []; const orig0 = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return orig0(sql); }; mod.moveTask(db, 10, 100, 2); assert.ok(sqls.every((s) => !/\\b(100|10)\\b/.test(s)), 'use placeholders: ' + sqls.join(' | '));`),
      t('empty destination starts at 1', `${has('moveTask')} ${DB} ${ORG_SQL} db.exec("INSERT INTO projects VALUES (5,10,'Empty',0)"); assert.deepStrictEqual(mod.moveTask(db, 10, 101, 5), { ok: true, position: 1 });`),
      t('tenant checks on both ends', `${has('moveTask')} ${DB} ${ORG_SQL} assert.deepStrictEqual(mod.moveTask(db, 10, 103, 1), { ok: false, error: 'not_found' }); assert.deepStrictEqual(mod.moveTask(db, 10, 100, 3), { ok: false, error: 'destination_not_found' }); assert.equal(db.prepare('SELECT project_id FROM tasks WHERE id = 100').get().project_id, 1); ${USABLE}`),
      t('archived destination and same project', `${has('moveTask')} ${DB} ${ORG_SQL} assert.deepStrictEqual(mod.moveTask(db, 10, 100, 4), { ok: false, error: 'destination_archived' }); assert.deepStrictEqual(mod.moveTask(db, 10, 101, 1), { ok: true, position: 2 }); ${USABLE}`),
    ],
    hints: ['Open the transaction first, then read; every early return must ROLLBACK.', 'Check the task through its current project\'s org, and the destination through its own org.', '`COALESCE(MAX(position), 0) + 1` handles an empty destination.'],
    explanation: 'A move touches two parents, so both need the tenant check, and the destination needs its own business rule (not archived). Doing the reads and the write in one immediate transaction prevents two concurrent moves from computing the same "end" position.',
    skills: ['authorization', 'sql-transactions'],
  }),
  spotEx({
    slug: 'spot-url-parent-only',
    title: 'Another organisation\'s tasks are readable',
    prompt: 'A user from organisation 10 requests `GET /projects/3/tasks/103` (project 3 belongs to organisation 20) and receives the task. Click the faulty line.',
    code: code`
      function getTask(db, orgId, projectId, taskId) {
        return db.prepare(
          'SELECT id, title FROM tasks WHERE id = ? AND project_id = ?'
        ).get(taskId, projectId) ?? null;
      }
    `,
    bugLines: [3, 4],
    hints: ['Which link of the ownership chain does the query check?'],
    explanation: 'Line 3 checks that the task belongs to the project in the URL, but never that the project belongs to the caller\'s organisation, so `orgId` is unused. JOIN `projects` and add `AND p.org_id = ?` on line 3, and pass `orgId` on line 4: both lines must change.',
    skills: ['authorization', 'debugging'],
  }),
  flashcard({
    slug: 'card-chain-404',
    front: 'Why should "this child exists, but not under this parent / not in your organisation" return 404 rather than 403?',
    back: 'Both mean "this resource does not exist for you". A different status confirms the record exists and lets callers probe ids across tenants.',
    explanation: 'Missing and not-yours must be indistinguishable from the outside.',
  }),
  matchEx({
    slug: 'match-chain-checks',
    title: 'Request → required checks',
    prompt: 'Match each request with the check it needs beyond "the record exists".',
    pairs: [
      ['GET /projects/1/tasks/9', 'task 9 is in project 1, and project 1 is in my org'],
      ['PATCH /tasks/9 moving it to project 4', 'write access to both projects; 4 accepts tasks'],
      ['POST /projects/1/tasks', 'project 1 is in my org and is not archived'],
      ['DELETE /projects/1', 'my role may delete projects, and the delete policy allows it'],
    ],
    hints: ['Every URL segment and every touched parent needs a check.'],
    explanation: 'Each parent a request names or touches is part of its authorization. Creating under a parent and moving between parents are the cases most often missed.',
    skills: ['authorization'],
  }),
  ticketResolveComments,
  pureFnEx({
    slug: 'diff-tags',
    title: 'Diff two tag lists',
    prompt: 'Export `diffTags(current, next)` returning `{ add, remove }`: the tags in `next` that are not in `current`, and the tags in `current` that are not in `next`. Sort both arrays alphabetically and ignore duplicates. Do not modify the inputs (the tests freeze them).',
    fn: 'diffTags',
    starter: S('diffTags(current, next)'),
    solution: `export function diffTags(current, next) {
  const cur = new Set(current);
  const nxt = new Set(next);
  return {
    add: [...nxt].filter((tag) => !cur.has(tag)).sort(),
    remove: [...cur].filter((tag) => !nxt.has(tag)).sort(),
  };
}`,
    cases: [
      { args: [['js', 'node', 'web'], ['sqlite', 'node']], expect: { add: ['sqlite'], remove: ['js', 'web'] } },
      { args: [[], ['b', 'a', 'b']], expect: { add: ['a', 'b'], remove: [] } },
      { args: [['x'], ['x']], expect: { add: [], remove: [] } },
      { args: [['z', 'y'], []], expect: { add: [], remove: ['y', 'z'] } },
    ],
    hints: ['Two sets, two filters.', 'Spread a `Set` into an array before `filter` and `sort`, so the inputs stay untouched.'],
    explanation: 'Sets make each membership test cheap and drop duplicates for free. The diff is what the transaction applies: only `add` is inserted and only `remove` is deleted, so unchanged links are left alone.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'set-post-tags',
    title: 'Replace a post\'s tags as a diff (real SQLite)',
    prompt: `Export \`setPostTags(db, postId, names)\` for \`posts(id, title)\`, \`tags(id, name UNIQUE)\` and \`post_tags(post_id, tag_id)\` (composite primary key). \`names\` are already normalised and may repeat.

- Missing post → \`null\`, and nothing is written.
- Otherwise, in ONE transaction: create missing tags (\`INSERT OR IGNORE\`), delete this post's links to tags that are not wanted, and link every wanted tag (\`INSERT OR IGNORE\`). Links that stay must not be deleted and re-inserted.
- Return the unique names, sorted. On an error, roll back and rethrow.

Use placeholders for every value, one \`?\` per id in a \`NOT IN\` list.`,
    starter: S('setPostTags(db, postId, names)'),
    solution: `export function setPostTags(db, postId, names) {
  if (!db.prepare('SELECT 1 FROM posts WHERE id = ?').get(postId)) return null;
  const wanted = [...new Set(names)];
  db.exec('BEGIN');
  try {
    const ids = wanted.map((name) => {
      db.prepare('INSERT OR IGNORE INTO tags(name) VALUES (?)').run(name);
      return db.prepare('SELECT id FROM tags WHERE name = ?').get(name).id;
    });
    const keep = ids.length ? ' AND tag_id NOT IN (' + ids.map(() => '?').join(', ') + ')' : '';
    db.prepare('DELETE FROM post_tags WHERE post_id = ?' + keep).run(postId, ...ids);
    const link = db.prepare('INSERT OR IGNORE INTO post_tags(post_id, tag_id) VALUES (?, ?)');
    for (const id of ids) link.run(postId, id);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return wanted.sort();
}`,
    tests: [
      t('links new tags and drops unwanted ones', `${has('setPostTags')} ${DB} ${TAGS_SQL} assert.deepStrictEqual(mod.setPostTags(db, 1, ['node', 'sqlite', 'node']), ['node', 'sqlite']); assert.deepStrictEqual(names(1), ['node', 'sqlite']); assert.deepStrictEqual(names(2), ['js'], 'other posts keep their links'); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM tags WHERE name = 'js'").get().n, 1, 'tags themselves are not deleted');`),
      t('a link that stays is not deleted and re-inserted', `${has('setPostTags')} ${DB} ${TAGS_SQL} const rowid = () => db.prepare('SELECT rowid AS r FROM post_tags WHERE post_id = 1 AND tag_id = 2').get().r; const before = rowid(); mod.setPostTags(db, 1, ['node', 'web']); assert.equal(rowid(), before, 'the node link must be left alone'); assert.deepStrictEqual(names(1), ['node', 'web']);`),
      t('an empty list clears the links; a missing post is null', `${has('setPostTags')} ${DB} ${TAGS_SQL} assert.deepStrictEqual(mod.setPostTags(db, 1, []), []); assert.deepStrictEqual(names(1), []); assert.equal(mod.setPostTags(db, 42, ['x']), null); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM tags WHERE name = 'x'").get().n, 0);`),
      t('a failure rolls back every change', `${has('setPostTags')} ${DB} ${TAGS_SQL} db.exec("CREATE TRIGGER boom BEFORE INSERT ON post_tags WHEN (SELECT name FROM tags WHERE id = NEW.tag_id) = 'boom' BEGIN SELECT RAISE(ABORT, 'boom'); END;"); assert.throws(() => mod.setPostTags(db, 1, ['node', 'boom']), /boom/); assert.deepStrictEqual(names(1), ['js', 'node', 'web']); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM tags WHERE name = 'boom'").get().n, 0); ${USABLE}`),
      t('values are bound, not concatenated', `${has('setPostTags')} ${DB} ${TAGS_SQL} const sqls = []; const orig = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return orig(sql); }; mod.setPostTags(db, 2, ["it's", 'node']); assert.ok(sqls.every((s) => !/it's|node|\\b2\\b/.test(s)), 'use placeholders: ' + sqls.join(' | ')); assert.deepStrictEqual(names(2), ["it's", 'node']);`),
    ],
    hints: [
      'De-duplicate with a `Set`, check the post, then open the transaction.',
      'Resolve every wanted name to an id first (`INSERT OR IGNORE`, then `SELECT id`). The DELETE then keeps exactly those ids with `NOT IN (?, ...)`; with no wanted tags it has no `NOT IN` part.',
      '`INSERT OR IGNORE` on the link table skips links that already exist, which is what leaves unchanged links alone.',
    ],
    explanation: 'Replacing a set as a diff touches only what changed: stale links are deleted, new ones inserted, and the rest keep their rows (and anything that hangs off them, such as a created-at). One transaction makes the change atomic, so a failure leaves the old tags in place and readers never see an empty list. One placeholder per id keeps the `NOT IN` list parameterised however many tags there are.',
    skills: ['sql-transactions', 'schema-design'],
  }),
  writtenEx({
    slug: 'explain-scoped-children',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: children through their parents',
    prompt: 'In 2–3 sentences, explain how `GET /projects/1/tasks/102` decides whether to return the task, and what it answers when a link of the chain fails.',
    solution: 'It loads the task with one query that joins the parent and checks the whole chain: task 102 belongs to project 1, and project 1 belongs to the caller\'s organisation from the session. If any link fails it answers 404, exactly like a missing task, because a 403 or a task served from another parent would confirm or leak the record.',
    rubric: [
      { id: 'whole-chain', label: 'One query checks the whole chain: child in that parent, parent in the caller\'s organisation (from the session).' },
      { id: 'why-404', label: 'Any broken link is a 404 like a missing record, because another answer leaks that the id exists.' },
    ],
    hints: ['Which two links does the URL promise?'],
    explanation: 'The URL names every parent, and every parent is part of the authorization. Checking the chain in one query leaves no gap between check and load.',
    skills: ['authorization'],
  }),
]);

// ---------- Lesson 2: delete policies ----------

const DELETE_SQL_DOC = `\`\`\`sql
customers(id)                                   -- deleting a customer with invoices must fail
invoices(id, customer_id → customers)           -- invoice lines go with their invoice
invoice_lines(id, invoice_id → invoices)
users(id)                                       -- deleting a user keeps their tasks, unassigned
tasks(id, assignee_id → users, nullable)
\`\`\``;

const deletePolicies = lesson('delete-policies', 'Delete Policies and Impact', `
## Every relationship needs a delete rule

When a parent row is deleted, each relationship that points at it needs a decision:

| rule | effect | typical use |
|---|---|---|
| \`ON DELETE CASCADE\` | children are deleted too | parts that cannot exist alone: invoice lines, comments of a task |
| \`ON DELETE RESTRICT\` | the delete fails while children exist | records with legal or financial meaning: invoices of a customer |
| \`ON DELETE SET NULL\` | the reference is cleared | optional links: a task's assignee |

With no \`ON DELETE\` clause, the default is \`NO ACTION\`, which also blocks the delete (SQLite checks it at the end of the statement rather than immediately, which only matters with deferred constraints). Write \`RESTRICT\` anyway when blocking is the intent, so a reader knows it was a decision. *SQL & Data Modeling* and *Advanced SQL & Data Modeling* introduced these clauses; this lesson is about choosing them per relationship, planning a delete across the whole graph, and previewing its impact.

Put the rule **in the schema** with a foreign key, not only in application code, so every path (scripts, admin tools, a forgotten endpoint) obeys it. In SQLite, foreign keys are enforced only after \`PRAGMA foreign_keys = ON\` on each connection.

### Worked example

\`\`\`sql
CREATE TABLE invoices(
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT
);
CREATE TABLE invoice_lines(
  id INTEGER PRIMARY KEY,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE
);
\`\`\`

Line by line: deleting a customer who still has invoices raises a constraint error, which the API turns into \`409 { code: 'has_dependents' }\` (a delete blocked by children is a state conflict in the ${HOUSE_LINK}). Deleting an invoice removes its lines in the same statement.

### Tell the user what will happen

A cascade can remove much more than one row. Before a destructive delete, show an **impact preview**: "Deleting *Website* also deletes 12 tasks and 30 comments." Compute it from the same relationships, by walking the cascade edges and counting rows.

### Common mistakes

- CASCADE on relationships with business meaning, so one click silently deletes invoices or payments.
- Relying on app code for the rule while scripts and admin tools bypass it.
- Forgetting that SQLite ignores foreign keys unless the pragma is on.
- No preview before a large cascade.
`, [
  quiz({
    slug: 'quiz-customer-invoices',
    prompt: 'An admin deletes a customer who has 40 paid invoices. What should the schema do?',
    options: [
      'RESTRICT: refuse the delete while invoices reference the customer',
      'CASCADE: delete the invoices too, so that nothing is left referencing a missing customer',
      'SET NULL: keep the invoices but clear their customer_id so they no longer point anywhere',
      'Nothing: application code cleans up the invoices later',
    ],
    answer: 0,
    hints: ['Invoices have legal and financial meaning.'],
    explanation: 'Paid invoices must survive. RESTRICT makes the database refuse, the API reports a 409 with the reason, and the product can offer archiving the customer instead.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'delete-rules-ddl',
    tier: 'core',
    title: 'Write the delete rules (real SQLite)',
    prompt: `Export \`createSchema(db)\` that creates these tables with foreign keys and the right \`ON DELETE\` rules (the test turns \`PRAGMA foreign_keys = ON\` on first):

${DELETE_SQL_DOC}

Columns: \`customers(id INTEGER PRIMARY KEY, name TEXT)\`, \`invoices(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL)\`, \`invoice_lines(id INTEGER PRIMARY KEY, invoice_id INTEGER NOT NULL, amount INTEGER)\`, \`users(id INTEGER PRIMARY KEY, name TEXT)\`, \`tasks(id INTEGER PRIMARY KEY, title TEXT, assignee_id INTEGER)\`.`,
    starter: S('createSchema(db)'),
    solution: `export function createSchema(db) {
  db.exec(\`
    CREATE TABLE customers(id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE invoices(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT);
    CREATE TABLE invoice_lines(id INTEGER PRIMARY KEY, invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE, amount INTEGER);
    CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE tasks(id INTEGER PRIMARY KEY, title TEXT, assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL);
  \`);
}`,
    tests: (() => {
      const SEED = "mod.createSchema(db); db.exec(\"INSERT INTO customers VALUES (1,'Acme'),(2,'Solo'); INSERT INTO invoices VALUES (10,1); INSERT INTO invoice_lines VALUES (100,10,500),(101,10,700); INSERT INTO users VALUES (5,'Ana'); INSERT INTO tasks VALUES (50,'Ship',5);\");";
      return [
        t('customer with invoices cannot be deleted', `${has('createSchema')} ${DB} ${SEED} assert.throws(() => db.exec('DELETE FROM customers WHERE id = 1'), /FOREIGN KEY/i); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM invoices').get().n, 1); db.exec('DELETE FROM customers WHERE id = 2');`),
        t('invoice lines go with the invoice', `${has('createSchema')} ${DB} ${SEED} db.exec('DELETE FROM invoices WHERE id = 10'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM invoice_lines').get().n, 0);`),
        t('deleting a user unassigns tasks', `${has('createSchema')} ${DB} ${SEED} db.exec('DELETE FROM users WHERE id = 5'); assert.deepStrictEqual(plain(db.prepare('SELECT id, assignee_id FROM tasks').all()), [{ id: 50, assignee_id: null }]);`),
        t('references are enforced on insert', `${has('createSchema')} ${DB} ${SEED} assert.throws(() => db.exec('INSERT INTO invoices VALUES (11, 99)'), /FOREIGN KEY/i); assert.throws(() => db.exec('INSERT INTO invoice_lines VALUES (102, 99, 1)'), /FOREIGN KEY/i);`),
      ];
    })(),
    hints: ['Each child column gets `REFERENCES parent(id) ON DELETE ...`.', 'Pick RESTRICT, CASCADE or SET NULL from the comments in the prompt.'],
    explanation: 'The rules live where every write path has to respect them. RESTRICT protects meaningful records, CASCADE removes parts that cannot exist alone, and SET NULL keeps records while clearing an optional link.',
    skills: ['schema-design'],
  }),
  pureFnEx({
    slug: 'plan-delete',
    title: 'Plan a delete from the relationship graph',
    prompt: `Export \`planDelete(relations, entity)\`. \`relations\` is a list of \`{ parent, child, onDelete }\` with \`onDelete\` in \`"cascade" | "restrict" | "set null"\`. Deleting \`entity\` deletes it and, transitively, every child type reached through **cascade** edges. Return \`{ deletes, restrictedBy, nulls }\`:

- \`deletes\`: entity types deleted, starting with \`entity\`, in breadth-first order, each once;
- \`restrictedBy\`: \`"<parent>→<child>"\` for every restrict edge whose parent is in \`deletes\` (these could block the delete if rows exist);
- \`nulls\`: \`"<child>.<parent>"\` for every set-null edge whose parent is in \`deletes\`.

List \`restrictedBy\` and \`nulls\` in the order the edges appear in \`relations\`. Cycles must not loop forever.`,
    fn: 'planDelete',
    starter: S('planDelete(relations, entity)'),
    solution: `export function planDelete(relations, entity) {
  const deletes = [entity];
  const seen = new Set([entity]);
  for (let i = 0; i < deletes.length; i++) {
    for (const r of relations) {
      if (r.parent === deletes[i] && r.onDelete === 'cascade' && !seen.has(r.child)) {
        seen.add(r.child);
        deletes.push(r.child);
      }
    }
  }
  const restrictedBy = relations.filter((r) => r.onDelete === 'restrict' && seen.has(r.parent)).map((r) => r.parent + '→' + r.child);
  const nulls = relations.filter((r) => r.onDelete === 'set null' && seen.has(r.parent)).map((r) => r.child + '.' + r.parent);
  return { deletes, restrictedBy, nulls };
}`,
    cases: [
      { args: [[{ parent: 'project', child: 'task', onDelete: 'cascade' }, { parent: 'task', child: 'comment', onDelete: 'cascade' }, { parent: 'task', child: 'invoice_item', onDelete: 'restrict' }, { parent: 'user', child: 'task', onDelete: 'set null' }], 'project'],
        expect: { deletes: ['project', 'task', 'comment'], restrictedBy: ['task→invoice_item'], nulls: [] } },
      { args: [[{ parent: 'project', child: 'task', onDelete: 'cascade' }, { parent: 'user', child: 'task', onDelete: 'set null' }, { parent: 'user', child: 'session', onDelete: 'cascade' }], 'user'],
        expect: { deletes: ['user', 'session'], restrictedBy: [], nulls: ['task.user'] } },
      { args: [[{ parent: 'a', child: 'b', onDelete: 'cascade' }, { parent: 'b', child: 'a', onDelete: 'cascade' }], 'a'],
        expect: { deletes: ['a', 'b'], restrictedBy: [], nulls: [] } },
      { args: [[{ parent: 'project', child: 'task', onDelete: 'cascade' }, { parent: 'project', child: 'doc', onDelete: 'cascade' }, { parent: 'task', child: 'comment', onDelete: 'cascade' }], 'project'], expect: { deletes: ['project', 'task', 'doc', 'comment'], restrictedBy: [], nulls: [] } },
      { args: [[{ parent: 'customer', child: 'invoice', onDelete: 'restrict' }], 'customer'], expect: { deletes: ['customer'], restrictedBy: ['customer→invoice'], nulls: [] } },
    ],
    hints: ['A breadth-first walk over cascade edges, with a `seen` set to stop cycles.', 'After the walk, filter the restrict and set-null edges by "parent was deleted".'],
    explanation: 'Planning from the relationship graph tells the UI everything it needs for the confirmation: what disappears, what might block the delete, and which links get cleared. The same graph drives the impact counts.',
    skills: ['schema-design', 'problem-solving'],
  }),
  codeEx({
    slug: 'delete-preview',
    title: 'Count the impact (real SQLite)',
    prompt: 'Export `deletePreview(db, projectId)` for `tasks(id, project_id)` and `comments(id, task_id)`. Return `{ tasks, comments }`: how many tasks belong to the project, and how many comments belong to those tasks. Use two `COUNT(*)` queries with placeholders (no loading of rows into JS).',
    starter: S('deletePreview(db, projectId)'),
    solution: `export function deletePreview(db, projectId) {
  const tasks = db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE project_id = ?').get(projectId).n;
  const comments = db.prepare('SELECT COUNT(*) AS n FROM comments c JOIN tasks t ON t.id = c.task_id WHERE t.project_id = ?').get(projectId).n;
  return { tasks, comments };
}`,
    tests: (() => {
      const S2 = "db.exec(\"CREATE TABLE tasks(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL); CREATE TABLE comments(id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL); INSERT INTO tasks VALUES (1,7),(2,7),(3,8); INSERT INTO comments VALUES (10,1),(11,1),(12,2),(13,3);\");";
      return [
        t('counts both levels', `${has('deletePreview')} ${DB} ${S2} assert.deepStrictEqual(mod.deletePreview(db, 7), { tasks: 2, comments: 3 }); assert.deepStrictEqual(mod.deletePreview(db, 8), { tasks: 1, comments: 1 }); assert.deepStrictEqual(mod.deletePreview(db, 9), { tasks: 0, comments: 0 });`),
        t('values are bound, not concatenated', `${has('deletePreview')} ${DB} ${S2} const sqls = []; const orig0 = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return orig0(sql); }; mod.deletePreview(db, 7); assert.ok(sqls.every((s) => !/\\b7\\b/.test(s)), 'use placeholders');`),
        t('counts in SQL, not in JS', `${has('deletePreview')} ${DB} ${S2} const orig = db.prepare.bind(db); const sqls = []; db.prepare = (sql) => { sqls.push(sql); return orig(sql); }; mod.deletePreview(db, 7); assert.ok(sqls.length <= 2 && sqls.every((s) => /COUNT\\(/i.test(s)), 'use COUNT(*) queries');`),
      ];
    })(),
    hints: ['Comments are reached through tasks: JOIN them.', 'Run two prepared statements and read `.n` from each row. The task count filters on `project_id`; the comment count joins `comments` to `tasks` and filters on the task\'s `project_id`.', 'Shape of the second query: `SELECT COUNT(*) AS n FROM comments c JOIN tasks t ON t.id = c.task_id WHERE t.project_id = ?`.'],
    explanation: 'Counting in SQL keeps the preview fast even for projects with thousands of rows. The JOIN follows the same cascade path the delete itself will take.',
    skills: ['sql-aggregation', 'sql-joins'],
    reviewOf: ref(M, 'delete-policies', 'plan-delete'),
  }),
  writtenEx({
    slug: 'choose-delete-rules',
    title: 'Choose delete rules for a schema',
    difficulty: 2,
    prompt: 'A help-desk app has: organizations → users, organizations → tickets, tickets → messages, messages → attachments, users → tickets (as assignee, optional), users → messages (as author), tickets → csat_responses (customer satisfaction surveys, kept for reporting). For each relationship choose CASCADE, RESTRICT or SET NULL (or "soft delete instead"), and justify it in one line. Then describe the impact preview shown before deleting a user.',
    starter: 'Relationships:\n\nUser delete preview:\n',
    solution: `organizations → users: CASCADE only through an offboarding job (soft delete the org first; hard delete after retention). Never a single click.
organizations → tickets: same as above (part of org offboarding).
tickets → messages: CASCADE: messages cannot exist without their ticket.
messages → attachments: CASCADE (plus a job that deletes the stored files).
users → tickets (assignee): SET NULL: tickets stay, become unassigned.
users → messages (author): RESTRICT on the FK, and in practice soft-delete or anonymise users ("Former user") so message history stays readable; hard deleting authors would orphan or destroy conversation history.
tickets → csat_responses: RESTRICT (or detach to keep reporting): survey results feed historical metrics; deleting a ticket should be rare and should not silently erase reporting data.

User delete preview: "Deactivating Ana will unassign 14 open tickets (they return to the queue) and keep her 230 messages, shown as 'Former user'." Computed from the relationships: count tickets with assignee_id = user (set null), count messages by author (kept and anonymised), and block with a clear message if the user is the org's last admin.`,
    rubric: [
      { id: 'composition', label: 'Uses CASCADE for parts that cannot exist alone (messages, attachments) and mentions cleaning up stored files.' },
      { id: 'optional-link', label: 'Uses SET NULL for the optional assignee link.' },
      { id: 'history', label: 'Protects history and reporting (authors, csat) with RESTRICT or anonymisation rather than cascade.' },
      { id: 'preview', label: 'Describes a concrete preview with counts derived from the relationships.' },
    ],
    hints: ['Ask for each edge: can the child exist alone, and does anyone need it later?'],
    explanation: 'Delete rules encode what the business considers "part of" versus "related to" a record. Getting them into the schema, with a preview in the UI, prevents both orphaned data and catastrophic cascades.',
    skills: ['schema-design'],
  }),
  flashcard({
    slug: 'card-sqlite-fk',
    front: 'You declared `ON DELETE CASCADE` in SQLite, but deleting a parent leaves the children behind. What is the most likely cause?',
    back: 'Foreign keys are off. SQLite enforces them only after `PRAGMA foreign_keys = ON`, which must be run on every connection.',
    explanation: 'A schema that looks right can still be unenforced. Test the delete behaviour, not just the DDL.',
  }),
  stepsEx({
    slug: 'worked-delete-project',
    title: 'Deleting a project with a preview',
    prompt: 'An admin clicks Delete on project "Website". Walk through the flow.',
    steps: [
      { text: 'The client calls `GET /projects/1/delete-preview`. The server walks the cascade edges (project → tasks → comments) and counts rows.',
        question: 'A restrict edge (task → invoice_item) has 2 rows. What should the preview say?',
        options: ['The delete is blocked: 2 invoice items still reference tasks in this project', 'It will delete everything, including the invoice items that reference the tasks', 'Nothing about invoices'], answer: 0 },
      { text: 'Restricted rows block the delete, so the preview explains why and offers archiving instead. Without them, it shows "also deletes 12 tasks and 30 comments" and asks the admin to type the project name.',
        question: 'The admin confirms. Where are the tasks and comments deleted?',
        options: ['By the database cascade in the same DELETE statement', 'By a loop in the handler that deletes the rows one at a time, children first', 'By the client'], answer: 0 },
      { text: 'The schema\'s cascade removes them atomically with the project. The handler maps a foreign-key error (a restrict that appeared since the preview) to `409 has_dependents`. An audit entry records who deleted what and the counts.' },
    ],
    hints: ['Preview from the graph; enforce in the schema.'],
    explanation: 'The preview informs, the schema enforces, and the 409 handles the race between the two.',
    skills: ['schema-design'],
  }),
  ticketCascadeOrphans,
  writtenEx({
    slug: 'explain-delete-policies',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: a delete rule per relationship',
    prompt: 'In 2–3 sentences, explain how you choose the `ON DELETE` rule for each relationship, where the rule lives, and what the user sees before a large delete.',
    solution: 'Each relationship gets its rule from the domain: CASCADE for parts that cannot exist alone, RESTRICT for records with legal or financial meaning, SET NULL for optional links. The rule lives in the schema so every write path obeys it, and before a destructive delete an impact preview walks the cascade edges and counts the rows.',
    rubric: [
      { id: 'rule-per-edge', label: 'CASCADE for parts, RESTRICT for meaningful records, SET NULL for optional links, chosen per relationship.' },
      { id: 'schema-why', label: 'In the schema (foreign keys on), because scripts and admin tools bypass application code.' },
      { id: 'preview', label: 'An impact preview with counts before a large or cascading delete.' },
    ],
    hints: ['Can the child exist alone, and does anyone need it later?'],
    explanation: 'Delete rules encode what is "part of" a record versus "related to" it. Putting them in the schema and previewing their effect prevents both orphans and catastrophic cascades.',
    skills: ['schema-design'],
  }),
]);

export default module_(M, 'Parents, Children & Deletes', [scoped, multiTenancy, deletePolicies]);
