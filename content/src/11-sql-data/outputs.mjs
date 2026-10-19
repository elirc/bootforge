// Predict-the-output exercises for sql-data. Each snippet is self-contained and runs
// REAL SQLite through node:sqlite in an in-memory database (snippets cannot import
// local helper files). The first line only hides Node's "SQLite is experimental"
// notice, which would otherwise be printed to stderr.
import { outputEx, code } from '../_lib.mjs';

const OPEN = code`
  process.removeAllListeners('warning'); // hide node:sqlite's experimental notice
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
`;

export const outputOrderLimit = outputEx({
  slug: 'output-order-limit',
  title: 'WHERE, ORDER BY, LIMIT on real rows',
  prompt: 'This snippet runs real SQLite in memory. Read it and predict exactly what it prints.',
  code:
    OPEN +
    '\n' +
    code`
      db.exec("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, age INTEGER)");
      db.exec("INSERT INTO users (name, age) VALUES ('Ada', 36), ('Grace', 45), ('Linus', 29), ('Barbara', NULL), ('Alan', 41)");

      const rows = db.prepare("SELECT name, age FROM users WHERE age > ? ORDER BY age DESC LIMIT 2").all(30);
      for (const r of rows) console.log(r.name + ' ' + r.age);
      console.log(rows.length);
    `,
  hints: ['NULL > 30 is not true, so Barbara never passes the WHERE.', 'Sort the survivors oldest first, then keep two.'],
  explanation:
    'WHERE keeps Ada (36), Grace (45) and Alan (41). Linus is too young, and Barbara\'s NULL age makes `age > 30` unknown, so she is dropped too. ORDER BY age DESC gives Grace, Alan, Ada, and LIMIT 2 keeps the first two. SQL applies the clauses in that order: filter, then sort, then cut.',
});

export const outputNullAggregates = outputEx({
  slug: 'output-null-aggregates',
  title: 'How aggregates treat NULL',
  prompt: 'This snippet runs real SQLite in memory. Read it and predict exactly what it prints.',
  code:
    OPEN +
    '\n' +
    code`
      db.exec("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, age INTEGER)");
      db.exec("INSERT INTO users (name, age) VALUES ('Ada', 30), ('Grace', 50), ('Barbara', NULL), ('Linus', NULL)");

      const a = db.prepare("SELECT COUNT(*) AS n, COUNT(age) AS with_age, AVG(age) AS avg_age FROM users").get();
      console.log(a.n, a.with_age, a.avg_age);
      const b = db.prepare("SELECT COUNT(*) AS n FROM users WHERE age = NULL").get();
      const c = db.prepare("SELECT COUNT(*) AS n FROM users WHERE age IS NULL").get();
      console.log(b.n, c.n);
    `,
  skills: ['sql-aggregation'],
  hints: ['COUNT(column) and AVG skip NULLs; COUNT(*) counts rows.', '`= NULL` is never true.'],
  explanation:
    'COUNT(*) counts all 4 rows, COUNT(age) counts only the 2 non-NULL ages, and AVG averages just those two values: (30 + 50) / 2 = 40. In the second query, `age = NULL` evaluates to NULL (unknown) for every row, so nothing matches. `IS NULL` is the comparison that actually finds the 2 missing ages.',
});

export const outputGroupHaving = outputEx({
  slug: 'output-group-having',
  title: 'GROUP BY with HAVING',
  prompt: 'This snippet runs real SQLite in memory. Read it and predict exactly what it prints.',
  difficulty: 2,
  code:
    OPEN +
    '\n' +
    code`
      db.exec("CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT, status TEXT, total INTEGER)");
      db.exec("INSERT INTO orders (customer, status, total) VALUES ('ada', 'shipped', 50), ('grace', 'pending', 20), ('ada', 'shipped', 130), ('linus', 'cancelled', 3), ('grace', 'shipped', 90), ('linus', 'shipped', 1)");

      const rows = db.prepare(
        "SELECT customer, COUNT(*) AS n, SUM(total) AS spent FROM orders " +
        "WHERE status <> 'cancelled' GROUP BY customer HAVING SUM(total) >= 100 ORDER BY spent DESC"
      ).all();
      for (const r of rows) console.log(r.customer, r.n, r.spent);
    `,
  skills: ['sql-aggregation'],
  hints: ['WHERE removes the cancelled order before any grouping happens.', 'HAVING then filters whole groups by their sum.'],
  explanation:
    'WHERE drops Linus\'s cancelled order first, leaving him one order worth 1. Grouping gives ada (2 orders, 180), grace (2 orders, 110) and linus (1 order, 1). HAVING keeps groups whose sum is at least 100, and ORDER BY spent DESC lists ada before grace. WHERE filters rows before grouping; HAVING filters groups after aggregation.',
});

export const outputLeftJoinCount = outputEx({
  slug: 'output-left-join-count',
  title: 'COUNT(*) vs COUNT(p.id) after a LEFT JOIN',
  prompt: 'This snippet runs real SQLite in memory. Read it and predict exactly what it prints.',
  difficulty: 2,
  code:
    OPEN +
    '\n' +
    code`
      db.exec("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT)");
      db.exec("CREATE TABLE posts (id INTEGER PRIMARY KEY, user_id INTEGER, title TEXT)");
      db.exec("INSERT INTO users (id, name) VALUES (1, 'Ada'), (2, 'Grace'), (3, 'Linus')");
      db.exec("INSERT INTO posts (user_id, title) VALUES (1, 'Intro'), (1, 'Joins'), (2, 'Hello')");

      const rows = db.prepare(
        "SELECT u.name, COUNT(*) AS star, COUNT(p.id) AS posts " +
        "FROM users u LEFT JOIN posts p ON p.user_id = u.id GROUP BY u.id ORDER BY u.id"
      ).all();
      for (const r of rows) console.log(r.name, r.star, r.posts);
    `,
  skills: ['sql-joins', 'sql-aggregation'],
  hints: ['A LEFT JOIN keeps Linus as one row whose post columns are all NULL.'],
  explanation:
    'Ada matches two posts and Grace one. Linus has none, but LEFT JOIN still produces one row for him with `p.id` set to NULL. COUNT(*) counts that row, so it reports 1. COUNT(p.id) skips the NULL and reports the correct 0. This is why "posts per user, including zero" queries count a column from the right-hand table.',
});

export const outputRunChanges = outputEx({
  slug: 'output-run-changes',
  title: 'What .run() reports',
  prompt: 'This snippet runs real SQLite in memory. Read it and predict exactly what it prints.',
  difficulty: 2,
  code:
    OPEN +
    '\n' +
    code`
      db.exec("CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT, status TEXT NOT NULL DEFAULT 'todo')");
      db.exec("INSERT INTO tasks (title) VALUES ('Spec'), ('API'), ('Tests')");

      const done = db.prepare("UPDATE tasks SET status = 'done' WHERE status = ?");
      console.log(done.run('todo').changes);
      console.log(done.run('todo').changes);

      const del = db.prepare("DELETE FROM tasks WHERE id = ? RETURNING title");
      console.log(del.all(2).map((r) => r.title).join(','));
      console.log(db.prepare("SELECT COUNT(*) AS n FROM tasks").get().n);
    `,
  hints: ['After the first UPDATE, no row has status todo any more.', 'RETURNING hands back the deleted rows.'],
  explanation:
    'All three tasks start as todo, so the first UPDATE changes 3 rows. Running the same statement again matches nothing, so `changes` is 0. That is how an API can tell "updated" apart from "nothing to do". The DELETE ... RETURNING statement removes task 2 and returns its title, `API`, which leaves 2 rows.',
});

export const outputConstraintErrors = outputEx({
  slug: 'output-constraint-errors',
  title: 'Constraints reject whole statements',
  prompt: 'This snippet runs real SQLite in memory. Read it and predict exactly what it prints.',
  difficulty: 2,
  code:
    OPEN +
    '\n' +
    code`
      db.exec("PRAGMA foreign_keys = ON");
      db.exec("CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE)");
      db.exec("CREATE TABLE stock (id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id), qty INTEGER CHECK (qty >= 0))");
      db.exec("INSERT INTO users (id, email) VALUES (1, 'a@x.io')");

      const attempts = [
        "INSERT INTO users (email) VALUES ('b@x.io'), ('a@x.io')",
        "INSERT INTO stock (user_id, qty) VALUES (9, 1)",
        "INSERT INTO stock (user_id, qty) VALUES (1, -2)",
        "INSERT INTO stock (user_id, qty) VALUES (1, 5)",
      ];
      for (const sql of attempts) {
        try {
          db.exec(sql);
          console.log('ok');
        } catch (err) {
          console.log(err.message.split(':')[0]);
        }
      }
      console.log(db.prepare("SELECT COUNT(*) AS n FROM users").get().n);
    `,
  skills: ['schema-design'],
  hints: ['The first INSERT has two rows, and the second one duplicates an email.', 'A failed statement leaves no partial rows behind.'],
  explanation:
    'The two-row INSERT fails on the duplicate email, and SQLite undoes the whole statement, so `b@x.io` is not kept either. That is why the final user count is still 1. User 9 does not exist, so the foreign key rejects the second insert (foreign keys are enforced because of the PRAGMA). The CHECK rejects qty -2, and only the last insert passes. Constraints protect the data no matter which code path writes it.',
});
