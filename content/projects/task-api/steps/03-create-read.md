## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. A repository exposes domain methods (findById, listByOwner) and hides SQL, so handlers never build queries. [A repository over real SQLite](/lesson/data-access/repositories/repository-basics)
2. Repository methods use bound parameters and return mapped domain objects. [The Task Repository](/lesson/project-task-api/persistence/repository)
3. Handlers map outcomes to the house conventions: 201 + Location on create, 204 on delete, 404 for missing-or-not-yours, 409 on a stale version, 400 vs 422 as the house page says. [Create & Read Handlers](/lesson/project-task-api/handlers/create-read)

## Goal

Store a task and read it back. This step sets up the three layers the rest of the project fills in:
a route that speaks HTTP, a repository that speaks SQL, and a mapping between database rows and the
JSON the API returns.

## What to build

Add `app.use(express.json())` so request bodies are parsed, then two routes.

### `POST /tasks`

- Reads `title`, `description`, `priority`, `dueDate` and `tags` from the JSON body. Only `title` is
  required. Trim the title.
- Everything else is decided by the server: `status` is `'todo'`, `version` is `1`, `createdAt` and
  `updatedAt` are `now()`, `completedAt` is `null`, `ownerId` is `null` for now.
- Missing fields get the defaults: `description: ''`, `priority: 'medium'`, `dueDate: null`, `tags: []`.
- Answers `201` with the stored task as JSON and a `Location` header with its path, for example
  `Location: /tasks/7`.

Copy the named fields out of the body one by one. Never write `{ ...req.body }` into the database: a
client could then send `ownerId`, `status: 'done'` or `version: 99` and you would store it.

### `GET /tasks/:id`

- Answers `200` with the task.
- Answers `404` when there is no task with that id. `req.params.id` is text: `/tasks/abc` and
  `/tasks/1.5` are also a 404, not a crash.

### The JSON shape

The API always returns a task in this shape, in camelCase, with `tags` as a real array:

```json
{ "id": 1, "ownerId": null, "title": "Write report", "description": "", "status": "todo",
  "priority": "medium", "dueDate": null, "tags": [], "version": 1,
  "createdAt": 1750000000000, "updatedAt": 1750000000000, "completedAt": null }
```

The table uses snake_case and stores `tags` as JSON text. Write one function that turns a row into
this object and use it everywhere, so column names never leak into responses.

### Suggested layout

- `src/tasks.js`: the repository. Functions like `createTask(db, ownerId, input, now)` and
  `getTask(db, ownerId, id)` that run SQL and return task objects. No `req` or `res` in here.
- `src/routes.js`: a function that returns an `express.Router()` with the task routes, mounted in
  `createApp` with `app.use('/tasks', ...)`.

The checks only look at HTTP behaviour and at the `tasks` table, so you may organise files differently.

## Acceptance criteria

- [ ] `POST /tasks` answers 201 with the new task and a `Location` header
- [ ] A new task gets the defaults from the model
- [ ] `title` (trimmed), `description`, `priority`, `dueDate` and `tags` from the body are stored
- [ ] `createdAt` and `updatedAt` come from the injected clock
- [ ] `id`, `ownerId`, `status`, `version`, `createdAt` and `completedAt` in the body are ignored
- [ ] The task is a row in SQLite, with `tags` as JSON text
- [ ] `GET /tasks/:id` returns exactly what `POST` returned
- [ ] `GET /tasks/:id` answers 404 for an unknown id and for an id that is not a whole number

## Try it

```sh
curl -i -X POST http://127.0.0.1:3000/tasks -H "Content-Type: application/json" -d '{"title":"Write report","tags":["work"]}'
curl http://127.0.0.1:3000/tasks/1
```

On Windows PowerShell, use `curl.exe` and escape the inner quotes, or run the commands in Git Bash.

## If you are stuck

- `result.lastInsertRowid` from `.run(...)` is the new id. Wrap it in `Number(...)`.
- `res.status(201).location('/tasks/7').json(task)` sets all three parts of the response.
- A body of `undefined` in the handler means `express.json()` is missing, or the request has no
  `Content-Type: application/json` header.
- Lessons: [The Task Model](/lesson/project-task-api/domain-model/task-model),
  [The Task Repository](/lesson/project-task-api/persistence/repository),
  [Create & Read Handlers](/lesson/project-task-api/handlers/create-read).
