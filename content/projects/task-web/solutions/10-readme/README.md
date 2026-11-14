# Task web

A React front end for [task-api](../task-api): list, create, complete, edit, delete and restore
tasks, with filters in the URL, cursor pages and sign-in. No build step: `serve.mjs` compiles the
JSX with esbuild on every page load.

## Setup

1. Start task-api in its own folder: `npm start` (it listens on http://127.0.0.1:3000).
2. Start this app: `npm start`, then open http://127.0.0.1:5173.
   - `TASK_API_URL` says where task-api runs (default `http://127.0.0.1:3000`).
   - `PORT` changes the app's port (default 5173).
3. Create an account once with curl (the app has no sign-up screen yet):

   ```sh
   curl -X POST http://127.0.0.1:3000/users -H "Content-Type: application/json" -d '{"email":"ana@example.com","password":"correct horse battery"}'
   ```

Run the component tests with `npm test`. They render the app in jsdom with Testing Library
(`testing/harness.mjs`) against an in-memory fake of task-api (`test/fake-api.mjs`), so they need
neither a browser nor a running server.

## API

The browser calls `/api/...`; `serve.mjs` forwards that to task-api, so there is one origin and no
CORS setup. `src/api.js` is the only file that talks HTTP. It uses:

| Endpoint | Used for |
|---|---|
| `GET /tasks` | The list, with `status` and `cursor` in the query |
| `POST /tasks` | The "New task" form |
| `GET /tasks/:id` | Fetching the current version after a 409 |
| `PATCH /tasks/:id` | The checkbox and the edit form; always sends `version` |
| `DELETE /tasks/:id` | Delete (a soft delete) |
| `POST /tasks/:id/restore` | Undo |
| `POST /sessions` | Sign in; the answer holds the token |
| `DELETE /sessions/current` | Sign out |

Every failure becomes an `ApiError` with `status`, `code`, `message` and `details`: the
`{ "error": { ... } }` body when task-api sent one, a generic message for other error pages, and
status 0 when no answer arrived. An aborted request is passed on as the `AbortError` itself.

## Decisions

- **Optimistic updates for the checkbox.** Completing a task is frequent and almost never fails, so
  the checkbox changes at once and the server's answer (with the new version) replaces the row.
  If the server says no, the row goes back to what it was and an alert says why. Creating and
  editing are not optimistic: they can fail validation, and the form must show that on the field.
- **409 conflicts keep your text.** Every PATCH sends the version the change is based on. When
  task-api answers 409, someone else saved first: the edit form fetches the task as it is now,
  shows its current title, keeps what you typed and bases the next save on the new version. Saving
  again is a deliberate choice to overwrite; cancelling keeps their version. (task-api reports a
  stale version as 409 with the version in the body; an `If-Match` header with a 412 is the
  HTTP-native alternative and works the same way on the client.)
- **Undo instead of a confirm dialog.** Delete is a soft delete on the server, so it can be undone
  for real with `POST /tasks/:id/restore`. Undo is faster than "Are you sure?" and protects better,
  because people click through confirm dialogs without reading them.
- **The filter lives in the URL.** `?status=done` survives a reload, can be shared, and Back
  returns to the previous filter (`history.pushState` plus a `popstate` listener). Changing the
  filter aborts the request for the old one, so a slow answer can never overwrite the new list.
- **The session token lives in memory.** The client keeps it in a variable, so no other script can
  read it from `localStorage` and a reload signs you out. An HttpOnly cookie set by task-api would
  survive reloads and be out of reach of scripts too, but it needs CSRF protection and the
  server to set it; task-api uses bearer tokens, so the client sends `Authorization: Bearer`.
  Every sign-in replaces the token with the new one from the answer: task-api rotates the
  session, so a token held from before the sign-in no longer works.
- **Accessible by construction.** Forms are named (`aria-label`), fields have labels, errors are
  tied to their field with `aria-describedby` and `aria-invalid`, and status messages use
  `role="status"` or `role="alert"`. The tests find everything by role and label, which is also
  how a screen reader finds it.
