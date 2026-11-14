## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. A hook that fetches, subscribes or starts timers returns a cleanup and lists every reactive value it reads as a dependency. [Writing Custom Hooks](/lesson/react-patterns/hook-runtime/custom-hooks)
2. Effects run after commit, their cleanup runs before the next run and on unmount, and Strict Mode runs them twice in development to expose missing cleanup. [Effects, Dependencies & Cleanup](/lesson/read-react/render-model/effects)
3. A typed API client is only as safe as its response parsing; an unchecked `as T` on response.json() hides contract drift. [Bug Hunt: A Typed API Client](/lesson/read-ts/typed-apps/client-hunt)

## Goal

This is the first place the curriculum joins the front end and the back end: a React app for the
task-api you built (or are building). In this step you write the one module that talks HTTP,
`src/api.js`, and show the list of tasks.

## What you start with

- `serve.mjs` is finished. `npm start` serves the app on http://127.0.0.1:5173, compiles the JSX
  with esbuild on every page load, and forwards `/api/*` to task-api (`TASK_API_URL`, default
  `http://127.0.0.1:3000`). The browser only talks to one origin, so there is no CORS to set up.
- `src/main.jsx` creates the client with `createClient({ baseUrl: '/api' })` and renders
  `<App client={client} />`. App never calls `fetch` itself: it gets the client handed in, which is
  what lets the checks (and, in step 9, your own tests) give it a fake server.
- `testing/harness.mjs` sets up jsdom and Testing Library for your tests in step 9.

The checks run your components in jsdom with Testing Library against an in-memory fake of
task-api. The fake speaks the same contract as the real one, so what passes here works against
your server. Step 8 also runs the app against the real task-api.

## What to build

In `src/api.js`:

1. `export class ApiError extends Error` with a constructor `(status, code, message, details)`.
2. `createClient({ baseUrl, fetch })` returns an object with
   `listTasks(params = {}, { signal } = {})`, which sends `GET <baseUrl>/tasks` and resolves to the
   JSON body, `{ items, nextCursor }`.
3. Put the HTTP details in one private `request(method, path, { body, signal })` function, because
   every later method needs the same rules:
   - `fetch` resolves for every status, 404 and 500 included. Check `response.ok`. When it is
     false, throw an `ApiError` with the status and, from task-api's error body
     `{ "error": { "code", "message", "details" } }`, the code, message and details.
   - An error page that is not JSON (a proxy's HTML 502) must still become an `ApiError`, not a
     `SyntaxError` from `response.json()`. Read `response.text()` and parse it in a `try`.
   - When `fetch` itself rejects, no answer arrived (offline, server down): throw an `ApiError`
     with status `0` and a message a person understands.
   - When the rejection is an `AbortError`, throw it unchanged. The caller aborted on purpose.
   - Pass `signal` on to `fetch`.

In `src/App.jsx`:

4. Load the tasks in a `useEffect` and render them as `<ul aria-label="Tasks">` with one `<li>`
   per task showing its title.
5. Create an `AbortController` in the effect, pass `controller.signal` to `listTasks`, and return
   `() => controller.abort()` as the cleanup. Ignore the `AbortError` in your `.catch`.

## Acceptance criteria

- [ ] `src/api.js` exports `createClient` and an `ApiError` class that extends `Error`
- [ ] `listTasks()` sends `GET <baseUrl>/tasks` and resolves to the parsed body
- [ ] `listTasks` passes the `AbortSignal` it is given on to `fetch`
- [ ] A non-2xx answer rejects with an `ApiError` carrying status, code and message
- [ ] An error answer that is not JSON still rejects with an `ApiError`
- [ ] A request that gets no answer rejects with an `ApiError` whose status is 0
- [ ] An aborted request rejects with the `AbortError` itself
- [ ] `<App client>` shows the titles in a list named "Tasks"
- [ ] `<App>` aborts its request when it unmounts

## Try it

Start your task-api (`npm start` in its folder), then `npm start` here. Until step 8 the list is
empty against a task-api that has sign-in: it answers 401, which step 8 handles.

## Commit

When the check passes: `git add -A` then `git commit -m "Fetch client and task list"`. The build
log on the Projects page records the commit of every step.

## If you are stuck

- "fetch resolves on 404" surprises everyone once. See
  [Error handling in async code](/lesson/async-js/patterns/error-handling-async).
- The effect pattern (start, abort in cleanup, ignore the abort) is in
  [The fetch lifecycle](/lesson/react-state/effects-and-data/fetch-lifecycle) and
  [Cleanup](/lesson/react-state/effects-and-data/cleanup-and-lifecycle).
- The checks use `http://api.test` as the base URL. If one says the app requested another URL,
  build every URL as `` `${baseUrl}${path}` ``.
