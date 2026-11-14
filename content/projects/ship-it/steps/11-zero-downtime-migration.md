## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. During every deploy old and new code run together, so each change must work in both directions for that window. [Mixed-version fleets and compatibility windows](/lesson/production-architecture/deploy-safety/mixed-versions)
2. Ship schema changes as expand, migrate, contract, across separate deploys, with code tolerating both shapes in between. [Shipping one change across DB, services, and clients](/lesson/production-architecture/deploy-safety/cross-component)
3. Backfill in small, resumable, idempotent batches. [Backfills, dual reads and feature flags](/lesson/system-design-crud/schema-evolution/backfills-flags)

## Goal

Rename a database column while the service keeps running. The notes store calls its text column
`body`; the team wants `content`. Production runs three instances and deploys roll one instance at a
time, so for a few minutes the old release and the new one share the same database. A migration
that renames the column breaks the old instances the second it runs.

The safe way takes two releases and a script in between:

1. **Release A, expand.** Add the new column (nullable), write both columns, keep reading the old
   one. The old release still works against this schema, because nothing it uses changed.
2. **Backfill.** Once every instance runs A, copy `body` into `content` for the rows the old release
   wrote, in small batches. It must survive being stopped halfway and run again.
3. **Release B, contract.** Read and write `content` only, and drop `body` in a migration of its own.

Back to a practice repository, which holds the notes store at its last release, `v2.3.0`:

```sh
npm run scenario -- migration
cd scenarios/migration
git log --oneline --decorate
cat README.md src/db.js src/notes.js test/helpers.js
```

## What to do

### Release A: `v2.4.0`

- **Migration.** Add one migration at the end of `migrations` in `src/db.js`:
  `ALTER TABLE notes ADD COLUMN content TEXT`. Nullable, with no default: a row the old release
  inserts gets `NULL`, which is how the backfill finds it. Do not edit migration 1, and do not
  rename or drop anything in this release.
- **Dual write.** `createNote` writes the body to both `body` and `content`. Reads keep using `body`:
  until the rollout ends, old instances write `body` only, so it is the column that is always right.
  The API field stays `body` in every release; only the storage changes.
- **Backfill.** `scripts/backfill-content.js` exports
  `backfill(db, { batchSize = 500, maxBatches = Infinity } = {})`:
  - each batch is one transaction that updates at most `batchSize` rows
    (`UPDATE notes SET content = body WHERE id IN (SELECT id FROM notes WHERE content IS NULL ORDER BY id LIMIT ?)`);
  - it stops after `maxBatches` batches, or when a batch changes no rows;
  - it only selects rows that still need it, so a second run continues where the first stopped,
    and a third run changes nothing (idempotent);
  - it may return `{ updated, batches, remaining }`; also make it runnable as
    `node scripts/backfill-content.js`, without running anything when it is imported.
- **Release.** Bump `package.json` to `2.4.0`, add a `## [2.4.0] - YYYY-MM-DD` section to
  `CHANGELOG.md` that names the new `content` column and the backfill (and when to run it), commit,
  and tag: `git tag -a v2.4.0 -m "..."`.

`test/helpers.js` is the seam CI uses for mixed versions: with `MIGRATE_WITH=<path to a db.js>`, the
tests migrate their database with another release's migrations. The check runs **the `v2.3.0` tests
with `MIGRATE_WITH` pointing at your `v2.4.0` `src/db.js`**: the old code against the new schema,
exactly what happens during the rollout. Try it yourself before you tag:

```sh
git worktree add ../old v2.3.0
cd ../old && MIGRATE_WITH=../migration/src/db.js npm test
cd ../migration && git worktree remove ../old
```

### Release B: `v2.5.0`

- **Migration.** One more migration, on its own: `ALTER TABLE notes DROP COLUMN body`. No rename, and
  nothing else in that migration.
- **Code.** `createNote` writes `content` only; `getNote` and `listNotes` read `content` and still
  return it as the field `body`.
- **Release.** Bump to `2.5.0`, add a `## [2.5.0]` changelog section that says `body` is dropped,
  commit, and tag `v2.5.0` (annotated) on top of `v2.4.0`. `main` ends at `v2.5.0`.

B is the point of no return: once `body` is gone, release A cannot run any more. Ship B only after
the backfill reports nothing remaining and no instance runs the old release. With many instances
and slow rollouts, teams split B in two (switch reads first, drop a release later) so that each
step can still be rolled back.

## Acceptance criteria

- [ ] `v2.4.0` and `v2.5.0` are annotated tags, in that order, on top of `v2.3.0`, and `main` is at `v2.5.0`
- [ ] Release A only adds: earlier migrations unchanged, a new `content` column, nothing renamed or dropped
- [ ] The old release's tests pass against the schema after release A's migration, and A's own tests pass
- [ ] Release A writes both columns
- [ ] The backfill works in batches, resumes after an interruption, and is a no-op the second time
- [ ] Release B reads `content` and drops `body` in a migration of its own, and its tests pass
- [ ] Every note survives the rollout: written by the old release and by A, backfilled, then read by B
- [ ] `CHANGELOG.md` names the migration in both releases

## If you are stuck

- `git show v2.3.0:src/db.js` shows a file as it was released, without checking anything out.
- SQLite cannot add a `NOT NULL` column without a default, and a default (`''`) would hide which rows
  still need the backfill. Leave it nullable; B could enforce it with a table rebuild, which this
  step does not ask for.
- A backfill that never stops usually selects rows that are already done. The check gives it a minute.
- Tagged too early? A tag you have not pushed can be deleted (`git tag -d v2.4.0`) and made again.
  Start over completely with `npm run scenario -- migration --reset`.
- Lessons: [Mixed-version fleets](/lesson/production-architecture/deploy-safety/mixed-versions),
  [Expand/contract migrations](/lesson/system-design-crud/schema-evolution/expand-contract),
  [Backfills, dual reads and flags](/lesson/system-design-crud/schema-evolution/backfills-flags),
  [Recoverable migrations](/lesson/engineering-practice/practice/migrations).
