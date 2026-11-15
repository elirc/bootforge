import { lesson, quiz, variants } from '../_lib.mjs';
import { ddlEx } from './_sql.mjs';

export default lesson(
  'schema-integrity',
  'Normalization & Defensive Constraints',
  `
## Make illegal states unrepresentable

Schema design is API design for your data. Two forces shape it: **normalization** — every fact stored once — and **constraints** — the database refusing states your application considers impossible.

Normalization in one example: storing \`course_title\` on every enrollment row repeats the title hundreds of times. Rename the course and you must update them all (an *update anomaly*); miss one and the data disagrees with itself. The cure is a junction table holding only the relationship:

\`\`\`sql
CREATE TABLE enrollments (
  student_id INTEGER NOT NULL REFERENCES students(id),
  course_id  INTEGER NOT NULL REFERENCES courses(id),
  PRIMARY KEY (student_id, course_id)
);
\`\`\`

Line by line: two foreign keys anchor the relationship to its endpoints; \`NOT NULL\` forbids half-attached rows; and the **composite primary key** makes the pair itself the identity — the same student cannot enroll in the same course twice, enforced by the engine, not by hopeful application code.

Beyond keys, \`CHECK\` encodes row-level business rules — \`CHECK (price_cents > 0)\`, or **cross-column** rules like \`CHECK (ends_at > starts_at)\` — and \`ON DELETE\` clauses decide what happens to children when a parent dies: \`CASCADE\` (take them along), \`SET NULL\` (orphan them gracefully), or the default (refuse the delete).

### Common mistakes

- Enforcing uniqueness or ranges only in application code. Every future script, admin console, and migration bypasses it; a constraint cannot be bypassed.
- A junction table with its own \`id\` but **no** UNIQUE on the pair — duplicate relationships creep in.
- Choosing CASCADE by reflex. "Delete user → delete 4,000 records" must be a decision, not a default.
`,
  [
    quiz({
      slug: 'quiz-update-anomaly',
      prompt:
        'An `orders` table stores `customer_email` on every order. The customer changes their email. What is the normalization problem called, and what is the fix?',
      options: [
        "An update anomaly: one fact lives in many rows that can diverge; store the email once in `customers` and reference it",
        'A deadlock — two rows cannot be updated at once',
        'There is no problem; duplicating data is always faster',
        'A race condition: two concurrent UPDATEs on the same email interleave, which is fixed by retrying the UPDATE in a loop',
      ],
      answer: 0,
      skills: ['schema-design'],
      explanation:
        'When one real-world fact (this customer\'s email) is written in N places, an update must find all N — and the first missed row makes the database disagree with itself. Normalization stores the fact once and joins to it. Deliberate denormalization for read speed exists, but it is a trade-off you opt into with extra machinery to keep copies synced.',
    }),
    quiz({
      slug: 'quiz-junction-table',
      prompt: 'Students take many courses; courses have many students. How is a many-to-many relationship modeled in SQL?',
      options: [
        'A junction table of (student_id, course_id) rows, each foreign-keyed to its side, with the pair unique',
        'A `course_ids` TEXT column on students holding a comma-separated list of all the course ids each student takes',
        'Repeating columns: course1, course2, course3 on the students table',
        'Two LEFT JOINs with no extra table',
      ],
      answer: 0,
      skills: ['schema-design'],
      explanation:
        'SQL has no array-valued relationship — the junction table *is* the many-to-many, one row per edge. The comma-list and repeated-column designs both break querying ("who takes SQL?") and integrity (no FK can point inside a string). Joins then reassemble either direction of the relationship on demand.',
    }),
    quiz({
      slug: 'quiz-db-vs-app-validation',
      prompt: 'Your Express handler already validates `price > 0`. Why still declare `CHECK (price_cents > 0)` in the schema?',
      options: [
        'The handler is one door among many — other services, migrations, admin consoles, and bugs write to the same table; the constraint guards the data itself, unconditionally',
        'CHECK makes SELECTs faster',
        'Because JavaScript cannot compare numbers reliably',
        'No reason — it is pure duplication',
      ],
      answer: 0,
      skills: ['schema-design', 'data-integrity'],
      explanation:
        'Application validation produces good error messages; database constraints produce guarantees. Only the constraint holds across every code path that will ever exist, including the 2 a.m. data-fix script. Use both layers: validate early for UX, constrain at the bottom for truth.',
    }),
    quiz({
      slug: 'quiz-on-delete-choice',
      prompt:
        'For `comments.post_id REFERENCES posts(id)` and `tasks.assignee_id REFERENCES users(id)`, which ON DELETE choices usually fit?',
      options: [
        'Comments: CASCADE (a comment means nothing without its post); assignee: SET NULL (the task outlives the departed user)',
        'Both CASCADE — children should always die with parents',
        'Both SET NULL — deleting data is always wrong',
        'Both the default RESTRICT, so that no post and no user that other rows still reference can ever be deleted from the database',
      ],
      answer: 0,
      skills: ['schema-design', 'data-integrity'],
      explanation:
        'The clause encodes ownership semantics: comments are *part of* their post, so they follow it; a task merely *points at* a user and should survive as unassigned work (which also requires the column to be nullable). The default refusal is itself a valid choice for relationships where deletion should be an explicit, handled event.',
    }),
    ...variants(
      [
        {
          slug: 'junction-enrollments',
          title: 'Build the junction table',
          task: 'Export `ddl` creating three tables: `students` (`id INTEGER PRIMARY KEY`, `name TEXT NOT NULL`), `courses` (`id INTEGER PRIMARY KEY`, `title TEXT NOT NULL`), and `enrollments` with `student_id` and `course_id` — both `NOT NULL`, each `REFERENCES` its table — and `PRIMARY KEY (student_id, course_id)` so the same pair cannot enroll twice.',
          ddl: 'CREATE TABLE students (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL\n);\nCREATE TABLE courses (\n  id INTEGER PRIMARY KEY,\n  title TEXT NOT NULL\n);\nCREATE TABLE enrollments (\n  student_id INTEGER NOT NULL REFERENCES students(id),\n  course_id INTEGER NOT NULL REFERENCES courses(id),\n  PRIMARY KEY (student_id, course_id)\n);',
          probes: [
            {
              name: 'valid enrollments insert; the same pair twice throws',
              code: `
db.prepare("INSERT INTO students (id, name) VALUES (1, 'Ada')").run();
db.prepare("INSERT INTO courses (id, title) VALUES (1, 'SQL'), (2, 'JS')").run();
db.prepare('INSERT INTO enrollments (student_id, course_id) VALUES (1, 1)').run();
db.prepare('INSERT INTO enrollments (student_id, course_id) VALUES (1, 2)').run();
assert.throws(() => db.prepare('INSERT INTO enrollments (student_id, course_id) VALUES (1, 1)').run(), /UNIQUE/, 'the composite primary key must reject a duplicate (student, course) pair');
`,
            },
            {
              name: 'enrolling a nonexistent student throws a FOREIGN KEY error',
              code: `
db.prepare("INSERT INTO students (id, name) VALUES (1, 'Ada')").run();
db.prepare("INSERT INTO courses (id, title) VALUES (1, 'SQL')").run();
assert.throws(() => db.prepare('INSERT INTO enrollments (student_id, course_id) VALUES (99, 1)').run(), /FOREIGN KEY/, 'student_id must reference students(id)');
`,
            },
          ],
          hint: 'The composite PRIMARY KEY (student_id, course_id) is declared as its own line inside the table, after the columns.',
          nudge: "A many-to-many link is its own table holding one foreign key to each side.",
          why: 'The pair-as-primary-key does double duty: it is the row\'s identity and a uniqueness guarantee, so "enrolled twice" is not a bug to debug but a state that cannot be stored. The FKs anchor each end — an enrollment of student 99 dies at the engine, not in a support ticket.',
        },
        {
          slug: 'check-price-qty',
          title: 'Range checks',
          task: 'Export `ddl` creating `products` with `id INTEGER PRIMARY KEY`, `name TEXT NOT NULL`, `price_cents INTEGER NOT NULL CHECK (price_cents > 0)` (strictly positive), and `qty INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0)`.',
          ddl: 'CREATE TABLE products (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL,\n  price_cents INTEGER NOT NULL CHECK (price_cents > 0),\n  qty INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0)\n);',
          probes: [
            {
              name: 'a zero or negative price throws a CHECK error',
              code: `
assert.throws(() => db.prepare("INSERT INTO products (name, price_cents) VALUES ('Pen', 0)").run(), /CHECK/, 'price must be strictly positive');
assert.throws(() => db.prepare("INSERT INTO products (name, price_cents) VALUES ('Pen', -99)").run(), /CHECK/);
`,
            },
            {
              name: 'omitting qty applies the DEFAULT 0',
              code: `
db.prepare("INSERT INTO products (name, price_cents) VALUES ('Pen', 99)").run();
const row = { ...db.prepare('SELECT name, price_cents, qty FROM products').get() };
assert.deepStrictEqual(row, { name: 'Pen', price_cents: 99, qty: 0 });
`,
            },
            {
              name: 'UPDATE into a negative qty throws too',
              code: `
db.prepare("INSERT INTO products (name, price_cents, qty) VALUES ('Pen', 99, 5)").run();
assert.throws(() => db.prepare('UPDATE products SET qty = -1 WHERE name = ?').run('Pen'), /CHECK/, 'CHECK constraints guard UPDATE as well as INSERT');
`,
            },
          ],
          hint: 'CHECK and DEFAULT sit inline on the column: qty INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0).',
          nudge: "Column rules sit right after the column type: NOT NULL, DEFAULT and CHECK can all be chained.",
          why: 'The two checks encode different rules — a free product is a pricing bug (> 0) while an empty shelf is normal (>= 0) — and DEFAULT 0 makes the common case ergonomic. The UPDATE probe matters: constraints guard the table state through every write path, forever.',
        },
        {
          slug: 'cross-column-check',
          title: 'Cross-column CHECK',
          task: 'Export `ddl` creating `events` with `id INTEGER PRIMARY KEY`, `title TEXT NOT NULL`, `starts_at TEXT NOT NULL`, `ends_at TEXT NOT NULL`, and a **table-level** `CHECK (ends_at > starts_at)` — an event must end strictly after it starts.',
          ddl: 'CREATE TABLE events (\n  id INTEGER PRIMARY KEY,\n  title TEXT NOT NULL,\n  starts_at TEXT NOT NULL,\n  ends_at TEXT NOT NULL,\n  CHECK (ends_at > starts_at)\n);',
          probes: [
            {
              name: 'a well-ordered event inserts fine',
              code: `
db.prepare("INSERT INTO events (title, starts_at, ends_at) VALUES ('Standup', '2024-05-01T09:00', '2024-05-01T09:15')").run();
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM events').get().n, 1);
`,
            },
            {
              name: 'ending before starting throws a CHECK error',
              code: `
assert.throws(() => db.prepare("INSERT INTO events (title, starts_at, ends_at) VALUES ('Bad', '2024-05-01T10:00', '2024-05-01T09:00')").run(), /CHECK/);
`,
            },
            {
              name: 'zero-duration events are rejected too (strictly after)',
              code: `
assert.throws(() => db.prepare("INSERT INTO events (title, starts_at, ends_at) VALUES ('Instant', '2024-05-01T09:00', '2024-05-01T09:00')").run(), /CHECK/, 'ends_at must be strictly greater than starts_at');
`,
            },
          ],
          hint: 'A CHECK that mentions two columns must be declared at table level — its own entry after the column list.',
          nudge: "A rule that compares two columns cannot belong to either column, so it goes at the table level.",
          why: 'Column CHECKs see one column; relationships between columns need a table-level CHECK, written after the columns like the composite PK was. ISO-8601 strings compare correctly as text, so ends_at > starts_at is a real chronological rule. The strict > also rejects zero-duration events — boundaries are where constraint bugs live.',
        },
        {
          slug: 'composite-unique-reviews',
          title: 'One review per customer per product',
          task: 'Export `ddl` creating `reviews` with `id INTEGER PRIMARY KEY`, `user_id INTEGER NOT NULL`, `product_id INTEGER NOT NULL`, `rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5)`, and `UNIQUE (user_id, product_id)` — a surrogate id **plus** a composite uniqueness rule.',
          ddl: 'CREATE TABLE reviews (\n  id INTEGER PRIMARY KEY,\n  user_id INTEGER NOT NULL,\n  product_id INTEGER NOT NULL,\n  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),\n  UNIQUE (user_id, product_id)\n);',
          probes: [
            {
              name: 'same user reviewing the same product twice throws',
              code: `
db.prepare('INSERT INTO reviews (user_id, product_id, rating) VALUES (1, 10, 5)').run();
assert.throws(() => db.prepare('INSERT INTO reviews (user_id, product_id, rating) VALUES (1, 10, 3)').run(), /UNIQUE/, 'the (user_id, product_id) pair must be unique');
`,
            },
            {
              name: 'same user, different product — and vice versa — both insert fine',
              code: `
db.prepare('INSERT INTO reviews (user_id, product_id, rating) VALUES (1, 10, 5)').run();
db.prepare('INSERT INTO reviews (user_id, product_id, rating) VALUES (1, 11, 4)').run();
db.prepare('INSERT INTO reviews (user_id, product_id, rating) VALUES (2, 10, 2)').run();
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM reviews').get().n, 3);
`,
            },
            {
              name: 'ratings outside 1–5 throw a CHECK error',
              code: `
assert.throws(() => db.prepare('INSERT INTO reviews (user_id, product_id, rating) VALUES (1, 10, 6)').run(), /CHECK/);
assert.throws(() => db.prepare('INSERT INTO reviews (user_id, product_id, rating) VALUES (1, 10, 0)').run(), /CHECK/);
`,
            },
          ],
          hint: 'Unlike enrollments, this table keeps a surrogate id — the pair rule becomes UNIQUE (user_id, product_id) instead of the primary key.',
          nudge: "Keep the id as the primary key and add a separate uniqueness rule over the pair of columns.",
          why: 'When a table wants a convenient single-column id (for URLs, foreign keys from elsewhere) the business rule moves from composite PK to composite UNIQUE — same enforcement, different identity. BETWEEN makes the rating range self-documenting. The anti-pattern this kills: an id-only reviews table where one angry user files 400 one-star reviews.',
        },
      ],
      (p) =>
        ddlEx({
          slug: p.slug,
          title: p.title,
          prompt: p.task,
          solutionDdl: p.ddl,
          probes: p.probes,
          difficulty: 2,
          hints: [p.nudge, p.hint].filter(Boolean),
          explanation: p.why,
          skills: ['schema-design', 'data-integrity'],
        })
    ),
    ddlEx({
      slug: 'challenge-tasks-lifecycle',
      title: 'Challenge: ownership semantics in DDL',
      prompt:
        'Export `ddl` creating a small project tracker:\n\n- `users` (`id INTEGER PRIMARY KEY`, `name TEXT NOT NULL`)\n- `projects` (`id INTEGER PRIMARY KEY`, `name TEXT NOT NULL`)\n- `tasks` (`id INTEGER PRIMARY KEY`, `title TEXT NOT NULL`, `project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE`, `assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL`)\n\nA task is *part of* its project (dies with it) but merely *assigned to* a user (survives them, unassigned). Note `assignee_id` must be nullable for SET NULL to work.',
      solutionDdl:
        'CREATE TABLE users (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL\n);\nCREATE TABLE projects (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL\n);\nCREATE TABLE tasks (\n  id INTEGER PRIMARY KEY,\n  title TEXT NOT NULL,\n  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,\n  assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL\n);',
      probes: [
        {
          name: 'deleting a user unassigns their tasks but keeps them',
          code: `
db.prepare("INSERT INTO users (id, name) VALUES (1, 'Ada')").run();
db.prepare("INSERT INTO projects (id, name) VALUES (1, 'Apollo')").run();
db.prepare("INSERT INTO tasks (id, title, project_id, assignee_id) VALUES (1, 'Design schema', 1, 1)").run();
db.prepare('DELETE FROM users WHERE id = 1').run();
const task = { ...db.prepare('SELECT id, title, project_id, assignee_id FROM tasks').get() };
assert.deepStrictEqual(task, { id: 1, title: 'Design schema', project_id: 1, assignee_id: null }, 'the task must survive with assignee_id set to NULL');
`,
        },
        {
          name: 'deleting a project cascades to its tasks',
          code: `
db.prepare("INSERT INTO projects (id, name) VALUES (1, 'Apollo')").run();
db.prepare("INSERT INTO tasks (id, title, project_id) VALUES (1, 'Design schema', 1), (2, 'Write tests', 1)").run();
db.prepare('DELETE FROM projects WHERE id = 1').run();
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, 0, 'tasks must die with their project');
`,
        },
        {
          name: 'a task with an unknown project is rejected',
          code: `
assert.throws(() => db.prepare("INSERT INTO tasks (title, project_id) VALUES ('Orphan', 99)").run(), /FOREIGN KEY/);
`,
        },
      ],
      difficulty: 3,
      hints: [
        'Two foreign keys on tasks, each with a different ON DELETE clause.',
        'project_id is NOT NULL (a task cannot float free); assignee_id has no NOT NULL — SET NULL needs somewhere to put the NULL.',
        'ON DELETE CASCADE / ON DELETE SET NULL go right after the REFERENCES clause.',
      ],
      explanation:
        'The two FK clauses encode two different kinds of belonging in the schema itself: composition (task ⊂ project → CASCADE) versus association (task → user → SET NULL). The nullability asymmetry follows from the semantics — project_id NOT NULL because composition is mandatory, assignee_id nullable because SET NULL must have a legal landing spot. Schemas that state these decisions out loud never rely on every future developer remembering them.',
      skills: ['schema-design', 'data-integrity'],
    }),
    ddlEx({
      slug: 'library-restrict-vs-cascade',
      reviewOf: 'sql-advanced/schema-integrity/schema-integrity/challenge-tasks-lifecycle',
      title: 'Refuse or follow: a library schema',
      prompt:
        'Export `ddl` for a lending library:\n\n- `authors` (`id INTEGER PRIMARY KEY`, `name TEXT NOT NULL`)\n- `books` (`id INTEGER PRIMARY KEY`, `title TEXT NOT NULL`, `author_id INTEGER NOT NULL REFERENCES authors(id) ON DELETE RESTRICT`)\n- `loans` (`id INTEGER PRIMARY KEY`, `book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE`, `borrower TEXT NOT NULL`)\n\nDeleting an author who still has books must be **refused**, because otherwise catalogue records would disappear without anyone deciding to remove them. Withdrawing a book removes its loan history with it.',
      solutionDdl:
        'CREATE TABLE authors (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL\n);\nCREATE TABLE books (\n  id INTEGER PRIMARY KEY,\n  title TEXT NOT NULL,\n  author_id INTEGER NOT NULL REFERENCES authors(id) ON DELETE RESTRICT\n);\nCREATE TABLE loans (\n  id INTEGER PRIMARY KEY,\n  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,\n  borrower TEXT NOT NULL\n);',
      probes: [
        {
          name: 'deleting an author who still has books throws and keeps everything',
          code: `
db.prepare("INSERT INTO authors (id, name) VALUES (1, 'Knuth')").run();
db.prepare("INSERT INTO books (id, title, author_id) VALUES (1, 'TAOCP', 1)").run();
assert.throws(() => db.prepare('DELETE FROM authors WHERE id = 1').run(), /FOREIGN KEY/, 'an author with books must not be deletable');
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM authors').get().n, 1);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM books').get().n, 1);
`,
        },
        {
          name: 'an author with no books can be deleted',
          code: `
db.prepare("INSERT INTO authors (id, name) VALUES (1, 'Knuth'), (2, 'Hopper')").run();
db.prepare("INSERT INTO books (id, title, author_id) VALUES (1, 'TAOCP', 1)").run();
db.prepare('DELETE FROM authors WHERE id = 2').run();
assert.deepStrictEqual(db.prepare('SELECT name FROM authors').all().map((r) => r.name), ['Knuth']);
`,
        },
        {
          name: 'deleting a book cascades to its loans only',
          code: `
db.prepare("INSERT INTO authors (id, name) VALUES (1, 'Knuth')").run();
db.prepare("INSERT INTO books (id, title, author_id) VALUES (1, 'TAOCP', 1), (2, 'Concrete Mathematics', 1)").run();
db.prepare("INSERT INTO loans (book_id, borrower) VALUES (1, 'Ada'), (1, 'Grace'), (2, 'Linus')").run();
db.prepare('DELETE FROM books WHERE id = 1').run();
assert.deepStrictEqual(db.prepare('SELECT borrower FROM loans').all().map((r) => r.borrower), ['Linus'], "only book 1's loans should disappear");
`,
        },
        {
          name: 'books need an author and loans need a real book',
          code: `
assert.throws(() => db.prepare("INSERT INTO books (title, author_id) VALUES ('Nobody', NULL)").run(), /NOT NULL/, 'author_id is required');
assert.throws(() => db.prepare("INSERT INTO loans (book_id, borrower) VALUES (99, 'Ada')").run(), /FOREIGN KEY/);
`,
        },
      ],
      difficulty: 2,
      hints: [
        'Each foreign key gets its own ON DELETE clause right after REFERENCES.',
        'RESTRICT refuses the parent delete while children exist; CASCADE deletes the children along with the parent.',
      ],
      explanation:
        'Books belong to the catalogue, not to their author, so deleting an author must not quietly remove books. RESTRICT makes the delete fail until someone decides what happens to them. Loans mean nothing without their book, so CASCADE removes them together. This is the same ownership question as the project tracker, but here one relationship answers it by refusing the delete instead of nulling the reference.',
      skills: ['schema-design', 'data-integrity'],
    }),
  ]
);
