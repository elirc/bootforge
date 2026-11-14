## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Liveness means "restart me", readiness means "send me traffic"; readiness may check dependencies, liveness must not. [Liveness and readiness checks](/lesson/ship-it-concepts/deploys-ops/health-checks)
2. On SIGTERM, stop accepting connections, finish in-flight requests, then exit, with a hard timeout. [Shutting down inside a container](/lesson/ship-it-concepts/deploys-ops/graceful-shutdown)
3. Log JSON lines with a request id, level and deploy marker, so an incident can be tied to a change and followed across services. [Logs, deploy markers and incidents](/lesson/ship-it-concepts/deploys-ops/logs-incidents)

## Goal

Make the service operable: logs a machine can search, a health check a load balancer can trust, and a
shutdown that does not drop requests when the platform replaces the process (every deploy does).

## What to build

### src/logger.js

Export `createLogger({ level, stream = process.stdout, now = Date.now })`. It returns
`{ debug, info, warn, error }`, each called as `logger.info(msg, fields)`. Every call writes **one
line** of JSON ending in `\n`:

```json
{"time":"2026-11-12T08:30:00.000Z","level":"info","msg":"note created","noteId":7}
```

`time` is `new Date(now()).toISOString()`. Calls below `level` are dropped (debug < info < warn <
error). A field named `time`, `level` or `msg` must not replace the real ones.

### src/app.js

`createApp` takes a `logger` option (default: a logger that does nothing, so the existing tests keep
working) and adds:

- **Request logs:** one `logger.info('request', { method, path, status, durationMs })` per request,
  written on the response's `finish` event so `status` is what was actually sent. Log `req.path`, not
  the URL with its query string (query strings carry tokens and personal data). Measure with `now()`.
- **`GET /healthz`:** run `SELECT 1`; answer `200 { "status": "ok" }`, or
  `503 { "status": "unavailable" }` when the database fails. A health check that cannot fail is useless.

### src/server.js

- Create the logger with `config.logLevel` and pass it to the app. After that, nothing in `src/`
  calls `console.log`: stdout is JSON only. (`console.error` for the config error is fine.)
- Log `{ msg: "listening", port }` with the real port (`server.address().port`).
- On `SIGTERM` (and `SIGINT`): log `{ msg: "shutting down", signal }`, call `server.close()` so no
  new connections are accepted, let requests in flight finish, close the database, and let the
  process end with exit code 0. Do not call `process.exit()` on the happy path.
- Start a timer of `config.shutdownTimeoutMs`. If requests are still open when it fires, log an
  `error` line, cut the connections (`server.closeAllConnections()`) and exit with code 1.
  `unref()` the timer so it never keeps a finished process alive.

Idle keep-alive connections also keep `server.close()` waiting; `server.closeIdleConnections()`
closes them.

## How the check sends SIGTERM

On macOS and Linux it sends a real SIGTERM. Windows has no such signal (`kill` there ends the process
at once), so the check starts your server with a small bridge (`--import` of
`checks/_sigterm-bridge.mjs`) and calls `process.emit('SIGTERM')` inside it. Your
`process.on('SIGTERM', ...)` handler cannot tell the difference.

## Acceptance criteria

- [ ] `createLogger` writes one JSON object per line with `time`, `level` and `msg`
- [ ] Levels below the configured one are dropped
- [ ] `GET /healthz` answers 200, and 503 when the database is closed
- [ ] Every request is logged once with `method`, `path`, `status` and `durationMs`
- [ ] No `console.log` is left in `src/`
- [ ] stdout holds only JSON lines, including a `listening` line with the port
- [ ] On SIGTERM a request in flight still succeeds, and the process then exits with code 0
- [ ] A request that never finishes cannot block the shutdown: the process exits non-zero after the timeout

## If you are stuck

- `res.on('finish', () => ...)` runs after the response is sent; `res.statusCode` is final there.
- Try the shutdown yourself: `npm start`, then `Ctrl+C` (that is SIGINT, handled the same way).
- Lessons: [Liveness and readiness checks](/lesson/ship-it-concepts/deploys-ops/health-checks),
  [Logs, deploy markers and incidents](/lesson/ship-it-concepts/deploys-ops/logs-incidents),
  [Logging strategies](/lesson/debugging-craft/logging-bisection/logging-strategies),
  [Process and env](/lesson/node-core/runtime/process-and-env).
