## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. CI is a dependency graph: fast checks first, independent jobs in parallel, deploy only after tests on the same commit, actions pinned and tokens least-privilege. [CI pipelines as a dependency graph](/lesson/ship-it-concepts/containers-ci/ci-pipelines)
2. Commit the lockfile and install with npm ci in CI and Docker, so every install is the same tree. [Lockfiles and npm ci](/lesson/ship-it-concepts/packages-deps/lockfiles)
3. Formatters end style debates, linters catch bug patterns, and both run in CI so review time goes to behaviour. [Linting and formatting in CI](/lesson/ship-it-concepts/modules-quality/lint-and-format)

## Goal

Review and fix the CI workflow in `.github/workflows/ci.yml`, so every push and every pull request is
tested the same way, quickly, and without leaking anything. The check reads the YAML with a small
parser and judges its structure; nothing runs on GitHub.

```yaml
name: CI
on: push
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@main
      - uses: actions/setup-node@v4
        with:
          node-version: latest
      - run: npm install
      - run: echo "Deploying with ${{ secrets.DEPLOY_TOKEN }}"
      - run: npm test
```

## What to fix

1. **Triggers:** run on `push` to `main` **and** on `pull_request`, so changes are tested before they
   are merged. Never `pull_request_target` for tests (it runs fork code with secrets).
2. **Permissions:** add a top-level `permissions: { contents: read }`. Otherwise the job's token
   may be able to push to the repository.
3. **A test job:** `actions/checkout`, `actions/setup-node` with `node-version: 22` (the version
   `package.json` and the Dockerfile name) and `cache: npm`, then `npm ci`, then `npm test`. Give
   the job `timeout-minutes` (30 or less; the default is 6 hours).
4. **Pinned actions:** `@main` is whatever was pushed last. Use a release tag (`@v4`) or a full
   commit hash.
5. **No secrets in scripts:** GitHub pastes `${{ secrets.X }}` into the script text before it runs.
   Pass secrets through `env:` and never `echo` them. The same goes for `${{ github.event... }}`
   (a pull request title is attacker-controlled input). This workflow needs no secret at all: delete
   the "deploying" step.
6. **Build the image after the tests:** a second job with `needs: <your test job>` that runs
   `docker build -t pinboard .`.

The check reads common YAML: mappings, lists, quoted strings, `|` blocks, `[a, b]`, comments. It
reports anchors (`&`, `*`) and multi-line quoted strings as errors instead of guessing.

## Acceptance criteria

- [ ] The workflow runs on pushes to `main` and on pull requests
- [ ] Top-level `permissions` give `contents: read` and nothing writes
- [ ] A job runs `npm ci` before `npm test` and has `timeout-minutes` of 30 or less
- [ ] Every `uses:` is pinned to a release tag or a commit hash
- [ ] `setup-node` uses Node 22 and caches npm
- [ ] A separate job builds the Docker image and `needs` the test job
- [ ] No `run` script contains `${{ secrets... }}` or `${{ github.event... }}`, and no secret is echoed

## If you are stuck

- Indentation is structure in YAML: two spaces per level, never tabs. A list item `- uses: ...`
  starts a mapping; its other keys (`with:`) line up under `uses`.
- `node --check` does not read YAML, but the check's error names the line it could not read.
- Lessons: [CI pipelines as a dependency graph](/lesson/ship-it-concepts/containers-ci/ci-pipelines),
  [Lockfiles and npm ci](/lesson/ship-it-concepts/packages-deps/lockfiles).
