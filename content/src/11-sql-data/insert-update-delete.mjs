import { lesson, quiz, variants } from '../_lib.mjs';
import { mutationEx, returningEx, TASKS_SEED, TASKS_MD } from './_sql.mjs';
import { outputRunChanges } from './outputs.mjs';

export default lesson(
  'insert-update-delete',
  'INSERT, UPDATE, DELETE, RETURNING',
  `
## Writing rows

Reading was half the story. The three write statements:

\`\`\`sql
INSERT INTO tasks (title, status, priority) VALUES (?, ?, ?);
UPDATE tasks SET status = ?, priority = ? WHERE id = ?;
DELETE FROM tasks WHERE id = ?;
\`\`\`

Walking through the INSERT: the column list names what you are providing, VALUES supplies one \`?\` per column, and any column you omit gets its **DEFAULT** (or NULL). UPDATE's SET list rewrites columns on every row matching the WHERE; DELETE removes matching rows outright. For UPDATE and DELETE, **the WHERE clause is the blast radius** — forget it and you just updated or deleted the entire table. No confirmation dialog.

Executing a write reports what happened: \`db.prepare(sql).run(params)\` returns \`{ changes, lastInsertRowid }\` — how many rows were touched and, for INSERTs, the new row's id.

**RETURNING** turns a write into a write-that-reads — it hands back the affected rows without a second query:

\`\`\`sql
INSERT INTO tasks (title) VALUES (?) RETURNING id, title, status;
UPDATE tasks SET status = 'done' WHERE id = ? RETURNING id, status;
\`\`\`

SET expressions can reference the current value: \`SET priority = priority + 1\` reads each row's old value and writes the new one atomically.

### Common mistakes

- UPDATE/DELETE without WHERE. Every row. Gone.
- Interpolating values instead of \`?\` placeholders — the injection door again, now with write access.
- Expecting an INSERT to error when a column is omitted — it quietly uses the DEFAULT/NULL, which may not be what you meant.
`,
  [
    quiz({
      slug: 'quiz-missing-where',
      prompt: "What does `UPDATE tasks SET status = 'done'` (no WHERE) do?",
      options: [
        'Marks every task done: no WHERE means all rows',
        'Throws an error: WHERE is required',
        'Updates only the first row',
        'Nothing — it needs at least one condition to match',
      ],
      answer: 0,
      explanation:
        "WHERE is optional, and omitting it means 'all rows'. SQL executes exactly what you wrote with no safety prompt. Habit to build: write the WHERE first, or run a SELECT with the same WHERE to preview the blast radius.",
    }),
    quiz({
      slug: 'quiz-returning',
      prompt: 'What does the RETURNING clause on an INSERT/UPDATE/DELETE do?',
      options: [
        'It hands back the affected rows, so no follow-up SELECT is needed',
        'Rolls the statement back if it affects more than one row',
        'Returns the number of affected rows (that is all it does)',
        'Returns the previous values of the changed columns',
      ],
      answer: 0,
      explanation:
        'RETURNING turns a write into a statement that also yields rows — e.g. the generated id and defaulted columns of a fresh INSERT. The affected-row *count* comes from run()\'s `changes` either way; RETURNING gives you the rows themselves, post-change.',
    }),
    quiz({
      slug: 'quiz-run-info',
      prompt:
        "In Node, `db.prepare('DELETE FROM tasks WHERE status = ?').run('todo')` returns an object. What is in it?",
      options: [
        '`{ changes, lastInsertRowid }`: rows affected and the last new id',
        'The deleted rows as an array',
        '`true` or `false`',
        'Nothing — run() returns undefined, because only all() and get() return results',
      ],
      answer: 0,
      explanation:
        '`run()` executes a statement that returns no rows and reports `changes` (rows affected — your sanity check that the WHERE matched what you expected) and `lastInsertRowid` (meaningful after INSERTs). To get rows back from a write, you add RETURNING and call `.all()` instead.',
    }),
    outputRunChanges,
    ...variants(
      [
        {
          slug: 'insert-basic',
          title: 'INSERT with placeholders',
          task: 'Export `query`: an INSERT adding a new task with `title`, `status`, and `priority` supplied as three `?` parameters, in that order. Tests run it with `["Review PR", "todo", 1]`.',
          sql: 'INSERT INTO tasks (title, status, priority) VALUES (?, ?, ?)',
          sets: [['Review PR', 'todo', 1]],
          verify: 'SELECT id, title, status, priority FROM tasks ORDER BY id',
          nudge: "List the columns you are filling, then one placeholder per column in the same order.",
          hint: 'INSERT INTO tasks (title, status, priority) VALUES (?, ?, ?).',
          why: 'The column list and the VALUES list pair up positionally, and so do the bound parameters. The new row gets id 6 automatically — INTEGER PRIMARY KEY auto-assigns the next rowid.',
        },
        {
          slug: 'insert-defaults',
          title: 'INSERT relying on defaults',
          task: "Export `query`: an INSERT providing **only** the `title` (one `?` parameter), letting `status` and `priority` take their declared defaults ('todo' and 0). Tests run it with `[\"Ship it\"]`.",
          sql: 'INSERT INTO tasks (title) VALUES (?)',
          sets: [['Ship it']],
          verify: 'SELECT title, status, priority FROM tasks ORDER BY id',
          nudge: "Columns you leave out of the INSERT get their DEFAULT value.",
          hint: 'Name only the title column; omitted columns fall back to their DEFAULTs.',
          why: "Columns you don't name get their DEFAULT — that is what defaults are for. The verification SELECT shows the new row as ('Ship it', 'todo', 0) without you ever mentioning status or priority.",
        },
        {
          slug: 'insert-multi-row',
          title: 'Multi-row INSERT',
          task: 'Export `query`: a single INSERT adding **two** tasks at once — title and status for each, as four `?` parameters in the order title1, status1, title2, status2. Tests run it with `["Fix bug", "doing", "Write tests", "todo"]`.',
          sql: 'INSERT INTO tasks (title, status) VALUES (?, ?), (?, ?)',
          sets: [['Fix bug', 'doing', 'Write tests', 'todo']],
          verify: 'SELECT title, status FROM tasks ORDER BY id',
          nudge: "One INSERT can carry two rows; the parameters fill the placeholders left to right.",
          hint: 'VALUES accepts several parenthesized tuples, comma-separated.',
          why: 'One statement, two rows, one round-trip — `changes` reports 2. Batch inserts matter at scale: inserting 500 rows one statement at a time is 500 times the overhead.',
        },
        {
          slug: 'update-status-by-id',
          title: 'UPDATE one row',
          task: 'Export `query`: an UPDATE setting a task\'s `status` (first `?`) by `id` (second `?`). Tests run it with `["done", 3]`.',
          sql: 'UPDATE tasks SET status = ? WHERE id = ?',
          sets: [['done', 3]],
          verify: 'SELECT id, status FROM tasks ORDER BY id',
          nudge: "Without a WHERE, every row would change; the id narrows it to one.",
          hint: 'SET status = ? WHERE id = ? — note the parameter order.',
          why: 'Parameters bind in the order the ?s appear in the text: SET first, WHERE second. Keying the WHERE on the primary key guarantees at most one row changes — `changes` comes back 1.',
        },
        {
          slug: 'update-two-columns',
          title: 'UPDATE several columns',
          task: 'Export `query`: an UPDATE setting both `status` (first `?`) and `priority` (second `?`) of the task with a given `id` (third `?`). Tests run it with `["doing", 5, 4]`.',
          sql: 'UPDATE tasks SET status = ?, priority = ? WHERE id = ?',
          sets: [['doing', 5, 4]],
          verify: 'SELECT id, status, priority FROM tasks ORDER BY id',
          hint: 'Comma-separate the assignments in SET.',
          hint2: "UPDATE tasks SET status = ?, priority = ? WHERE id = ?",
          why: 'One SET list updates both columns atomically — the row is never observable with one new value and one old. Three ?s, three parameters, strictly in textual order.',
        },
        {
          slug: 'update-expression',
          title: 'UPDATE with an expression',
          task: "Export `query`: an UPDATE that **increments** `priority` by 1 for every task whose status is 'todo' (no parameters).",
          sql: "UPDATE tasks SET priority = priority + 1 WHERE status = 'todo'",
          sets: [[]],
          verify: 'SELECT id, title, priority FROM tasks ORDER BY id',
          hint: 'SET priority = priority + 1 — the right side can read the current value.',
          hint2: "UPDATE tasks SET priority = priority + 1 WHERE status = 'todo'",
          why: 'The read and the write happen inside the statement, per row — no fetch-modify-save round-trip, no race between two clients both reading 2 and both writing 3. Three todo rows change in one atomic sweep.',
        },
        {
          slug: 'update-param-shift',
          title: 'Parameterized bulk bump',
          task: 'Export `query`: an UPDATE adding a `?` amount to `priority` for every task whose priority is **at most** a second `?`. Tests run it with `[10, 1]` (add 10 where priority <= 1).',
          sql: 'UPDATE tasks SET priority = priority + ? WHERE priority <= ?',
          sets: [[10, 1]],
          verify: 'SELECT id, priority FROM tasks ORDER BY id',
          hint: 'Both the delta and the threshold are placeholders.',
          hint2: "UPDATE tasks SET priority = priority + ? WHERE priority <= ?",
          why: "Placeholders can sit inside arithmetic (`priority + ?`) just as well as in comparisons. Two rows qualify (priorities 1 and 0) and both move up by 10 — `changes` confirms the blast radius was 2.",
        },
        {
          slug: 'rename-by-title',
          title: 'UPDATE matched by value',
          task: 'Export `query`: an UPDATE renaming a task — new `title` first `?`, current title second `?`. Tests run it with `["Deploy to prod", "Deploy"]`.',
          sql: 'UPDATE tasks SET title = ? WHERE title = ?',
          sets: [['Deploy to prod', 'Deploy']],
          verify: 'SELECT id, title FROM tasks ORDER BY id',
          hint: 'The same column can appear in SET and in WHERE.',
          why: 'WHERE matches on the old value, SET writes the new one — the WHERE is evaluated against pre-update data, so there is no chicken-and-egg problem. Matching on a non-unique column is riskier than by id; here exactly one row matches.',
        },
        {
          slug: 'delete-by-id',
          title: 'DELETE one row',
          task: 'Export `query`: a DELETE removing the task with a `?` id. Tests run it with `[1]`.',
          sql: 'DELETE FROM tasks WHERE id = ?',
          sets: [[1]],
          verify: 'SELECT id, title FROM tasks ORDER BY id',
          nudge: "A DELETE without WHERE empties the whole table; target the one id.",
          hint: 'DELETE FROM tasks WHERE id = ?.',
          why: 'DELETE removes whole rows; there is no column list because nothing survives to have columns. By-primary-key is the safest form — at most one row can match.',
        },
        {
          slug: 'delete-by-status',
          title: 'DELETE matching rows',
          task: 'Export `query`: a DELETE removing **all** tasks whose `status` equals a `?` parameter. Tests run it with `["todo"]`.',
          sql: 'DELETE FROM tasks WHERE status = ?',
          sets: [['todo']],
          verify: 'SELECT id, title, status FROM tasks ORDER BY id',
          hint: 'The WHERE can match many rows — all of them go.',
          why: 'Three rows match and all three are removed in one statement — `changes` reports 3. Before running a broad DELETE in real life, run SELECT COUNT(*) with the identical WHERE to see what you are about to destroy.',
        },
        {
          slug: 'delete-compound',
          title: 'DELETE with a compound condition',
          task: "Export `query`: a DELETE removing tasks whose `priority` is **below** a `?` threshold AND whose status is not 'done'. Tests run it with `[2]`.",
          sql: "DELETE FROM tasks WHERE priority < ? AND status <> 'done'",
          sets: [[2]],
          verify: 'SELECT id, title FROM tasks ORDER BY id',
          hint: 'AND combines the parameterized threshold with the fixed status guard.',
          hint2: "DELETE FROM tasks WHERE priority < ? AND status <> 'done'",
          why: "Both guards must hold for a row to be deleted: 'Add tests' (priority 1, todo) and 'Write docs' (0, todo) match and are removed. 'Write spec' is protected twice over — its priority (2) fails the threshold and its status is 'done'. Compound WHEREs scope destruction precisely.",
        },
        {
          slug: 'delete-done',
          title: 'Cleanup DELETE',
          task: "Export `query`: a DELETE with no parameters that removes every task already marked 'done'.",
          sql: "DELETE FROM tasks WHERE status = 'done'",
          sets: [[]],
          verify: 'SELECT id, title, status FROM tasks ORDER BY id',
          hint: "A literal WHERE status = 'done' is fine — nothing user-supplied here.",
          hint2: "DELETE FROM tasks WHERE status = 'done'",
          why: "Literals are acceptable when the value is fixed program logic rather than user input — there is nothing to inject. One row ('Write spec') matches and is removed.",
        },
        {
          slug: 'update-all-reset',
          title: 'Deliberate full-table UPDATE',
          task: 'Export `query`: an UPDATE that resets `priority` to 0 for **every** task — this is the rare case where touching all rows is intended, so no WHERE clause at all. (No parameters.)',
          sql: 'UPDATE tasks SET priority = 0',
          sets: [[]],
          verify: 'SELECT id, priority FROM tasks ORDER BY id',
          hint: 'Omit the WHERE on purpose — the prompt really does mean every row.',
          hint2: "UPDATE tasks SET priority = 0",
          why: 'Whole-table updates are legitimate for resets and migrations — the point is that it must be a *decision*, not an accident. `changes` comes back 5, matching the row count, which is your confirmation the full sweep was intended.',
        },
        {
          slug: 'insert-explicit-id',
          title: 'INSERT with an explicit id',
          task: 'Export `query`: an INSERT that supplies the primary key explicitly — `id`, `title`, `status` as three `?` parameters. Tests run it with `[42, "Imported task", "todo"]`.',
          sql: 'INSERT INTO tasks (id, title, status) VALUES (?, ?, ?)',
          sets: [[42, 'Imported task', 'todo']],
          verify: 'SELECT id, title, status FROM tasks ORDER BY id',
          hint: 'The id column can be listed and bound like any other.',
          why: 'Supplying your own id overrides auto-assignment — useful when importing data that must keep its identifiers. The cost: you now own uniqueness; inserting an existing id throws a constraint error (the next lessons make that precise).',
        },
      ],
      (p) =>
        mutationEx({
          slug: p.slug,
          title: p.title,
          prompt: `${p.task}\n\n${TASKS_MD}`,
          seed: TASKS_SEED,
          sql: p.sql,
          paramSets: p.sets,
          verify: p.verify,
          difficulty: 2,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'insert-returning',
          title: 'INSERT ... RETURNING',
          task: 'Export `query`: an INSERT adding a task with `title` and `priority` as two `?` parameters, with a RETURNING clause yielding the new row\'s `id`, `title`, and `status` (which should show the default). Tests run it with `["Triage inbox", 2]`.',
          sql: 'INSERT INTO tasks (title, priority) VALUES (?, ?) RETURNING id, title, status',
          sets: [['Triage inbox', 2]],
          verify: 'SELECT id, title, status, priority FROM tasks ORDER BY id',
          hint: 'Append RETURNING id, title, status after the VALUES tuple.',
          hint2: "INSERT INTO tasks (title, priority) VALUES (?, ?) RETURNING id, title, status",
          why: "RETURNING hands back the row as the database actually stored it: the generated id (6) and the defaulted status ('todo') — values your code never supplied and would otherwise need a second query to learn. This is how APIs respond with the created resource.",
        },
        {
          slug: 'update-returning',
          title: 'UPDATE ... RETURNING',
          task: 'Export `query`: an UPDATE marking every task of a `?` status as `\'done\'`, RETURNING the `id`, `title`, and new `status` of each changed row. Tests run it with `["doing"]`.',
          sql: "UPDATE tasks SET status = 'done' WHERE status = ? RETURNING id, title, status",
          sets: [['doing']],
          verify: 'SELECT id, status FROM tasks ORDER BY id',
          hint: 'RETURNING works on UPDATE too — it yields the rows post-change.',
          hint2: "UPDATE tasks SET status = 'done' WHERE status = ? RETURNING id, title, status",
          why: 'The returned rows show the *new* state (status already \'done\') — RETURNING evaluates after the write. One statement both performs the transition and tells the UI exactly which cards to re-render.',
        },
        {
          slug: 'delete-returning',
          title: 'DELETE ... RETURNING',
          task: 'Export `query`: a DELETE removing every task whose `priority` equals a `?` parameter, RETURNING the `id` and `title` of each removed row. Tests run it with `[2]`.',
          sql: 'DELETE FROM tasks WHERE priority = ? RETURNING id, title',
          sets: [[2]],
          verify: 'SELECT id, title FROM tasks ORDER BY id',
          hint: 'RETURNING on DELETE yields the rows as they were just before removal.',
          hint2: "DELETE FROM tasks WHERE priority = ? RETURNING id, title",
          why: "DELETE ... RETURNING is the row's last word — a snapshot of what was destroyed ('Write spec' and 'Deploy'), perfect for audit logs or undo buffers, with no race between a SELECT and a separate DELETE.",
        },
      ],
      (p) =>
        returningEx({
          slug: p.slug,
          title: p.title,
          prompt: `${p.task}\n\n${TASKS_MD}`,
          seed: TASKS_SEED,
          sql: p.sql,
          paramSets: p.sets,
          verify: p.verify,
          difficulty: 2,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    returningEx({
      slug: 'challenge-complete-task',
      title: 'Challenge: idempotent completion',
      prompt: `Export \`query\`: the backend of a "complete task" button. For the task with a \`?\` id, set \`status\` to \`'done'\` and \`priority\` to 0 — **but only if it isn't already done** (guard with \`AND status <> 'done'\` so a double-click changes nothing the second time). RETURN the \`id\`, \`title\`, \`status\`, and \`priority\` of the row if it changed. Tests run it with \`[2]\` (a doing task — one row returned) and with \`[1]\` (already done — zero rows, zero changes).\n\n${TASKS_MD}`,
      seed: TASKS_SEED,
      sql: "UPDATE tasks SET status = 'done', priority = 0 WHERE id = ? AND status <> 'done' RETURNING id, title, status, priority",
      paramSets: [[2], [1]],
      verify: 'SELECT id, status, priority FROM tasks ORDER BY id',
      difficulty: 3,
      hints: [
        "The WHERE needs two conditions: the id match AND status <> 'done'.",
        'When the guard fails, the UPDATE matches zero rows — RETURNING yields an empty set, and that is the correct behavior.',
      ],
      explanation:
        'The status guard in the WHERE makes the operation idempotent: the first click transitions the row and gets it back via RETURNING; a repeat click matches nothing, changes nothing, returns nothing. Encoding "only if not already done" in the statement itself closes the gap where two concurrent requests could both think they did the work.',
    }),
  ]
);
