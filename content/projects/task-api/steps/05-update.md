## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. In a PATCH body, an absent field means keep, null means clear, and a value means set; test presence with Object.hasOwn or `in`, never truthiness. [Absent, null, and a Value](/lesson/crud-updates/patch-semantics/absent-null-value)
2. Validate both the patch (known fields, types) and the merged record (cross-field rules), and reject unknown fields. [Absent, null, and a Value](/lesson/crud-updates/patch-semantics/absent-null-value)
3. Updates carry the version the client read and fail with 409 when it is stale, which prevents lost updates. [Update & Delete Handlers](/lesson/project-task-api/handlers/update-delete)

## Goal

Let clients change a task, and make sure two people editing the same task cannot silently overwrite
each other. This is what the `version` column has been waiting for.

## The problem

Ana and Ben both load task 7 at version 3. Ana renames it. Ben, still looking at the old data, changes
the priority and saves. If the server just writes what it is told, one of two bad things happens:
with a full replace Ben's save undoes Ana's rename; and even with a partial update Ben has now changed
a task he never saw in its current state.

The fix is optimistic concurrency. Every edit says which version it was based on. The server applies
it only if the task is still at that version, and otherwise answers `409 Conflict` so the client can
reload and try again.

## What to build: `PATCH /tasks/:id`

The body is `{ "version": <number>, ...fields }`.

- `version` is required and must be a whole number, otherwise 422 `validation_failed` naming `version`.
- The client may change `title`, `description`, `priority`, `dueDate`, `tags` and `status`. Each field
  follows the same rules as on create; `status` must be `todo`, `doing` or `done`.
- **Only fields that are present change.** A field that is absent keeps its value. `"dueDate": null`
  is present: it clears the date. Absent and `null` are different things.
- Other fields (`id`, `ownerId`, `createdAt`, `completedAt`, ...) are ignored.
- If `version` is not the task's current version: `409` with code `version_conflict` and
  `"details": { "currentVersion": <the version the task has now> }`. Nothing changes.
- On success: `version` goes up by one, `updatedAt` becomes `now()`, and the answer is `200` with the
  full updated task.
- `completedAt` follows the status. When the status changes to `done` it becomes `now()`. When the
  status changes away from `done` it becomes `null`. An edit that does not change the status leaves it alone.
- An unknown id is a 404 `not_found`, as before.

### Make the check and the write one statement

Do not rely only on "read the task, compare versions in JavaScript, then update". Put the version in
the `WHERE` clause:

```sql
UPDATE tasks SET title = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?
```

and look at `result.changes`. If it is 0, the row was not at that version and nothing was written. The
database does the comparison and the write together, so the rule holds even when two requests arrive
at the same moment.

Build the `SET` list from the fields that are present. The column names must come from your own code
(a fixed map from field name to column name), never from the request.

## Acceptance criteria

- [ ] PATCH changes only the fields it sends, bumps `version`, sets `updatedAt`, and the change is stored
- [ ] A missing or non-integer `version` is a 422 naming `version`
- [ ] An old version is a 409 `version_conflict` with `details.currentVersion`, and the task is unchanged
- [ ] A version higher than the current one is also a conflict
- [ ] After a conflict, a retry with the current version succeeds and keeps the other edit
- [ ] `completedAt` is set when the task becomes done, kept while it stays done, cleared when it leaves done
- [ ] `"dueDate": null` clears the date; a new `tags` list replaces the old one and is cleaned up
- [ ] Invalid fields are a 422 and change nothing
- [ ] `id`, `ownerId`, `createdAt` and `completedAt` in the body are ignored
- [ ] PATCH on an unknown task is a 404 `not_found`

## Try it

```sh
curl -X PATCH http://127.0.0.1:3000/tasks/1 -H "Content-Type: application/json" -d '{"version":1,"status":"done"}'
```

Run it twice. The second answer is the 409.

## If you are stuck

- To tell "absent" from "null", test `body.dueDate !== undefined`, not `body.dueDate` or `??`.
- Reuse your create validation: the per-field rules are the same, only "title is required" differs.
- Lessons: [Status Transitions & Patches](/lesson/project-task-api/domain-model/status-rules),
  [Absent, null, value](/lesson/crud-updates/patch-semantics/absent-null-value),
  [Update & Delete Handlers](/lesson/project-task-api/handlers/update-delete).
