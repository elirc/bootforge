import { describe, it, expect } from 'vitest';
import { deepErrors } from '../tools/deep.mjs';
import { huntLines, spoilsHunt } from '../client/src/md.tsx';

const course = { id: 'c', modules: [{ id: 'm', lessons: [{ id: 'l', exercises: [] }] }] };
const words = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');

describe('go-deeper files', () => {
  it('accepts a well-formed deep dive', () => {
    expect(deepErrors({ course: 'c', lessons: { 'm/l': { markdown: `### How it works\n\n${words(300)}\n\n\`\`\`js\nconst x = 1;\n\`\`\`` } } }, course)).toEqual([]);
  });
  it('rejects unknown lessons, short text, top-level headings, links and open fences', () => {
    const errors = deepErrors({ course: 'c', lessons: {
      'm/nope': { markdown: words(300) },
      'm/l': { markdown: `## Big heading\n${words(50)} https://example.com\n\`\`\`js\nopen` },
    } }, course).join('\n');
    expect(errors).toMatch(/no such lesson/);
    expect(errors).toMatch(/\d+ words \(want/);
    expect(errors).toMatch(/### or deeper/);
    expect(errors).toMatch(/external links/);
    expect(errors).toMatch(/unbalanced code fence/);
  });
});

describe('bug-hunt spoilers', () => {
  const base = ['function deleteTask(req) {', '  const task = store.get(Number(req.params.id));', '  if (!task || task.ownerId !== req.user.id) return send(404, {});', '  store.delete(Number(req.params.id));', '  return send(204, null);', '}'].join('\n');
  const variant = base.replace('!task || task.ownerId !== req.user.id', '!task');
  it('folds a code map that mostly matches an unsolved hunt', () => {
    expect(spoilsHunt(base, new Set(huntLines(variant)))).toBe(true);
  });
  it('leaves unrelated maps, short snippets and solved hunts alone', () => {
    expect(spoilsHunt('const a = 1;\nconst b = 2;\nconsole.log(a + b);\nexport default a;\nlet c = 3;', new Set(huntLines(variant)))).toBe(false);
    expect(spoilsHunt('const a = 1;', new Set(['const a = 1;']))).toBe(false);
    expect(spoilsHunt(base, new Set())).toBe(false);
  });
});
