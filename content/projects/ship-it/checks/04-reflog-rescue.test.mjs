import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reference, scenario } from './_helpers.mjs';

let pending;
const repo = () => (pending ??= scenario('rescue'));
const seed = () => reference('rescue');

test('a branch named rescue/csv-export exists', async () => {
  const r = await repo();
  assert.ok(r.rev('refs/heads/rescue/csv-export'), 'There is no branch rescue/csv-export yet. Find the lost commit with git reflog, then: git branch rescue/csv-export <hash>.');
});

test('rescue/csv-export points at the lost "Test the CSV export" commit itself', async () => {
  const r = await repo();
  const rescued = r.rev('refs/heads/rescue/csv-export');
  assert.ok(rescued, 'There is no branch rescue/csv-export yet.');
  const lost = seed().lost;
  if (rescued !== lost) {
    const [commit] = r.commits(`${rescued}^!`);
    assert.fail(`rescue/csv-export points at "${commit.subject}" (${rescued.slice(0, 7)}), a new commit. Point the branch at the original lost commit (the one git reflog lists as "commit: Test the CSV export"), so its hash, author and date survive. Re-creating the work by hand loses that history.`);
  }
});

test('main was left as it was', async () => {
  const r = await repo();
  assert.equal(r.rev('main'), seed().main, 'main moved. The rescue only adds a branch; nobody asked for main to change.');
  const busy = r.inProgress();
  assert.equal(busy, null, `${busy} is still in progress in scenarios/rescue.`);
});
