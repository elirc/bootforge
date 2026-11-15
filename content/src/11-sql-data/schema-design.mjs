import { lesson, quiz, variants } from '../_lib.mjs';
import { ddlEx } from './_sql.mjs';

export default lesson(
  'schema-design',
  'CREATE TABLE: Keys, Defaults, Types',
  `
## Designing tables

A schema is the contract your data must honor. The building blocks:

\`\`\`sql
CREATE TABLE tickets (
  id        INTEGER PRIMARY KEY,              -- auto-assigned row ids
  title     TEXT NOT NULL,                    -- must be provided
  email     TEXT NOT NULL UNIQUE,             -- provided AND no duplicates
  status    TEXT NOT NULL DEFAULT 'open',     -- optional; falls back to 'open'
  user_id   INTEGER NOT NULL REFERENCES users(id),  -- must point at a real user
  qty       INTEGER CHECK (qty >= 0)          -- arbitrary row rule
);
\`\`\`

Walking through it: \`INTEGER PRIMARY KEY\` in SQLite makes the column an alias for the built-in rowid — omit it on INSERT and the database assigns the next id. \`NOT NULL\` rejects missing values at write time; \`UNIQUE\` rejects duplicates; \`DEFAULT\` fills the column when the INSERT doesn't mention it; \`REFERENCES\` (a **foreign key**) demands the value exist in the parent table; \`CHECK\` enforces any boolean rule per row.

Every one of these moves a validation from "hopefully every code path remembers" to "physically impossible to violate". The database is the last line of defense, and the only one that holds when a second service, a migration script, or a tired human with a SQL console writes to the same table.

**How these exercises are graded:** you export your statement(s) as a string named \`ddl\`. The tests execute it against a fresh database (with \`PRAGMA foreign_keys = ON\`), then poke at the result — inserting rows, reading them back, inspecting \`pragma_table_info\`, and asserting that bad inserts throw.

### Common mistakes

- Quoting defaults wrong: \`DEFAULT open\` is an identifier, \`DEFAULT 'open'\` is the string.
- Expecting \`DEFAULT\` to rescue an explicit NULL — defaults apply only when the column is *omitted*.
- Forgetting that in SQLite, declared types are advisory (type affinity) — constraints, not types, do the real enforcement.
`,
  [
    quiz({
      slug: 'quiz-integer-pk',
      prompt:
        'In SQLite, what is special about a column declared `id INTEGER PRIMARY KEY`?',
      options: [
        'It aliases the rowid, so an INSERT without it gets the next id',
        'Nothing — PRIMARY KEY is documentation only',
        'It makes all queries on the table case-insensitive',
        'It stores the id as text for portability',
      ],
      answer: 0,
      explanation:
        'The exact spelling `INTEGER PRIMARY KEY` makes the column the table\'s rowid: unique, indexed, and auto-assigned when omitted (first insert gets 1, then 2, …). That is why every INSERT exercise so far could skip the id column.',
    }),
    quiz({
      slug: 'quiz-default-vs-null',
      prompt:
        "A column is declared `status TEXT DEFAULT 'open'`. Which INSERT ends up with status = 'open'?",
      options: [
        "INSERT INTO t (title) VALUES ('x') — the status column is omitted entirely",
        "INSERT INTO t (title, status) VALUES ('x', NULL) — NULL triggers the default",
        'Both of them',
        'Neither — defaults only apply during CREATE TABLE',
      ],
      answer: 0,
      explanation:
        "DEFAULT fills a column only when the INSERT doesn't mention it. Explicitly supplying NULL *stores NULL* (unless NOT NULL rejects it). This distinction bites every ORM user eventually: sending `{ status: null }` is not the same as not sending `status`.",
    }),
    quiz({
      slug: 'quiz-type-affinity',
      prompt:
        "SQLite lets you insert the string 'hello' into a column declared INTEGER. What actually protects your data's shape?",
      options: [
        'Constraints such as NOT NULL and CHECK, not the declared types',
        'The declared types; the insert would throw',
        'Nothing can — SQLite has no enforcement at all',
        'Only the application layer can enforce anything about the values that are stored',
      ],
      answer: 0,
      explanation:
        "SQLite's types are *affinities* — preferences, not straitjackets (unless you use STRICT tables). The enforcement workhorses are the constraints, which throw hard errors on violation. That is why schema-design here is mostly constraint-design. (PostgreSQL and friends do enforce types strictly.)",
    }),
    ...variants(
      [
        {
          slug: 'create-notes',
          title: 'A minimal table',
          d: 1,
          task: 'Export a DDL string named `ddl` creating a table `notes` with exactly two columns: `id INTEGER PRIMARY KEY` and `body TEXT`.',
          ddl: 'CREATE TABLE notes (\n  id INTEGER PRIMARY KEY,\n  body TEXT\n)',
          probes: [
            {
              name: 'notes has the two declared columns',
              code: `
const cols = db.prepare("SELECT name, upper(type) AS type FROM pragma_table_info('notes') ORDER BY cid").all().map((r) => ({ ...r }));
assert.deepStrictEqual(cols, [ { name: 'id', type: 'INTEGER' }, { name: 'body', type: 'TEXT' } ]);
`,
            },
            {
              name: 'ids auto-assign 1, 2 when omitted',
              code: `
db.prepare("INSERT INTO notes (body) VALUES (?)").run('first');
db.prepare("INSERT INTO notes (body) VALUES (?)").run('second');
const rows = db.prepare("SELECT id, body FROM notes ORDER BY id").all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [ { id: 1, body: 'first' }, { id: 2, body: 'second' } ]);
`,
            },
          ],
          hint: 'CREATE TABLE notes ( id INTEGER PRIMARY KEY, body TEXT )',
          why: 'The smallest useful table: an INTEGER PRIMARY KEY for identity (auto-assigned 1, 2, … when omitted) and one payload column. Every table you ever design starts from this skeleton.',
        },
        {
          slug: 'create-typed-table',
          title: 'Choose column types',
          d: 2,
          task: 'Export `ddl` creating a table `events` with columns, in this order: `id INTEGER PRIMARY KEY`, `name TEXT`, `starts_at TEXT`, `capacity INTEGER`, `price_cents INTEGER`. (Dates are stored as ISO text; money as integer cents.)',
          ddl: 'CREATE TABLE events (\n  id INTEGER PRIMARY KEY,\n  name TEXT,\n  starts_at TEXT,\n  capacity INTEGER,\n  price_cents INTEGER\n)',
          probes: [
            {
              name: 'events has the five declared columns, in order, with the right types',
              code: `
const cols = db.prepare("SELECT name, upper(type) AS type FROM pragma_table_info('events') ORDER BY cid").all().map((r) => ({ ...r }));
assert.deepStrictEqual(cols, [
  { name: 'id', type: 'INTEGER' },
  { name: 'name', type: 'TEXT' },
  { name: 'starts_at', type: 'TEXT' },
  { name: 'capacity', type: 'INTEGER' },
  { name: 'price_cents', type: 'INTEGER' },
]);
`,
            },
            {
              name: 'a full row round-trips',
              code: `
db.prepare("INSERT INTO events (name, starts_at, capacity, price_cents) VALUES (?, ?, ?, ?)").run('Launch', '2024-06-01T18:00', 100, 2500);
const row = db.prepare("SELECT name, starts_at, capacity, price_cents FROM events WHERE id = 1").get();
assert.deepStrictEqual({ ...row }, { name: 'Launch', starts_at: '2024-06-01T18:00', capacity: 100, price_cents: 2500 });
`,
            },
            { name: 'id is the INTEGER PRIMARY KEY, so ids are assigned automatically', code: "db.prepare('INSERT INTO events (name) VALUES (?)').run('A'); db.prepare('INSERT INTO events (name) VALUES (?)').run('B'); assert.deepStrictEqual(db.prepare('SELECT id, name FROM events ORDER BY id').all().map((r) => ({ ...r })), [{ id: 1, name: 'A' }, { id: 2, name: 'B' }]); const pk = db.prepare(\"SELECT name FROM pragma_table_info('events') WHERE pk = 1\").all().map((r) => r.name); assert.deepStrictEqual(pk, ['id']);" },
          ],
          hint: 'Five columns, comma-separated, inside one CREATE TABLE.',
          hint2: "CREATE TABLE events (id INTEGER PRIMARY KEY, name TEXT, starts_at TEXT, capacity INTEGER, price_cents INTEGER)",
          why: 'Two storage conventions worth adopting everywhere: timestamps as ISO-8601 TEXT (sorts chronologically as a string) and money as INTEGER cents (exact arithmetic, no float drift — the same rule you learned in JS).',
        },
        {
          slug: 'not-null-name',
          title: 'NOT NULL',
          d: 2,
          task: 'Export `ddl` creating a table `contacts`: `id INTEGER PRIMARY KEY`, `name TEXT NOT NULL`, `phone TEXT` (phone optional).',
          ddl: 'CREATE TABLE contacts (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL,\n  phone TEXT\n)',
          probes: [
            {
              name: 'inserting a NULL name throws',
              code: `
assert.throws(
  () => db.prepare("INSERT INTO contacts (name, phone) VALUES (?, ?)").run(null, '555-0100'),
  /NOT NULL/
);
`,
            },
            {
              name: 'a contact without a phone is fine',
              code: `
db.prepare("INSERT INTO contacts (name) VALUES (?)").run('Ada');
const row = db.prepare("SELECT name, phone FROM contacts WHERE id = 1").get();
assert.deepStrictEqual({ ...row }, { name: 'Ada', phone: null });
`,
            },
          ],
          hint: 'NOT NULL goes right after the type of the column it protects.',
          hint2: "CREATE TABLE contacts (id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT)",
          why: 'NOT NULL encodes "this field is required" at the storage layer: the bad insert throws `NOT NULL constraint failed` and nothing is written. The optional phone shows the contrast — omitted, it simply stores NULL.',
        },
        {
          slug: 'unique-email',
          title: 'UNIQUE',
          d: 2,
          task: 'Export `ddl` creating a table `accounts`: `id INTEGER PRIMARY KEY`, `email TEXT NOT NULL UNIQUE`.',
          ddl: 'CREATE TABLE accounts (\n  id INTEGER PRIMARY KEY,\n  email TEXT NOT NULL UNIQUE\n)',
          probes: [
            {
              name: 'duplicate emails throw',
              code: `
db.prepare("INSERT INTO accounts (email) VALUES (?)").run('ada@example.com');
assert.throws(
  () => db.prepare("INSERT INTO accounts (email) VALUES (?)").run('ada@example.com'),
  /UNIQUE/
);
`,
            },
            {
              name: 'distinct emails are fine',
              code: `
db.prepare("INSERT INTO accounts (email) VALUES (?)").run('ada@example.com');
db.prepare("INSERT INTO accounts (email) VALUES (?)").run('grace@example.com');
const n = db.prepare("SELECT COUNT(*) AS n FROM accounts").get();
assert.equal(n.n, 2);
`,
            },
          ],
          nudge: "Two rules apply to email: it is required and no two accounts may share it.",
          hint: 'Stack the constraints: TEXT NOT NULL UNIQUE.',
          why: 'UNIQUE builds an index and rejects duplicates atomically — the only duplicate-email check that survives two signup requests arriving in the same millisecond. Application-level "SELECT first, then INSERT" checks have a race window; the constraint does not.',
        },
        {
          slug: 'default-status',
          title: 'DEFAULT (text)',
          d: 2,
          task: "Export `ddl` creating a table `tickets`: `id INTEGER PRIMARY KEY`, `title TEXT NOT NULL`, `status TEXT NOT NULL DEFAULT 'open'`.",
          ddl: "CREATE TABLE tickets (\n  id INTEGER PRIMARY KEY,\n  title TEXT NOT NULL,\n  status TEXT NOT NULL DEFAULT 'open'\n)",
          probes: [
            {
              name: "omitting status stores 'open'",
              code: `
db.prepare("INSERT INTO tickets (title) VALUES (?)").run('Login broken');
const row = db.prepare("SELECT title, status FROM tickets WHERE id = 1").get();
assert.deepStrictEqual({ ...row }, { title: 'Login broken', status: 'open' });
`,
            },
            {
              name: 'an explicit status wins over the default',
              code: `
db.prepare("INSERT INTO tickets (title, status) VALUES (?, ?)").run('Old bug', 'closed');
const row = db.prepare("SELECT status FROM tickets WHERE id = 1").get();
assert.equal(row.status, 'closed');
`,
            },
          ],
          hint: "DEFAULT 'open' — single quotes, it is a string literal.",
          hint2: "status TEXT NOT NULL DEFAULT 'open'",
          why: "DEFAULT supplies the value when the column is omitted; an explicit value always wins. Pairing DEFAULT with NOT NULL is the sweet spot: callers may omit the column, but the stored row is never ambiguous.",
        },
        {
          slug: 'default-zero',
          title: 'DEFAULT (number)',
          d: 2,
          task: 'Export `ddl` creating a table `wallets`: `id INTEGER PRIMARY KEY`, `owner TEXT NOT NULL`, `balance_cents INTEGER NOT NULL DEFAULT 0`.',
          ddl: 'CREATE TABLE wallets (\n  id INTEGER PRIMARY KEY,\n  owner TEXT NOT NULL,\n  balance_cents INTEGER NOT NULL DEFAULT 0\n)',
          probes: [
            {
              name: 'new wallets start at zero',
              code: `
db.prepare("INSERT INTO wallets (owner) VALUES (?)").run('ada');
const row = db.prepare("SELECT owner, balance_cents FROM wallets WHERE id = 1").get();
assert.deepStrictEqual({ ...row }, { owner: 'ada', balance_cents: 0 });
`,
            },
            {
              name: 'an explicit opening balance is honored',
              code: `
db.prepare("INSERT INTO wallets (owner, balance_cents) VALUES (?, ?)").run('grace', 5000);
const row = db.prepare("SELECT balance_cents FROM wallets WHERE owner = 'grace'").get();
assert.equal(row.balance_cents, 5000);
`,
            },
          ],
          hint: 'Numeric defaults are written bare: DEFAULT 0.',
          hint2: "balance_cents INTEGER NOT NULL DEFAULT 0",
          why: 'A numeric DEFAULT removes an entire class of bugs: no code path can ever observe a wallet with a NULL balance, so downstream arithmetic never meets NULL. "Required with a sensible zero" beats "nullable" for almost every counter and amount.',
        },
        {
          slug: 'check-nonnegative',
          title: 'CHECK: non-negative',
          d: 2,
          task: 'Export `ddl` creating a table `items`: `id INTEGER PRIMARY KEY`, `name TEXT NOT NULL`, `qty INTEGER NOT NULL CHECK (qty >= 0)`.',
          ddl: 'CREATE TABLE items (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL,\n  qty INTEGER NOT NULL CHECK (qty >= 0)\n)',
          probes: [
            {
              name: 'a negative qty throws',
              code: `
assert.throws(
  () => db.prepare("INSERT INTO items (name, qty) VALUES (?, ?)").run('Widget', -1),
  /CHECK/
);
`,
            },
            {
              name: 'zero and positive quantities are accepted',
              code: `
db.prepare("INSERT INTO items (name, qty) VALUES (?, ?)").run('Widget', 0);
db.prepare("INSERT INTO items (name, qty) VALUES (?, ?)").run('Gadget', 7);
const rows = db.prepare("SELECT name, qty FROM items ORDER BY id").all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [ { name: 'Widget', qty: 0 }, { name: 'Gadget', qty: 7 } ]);
`,
            },
          ],
          hint: 'CHECK (qty >= 0) rides along after the column type and NOT NULL.',
          hint2: "qty INTEGER NOT NULL CHECK (qty >= 0)",
          why: 'CHECK turns a business rule — stock can never go negative — into a hard invariant. Note the boundary: 0 passes because the rule is `>=`. Every UPDATE is checked too, so even `SET qty = qty - 5` cannot sneak below zero.',
        },
        {
          slug: 'check-enum',
          title: 'CHECK: a closed set of values',
          d: 2,
          task: "Export `ddl` creating a table `jobs`: `id INTEGER PRIMARY KEY`, `title TEXT NOT NULL`, and `status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done'))`.",
          ddl: "CREATE TABLE jobs (\n  id INTEGER PRIMARY KEY,\n  title TEXT NOT NULL,\n  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done'))\n)",
          probes: [
            {
              name: 'an unknown status throws',
              code: `
assert.throws(
  () => db.prepare("INSERT INTO jobs (title, status) VALUES (?, ?)").run('Encode video', 'paused'),
  /CHECK/
);
`,
            },
            {
              name: 'the default status is queued and valid statuses work',
              code: `
db.prepare("INSERT INTO jobs (title) VALUES (?)").run('Encode video');
db.prepare("INSERT INTO jobs (title, status) VALUES (?, ?)").run('Send email', 'running');
const rows = db.prepare("SELECT title, status FROM jobs ORDER BY id").all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [ { title: 'Encode video', status: 'queued' }, { title: 'Send email', status: 'running' } ]);
`,
            },
          ],
          nudge: "The column has a default and may only hold one of three words; CHECK enforces the list.",
          hint: "CHECK (status IN ('queued', 'running', 'done')) — IN works inside CHECK.",
          why: "CHECK + IN is SQLite's poor-man's enum: typos like 'paused' or 'Queued' die at the database instead of leaking into your status filters. Combined with a DEFAULT, every row is born in a legal state.",
        },
        {
          slug: 'fk-basic',
          title: 'FOREIGN KEY',
          d: 2,
          task: 'Export `ddl` creating **two** tables: `authors` (`id INTEGER PRIMARY KEY`, `name TEXT NOT NULL`) and `books` (`id INTEGER PRIMARY KEY`, `author_id INTEGER NOT NULL REFERENCES authors(id)`, `title TEXT NOT NULL`). Separate the statements with a semicolon.',
          ddl: 'CREATE TABLE authors (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL\n);\nCREATE TABLE books (\n  id INTEGER PRIMARY KEY,\n  author_id INTEGER NOT NULL REFERENCES authors(id),\n  title TEXT NOT NULL\n)',
          probes: [
            {
              name: 'a book pointing at a real author works',
              code: `
db.prepare("INSERT INTO authors (name) VALUES (?)").run('Ursula');
db.prepare("INSERT INTO books (author_id, title) VALUES (?, ?)").run(1, 'The Dispossessed');
const row = db.prepare("SELECT b.title, a.name FROM books b JOIN authors a ON a.id = b.author_id").get();
assert.deepStrictEqual({ ...row }, { title: 'The Dispossessed', name: 'Ursula' });
`,
            },
            {
              name: 'a book pointing at a missing author throws',
              code: `
assert.throws(
  () => db.prepare("INSERT INTO books (author_id, title) VALUES (?, ?)").run(99, 'Ghost Book'),
  /FOREIGN KEY/
);
`,
            },
          ],
          nudge: "books.author_id must point at an existing author: that is a foreign key.",
          hint: 'REFERENCES authors(id) after the author_id column type.',
          why: "The REFERENCES clause makes dangling pointers impossible: a book's author_id must exist in authors at insert time (the tests run with PRAGMA foreign_keys = ON — SQLite ignores FKs without it). This is referential integrity, the structural glue of every relational schema.",
        },
        {
          slug: 'composite-unique',
          title: 'Composite UNIQUE',
          d: 2,
          task: 'Export `ddl` creating a table `memberships`: `id INTEGER PRIMARY KEY`, `user_id INTEGER NOT NULL`, `project_id INTEGER NOT NULL`, with a **table-level** constraint `UNIQUE (user_id, project_id)` so the same user can\'t join the same project twice.',
          ddl: 'CREATE TABLE memberships (\n  id INTEGER PRIMARY KEY,\n  user_id INTEGER NOT NULL,\n  project_id INTEGER NOT NULL,\n  UNIQUE (user_id, project_id)\n)',
          probes: [
            {
              name: 'the same (user, project) pair twice throws',
              code: `
db.prepare("INSERT INTO memberships (user_id, project_id) VALUES (?, ?)").run(1, 10);
assert.throws(
  () => db.prepare("INSERT INTO memberships (user_id, project_id) VALUES (?, ?)").run(1, 10),
  /UNIQUE/
);
`,
            },
            {
              name: 'same user on a different project, and same project with a different user, are fine',
              code: `
db.prepare("INSERT INTO memberships (user_id, project_id) VALUES (?, ?)").run(1, 10);
db.prepare("INSERT INTO memberships (user_id, project_id) VALUES (?, ?)").run(1, 11);
db.prepare("INSERT INTO memberships (user_id, project_id) VALUES (?, ?)").run(2, 10);
const n = db.prepare("SELECT COUNT(*) AS n FROM memberships").get();
assert.equal(n.n, 3);
`,
            },
          ],
          nudge: "A user may join many projects, but each pair only once: uniqueness is on the pair, not on either column.",
          hint: 'The constraint is its own line after the columns: UNIQUE (user_id, project_id).',
          why: 'A composite UNIQUE constrains the *combination*, not either column alone — user 1 may appear many times, project 10 may appear many times, but the pair (1, 10) only once. Join tables between two entities almost always want exactly this.',
        },
        {
          slug: 'text-primary-key',
          title: 'A natural (TEXT) primary key',
          d: 2,
          task: 'Export `ddl` creating a table `pages`: `slug TEXT PRIMARY KEY`, `title TEXT NOT NULL`. The slug is the identity — no integer id at all.',
          ddl: 'CREATE TABLE pages (\n  slug TEXT PRIMARY KEY,\n  title TEXT NOT NULL\n)',
          probes: [
            {
              name: 'duplicate slugs throw',
              code: `
db.prepare("INSERT INTO pages (slug, title) VALUES (?, ?)").run('about', 'About Us');
assert.throws(
  () => db.prepare("INSERT INTO pages (slug, title) VALUES (?, ?)").run('about', 'About, Again'),
  /UNIQUE/
);
`,
            },
            {
              name: 'lookup by slug works',
              code: `
db.prepare("INSERT INTO pages (slug, title) VALUES (?, ?)").run('pricing', 'Pricing');
const row = db.prepare("SELECT title FROM pages WHERE slug = ?").get('pricing');
assert.equal(row.title, 'Pricing');
`,
            },
          ],
          hint: 'PRIMARY KEY works on TEXT columns too.',
          why: "A natural key uses a meaningful value as identity — URLs like /pages/about map straight to the row. PRIMARY KEY implies UNIQUE (violations even report as 'UNIQUE constraint failed'). The trade-off versus integer ids: renaming a slug now means re-keying everything that references it.",
        },
        {
          slug: 'not-null-plus-default',
          title: 'NOT NULL + DEFAULT together',
          d: 2,
          task: 'Export `ddl` creating a table `posts`: `id INTEGER PRIMARY KEY`, `title TEXT NOT NULL`, `draft INTEGER NOT NULL DEFAULT 1`. Omitting `draft` must store 1; explicitly inserting NULL for it must throw.',
          ddl: 'CREATE TABLE posts (\n  id INTEGER PRIMARY KEY,\n  title TEXT NOT NULL,\n  draft INTEGER NOT NULL DEFAULT 1\n)',
          probes: [
            {
              name: 'omitting draft stores the default 1',
              code: `
db.prepare("INSERT INTO posts (title) VALUES (?)").run('WIP');
const row = db.prepare("SELECT draft FROM posts WHERE id = 1").get();
assert.equal(row.draft, 1);
`,
            },
            {
              name: 'an explicit NULL draft throws despite the default',
              code: `
assert.throws(
  () => db.prepare("INSERT INTO posts (title, draft) VALUES (?, ?)").run('WIP', null),
  /NOT NULL/
);
`,
            },
          ],
          hint: 'Both clauses on one column: INTEGER NOT NULL DEFAULT 1.',
          why: 'This pair nails the default-vs-NULL distinction from the quiz into muscle memory: DEFAULT only fires for *omitted* columns, so the explicit NULL reaches the NOT NULL check and dies there. Together they guarantee the column always holds a real 0/1.',
        },
      ],
      (p) =>
        ddlEx({
          slug: p.slug,
          title: p.title,
          prompt: p.task,
          solutionDdl: p.ddl,
          probes: p.probes,
          difficulty: p.d,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ddlEx({
      slug: 'challenge-blog-schema',
      title: 'Challenge: a two-table blog schema',
      prompt: `Export \`ddl\` creating a complete two-table blog schema (statements separated by semicolons):

- \`users\`: \`id INTEGER PRIMARY KEY\`, \`email TEXT NOT NULL UNIQUE\`, \`name TEXT NOT NULL\`
- \`posts\`: \`id INTEGER PRIMARY KEY\`, \`user_id INTEGER NOT NULL REFERENCES users(id)\`, \`title TEXT NOT NULL\`, \`published INTEGER NOT NULL DEFAULT 0\`

The tests verify every constraint individually — duplicate emails, missing titles, dangling user_ids, and the draft-by-default rule.`,
      solutionDdl:
        'CREATE TABLE users (\n  id INTEGER PRIMARY KEY,\n  email TEXT NOT NULL UNIQUE,\n  name TEXT NOT NULL\n);\nCREATE TABLE posts (\n  id INTEGER PRIMARY KEY,\n  user_id INTEGER NOT NULL REFERENCES users(id),\n  title TEXT NOT NULL,\n  published INTEGER NOT NULL DEFAULT 0\n)',
      probes: [
        {
          name: 'a user and their post round-trip',
          code: `
db.prepare("INSERT INTO users (email, name) VALUES (?, ?)").run('ada@example.com', 'Ada');
db.prepare("INSERT INTO posts (user_id, title) VALUES (?, ?)").run(1, 'Hello');
const row = db.prepare("SELECT p.title, p.published, u.name FROM posts p JOIN users u ON u.id = p.user_id").get();
assert.deepStrictEqual({ ...row }, { title: 'Hello', published: 0, name: 'Ada' });
`,
        },
        {
          name: 'duplicate emails throw',
          code: `
db.prepare("INSERT INTO users (email, name) VALUES (?, ?)").run('ada@example.com', 'Ada');
assert.throws(
  () => db.prepare("INSERT INTO users (email, name) VALUES (?, ?)").run('ada@example.com', 'Imposter'),
  /UNIQUE/
);
`,
        },
        {
          name: 'a post without a title throws',
          code: `
db.prepare("INSERT INTO users (email, name) VALUES (?, ?)").run('ada@example.com', 'Ada');
assert.throws(
  () => db.prepare("INSERT INTO posts (user_id, title) VALUES (?, ?)").run(1, null),
  /NOT NULL/
);
`,
        },
        {
          name: 'a post pointing at a missing user throws',
          code: `
assert.throws(
  () => db.prepare("INSERT INTO posts (user_id, title) VALUES (?, ?)").run(42, 'Orphan'),
  /FOREIGN KEY/
);
`,
        },
        {
          name: 'posts are drafts by default',
          code: `
db.prepare("INSERT INTO users (email, name) VALUES (?, ?)").run('g@example.com', 'Grace');
db.prepare("INSERT INTO posts (user_id, title) VALUES (?, ?)").run(1, 'Draft post');
const row = db.prepare("SELECT published FROM posts WHERE id = 1").get();
assert.equal(row.published, 0);
`,
        },
      ],
      difficulty: 3,
      hints: [
        'Two CREATE TABLE statements separated by a semicolon; users must come first so posts can reference it.',
        'Each requirement in the bullet list maps to exactly one constraint keyword.',
      ],
      explanation:
        'Every lesson concept lands in one schema: identity (INTEGER PRIMARY KEY), required fields (NOT NULL), global uniqueness (UNIQUE email), referential integrity (REFERENCES users(id)), and a safe birth state (published DEFAULT 0). Order matters — users is created first because posts refers to it. This pair of tables, with these exact guards, is the starting point of most real products.',
    }),
  ]
);
