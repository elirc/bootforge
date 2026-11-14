// The reference solution of step 1 as a drill: the same git commands you would type, in order.
// The check seeds a fresh scenarios/hygiene copy in a temporary folder and runs this function in it.
export default function hygiene({ git, read, write }) {
  // Drop the debug line before staging anything (git add -p is the interactive way).
  write('src/cart.js', read('src/cart.js').replace("  console.log('DEBUG orderTotal', lines);\n", ''));

  write('.gitignore', '# Local secrets and logs never belong in history.\n.env\n*.log\nnode_modules/\n');
  git('add', '.gitignore');
  git('commit', '-m', 'Ignore local secrets and log files');

  git('add', 'src/cart.js', 'test/cart.test.js');
  git('commit', '-m', 'Round order discounts to whole cents', '-m', 'A 15% discount on 999 cents gave 849.15. The discount is now rounded, so a total is always a whole number of cents.');

  git('add', 'README.md');
  git('commit', '-m', 'Fix a typo in the README');
}
