// "Indexes and EXPLAIN QUERY PLAN" (agent c05, wave 15 round 2): graded on real SQLite query plans.
import { lesson, quiz, codeEx, writtenEx, branchEx, estimateEx, spotEx, code } from '../_lib.mjs';

/** A tasks table big enough to plan against, plus a users table for the expression index. */
const SCHEMA = `CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL);
CREATE TABLE tasks (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);
INSERT INTO users (id, email) VALUES (1, 'Ada@Example.com'), (2, 'grace@example.com'), (3, 'linus@example.com');
INSERT INTO tasks (id, owner_id, title, status, created_at) VALUES
  (1, 1, 'Write spec', 'done', '2026-03-01T09:00:00.000Z'),
  (2, 2, 'Build API', 'doing', '2026-03-01T10:00:00.000Z'),
  (3, 1, 'Add tests', 'todo', '2026-03-03T08:00:00.000Z'),
  (4, 1, 'Deploy', 'todo', '2026-03-02T12:00:00.000Z'),
  (5, 3, 'Write docs', 'todo', '2026-03-04T07:00:00.000Z'),
  (6, 2, 'Fix login', 'todo', '2026-03-05T16:00:00.000Z');`;

/** Test prelude: the schema, the learner's index DDL, and plan(sql) → the plan's detail lines. */
const PLAN_SETUP = `
assert.equal(typeof mod.ddl, 'string', 'export your CREATE INDEX statement(s) as a string named ddl');
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON;');
db.exec(${JSON.stringify(SCHEMA)});
db.exec(mod.ddl);
const plan = (sql) => db.prepare('EXPLAIN QUERY PLAN ' + sql).all().map((r) => r.detail);
assert.ok(!/\\b(DROP|DELETE|UPDATE|INSERT|ALTER)\\b/i.test(mod.ddl), 'only create indexes here');
`;

const OWNER_LIST = 'SELECT id, title FROM tasks WHERE owner_id = ? ORDER BY created_at DESC LIMIT 20';
const EMAIL_LOOKUP = 'SELECT id FROM users WHERE lower(email) = ?';

export default lesson(
  'indexes-and-plans',
  'Indexes and EXPLAIN QUERY PLAN',
  `
## Why the list endpoint got slow

\`GET /tasks\` runs \`${OWNER_LIST}\`. With 200 rows it takes a millisecond; with two million it takes seconds, because without an index SQLite must read **every** row to find one owner's tasks, then sort them. An **index** is a separate, sorted copy of some columns that points back at the rows, so the database can jump to the matching rows instead of scanning.

You do not guess whether an index is used: you ask. \`EXPLAIN QUERY PLAN\` prints the plan without running the query:

\`\`\`sql
EXPLAIN QUERY PLAN ${OWNER_LIST};
-- SCAN tasks                                  ← reads every row
-- USE TEMP B-TREE FOR ORDER BY                ← then sorts the matches

CREATE INDEX tasks_owner ON tasks (owner_id);
-- SEARCH tasks USING INDEX tasks_owner (owner_id=?)   ← jumps to owner 1's rows
-- USE TEMP B-TREE FOR ORDER BY                         ← still sorts them

CREATE INDEX tasks_owner_created ON tasks (owner_id, created_at);
-- SEARCH tasks USING INDEX tasks_owner_created (owner_id=?)   ← rows come out already sorted
\`\`\`

Read the plan line by line. **SCAN** means every row is read; **SEARCH ... USING INDEX** means the index narrows the rows (the part in brackets shows which columns it used); **USING COVERING INDEX** means the index alone answered the query; **USE TEMP B-TREE** means an extra sort.

**Column order matters.** A composite index \`(owner_id, created_at)\` is sorted by owner first, then by date within each owner, like a phone book sorted by last name then first name. So it serves \`WHERE owner_id = ?\` and \`WHERE owner_id = ? ORDER BY created_at\`, but **not** \`WHERE created_at > ?\` alone or \`WHERE status = ?\`: put the columns you compare with \`=\` first, then the one you sort or range on.

**An index on an expression** serves a query only when the query uses the same expression: \`WHERE lower(email) = ?\` needs \`CREATE INDEX ... ON users (lower(email))\`; an index on \`email\` itself is ignored.

**Indexes cost.** Every index takes space and is updated on every insert, update and delete of the table. PRIMARY KEY and UNIQUE constraints already create one. Add indexes for the queries your endpoints actually run, check the plan, and stop.

Postgres prints plans differently (\`Seq Scan\` vs \`Index Scan\`, with cost estimates, and \`EXPLAIN ANALYZE\` runs the query and shows real times), but the reading is the same.

### Common mistakes

- Indexing every column "just in case": slower writes, and single-column indexes rarely help a query that filters on one column and sorts on another.
- \`(created_at, owner_id)\` instead of \`(owner_id, created_at)\`: the equality column must come first.
- Wrapping the column in a function (\`WHERE lower(email) = ?\`, \`WHERE date(created_at) = ?\`) and expecting a plain index to help.
- Trusting a fast query on a 10-row development database. Check the plan; it shows the scan before production does.
`,
  [
    quiz({
      slug: 'quiz-scan-vs-search',
      title: 'Read a plan line',
      prompt: '`EXPLAIN QUERY PLAN` for a list query prints `SEARCH tasks USING INDEX tasks_owner (owner_id=?)` and then `USE TEMP B-TREE FOR ORDER BY`. What does the database do?',
      options: [
        'It finds the owner\'s rows through the index, then sorts them',
        'It reads every row of tasks, then uses the index to sort them',
        'It answers from the index alone, without reading the table',
        'It builds a new index for this query and drops it afterwards',
      ],
      answer: 0,
      difficulty: 2,
      skills: ['sql-performance'],
      hints: ['SEARCH is the opposite of SCAN. What is a temp B-tree for?'],
      explanation: 'SEARCH ... USING INDEX means the index narrows the rows to `owner_id = ?`. The TEMP B-TREE line is an extra sort, needed because that index is not ordered by `created_at`. A composite index `(owner_id, created_at)` removes it; "USING COVERING INDEX" would mean the table itself was not read.',
    }),
    quiz({
      slug: 'quiz-index-column-order',
      title: 'Which queries can use the index',
      prompt: 'Table `tasks` has `CREATE INDEX t ON tasks (owner_id, status)`. Which query can **not** use it to narrow the rows?',
      options: [
        "SELECT id FROM tasks WHERE status = 'todo'",
        'SELECT id FROM tasks WHERE owner_id = 1',
        "SELECT id FROM tasks WHERE owner_id = 1 AND status = 'todo'",
        "SELECT id FROM tasks WHERE status = 'todo' AND owner_id = 1",
      ],
      answer: 0,
      skills: ['sql-performance'],
      hints: ['The index is sorted by owner first. Where in it are all the "todo" rows?'],
      explanation: 'A composite index is sorted by its first column, then by the second within each first value. Filtering on `owner_id` (alone or with `status`, in any order in the WHERE) uses it; filtering on `status` alone does not, because the todo rows are spread across every owner. Put equality columns first and order them by how queries use them.',
    }),
    spotEx({
      slug: 'spot-index-wrong-order',
      title: 'The index that did not remove the sort',
      prompt: 'After this migration, `SELECT id, title FROM tasks WHERE owner_id = ? ORDER BY created_at DESC LIMIT 20` still shows `SCAN tasks` in its plan. Click the line that should change.',
      code: code`
        -- migration 0007: speed up the task list
        CREATE INDEX tasks_created_owner ON tasks (created_at, owner_id);
        CREATE INDEX users_email ON users (email);
      `,
      bugLines: [2],
      skills: ['sql-performance'],
      hints: ['Which column does the query compare with `=`? Which column is the index sorted by first?'],
      explanation: 'The index is sorted by `created_at` first, so one owner\'s rows are scattered through it and SQLite cannot jump to them. `(owner_id, created_at)` puts the equality column first and the sort column second: the plan becomes a SEARCH with no extra sort. The users index on line 3 is unrelated to this query.',
    }),
    codeEx({
      slug: 'index-owner-list',
      title: 'Index the task list until the plan is a SEARCH',
      tier: 'core',
      skills: ['sql-performance'],
      prompt: code`
        The task list endpoint runs:

        \`\`\`sql
        ${OWNER_LIST}
        \`\`\`

        Export \`ddl\`: one \`CREATE INDEX\` statement so that the plan for this query (on the \`tasks\` table below) **searches** an index instead of scanning the table and needs **no** temporary sort. The tests run \`EXPLAIN QUERY PLAN\` on your index and also check that the query still returns the same rows.

        \`tasks(id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL)\`, with a few rows for three owners.
      `,
      starter: 'export const ddl = `\n  -- your CREATE INDEX statement here\n`;\n',
      solution: 'export const ddl = `\n  CREATE INDEX tasks_owner_created ON tasks (owner_id, created_at);\n`;\n',
      tests: [
        { name: 'the plan searches an index on owner_id instead of scanning tasks', code: PLAN_SETUP + `
const lines = plan(${JSON.stringify(OWNER_LIST)});
assert.ok(!lines.some((l) => /^SCAN tasks\\b/.test(l)), 'the plan still scans the whole table: ' + lines.join(' | '));
assert.ok(lines.some((l) => /^SEARCH tasks USING (COVERING )?INDEX \\S+ \\(owner_id=\\?\\)/.test(l)), 'the plan should search an index by owner_id: ' + lines.join(' | '));
` },
        { name: 'the rows come out of the index already sorted (no temp B-tree)', code: PLAN_SETUP + `
const lines = plan(${JSON.stringify(OWNER_LIST)});
assert.ok(!lines.some((l) => /TEMP B-TREE/.test(l)), 'the plan still sorts the rows afterwards: ' + lines.join(' | ') + '. Which column does the ORDER BY need in the index, and where?');
` },
        { name: 'the query returns the same rows as before', code: PLAN_SETUP + `
const rows = db.prepare(${JSON.stringify(OWNER_LIST)}).all(1).map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [{ id: 3, title: 'Add tests' }, { id: 4, title: 'Deploy' }, { id: 1, title: 'Write spec' }]);
const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'tasks' AND sql IS NOT NULL").all();
assert.equal(indexes.length, 1, 'one index is enough; every extra index slows every write');
` },
      ],
      hints: [
        'An index on `owner_id` alone turns the SCAN into a SEARCH, but the plan still has a TEMP B-TREE line. What else does the query need sorted?',
        'A composite index is sorted by its first column, then by the second within each first value.',
        '`CREATE INDEX tasks_owner_created ON tasks (owner_id, created_at);`',
      ],
      explanation: 'With `(owner_id, created_at)`, all of one owner\'s tasks sit next to each other in the index, already in date order, so SQLite jumps to the owner, walks the entries backwards for DESC, and stops after 20: no full scan and no sort. An index on `owner_id` alone fixes the scan but not the sort; `(created_at, owner_id)` fixes neither for this query. One index that matches the query beats several that half-match it, because every index is extra work on every write.',
    }),
    codeEx({
      slug: 'index-lower-email',
      title: 'An index for a case-insensitive lookup',
      skills: ['sql-performance'],
      prompt: code`
        Login looks users up case-insensitively:

        \`\`\`sql
        ${EMAIL_LOOKUP}
        \`\`\`

        Export \`ddl\` with one \`CREATE INDEX\` on \`users\` so that this query's plan searches an index instead of scanning \`users\`.
      `,
      starter: 'export const ddl = `\n  -- your CREATE INDEX statement here\n`;\n',
      solution: 'export const ddl = `\n  CREATE INDEX users_email_lower ON users (lower(email));\n`;\n',
      tests: [
        { name: 'the lookup searches an index', code: PLAN_SETUP + `
const lines = plan(${JSON.stringify(EMAIL_LOOKUP)});
assert.ok(lines.some((l) => /^SEARCH users USING (COVERING )?INDEX/.test(l)), 'the plan should search an index: ' + lines.join(' | '));
` },
        { name: 'it still finds Ada whatever the case', code: PLAN_SETUP + `
assert.deepStrictEqual({ ...db.prepare(${JSON.stringify(EMAIL_LOOKUP)}).get('ada@example.com') }, { id: 1 });
` },
      ],
      hints: ['An index on `email` stores the original case. What expression does the query compare?', '`CREATE INDEX ... ON users (lower(email));`'],
      explanation: 'An expression index stores `lower(email)` for every row, sorted, so a query that compares the same expression can search it. A plain index on `email` is ignored here because the query never compares `email` itself. The same rule explains why `WHERE date(created_at) = ?` scans: compare the stored column with a range instead.',
    }),
    estimateEx({
      slug: 'est-scan-cost',
      title: 'What a full scan costs',
      prompt: '`tasks` has 2,000,000 rows, and SQLite on this server scans about 10 million rows per second. **Estimate the time, in milliseconds, of one unindexed `WHERE owner_id = ?` query.**',
      unit: 'ms',
      answer: 200,
      skills: ['sql-performance', 'capacity-estimation'],
      chain: '- 2,000,000 rows ÷ 10,000,000 rows/s = 0.2 s\n- 0.2 s = 200 ms per query, before sorting the matches\n- with the index: a search reads about 20 entries, well under 1 ms',
      decides: 'At 50 list requests per second, 200 ms each means 10 seconds of database work every second: the endpoint falls over. The index is not an optimisation here, it is a requirement.',
    }),
    branchEx({
      slug: 'debug-slow-task-list',
      title: 'Debug it: the task list is slow',
      tier: 'core',
      skills: ['sql-performance', 'debugging'],
      prompt: 'Since the import of a large customer last week, **`GET /tasks` takes 3 seconds** for every user. Other endpoints are fast, and the server CPU is fine apart from the database process.',
      resolution: '`EXPLAIN QUERY PLAN` showed `SCAN tasks` plus a temp B-tree sort. A migration added `CREATE INDEX tasks_owner_created ON tasks (owner_id, created_at)`; the plan became a single SEARCH, the endpoint dropped to 4 ms, and a test now asserts the plan so the index cannot silently disappear.',
      steps: [
        {
          text: 'The slow query is `SELECT id, title FROM tasks WHERE owner_id = ? ORDER BY created_at DESC LIMIT 20`. The table grew from 40,000 to 2 million rows.',
          question: 'What do you check first?',
          options: [
            { text: 'Run EXPLAIN QUERY PLAN on the exact query', correct: true, result: 'It prints `SCAN tasks` and `USE TEMP B-TREE FOR ORDER BY`.' },
            { text: 'Add a cache in front of the endpoint', result: 'The first request per user is still 3 seconds, and now writes show stale lists.' },
            { text: 'Move to a bigger database server', result: 'It is 20% faster for a week; the scan still grows with the table.' },
          ],
        },
        {
          text: 'The plan reads every row of `tasks` and then sorts the matches.',
          question: 'Which index do you add?',
          options: [
            { text: 'CREATE INDEX ON tasks (created_at)', result: 'The plan still scans: the query filters on owner first, and this index is sorted by date.' },
            { text: 'CREATE INDEX ON tasks (owner_id, created_at)', correct: true, result: 'The plan becomes `SEARCH tasks USING INDEX ... (owner_id=?)` with no temp B-tree.' },
            { text: 'One index on every column of tasks', result: 'The list is fast, but every insert now updates five indexes and the import job doubles in time.' },
          ],
        },
        {
          text: 'The plan is a single SEARCH and the endpoint answers in 4 ms on a copy of production data.',
          question: 'How do you keep it that way?',
          options: [
            { text: 'Nothing: the index will stay there', result: 'A later migration rebuilds the table without it, and the slowdown returns unnoticed.' },
            { text: 'Ship the index in a migration and add a test that asserts the plan', correct: true, result: 'The test fails if a future change drops or reorders the index.' },
            { text: 'Add a comment in the query asking people not to change it', result: 'Comments do not run; the next refactor removes it.' },
          ],
        },
      ],
      explanation: 'Measure the plan before changing infrastructure. "Fast until the data grew" is the signature of a full scan, and the plan names the missing index exactly.',
    }),
    quiz({
      slug: 'quiz-index-cost',
      title: 'What an index costs',
      prompt: 'Which statement about adding an index to a busy `orders` table is true?',
      options: [
        'Every insert, update and delete of orders now also updates the index',
        'Reads get faster and writes are unaffected, so more indexes are always better',
        'The index is rebuilt from scratch once a night, so new rows are missed until then',
        'Indexes only help queries that select every column of the table',
      ],
      answer: 0,
      skills: ['sql-performance'],
      hints: ['The index is a sorted copy. What has to happen to it when a row changes?'],
      explanation: 'An index is maintained on every write, in the same transaction, so it is always current and never free: each one costs space and write time. Add the indexes your queries need (check the plans), and remember that PRIMARY KEY and UNIQUE already created some.',
    }),
    writtenEx({
      slug: 'explain-index-for-query',
      title: 'Explain it: the index that fits the query',
      tier: 'core',
      difficulty: 2,
      skills: ['sql-performance'],
      prompt: 'In 2–3 sentences, explain why `CREATE INDEX ON tasks (owner_id, created_at)` speeds up `WHERE owner_id = ? ORDER BY created_at DESC LIMIT 20`, what EXPLAIN QUERY PLAN shows before and after, and what the index costs.',
      rubric: [
        { id: 'scan-to-search', label: 'Says the plan goes from SCAN tasks (every row) plus a temp B-tree sort to a SEARCH using the index.' },
        { id: 'order', label: 'Says the index holds each owner\'s rows already sorted by created_at, so no sort is needed and LIMIT stops early.' },
        { id: 'cost', label: 'Says every index takes space and slows inserts, updates and deletes, so add the ones queries need.' },
      ],
      solution: 'Without an index SQLite scans every task and sorts the matches in a temporary B-tree. The index keeps rows sorted by owner, then date, so the plan becomes SEARCH tasks USING INDEX and the first 20 rows come straight off it. Each index costs space and slows every insert and update.',
      hints: ['Name the mechanism first, then say what goes wrong without it.'],
      explanation: 'The plan is the evidence: an index you cannot see in EXPLAIN QUERY PLAN is not helping that query.',
    }),
  ],
);
