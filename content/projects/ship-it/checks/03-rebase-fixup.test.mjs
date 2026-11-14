import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reference, same, scenario } from './_helpers.mjs';

let pending;
const repo = () => (pending ??= scenario('fixup'));
const seed = () => reference('fixup');
const branchCommits = async () => (await repo()).commits('main..feature/search');

test('the rebase is finished and the working tree is clean', async () => {
  const r = await repo();
  const busy = r.inProgress();
  assert.equal(busy, null, `${busy} is still in progress in scenarios/fixup. Resolve it and run git rebase --continue, or start over with git rebase --abort.`);
  const dirty = r.status();
  same(dirty, [], `git status still shows:\n${dirty.join('\n')}`);
});

test('main was not changed', async () => {
  assert.equal((await repo()).rev('main'), seed().main, 'main points somewhere new. This step rewrites only the feature branch; main is shared and stays as it is.');
});

test('feature/search starts from the current tip of main', async () => {
  const r = await repo();
  assert.ok(r.rev('feature/search'), 'The branch feature/search is gone. Re-seed with npm run scenario -- fixup --reset.');
  const base = r.git('merge-base', 'main', 'feature/search').trim();
  assert.equal(base, seed().main, 'feature/search still branches off an older commit of main. Rebase it: git switch feature/search, then git rebase main (or git rebase -i main).');
  const merges = (await branchCommits()).filter((commit) => commit.parents.length > 1);
  assert.equal(merges.length, 0, 'feature/search contains a merge commit. Rebase replays the commits on top of main instead of merging main in.');
});

test('feature/search has exactly two commits: "Add search to notes", then "Add search tests"', async () => {
  const subjects = (await branchCommits()).map((commit) => commit.subject);
  same(subjects, ['Add search to notes', 'Add search tests'], `feature/search has these commits on top of main: ${subjects.map((s) => `"${s}"`).join(', ')}. In git rebase -i main, move "fix typo" right below "Add search to notes" and change its pick to fixup.`);
});

test('the typo fix is folded into the commit that made the typo', async () => {
  const r = await repo();
  const [first] = await branchCommits();
  assert.ok(first, 'feature/search has no commits on top of main.');
  const source = r.show(first.sha, 'src/search.js') ?? '';
  assert.doesNotMatch(source, /serach/, '"Add search to notes" still has the typo "serach". The fix belongs in that commit (fixup), not in a commit of its own.');
  assert.match(source, /Type something to search for/, '"Add search to notes" should create src/search.js with the corrected message.');
  same(first.files.map((file) => file.path), ['src/search.js'], '"Add search to notes" should change src/search.js only; the tests stay in their own commit.');
});

test('the tests pass at the tip of feature/search, which now includes the newer main', async () => {
  const r = await repo();
  assert.match(r.show('feature/search', 'src/notes.js') ?? '', /count:/, 'feature/search does not contain "Count notes" from main.');
  const run = r.testsAt('feature/search');
  assert.ok(run.ok, `npm test fails on feature/search: ${run.failed.map((name) => `"${name}"`).join(', ') || 'run it in scenarios/fixup'}.`);
});
