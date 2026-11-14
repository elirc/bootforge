# Pinboard

A small notes API (Express and `node:sqlite`) that a teammate wrote and now wants to ship.
Your job is everything between "it works on my laptop" and "it is released".

- `src/app.js` builds the API. It is fine; leave it mostly alone until step 7.
- `src/server.js` starts it. It has the bugs you fix in step 6.
- `test/app.test.js` tests the API over HTTP.
- `Dockerfile` and `.github/workflows/ci.yml` are first drafts you review and fix in steps 8 and 9.

## The git steps

Steps 1 to 5, 10 and 11 happen in small, separate git repositories, so mistakes cost nothing. Create one
with `npm run scenario -- <name>`; it appears in `scenarios/<name>/`. Throw your work away and start
again with `npm run scenario -- <name> --reset`.
