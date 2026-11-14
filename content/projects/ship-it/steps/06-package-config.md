## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Config comes from the environment, parsed strictly and validated at startup, failing fast and listing every problem at once (Boolean("false") is true). [Config from the environment, strictly](/lesson/ship-it-concepts/config-scripts/strict-config)
2. Runtime packages go in dependencies and build or test tools in devDependencies, so production installs can omit dev. [package.json: dependencies and devDependencies](/lesson/ship-it-concepts/packages-deps/package-json)
3. npm scripts are the project's command interface (dev, test, start, build), and pre/post hooks run implicitly. [npm scripts: the project's command interface](/lesson/ship-it-concepts/config-scripts/npm-scripts)

## Goal

Back in the project folder: the service itself. Its `package.json` was made by `npm init` and never
looked at again, and `src/server.js` reads the environment the way that causes outages:

```js
const port = process.env.PORT || 3000;                     // PORT=3000abc listens on... what?
const readOnly = Boolean(process.env.NOTES_READ_ONLY);     // Boolean("false") is true
```

Fix both, so a bad deploy fails in the first second with a message that says what is wrong.

## What to build

### package.json

- `"private": true` (a service is never published to the npm registry), keep `"type": "module"`,
  and `"engines": { "node": ">=22" }`.
- Remove `"main"`: nothing imports a service.
- Move `express` to `"dependencies"` with a real range, `"^4.21.2"`. A production install
  (`npm ci --omit=dev`) skips devDependencies, and `"latest"` gives a different version on every build.
- Scripts: `start` = `node src/server.js`, `dev` = `node --watch src/server.js`,
  `test` = `node --test "test/**/*.test.js"`, and keep `scenario`. (A bare `node --test` would also
  find the tests inside `scenarios/`, some of which fail on purpose.)

### src/config.js

Export `loadConfig(env)` and a `ConfigError` class (`name` is `'ConfigError'`, `problems` is a list of
sentences, `message` lists them all). `loadConfig` returns a frozen object:

| Variable | Field | Default | Rule |
|---|---|---|---|
| `PORT` | `port` | `3000` | digits only, 0 to 65535 (0 = any free port) |
| `HOST` | `host` | `'127.0.0.1'` | any text |
| `DATABASE_FILE` | `databaseFile` | `'notes.db'` | any text |
| `LOG_LEVEL` | `logLevel` | `'info'` | `debug`, `info`, `warn` or `error` |
| `NOTES_READ_ONLY` | `readOnly` | `false` | `true`/`1` or `false`/`0`, any case |
| `SHUTDOWN_TIMEOUT_MS` | `shutdownTimeoutMs` | `10000` | digits only, 0 to 600000 |
| `NODE_ENV` | `nodeEnv` | `'development'` | `development`, `test` or `production` |

An empty variable (`PORT=`) counts as not set. Check **every** variable before throwing, so one
failed start shows every mistake. Write your own strict checks: `Number('0x10')` is 16 and
`parseInt('3000abc')` is 3000.

### src/server.js

Call `loadConfig(process.env)` first. On a `ConfigError`, print `error.message` to stderr, set
`process.exitCode = 1` and stop: no database, no listening, no stack trace. Otherwise open
`config.databaseFile`, pass `readOnly` to `createApp`, and listen on `config.port` and `config.host`.

## Acceptance criteria

- [ ] `package.json` is private, an ES module, needs Node 22 or newer, and has no broken `main`
- [ ] `express` is in `dependencies` with a 4.x range
- [ ] `start`, `dev` and `test` scripts do what their names say, and `scenario` is kept
- [ ] `npm test` passes
- [ ] `loadConfig({})` returns the defaults, frozen; an empty variable means "not set"
- [ ] Every variable is read; `PORT=0` is allowed
- [ ] `"false"` and `"0"` are false; `"yes"` is a `ConfigError` naming `NOTES_READ_ONLY`
- [ ] Bad values are rejected, and one `ConfigError` lists every bad variable
- [ ] With `PORT=abc` the server exits with code 1 and a readable message
- [ ] The server listens on `PORT` and `HOST`, and `NOTES_READ_ONLY=false` allows writes

## If you are stuck

- Try it: `PORT=abc npm start` (Git Bash) or `$env:PORT='abc'; npm start` (PowerShell).
- `Object.freeze(config)` makes the object read-only; `/^\d+$/.test(text)` accepts digits only.
- Lessons: [package.json: dependencies and devDependencies](/lesson/ship-it-concepts/packages-deps/package-json),
  [npm scripts: the project's command interface](/lesson/ship-it-concepts/config-scripts/npm-scripts),
  [Config from the environment, strictly](/lesson/ship-it-concepts/config-scripts/strict-config).
