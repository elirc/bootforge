## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. A handler is a function of (req, res); create it from a factory that receives its store so it can be tested with a fake res. [Handlers & the Fake res](/lesson/express-api/handlers/handler-basics)
2. Inject clocks, random sources and loggers (or use mock.timers) so tests are deterministic. [Injecting clocks and loggers](/lesson/testing-quality/testable-design/injected-dependencies)
3. Move logic into pure functions and keep the I/O shell thin, so most tests need no mocks. [Pure functions & pure cores](/lesson/testing-quality/testable-design/pure-functions)

## Goal

Get the project running on your machine and add the first route. By the end you have an Express app
that is built by a function, so a test can create as many copies as it likes, each with its own
database and its own clock.

## What you start with

- `src/server.js` is finished. It opens the SQLite file, calls `createApp`, and listens on
  `127.0.0.1:3000`. It is the only file that touches the real clock and the real network.
- `src/app.js` exports `createApp({ db, now })`. Right now it returns an empty Express app.

Start it and look at what an empty app answers:

```sh
npm start
curl -i http://127.0.0.1:3000/health
```

You get a 404 page. Stop the server with Ctrl+C.

## What to build

In `createApp`:

1. Add `GET /health`. It answers `200` with JSON: `{ "status": "ok", "time": <now()> }`.
   Use the `now` function that was passed in. Never call `Date.now()` inside the app: the checks pass
   a fake clock and expect to see its value.
2. Turn off the `X-Powered-By: Express` header with `app.disable('x-powered-by')`. There is no reason
   to tell every client which framework you run.

Keep `createApp` free of side effects: it must not call `listen`. Starting the server is the job of
`src/server.js`.

## Acceptance criteria

- [ ] `src/app.js` exports `createApp({ db, now })`, and it returns the Express app
- [ ] `GET /health` answers 200 with JSON that has `"status": "ok"`
- [ ] `"time"` is the value of `now()` at the moment of the request
- [ ] Responses have no `X-Powered-By` header

Run the check from this folder with the command `bf init` printed, ending in `check`.

## Commit

When the check passes, make your first commit: `git add -A` then `git commit -m "Add health route"`.
Commit after every step. If a later step goes wrong you can always get back to a working state.

## If you are stuck

- A route is `app.get(path, (req, res) => { ... })`, and `res.json(value)` sends JSON with status 200.
  See [Handler basics](/lesson/express-api/handlers/handler-basics).
- If `"time"` is a real timestamp instead of the fake one, you called `Date.now()`. See
  [Injected dependencies](/lesson/testing-quality/testable-design/injected-dependencies) for why the
  clock is passed in.
- `Cannot find package 'express'` means the project folder cannot see BootForge's packages. Run the
  check once (it repairs the link), or run `npm install express` in this folder.
