## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Soft deletes need a default scope on every read and unique indexes that ignore deleted rows (partial index). [Soft deletes and query scopes](/lesson/data-access/transactions-lifecycle/soft-deletes-scopes)
2. Check that every read path filters soft-deleted rows, and that restore and unique constraints still work. [Idempotent Writes & Soft Deletes](/lesson/read-node/crud-ops/idempotency)
3. Every UPDATE and DELETE has a WHERE on the id (and owner), and you check the changed-row count or RETURNING to answer 404. [INSERT, UPDATE, DELETE, RETURNING](/lesson/sql-data/mutations-and-modeling/insert-update-delete)

## Goal

Add delete, the forgiving way. A deleted task goes to a bin: it disappears from the API but stays in
the database, so it can be restored. A second option removes it for good. You also write your second
migration, which is the first time your migration runner has to upgrade a database that already has
data in it.

## What to build

### A new migration

Add a second entry to your migrations array:

```sql
ALTER TABLE tasks ADD COLUMN deleted_at INTEGER
```

Do not edit migration 1. Databases that already ran it (your own `tasks.db`, for one) will never run it
again; they only pick up new entries. `deleted_at` is `NULL` for a live task and a timestamp for a
task in the bin.

### `DELETE /tasks/:id`

- Sets `deleted_at` to `now()`, bumps `version` and sets `updated_at`. The row stays.
- Answers `204` with no body.
- From then on the task does not exist for the rest of the API: `GET`, `PATCH` and a second `DELETE`
  all answer 404 `not_found`.

The safest way to get that last point right is to put `deleted_at IS NULL` into the one place that
defines which rows a normal query may see, instead of remembering it in every query.

### `DELETE /tasks/:id?permanent=true`

- Removes the row from the table. Answers `204`.
- Works on a live task and on a task that is already in the bin.
- 404 `not_found` when there is no such row.

### `POST /tasks/:id/restore`

- Takes a task out of the bin: `deleted_at` back to `NULL`, `version` up by one, `updated_at` set.
- Answers `200` with the task.
- 404 `not_found` when the task does not exist or is not in the bin.

Why bump the version on delete and restore? They are changes. A client that still holds the task at
its old version should get a conflict when it tries to save, not overwrite a task that was deleted and
restored in between.

## Acceptance criteria

- [ ] `DELETE /tasks/:id` answers 204 with an empty body
- [ ] After a delete, GET, PATCH and a second DELETE answer 404 `not_found`
- [ ] The row is still in the table, with `deleted_at` set from the injected clock
- [ ] `POST /tasks/:id/restore` answers 200 with the task, a higher version and a new `updatedAt`; GET works again
- [ ] Restore answers 404 for a task that is not deleted or does not exist
- [ ] `?permanent=true` removes the row, for live and for binned tasks, and 404s for unknown ids
- [ ] `migrate` adds `deleted_at` to a database that only has migration 1, keeps its rows, and records version 2

## Try it

Start the server with the `tasks.db` you already have. It must upgrade without complaint, and your
old tasks must still be there.

```sh
curl -i -X DELETE http://127.0.0.1:3000/tasks/1
curl -i http://127.0.0.1:3000/tasks/1
curl -i -X POST http://127.0.0.1:3000/tasks/1/restore
```

## If you are stuck

- `res.status(204).end()` sends a response without a body.
- Query string values are text: compare `req.query.permanent === 'true'`.
- If the migration check fails with "duplicate column name", your runner is running migration 2 on
  every start. If it fails with "table tasks already exists", it is re-running migration 1.
- Lessons: [Soft deletes and scopes](/lesson/data-access/transactions-lifecycle/soft-deletes-scopes),
  [Update & Delete Handlers](/lesson/project-task-api/handlers/update-delete).
