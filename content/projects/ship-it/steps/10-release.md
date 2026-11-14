## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. ^ allows minor and patch updates, ~ only patch, and a 0.x caret is narrower; choose the release bump from what the change breaks for callers. [Semver ranges and release bumps](/lesson/ship-it-concepts/packages-deps/semver)
2. Build one artifact and promote it unchanged through environments; only config differs. [Build once, promote everywhere](/lesson/ship-it-concepts/config-scripts/build-once-promote)
3. A commit is a snapshot with parent pointers; branches and HEAD are movable refs, so committed work is almost never lost (the reflog remembers). [Commits, branches and HEAD](/lesson/ship-it-concepts/git-model/snapshots-and-refs)

## Goal

Cut a release of the service: decide the version number, write the changelog entry for the people who
use the service, and tag the release commit. Back to a practice repository, which holds the
service's history since its last release.

```sh
npm run scenario -- release
cd scenarios/release
git log --oneline v1.1.0..main
cat CHANGELOG.md
```

## What to do

1. **Pick the version.** Read every commit since `v1.1.0`. Semantic versioning: a breaking change
   bumps the major version, a new feature the minor, fixes only the patch. Decide which one this is.
2. **Bump** `"version"` in `package.json`.
3. **Write the changelog entry** above `## [1.1.0]`, in the same format as the older ones:
   `## [x.y.z] - YYYY-MM-DD`, then `### Added` and `### Fixed` lists. Describe what a user of the
   API notices; leave out internal chores such as tidying test helpers.
4. **Commit** only those two files ("Release vX.Y.Z").
5. **Tag** the release commit with an annotated tag: `git tag -a vX.Y.Z -m "..."`. An annotated tag
   records who tagged, when and why; `git describe` and most release tools only see annotated tags.
   Published tags never move, so do not touch `v1.0.0` or `v1.1.0`.

## Acceptance criteria

- [ ] The new version's annotated tag points at the tip of `main`, with a message
- [ ] The release is one commit on top of the old `main` that changes only `package.json` and `CHANGELOG.md`
- [ ] `package.json` has the new version at the tag
- [ ] `CHANGELOG.md` has a dated section for the new version above `1.1.0`
- [ ] That section lists the feature under Added and both fixes under Fixed, without the internal chore

When this passes, one step is left: a database change shipped across two releases.

## If you are stuck

- `git log --oneline v1.1.0..main` lists exactly the commits that go into this release.
- Tagged the wrong commit? A tag you have not pushed can be deleted (`git tag -d vX.Y.Z`) and made
  again.
- Lessons: [Semver ranges and release bumps](/lesson/ship-it-concepts/packages-deps/semver),
  [Build once, promote everywhere](/lesson/ship-it-concepts/config-scripts/build-once-promote).
