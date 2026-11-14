## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Order Dockerfile layers from least to most often changed: package files, npm ci, then source, so code edits reuse the dependency layer. [Dockerfile layers and the build cache](/lesson/ship-it-concepts/containers-ci/dockerfile-layers)
2. Containers run as non-root, use exec-form CMD so SIGTERM reaches node, carry no baked-in secrets, and exclude junk with .dockerignore. [Well-behaved images](/lesson/ship-it-concepts/containers-ci/well-behaved-images)
3. Commit the lockfile and install with npm ci in CI and Docker, so every install is the same tree. [Lockfiles and npm ci](/lesson/ship-it-concepts/packages-deps/lockfiles)

## Goal

Review and fix the teammate's `Dockerfile`. It builds, and it has six problems a reviewer should
catch. Docker is not needed for this step: the check reads the file the way `docker build` would and
judges its structure. If you do have Docker, build and run it to see your fixes work.

```dockerfile
FROM node:latest
WORKDIR /app
COPY . .
RUN npm install
ENV API_TOKEN=pk_live_51NfKx0Q2xLkd8
EXPOSE 3000
CMD npm start
```

## What to fix

1. **Pin the base image.** `latest` is a different Node next month. Use a major version and a
   variant, such as `node:22-bookworm-slim`.
2. **Order the layers for the cache.** Each instruction is a cached layer, and a layer is rebuilt
   when anything it depends on changes. `COPY . .` before the install means every code change
   reinstalls every dependency. Copy `package*.json`, run `npm ci`, then copy the code.
3. **Install for production.** `npm ci` (not `npm install`) installs exactly the lockfile. Add
   `ENV NODE_ENV=production` and `--omit=dev`.
4. **Do not run as root.** The official image has a `node` user: `USER node`. Copy the code with
   `--chown=node:node` if the process needs to own it.
5. **Let SIGTERM reach Node.** `CMD npm start` is the shell form: `/bin/sh` becomes process 1 and
   does not forward signals, and `npm` adds another layer between the platform and your server.
   Use the exec form `CMD ["node", "src/server.js"]`, and your step 7 shutdown works in the container.
6. **No secrets in the image.** Anything in `ENV` or `ARG` is stored in the image and its history.
   Delete the token; secrets come in at run time (`docker run -e`, or the platform's secret store).

Also:

- `ENV HOST=0.0.0.0`: inside a container, `127.0.0.1` is the container itself, so the default would
  make the published port unreachable. Keep `EXPOSE 3000`.
- Add `.dockerignore` listing `node_modules`, `.git`, `.env`, `*.db` and `scenarios`. Without it,
  `COPY . .` sends all of them into the build.

`npm ci` needs a `package-lock.json`. This folder borrows BootForge's packages, so it has none; on a
machine with network access, `npm install --package-lock-only` creates it.

## Acceptance criteria

- [ ] The base image is `node:22` (or newer) with a pinned tag
- [ ] `package*.json` is copied, then `npm ci` runs, then the source is copied
- [ ] `NODE_ENV=production` is set and dev dependencies are left out
- [ ] The final `USER` is not root
- [ ] `CMD` runs `node src/server.js` in exec (JSON) form
- [ ] `HOST=0.0.0.0` is set and port 3000 is exposed
- [ ] No `ENV` or `ARG` holds a secret, and no `.env` is copied
- [ ] `.dockerignore` lists `node_modules`, `.git`, `.env`, `*.db` and `scenarios`

## If you are stuck

- With Docker: `docker build -t pinboard .` twice in a row; the second build should say `CACHED`
  for the install step even after you edit a file in `src/`.
- Lessons: [Dockerfile layers and the build cache](/lesson/ship-it-concepts/containers-ci/dockerfile-layers),
  [Well-behaved images](/lesson/ship-it-concepts/containers-ci/well-behaved-images).
