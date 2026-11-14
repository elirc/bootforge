import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reference, same, scenario, subjectProblems } from './_helpers.mjs';

let pending;
const repo = () => (pending ??= scenario('hygiene'));
const seed = () => reference('hygiene').main;
const newCommits = async () => (await repo()).commits(`${seed()}..main`);
const list = (items) => items.map((item) => `"${item}"`).join(', ');

test('main still holds the seeded history and has at least two new commits', async () => {
  const r = await repo();
  const busy = r.inProgress();
  assert.equal(busy, null, `${busy} is still in progress in scenarios/hygiene. Finish it or abort it.`);
  assert.equal(r.currentBranch(), 'main', 'Do this work on the main branch (git switch main).');
  assert.equal(r.tryGit('merge-base', '--is-ancestor', seed(), 'main').code, 0, 'The two seeded commits are no longer in the history of main. Re-seed with npm run scenario -- hygiene --reset and start again.');
  const commits = await newCommits();
  assert.ok(commits.length >= 2, `main has ${commits.length} new commit${commits.length === 1 ? '' : 's'}. The changes are about different things, so they belong in at least two commits.`);
});

test('no secrets file or log file was ever committed', async () => {
  for (const commit of await newCommits()) {
    const bad = commit.files.filter((file) => file.status !== 'D' && (/(^|\/)\.env$/.test(file.path) || /\.log$/.test(file.path)));
    assert.equal(bad.length, 0, `Commit "${commit.subject}" adds ${list(bad.map((file) => file.path))}. Anything in history is public once pushed, even if a later commit deletes it. Rewrite the commit (git reset --soft HEAD~1, or git commit --amend) so the file was never committed.`);
  }
});

test('.gitignore is committed and keeps .env and log files out', async () => {
  const r = await repo();
  assert.ok(r.show('main', '.gitignore') !== null, 'Commit a .gitignore file.');
  const verdicts = r.tryGit('check-ignore', '--no-index', '--verbose', '--non-matching', '.env', 'debug.log', 'logs/server.log').stdout.trim().split('\n');
  const notIgnored = verdicts.filter((line) => line.startsWith('::')).map((line) => line.split('\t').pop());
  same(notIgnored, [], `.gitignore does not ignore ${list(notIgnored)}. Add a pattern for .env and one for every *.log file.`);
});

test('the working tree is clean', async () => {
  const dirty = (await repo()).status();
  same(dirty, [], `git status still shows:\n${dirty.join('\n')}\nCommit what belongs in history, ignore what does not, and drop the rest.`);
});

test('the debug console.log line never reached a commit', async () => {
  const r = await repo();
  for (const commit of (await newCommits()).filter((c) => c.files.some((file) => file.path === 'src/cart.js'))) {
    assert.doesNotMatch(r.show(commit.sha, 'src/cart.js') ?? '', /console\.log/, `Commit "${commit.subject}" contains the console.log debug line in src/cart.js. Remove the line before you stage the file, or stage only the hunks you want with git add -p.`);
  }
});

test('the discount fix and its test are one commit with nothing else in it', async () => {
  const r = await repo();
  const fixes = (await newCommits()).filter((commit) => commit.files.some((file) => file.path === 'src/cart.js'));
  assert.ok(fixes.length > 0, 'No new commit changes src/cart.js. Commit the rounding fix.');
  for (const commit of fixes) {
    assert.ok(commit.files.some((file) => file.path === 'test/cart.test.js'), `Commit "${commit.subject}" changes src/cart.js without the test that proves the fix. Put the fix and its test in the same commit.`);
    const other = commit.files.filter((file) => !/^(src|test)\//.test(file.path)).map((file) => file.path);
    same(other, [], `Commit "${commit.subject}" also changes ${list(other)}. A fix commit should hold the fix and its test only, so it can be reverted or cherry-picked on its own.`);
  }
  assert.match(r.show('main', 'src/cart.js') ?? '', /Math\.round/, 'The rounding fix in src/cart.js is not on main.');
  assert.match(r.show('main', 'test/cart.test.js') ?? '', /fractional cents/, 'The new test "a discount never leaves fractional cents" is not on main.');
});

test('the README typo fix is a separate commit', async () => {
  const r = await repo();
  assert.match(r.show('main', 'README.md') ?? '', /never receive/, 'The README typo fix (recieve → receive) is not committed.');
  for (const commit of (await newCommits()).filter((c) => c.files.some((file) => file.path === 'README.md'))) {
    const code = commit.files.filter((file) => /^(src|test)\//.test(file.path)).map((file) => file.path);
    same(code, [], `Commit "${commit.subject}" mixes the README fix with ${list(code)}. Documentation and code changes are different concerns.`);
  }
});

test('every new commit subject says what changed', async () => {
  for (const commit of await newCommits()) {
    const problems = subjectProblems(commit.subject);
    same(problems, [], `The subject "${commit.subject}" has problems: ${problems.join('; ')}. Reword it with git commit --amend (last commit) or git rebase -i.`);
  }
});

test('the tests pass at the tip of main', async () => {
  const run = (await repo()).testsAt('main');
  assert.ok(run.ok, `npm test fails on main: ${run.failed.map((name) => `"${name}"`).join(', ') || 'see npm test in scenarios/hygiene'}.`);
});
