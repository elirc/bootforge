## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Updates carry the version the client read and fail with 409 when it is stale, which prevents lost updates. [Update & Delete Handlers](/lesson/project-task-api/handlers/update-delete)
2. Clients send only the fields the user changed (a diff against the loaded original), so concurrent edits to other fields survive. [Sending Minimal Patches](/lesson/crud-updates/patch-semantics/minimal-patches)
3. An edit form copies server data into a draft once, tracks dirty fields, and resets when the record id changes. [Edit Forms: Drafts, Dirty State & Submit](/lesson/read-react/crud-ui/edit-forms)

## Goal

Two tabs, or two people, edit the same task. task-api refuses the second save with a
`409 version_conflict` instead of silently overwriting the first. Here the client handles that
answer well: nobody loses their work, and the person decides what wins.

## What to build

In `src/api.js`: `getTask(id, { signal } = {})` sends `GET <baseUrl>/tasks/:id`.

In each row, a button named `Edit <title>` (for example `aria-label={`Edit ${task.title}`}`, so a
screen reader user hears which task it edits). It replaces the row with a form:

- `<form aria-label="Edit task">` with a field labelled **Title**, filled in with the current
  title, a **Save** button and a **Cancel** button.
- **Save** sends `updateTask(id, version, { title })` with the version of the task the form was
  opened with. On success, the row shows the new title and the form closes.
- **Cancel** closes the form and sends nothing.
- **On a 409:** fetch the task again with `getTask`. Then:
  - show an alert that says the task **changed** (use that word) and shows the title that is on
    the server now, so the person can compare;
  - keep the form open with what they typed;
  - base the next save on the version you just fetched. Saving again is now a deliberate
    choice to overwrite; Cancel keeps the other version.
- Show other errors (a 422 on the title, a blank title) on the field, as in step 3.

### A note on conventions

task-api sends the version in the body and answers a stale one with 409. Many APIs use the HTTP
headers for the same idea: the client sends `If-Match: <etag>` and a stale write gets
`412 Precondition Failed`. The client logic is identical; only where the version travels differs.

## Acceptance criteria

- [ ] `getTask` sends `GET <baseUrl>/tasks/:id` and resolves to the task
- [ ] "Edit &lt;title&gt;" opens a form named "Edit task" with the title filled in
- [ ] Save sends the version the form was opened with, and the list shows the new title
- [ ] A 409 says the task changed, shows its current title, keeps your text, and fetches the latest version
- [ ] Saving again after a conflict sends the new version and succeeds
- [ ] Cancel closes the form without a request

## If you are stuck

- [Inline edit](/lesson/crud-lists/row-edits/inline-edit) shows the row-becomes-a-form pattern;
  [Update and delete handlers](/lesson/project-task-api/handlers/update-delete) shows the server
  side of the version check; [ETags](/lesson/api-design/evolution-robustness/idempotency-etags)
  shows the header variant.
- Keep the version in the form's own state (it changes after a conflict) rather than reading it
  from the `task` prop each time.
