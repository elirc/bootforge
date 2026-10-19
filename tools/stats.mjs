// Prints a content census: exercises per course/type/difficulty.
import fs from 'node:fs';
import path from 'node:path';

const BUILD = path.resolve('content/build');
const files = fs.readdirSync(BUILD).filter((f) => f.endsWith('.json'));
const rows = [];
let g = { code: 0, quiz: 0, output: 0, written: 0, total: 0, lessons: 0 };

for (const f of files) {
  const c = JSON.parse(fs.readFileSync(path.join(BUILD, f), 'utf8'));
  const r = { course: c.id, order: c.order, code: 0, quiz: 0, output: 0, written: 0, total: 0, lessons: 0 };
  for (const m of c.modules)
    for (const l of m.lessons) {
      r.lessons++;
      for (const ex of l.exercises) {
        r[ex.type]++;
        r.total++;
      }
    }
  for (const k of ['code', 'quiz', 'output', 'written', 'total', 'lessons']) g[k] += r[k];
  rows.push(r);
}
rows.sort((a, b) => a.order - b.order);
const pad = (s, n) => String(s).padEnd(n);
console.log(pad('course', 28) + pad('lessons', 9) + pad('code', 7) + pad('quiz', 7) + pad('output', 8) + pad('written', 9) + 'total');
for (const r of rows)
  console.log(pad(r.course, 28) + pad(r.lessons, 9) + pad(r.code, 7) + pad(r.quiz, 7) + pad(r.output, 8) + pad(r.written, 9) + r.total);
console.log('-'.repeat(66));
console.log(pad('TOTAL', 28) + pad(g.lessons, 9) + pad(g.code, 7) + pad(g.quiz, 7) + pad(g.output, 8) + pad(g.written, 9) + g.total);
