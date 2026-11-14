import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reference, same, scenario } from './_helpers.mjs';

let pending;
const repo = () => (pending ??= scenario('conflict'));
const seed = () => reference('conflict');

test('the merge is finished and the working tree is clean', async () => {
  const r = await repo();
  const busy = r.inProgress();
  assert.equal(busy, null, `${busy} is still in progress in scenarios/conflict. Resolve the files, git add them, then git commit (or git merge --continue).`);
  const dirty = r.status();
  same(dirty, [], `git status still shows:\n${dirty.join('\n')}`);
});

test('main ends in a merge commit whose parents are main and feature/bulk-discount', async () => {
  const r = await repo();
  const tip = r.rev('main');
  const [merge] = r.commits(`${tip}^!`);
  assert.equal(merge.parents.length, 2, `The tip of main ("${merge.subject}") is not a merge commit. On main, run git merge feature/bulk-discount.`);
  assert.equal(merge.parents[0], seed().main, "The merge commit's first parent should be the seeded tip of main. Did you merge main into the feature branch instead, or add commits before merging?");
  assert.equal(merge.parents[1], seed()['feature/bulk-discount'], "The merge commit's second parent should be the seeded tip of feature/bulk-discount. Merge the branch as it is; do not rebase it first.");
});

test('feature/bulk-discount itself was not rewritten', async () => {
  const current = (await repo()).rev('refs/heads/feature/bulk-discount');
  if (current !== null) assert.equal(current, seed()['feature/bulk-discount'], 'feature/bulk-discount points somewhere new. A merge should not change the branch being merged.');
});

test('no conflict markers are left in any file', async () => {
  const found = (await repo()).tryGit('grep', '-n', '-E', '^(<<<<<<<|=======|>>>>>>>)( |$)', 'main', '--');
  assert.equal(found.code, 1, `Conflict markers are still committed:\n${found.stdout.trim()}\nEdit the file to the combined version and delete the <<<<<<<, ======= and >>>>>>> lines.`);
});

test('both branches’ tests are kept, and they all pass on main', async () => {
  const r = await repo();
  for (const file of ['test/price.test.js', 'test/rounding.test.js', 'test/bulk.test.js']) {
    assert.ok(r.show('main', file) !== null, `${file} is missing on main. Resolving a conflict means keeping both sides' intent, tests included.`);
  }
  const run = r.testsAt('main');
  assert.ok(run.ok, `npm test fails on main: ${run.failed.map((name) => `"${name}"`).join(', ') || 'run it in scenarios/conflict'}. The resolved lineTotal must give the bulk discount AND round to whole cents.`);
});
