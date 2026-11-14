// Wave-15 additions to sql-data (agent c05, round 2): one explain-back per core lesson (tier core), schema design
// from a requirements paragraph graded by behavioural probes (A-14), a PR review of a report query (core in
// joins), and the core marks that keep each lesson's two code items when an author-marked item joins the core.
// withWave15(lesson) applies them; the course spec wraps every lesson with it.
import { code, codeEx, writtenEx, reviewEx } from '../_lib.mjs';

/** "In 2–3 sentences, explain …" with a short model answer; core in its lesson. */
const explainBack = ({ slug, title, prompt, rubric, solution, explanation, skills }) =>
  writtenEx({
    slug, title, prompt, solution, explanation, skills,
    rubric: rubric.map(([id, label]) => ({ id, label })),
    difficulty: 2,
    tier: 'core',
    starter: '',
    hints: ['Name the mechanism first, then say what goes wrong without it.'],
  });

/** A DDL exercise graded only by behaviour: the probes insert rows and expect writes to succeed or fail. */
function designEx({ slug, title, prompt, solutionDdl, probes, hints, explanation, skills }) {
  const tests = probes.map(([name, body]) => ({
    name,
    code: `
assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON;');
db.exec(mod.ddl);
const run = (sql, ...params) => db.prepare(sql).run(...params);
const rejects = (label, sql, ...params) => assert.throws(() => run(sql, ...params), undefined, label + ' should be rejected by the schema');
${body}
`,
  }));
  return codeEx({
    slug, title, prompt, difficulty: 2,
    starter: 'export const ddl = `\n  -- your CREATE TABLE statements here\n`;\n',
    solution: 'export const ddl = `\n' + solutionDdl.trimEnd() + '\n`;\n',
    tests, hints, explanation, skills, tier: 'core',
  });
}

// ---------------------------------------------------------------- schema-design (A-14)
const LIBRARY_DDL = `CREATE TABLE members (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE
);
CREATE TABLE books (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  isbn TEXT NOT NULL UNIQUE
);
CREATE TABLE loans (
  id INTEGER PRIMARY KEY,
  member_id INTEGER NOT NULL REFERENCES members(id),
  book_id INTEGER NOT NULL REFERENCES books(id),
  borrowed_on TEXT NOT NULL,
  returned_on TEXT,
  CHECK (returned_on IS NULL OR returned_on >= borrowed_on)
)`;

const TASK_TAGS_DDL = `CREATE TABLE projects (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL
);
CREATE TABLE tasks (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id),
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1))
);
CREATE TABLE tags (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);
CREATE TABLE task_tags (
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id),
  PRIMARY KEY (task_id, tag_id)
)`;

const MEMBER = "run(\"INSERT INTO members (name, email) VALUES ('Ada', 'ada@example.com')\");";
const BOOK = "run(\"INSERT INTO books (title, isbn) VALUES ('Kindred', '978-0807083697')\");";

const schemaDesign = {
  add: [
    designEx({
      slug: 'design-library-loans',
      title: 'Design it: a library lending schema',
      skills: ['schema-design'],
      prompt: code`
        Here is the requirements paragraph from the product owner. Turn it into tables; **you** choose the types, keys and constraints.

        > A small library lends books to its members. Every member has a name and an email address, and two members can never share an email. Every book has a title and an ISBN, and the ISBN is unique. A loan records which member borrowed which book and the day it was borrowed (\`borrowed_on\`, an ISO date such as \`2026-03-02\`). \`returned_on\` stays empty until the book comes back, and a book cannot be returned before the day it was borrowed. Every loan points at a real member and a real book.

        Use these table and column names (the tests write rows through them): \`members(id, name, email)\`, \`books(id, title, isbn)\`, \`loans(id, member_id, book_id, borrowed_on, returned_on)\`. The database assigns the ids. Export the statements as one string named \`ddl\`.

        The tests do not read your column types: they insert valid rows, then try every write the paragraph forbids and expect the database to refuse it.
      `,
      solutionDdl: LIBRARY_DDL,
      probes: [
        ['a member, a book and an open loan can be stored', `${MEMBER}\n${BOOK}\nrun("INSERT INTO loans (member_id, book_id, borrowed_on) VALUES (1, 1, '2026-03-02')");\nconst loan = { ...db.prepare('SELECT id, member_id, book_id, borrowed_on, returned_on FROM loans').get() };\nassert.deepStrictEqual(loan, { id: 1, member_id: 1, book_id: 1, borrowed_on: '2026-03-02', returned_on: null }, 'ids are assigned and returned_on starts empty');`],
        ['members need a name and a unique email', `${MEMBER}\nrejects('a second member with the same email', "INSERT INTO members (name, email) VALUES ('Imposter', 'ada@example.com')");\nrejects('a member without a name', "INSERT INTO members (email) VALUES ('grace@example.com')");\nrejects('a member without an email', "INSERT INTO members (name) VALUES ('Grace')");\nrun("INSERT INTO members (name, email) VALUES ('Grace', 'grace@example.com')");`],
        ['books need a title and a unique ISBN', `${BOOK}\nrejects('a second book with the same ISBN', "INSERT INTO books (title, isbn) VALUES ('Copy', '978-0807083697')");\nrejects('a book without a title', "INSERT INTO books (isbn) VALUES ('978-0446675505')");\nrejects('a book without an ISBN', "INSERT INTO books (title) VALUES ('Parable of the Sower')");`],
        ['a loan points at a real member and a real book, and has a borrow date', `${MEMBER}\n${BOOK}\nrejects('a loan for member 99', "INSERT INTO loans (member_id, book_id, borrowed_on) VALUES (99, 1, '2026-03-02')");\nrejects('a loan for book 99', "INSERT INTO loans (member_id, book_id, borrowed_on) VALUES (1, 99, '2026-03-02')");\nrejects('a loan without a member', "INSERT INTO loans (book_id, borrowed_on) VALUES (1, '2026-03-02')");\nrejects('a loan without a borrow date', "INSERT INTO loans (member_id, book_id) VALUES (1, 1)");`],
        ['a return cannot be before the borrow date; the same day is fine', `${MEMBER}\n${BOOK}\nrejects('returned before it was borrowed', "INSERT INTO loans (member_id, book_id, borrowed_on, returned_on) VALUES (1, 1, '2026-03-02', '2026-03-01')");\nrun("INSERT INTO loans (member_id, book_id, borrowed_on, returned_on) VALUES (1, 1, '2026-03-02', '2026-03-02')");\nrun("INSERT INTO loans (member_id, book_id, borrowed_on) VALUES (1, 1, '2026-03-05')");\nrejects('an update that moves the return before the borrow date', "UPDATE loans SET returned_on = '2026-03-04' WHERE borrowed_on = '2026-03-05'");\nassert.equal(db.prepare('SELECT COUNT(*) AS n FROM loans').get().n, 2);`],
      ],
      hints: [
        'Go sentence by sentence: each "every", "never", "unique", "must point at" and "cannot" is one constraint.',
        'A rule that compares two columns of the same row is a table-level `CHECK (...)`. Remember that an empty `returned_on` (NULL) must pass it.',
        '`CHECK (returned_on IS NULL OR returned_on >= borrowed_on)`: ISO dates compare correctly as text.',
      ],
      explanation: 'Each requirement became one constraint: NOT NULL for "every member has a name", UNIQUE for "never share an email", REFERENCES for "points at a real member", and a table-level CHECK for the rule between two dates. ISO-8601 dates compare correctly as strings, which is why the CHECK can use `>=`. The schema now refuses bad data from every writer: the API, an import script, or someone at a SQL prompt. A design that only names the columns passes the first test and fails the rest; that gap is what these probes measure.',
    }),
    designEx({
      slug: 'design-task-tags',
      title: 'Design it: projects, tasks and tags',
      skills: ['schema-design'],
      prompt: code`
        The requirements:

        > Projects contain tasks, and every task belongs to exactly one project. A task has a title and a \`done\` flag that is false (\`0\`) unless it is set; it holds only \`0\` or \`1\`. Tags are shared by all projects and their names are unique. A task can carry many tags and a tag can be on many tasks, but the same tag is attached to a task at most once. Deleting a task also removes its tag links. A project that still has tasks cannot be deleted.

        Use \`projects(id, name)\`, \`tasks(id, project_id, title, done)\`, \`tags(id, name)\` and a join table \`task_tags(task_id, tag_id)\`. Ids are assigned by the database (except in \`task_tags\`, which only links). Export the statements as \`ddl\`. As before, the tests probe behaviour, not types.
      `,
      solutionDdl: TASK_TAGS_DDL,
      probes: [
        ['a tagged task can be stored and read back through the join table', `run("INSERT INTO projects (name) VALUES ('Launch')");\nrun("INSERT INTO tasks (project_id, title) VALUES (1, 'Write copy')");\nrun("INSERT INTO tags (name) VALUES ('urgent')");\nrun('INSERT INTO task_tags (task_id, tag_id) VALUES (1, 1)');\nconst row = { ...db.prepare('SELECT t.title, t.done, g.name AS tag FROM tasks t JOIN task_tags tt ON tt.task_id = t.id JOIN tags g ON g.id = tt.tag_id').get() };\nassert.deepStrictEqual(row, { title: 'Write copy', done: 0, tag: 'urgent' }, 'done starts as 0');`],
        ['tasks belong to a real project; done is 0 or 1; tasks need a title', `run("INSERT INTO projects (name) VALUES ('Launch')");\nrejects('a task without a project', "INSERT INTO tasks (title) VALUES ('Orphan')");\nrejects('a task in project 99', "INSERT INTO tasks (project_id, title) VALUES (99, 'Lost')");\nrejects('a task without a title', 'INSERT INTO tasks (project_id) VALUES (1)');\nrejects('done = 2', "INSERT INTO tasks (project_id, title, done) VALUES (1, 'Odd', 2)");\nrun("INSERT INTO tasks (project_id, title, done) VALUES (1, 'Shipped', 1)");`],
        ['tag names are unique; a tag is attached to a task at most once', `run("INSERT INTO projects (name) VALUES ('Launch')");\nrun("INSERT INTO tasks (project_id, title) VALUES (1, 'A')");\nrun("INSERT INTO tasks (project_id, title) VALUES (1, 'B')");\nrun("INSERT INTO tags (name) VALUES ('urgent')");\nrun("INSERT INTO tags (name) VALUES ('later')");\nrejects('a second tag named urgent', "INSERT INTO tags (name) VALUES ('urgent')");\nrun('INSERT INTO task_tags (task_id, tag_id) VALUES (1, 1)');\nrun('INSERT INTO task_tags (task_id, tag_id) VALUES (1, 2)');\nrun('INSERT INTO task_tags (task_id, tag_id) VALUES (2, 1)');\nrejects('the same tag twice on task 1', 'INSERT INTO task_tags (task_id, tag_id) VALUES (1, 1)');\nrejects('a link to task 99', 'INSERT INTO task_tags (task_id, tag_id) VALUES (99, 1)');\nrejects('a link to tag 99', 'INSERT INTO task_tags (task_id, tag_id) VALUES (1, 99)');`],
        ['deleting a task removes its links; a project with tasks cannot be deleted', `run("INSERT INTO projects (name) VALUES ('Launch')");\nrun("INSERT INTO projects (name) VALUES ('Empty')");\nrun("INSERT INTO tasks (project_id, title) VALUES (1, 'A')");\nrun("INSERT INTO tasks (project_id, title) VALUES (1, 'B')");\nrun("INSERT INTO tags (name) VALUES ('urgent')");\nrun('INSERT INTO task_tags (task_id, tag_id) VALUES (1, 1)');\nrun('INSERT INTO task_tags (task_id, tag_id) VALUES (2, 1)');\nrun('DELETE FROM tasks WHERE id = 1');\nassert.deepStrictEqual(db.prepare('SELECT task_id FROM task_tags ORDER BY task_id').all().map((r) => r.task_id), [2], "task 1's link went with it");\nrejects('deleting project 1, which still has a task', 'DELETE FROM projects WHERE id = 1');\nrun('DELETE FROM projects WHERE id = 2');\nassert.equal(db.prepare('SELECT COUNT(*) AS n FROM tags').get().n, 1, 'tags are shared and stay');`],
      ],
      hints: [
        'One-to-many puts the foreign key on the "many" side (tasks.project_id). Many-to-many needs its own table.',
        '"At most once" on a pair of columns is a composite PRIMARY KEY or UNIQUE on `(task_id, tag_id)`. "Deleting a task removes its links" is an `ON DELETE` rule on the foreign key that points at tasks.',
        'Leave the projects foreign key without a delete action: with foreign keys on, SQLite then refuses to delete a project that still has tasks.',
      ],
      explanation: 'The paragraph names three entities and two relationships. One-to-many (project → tasks) is a foreign key on the many side; many-to-many (tasks ↔ tags) is a join table whose composite key makes "at most once" impossible to break. The delete rules differ on purpose: links are owned by the task, so they cascade, while a project with tasks must be emptied deliberately, which is the default (NO ACTION) once foreign keys are on. A CHECK keeps `done` a real 0/1 flag. The most common wrong answer puts a `tags` text column on tasks ("urgent,later"), which cannot be joined, indexed or kept unique.',
    }),
  ],
};

// ---------------------------------------------------------------- joins: a PR review of a report query (new format, core)
const joins = {
  core: ['inner-join-basic', 'comments-per-post'],
  add: [
    reviewEx({
      slug: 'review-posts-report',
      title: 'Review a report query change',
      tier: 'core',
      skills: ['sql-joins', 'injection-defense'],
      prompt: 'The "authors by published posts" admin report must list **every** user, including those with no published posts, and the UI added a name search. Review the diff: flag each line that introduces a problem and tag it.',
      before: code`
        const rows = db.prepare(\`
          SELECT u.id, u.name, COUNT(p.id) AS posts
          FROM users u
          LEFT JOIN posts p ON p.user_id = u.id AND p.published = 1
          WHERE u.name LIKE ?
          GROUP BY u.id
          ORDER BY posts DESC, u.id
        \`).all('%' + q + '%');
      `,
      after: code`
        const rows = db.prepare(\`
          SELECT u.id, u.name, COUNT(*) AS posts
          FROM users u
          LEFT JOIN posts p ON p.user_id = u.id
          WHERE p.published = 1
            AND u.name LIKE '%\${q}%'
          GROUP BY u.id
          ORDER BY posts DESC, u.id
        \`).all();
      `,
      issues: [
        { match: 'COUNT(*) AS posts', category: 'bug', note: 'COUNT(*) counts the NULL row a LEFT JOIN produces for a user with no posts, so they show 1 instead of 0. Count a column of the right table: COUNT(p.id).' },
        { match: 'WHERE p.published = 1', category: 'bug', note: 'A WHERE on the right table throws away the NULL rows, so users without published posts disappear: the LEFT JOIN became an inner join. The condition belongs in the ON clause.' },
        { match: "LIKE '%${q}%'", category: 'security', note: 'The search text is pasted into the SQL: injection. Keep the placeholder and add the wildcards to the bound value.' },
      ],
      explanation: 'All three changes still return plausible rows for the author who has posts, which is why tests on the happy path miss them. Reading a join query, check three things: what COUNT counts, whether a WHERE on the optional side cancels the outer join, and whether every value is bound.',
    }),
  ],
};

// ---------------------------------------------------------------- explain-backs (one per core lesson)
const explain = {
  'select-basics': explainBack({
    slug: 'explain-order-by',
    title: 'Explain it: ORDER BY for every list',
    skills: ['pagination'],
    prompt: 'In 2–3 sentences, explain why a query behind a paginated list endpoint needs ORDER BY with a unique tie-breaker, even when the rows already "come back in id order" today.',
    rubric: [
      ['no-order', 'Says SQL guarantees no row order without ORDER BY; today\'s order is an accident of storage and the query plan.'],
      ['pages', 'Says an order that changes between page requests shows some rows twice and skips others.'],
      ['tie-breaker', 'Says sorting on a non-unique column needs a unique tie-breaker such as id.'],
    ],
    solution: 'Without ORDER BY the database may return rows in any order; the order you see today is an accident of storage and plan. With LIMIT and OFFSET, an order that shifts between requests shows some rows twice and skips others. Sorting on a non-unique column also needs a unique tie-breaker, such as id.',
    explanation: 'The tests in this course run with SQLite\'s `reverse_unordered_selects` on, which is exactly the "another plan" that breaks a query without ORDER BY.',
  }),
  'filtering-and-functions': explainBack({
    slug: 'explain-null-logic',
    title: 'Explain it: NULL is unknown',
    skills: ['sql-aggregation'],
    prompt: 'In 2–3 sentences, explain why `WHERE age = NULL` returns no rows, and why `COUNT(age)` can be smaller than `COUNT(*)` in a report.',
    rubric: [
      ['unknown', 'Says NULL means unknown, so a comparison with it is NULL (never true), and WHERE keeps only rows where the condition is true.'],
      ['is-null', 'Names `IS NULL` / `IS NOT NULL` as the test for a missing value.'],
      ['count', 'Says COUNT(column) skips NULLs while COUNT(*) counts rows, so a report can silently drop rows.'],
    ],
    solution: 'NULL means unknown, so age = NULL is itself unknown, never true, and WHERE keeps only rows where the condition is true; the test is IS NULL. COUNT(*) counts rows while COUNT(age) counts known ages, so a report that mixes them silently drops the people whose age is missing.',
    explanation: 'Three-valued logic is the source of most "the numbers do not add up" report bugs: write IS NULL explicitly, and choose COUNT(*) or COUNT(column) on purpose.',
  }),
  grouping: explainBack({
    slug: 'explain-where-having',
    title: 'Explain it: WHERE or HAVING',
    skills: ['sql-aggregation'],
    prompt: 'In 2–3 sentences, explain the difference between WHERE and HAVING in a GROUP BY query, using "customers who spent over 100 on shipped orders" as the example.',
    rubric: [
      ['before-after', 'Says WHERE filters rows before grouping and HAVING filters groups after the aggregates are computed.'],
      ['example', 'Puts `status = \'shipped\'` in WHERE and `SUM(total) > 100` in HAVING.'],
      ['wrong-totals', 'Says the row filter in the wrong place changes (or breaks) the totals the report shows.'],
    ],
    solution: 'WHERE drops rows before they are grouped, and HAVING drops whole groups after SUM and COUNT are computed. So status = \'shipped\' goes in WHERE, keeping cancelled orders out of each sum, and SUM(total) > 100 goes in HAVING. Swapped, the query fails or reports totals that include cancelled orders.',
    explanation: 'Read a GROUP BY query in execution order: FROM, WHERE, GROUP BY, aggregates, HAVING, SELECT, ORDER BY. Each filter belongs to the step whose data it needs.',
  }),
  joins: explainBack({
    slug: 'explain-left-join-count',
    title: 'Explain it: counts that keep zero',
    skills: ['sql-joins'],
    prompt: 'In 2–3 sentences, explain why a "posts per user" report that must include users with zero posts uses LEFT JOIN with COUNT(p.id), and what a WHERE on the posts table does to it.',
    rubric: [
      ['left-keeps', 'Says LEFT JOIN keeps users without a match (post columns NULL), while INNER JOIN drops them.'],
      ['count-col', 'Says COUNT(p.id) counts 0 for those users, where COUNT(*) would count 1.'],
      ['where-trap', 'Says a WHERE on a posts column removes the NULL rows again, so that condition belongs in ON.'],
    ],
    solution: 'INNER JOIN drops users with no posts; LEFT JOIN keeps them with NULL post columns, and COUNT(p.id) counts those NULLs as 0 where COUNT(*) would say 1. A WHERE on a posts column, such as p.published = 1, throws the NULL rows away again, so that condition belongs in the ON clause.',
    explanation: '"Users with zero orders vanished from the report" is nearly always one of these two mistakes.',
  }),
  'insert-update-delete': explainBack({
    slug: 'explain-scoped-update',
    title: 'Explain it: scoped writes',
    skills: ['authorization'],
    prompt: 'In 2–3 sentences, explain why the UPDATE behind `PATCH /tasks/:id` has `WHERE id = ? AND owner_id = ?`, and how the handler uses the number of changed rows.',
    rubric: [
      ['where', 'Says without WHERE every row changes, and without the owner condition any user can change anyone\'s task.'],
      ['changes', 'Says zero changed rows (or no RETURNING row) means missing or not yours, answered with 404.'],
    ],
    solution: 'Without WHERE an UPDATE changes every row, and without owner_id = ? any logged-in user can edit anyone\'s task by guessing ids. Both values are bound as placeholders. After the run, changes === 0 (or no RETURNING row) means the task is missing or not yours, so the handler answers 404.',
    explanation: 'Scoping the write itself, instead of checking ownership in a separate SELECT first, also removes the race between the check and the write.',
  }),
  'schema-design': explainBack({
    slug: 'explain-schema-from-requirements',
    title: 'Explain it: from requirements to tables',
    skills: ['schema-design'],
    prompt: 'In 2–3 sentences, explain how you turn "a project has many tasks, and a task can have many tags" into tables, and why the rules belong in the schema rather than only in the API code.',
    rubric: [
      ['fk-many-side', 'Puts the foreign key on the many side: tasks.project_id references projects.'],
      ['join-table', 'Uses a task_tags join table keyed by (task_id, tag_id) for the many-to-many.'],
      ['why-schema', 'Says constraints hold for every writer (scripts, other services, races) and schema mistakes are the most expensive to fix later.'],
    ],
    solution: 'One table per entity; tasks gets project_id REFERENCES projects, because the foreign key lives on the many side. Tags need a task_tags join table keyed by (task_id, tag_id). Constraints in the schema hold for every writer, races and scripts included, and a wrong schema is the costliest thing to change later.',
    explanation: 'Reading requirements for nouns (tables), "has many" (foreign keys or join tables) and "must, never, unique" (constraints) is most of schema design.',
  }),
  'constraints-and-integrity': explainBack({
    slug: 'explain-unique-race',
    title: 'Explain it: why the constraint, not the check',
    skills: ['schema-design'],
    prompt: 'In 2–3 sentences, explain why `users.email` needs a UNIQUE constraint even though the signup handler first runs `SELECT ... WHERE email = ?`, and what the handler does when the constraint fires.',
    rubric: [
      ['race', 'Says two concurrent signups can both pass the SELECT before either inserts; only the constraint is checked atomically with the write.'],
      ['map-409', 'Says the handler catches the constraint error and answers 409 Conflict.'],
    ],
    solution: 'Two signups with the same email can both run the SELECT, both see no row and both insert: the check and the write are separate steps. A UNIQUE constraint is enforced inside the insert itself, so the second one fails, and the handler turns that constraint error into a 409 Conflict.',
    explanation: 'Application checks give friendly messages; constraints give guarantees. Keep both, and treat the constraint error as the source of truth.',
  }),
  'query-building-js': explainBack({
    slug: 'explain-sort-allowlist',
    title: 'Explain it: values bind, identifiers do not',
    skills: ['injection-defense'],
    prompt: 'In 2–3 sentences, explain why `?sort=` cannot simply be bound as a placeholder the way `?status=` is, and what the query builder does instead.',
    rubric: [
      ['values-vs-identifiers', 'Says placeholders bind values only; a column name or ASC/DESC is part of the SQL text.'],
      ['allowlist', 'Says the sort key is looked up in a fixed allowlist (with a default), never pasted from input.'],
      ['why', 'Says sort and other identifier parameters are where injection still gets in.'],
    ],
    solution: 'A placeholder binds a value, but a column name or ASC/DESC is part of the SQL text, and ORDER BY ? would sort by a constant. So the builder looks the sort key up in a fixed allowlist (title, -created → created_at DESC) and falls back to a default; sort parameters are where injection still gets in.',
    explanation: 'Two tools for two jobs: placeholders for data, allowlists for structure. Every query builder and ORM draws the same line.',
  }),
};

// ---------------------------------------------------------------- systems-view: at most 8 exercises (BATCH2 step 5)
// The index items moved into the indexes-and-plans lesson (which owns them now); the rest of the cut duplicated
// other lessons or later courses. The eight kept: pagination cost and keyset paging, a transaction, replica routing,
// and the written review.
const systemsView = {
  keep: ['quiz-offset-cost', 'quiz-replica-lag', 'output-keyset-vs-offset', 'keyset-page', 'next-cursor', 'record-order-tx', 'route-read', 'review-reporting-at-scale'],
};

/** Applies the wave-15 marks and additions to one sql-data lesson. */
export function withWave15(lesson) {
  const plan = { 'schema-design': schemaDesign, joins, 'systems-view': systemsView }[lesson.id] ?? {};
  const core = new Set(plan.core ?? []);
  for (const slug of [...core, ...(plan.keep ?? [])]) if (!lesson.exercises.some((ex) => ex.id === slug)) throw new Error(`sql-data wave15: no ${lesson.id}/${slug}`);
  // A kept exercise that reviewed a cut one loses its reviewOf (it would point at nothing).
  const kept = plan.keep
    ? lesson.exercises.filter((ex) => plan.keep.includes(ex.id)).map((ex) => {
      if (!ex.reviewOf || plan.keep.some((slug) => String(ex.reviewOf).endsWith(`/${lesson.id}/${slug}`))) return ex;
      const { reviewOf, ...rest } = ex;
      return rest;
    })
    : lesson.exercises;
  const exercises = kept.map((ex) => (core.has(ex.id) ? { ...ex, tier: 'core' } : ex));
  const add = [...(plan.add ?? []), ...(explain[lesson.id] ? [explain[lesson.id]] : [])];
  const ids = new Set(exercises.map((ex) => ex.id));
  for (const ex of add) if (ids.has(ex.id)) throw new Error(`sql-data wave15: duplicate slug ${lesson.id}/${ex.id}`);
  return { ...lesson, exercises: [...exercises, ...add] };
}
