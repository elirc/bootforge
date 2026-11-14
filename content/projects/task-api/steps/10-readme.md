## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Handlers map outcomes to the house conventions: 201 + Location on create, 204 on delete, 404 for missing-or-not-yours, 409 on a stale version, 400 vs 422 as the house page says. [Create & Read Handlers](/lesson/project-task-api/handlers/create-read)
2. Tell a project story as context, constraints, the decision and its alternatives, your role, the outcome with numbers, and what you would change. [Structuring an architecture story](/lesson/design-leveling/project-deep-dive/project-story)
3. Query parameters are a public contract: documented names, defaults, maximums (limit <= 100) and rejection of unknown keys. [Query Parameters as Contracts](/lesson/api-design/resource-modeling/query-contracts)

## Goal

An API that only its author can use is not finished. Write the README that lets someone else (or you,
in six months) start the server and make their first successful request in five minutes.

## What to build

Replace the placeholder `README.md`. It needs these sections; the headings may say more, but must
contain the word shown.

### Setup

How to start the server (`npm start`) and run the tests (`npm test`), and the two environment
variables `src/server.js` reads: `PORT` and `DATABASE_FILE`, with their defaults.

### Endpoints

Every route, written as `METHOD /path`, with one line on what it does:

`GET /health`, `POST /users`, `POST /sessions`, `DELETE /sessions/current`, `POST /tasks`,
`GET /tasks`, `GET /tasks/:id`, `PATCH /tasks/:id`, `DELETE /tasks/:id`, `POST /tasks/:id/restore`.

Then show the API in use with `curl` commands inside fenced code blocks. Include at least:

- creating an account (`POST /users`) and signing in (`POST /sessions`);
- creating a task, with the `Content-Type: application/json` and `Authorization: Bearer` headers;
- listing with a query string, for example `/tasks?status=todo&limit=10`;
- a `PATCH` that sends `version`;
- a `DELETE`.

Explain the list parameters (`status`, `priority`, `tag`, `sort`, `order`, `limit`, `cursor`) and how
`nextCursor` leads to the next page.

### Errors

One example of the error body, so readers see the `{ "error": { "code", "message" } }` shape, and a
list of every code the API can return: `validation_failed`, `invalid_json`, `unauthorized`,
`invalid_credentials`, `not_found`, `version_conflict`, `email_taken`, `internal`. Say what a client
should do when it gets a 409.

## Test your own examples

Start the server and run every command you wrote, in order, in a fresh terminal. Documentation that
was never run is usually wrong in a small way: a missing header, a wrong quote. Paste a real response
below at least one command.

A line may end with `\` to continue on the next line; the check joins those lines.

## Acceptance criteria

- [ ] `README.md` has headings containing "Setup", "Endpoints" and "Errors", and no placeholder text
- [ ] Setup mentions `npm start`, `npm test`, `PORT` and `DATABASE_FILE`
- [ ] All ten endpoints are listed as `METHOD /path`
- [ ] curl examples cover sign-up, sign-in and creating a task with both headers and a title
- [ ] curl examples cover a list with a query string, a PATCH with `version`, and a DELETE
- [ ] The list parameters and `nextCursor` are explained
- [ ] The error shape is shown, every error code is listed, and the 409 is explained
- [ ] `package.json` still has the `start` and `test` scripts

When this passes, commit: the API is documented. One more step adds projects and a manual task order.

## If you are stuck

- Keep the token in a shell variable so the examples stay readable: `TOKEN=...` and then
  `-H "Authorization: Bearer $TOKEN"`.
- A Markdown table is a quick way to list endpoints and error codes.
- Lessons: [Choosing status codes](/lesson/api-design/error-contracts/choosing-status-codes),
  [npm, package.json and scripts](/lesson/node-core/workbench/npm-and-scripts).
