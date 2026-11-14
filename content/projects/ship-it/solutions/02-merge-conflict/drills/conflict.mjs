// The reference solution of step 2 as a drill (see steps/02-merge-conflict.md).
export default function conflict({ git, tryGit, write }) {
  git('switch', 'main');
  const merge = tryGit('merge', 'feature/bulk-discount');
  if (merge.code === 0) throw new Error('The merge was expected to stop with a conflict in src/price.js.');

  // Keep both intents: the bulk discount from the branch and the rounding from main.
  write('src/price.js', [
    '// Prices are in cents. A unit price may have a fraction of a cent (bulk parts are priced per 1000).',
    'export function lineTotal(item) {',
    '  const rate = item.qty >= 10 ? 0.9 : 1;',
    '  return Math.round(item.unitPrice * item.qty * rate);',
    '}',
    '',
  ].join('\n'));
  git('add', 'src/price.js');
  git('commit', '--no-edit');
}
