## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Undo through a soft delete and a restore window beats a confirmation dialog. [Undoable Deletes](/lesson/crud-lists/row-edits/undo-delete)
2. Update arrays and objects in state immutably (map, filter, spread, toSorted); the same reference means no re-render. [The Immutable Update Catalog](/lesson/react-state/state-mechanics/immutable-updates)
3. Pick the status by scenario: 201 with Location for create, 204 with no body, 400 malformed vs 422 invalid, 401 vs 403, 404, 409 conflict, 429 rate limited. [Status Codes](/lesson/http-rest/http/status-codes)

## Goal

Delete without "Are you sure?". task-api's delete is soft (step 6 of task-api), so it can be undone
for real. Undo is faster than a confirm dialog and protects better, because people click through
confirm dialogs without reading them.

## What to build

In `src/api.js`: `deleteTask(id)` sends `DELETE <baseUrl>/tasks/:id` (the answer is a 204 with no
body: resolve to `null` without calling `response.json()`), and `restoreTask(id)` sends
`POST <baseUrl>/tasks/:id/restore` and resolves to the restored task.

In each row, a button named `Delete <title>`. When it is clicked:

1. Send the delete. When it succeeds, remove the task from the list. Do not call
   `window.confirm`.
2. Show `<div role="status">Deleted “Write report”. <button>Undo</button></div>`.
3. **Undo** sends `restoreTask(id)` and puts the task back in its place (the list is newest first:
   sort by `createdAt`, then `id`, both descending). The message goes away.
4. If the delete fails, the task stays, an alert says why, and there is nothing to undo.

## Acceptance criteria

- [ ] `deleteTask` sends `DELETE <baseUrl>/tasks/:id`, and `restoreTask` sends `POST <baseUrl>/tasks/:id/restore`
- [ ] "Delete &lt;title&gt;" removes the task without a confirm dialog
- [ ] After a delete, a status message offers Undo, and Undo brings the task back on the server and in the list
- [ ] A failed delete keeps the task and shows an alert

## If you are stuck

- [Undo instead of confirm](/lesson/crud-lists/row-edits/undo-delete).
- If the restored task lands at the end of the list, sort after inserting it.
- An Undo that only puts the row back on screen is a bug: the server still has it deleted, and a
  reload would show the truth. The check looks at the server.
