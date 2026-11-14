# Task API

A task tracker REST API. Users sign up, sign in, and manage their own tasks. Built with Express and
`node:sqlite`; it needs Node 22.13 or newer and nothing else.

## Setup

```sh
npm start        # serves http://127.0.0.1:3000
npm test         # runs the tests in test/
```

Two environment variables change the defaults:

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Port to listen on |
| `DATABASE_FILE` | `tasks.db` | SQLite file; created and migrated on start |

## Authentication

Create an account, then trade the email and password for a session token. Sessions last 7 days.

```sh
curl -i -X POST http://127.0.0.1:3000/users \
  -H "Content-Type: application/json" \
  -d '{"email":"ana@example.com","password":"correct horse battery"}'

curl -X POST http://127.0.0.1:3000/sessions \
  -H "Content-Type: application/json" \
  -d '{"email":"ana@example.com","password":"correct horse battery"}'
# {"token":"q83v...","expiresAt":1763000000000}
```

Send the token with every `/tasks` request. The examples below assume it is in a shell variable:

```sh
TOKEN=q83v...
```

`DELETE /sessions/current` signs out and makes the token useless. Signing in again with a token in the
Authorization header ends that token's session too (the session rotates), so always keep the token
from the newest sign-in.

## Endpoints

| Method and path | What it does | Success |
|---|---|---|
| `GET /health` | Liveness check, no sign-in needed | 200 |
| `POST /users` | Create an account | 201 |
| `POST /sessions` | Sign in | 201 |
| `DELETE /sessions/current` | Sign out | 204 |
| `POST /tasks` | Create a task | 201 and a `Location` header |
| `GET /tasks` | List your tasks, one page at a time | 200 |
| `GET /tasks/:id` | Read one task | 200 |
| `PATCH /tasks/:id` | Change some fields | 200 |
| `DELETE /tasks/:id` | Move a task to the bin (`?permanent=true` removes it for good) | 204 |
| `POST /tasks/:id/restore` | Take a task out of the bin | 200 |
| `POST /projects` | Create a project | 201 and a `Location` header |
| `GET /projects` | List your projects | 200 |
| `GET /projects/:id` | Read one project (`?dryRun=delete` previews a delete) | 200 |
| `DELETE /projects/:id` | Delete an empty project | 204, or 409 `project_not_empty` |
| `POST /projects/:id/tasks` | Create a task at the end of the project | 201 and a `Location` header |
| `GET /projects/:id/tasks` | The project's tasks in their manual order | 200 |
| `GET /projects/:id/tasks/:taskId` | Read one task of the project | 200 |
| `POST /projects/:id/tasks/:taskId/move` | Move a task behind another one | 200 |

### Create a task

Only `title` is required.

```sh
curl -i -X POST http://127.0.0.1:3000/tasks \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Write report","priority":"high","dueDate":"2026-11-01","tags":["work"]}'
```

```json
{
  "id": 1, "ownerId": 1, "title": "Write report", "description": "",
  "status": "todo", "priority": "high", "dueDate": "2026-11-01", "tags": ["work"],
  "version": 1, "createdAt": 1762400000000, "updatedAt": 1762400000000, "completedAt": null
}
```

### List tasks

```sh
curl -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:3000/tasks?status=todo&tag=work&sort=title&order=asc&limit=10"
```

Query parameters: `status`, `priority`, `tag` filter; `sort` is `createdAt` (default), `updatedAt` or
`title`; `order` is `desc` (default) or `asc`; `limit` is 1 to 100 (default 20).

The answer is `{ "items": [...], "nextCursor": "..." }`. To get the next page, repeat the request with
`cursor` set to that value. `nextCursor` is `null` on the last page.

### Update a task

Send the `version` you last saw plus only the fields you want to change. `"dueDate": null` clears the
date.

```sh
curl -X PATCH http://127.0.0.1:3000/tasks/1 \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"version":1,"status":"done"}'
```

If someone else changed the task in the meantime the answer is `409` with code `version_conflict` and
the current version. Fetch the task again and retry.

### Delete and restore

```sh
curl -i -X DELETE http://127.0.0.1:3000/tasks/1 -H "Authorization: Bearer $TOKEN"
curl -X POST http://127.0.0.1:3000/tasks/1/restore -H "Authorization: Bearer $TOKEN"
```

### Projects and manual order

A task can live in a project. Project tasks are reached through their project: a task id from another
project answers 404, the same as an id that does not exist. They still show up in `GET /tasks`, and
`PATCH`, `DELETE` and restore work on them through `/tasks/:id` as before.

Inside a project, tasks keep the order people give them. Each one has a `rank`, an opaque string the
list is sorted by. Move a task with the id of the task it should follow (`null` moves it to the top)
and the version you last saw:

```sh
curl -X POST http://127.0.0.1:3000/projects/1/tasks/7/move \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"after":3,"version":2}'
```

A project with tasks cannot be deleted (delete policy *restrict*): the answer is `409` with code
`project_not_empty` and the counts in `details`. Ask first with
`GET /projects/:id?dryRun=delete`, which answers
`{ "action": "delete", "allowed": false, "blockers": { "tasks": 2, "deletedTasks": 1 } }` without
changing anything. Tasks in the bin count too, because a restore would bring them back.

## Errors

Every error has the same shape:

```json
{ "error": { "code": "validation_failed", "message": "The request is not valid.",
             "details": [{ "field": "title", "message": "Title is required." }] } }
```

| Status | Code | When |
|---|---|---|
| 400 | `validation_failed` | A query parameter does not parse, or the body is not a JSON object; `details` names it |
| 400 | `invalid_json` | The body is not JSON |
| 422 | `validation_failed` | A field of the body breaks a rule; `details` lists every problem |
| 401 | `unauthorized` | No token, or the session expired |
| 401 | `invalid_credentials` | Wrong email or password |
| 404 | `not_found` | No such route, or no such task among yours |
| 409 | `version_conflict` | The task changed since you loaded it |
| 409 | `email_taken` | An account with that email exists |
| 409 | `project_not_empty` | The project still has tasks; `details` has the counts |
| 500 | `internal` | A bug on the server |
