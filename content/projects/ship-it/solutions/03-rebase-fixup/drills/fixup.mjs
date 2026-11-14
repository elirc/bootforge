// The reference solution of step 3 as a drill (see steps/03-rebase-fixup.md).
// By hand you run `git rebase -i main` and edit the todo list in your editor. A script cannot use an
// editor, so it sets sequence.editor to a small Node program that makes the same edit to the list.
import path from 'node:path';

const EDITOR = `const fs = require('node:fs');
const file = process.argv[2];
const lines = fs.readFileSync(file, 'utf8').split('\\n');
const [typo] = lines.splice(lines.findIndex((line) => / fix typo$/.test(line)), 1);
lines.splice(lines.findIndex((line) => / Add search to notes$/.test(line)) + 1, 0, typo.replace(/^pick /, 'fixup '));
fs.writeFileSync(file, lines.join('\\n'));
`;

export default function fixup({ git, write, dir, node }) {
  write('.git/todo-editor.cjs', EDITOR);
  const quote = (file) => `"${file.replaceAll('\\', '/')}"`;
  git('switch', 'feature/search');
  git('-c', `sequence.editor=${quote(node)} ${quote(path.join(dir, '.git', 'todo-editor.cjs'))}`, 'rebase', '-i', 'main');
  git('switch', 'main');
}
