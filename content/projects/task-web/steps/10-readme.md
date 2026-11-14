## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Tell a project story as context, constraints, the decision and its alternatives, your role, the outcome with numbers, and what you would change. [Structuring an architecture story](/lesson/design-leveling/project-deep-dive/project-story)
2. Do not keep auth tokens or secrets in localStorage; any XSS can read them. [How localStorage Really Behaves](/lesson/dom-browser/storage/storage-semantics)
3. Optimistic UI applies a change locally first, then reconciles with the server response or rolls back on error. [Optimistic UI & Reconciliation](/lesson/fullstack-crud/integration/optimistic-ui-sync)

## Goal

Write the README a reviewer reads before your code: how to run it, what it needs from the API,
and the decisions you made and why. In an interview, this is the page you talk through.

## What to write

Replace `README.md` with sections whose headings contain these words:

- **Setup:** how to start task-api and this app side by side (`npm start` in each), the
  `TASK_API_URL` and `PORT` variables `serve.mjs` reads, where the app runs
  (http://127.0.0.1:5173), and `npm test`.
- **API:** every endpoint the app calls, written as `METHOD /path` with `:id` for the task id:
  `GET /tasks`, `POST /tasks`, `GET /tasks/:id`, `PATCH /tasks/:id`, `DELETE /tasks/:id`,
  `POST /tasks/:id/restore`, `POST /sessions`, `DELETE /sessions/current`. Say how errors reach
  the UI (the `ApiError`).
- **Decisions:** one short paragraph each on
  - **optimistic** updates: which actions are optimistic, which are not, and what happens when the
    server says no;
  - the **409** conflict: what the person sees and what wins;
  - **undo** instead of a confirm dialog;
  - where the session **token** lives and what that choice costs (compare memory, `localStorage`
    and an `HttpOnly` cookie).

Keep `package.json`'s `start` script (`node serve.mjs`) and `test` script (`node --test`).

## Acceptance criteria

- [ ] README.md has sections for setup, the API it needs, and decisions
- [ ] Setup explains how to run the app next to task-api, and how to test it
- [ ] The API section lists every endpoint the app calls
- [ ] The decisions section explains optimistic updates, conflicts, undo and where the token lives
- [ ] package.json has start and test scripts

## When you are done

Export the build log from the Projects page (or run `bf log`): one row per step with its date,
checks and commit. Together with this README it is the story of the project for a portfolio.

## If you are stuck

- Write for someone who has never seen the project and has ten minutes.
- [Projects](/lesson/engineering-practice/practice/projects) covers what reviewers look for.
