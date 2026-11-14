import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reference, same, scenario } from './_helpers.mjs';

let pending;
const repo = () => (pending ??= scenario('bisect'));
const seed = () => reference('bisect');

test('the bisect session is over and you are back on main', async () => {
  const r = await repo();
  const busy = r.inProgress();
  assert.equal(busy, null, `${busy} is still in progress in scenarios/bisect. When git names the first bad commit, tag it, then run git bisect reset.`);
  assert.equal(r.currentBranch(), 'main', 'HEAD is not on main. git bisect reset returns you to the branch you started from.');
});

test('the tag first-bad marks the commit that broke the tests', async () => {
  const r = await repo();
  const tagged = r.rev('refs/tags/first-bad');
  assert.ok(tagged, 'There is no tag first-bad yet. Tag the commit git bisect reports: git tag first-bad <hash>.');
  if (tagged !== seed().culprit) {
    const [commit] = r.commits(`${tagged}^!`);
    const passes = r.testsAt(tagged).ok;
    assert.fail(`first-bad points at "${commit.subject}", where the tests ${passes ? 'still pass, so it is a good commit' : 'already fail, but so do they at its parent'}. Let git do the search: git bisect start main <a good commit>, then git bisect run npm test.`);
  }
});

test('main ends with a commit that reverts the bad commit, on top of the old tip', async () => {
  const r = await repo();
  const [tip] = r.commits('main^!');
  assert.equal(tip.parents[0], seed().main, 'main should be the seeded history plus exactly one new commit: the revert. Do not reset main to an old commit; other people already have the later commits.');
  assert.match(tip.subject, /^Revert "/, `The tip of main is "${tip.subject}". Undo the bad commit with git revert first-bad, which makes a new commit with a message starting Revert "...".`);
  assert.match(tip.body, new RegExp(`This reverts commit ${seed().culprit}`), 'The revert commit should name the commit it reverts (git revert writes "This reverts commit <hash>." for you).');
});

test('the tests pass on main again', async () => {
  const r = await repo();
  const dirty = r.status();
  same(dirty, [], `git status still shows:\n${dirty.join('\n')}`);
  const run = r.testsAt('main');
  assert.ok(run.ok, `npm test fails on main: ${run.failed.map((name) => `"${name}"`).join(', ') || 'run it in scenarios/bisect'}.`);
});
