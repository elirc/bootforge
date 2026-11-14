// The reference solution of step 5 as a drill (see steps/05-bisect.md).
export default function bisect({ git, node }) {
  const first = git('rev-list', '--max-parents=0', 'main').trim();
  git('bisect', 'start', 'main', first);
  // git checks out commits and runs the tests on each; exit code 0 means good, 1 to 127 (not 125) bad.
  git('bisect', 'run', node, '--test', 'test/**/*.test.js');
  const bad = git('rev-parse', 'refs/bisect/bad').trim();
  git('bisect', 'reset');
  git('tag', 'first-bad', bad);
  git('revert', '--no-edit', 'first-bad');
}
