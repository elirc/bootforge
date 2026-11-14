## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. An optimistic update applies the change at once, keeps a snapshot, rolls back on failure and then reconciles with the server response (new version, real id). [Optimistic UI and Rollback](/lesson/react-patterns/server-state/optimistic-updates)
2. Optimistic list code must snapshot, apply, roll back on error, and reconcile with the response. [List Screens & Optimistic Updates](/lesson/read-react/crud-ui/list-screens)
3. Optimistic UI applies a change locally first, then reconciles with the server response or rolls back on error. [Optimistic UI & Reconciliation](/lesson/fullstack-crud/integration/optimistic-ui-sync)

## Goal

Completing a task should feel instant. Show the change before the server confirms it (an
optimistic update), and put things back honestly when the server says no.

## What to build

In `src/api.js`: `updateTask(id, version, changes)` sends `PATCH <baseUrl>/tasks/:id` with the
JSON body `{ ...changes, version }` and resolves to the updated task. task-api only applies a
PATCH that names the version it is based on (step 5 of task-api); the answer has the new version.

In each row, a checkbox named by the task's title, checked when the task is `done`:

```jsx
<input type="checkbox" id={`task-${task.id}`} checked={task.status === 'done'} onChange={() => onToggle(task)} />
<label htmlFor={`task-${task.id}`}>{task.title}</label>
```

When it is clicked:

1. Replace the task in the list at once with `{ ...task, status: next }` (`done` ↔ `todo`).
2. Send `updateTask(task.id, task.version, { status: next })`.
3. On success, replace the row with the task from the answer. It has the new version, which the
   next change needs; keeping your optimistic copy would send a stale version next time.
4. On failure, put the original task back and show an alert that says the change did not happen
   (include the `ApiError` message).

Update state immutably (`items.map(...)`), so React sees a new array.

## Acceptance criteria

- [ ] `updateTask` sends `PATCH <baseUrl>/tasks/:id` with the version and the changes
- [ ] Each task has a checkbox named by its title, checked when the task is done
- [ ] A toggle shows the new state at once, before the server answers
- [ ] When the server rejects a toggle, the checkbox goes back and an alert says why
- [ ] The next change uses the version from the server's last answer

## If you are stuck

- [Optimistic UI](/lesson/fullstack-crud/integration/optimistic-ui-sync) and
  [Optimistic UI and rollback](/lesson/react-patterns/server-state/optimistic-updates) cover the
  snapshot, apply, confirm or roll back sequence;
  [Immutable updates](/lesson/react-state/state-mechanics/immutable-updates) covers the array.
- If the second toggle gets a 409, you kept the optimistic copy instead of the server's answer.
