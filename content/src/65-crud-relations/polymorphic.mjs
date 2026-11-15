import { lesson, module_, codeEx, quiz, outputEx, flashcard, spotEx, matchEx, stepsEx, parsonsEx, fillEx, writtenEx, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, DB, USABLE } from '../_crud.mjs';
import { COUNT_EXECS, TX_LOG, txWrapped, POLY_SQL } from './_local.mjs';

const { t, ref, S, has } = crudHelpers('crud-relations');
const M = 'polymorphic';

const COMMENT_IDS = "db.prepare('SELECT id FROM comments ORDER BY id').all().map((r) => r.id)";

// ---------- Lesson 1: three ways to model it ----------

const models = lesson('polymorphic-models', 'One Child, Many Parent Types', `
## Comments on everything

Tasks get comments. Then projects need comments, then invoices. Attachments and activity entries go the same way: one kind of child that can belong to **several kinds of parent**. This is a **polymorphic association**, and there are three common ways to store it.

**1. A (type, id) pair.** One \`comments\` table with \`target_type\` and \`target_id\`:

| id | target_type | target_id | body |
|---|---|---|---|
| 1 | task | 1 | Looks good |
| 2 | project | 1 | Kickoff notes |

Adding a parent type needs no schema change, and one query reads everything. The price: \`target_id\` points at *different tables depending on another column*, and no SQL database can declare a foreign key like that. Nothing stops a comment on task 999, and deleting a task does not touch its comments. Several ORMs offer this shape as a built-in feature, which is why it is so widespread.

**2. One nullable foreign key per parent** (an "exclusive arc"): \`task_id\`, \`project_id\`, each a real foreign key, plus a CHECK that exactly one is set. Full referential integrity and working cascades, but every new parent type adds a column and edits the CHECK.

**3. One join table per parent**: a plain \`comments\` table, plus \`task_comments(task_id, comment_id)\` and \`project_comments(project_id, comment_id)\`. Real foreign keys everywhere and no nullable columns; reads need a join, and "exactly one parent" needs a unique constraint on \`comment_id\` in each join table (uniqueness across both tables still has to be checked in code).

### Worked example: the exclusive arc

\`\`\`sql
CREATE TABLE attachments(
  id INTEGER PRIMARY KEY,
  task_id    INTEGER REFERENCES tasks(id)    ON DELETE CASCADE,
  project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
  file_name  TEXT NOT NULL,
  CHECK ((task_id IS NOT NULL) + (project_id IS NOT NULL) = 1)
);
\`\`\`

Line by line: each parent column is an ordinary nullable foreign key, so the database checks it and cascades through it. In SQLite a comparison yields 0 or 1, so the CHECK adds up how many parents are set and demands exactly one. (PostgreSQL offers \`num_nonnulls(task_id, project_id) = 1\` for the same rule.)

### If you choose (type, id), compensate

The pair is a string and a number that came from a client. Treat the type as untrusted: map it through an **allow-list** (\`{ task: 'tasks', project: 'projects' }\`) and reject anything else, check that the parent exists in the same transaction as the insert, and always filter by **both** columns. Task 5 and project 5 are different parents with the same id.

### Common mistakes

- Querying by \`target_id\` alone, so task 5 shows project 5's comments.
- Building a table name from the client's \`type\` string.
- Looking up the type with \`map[type]\` on a plain object, where \`"constructor"\` is "found".
- Choosing (type, id) for two parent types that will never grow, and giving up foreign keys for nothing.
`, [
  quiz({
    slug: 'quiz-poly-fk',
    prompt: '`comments(target_type, target_id)` stores comments for tasks and projects. What can the database **not** enforce for this table?',
    options: [
      'That `target_type` is never NULL',
      'That `target_id` refers to an existing row',
      'That `target_type` is one of two allowed strings',
      'That the pair is indexed for fast lookups',
    ],
    answer: 1,
    hints: ['A foreign key names exactly one referenced table.'],
    explanation: 'A foreign key points at one fixed table, but `target_id` means a task in one row and a project in the next. NOT NULL, a CHECK on the type and an index are all still available; only referential integrity is lost.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'exclusive-arc-ddl',
    title: 'Exactly one parent (real SQLite)',
    prompt: `Export \`createAttachments(db)\`. The tables \`tasks(id)\` and \`projects(id)\` exist and foreign keys are on. Create \`attachments(id INTEGER PRIMARY KEY, task_id, project_id, file_name)\` so that:

- \`task_id\` and \`project_id\` are nullable foreign keys, and deleting a parent deletes its attachments;
- **exactly one** of the two is set on every row (neither both nor none);
- \`file_name\` is required text.`,
    starter: S('createAttachments(db)'),
    solution: `export function createAttachments(db) {
  db.exec('CREATE TABLE attachments(id INTEGER PRIMARY KEY, task_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE, project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE, file_name TEXT NOT NULL, CHECK ((task_id IS NOT NULL) + (project_id IS NOT NULL) = 1))');
}`,
    tests: (() => {
      const SEED = "db.exec(\"CREATE TABLE tasks(id INTEGER PRIMARY KEY, title TEXT NOT NULL); CREATE TABLE projects(id INTEGER PRIMARY KEY, name TEXT NOT NULL); INSERT INTO tasks VALUES (1,'Login'),(2,'Signup'); INSERT INTO projects VALUES (1,'Web');\"); mod.createAttachments(db); db.exec(\"INSERT INTO attachments(id, task_id, project_id, file_name) VALUES (1,1,NULL,'a.png'),(2,NULL,1,'b.pdf'),(3,2,NULL,'c.txt')\");";
      return [
        t('one parent is accepted', `${has('createAttachments')} ${DB} ${SEED} assert.equal(db.prepare('SELECT COUNT(*) AS n FROM attachments').get().n, 3);`),
        t('no parent is rejected', `${has('createAttachments')} ${DB} ${SEED} assert.throws(() => db.exec("INSERT INTO attachments(task_id, project_id, file_name) VALUES (NULL,NULL,'x')"), /CHECK/i);`),
        t('two parents are rejected', `${has('createAttachments')} ${DB} ${SEED} assert.throws(() => db.exec("INSERT INTO attachments(task_id, project_id, file_name) VALUES (1,1,'x')"), /CHECK/i); assert.throws(() => db.exec('UPDATE attachments SET project_id = 1 WHERE id = 1'), /CHECK/i);`),
        t('each parent column is a real foreign key', `${has('createAttachments')} ${DB} ${SEED} assert.throws(() => db.exec("INSERT INTO attachments(task_id, file_name) VALUES (99,'x')"), /FOREIGN KEY/i); assert.throws(() => db.exec("INSERT INTO attachments(project_id, file_name) VALUES (99,'x')"), /FOREIGN KEY/i);`),
        t('attachments go with their parent', `${has('createAttachments')} ${DB} ${SEED} db.exec('DELETE FROM tasks WHERE id = 1'); assert.deepStrictEqual(db.prepare('SELECT id FROM attachments ORDER BY id').all().map((r) => r.id), [2, 3]); db.exec('DELETE FROM projects WHERE id = 1'); assert.deepStrictEqual(db.prepare('SELECT id FROM attachments ORDER BY id').all().map((r) => r.id), [3]);`),
        t('file name is required', `${has('createAttachments')} ${DB} ${SEED} assert.throws(() => db.exec('INSERT INTO attachments(task_id) VALUES (2)'), /NOT NULL/i);`),
      ];
    })(),
    hints: ['Leave both parent columns nullable, each with `REFERENCES ... ON DELETE CASCADE`.', 'A table-level `CHECK` can count the non-NULL parents: `(a IS NOT NULL) + (b IS NOT NULL) = 1`.'],
    explanation: 'Because each parent has its own column, each gets a real foreign key and a working cascade, which the (type, id) pair cannot have. The CHECK supplies the one rule separate columns do not give for free: a row belongs to exactly one parent.',
    skills: ['schema-design', 'data-integrity'],
  }),
  pureFnEx({
    slug: 'parse-target',
    title: 'Allow-list the parent type',
    prompt: `Export \`parseTarget(input, allowed)\`. \`input\` is the untrusted \`{ type, id }\` from a request body. \`allowed\` maps each permitted type to its table, for example \`{ task: 'tasks', project: 'projects' }\`.

- \`type\` is not a string, or is not an **own** key of \`allowed\` → \`{ ok: false, error: 'unknown_type' }\`.
- Otherwise, \`id\` is not a positive integer number → \`{ ok: false, error: 'invalid_id' }\`.
- Otherwise \`{ ok: true, type, id, table }\`.

Types are case-sensitive. A missing \`input\` counts as an unknown type.`,
    fn: 'parseTarget',
    starter: S('parseTarget(input, allowed)'),
    solution: `export function parseTarget(input, allowed) {
  const type = input?.type;
  if (typeof type !== 'string' || !Object.hasOwn(allowed, type)) return { ok: false, error: 'unknown_type' };
  if (!Number.isInteger(input.id) || input.id < 1) return { ok: false, error: 'invalid_id' };
  return { ok: true, type, id: input.id, table: allowed[type] };
}`,
    cases: [
      { args: [{ type: 'task', id: 7 }, { task: 'tasks', project: 'projects' }], expect: { ok: true, type: 'task', id: 7, table: 'tasks' } },
      { args: [{ type: 'project', id: 1 }, { task: 'tasks', project: 'projects' }], expect: { ok: true, type: 'project', id: 1, table: 'projects' } },
      { args: [{ type: 'user', id: 7 }, { task: 'tasks', project: 'projects' }], expect: { ok: false, error: 'unknown_type' } },
      { args: [{ type: 'constructor', id: 7 }, { task: 'tasks', project: 'projects' }], expect: { ok: false, error: 'unknown_type' } },
      { args: [{ type: 'toString', id: 7 }, { task: 'tasks' }], expect: { ok: false, error: 'unknown_type' } },
      { args: [{ type: 'Task', id: 7 }, { task: 'tasks' }], expect: { ok: false, error: 'unknown_type' } },
      { args: [{ type: 5, id: 7 }, { task: 'tasks' }], expect: { ok: false, error: 'unknown_type' } },
      { args: [null, { task: 'tasks' }], expect: { ok: false, error: 'unknown_type' } },
      { args: [{ type: 'task', id: '7' }, { task: 'tasks' }], expect: { ok: false, error: 'invalid_id' } },
      { args: [{ type: 'task', id: 0 }, { task: 'tasks' }], expect: { ok: false, error: 'invalid_id' } },
      { args: [{ type: 'task', id: 1.5 }, { task: 'tasks' }], expect: { ok: false, error: 'invalid_id' } },
      { args: [{ type: 'task', id: -3 }, { task: 'tasks' }], expect: { ok: false, error: 'invalid_id' } },
      { args: [{ type: 'invoice', id: 'x' }, { task: 'tasks' }], expect: { ok: false, error: 'unknown_type' } },
    ],
    hints: ['Check the type before the id.', '`allowed[type]` also finds inherited properties such as `constructor`. `Object.hasOwn(allowed, type)` does not.', '`Number.isInteger` rejects strings and fractions in one call.'],
    explanation: 'The type string decides which table the id refers to, so it is validated against a closed list before anything else happens. `Object.hasOwn` matters because a plain object inherits keys like `constructor` and `toString`, which a bare property lookup would accept as valid types.',
    skills: ['crud-validation', 'injection-defense'],
    reviewOf: ref(M, 'polymorphic-models', 'comment-on'),
  }),
  codeEx({
    slug: 'comment-on',
    title: 'Challenge: add a comment to any allowed parent (real SQLite)',
    difficulty: 3,
    prompt: `Export \`commentOn(db, target, body, now)\` for \`tasks(id, title)\`, \`projects(id, name)\` and \`comments(id, target_type, target_id, body, created_at)\`. \`target\` is the untrusted \`{ type, id }\` from the client. Allowed types are exactly \`task\` (table \`tasks\`) and \`project\` (table \`projects\`).

- Type not allowed → \`{ ok: false, error: 'unknown_type' }\`, without touching the database.
- Parent row missing in **that type's** table → \`{ ok: false, error: 'parent_not_found' }\`.
- Otherwise insert the comment and return \`{ ok: true, id }\` (the new comment id, a number).

Do the existence check and the insert in ONE transaction that contains every read and write of the call. A table name may only ever come from your own allow-list; every client value (\`target.id\`, \`body\`, \`now\`) is bound with a placeholder. Roll back on error paths and exceptions.`,
    starter: S('commentOn(db, target, body, now)'),
    solution: `const TABLES = { task: 'tasks', project: 'projects' };

export function commentOn(db, target, body, now) {
  const type = target?.type;
  if (typeof type !== 'string' || !Object.hasOwn(TABLES, type)) return { ok: false, error: 'unknown_type' };
  db.exec('BEGIN IMMEDIATE');
  try {
    const parent = db.prepare('SELECT id FROM ' + TABLES[type] + ' WHERE id = ?').get(target.id);
    if (!parent) { db.exec('ROLLBACK'); return { ok: false, error: 'parent_not_found' }; }
    const { lastInsertRowid } = db.prepare('INSERT INTO comments(target_type, target_id, body, created_at) VALUES (?, ?, ?, ?)').run(type, target.id, body, now);
    db.exec('COMMIT');
    return { ok: true, id: Number(lastInsertRowid) };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}`,
    tests: [
      t('comments on a task and on a project', `${has('commentOn')} ${DB} ${POLY_SQL} assert.deepStrictEqual(mod.commentOn(db, { type: 'task', id: 2 }, 'hi', '2026-04-01'), { ok: true, id: 6 }); assert.deepStrictEqual(plain(db.prepare('SELECT target_type, target_id, body, created_at FROM comments WHERE id = 6').get()), { target_type: 'task', target_id: 2, body: 'hi', created_at: '2026-04-01' }); assert.deepStrictEqual(mod.commentOn(db, { type: 'project', id: 5 }, 'yo', '2026-04-02'), { ok: true, id: 7 }); assert.equal(db.prepare('SELECT target_type FROM comments WHERE id = 7').get().target_type, 'project'); ${USABLE}`),
      t('the parent must exist in the table its type names', `${has('commentOn')} ${DB} ${POLY_SQL} assert.deepStrictEqual(mod.commentOn(db, { type: 'task', id: 99 }, 'x', 'd'), { ok: false, error: 'parent_not_found' }); assert.deepStrictEqual(mod.commentOn(db, { type: 'project', id: 2 }, 'x', 'd'), { ok: false, error: 'parent_not_found' }, 'task 2 exists, project 2 does not'); assert.deepStrictEqual(${COMMENT_IDS}, [1, 2, 3, 4, 5]); ${USABLE}`),
      t('unknown and hostile types never reach SQL', `${has('commentOn')} ${DB} ${POLY_SQL} ${COUNT_EXECS} const execSql = []; const exec0 = db.exec.bind(db); db.exec = (sql) => { execSql.push(sql); return exec0(sql); }; for (const type of ['user', 'constructor', 'toString', 'Task', 'tasks WHERE 1=1; DROP TABLE comments; --', 7, null]) assert.deepStrictEqual(mod.commentOn(db, { type, id: 1 }, 'x', 'd'), { ok: false, error: 'unknown_type' }, 'type ' + JSON.stringify(type)); assert.deepStrictEqual(mod.commentOn(db, null, 'x', 'd'), { ok: false, error: 'unknown_type' }); assert.equal(sqlLog.length + execSql.length, 0, 'an unknown type must be rejected before any SQL runs: ' + [...sqlLog, ...execSql].join(' | ')); assert.equal(prep0('SELECT COUNT(*) AS n FROM comments').get().n, 5);`),
      t('every client value is bound', `${has('commentOn')} ${DB} ${POLY_SQL} ${COUNT_EXECS} const execSql = []; const exec0 = db.exec.bind(db); db.exec = (sql) => { execSql.push(sql); return exec0(sql); }; const body = "x'); DELETE FROM comments; --"; const now = "d'); DELETE FROM tasks; --"; assert.deepStrictEqual(mod.commentOn(db, { type: 'task', id: 1 }, body, now), { ok: true, id: 6 }); assert.deepStrictEqual(plain(prep0('SELECT body, created_at FROM comments WHERE id = 6').get()), { body, created_at: now }); assert.deepStrictEqual(mod.commentOn(db, { type: 'task', id: '1 OR 1=1' }, 'x', 'd'), { ok: false, error: 'parent_not_found' }); assert.equal(prep0('SELECT COUNT(*) AS n FROM comments').get().n, 6); assert.equal(prep0('SELECT COUNT(*) AS n FROM tasks').get().n, 3); assert.ok([...sqlLog, ...execSql].every((s) => !/DELETE|OR 1=1/i.test(s)), 'client values must be bound, never placed in the SQL text');`),
      t('the check and the insert share one transaction', `${has('commentOn')} ${DB} ${POLY_SQL} ${TX_LOG} mod.commentOn(db, { type: 'task', id: 1 }, 'x', 'd'); ${txWrapped('COMMIT')} mod.commentOn(db, { type: 'project', id: 99 }, 'x', 'd'); ${txWrapped('ROLLBACK')}`),
      t('a failed insert leaves the connection usable', `${has('commentOn')} ${DB} ${POLY_SQL} db.exec("CREATE TRIGGER boom BEFORE INSERT ON comments BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.commentOn(db, { type: 'task', id: 1 }, 'x', 'd'), /disk/); ${USABLE}`),
    ],
    hints: ['Keep a constant map from type to table and test it with `Object.hasOwn` before opening a transaction.', 'Only the table name is concatenated, and it comes from your map; the id goes in as `?`.', 'Check the parent, insert, commit; roll back when the parent is missing and in the `catch`.'],
    explanation: 'With no foreign key available, the application does the reference check itself, inside the same transaction as the insert so the parent cannot vanish in between (in SQLite the immediate transaction holds the write lock; other databases need a row lock on the parent). The allow-list is the only source of table names, so a hostile type string is rejected before any SQL exists, and all remaining client values travel as bound parameters.',
    skills: ['injection-defense', 'data-integrity'],
  }),
  spotEx({
    slug: 'spot-missing-type-filter',
    title: 'Task 5 shows the project\'s comments',
    prompt: 'The page for task 5 lists its own comment and also "p5-a", which was written on **project** 5. Click **every** line that has to change.',
    code: code`
      function listComments(db, target) {
        return db.prepare(
          'SELECT id, body FROM comments WHERE target_id = ? ORDER BY created_at'
        ).all(target.id);
      }
    `,
    bugLines: [3, 4],
    hints: ['Two different parents can share an id.'],
    explanation: 'Line 3 filters by `target_id` alone, and ids are only unique within one parent table. Add `target_type = ? AND` on line 3 and pass `target.type` on line 4: both lines change. This is the most common polymorphic bug because it stays invisible until two parent tables reach the same id.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-exclusive-arc',
    title: 'The exactly-one check',
    prompt: 'Complete the constraint that makes every attachment belong to exactly one parent.',
    template: 'CHECK ((task_id IS ___ NULL) + (project_id IS ___ NULL) = ___)',
    caseSensitive: false,
    blanks: [['NOT'], ['NOT'], ['1']],
    hints: ['Each comparison is 1 when that parent is set.'],
    explanation: 'Each `IS NOT NULL` evaluates to 1 or 0 in SQLite, so the sum is the number of parents set. Requiring 1 rejects both the orphan (0) and the row with two parents (2).',
  }),
  matchEx({
    slug: 'match-poly-models',
    title: 'Model → trade-off',
    prompt: 'Match each way of storing "comments on several parent types" to its defining trade-off.',
    pairs: [
      ['target_type + target_id columns', 'no foreign key is possible'],
      ['One nullable FK column per parent', 'a new column for each parent type'],
      ['One join table per parent type', 'every read needs an extra join'],
      ['A separate comments table per parent', 'a mixed feed needs a UNION'],
    ],
    hints: ['Ask what each model makes the database unable to do, or makes you repeat.'],
    explanation: 'Every model pays somewhere: the pair gives up referential integrity, the exclusive arc grows with each parent type, join tables add a hop, and fully separate tables duplicate the structure. Pick by how many parent types you expect and how much you need cascades.',
  }),
  flashcard({
    slug: 'card-poly-allow-list',
    front: 'A request sends `{ "type": "task", "id": 7 }` as a comment target. Why must `type` go through an allow-list?',
    back: 'It selects which table the id refers to. Unchecked, it can name a table the caller should not reach, become part of a SQL string, or match an inherited key such as `constructor`. Only types the server lists itself are accepted.',
    explanation: 'The type is data that behaves like code, so it gets a closed list rather than validation by shape.',
  }),
  writtenEx({
    slug: 'choose-poly-model',
    title: 'Choose a model for attachments',
    difficulty: 2,
    prompt: 'A help desk stores file attachments. Today they belong to tickets or to messages. The roadmap adds knowledge-base articles next quarter and "probably more later". Attachments have stored files that must be deleted when their parent is deleted, and support staff need a per-customer "all files" list. Choose between (a) `target_type` + `target_id`, (b) one nullable foreign key per parent with a CHECK, and (c) one join table per parent. State your choice, what you give up, and how you cover the gap.',
    starter: 'Choice:\n\nWhat it costs:\n\nHow I cover the gap:\n',
    solution: `Choice: (b) one nullable foreign key per parent (ticket_id, message_id, later article_id) with a CHECK that exactly one is set.

Why: file cleanup depends on knowing reliably when a parent disappears. Real foreign keys give ON DELETE behaviour and stop attachments pointing at missing parents, and three or four parent types is still a manageable number of columns. The "all files for a customer" list is one query over one table (join each parent to its customer, or store customer_id on the attachment).

What it costs: every new parent type is a migration that adds a column and replaces the CHECK, and queries must name the right column.

How I cover the gap: because deleting a row does not delete the stored file, the cascade is not enough on its own. Delete the parent and enqueue a "delete these stored files" job in the same transaction (or sweep for files whose attachment row is gone).

Acceptable alternative: (a) if the list of parent types is truly open-ended. Then: allow-list the types on the server, verify the parent exists inside the insert transaction, delete attachments explicitly in every parent's delete transaction, and run a scheduled orphan sweep that reports and removes attachments whose parent is missing.`,
    rubric: [
      { id: 'choice-fits', label: 'Makes one clear choice and ties it to the facts given (few known parent types, cleanup required, a cross-parent list).' },
      { id: 'names-cost', label: 'States what the chosen model gives up (schema change per type, or no foreign keys, or extra joins).' },
      { id: 'integrity', label: 'Explains how attachments are prevented from pointing at missing parents, by foreign keys or by allow-list plus existence check plus cleanup.' },
      { id: 'stored-files', label: 'Notes that deleting rows does not delete stored files, and adds a job or sweep for them.' },
    ],
    hints: ['How many parent types are certain, and how bad is an orphaned file?'],
    explanation: 'The decision turns on how open the list of parents is and how much the feature leans on delete behaviour. Whichever model you pick, say which guarantee you no longer get from the database and which piece of code now provides it.',
    skills: ['schema-design'],
  }),
]);

// ---------- Lesson 2: cleanup, orphans, mixed feeds ----------

const integrity = lesson('polymorphic-integrity', 'Cleanup, Orphans and Mixed Feeds', `
## Doing the foreign key's job by hand

With \`comments(target_type, target_id)\` the database no longer knows that a comment belongs to a task. Three things a foreign key did for free are now yours.

**1. Check the parent on insert.** Covered in the previous lesson: allow-list the type, then verify the row exists inside the insert's transaction.

**2. Clean up on parent delete.** \`ON DELETE CASCADE\` cannot follow a (type, id) pair. Every code path that deletes a task must also delete its comments, in the **same transaction**, filtered by type *and* id.

**3. Sweep for orphans.** Some path will forget: a script, a bulk delete, a new parent type. A scheduled **orphan sweep** finds children whose parent is gone, so the leak is measured and repaired instead of growing silently. (*Background Jobs & Queues* covers scheduling such jobs.)

### Worked example: delete with cleanup

\`\`\`js
db.exec('BEGIN IMMEDIATE');
try {
  db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);
  db.prepare("DELETE FROM comments WHERE target_type = 'task' AND target_id = ?").run(taskId);
  db.exec('COMMIT');
} catch (error) { db.exec('ROLLBACK'); throw error; }
\`\`\`

Line by line: both deletes sit between BEGIN and COMMIT, so a failure in either leaves both the task and its comments in place. The literal \`'task'\` is written by the server, not taken from the request, and it keeps project comments with the same id safe.

### A mixed feed without N+1

An activity feed shows the newest comments across all parent types, each with its parent's title. Loading the parent per row is N+1 again. Instead **group ids by type and load each type once**:

1. one query for the page of comments;
2. collect \`{ task: [1, 5], project: [5] }\`;
3. one \`WHERE id IN (...)\` query per type;
4. stitch the titles on, keyed by **type and id together**.

That is 1 + (number of types) queries however long the page is. A row whose parent was not found is an orphan: render it as "deleted item" rather than crashing, and let the sweep remove it. *Data Access Layers* teaches this batching for ordinary relations; the polymorphic twist is the per-type grouping and the two-part key.

### Common mistakes

- Deleting the parent and its children in separate transactions (or forgetting one delete path).
- Keying the lookup map by id only, so task 1 and project 1 share a title.
- Assuming every row has a parent and reading \`parent.title\` of \`undefined\`.
- Sweeping with one query per comment instead of one anti-join per type.
`, [
  quiz({
    slug: 'quiz-poly-cascade',
    prompt: 'Comments use `(target_type, target_id)`. A task is deleted with a plain `DELETE FROM tasks WHERE id = 5`. What happens to the comments on task 5?',
    options: [
      'They are deleted by the cascade',
      'The delete is blocked while they exist',
      'They stay and now point at nothing',
      'Their `target_id` is set to NULL',
    ],
    answer: 2,
    hints: ['Is there a foreign key between the two tables?'],
    explanation: 'CASCADE, RESTRICT and SET NULL are all foreign-key actions, and a (type, id) pair has no foreign key. The comments remain as orphans unless the application deletes them in the same transaction.',
  }),
  codeEx({
    slug: 'delete-task-comments',
    title: 'Delete a parent with its polymorphic children (real SQLite)',
    prompt: `Export \`deleteTask(db, taskId)\` for \`tasks(id, title)\` and \`comments(id, target_type, target_id, body, created_at)\`. In ONE transaction delete the task and every comment whose target is that **task**.

- No such task → \`{ ok: false, error: 'not_found' }\`, nothing deleted.
- Otherwise \`{ ok: true, comments: <number of comments deleted> }\`.

If either delete throws, neither may take effect (roll back, rethrow). Comments on a project with the same id must survive. Use placeholders.`,
    starter: S('deleteTask(db, taskId)'),
    solution: `export function deleteTask(db, taskId) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const gone = db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);
    if (Number(gone.changes) === 0) { db.exec('ROLLBACK'); return { ok: false, error: 'not_found' }; }
    const res = db.prepare("DELETE FROM comments WHERE target_type = 'task' AND target_id = ?").run(taskId);
    db.exec('COMMIT');
    return { ok: true, comments: Number(res.changes) };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}`,
    tests: [
      t('deletes the task and its comments', `${has('deleteTask')} ${DB} ${POLY_SQL} assert.deepStrictEqual(mod.deleteTask(db, 1), { ok: true, comments: 2 }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE id = 1').get().n, 0); assert.deepStrictEqual(${COMMENT_IDS}, [2, 3, 4], 'the comment on PROJECT 1 must survive'); ${USABLE}`),
      t('same id, different type, is left alone', `${has('deleteTask')} ${DB} ${POLY_SQL} assert.deepStrictEqual(mod.deleteTask(db, 5), { ok: true, comments: 1 }); assert.deepStrictEqual(${COMMENT_IDS}, [1, 2, 4, 5]); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM projects').get().n, 2);`),
      t('a task without comments', `${has('deleteTask')} ${DB} ${POLY_SQL} assert.deepStrictEqual(mod.deleteTask(db, 2), { ok: true, comments: 0 }); assert.deepStrictEqual(${COMMENT_IDS}, [1, 2, 3, 4, 5]);`),
      t('missing task', `${has('deleteTask')} ${DB} ${POLY_SQL} db.exec("INSERT INTO comments VALUES (9,'task',99,'stray','2026-03-09')"); assert.deepStrictEqual(mod.deleteTask(db, 99), { ok: false, error: 'not_found' }); assert.deepStrictEqual(${COMMENT_IDS}, [1, 2, 3, 4, 5, 9], 'nothing is deleted when the task does not exist'); ${USABLE}`),
      t('comment cleanup fails → the task stays', `${has('deleteTask')} ${DB} ${POLY_SQL} db.exec("CREATE TRIGGER boom BEFORE DELETE ON comments BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.deleteTask(db, 1), /disk/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE id = 1').get().n, 1, 'the task delete must roll back with the failed cleanup'); ${USABLE}`),
      t('task delete fails → the comments stay', `${has('deleteTask')} ${DB} ${POLY_SQL} db.exec("CREATE TRIGGER boom BEFORE DELETE ON tasks BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.deleteTask(db, 1), /disk/); assert.deepStrictEqual(${COMMENT_IDS}, [1, 2, 3, 4, 5], 'comments must not be deleted when the task delete fails'); ${USABLE}`),
      t('values are bound, not concatenated', `${has('deleteTask')} ${DB} ${POLY_SQL} ${COUNT_EXECS} mod.deleteTask(db, 5); assert.ok(sqlLog.length > 0 && sqlLog.every((s) => !/\\b5\\b/.test(s)), 'use placeholders: ' + sqlLog.join(' | '));`),
    ],
    hints: ['The `changes` of the task delete tells you whether the task existed.', 'Delete comments with both conditions: `target_type = \'task\' AND target_id = ?`.', 'BEGIN first, COMMIT last, ROLLBACK on the not-found path and in the `catch`.'],
    explanation: 'This transaction is the hand-written replacement for `ON DELETE CASCADE`: parent and children disappear together or not at all. The type literal in the comment delete is essential, because the id alone would also match comments on a project that happens to share it.',
    skills: ['sql-transactions', 'data-integrity'],
  }),
  codeEx({
    slug: 'find-orphans',
    title: 'Sweep for orphans (real SQLite)',
    prompt: `Export \`findOrphans(db)\` for the same tables (\`tasks\`, \`projects\`, \`comments\`). Return every comment that has no parent, as \`{ id, targetType, targetId }\` ordered by id. A comment is an orphan when:

- its type is \`task\` and no task has that id, or
- its type is \`project\` and no project has that id, or
- its type is neither.

Run at most THREE statements however many comments exist (no query per comment).`,
    starter: S('findOrphans(db)'),
    solution: `export function findOrphans(db) {
  return db.prepare("SELECT c.id, c.target_type AS targetType, c.target_id AS targetId FROM comments c LEFT JOIN tasks t ON c.target_type = 'task' AND t.id = c.target_id LEFT JOIN projects p ON c.target_type = 'project' AND p.id = c.target_id WHERE t.id IS NULL AND p.id IS NULL ORDER BY c.id").all().map((r) => ({ id: r.id, targetType: r.targetType, targetId: r.targetId }));
}`,
    tests: [
      t('a consistent database has no orphans', `${has('findOrphans')} ${DB} ${POLY_SQL} assert.deepStrictEqual(plain(mod.findOrphans(db)), []);`),
      t('finds comments whose parent row is gone', `${has('findOrphans')} ${DB} ${POLY_SQL} db.exec('DELETE FROM tasks WHERE id = 5; DELETE FROM projects WHERE id = 1;'); assert.deepStrictEqual(plain(mod.findOrphans(db)), [{ id: 2, targetType: 'project', targetId: 1 }, { id: 3, targetType: 'task', targetId: 5 }], 'task 1 and project 5 still exist, so comments 1, 4 and 5 are fine');`),
      t('an unknown type is an orphan too', `${has('findOrphans')} ${DB} ${POLY_SQL} db.exec("INSERT INTO comments VALUES (6,'ticket',1,'old','2026-03-06'),(7,'Task',1,'case','2026-03-07')"); assert.deepStrictEqual(plain(mod.findOrphans(db)), [{ id: 6, targetType: 'ticket', targetId: 1 }, { id: 7, targetType: 'Task', targetId: 1 }]);`),
      t('at most three statements for 60 comments', `${has('findOrphans')} ${DB} ${POLY_SQL} const ins = db.prepare('INSERT INTO comments VALUES (?, ?, ?, ?, ?)'); for (let i = 10; i < 65; i++) ins.run(i, i % 2 ? 'task' : 'project', i % 7, 'c' + i, '2026-03-10'); ${COUNT_EXECS} const got = mod.findOrphans(db); assert.ok(execs() <= 3, 'ran ' + execs() + ' statements: use an anti-join per type, not a query per comment'); const expected = []; for (let i = 10; i < 65; i++) { const type = i % 2 ? 'task' : 'project'; const id = i % 7; const ok = type === 'task' ? [1, 2, 5].includes(id) : [1, 5].includes(id); if (!ok) expected.push(i); } assert.deepStrictEqual(got.map((r) => r.id), expected);`),
    ],
    hints: ['An anti-join: `LEFT JOIN` the parent table and keep rows where the joined id `IS NULL`.', 'Put the type test inside each JOIN condition: `ON c.target_type = \'task\' AND t.id = c.target_id`.', 'With both parents left-joined, an orphan is a row where neither join found anything.'],
    explanation: 'Each LEFT JOIN can only match when the comment has that type and the parent exists, so "both joined ids are NULL" means no parent of any known type, which also catches unknown types. The anti-join does the whole sweep in one statement instead of one existence check per comment. *Advanced SQL & Data Modeling* introduces anti-joins.',
    skills: ['sql-joins', 'data-integrity'],
  }),
  outputEx({
    slug: 'output-type-id-key',
    title: 'One key or two?',
    prompt: 'A feed stitches parent titles onto comments. What does this print?',
    code: code`
      const parents = [
        { type: 'task', id: 1, title: 'Login' },
        { type: 'project', id: 1, title: 'Web' },
      ];
      const byId = new Map(parents.map((p) => [p.id, p.title]));
      const byTypeAndId = new Map(parents.map((p) => [p.type + ':' + p.id, p.title]));
      const comment = { target_type: 'task', target_id: 1 };
      console.log(byId.size, byId.get(comment.target_id));
      console.log(byTypeAndId.size, byTypeAndId.get(comment.target_type + ':' + comment.target_id));
    `,
    hints: ['Two parents share the id 1. What happens to the first entry of `byId`?'],
    explanation: 'Keyed by id alone, the project overwrites the task, so the task comment is shown under "Web". The identity of a polymorphic parent is the pair, so the map key must contain both parts.',
  }),
  pureFnEx({
    slug: 'group-targets',
    title: 'Group ids by type',
    prompt: 'Export `groupTargets(rows)`. Each row has `target_type` and `target_id`. Return an object mapping each type to the list of its **distinct** ids, in first-seen order, for example `{ task: [1, 5], project: [5] }`. Types appear as keys in first-seen order. Do not modify the input.',
    fn: 'groupTargets',
    starter: S('groupTargets(rows)'),
    solution: `export function groupTargets(rows) {
  const groups = {};
  for (const row of rows) {
    const ids = (groups[row.target_type] ??= []);
    if (!ids.includes(row.target_id)) ids.push(row.target_id);
  }
  return groups;
}`,
    cases: [
      { args: [[{ target_type: 'task', target_id: 1 }, { target_type: 'project', target_id: 5 }, { target_type: 'task', target_id: 5 }, { target_type: 'task', target_id: 1 }]], expect: { task: [1, 5], project: [5] } },
      { args: [[]], expect: {} },
      { args: [[{ target_type: 'project', target_id: 2 }, { target_type: 'project', target_id: 2 }, { target_type: 'project', target_id: 2 }]], expect: { project: [2] } },
      { args: [[{ target_type: 'invoice', target_id: 9 }, { target_type: 'task', target_id: 9 }, { target_type: 'invoice', target_id: 3 }]], expect: { invoice: [9, 3], task: [9] } },
    ],
    hints: ['One pass: create the list for a type the first time you meet it.', 'Skip an id that is already in its type\'s list.'],
    explanation: 'Grouping turns a page of mixed rows into one id list per parent table, which is exactly the input for one `IN (...)` query per type. De-duplicating keeps the parameter lists short when many comments share a parent.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'polymorphic-integrity', 'load-feed'),
  }),
  codeEx({
    slug: 'load-feed',
    title: 'Challenge: a mixed feed without N+1 (real SQLite)',
    difficulty: 3,
    prompt: `Export \`loadFeed(db, limit)\` for \`tasks(id, title)\`, \`projects(id, name)\` and \`comments(id, target_type, target_id, body, created_at)\`. Return the newest \`limit\` comments (by \`created_at\` descending, then id descending) as:

\`\`\`js
{ id, body, target: { type, id, label } }   // label = the task's title or the project's name
{ id, body, target: null }                  // parent missing, or a type other than task/project
\`\`\`

Run at most THREE statements however large \`limit\` is: no query per comment. Bind every value, including \`limit\` and the parent ids: only the \`?\` placeholders of an \`IN (...)\` list may be built dynamically.`,
    starter: S('loadFeed(db, limit)'),
    solution: `const SOURCES = { task: ['tasks', 'title'], project: ['projects', 'name'] };

export function loadFeed(db, limit) {
  const rows = db.prepare('SELECT id, target_type, target_id, body FROM comments ORDER BY created_at DESC, id DESC LIMIT ?').all(limit);
  const labels = new Map();
  for (const [type, [table, column]] of Object.entries(SOURCES)) {
    const ids = [...new Set(rows.filter((r) => r.target_type === type).map((r) => r.target_id))];
    if (!ids.length) continue;
    const found = db.prepare('SELECT id, ' + column + ' AS label FROM ' + table + ' WHERE id IN (' + ids.map(() => '?').join(', ') + ')').all(...ids);
    for (const f of found) labels.set(type + ':' + f.id, f.label);
  }
  return rows.map((r) => {
    const key = r.target_type + ':' + r.target_id;
    return { id: r.id, body: r.body, target: labels.has(key) ? { type: r.target_type, id: r.target_id, label: labels.get(key) } : null };
  });
}`,
    tests: [
      t('newest first, with each parent\'s label', `${has('loadFeed')} ${DB} ${POLY_SQL} assert.deepStrictEqual(plain(mod.loadFeed(db, 3)), [{ id: 5, body: 't1-b', target: { type: 'task', id: 1, label: 'Login' } }, { id: 4, body: 'p5-a', target: { type: 'project', id: 5, label: 'Mobile' } }, { id: 3, body: 't5-a', target: { type: 'task', id: 5, label: 'Billing' } }]);`),
      t('task 1 and project 1 keep their own labels', `${has('loadFeed')} ${DB} ${POLY_SQL} const feed = plain(mod.loadFeed(db, 10)); assert.deepStrictEqual(feed.map((f) => f.id), [5, 4, 3, 2, 1]); assert.deepStrictEqual(feed[3].target, { type: 'project', id: 1, label: 'Web' }); assert.deepStrictEqual(feed[4].target, { type: 'task', id: 1, label: 'Login' });`),
      t('orphans and unknown types get target null', `${has('loadFeed')} ${DB} ${POLY_SQL} db.exec("DELETE FROM tasks WHERE id = 5; INSERT INTO comments VALUES (6,'ticket',1,'old','2026-03-06');"); const feed = plain(mod.loadFeed(db, 10)); assert.deepStrictEqual(feed[0], { id: 6, body: 'old', target: null }); assert.deepStrictEqual(feed.find((f) => f.id === 3), { id: 3, body: 't5-a', target: null }, 'task 5 is gone; project 5 must not stand in for it'); assert.deepStrictEqual(feed.find((f) => f.id === 4).target, { type: 'project', id: 5, label: 'Mobile' });`),
      t('ordered by date; ties break by id, newest id first', `${has('loadFeed')} ${DB} ${POLY_SQL} db.exec("INSERT INTO comments VALUES (8,'task',2,'late-a','2026-03-05'),(7,'task',2,'late-b','2026-03-05'),(9,'task',2,'backdated','2026-02-01')"); assert.deepStrictEqual(mod.loadFeed(db, 3).map((f) => f.id), [8, 7, 5], 'comment 9 has the highest id but the oldest date'); assert.deepStrictEqual(mod.loadFeed(db, 20).map((f) => f.id), [8, 7, 5, 4, 3, 2, 1, 9], 'order by created_at first; id only breaks ties');`),
      t('at most three statements for a long page', `${has('loadFeed')} ${DB} ${POLY_SQL} const ins = db.prepare('INSERT INTO comments VALUES (?, ?, ?, ?, ?)'); for (let i = 10; i < 50; i++) ins.run(i, i % 2 ? 'task' : 'project', [1, 2, 5][i % 3], 'c' + i, '2026-04-' + String(i).padStart(2, '0')); ${COUNT_EXECS} const feed = mod.loadFeed(db, 40); assert.equal(feed.length, 40); assert.ok(execs() <= 3, 'ran ' + execs() + ' statements for 40 comments: load each parent type once'); assert.ok(sqlLog.every((s) => !/Login|Billing|2026/.test(s)));`),
      t('the limit and the parent ids are bound, never concatenated', `${has('loadFeed')} ${DB} ${POLY_SQL} db.exec("INSERT INTO tasks VALUES (4001,'Far task'),(4002,'Other far task'); INSERT INTO projects VALUES (4003,'Far project'); INSERT INTO comments VALUES (6,'task',4001,'f1','2026-05-01'),(7,'task',4002,'f2','2026-05-02'),(8,'project',4003,'f3','2026-05-03');"); ${COUNT_EXECS} const feed = plain(mod.loadFeed(db, 37)); assert.equal(feed.length, 8); assert.deepStrictEqual(feed[0], { id: 8, body: 'f3', target: { type: 'project', id: 4003, label: 'Far project' } }); assert.ok(sqlLog.every((q) => !/\\b37\\b/.test(q)), 'bind the limit with a placeholder: ' + sqlLog.join(' | ')); assert.ok(sqlLog.every((q) => !/400\\d/.test(q)), 'bind the parent ids (IN (?, ?, ...)), do not join them into the SQL text: ' + sqlLog.join(' | ')); sqlLog.length = 0; const hostile = '2 UNION SELECT id, name, id, name FROM projects'; let out = null; try { out = mod.loadFeed(db, hostile); } catch { out = null; } assert.ok(sqlLog.every((q) => !/UNION/i.test(q)), 'a hostile limit reached the SQL text: ' + sqlLog.join(' | ')); assert.ok(out === null || out.every((r) => !['Web', 'Mobile', 'Far project'].includes(r.body)), 'project names leaked through the limit');`),
      t('an empty feed', `${has('loadFeed')} ${DB} ${POLY_SQL} db.exec('DELETE FROM comments'); assert.deepStrictEqual(plain(mod.loadFeed(db, 5)), []);`),
    ],
    hints: ['First statement: the page of comments, `ORDER BY created_at DESC, id DESC LIMIT ?`.', 'For each known type, collect its distinct ids and run one `WHERE id IN (?, ?, ...)` query with one `?` per id and the ids passed as parameters, skipping a type with no ids.', 'Store labels in a Map keyed by `type + \':\' + id`; a missing key means `target: null`.'],
    explanation: 'The feed costs one query for the page plus one per parent type, independent of page length. The two-part key keeps task 1 and project 1 apart, and treating a missing parent as `null` turns an orphan into a harmless "deleted item" row instead of an exception. (A single query with one LEFT JOIN per type is an equally valid solution.)',
    skills: ['sql-joins', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-batch-labels',
    title: 'Load each parent type once',
    prompt: 'Arrange the loop that fills `labels` for the feed. `rows` is the page of comments and `SOURCES` maps a type to `[table, column]`.',
    lines: [
      'for (const [type, [table, column]] of Object.entries(SOURCES)) {',
      '  const ids = [...new Set(rows.filter((r) => r.target_type === type).map((r) => r.target_id))];',
      '  if (!ids.length) continue;',
      "  const found = db.prepare('SELECT id, ' + column + ' AS label FROM ' + table + ' WHERE id IN (' + ids.map(() => '?').join(', ') + ')').all(...ids);",
      "  for (const f of found) labels.set(type + ':' + f.id, f.label);",
      '}',
    ],
    distractors: ['  for (const f of found) labels.set(f.id, f.label);'],
    hints: ['An empty id list must not reach the query.', 'Which key keeps task 1 apart from project 1?'],
    explanation: 'For each type: collect its ids, skip the query when there are none (SQLite accepts an empty `IN ()` and simply matches nothing, but PostgreSQL and MySQL reject it as a syntax error, and the query would be wasted either way), load once, and store labels under a type-and-id key. The distractor keys by id alone and would let one parent type overwrite another.',
  }),
  matchEx({
    slug: 'match-poly-compensations',
    title: 'Lost guarantee → compensation',
    prompt: 'A (type, id) association gives up foreign keys. Match each guarantee you lost to the code that replaces it.',
    pairs: [
      ['The parent exists when the child is created', 'existence check in the insert transaction'],
      ['Children are removed with their parent', 'explicit delete in the same transaction'],
      ['The type names a real parent table', 'server-side allow-list of types'],
      ['No child ever points at nothing', 'scheduled orphan sweep'],
    ],
    hints: ['Three prevent the problem; one detects what slipped through.'],
    explanation: 'Insert checks, transactional cleanup and the allow-list prevent bad rows on the paths you control. The sweep exists because some path will be missed, and it turns silent drift into a number you can watch.',
  }),
  stepsEx({
    slug: 'worked-orphan-sweep',
    title: 'Running an orphan sweep',
    prompt: 'A nightly job checks `comments(target_type, target_id)` against `tasks` and `projects`. Last week a bulk-delete script removed 40 tasks with a plain `DELETE`.',
    steps: [
      { text: 'The job runs an anti-join per type: comments of type `task` left-joined to `tasks`, keeping rows where no task matched.',
        question: 'The sweep finds 130 orphaned comments. What should the job do first?',
        options: ['Delete them at once', 'Record the count and the parent types', 'Recreate the 40 missing tasks from a backup'], answer: 1 },
      { text: 'It logs "130 orphans, all type task". A count that jumps from 0 to 130 says a delete path is missing its cleanup, which is worth knowing before the evidence is removed.',
        question: 'Why does the job skip comments created in the last few minutes?',
        options: ['New comments can never be orphans this early', 'They are not indexed yet', 'A request may still be mid-transaction'], answer: 2 },
      { text: 'A grace period avoids racing with requests that are in flight, and with any flow that creates the child slightly before the parent becomes visible. Older orphans are deleted in batches.',
        question: 'What stops the same 130 orphans from appearing again next week?',
        options: ['Running the sweep every hour instead', 'Fixing the bulk-delete script', 'Adding an index on target_id'], answer: 1 },
      { text: 'The sweep repairs data; it does not fix the cause. The script gets the same transactional cleanup as the normal delete path (ideally by calling the same function), and the orphan count returns to zero and stays there.' },
    ],
    hints: ['Measure, then repair, then fix the leak.'],
    explanation: 'An orphan sweep is both a repair tool and a monitor. Its count is the signal that some write path bypasses the cleanup, and the real fix is always in that path.',
    skills: ['data-integrity', 'background-jobs'],
  }),
]);

export default module_(M, 'Polymorphic Associations', [models, integrity]);
