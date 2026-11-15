// Prints a content census: lessons and exercises per course, one column per exercise type present.
// Exercises listed in content/retired.json are counted in a separate "retired" column, not in the type columns.
import fs from 'node:fs';
import path from 'node:path';

const BUILD = path.resolve('content/build');
const RETIRED_FILE = path.resolve('content/retired.json');
let retired = new Set();
try {
  if (fs.existsSync(RETIRED_FILE)) retired = new Set(JSON.parse(fs.readFileSync(RETIRED_FILE, 'utf8')).map((item) => (typeof item === 'string' ? item : item?.id)));
} catch (err) {
  console.warn(`ignoring content/retired.json: ${String(err?.message ?? err)}`);
}
const files = fs.readdirSync(BUILD).filter((f) => f.endsWith('.json'));
// Familiar types lead; anything else found in the content follows in first-seen order.
const PREFERRED = ['code', 'quiz', 'output', 'written', 'flashcard', 'parsons', 'fill', 'spot', 'match', 'steps'];
const seen = new Set();
const rows = [];
const grand = { counts: {}, total: 0, lessons: 0, retired: 0 };

for (const f of files) {
  const c = JSON.parse(fs.readFileSync(path.join(BUILD, f), 'utf8'));
  const r = { course: c.id, order: c.order, counts: {}, total: 0, lessons: 0, retired: 0 };
  for (const m of c.modules ?? [])
    for (const l of m.lessons ?? []) {
      r.lessons++;
      for (const ex of l.exercises ?? []) {
        if (retired.has(ex.id)) { r.retired++; continue; }
        const type = String(ex.type ?? 'unknown');
        seen.add(type);
        r.counts[type] = (r.counts[type] ?? 0) + 1;
        r.total++;
      }
    }
  for (const [type, n] of Object.entries(r.counts)) grand.counts[type] = (grand.counts[type] ?? 0) + n;
  grand.total += r.total;
  grand.lessons += r.lessons;
  grand.retired += r.retired;
  rows.push(r);
}
rows.sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || String(a.course).localeCompare(String(b.course)));

const types = [...PREFERRED.filter((t) => seen.has(t)), ...[...seen].filter((t) => !PREFERRED.includes(t))];
const pad = (s, n) => String(s).padEnd(n);
const nameWidth = Math.max(28, ...rows.map((r) => String(r.course).length + 2));
const width = (type) => Math.max(type.length, String(grand.counts[type] ?? 0).length) + 2;
const showRetired = grand.retired > 0;
const line = (name, lessons, counts, total, retiredCount) =>
  pad(name, nameWidth) + pad(lessons, 9) + types.map((t) => pad(counts[t] ?? 0, width(t))).join('') + (showRetired ? pad(total, 8) + retiredCount : total);

const header = pad('course', nameWidth) + pad('lessons', 9) + types.map((t) => pad(t, width(t))).join('') + (showRetired ? pad('total', 8) + 'retired' : 'total');
console.log(header);
for (const r of rows) console.log(line(r.course, r.lessons, r.counts, r.total, r.retired));
console.log('-'.repeat(header.length));
console.log(line('TOTAL', grand.lessons, grand.counts, grand.total, grand.retired));
console.log(`Retired exercises (content/retired.json): ${grand.retired}${retired.size > grand.retired ? ` (${retired.size - grand.retired} listed ids not found)` : ''}`);
