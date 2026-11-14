// Prints a content census: exercises per course and type, tiers, and estimated core hours.
// Tiers come from server/tiers-core.mjs, the same function the server runs at load time.
import fs from 'node:fs';
import path from 'node:path';
import { assignTiers, estimateMinutes } from '../server/tiers-core.mjs';

const BUILD = path.resolve('content/build');
const TYPES = ['code', 'quiz', 'output', 'written', 'parsons', 'fill', 'spot', 'match', 'flashcard', 'steps', 'trace', 'estimate', 'review', 'branch', 'diagram'];
const TIERS = ['core', 'extra', 'challenge'];
const files = fs.readdirSync(BUILD).filter((f) => f.endsWith('.json'));
const rows = [];
const blank = () => ({ lessons: 0, total: 0, coreMinutes: 0, ...Object.fromEntries([...TYPES, ...TIERS].map((k) => [k, 0])) });
const g = blank();

for (const f of files) {
  const c = assignTiers(JSON.parse(fs.readFileSync(path.join(BUILD, f), 'utf8')));
  const r = { course: c.id, order: c.order, ...blank() };
  for (const m of c.modules)
    for (const l of m.lessons) {
      r.lessons++;
      for (const ex of l.exercises) {
        if (ex.type in r) r[ex.type]++;
        r[ex.tier]++;
        if (ex.tier === 'core') r.coreMinutes += estimateMinutes(ex);
        r.total++;
      }
    }
  for (const k of Object.keys(g)) g[k] += r[k];
  rows.push(r);
}
rows.sort((a, b) => a.order - b.order);

const short = { code: 'code', quiz: 'quiz', output: 'out', written: 'writ', parsons: 'pars', fill: 'fill', spot: 'spot', match: 'match', flashcard: 'flash', steps: 'steps', trace: 'trace', estimate: 'est', review: 'rev', branch: 'brch', diagram: 'diag', core: 'core', extra: 'extra', challenge: 'chal' };
const cols = [['lessons', 'lessons', 8], ...[...TYPES, ...TIERS].map((k) => [k, short[k], 7]), ['total', 'total', 7], ['coreHours', 'core h', 7]];
const pad = (s, n) => String(s).padEnd(n);
const line = (name, r) => pad(name, 28) + cols.map(([k, , w]) => pad(k === 'coreHours' ? (r.coreMinutes / 60).toFixed(1) : r[k], w)).join('');
const header = pad('course', 28) + cols.map(([, label, w]) => pad(label, w)).join('');
console.log(header);
for (const r of rows) console.log(line(r.course, r));
console.log('-'.repeat(header.length));
console.log(line('TOTAL', g));
console.log(`\nCore hours are estimated with estimateMinutes() over core exercises only.`);
