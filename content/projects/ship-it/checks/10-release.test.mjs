import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reference, same, scenario } from './_helpers.mjs';

let pending;
const repo = () => (pending ??= scenario('release'));
const seed = () => reference('release');
const RELEASE = /^## \[(\d+\.\d+\.\d+)\](?:\s+-\s+(\S+))?\s*$/;

/** The CHANGELOG at the tag, split into release sections: [{ version, date, text }]. */
function sections(changelog) {
  const out = [];
  for (const line of changelog.split('\n')) {
    const heading = RELEASE.exec(line);
    if (heading) out.push({ version: heading[1], date: heading[2] ?? null, text: '' });
    else if (/^## /.test(line)) out.push({ version: null, date: null, text: '' });
    else if (out.length) out[out.length - 1].text += `${line}\n`;
  }
  return out.filter((section) => section.version);
}

test('v1.2.0 is an annotated tag on the tip of main', async () => {
  const r = await repo();
  const type = r.tryGit('cat-file', '-t', 'refs/tags/v1.2.0');
  if (type.code !== 0) {
    const others = r.git('tag', '--list').split('\n').filter((name) => name && !['v1.0.0', 'v1.1.0'].includes(name));
    assert.fail(`There is no tag v1.2.0${others.length ? ` (found ${others.join(', ')})` : ''}. This release has a new feature and two fixes since v1.1.0 and no breaking change: under semantic versioning that is a minor release, 1.2.0.`);
  }
  assert.equal(type.stdout.trim(), 'tag', 'v1.2.0 is a lightweight tag. Release tags should be annotated (git tag -a v1.2.0 -m "..."), so they record who tagged, when, and why.');
  assert.equal(r.rev('v1.2.0'), r.rev('main'), 'v1.2.0 does not point at the tip of main. Tag the release commit.');
  assert.ok(r.git('for-each-ref', '--format=%(contents)', 'refs/tags/v1.2.0').trim(), 'The tag message is empty.');
});

test('the release is one commit on top of the old main that changes only package.json and CHANGELOG.md', async () => {
  const r = await repo();
  const [tip] = r.commits('main^!');
  assert.equal(tip.parents[0], seed().main, 'main should be the seeded history plus exactly one release commit.');
  const files = tip.files.map((file) => file.path).sort();
  same(files, ['CHANGELOG.md', 'package.json'], `The release commit changes ${files.join(', ')}. A release commit only bumps the version and records the changes.`);
  assert.equal(r.rev('v1.1.0'), r.rev(`${seed().main}~4`), 'The old tag v1.1.0 moved. Published tags never move.');
  const busy = r.inProgress();
  assert.equal(busy, null, `${busy} is still in progress in scenarios/release.`);
  same(r.status(), [], 'The working tree is not clean.');
});

test('package.json says 1.2.0 at the tag', async () => {
  const r = await repo();
  const text = r.show('v1.2.0', 'package.json');
  assert.ok(text !== null, 'There is no tag v1.2.0 yet, so there is no released package.json to read.');
  let version;
  try { ({ version } = JSON.parse(text)); } catch { assert.fail('package.json at v1.2.0 is not valid JSON.'); }
  assert.equal(version, '1.2.0', `package.json says "${version}" at v1.2.0. Bump "version" in the same commit you tag.`);
});

test('CHANGELOG.md has a dated 1.2.0 section above 1.1.0', async () => {
  const r = await repo();
  const releases = sections(r.show('v1.2.0', 'CHANGELOG.md') ?? '');
  assert.equal(releases[0]?.version, '1.2.0', `The newest release heading in CHANGELOG.md is ${releases[0] ? `[${releases[0].version}]` : 'missing'}. Add "## [1.2.0] - YYYY-MM-DD" above "## [1.1.0]".`);
  assert.equal(releases[1]?.version, '1.1.0', 'Keep the older releases below the new one, unchanged.');
  const date = releases[0].date ?? '';
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) && new Date(`${date}T00:00:00Z`).toISOString().startsWith(date), `The 1.2.0 heading needs the release date as YYYY-MM-DD, like "## [1.2.0] - 2026-11-12". Found "${date || 'no date'}".`);
});

test('the 1.2.0 section lists the feature under Added and both fixes under Fixed', async () => {
  const r = await repo();
  const [latest] = sections(r.show('v1.2.0', 'CHANGELOG.md') ?? '');
  assert.ok(latest?.version === '1.2.0', 'There is no 1.2.0 section yet.');
  const parts = {};
  let current = null;
  for (const line of latest.text.split('\n')) {
    const heading = /^### (\w+)/.exec(line);
    if (heading) { current = heading[1].toLowerCase(); parts[current] = ''; } else if (current) parts[current] += `${line}\n`;
  }
  assert.ok(parts.added !== undefined && parts.fixed !== undefined, 'Group the entries under "### Added" and "### Fixed" headings, as the older releases do.');
  assert.match(parts.added, /tag/i, 'Under Added, describe the new feature: tags on notes and the tag filter.');
  assert.match(parts.fixed, /trim|whitespace/i, 'Under Fixed, mention that titles are now trimmed.');
  assert.match(parts.fixed, /404|missing|does not exist|not found/i, 'Under Fixed, mention the 404 for a note that does not exist.');
  assert.doesNotMatch(latest.text, /helper/i, 'Leave internal chores such as "Tidy the test helpers" out: a changelog is written for the people who use the service.');
});
