## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Validate and normalize input once at the boundary, and return every field error in one 422 response with a stable shape. [Validating Input](/lesson/project-task-api/domain-model/validation)
2. One error format and one error-mapping middleware make every failure look the same to clients. [Routing & Error Mapping](/lesson/project-task-api/handlers/routing-errors)
3. Validate input against an allowlist schema at the boundary and copy only known fields; never spread req.body into a record (mass assignment). [Allowlists, Mass Assignment and Prototype Pollution](/lesson/auth-flows/untrusted-input/allowlist-validation)

## Goal

Right now a request without a title crashes into a database constraint and the client gets an HTML
error page. In this step every failure, whoever caused it, gets a JSON answer in one format that a
client can rely on.

## The error format

Every response with a 4xx or 5xx status has this body:

```json
{ "error": { "code": "validation_failed", "message": "The request is not valid.",
             "details": [{ "field": "title", "message": "Title is required." }] } }
```

- `code` is a stable identifier for programs. `message` is a sentence for people.
- `details` is only present when there is more to say. For `validation_failed` it is a list with one
  `{ field, message }` entry per broken field.

| Situation | Status | `code` |
|---|---|---|
| A field is wrong (the body was read, and a field breaks a rule) | 422 | `validation_failed` |
| The body is not a JSON object (an array, a string) | 400 | `validation_failed` |
| The body is not valid JSON | 400 | `invalid_json` |
| No such route, or no such task | 404 | `not_found` |
| Anything unexpected (a bug, the database is gone) | 500 | `internal` |

## Validation rules for `POST /tasks`

| Field | Rule |
|---|---|
| body | Must be a JSON object. An array cannot be read as a task: 400 `validation_failed`. |
| `title` | Required text. After trimming: 1 to 200 characters. |
| `description` | Optional text, at most 2000 characters. |
| `priority` | Optional: `low`, `medium` or `high`. |
| `dueDate` | Optional: `null`, or a date that exists, written `YYYY-MM-DD`. `2026-02-30` is invalid. |
| `tags` | Optional list of text. Clean it up first: trim each tag, lowercase it, drop duplicates. Then: at most 10 tags, each 1 to 30 characters. |

Report every problem in one response. A client that sends four broken fields gets four entries in
`details`, not one error at a time. When validation fails, nothing is stored.

## What to build

1. A validation function that takes the raw body and either returns clean input or reports all the
   problems. A good shape: it throws an error object that carries `status`, `code`, `message` and
   `details`.
2. An error-handling middleware, registered last with `app.use`. Express knows it is an error handler
   because it has four parameters: `(error, req, res, next)`. It turns your own errors into the format
   above. For a body that `express.json()` could not parse, `error.type` is `'entity.parse.failed'`.
   Everything else becomes a 500 with code `internal` and a fixed message. Log the real error with
   `console.error`, but send none of it to the client: no message, no stack, no SQL.
3. A catch-all middleware just before the error handler that answers 404 `not_found` for any request
   no route handled.
4. Change the 404 of `GET /tasks/:id` to the same format.

In Express 4 an error thrown inside a synchronous handler goes to the error handler by itself, so a
handler can simply `throw` and stop.

## Acceptance criteria

- [ ] A missing, blank or non-text title is a 422 `validation_failed` whose details name `title`
- [ ] Title over 200 or description over 2000 characters is rejected; exactly 200 and 2000 are accepted
- [ ] `priority` outside low, medium, high is rejected
- [ ] `dueDate` accepts a real `YYYY-MM-DD` date or `null`, and rejects `2026-02-30`, `01/11/2026` and numbers
- [ ] Tags are trimmed, lowercased and de-duplicated
- [ ] Tags are rejected when they are not a list of text, contain an empty tag or one over 30 characters, or number more than 10
- [ ] Four broken fields produce four entries in `details`
- [ ] Nothing is stored when validation fails
- [ ] An array body is `validation_failed`; a body that is not JSON is `invalid_json`
- [ ] Unknown routes and unknown tasks answer 404 `not_found` in the error format
- [ ] An unexpected failure answers 500 `internal` and leaks no details

## If you are stuck

- To check that a date exists: build `new Date(value + 'T00:00:00Z')` and compare
  `date.toISOString().slice(0, 10)` with the input. JavaScript turns February 30 into March 2, so the
  two differ.
- `[...new Set(list)]` drops duplicates and keeps the first of each.
- If your error handler is never called, check that it has exactly four parameters and that it is
  registered after the routes.
- Lessons: [Validating Input](/lesson/project-task-api/domain-model/validation),
  [Routing & Error Mapping](/lesson/project-task-api/handlers/routing-errors),
  [Error envelopes](/lesson/api-design/error-contracts/error-envelopes).
