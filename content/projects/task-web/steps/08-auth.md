## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. A session cookie is HttpOnly, Secure and SameSite=Lax (or Strict), with a narrow Path and no Domain unless subdomains need it. [Cookie headers and attributes](/lesson/auth-flows/sessions-cookies/cookie-headers)
2. CORS decides who may read a response, not who may send a request; cookie-authenticated state changes need SameSite plus a CSRF token or Origin check. [CSRF and CORS](/lesson/auth-flows/web-attacks/csrf-cors)
3. Logout deletes the server-side session, not just the cookie, and sessions have both an idle and an absolute expiry. [Login and logout handlers](/lesson/auth-flows/sessions-cookies/login-logout)

## Goal

Sign in against task-api's sessions, and handle the moment every app meets sooner or later: a
request answered with 401 because the session is gone. Then run the whole app against the real
task-api.

## How task-api's sessions work

`POST /sessions` with `{ email, password }` answers `201 { token, expiresAt }`. Every request to
`/tasks` then needs `Authorization: Bearer <token>`; without a valid one it answers 401.
`DELETE /sessions/current` ends the session.

Sign-in **rotates** the session: if `POST /sessions` arrives with an `Authorization` header, task-api
ends that token's session and answers with a new token. So after `signIn` the client must replace
its token with the one in the answer; holding on to the old one gets a 401 on the next request.

## What to build

In `src/api.js`:

1. `signIn(email, password)` sends `POST <baseUrl>/sessions` and keeps the token inside the client
   (a variable in `createClient`). From then on `request` adds `Authorization: Bearer <token>`.
2. `signOut()` sends `DELETE <baseUrl>/sessions/current` and always forgets the token, even when
   that request fails (offline, or already expired): the person asked to be signed out.

In the app:

3. **A 401 from any request shows the sign-in form**, instead of an error. Handle it in one place
   (the function every `catch` already calls to ignore `AbortError`s). The app does not guess in
   advance whether it needs a session: it asks, and the API's 401 decides.
4. The form: `<form aria-label="Sign in">` with fields labelled **Email** and **Password**
   (`type="password"`) and a **Sign in** button. A wrong password shows the server's message
   ("Email or password is incorrect.") in an alert and stays on the form.
5. After signing in, load the list. Show a **Sign out** button; after signing out, show the form
   again and remove the tasks from the screen.

### Where the token lives, and why not a cookie

Keeping the token in memory means no other script can read it from `localStorage`, and a reload
signs you out. An `HttpOnly` cookie set by the server would survive reloads and also be out of
reach of scripts, but then the browser sends it automatically with every request, so the server
needs CSRF protection (`SameSite`, a CSRF token). task-api uses bearer tokens, so this client
does too. Write down your choice in step 10.

## Acceptance criteria

- [ ] `signIn` sends `POST <baseUrl>/sessions`, and later requests carry the token
- [ ] `signOut` sends `DELETE <baseUrl>/sessions/current` and stops sending the token
- [ ] A 401 shows a "Sign in" form with Email and Password fields
- [ ] A wrong password shows the server's message in an alert
- [ ] Signing in loads the list, and "Sign out" returns to the form
- [ ] End to end: sign in, add a task and complete it against the real task-api

The last check starts the reference task-api (with a fresh in-memory database) on a free port and
runs your app against it over real HTTP.

## Try it for real

Start your own task-api, create an account with curl (see its README), start this app and sign in.

## If you are stuck

- [Auth tokens](/lesson/fullstack-crud/api-patterns/auth-tokens),
  [Login and logout](/lesson/auth-flows/sessions-cookies/login-logout) and
  [Cookie headers](/lesson/auth-flows/sessions-cookies/cookie-headers).
- If earlier checks start failing, the app probably shows the sign-in form before it has asked
  the API. Show it only after a 401.
