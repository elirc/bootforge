// The reference solution of step 10 as a drill (see steps/10-release.md).
export default function release({ git, read, write }) {
  // One feature and two fixes since v1.1.0, nothing breaking: a minor release.
  const pkg = JSON.parse(read('package.json'));
  pkg.version = '1.2.0';
  write('package.json', `${JSON.stringify(pkg, null, 2)}\n`);

  const entry = [
    '## [1.2.0] - 2026-11-12',
    '',
    '### Added',
    '',
    '- Tags on notes, and a tag filter for the note list.',
    '',
    '### Fixed',
    '',
    '- Whitespace around note titles is trimmed.',
    '- Asking for a note that does not exist answers 404.',
    '',
  ].join('\n');
  write('CHANGELOG.md', read('CHANGELOG.md').replace('## [1.1.0]', `${entry}\n## [1.1.0]`));

  git('add', 'package.json', 'CHANGELOG.md');
  git('commit', '-m', 'Release v1.2.0');
  git('tag', '-a', 'v1.2.0', '-m', 'Version 1.2.0: note tags, trimmed titles, 404 for missing notes');
}
