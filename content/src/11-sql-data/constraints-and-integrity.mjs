import { lesson, quiz, variants, codeEx } from '../_lib.mjs';
import { ddlEx } from './_sql.mjs';
import { outputConstraintErrors } from './outputs.mjs';

const CI_USERS = "process.removeAllListeners('warning'); const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec(\"CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL); INSERT INTO users (id, email) VALUES (1, 'ada@example.com'), (2, 'Grace@Example.com');\");";

const SUBS = "process.removeAllListeners('warning'); const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec(\"CREATE TABLE subscriptions (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, plan TEXT NOT NULL, status TEXT NOT NULL); INSERT INTO subscriptions VALUES (1, 7, 'basic', 'cancelled'), (2, 7, 'pro', 'active'), (3, 8, 'basic', 'cancelled'), (4, 8, 'pro', 'cancelled');\");";

export default lesson(
  'constraints-and-integrity',
  'Constraints Under Fire',
  `
## When the database says no

The previous lesson declared constraints; this one studies how they behave at write time — because a constraint you have never seen fire is a constraint you don't really understand.

\`\`\`js
try {
  db.prepare('INSERT INTO accounts (email) VALUES (?)').run('ada@example.com');
} catch (err) {
  // err.message: "UNIQUE constraint failed: accounts.email"
}
\`\`\`

Three things to internalize. **First**: a violated constraint throws and the statement writes *nothing* — there is no half-inserted row to clean up. Rows already in the table are untouched. **Second**: constraints fire on UPDATE too. \`SET qty = -5\` dies on a \`CHECK (qty >= 0)\` exactly like a bad INSERT; setting a NOT NULL column to NULL throws; updating a value into a duplicate trips UNIQUE. **Third, SQLite-specific**: foreign keys are **off by default** — every connection must run \`PRAGMA foreign_keys = ON\` or REFERENCES clauses are silently ignored. (The test harness here always turns it on.)

Foreign keys also govern what happens to children when the parent dies, declared on the child:

\`\`\`sql
user_id INTEGER REFERENCES users(id)                      -- default: deleting a referenced parent THROWS
user_id INTEGER REFERENCES users(id) ON DELETE CASCADE    -- children are deleted too
user_id INTEGER REFERENCES users(id) ON DELETE SET NULL   -- children are orphaned gracefully (column must be nullable)
\`\`\`

Every UNIQUE constraint is enforced by an index, and you can add one to an existing table without rebuilding it: \`CREATE UNIQUE INDEX users_email_ci ON users (lower(email));\`. Because it indexes the *expression* \`lower(email)\`, \`Ada@x.io\` and \`ada@X.IO\` collide, and a lookup written as \`WHERE lower(email) = ?\` can search that index. A lookup on plain \`email = ?\` cannot: an index serves only queries that use the same column or expression.

### Common mistakes

- Testing the happy path only. These exercises *require* \`assert.throws\`-style failures — your schema must make the bad writes die.
- Forgetting the FK pragma and concluding foreign keys "don't work" in SQLite.
- Choosing CASCADE casually. "Delete the user" quietly becoming "delete their 4,000 records" should be a decision, not a surprise.
`,
  [
    quiz({
      slug: 'quiz-fk-pragma',
      prompt:
        'You declared `REFERENCES users(id)` in SQLite, yet inserts with a bogus user_id succeed. Most likely cause?',
      options: [
        'The connection never ran `PRAGMA foreign_keys = ON`',
        'REFERENCES only documents intent; no database enforces it',
        'Foreign keys only apply to TEXT columns',
        'The constraint only activates after the table has 100+ rows',
      ],
      answer: 0,
      explanation:
        'For historical compatibility, SQLite ships with foreign key enforcement OFF and it must be enabled per connection with `PRAGMA foreign_keys = ON`. Forgetting it is the #1 "my FK does nothing" bug. (Server databases like PostgreSQL enforce FKs unconditionally.)',
    }),
    quiz({
      slug: 'quiz-violation-effect',
      prompt:
        'A multi-row `INSERT INTO t VALUES (...), (...), (...)` hits a UNIQUE violation on the second tuple. What is the state afterwards (no explicit transaction)?',
      options: [
        'The statement throws, and none of the three rows are stored',
        'Row one is kept, rows two and three are lost',
        'Rows one and three are kept, only the duplicate is skipped',
        'All three rows are inserted but flagged invalid',
      ],
      answer: 0,
      explanation:
        'Each SQL statement is atomic: it either completes fully or has no effect. The failed INSERT is rolled back as a unit, so you never clean up partial writes. (To skip duplicates instead, you would opt in explicitly with INSERT OR IGNORE / ON CONFLICT.)',
    }),
    quiz({
      slug: 'quiz-unique-vs-pk',
      prompt: 'What distinguishes PRIMARY KEY from a UNIQUE constraint?',
      options: [
        "The primary key is the one row identity; UNIQUE only forbids duplicates",
        'Nothing — they are synonyms',
        'UNIQUE is faster because it skips the index',
        'PRIMARY KEY allows duplicates as long as the rest of the row differs',
      ],
      answer: 0,
      explanation:
        'A table has exactly one PRIMARY KEY — its identity, the target that REFERENCES points at — but may carry any number of UNIQUE constraints (email, username, (user_id, project_id), …). Both are backed by indexes; both report violations as "UNIQUE constraint failed".',
    }),
    quiz({
      slug: 'quiz-cascade',
      prompt:
        '`comments.post_id REFERENCES posts(id) ON DELETE CASCADE`. What happens when a post with 12 comments is deleted?',
      options: [
        'The post and its 12 comments are deleted together',
        'The delete throws because comments still reference the post',
        'The comments survive with post_id set to NULL',
        'The comments survive and keep their now-dangling post_id',
      ],
      answer: 0,
      explanation:
        'CASCADE propagates the delete down the reference: children go with the parent, atomically. The default behavior (no ON DELETE clause) is the second option — the delete is refused while children exist. SET NULL gives the third. Pick per relationship, deliberately.',
    }),
    outputConstraintErrors,
    ...variants(
      [
        {
          slug: 'unique-username-fire',
          title: 'UNIQUE fires on INSERT and UPDATE',
          task: 'Export `ddl` creating `users` with `id INTEGER PRIMARY KEY` and `username TEXT NOT NULL UNIQUE`. The tests insert a duplicate (must throw) **and** try to UPDATE an existing row into a duplicate (must also throw).',
          ddl: 'CREATE TABLE users (\n  id INTEGER PRIMARY KEY,\n  username TEXT NOT NULL UNIQUE\n)',
          probes: [
            {
              name: 'duplicate INSERT throws',
              code: `
db.prepare("INSERT INTO users (username) VALUES (?)").run('ada');
assert.throws(() => db.prepare("INSERT INTO users (username) VALUES (?)").run('ada'), /UNIQUE/);
`,
            },
            {
              name: 'UPDATE into a duplicate throws too',
              code: `
db.prepare("INSERT INTO users (username) VALUES (?)").run('ada');
db.prepare("INSERT INTO users (username) VALUES (?)").run('grace');
assert.throws(() => db.prepare("UPDATE users SET username = ? WHERE username = ?").run('ada', 'grace'), /UNIQUE/);
const rows = db.prepare("SELECT username FROM users ORDER BY id").all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [ { username: 'ada' }, { username: 'grace' } ], 'the failed update must leave both rows unchanged');
`,
            },
          ],
          hint: 'The same TEXT NOT NULL UNIQUE declaration covers both cases — constraints check every write path.',
          hint2: "CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE)",
          why: 'Constraints guard the *table state*, not a particular statement type: any write that would produce two "ada" rows dies, whether it arrives via INSERT or UPDATE. The failed UPDATE also demonstrates atomicity — grace\'s row is exactly as it was.',
        },
        {
          slug: 'two-not-nulls',
          title: 'Several required fields',
          task: 'Export `ddl` creating `contacts`: `id INTEGER PRIMARY KEY`, `name TEXT NOT NULL`, `email TEXT NOT NULL`. A NULL in **either** column must throw.',
          ddl: 'CREATE TABLE contacts (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL,\n  email TEXT NOT NULL\n)',
          probes: [
            {
              name: 'NULL name throws',
              code: `
assert.throws(() => db.prepare("INSERT INTO contacts (name, email) VALUES (?, ?)").run(null, 'a@b.c'), /NOT NULL/);
`,
            },
            {
              name: 'NULL email throws, complete row succeeds',
              code: `
assert.throws(() => db.prepare("INSERT INTO contacts (name, email) VALUES (?, ?)").run('Ada', null), /NOT NULL/);
db.prepare("INSERT INTO contacts (name, email) VALUES (?, ?)").run('Ada', 'ada@example.com');
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM contacts").get().n, 1);
`,
            },
          ],
          hint: 'Each required column carries its own NOT NULL.',
          hint2: "CREATE TABLE contacts (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL)",
          why: 'Each NOT NULL is checked independently and the error message names the offending column (`NOT NULL constraint failed: contacts.email`) — read your constraint errors, they are precise diagnostics, not generic failures.',
        },
        {
          slug: 'fk-insert-violation',
          title: 'FK rejects dangling inserts',
          task: 'Export `ddl` creating `customers` (`id INTEGER PRIMARY KEY`, `name TEXT NOT NULL`) and `orders` (`id INTEGER PRIMARY KEY`, `customer_id INTEGER NOT NULL REFERENCES customers(id)`, `total_cents INTEGER NOT NULL`). Inserting an order for a nonexistent customer must throw.',
          ddl: 'CREATE TABLE customers (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL\n);\nCREATE TABLE orders (\n  id INTEGER PRIMARY KEY,\n  customer_id INTEGER NOT NULL REFERENCES customers(id),\n  total_cents INTEGER NOT NULL\n)',
          probes: [
            {
              name: 'an order for a missing customer throws',
              code: `
assert.throws(() => db.prepare("INSERT INTO orders (customer_id, total_cents) VALUES (?, ?)").run(7, 1000), /FOREIGN KEY/);
`,
            },
            {
              name: 'parent first, then child, succeeds',
              code: `
db.prepare("INSERT INTO customers (name) VALUES (?)").run('Ada');
db.prepare("INSERT INTO orders (customer_id, total_cents) VALUES (?, ?)").run(1, 1000);
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM orders").get().n, 1);
`,
            },
          ],
          nudge: "The database should refuse an order whose customer does not exist.",
          hint: 'REFERENCES customers(id) on the orders.customer_id column.',
          why: 'The FK also dictates write *order*: parents before children. An import script that inserts orders before customers will fail on the very first row — annoying for exactly as long as it takes to realize it just saved you from a table of dangling pointers.',
        },
        {
          slug: 'fk-delete-restrict',
          title: 'Default FK blocks parent deletes',
          task: 'Export `ddl` for `teams` (`id INTEGER PRIMARY KEY`, `name TEXT NOT NULL`) and `players` (`id INTEGER PRIMARY KEY`, `team_id INTEGER NOT NULL REFERENCES teams(id)`, `name TEXT NOT NULL`) with **no ON DELETE clause** — deleting a team that still has players must throw.',
          ddl: 'CREATE TABLE teams (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL\n);\nCREATE TABLE players (\n  id INTEGER PRIMARY KEY,\n  team_id INTEGER NOT NULL REFERENCES teams(id),\n  name TEXT NOT NULL\n)',
          probes: [
            {
              name: 'deleting a team with players throws',
              code: `
db.prepare("INSERT INTO teams (name) VALUES (?)").run('Rockets');
db.prepare("INSERT INTO players (team_id, name) VALUES (?, ?)").run(1, 'Ada');
assert.throws(() => db.prepare("DELETE FROM teams WHERE id = ?").run(1), /FOREIGN KEY/);
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM teams").get().n, 1, 'the team must survive the failed delete');
`,
            },
            {
              name: 'deleting the players first unlocks the team delete',
              code: `
db.prepare("INSERT INTO teams (name) VALUES (?)").run('Rockets');
db.prepare("INSERT INTO players (team_id, name) VALUES (?, ?)").run(1, 'Ada');
db.prepare("DELETE FROM players WHERE team_id = ?").run(1);
db.prepare("DELETE FROM teams WHERE id = ?").run(1);
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM teams").get().n, 0);
`,
            },
          ],
          hint: 'Plain REFERENCES teams(id) — the restrictive behavior IS the default.',
          why: 'With no ON DELETE clause, the database refuses to orphan children: the parent delete throws while references exist. This conservative default forces the application to decide explicitly what "delete a team" means for its players.',
        },
        {
          slug: 'fk-cascade-delete',
          title: 'ON DELETE CASCADE',
          task: 'Export `ddl` for `posts` (`id INTEGER PRIMARY KEY`, `title TEXT NOT NULL`) and `comments` (`id INTEGER PRIMARY KEY`, `post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE`, `body TEXT NOT NULL`). Deleting a post must automatically delete its comments.',
          ddl: 'CREATE TABLE posts (\n  id INTEGER PRIMARY KEY,\n  title TEXT NOT NULL\n);\nCREATE TABLE comments (\n  id INTEGER PRIMARY KEY,\n  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,\n  body TEXT NOT NULL\n)',
          probes: [
            {
              name: 'deleting the post sweeps its comments away',
              code: `
db.prepare("INSERT INTO posts (title) VALUES (?)").run('Hello');
db.prepare("INSERT INTO comments (post_id, body) VALUES (?, ?)").run(1, 'First!');
db.prepare("INSERT INTO comments (post_id, body) VALUES (?, ?)").run(1, 'Nice.');
db.prepare("DELETE FROM posts WHERE id = ?").run(1);
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM comments").get().n, 0);
`,
            },
            {
              name: "other posts' comments are untouched",
              code: `
db.prepare("INSERT INTO posts (title) VALUES (?)").run('Keep me');
db.prepare("INSERT INTO posts (title) VALUES (?)").run('Delete me');
db.prepare("INSERT INTO comments (post_id, body) VALUES (?, ?)").run(1, 'On the keeper');
db.prepare("INSERT INTO comments (post_id, body) VALUES (?, ?)").run(2, 'On the goner');
db.prepare("DELETE FROM posts WHERE id = ?").run(2);
const rows = db.prepare("SELECT body FROM comments ORDER BY id").all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [ { body: 'On the keeper' } ]);
`,
            },
          ],
          nudge: "Deleting a post must also delete its comments, done by the database itself.",
          hint: 'Append ON DELETE CASCADE to the REFERENCES clause.',
          why: 'CASCADE is the right call when children are meaningless without their parent — comments without a post are noise. The cascade is surgical: only rows referencing the deleted parent go. For data with independent value (orders of a deleted customer), prefer the default or SET NULL.',
        },
        {
          slug: 'fk-set-null',
          title: 'ON DELETE SET NULL',
          task: 'Export `ddl` for `categories` (`id INTEGER PRIMARY KEY`, `name TEXT NOT NULL`) and `articles` (`id INTEGER PRIMARY KEY`, `category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL`, `title TEXT NOT NULL`). Note `category_id` must be **nullable**. Deleting a category must leave its articles in place with `category_id = NULL`.',
          ddl: 'CREATE TABLE categories (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL\n);\nCREATE TABLE articles (\n  id INTEGER PRIMARY KEY,\n  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,\n  title TEXT NOT NULL\n)',
          probes: [
            {
              name: 'deleting the category orphans the article gracefully',
              code: `
db.prepare("INSERT INTO categories (name) VALUES (?)").run('News');
db.prepare("INSERT INTO articles (category_id, title) VALUES (?, ?)").run(1, 'Breaking');
db.prepare("DELETE FROM categories WHERE id = ?").run(1);
const row = db.prepare("SELECT title, category_id FROM articles WHERE id = 1").get();
assert.deepStrictEqual({ ...row }, { title: 'Breaking', category_id: null });
`,
            },
            {
              name: 'dangling category ids are still rejected on insert',
              code: `
assert.throws(() => db.prepare("INSERT INTO articles (category_id, title) VALUES (?, ?)").run(9, 'Lost'), /FOREIGN KEY/);
`,
            },
          ],
          hint: 'ON DELETE SET NULL — and leave NOT NULL off category_id, or the SET NULL itself would violate it.',
          why: 'SET NULL keeps the child alive but severs the link — right for optional associations like tags and categories. The subtlety the prompt flags: the column must be nullable, because the cascade literally performs `SET category_id = NULL` and a NOT NULL would make every parent delete throw.',
        },
        {
          slug: 'fk-update-violation',
          title: 'FK checks UPDATEs too',
          task: 'Export `ddl` for `projects` (`id INTEGER PRIMARY KEY`, `name TEXT NOT NULL`) and `tasks` (`id INTEGER PRIMARY KEY`, `project_id INTEGER NOT NULL REFERENCES projects(id)`, `title TEXT NOT NULL`). UPDATE-ing a task to point at a nonexistent project must throw; re-pointing to a real one must work.',
          ddl: 'CREATE TABLE projects (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL\n);\nCREATE TABLE tasks (\n  id INTEGER PRIMARY KEY,\n  project_id INTEGER NOT NULL REFERENCES projects(id),\n  title TEXT NOT NULL\n)',
          probes: [
            {
              name: 'moving a task to a ghost project throws',
              code: `
db.prepare("INSERT INTO projects (name) VALUES (?)").run('Apollo');
db.prepare("INSERT INTO tasks (project_id, title) VALUES (?, ?)").run(1, 'Design');
assert.throws(() => db.prepare("UPDATE tasks SET project_id = ? WHERE id = ?").run(99, 1), /FOREIGN KEY/);
`,
            },
            {
              name: 'moving a task between real projects works',
              code: `
db.prepare("INSERT INTO projects (name) VALUES (?)").run('Apollo');
db.prepare("INSERT INTO projects (name) VALUES (?)").run('Gemini');
db.prepare("INSERT INTO tasks (project_id, title) VALUES (?, ?)").run(1, 'Design');
db.prepare("UPDATE tasks SET project_id = ? WHERE id = ?").run(2, 1);
assert.equal(db.prepare("SELECT project_id FROM tasks WHERE id = 1").get().project_id, 2);
`,
            },
          ],
          hint: 'No special syntax needed — a plain REFERENCES already validates updated values.',
          why: 'The foreign key validates the *value being written*, whatever statement writes it. Re-parenting rows (moving a task between projects) is an everyday operation, and the FK confirms the destination exists on every single move.',
        },
        {
          slug: 'check-range',
          title: 'CHECK: a bounded range',
          task: 'Export `ddl` creating `reviews`: `id INTEGER PRIMARY KEY`, `rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5)`, `body TEXT`. Ratings 0 and 6 must throw; 1 and 5 must be accepted.',
          ddl: 'CREATE TABLE reviews (\n  id INTEGER PRIMARY KEY,\n  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),\n  body TEXT\n)',
          probes: [
            {
              name: 'out-of-range ratings throw',
              code: `
assert.throws(() => db.prepare("INSERT INTO reviews (rating) VALUES (?)").run(0), /CHECK/);
assert.throws(() => db.prepare("INSERT INTO reviews (rating) VALUES (?)").run(6), /CHECK/);
`,
            },
            {
              name: 'the boundary values 1 and 5 are legal',
              code: `
db.prepare("INSERT INTO reviews (rating, body) VALUES (?, ?)").run(1, 'rough');
db.prepare("INSERT INTO reviews (rating, body) VALUES (?, ?)").run(5, 'superb');
const rows = db.prepare("SELECT rating FROM reviews ORDER BY id").all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [ { rating: 1 }, { rating: 5 } ]);
`,
            },
          ],
          hint: 'BETWEEN works inside CHECK: CHECK (rating BETWEEN 1 AND 5).',
          hint2: "rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5)",
          why: 'Range CHECKs are inclusive-boundary business rules in one line. Test your boundaries from both sides — 0/6 must die, 1/5 must live — because off-by-one range constraints ship embarrassingly often.',
        },
        {
          slug: 'check-cross-column',
          title: 'CHECK across two columns',
          task: "Export `ddl` creating `bookings`: `id INTEGER PRIMARY KEY`, `starts_at TEXT NOT NULL`, `ends_at TEXT NOT NULL`, with a **table-level** `CHECK (ends_at > starts_at)`. A booking that ends before (or exactly when) it starts must throw.",
          ddl: "CREATE TABLE bookings (\n  id INTEGER PRIMARY KEY,\n  starts_at TEXT NOT NULL,\n  ends_at TEXT NOT NULL,\n  CHECK (ends_at > starts_at)\n)",
          probes: [
            {
              name: 'a backwards booking throws',
              code: `
assert.throws(
  () => db.prepare("INSERT INTO bookings (starts_at, ends_at) VALUES (?, ?)").run('2024-06-02T10:00', '2024-06-01T10:00'),
  /CHECK/
);
`,
            },
            {
              name: 'a zero-length booking throws, a valid one succeeds',
              code: `
assert.throws(
  () => db.prepare("INSERT INTO bookings (starts_at, ends_at) VALUES (?, ?)").run('2024-06-01T10:00', '2024-06-01T10:00'),
  /CHECK/
);
db.prepare("INSERT INTO bookings (starts_at, ends_at) VALUES (?, ?)").run('2024-06-01T10:00', '2024-06-01T11:00');
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM bookings").get().n, 1);
`,
            },
          ],
          hint: 'A CHECK that mentions two columns must be written at table level, after the column list.',
          hint2: "Add CHECK (ends_at > starts_at) as its own item after the last column.",
          why: 'CHECKs can relate columns to each other, not just to constants — "end after start" is the canonical example. ISO text timestamps make the string comparison equal the chronological one. The strict `>` also outlaws zero-length bookings; `>=` would permit them. The operator IS the policy.',
        },
        {
          slug: 'composite-unique-votes',
          title: 'One vote per user per post',
          task: 'Export `ddl` creating `votes`: `id INTEGER PRIMARY KEY`, `user_id INTEGER NOT NULL`, `post_id INTEGER NOT NULL`, `value INTEGER NOT NULL CHECK (value IN (-1, 1))`, plus `UNIQUE (user_id, post_id)`. Double-voting must throw; a -1 and +1 from different users on the same post are fine; a value of 0 must throw.',
          ddl: 'CREATE TABLE votes (\n  id INTEGER PRIMARY KEY,\n  user_id INTEGER NOT NULL,\n  post_id INTEGER NOT NULL,\n  value INTEGER NOT NULL CHECK (value IN (-1, 1)),\n  UNIQUE (user_id, post_id)\n)',
          probes: [
            {
              name: 'the same user voting twice on one post throws',
              code: `
db.prepare("INSERT INTO votes (user_id, post_id, value) VALUES (?, ?, ?)").run(1, 10, 1);
assert.throws(() => db.prepare("INSERT INTO votes (user_id, post_id, value) VALUES (?, ?, ?)").run(1, 10, -1), /UNIQUE/);
`,
            },
            {
              name: 'different users on the same post are fine; a 0 vote throws',
              code: `
db.prepare("INSERT INTO votes (user_id, post_id, value) VALUES (?, ?, ?)").run(1, 10, 1);
db.prepare("INSERT INTO votes (user_id, post_id, value) VALUES (?, ?, ?)").run(2, 10, -1);
assert.throws(() => db.prepare("INSERT INTO votes (user_id, post_id, value) VALUES (?, ?, ?)").run(3, 10, 0), /CHECK/);
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM votes").get().n, 2);
`,
            },
          ],
          nudge: "A vote is -1 or 1, and one user may vote once per post.",
          hint: 'Two independent constraints: CHECK (value IN (-1, 1)) on the column, UNIQUE (user_id, post_id) at table level.',
          why: 'Two constraints, two separate rules: the CHECK polices what a vote may say, the composite UNIQUE polices who may say it again. Note that even the double-vote attempt with a *different* value throws — the uniqueness is about the pair, not the whole row.',
        },
        {
          slug: 'pk-duplicate',
          title: 'Explicit primary key collision',
          task: 'Export `ddl` creating `devices`: `id INTEGER PRIMARY KEY`, `label TEXT NOT NULL`. Inserting two rows with the same explicit `id` must throw (SQLite reports it as a UNIQUE failure).',
          ddl: 'CREATE TABLE devices (\n  id INTEGER PRIMARY KEY,\n  label TEXT NOT NULL\n)',
          probes: [
            {
              name: 'a duplicate explicit id throws',
              code: `
db.prepare("INSERT INTO devices (id, label) VALUES (?, ?)").run(5, 'sensor-a');
assert.throws(() => db.prepare("INSERT INTO devices (id, label) VALUES (?, ?)").run(5, 'sensor-b'), /UNIQUE/);
`,
            },
            {
              name: 'auto-assignment continues above the explicit id',
              code: `
db.prepare("INSERT INTO devices (id, label) VALUES (?, ?)").run(5, 'sensor-a');
db.prepare("INSERT INTO devices (label) VALUES (?)").run('sensor-b');
const rows = db.prepare("SELECT id, label FROM devices ORDER BY id").all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [ { id: 5, label: 'sensor-a' }, { id: 6, label: 'sensor-b' } ]);
`,
            },
          ],
          hint: 'No extra constraint needed — PRIMARY KEY already is one.',
          why: "A primary key is a uniqueness constraint with a badge: the collision throws 'UNIQUE constraint failed: devices.id'. The second probe shows SQLite's auto-assignment continuing from the highest existing rowid (6 after 5) — explicit and automatic ids coexist.",
        },
        {
          slug: 'not-null-update-fire',
          title: 'NOT NULL fires on UPDATE',
          task: 'Export `ddl` creating `profiles`: `id INTEGER PRIMARY KEY`, `display_name TEXT NOT NULL`. UPDATE-ing an existing display_name to NULL must throw and leave the row unchanged.',
          ddl: 'CREATE TABLE profiles (\n  id INTEGER PRIMARY KEY,\n  display_name TEXT NOT NULL\n)',
          probes: [
            {
              name: 'nulling out a required column throws and changes nothing',
              code: `
db.prepare("INSERT INTO profiles (display_name) VALUES (?)").run('Ada L.');
assert.throws(() => db.prepare("UPDATE profiles SET display_name = ? WHERE id = ?").run(null, 1), /NOT NULL/);
assert.equal(db.prepare("SELECT display_name FROM profiles WHERE id = 1").get().display_name, 'Ada L.');
`,
            },
            {
              name: 'updating to a real value works',
              code: `
db.prepare("INSERT INTO profiles (display_name) VALUES (?)").run('Ada L.');
db.prepare("UPDATE profiles SET display_name = ? WHERE id = ?").run('Ada Lovelace', 1);
assert.equal(db.prepare("SELECT display_name FROM profiles WHERE id = 1").get().display_name, 'Ada Lovelace');
`,
            },
          ],
          hint: 'Nothing extra to declare — the point is observing NOT NULL catch an UPDATE.',
          why: 'A "clear my display name" feature implemented as SET display_name = NULL dies here, by design — the schema says a profile always has a name. If clearing is a real requirement, the schema should say so (drop NOT NULL, or define an empty-string convention). Schema and product rules must agree.',
        },
        {
          slug: 'check-update-fire',
          title: 'CHECK fires on UPDATE arithmetic',
          task: 'Export `ddl` creating `inventory`: `id INTEGER PRIMARY KEY`, `sku TEXT NOT NULL UNIQUE`, `qty INTEGER NOT NULL CHECK (qty >= 0)`. The tests stock an item with qty 3, withdraw 5 via `SET qty = qty - 5` (must throw), then verify qty is still 3.',
          ddl: 'CREATE TABLE inventory (\n  id INTEGER PRIMARY KEY,\n  sku TEXT NOT NULL UNIQUE,\n  qty INTEGER NOT NULL CHECK (qty >= 0)\n)',
          probes: [
            {
              name: 'an overdraw via UPDATE throws and leaves qty intact',
              code: `
db.prepare("INSERT INTO inventory (sku, qty) VALUES (?, ?)").run('KB-01', 3);
assert.throws(() => db.prepare("UPDATE inventory SET qty = qty - 5 WHERE sku = ?").run('KB-01'), /CHECK/);
assert.equal(db.prepare("SELECT qty FROM inventory WHERE sku = 'KB-01'").get().qty, 3);
`,
            },
            {
              name: 'a withdrawal within stock succeeds',
              code: `
db.prepare("INSERT INTO inventory (sku, qty) VALUES (?, ?)").run('KB-01', 3);
db.prepare("UPDATE inventory SET qty = qty - 2 WHERE sku = ?").run('KB-01');
assert.equal(db.prepare("SELECT qty FROM inventory WHERE sku = 'KB-01'").get().qty, 1);
`,
            },
          ],
          hint: 'The CHECK from schema-design, now stress-tested through UPDATE arithmetic.',
          hint2: "qty INTEGER NOT NULL CHECK (qty >= 0), with sku TEXT NOT NULL UNIQUE.",
          why: 'This is overselling protection with zero application code: the UPDATE computes 3 − 5 = −2, the CHECK vetoes it, the statement rolls back, stock stays 3. Two concurrent buyers cannot both withdraw the last units — whichever statement runs second simply fails.',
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
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'unique-email-ci-index',
      title: 'Case-insensitive unique emails with an index',
      skills: ['indexing', 'schema-design'],
      prompt: `The \`users\` table already exists and has data, so you cannot rebuild it:

\`\`\`sql
CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL);
-- seeded: (1, 'ada@example.com'), (2, 'Grace@Example.com')
\`\`\`

Sign-up looks accounts up with \`SELECT id FROM users WHERE lower(email) = ?\`. Export a string \`ddl\` with ONE \`CREATE UNIQUE INDEX\` statement so that:

- inserting an email that differs from an existing one only in letter case fails with a UNIQUE error (\`grace@example.com\` must be rejected);
- genuinely different emails still insert;
- \`EXPLAIN QUERY PLAN\` for the sign-up lookup is a \`SEARCH ... USING INDEX\`, not a \`SCAN\`.`,
      starter: 'export const ddl = `\n  -- your CREATE UNIQUE INDEX statement here\n`;\n',
      solution: 'export const ddl = `\nCREATE UNIQUE INDEX users_email_ci ON users (lower(email));\n`;\n',
      tests: [
        {
          name: 'an email differing only in case is rejected',
          code: `assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
${CI_USERS}
db.exec(mod.ddl);
assert.throws(() => db.prepare('INSERT INTO users (email) VALUES (?)').run('grace@example.com'), /UNIQUE/, 'Grace@Example.com exists, so grace@example.com must be rejected');
assert.throws(() => db.prepare('INSERT INTO users (email) VALUES (?)').run('ADA@EXAMPLE.COM'), /UNIQUE/);`,
        },
        {
          name: 'different emails still insert',
          code: `assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
${CI_USERS}
db.exec(mod.ddl);
db.prepare('INSERT INTO users (email) VALUES (?)').run('linus@example.com');
db.prepare('INSERT INTO users (email) VALUES (?)').run('ada@example.org');
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 4);`,
        },
        {
          name: 'edge: the lower(email) lookup searches the index instead of scanning',
          code: `assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
${CI_USERS}
db.exec(mod.ddl);
const p = db.prepare('EXPLAIN QUERY PLAN SELECT id FROM users WHERE lower(email) = ?').all().map((r) => r.detail).join(' | ');
assert.ok(/SEARCH users USING (COVERING )?INDEX/.test(p) && !p.includes('SCAN'), 'an index serves only queries that use the same expression: the lookup uses lower(email), got: ' + p);
assert.equal(db.prepare('SELECT id FROM users WHERE lower(email) = ?').get('grace@example.com').id, 2);`,
        },
      ],
      hints: ['A plain UNIQUE index on email treats Grace@Example.com and grace@example.com as different strings.', 'SQLite can index an expression: `CREATE UNIQUE INDEX name ON users (lower(email));`'],
      explanation:
        'Indexing the expression `lower(email)` makes the uniqueness rule case-insensitive and gives the sign-up lookup an index it can search, in one statement and without rebuilding the table. A unique index on plain `email` lets the case variant in, and a `COLLATE NOCASE` index enforces the rule but cannot serve a query written with `lower(email)`. The constraint lives in the database, so two sign-ups racing each other cannot both succeed.',
    }),
    codeEx({
      slug: 'one-active-subscription',
      title: 'A partial unique index: one active row per user',
      skills: ['indexing', 'schema-design'],
      prompt: `Users may have many subscriptions over time, but at most ONE with \`status = 'active'\`. The table exists and already holds history:

\`\`\`sql
CREATE TABLE subscriptions (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, plan TEXT NOT NULL, status TEXT NOT NULL);
-- seeded: (1, 7, 'basic', 'cancelled'), (2, 7, 'pro', 'active'), (3, 8, 'basic', 'cancelled'), (4, 8, 'pro', 'cancelled')
\`\`\`

Export a string \`ddl\` with ONE \`CREATE UNIQUE INDEX\` statement that enforces the rule in the database:

- a second active subscription for a user fails with a UNIQUE error;
- any number of cancelled (or other non-active) rows per user stay allowed, including new ones;
- after the active one is cancelled, the user can start a new active subscription.`,
      starter: 'export const ddl = `\n  -- your CREATE UNIQUE INDEX statement here\n`;\n',
      solution: "export const ddl = `\nCREATE UNIQUE INDEX subscriptions_one_active ON subscriptions (user_id) WHERE status = 'active';\n`;\n",
      tests: [
        {
          name: 'a second active subscription is rejected',
          code: `assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
${SUBS}
db.exec(mod.ddl);
assert.throws(() => db.prepare("INSERT INTO subscriptions (user_id, plan, status) VALUES (7, 'team', 'active')").run(), /UNIQUE/);
db.prepare("INSERT INTO subscriptions (user_id, plan, status) VALUES (8, 'team', 'active')").run();
assert.throws(() => db.prepare("UPDATE subscriptions SET status = 'active' WHERE id = 3").run(), /UNIQUE/, 'turning an old row active again must also be checked');`,
        },
        {
          name: 'edge: cancelled history rows are not limited',
          code: `assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
${SUBS}
db.exec(mod.ddl);
db.prepare("INSERT INTO subscriptions (user_id, plan, status) VALUES (8, 'pro', 'cancelled')").run();
db.prepare("INSERT INTO subscriptions (user_id, plan, status) VALUES (7, 'basic', 'cancelled')").run();
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM subscriptions WHERE user_id = 8').get().n, 3, 'a unique index on user_id alone forbids the history this table keeps');`,
        },
        {
          name: 'cancel, then subscribe again',
          code: `assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
${SUBS}
db.exec(mod.ddl);
db.prepare("UPDATE subscriptions SET status = 'cancelled' WHERE id = 2").run();
db.prepare("INSERT INTO subscriptions (user_id, plan, status) VALUES (7, 'team', 'active')").run();
assert.deepStrictEqual(db.prepare("SELECT plan FROM subscriptions WHERE user_id = 7 AND status = 'active'").all().map((r) => r.plan), ['team']);
const n = db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'index' AND tbl_name = 'subscriptions' AND sql LIKE '%UNIQUE%'").get().n;
assert.equal(n, 1, 'create exactly one unique index');`,
        },
      ],
      hints: ['A unique index on `user_id` alone would also forbid the cancelled history rows.', "Add a WHERE clause to the index: `CREATE UNIQUE INDEX name ON subscriptions (user_id) WHERE status = 'active';`"],
      explanation:
        "A partial index only contains the rows that match its WHERE clause, so uniqueness applies to active subscriptions and the history is untouched. The rule now holds for every code path, including two concurrent sign-ups and a careless UPDATE, which an application-side \"SELECT first\" check cannot promise. The same pattern keeps emails unique among non-deleted users in a soft-delete table.",
    }),
    ddlEx({
      slug: 'challenge-warehouse-schema',
      title: 'Challenge: a fully-guarded inventory schema',
      prompt: `Export \`ddl\` creating a warehouse inventory schema (statements separated by semicolons):

- \`warehouses\`: \`id INTEGER PRIMARY KEY\`, \`code TEXT NOT NULL UNIQUE\`
- \`stock\`: \`id INTEGER PRIMARY KEY\`, \`warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE\`, \`sku TEXT NOT NULL\`, \`qty INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0)\`, plus \`UNIQUE (warehouse_id, sku)\`

The tests exercise every guard: duplicate warehouse codes, duplicate (warehouse, sku) pairs, negative quantities, dangling warehouse ids, the qty default, and cascade on warehouse deletion.`,
      solutionDdl:
        'CREATE TABLE warehouses (\n  id INTEGER PRIMARY KEY,\n  code TEXT NOT NULL UNIQUE\n);\nCREATE TABLE stock (\n  id INTEGER PRIMARY KEY,\n  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,\n  sku TEXT NOT NULL,\n  qty INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),\n  UNIQUE (warehouse_id, sku)\n)',
      probes: [
        {
          name: 'happy path: a warehouse with two stock lines, one defaulted to 0',
          code: `
db.prepare("INSERT INTO warehouses (code) VALUES (?)").run('BER-1');
db.prepare("INSERT INTO stock (warehouse_id, sku, qty) VALUES (?, ?, ?)").run(1, 'KB-01', 12);
db.prepare("INSERT INTO stock (warehouse_id, sku) VALUES (?, ?)").run(1, 'MS-02');
const rows = db.prepare("SELECT sku, qty FROM stock ORDER BY id").all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [ { sku: 'KB-01', qty: 12 }, { sku: 'MS-02', qty: 0 } ]);
`,
        },
        {
          name: 'duplicate warehouse codes throw',
          code: `
db.prepare("INSERT INTO warehouses (code) VALUES (?)").run('BER-1');
assert.throws(() => db.prepare("INSERT INTO warehouses (code) VALUES (?)").run('BER-1'), /UNIQUE/);
`,
        },
        {
          name: 'the same sku twice in one warehouse throws; in another warehouse it is fine',
          code: `
db.prepare("INSERT INTO warehouses (code) VALUES (?)").run('BER-1');
db.prepare("INSERT INTO warehouses (code) VALUES (?)").run('MUC-1');
db.prepare("INSERT INTO stock (warehouse_id, sku, qty) VALUES (?, ?, ?)").run(1, 'KB-01', 5);
assert.throws(() => db.prepare("INSERT INTO stock (warehouse_id, sku, qty) VALUES (?, ?, ?)").run(1, 'KB-01', 9), /UNIQUE/);
db.prepare("INSERT INTO stock (warehouse_id, sku, qty) VALUES (?, ?, ?)").run(2, 'KB-01', 9);
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM stock").get().n, 2);
`,
        },
        {
          name: 'negative quantities and dangling warehouse ids throw',
          code: `
db.prepare("INSERT INTO warehouses (code) VALUES (?)").run('BER-1');
assert.throws(() => db.prepare("INSERT INTO stock (warehouse_id, sku, qty) VALUES (?, ?, ?)").run(1, 'KB-01', -4), /CHECK/);
assert.throws(() => db.prepare("INSERT INTO stock (warehouse_id, sku, qty) VALUES (?, ?, ?)").run(77, 'KB-01', 4), /FOREIGN KEY/);
`,
        },
        {
          name: 'deleting a warehouse cascades to its stock only',
          code: `
db.prepare("INSERT INTO warehouses (code) VALUES (?)").run('BER-1');
db.prepare("INSERT INTO warehouses (code) VALUES (?)").run('MUC-1');
db.prepare("INSERT INTO stock (warehouse_id, sku, qty) VALUES (?, ?, ?)").run(1, 'KB-01', 5);
db.prepare("INSERT INTO stock (warehouse_id, sku, qty) VALUES (?, ?, ?)").run(2, 'KB-01', 9);
db.prepare("DELETE FROM warehouses WHERE code = ?").run('BER-1');
const rows = db.prepare("SELECT warehouse_id, sku, qty FROM stock").all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [ { warehouse_id: 2, sku: 'KB-01', qty: 9 } ]);
`,
        },
      ],
      difficulty: 3,
      hints: [
        'Work through the bullet list constraint by constraint — each phrase maps to one keyword.',
        'The stock table stacks NOT NULL, DEFAULT, and CHECK on the same qty column, and carries a table-level UNIQUE pair.',
      ],
      explanation:
        'The whole constraint toolbox on one realistic schema: UNIQUE for warehouse identity, a composite UNIQUE so each sku appears once per warehouse, DEFAULT + CHECK making quantities born-valid and never negative, and CASCADE declaring that stock lines are meaningless without their warehouse. Every rule lives in the schema — any app, script, or console session that touches this database plays by them.',
    }),
  ]
);
