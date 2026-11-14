// The reference solution of step 4 as a drill (see steps/04-reflog-rescue.md).
export default function rescue({ git }) {
  // `git reflog` lists where HEAD has been; the lost work is the entry "commit: Test the CSV export".
  const entry = git('reflog', '--format=%H %gs').split('\n').find((line) => line.endsWith(' commit: Test the CSV export'));
  if (!entry) throw new Error('The reflog has no "Test the CSV export" entry.');
  git('branch', 'rescue/csv-export', entry.split(' ')[0]);
}
