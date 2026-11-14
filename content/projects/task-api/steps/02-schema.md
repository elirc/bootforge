## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Invariants live in the schema (NOT NULL, CHECK, UNIQUE, foreign keys) so the database rejects bad data whichever code path writes it. [Schema & Constraints](/lesson/project-task-api/persistence/schema)
2. Migrations are ordered, recorded and applied once; an applied migration is never edited, a new one is added. [Migrations and seeding](/lesson/data-access/transactions-lifecycle/migrations-seeding)
3. Primary keys, foreign keys, NOT NULL, UNIQUE and CHECK constraints are the last defence against bad data and races. [CREATE TABLE: Keys, Defaults, Types](/lesson/sql-data/mutations-and-modeling/schema-design)

## Goal

Give the app a database schema, and a way to change that schema later without losing data. You write
a small migration runner: a list of SQL scripts that each run exactly once, in order.

## The task model

This is the task the API will speak about for the rest of the project:

```js
{
  id: 7, ownerId: 1,
  title: 'Write report', description: '',
  status: 'todo',            // 'todo' | 'doing' | 'done'
  priority: 'medium',        // 'low' | 'medium' | 'high'
  dueDate: '2026-11-01',     // 'YYYY-MM-DD' or null
  tags: ['work'],
  version: 1,                // goes up on every change
  createdAt: 100, updatedAt: 100, completedAt: null,   // milliseconds from now()
}
```

## What to build

Create `src/db.js` that exports `migrate(db)`.

1. `migrate` creates a bookkeeping table if it does not exist, exactly like this:
   `CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY)`.
2. Keep your migrations in an array of SQL strings. Migration 1 is the first entry, migration 2 the
   second, and so on. `migrate` runs every migration whose number is not in `schema_migrations` yet,
   in order, and inserts its number after it ran. Wrap each migration and its bookkeeping row in one
   transaction (`BEGIN` / `COMMIT`, `ROLLBACK` on error).
3. Migration 1 creates the `tasks` table. Columns use snake_case:

   | Column | Type and rules |
   |---|---|
   | `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` |
   | `owner_id` | `INTEGER`, may be NULL (nobody signs in until step 8) |
   | `title` | `TEXT NOT NULL`, 1 to 200 characters (a `CHECK` on `length(title)`) |
   | `description` | `TEXT NOT NULL DEFAULT ''` |
   | `status` | `TEXT NOT NULL DEFAULT 'todo'`, `CHECK` that it is `todo`, `doing` or `done` |
   | `priority` | `TEXT NOT NULL DEFAULT 'medium'`, `CHECK` that it is `low`, `medium` or `high` |
   | `due_date` | `TEXT`, may be NULL |
   | `tags` | `TEXT NOT NULL DEFAULT '[]'` (a JSON array stored as text) |
   | `version` | `INTEGER NOT NULL DEFAULT 1` |
   | `created_at`, `updated_at` | `INTEGER NOT NULL` |
   | `completed_at` | `INTEGER`, may be NULL |

4. Call `migrate(db)` at the top of `createApp`, so every database the app is given is ready to use.

The `CHECK` constraints are a second line of defence. In step 4 you validate input in JavaScript and
give friendly errors; the constraints make sure that a bug in that code still cannot store a status
that does not exist.

## Acceptance criteria

- [ ] `src/db.js` exports `migrate(db)`, and after it runs the `tasks` table has every column above
- [ ] A row inserted with only `title`, `created_at` and `updated_at` gets the defaults
- [ ] The database rejects a bad status, a bad priority, a NULL title and an empty title
- [ ] `schema_migrations` has a row with version 1, and running `migrate` again changes nothing and keeps existing rows
- [ ] `createApp` migrates the database it is given

## Try it

```sh
npm start
```

A `tasks.db` file appears. If you have the `sqlite3` command line tool, `sqlite3 tasks.db .schema`
shows your table. Stop and start the server again: it must not fail with "table tasks already exists".

## If you are stuck

- `db.exec(sql)` runs statements that return nothing. `db.prepare(sql).get(...)` returns one row,
  `.all(...)` returns every row, `.run(...)` runs an insert or update.
- To find what has run: `SELECT COALESCE(MAX(version), 0) AS applied FROM schema_migrations`.
- The lesson [Schema & Constraints](/lesson/project-task-api/persistence/schema) builds this table.
  [Constraints and integrity](/lesson/sql-data/mutations-and-modeling/constraints-and-integrity)
  covers `CHECK`, and [Migrations and seeding](/lesson/data-access/transactions-lifecycle/migrations-seeding)
  covers the runner.
