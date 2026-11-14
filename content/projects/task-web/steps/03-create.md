## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Validate and normalize input once at the boundary, and return every field error in one 422 response with a stable shape. [Validating Input](/lesson/project-task-api/domain-model/validation)
2. Hunt form bugs by checking the submit path: preventDefault, a disabled state while submitting, the error display, and which state the submit actually reads. [Bug Hunt: A Checkout Form](/lesson/read-react/identity/checkout-hunt)
3. After a mutation, invalidate or update every cached query whose result it changed; staleTime and refetch-on-focus decide how fresh the rest is. [Server State: Query Keys and a Shared Cache](/lesson/react-patterns/server-state/query-cache)

## Goal

Add tasks from a form that tells the learner what is wrong, on the field that is wrong, in a way a
screen reader announces too, and that cannot send the same task twice.

## What to build

In `src/api.js`: `createTask(fields)` sends `POST <baseUrl>/tasks` with the JSON body and the
header `Content-Type: application/json`, and resolves to the created task (the 201 answer).

In the app, a form:

```jsx
<form aria-label="New task" onSubmit={submit} noValidate>
  <label htmlFor={id}>Title</label>
  <input id={id} aria-invalid={...} aria-describedby={...} />
  <p id={errorId}>{error}</p>
  <button type="submit">Add task</button>
</form>
```

1. **Client-side check:** a title that is blank after `trim()` shows an error and sends nothing.
2. **Accessible errors:** while the field has an error, it has `aria-invalid="true"` and
   `aria-describedby` pointing at the element that holds the message. Screen readers read the
   message when the field gets focus. (`useId()` gives you a unique id.)
3. **Server errors on the field:** task-api answers a body with a bad field with
   `422 { "error": { "code": "validation_failed", "details": [{ "field": "title", "message": ... }] } }`.
   Show the `details` message for `title` on the Title field the same way. The server is the
   authority: it has rules the browser does not know about.
4. **Success:** add the task from the 201 answer to the top of the list (the list is newest first)
   and clear the field. Do not load the whole list again: the answer already has the task.
5. **No double submit:** disable the button while the request runs. Also guard the handler with a
   ref, because two clicks in the same frame both see the old state.

Keep what the learner typed when the server rejects it.

## Acceptance criteria

- [ ] `createTask` sends `POST <baseUrl>/tasks` with a JSON body and resolves to the created task
- [ ] The "New task" form has a field labelled "Title" and an "Add task" button
- [ ] A blank title shows an error on the field and sends nothing
- [ ] A valid title is created, shown in the list, and the field is cleared
- [ ] A 422 from the server is shown on the field it names
- [ ] The button is disabled while the task is being created, so a double click sends one request

## If you are stuck

- [Controlled forms](/lesson/react-fundamentals/lists-and-state-concepts/controlled-forms-logic),
  [Accessible errors](/lesson/forms-ux/error-ux/accessible-errors) and
  [Server errors](/lesson/forms-ux/async-validation/server-errors).
- `noValidate` on the form turns off the browser's own popups, so your messages are the only ones.
- If the check says the field has no label, the `<label htmlFor>` must match the input's `id`.
