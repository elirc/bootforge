## Before you start

Can you explain these three without looking? If one is shaky, its lesson is a short refresher.

- Why rules such as "a SKU is unique" and "a reorder point is never negative" belong in the schema, not only in the handler ([Schema & Constraints](/lesson/project-task-api/persistence/schema))
- Why a migration that already ran is never edited, and what you do instead ([Migrations and seeding](/lesson/data-access/transactions-lifecycle/migrations-seeding))
- How a CHECK or partial UNIQUE constraint encodes a business rule ([Normalization & Defensive Constraints](/lesson/sql-advanced/schema-integrity/schema-integrity))

## Goal

Build the inventory service that a small shop with a warehouse and a couple of stores would run:
what is in stock where, what is promised to customers, and what to reorder. Every number must be
explainable, and two requests at the same moment must never sell the same unit twice.

This first step lays the foundation: the catalog tables and a migration runner, so later steps can
add tables without losing data.

## What you start with

- `src/server.js` (finished) opens `inventory.db` and listens on `127.0.0.1:3000`.
- `src/app.js` exports `createApp({ db, now })` with `GET /health`.
- `src/errors.js` (finished) has the error format from the task-api project: throw
  `validationFailed(details)`, `notFound(message)`, `conflict(code, message)` or `new ApiError(...)`.

## What to build

Create `src/db.js` that exports `migrate(db)`:

1. Turn on foreign keys: `PRAGMA foreign_keys = ON`. SQLite ignores `REFERENCES` without it, and the
   setting belongs to the connection, so run it every time.
2. Keep a `schema_migrations (version INTEGER PRIMARY KEY)` table and an array of migrations. Run each
   migration that has not run yet, in order, **with its bookkeeping row in one transaction**, and
   roll back if it fails. A failed migration must leave nothing behind.
3. Migration 1 creates:

   | Table | Columns |
   |---|---|
   | `products` | `id INTEGER PRIMARY KEY AUTOINCREMENT`, `sku TEXT NOT NULL UNIQUE`, `name TEXT NOT NULL`, `reorder_point INTEGER NOT NULL DEFAULT 0`, `created_at INTEGER NOT NULL` |
   | `locations` | `id INTEGER PRIMARY KEY AUTOINCREMENT`, `code TEXT NOT NULL UNIQUE`, `name TEXT NOT NULL`, `created_at INTEGER NOT NULL` |

   with `CHECK` constraints: a SKU is 3 to 32 characters of `A-Z`, `0-9` and `-` (upper-case only:
   `sku NOT GLOB '*[^A-Z0-9-]*'`), a location code 2 to 16 of the same, names 1 to 120 characters,
   and `reorder_point >= 0`.

Call `migrate(db)` at the top of `createApp`.

Later steps add migrations 2, 3, ... to the end of the array. Never edit a migration after it has run.

## Acceptance criteria

- [ ] `migrate(db)` creates `products` and `locations` with the columns above
- [ ] `reorder_point` defaults to 0, and the database rejects bad SKUs, codes, names and reorder points
- [ ] `schema_migrations` records version 1, and a second `migrate` changes nothing
- [ ] A migration that fails part-way leaves no table and no `schema_migrations` row behind
- [ ] `createApp` migrates its database and foreign keys are on

## If you are stuck

- `db.exec(sql)` runs several statements in one string; `db.prepare(sql).get()` returns one row.
- `GLOB` is case-sensitive, unlike `LIKE`; `'*[^A-Z0-9-]*'` matches any string containing a character
  outside the set.
- Lessons: [Constraints and integrity](/lesson/sql-data/mutations-and-modeling/constraints-and-integrity),
  [Migrations and seeding](/lesson/data-access/transactions-lifecycle/migrations-seeding),
  [Schema integrity](/lesson/sql-advanced/schema-integrity/schema-integrity).
