## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Store passwords with a slow, salted key-derivation function (scrypt, argon2id, bcrypt) and compare with timingSafeEqual; a fast hash such as sha256 is never acceptable. [Hashing passwords with scrypt](/lesson/auth-flows/password-storage/scrypt-basics)
2. Issue a new session id on login and privilege change (prevents fixation) and store only a hash of the token server-side. [Server-side sessions done right](/lesson/auth-flows/sessions-cookies/session-store)
3. Authorize every request on the server by scoping the query to the owner or tenant (WHERE id = ? AND owner_id = ?), rather than fetching first and checking later. [Ownership and Guard Middleware](/lesson/auth-flows/authorization/ownership-and-guards)

## Goal

Until now anyone who can reach the server can read and change every task. In this step people create
accounts and sign in, every task belongs to the person who created it, and nobody can see or touch
anyone else's tasks.

## What to build

### A new migration

Migration 3 creates two tables. Suggested columns:

- `users`: `id INTEGER PRIMARY KEY AUTOINCREMENT`, `email TEXT NOT NULL UNIQUE`,
  `password_hash TEXT NOT NULL`, `created_at INTEGER NOT NULL`
- `sessions`: `token_hash TEXT PRIMARY KEY`, `user_id INTEGER NOT NULL REFERENCES users(id)`,
  `expires_at INTEGER NOT NULL`

### `POST /users` (open to everyone)

- Body `{ "email", "password" }`. Trim and lowercase the email. It must look like an email address;
  the password must be at least 8 characters. Otherwise 422 `validation_failed` naming the fields.
- An email that already has an account: `409` with code `email_taken`.
- Store a **salted hash** of the password, never the password. Use `scryptSync` from `node:crypto`
  with a random salt per user (`randomBytes(16)`), and store the salt next to the hash.
- Answers `201` with `{ "id", "email" }` and nothing else.

### `POST /sessions` (open to everyone)

- Body `{ "email", "password" }`. Find the user, hash the given password with the stored salt, and
  compare with `timingSafeEqual`.
- Unknown email and wrong password get the **same** answer: `401` with code `invalid_credentials` and
  the same message. Otherwise the API tells an attacker which emails have accounts.
- On success: create a random token (`randomBytes(32).toString('base64url')`), store its **SHA-256
  hash** with the user id and `expires_at = now() + 7 days`, and answer `201` with
  `{ "token", "expiresAt" }`. The raw token exists only in that response. If the database leaks,
  hashes cannot be used to sign in.
- **Rotate on sign-in.** A sign-in always creates a new session; it never upgrades one the client
  already has. If the `POST /sessions` request carries `Authorization: Bearer <token>` and the
  password is right, delete that token's session before you create the new one. This is the bearer
  version of "issue a new session id at login": in *session fixation* an attacker gets a victim to
  use a token the attacker knows, waits for the sign-in, and then rides the signed-in session.
  With rotation, a token that existed before the sign-in is worthless after it. A failed sign-in
  changes nothing, and other sessions of the same user (another device) keep working.

### An authentication middleware

- Reads `Authorization: Bearer <token>`, hashes the token, looks the session up.
- No header, another scheme, an unknown token, or a session with `expires_at <= now()`: `401` with
  code `unauthorized`.
- Otherwise it puts the user on the request (for example `req.user = { id }`) and calls `next()`.
- Put it in front of everything under `/tasks`. `GET /health`, `POST /users` and `POST /sessions`
  stay open.

### `DELETE /sessions/current` (signed in)

Deletes the session of the token that was sent. Answers `204`. That token is a 401 from then on; other
sessions of the same user keep working.

### Ownership

- `POST /tasks` sets `owner_id` to the signed-in user. It never comes from the body.
- Every other task query is scoped to the signed-in user: read, update, delete, restore and list all
  add `owner_id = ?`. Someone else's task answers **404**, not 403: a 403 would confirm that the id exists.

If your repository functions already take an owner id, this is a small change: pass `req.user.id`.
Scoping inside the repository is safer than checking in each route, because a route cannot forget it.

## Acceptance criteria

- [ ] `POST /users` answers 201 with only `{ id, email }`, the email trimmed and lowercased
- [ ] A bad email or a password under 8 characters is a 422 naming the field
- [ ] A second account with the same email, in any letter case, is a 409 `email_taken`
- [ ] The password is not stored in plain text, and two users with the same password have different hashes
- [ ] `POST /sessions` answers 201 with a token of at least 32 characters and `expiresAt` = `now()` + 7 days; each sign-in gets a new token
- [ ] Wrong password, unknown email and an empty body all get the same 401 `invalid_credentials`
- [ ] The raw token is not stored in the database
- [ ] Every `/tasks` route answers 401 `unauthorized` without a valid Bearer token; `/health` stays open
- [ ] A new task's `ownerId` is the signed-in user's id
- [ ] Another user's task answers 404 on read, update, delete, permanent delete and restore, and is unchanged
- [ ] `GET /tasks` lists only the signed-in user's tasks
- [ ] A session stops working once the injected clock passes its expiry
- [ ] `DELETE /sessions/current` answers 204 and only that token stops working
- [ ] A sign-in that carries a Bearer token answers with a new token and ends the old one; other sessions keep working
- [ ] A signed-out token stays a 401 after the same user signs in again

All earlier checks keep passing: from now on they sign in before they call `/tasks`.

## Try it

```sh
curl -X POST http://127.0.0.1:3000/users -H "Content-Type: application/json" -d '{"email":"ana@example.com","password":"correct horse battery"}'
curl -X POST http://127.0.0.1:3000/sessions -H "Content-Type: application/json" -d '{"email":"ana@example.com","password":"correct horse battery"}'
curl http://127.0.0.1:3000/tasks -H "Authorization: Bearer PASTE_THE_TOKEN_HERE"
```

Tasks you created before this step have no owner, so no user sees them. That is the correct outcome
for this project; a real product would decide who inherits them in the migration.

## If you are stuck

- `scryptSync(password, salt, 32)` returns a Buffer. Store `salt + ':' + hash.toString('hex')` and
  split it again when you verify.
- `createHash('sha256').update(token).digest('hex')` hashes the token.
- `app.use('/tasks', requireAuth, tasksRouter)` runs the middleware before every task route.
- Rotation needs no new table: in `POST /sessions`, read the Bearer token the same way the
  middleware does, and `DELETE FROM sessions WHERE token_hash = ?` with its hash before the insert.
  Do not put `requireAuth` in front of `POST /sessions`: signing in must work without a token.
- Lessons: [Authenticating Requests](/lesson/project-task-api/auth-ownership/authentication),
  [Ownership & Sharing](/lesson/project-task-api/auth-ownership/ownership),
  [scrypt basics](/lesson/auth-flows/password-storage/scrypt-basics),
  [Session store](/lesson/auth-flows/sessions-cookies/session-store).
