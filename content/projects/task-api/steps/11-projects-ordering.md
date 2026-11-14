## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Load and change children through their parent and tenant (WHERE project_id = ? AND tenant_id = ?), never by child id alone. [Scoping Children to Parents](/lesson/crud-relations/parent-child/scoped-children)
2. Choose cascade, restrict or set-null per relation from the domain, and show the delete's impact before it runs. [Delete Policies and Impact](/lesson/crud-relations/parent-child/delete-policies)
3. Fractional rank keys insert between any two items without renumbering; key length grows and needs rebalancing. [Fractional Rank Keys](/lesson/crud-relations/ordering/rank-keys)

## Goal

Tasks get a parent. People group tasks into projects and put a project's tasks in their own order by
dragging them around. That brings three problems that every nested resource has: a child must only
be reachable through its parent, deleting the parent needs a policy, and a manual order must survive
two people moving things at the same time.

Everything from steps 1 to 10 keeps working unchanged: `/tasks` answers exactly as before.

## What to build

### Migration 4

Add one entry to the end of your migrations array (never edit one that has run):

- a `projects` table: `id INTEGER PRIMARY KEY AUTOINCREMENT`, `owner_id INTEGER NOT NULL REFERENCES users(id)`,
  `name TEXT NOT NULL` (1 to 100 characters), `created_at` and `updated_at`;
- two new columns on `tasks`: `project_id INTEGER REFERENCES projects(id)` (`NULL` for a task in no
  project) and `rank TEXT`;
- an index on `tasks` whose first column is `project_id`. `(project_id, rank)` serves both "the tasks
  of project 7" and "in their order"; make it `UNIQUE ... WHERE project_id IS NOT NULL` and the database
  itself refuses two tasks in the same place.

`db.exec` runs several statements in one string, and your runner already wraps a migration in a
transaction. SQLite only enforces `REFERENCES` after `PRAGMA foreign_keys = ON` (per connection, outside
a transaction); turning it on in `migrate` is a good second line of defence.

### Projects

| Route | Answer |
|---|---|
| `POST /projects` with `{ "name" }` | `201` with `{ id, ownerId, name, createdAt, updatedAt }` and a `Location` header. A blank or missing name (after trimming) is a 422 `validation_failed` naming `name`. |
| `GET /projects` | `200 { "items": [...] }`, only your projects. |
| `GET /projects/:id` | `200` with the project. |
| `GET /projects/:id?dryRun=delete` | The **impact preview**: `200 { "action": "delete", "allowed": false, "blockers": { "tasks": 2, "deletedTasks": 1 } }`. It changes nothing. Any other `dryRun` value is a 400 naming `dryRun`. |
| `DELETE /projects/:id` | `204` when no task points at the project; otherwise `409` with code `project_not_empty` and `details` equal to the preview's `blockers`. |

The delete policy is **restrict**: a project with tasks cannot be deleted. Tasks in the bin count
(`deletedTasks`), because restoring one would bring back a task whose project is gone. Cascade would
be the wrong choice here: one click would silently delete every task in the project. The preview lets
a client say "Delete Launch? It still has 2 tasks and 1 in the bin" before it tries.

Do the count and the delete in one transaction (`BEGIN IMMEDIATE`), so a task created in between
cannot end up pointing at nothing.

### Tasks inside a project

| Route | Answer |
|---|---|
| `POST /projects/:id/tasks` | Creates a task in the project, validated exactly like `POST /tasks`, placed **at the end** of the order. `201` with a `Location` of `/projects/:id/tasks/:taskId`. |
| `GET /projects/:id/tasks` | `200 { "items": [...] }`: the project's visible tasks, sorted by `rank` (then `id`). |
| `GET /projects/:id/tasks/:taskId` | `200` with the task. |
| `POST /projects/:id/tasks/:taskId/move` with `{ "after", "version" }` | Moves the task directly after the task whose id is `after` (`null`: to the top). `200` with the moved task. |

Through these routes a task has two extra fields, `projectId` and `rank`. Through `/tasks` it keeps
the exact shape it had, so clients written against steps 3 to 10 see no change; project tasks are
listed by `GET /tasks` and can be updated, deleted and restored through `/tasks/:id` as before.

**Scope through the parent.** Every query here has `WHERE project_id = ? AND owner_id = ?`. A task id
that belongs to another project, or to no project, answers 404 through the wrong URL, just like an id
that does not exist. Another person's project answers 404 on every route, and nothing gets created in it.

**A move is an update.** It needs the task's current `version` (409 `version_conflict` with
`currentVersion` otherwise, as for `PATCH`), and it bumps the version. `after` must be another visible
task of the same project; itself, a task in the bin or a task of another project is a 422 naming
`after`. A missing or non-integer `version` is a 422 naming `version`.

### Manual order with rank keys

The request names a neighbour ("after task 12"), not an index ("position 3"): an index computed from
a list the client loaded a minute ago points somewhere else once someone else has moved a task.

Store the order as **fractional rank keys**: strings compared byte by byte, where there is always a
key between two keys. A move then writes exactly one row:

```js
// lower = the rank of the `after` task (null for the top)
// upper = the smallest rank in the project above `lower`, leaving out the task being moved
rank = keyBetween(lower, upper);
```

Use the `keyBetween(a, b)` you wrote in the Fractional Rank Keys lesson (digits `0-9a-z`, never ending
in `0`). Look for `upper` among **all** rows of the project, the bin included, or a moved task can land
on the rank of a deleted one. A new task gets `keyBetween(highest rank in the project, null)`.

Why not integers? `position = after.position + 1` puts two moved tasks on the same number. Gapped
integers (1000, 2000, ...) halve the gap on every move into the same spot and need a renumbering
pass; floating-point midpoints run out of digits after about 52 halvings. Rank keys only get longer;
a real product rebalances a list when its longest key passes a limit.

### Document it

Add the new routes, the dry run and `project_not_empty` to README.md.

## Acceptance criteria

- [ ] Migration 4 adds a `projects` table, and `tasks` gets `project_id` and `rank` with an index led by `project_id`
- [ ] `POST /projects` answers 201 with a Location; a blank name is a 422; `GET /projects` lists only yours
- [ ] Another user's project answers 404 on every route, and nothing is created in it
- [ ] `POST /projects/:id/tasks` creates a task, validated like `POST /tasks`, at the end of the order
- [ ] A task fetched through the wrong project, or a task in no project, answers 404
- [ ] Deleting a project with tasks answers 409 `project_not_empty`, the dry run shows the same counts, and nothing is deleted; an empty project deletes with 204
- [ ] A move puts the task directly after the named task (or first with `after: null`) and bumps its version
- [ ] A move needs the current version, and `after` must be another visible task of the same project
- [ ] Two concurrent moves into the same gap both land, with distinct ranks
- [ ] After 60 moves between the same two neighbours the ranks are still distinct and the order exact
- [ ] Project tasks still work through `/tasks`: read, update with the new version, soft delete
- [ ] README.md documents the project routes, the dry run and `project_not_empty`

All checks of steps 1 to 10 keep passing, including your step 9 tests (they run against a reference
that has this step too).

## Try it

```sh
curl -X POST http://127.0.0.1:3000/projects -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"name":"Launch"}'
curl -X POST http://127.0.0.1:3000/projects/1/tasks -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"title":"Draft"}'
curl -X POST http://127.0.0.1:3000/projects/1/tasks/2/move -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"after":null,"version":1}'
curl "http://127.0.0.1:3000/projects/1?dryRun=delete" -H "Authorization: Bearer $TOKEN"
```

## If you are stuck

- Put the project routes in their own router and mount it like the tasks router:
  `app.use('/projects', requireAuth({ db, now }), projectsRouter({ db, now }))`. Nested paths such as
  `/:id/tasks/:taskId/move` work in one router.
- A small `projectOf(req)` helper that loads the project or throws a 404 keeps every route short and
  makes it impossible to forget the parent check.
- `SELECT COUNT(*) - COUNT(deleted_at) AS tasks, COUNT(deleted_at) AS deletedTasks FROM tasks WHERE project_id = ?`
  gives both counts in one query (`COUNT(column)` skips NULLs).
- The smallest rank above `lower`: `SELECT MIN(rank) FROM tasks WHERE project_id = ? AND id != ? AND (? IS NULL OR rank > ?)`.
- Reuse the task mapper from your repository so a task looks the same everywhere, then add
  `projectId` and `rank` for the project routes only.
- Lessons: [Scoping Children to Parents](/lesson/crud-relations/parent-child/scoped-children),
  [Delete Policies and Impact](/lesson/crud-relations/parent-child/delete-policies),
  [Manual Ordering with Positions](/lesson/crud-relations/ordering/positions),
  [Fractional Rank Keys](/lesson/crud-relations/ordering/rank-keys),
  [Migrations & Repeatable Setup](/lesson/fullstack-crud/data-layer/migrations-thinking).
