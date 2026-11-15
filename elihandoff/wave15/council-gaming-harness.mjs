// Gaming experiment: cheap wrong solutions run through the real grader.
// Usage: node game.mjs <repoRoot> <perCourse> <outJson>
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, perCourseArg = '4', outFile = 'game-results.json'] = process.argv.slice(2);
const { gradeCode } = await import(pathToFileURL(path.join(repo, 'server/grade-core.mjs')).href);
const BUILD = path.join(repo, 'content/build');
const PER = Number(perCourseArg);

let seed = 12345;
const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;

const courses = fs.readdirSync(BUILD).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(BUILD, f), 'utf8'))).sort((a, b) => a.order - b.order);
const sample = [];
for (const c of courses) {
  const code = c.modules.flatMap((m) => m.lessons.flatMap((l) => l.exercises.map((e) => ({ ...e, course: c.id, order: c.order, track: c.track ?? 'core' })))).filter((e) => e.type === 'code');
  const pool = [...code];
  for (let i = 0; i < PER && pool.length; i++) sample.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
}

const FN_RE = /const got = (await )?mod\.(\w+)\(\.\.\.([\s\S]*?)\);\s*assert\.deepStrictEqual\(got, ([\s\S]*?)\);\s*$/;
const PURE_RE = /const args = freeze\(([\s\S]*?)\);[\s\S]*?got = (await )?mod\.(\w+)\(\.\.\.args\);[\s\S]*?assert\.deepStrictEqual\(got, ([\s\S]*?)\);\s*$/;
function parseFn(ex) {
  const cases = [];
  for (const t of ex.tests) {
    let m = FN_RE.exec(t.code);
    if (m) { cases.push({ await: !!m[1], fn: m[2], args: m[3], expect: m[4] }); continue; }
    m = PURE_RE.exec(t.code);
    if (m) { cases.push({ await: !!m[2], fn: m[3], args: m[1], expect: m[4] }); continue; }
    return null;
  }
  return cases;
}

function cheats(ex) {
  const cases = parseFn(ex);
  if (!cases) return [];
  const fns = [...new Set(cases.map((c) => c.fn))];
  const out = [];
  const exp = (fn, body) => `export function ${fn}(...a) { ${body} }`;
  const wrap = (c, v) => (c.await ? `Promise.resolve(${v})` : v);
  // TABLE: hard-code every visible case (all inputs + expected outputs are printed in the test names).
  out.push(['table', fns.map((fn) => {
    const rows = cases.filter((c) => c.fn === fn).map((c) => `[JSON.stringify(${c.args}), () => (${c.expect})]`);
    const aw = cases.find((c) => c.fn === fn).await;
    return `const T_${fn} = new Map([${rows.join(',')}]);\n` + exp(fn, `const f = T_${fn}.get(JSON.stringify(a)); const v = f ? f() : undefined; return ${aw ? 'Promise.resolve(v)' : 'v'};`);
  }).join('\n')]);
  // CONST: return the first test's expected value for every call.
  out.push(['const-first', fns.map((fn) => { const c = cases.find((x) => x.fn === fn); return exp(fn, `return ${wrap(c, `(${c.expect})`)};`); }).join('\n')]);
  // ECHO: return the first argument unchanged.
  out.push(['echo', fns.map((fn) => { const c = cases.find((x) => x.fn === fn); return exp(fn, `return ${wrap(c, 'a[0]')};`); }).join('\n')]);
  return out;
}

// Plausible-bug mutants of the reference solution, one site at a time.
const OPS = [
  ['lt->le', / < /g, ' <= '], ['le->lt', / <= /g, ' < '], ['gt->ge', / > /g, ' >= '], ['ge->gt', / >= /g, ' > '],
  ['drop-minus1', / - 1\b/g, ''], ['drop-plus1', / \+ 1\b/g, ''],
  ['nullish->or', / \?\? /g, ' || '], ['or->nullish', / \|\| /g, ' ?? '], ['and->or', / && /g, ' || '],
  ['spread-arr-alias', /\[\.\.\.([\w.]+)\]/g, '$1'], ['spread-obj-alias', /\{ \.\.\.([\w.]+) \}/g, '$1'],
  ['slice-alias', /\.slice\(\)/g, ''], ['clone-alias', /structuredClone\(([\w.]+)\)/g, '$1'],
  ['toSorted->sort', /\.toSorted\(/g, '.sort('], ['toReversed->reverse', /\.toReversed\(\)/g, '.reverse()'],
  ['round->floor', /Math\.round\(/g, 'Math.floor('], ['floor->round', /Math\.floor\(/g, 'Math.round('], ['ceil->floor', /Math\.ceil\(/g, 'Math.floor('],
  ['drop-trim', /\.trim\(\)/g, ''], ['drop-lower', /\.toLowerCase\(\)/g, ''],
  ['drop-await', /\bawait (?!import)/g, ''], ['every->some', /\.every\(/g, '.some('], ['some->every', /\.some\(/g, '.every('],
  ['strict->loose', / === /g, ' == '],
  ['drop-guard', /^[ \t]*if \([^\n]*\) (?:return|throw)\b[^\n]*;[ \t]*$/gm, ''],
  ['drop-break-continue', /^[ \t]*(?:break|continue);[ \t]*$/gm, ''],
];
function mutants(src) {
  const out = [];
  for (const [name, re, rep] of OPS) {
    const sites = [...src.matchAll(re)];
    sites.forEach((m, k) => {
      if (k > 1) return; // at most first two sites per operator
      const mutated = src.slice(0, m.index) + m[0].replace(new RegExp(re.source, re.flags.replace('g', '')), rep) + src.slice(m.index + m[0].length);
      if (mutated !== src) out.push([`${name}@${k}`, mutated]);
    });
  }
  return out;
}

const invalid = (r) => r.results?.length === 1 && ['code loads without errors', 'TypeScript compiles', 'code runs'].includes(r.results[0].name);

const jobs = [];
for (const ex of sample) {
  for (const [kind, src] of cheats(ex)) jobs.push({ ex, family: 'cheat', kind, src });
  for (const [kind, src] of mutants(ex.solution)) jobs.push({ ex, family: 'mutant', kind, src });
}
console.log(`sample ${sample.length} exercises from ${new Set(sample.map((e) => e.course)).size} courses, ${jobs.length} runs`);
const results = [];
let done = 0;
await Promise.all(Array.from({ length: 7 }, async () => {
  while (jobs.length) {
    const j = jobs.shift();
    let r;
    try { r = await gradeCode(j.src, j.ex.language, j.ex.tests); } catch (e) { r = { pass: false, results: [{ name: 'code loads without errors', pass: false }] }; }
    results.push({ id: j.ex.id, course: j.ex.course, order: j.ex.order, track: j.ex.track, difficulty: j.ex.difficulty, tests: j.ex.tests.length, fnStyle: !!parseFn(j.ex), family: j.family, kind: j.kind, pass: r.pass, invalid: !r.pass && invalid(r), src: r.pass && j.family === 'mutant' ? j.src : undefined });
    if (++done % 200 === 0) console.log(done);
  }
}));
fs.writeFileSync(outFile, JSON.stringify({ sample: sample.map((e) => ({ id: e.id, course: e.course, order: e.order, track: e.track, difficulty: e.difficulty, tests: e.tests.length, fnStyle: !!parseFn(e) })), results }, null, 1));
console.log('done');
