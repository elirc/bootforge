import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fnEx, codeEx, sqlRowsCheck, notNullProbes, defaultExampleCount, TYPE_TESTS_NAME } from '../content/src/_lib.mjs';
import { gradeCode, runSnippet, typeCheck, warmTypeCheck, TYPECHECK_ROW, HIDDEN_MESSAGE } from '../server/grade-core.mjs';
import { generateMutants, maskSource, runMutants, summarize, isSqlSolution } from '../tools/mutants.mjs';
import { floorIssues, isStrictCourse, readRetiredIds, shortestOptionStats, tellErrors } from '../tools/validate.mjs';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
// Every case here runs the real grader (a child process each); allow for a busy machine.
vi.setConfig({ testTimeout: 240_000, hookTimeout: 300_000 });
// The first type check in a process parses lib.dom and @types/node: seconds normally, much longer on a busy machine.
beforeAll(() => warmTypeCheck(), 300_000);
const base = { slug: 's', title: 't', prompt: 'p', explanation: 'e' };

// ---------- B1 + B2: fnEx ----------

describe('fnEx: frozen inputs, hidden cases, property tests', () => {
  const sortEx = fnEx({
    ...base, fn: 'sorted',
    cases: [
      { args: [[3, 1, 2]], expect: [1, 2, 3] },
      { args: [[2, 1]], expect: [1, 2] },
      { args: [[]], expect: [], label: 'edge: empty input' },
      { args: [[5, 5, 1]], expect: [1, 5, 5] },
    ],
    solution: 'export const sorted = (xs) => [...xs].sort((a, b) => a - b);',
    property: { gen: '[array(int(0, 6), () => int(-20, 20))]', runs: 25 },
  });

  it('names only the first examples with values; the rest are hidden by label', () => {
    expect(sortEx.tests.map((t) => t.name)).toEqual([
      'sorted([3,1,2]) → [1,2,3]',
      'sorted([2,1]) → [1,2]',
      'hidden case 3 (edge: empty input)',
      'hidden case 4',
      'sorted agrees with the reference solution on 25 generated inputs',
    ]);
    expect(sortEx.tests[2]).toMatchObject({ hidden: true, label: 'edge: empty input' });
    expect(sortEx.tests[2].input).toBeUndefined();
    expect(defaultExampleCount(1)).toBe(1);
    expect(defaultExampleCount(3)).toBe(1);
    expect(defaultExampleCount(4)).toBe(2);
  });

  it('passes the reference solution', async () => {
    expect((await gradeCode(sortEx.solution, 'js', sortEx.tests)).pass).toBe(true);
  });

  it('fails a solution that mutates its input, with a clear message', async () => {
    const r = await gradeCode('export const sorted = (xs) => xs.sort((a, b) => a - b);', 'js', sortEx.tests);
    expect(r.pass).toBe(false);
    expect(r.results[0].message).toMatch(/must not modify its inputs/);
  });

  it('lets an exercise opt out with mutates: true', async () => {
    const ex = fnEx({ ...base, fn: 'pushOne', mutates: true, cases: [{ args: [[1]], expect: [1, 1] }], solution: 'export const pushOne = (xs) => { xs.push(1); return xs; };' });
    expect((await gradeCode(ex.solution, 'js', ex.tests)).pass).toBe(true);
  });

  it('rejects a lookup table of the visible test names, without leaking hidden values', async () => {
    const table = 'const T = new Map([["[[3,1,2]]", [1,2,3]], ["[[2,1]]", [1,2]]]); export const sorted = (...a) => T.get(JSON.stringify(a));';
    const r = await gradeCode(table, 'js', sortEx.tests);
    expect(r.pass).toBe(false);
    const hidden = r.results.filter((x) => x.hidden);
    expect(hidden.length).toBe(2);
    for (const row of hidden) {
      expect(row.message).toBe(HIDDEN_MESSAGE);
      expect(row).not.toHaveProperty('expected');
      expect(row).not.toHaveProperty('actual');
      expect(row).not.toHaveProperty('input');
      expect(JSON.stringify(row)).not.toMatch(/5, ?5/);
    }
  });

  it('a hidden case that throws reports the error class only', async () => {
    const r = await gradeCode('export const sorted = (xs) => { if (!xs.length) throw new RangeError("secret " + JSON.stringify(xs)); return [...xs].sort((a, b) => a - b); };', 'js', sortEx.tests);
    const row = r.results.find((x) => x.name.startsWith('hidden case 3'));
    expect(row.pass).toBe(false);
    expect(row.message).toMatch(/RangeError/);
    expect(row.message).not.toMatch(/secret/);
  });

  it('the property test catches a bug the fixed cases miss', async () => {
    const r = await gradeCode('export const sorted = (xs) => [...xs].sort();', 'js', sortEx.tests);
    expect(r.pass).toBe(false);
    const prop = r.results.at(-1);
    expect(prop.pass).toBe(false);
    expect(prop.message).toMatch(/generated input \d+ of 25/);
    expect(prop.expected).toBeUndefined();
  });

  it('validates property options at build time', () => {
    expect(() => fnEx({ ...base, fn: 'f', cases: [{ args: [1], expect: 1 }], solution: 'export const f = (x) => x;', property: { gen: '42' } })).toThrow(/args array/);
    expect(() => fnEx({ ...base, fn: 'f', cases: [{ args: [1], expect: 1 }], solution: 'export const f = (x) => x;', property: { gen: '[1]', runs: 0 } })).toThrow(/runs/);
  });

  it('supports TypeScript references in property tests', async () => {
    const ex = fnEx({ ...base, fn: 'double', language: 'ts', cases: [{ args: [2], expect: 4 }], solution: 'export function double(n: number): number { return n * 2; }', property: { gen: '[int(-50, 50)]', runs: 10 } });
    expect((await gradeCode(ex.solution, 'ts', ex.tests)).pass).toBe(true);
    expect((await gradeCode('export function double(n: number): number { return n === 2 ? 4 : n; }', 'ts', ex.tests)).pass).toBe(false);
  });
});

// ---------- B5: TypeScript ----------

describe('TypeScript type-checking', () => {
  it('fails a submission with type errors, with line numbers, and still runs the tests', async () => {
    const r = await gradeCode('export function add(a: number, b: number): number { return a + b; }\nexport const label: string = add(1, 2);', 'ts', [{ name: 'adds', code: 'assert.equal(mod.add(1, 2), 3);' }]);
    expect(r.pass).toBe(false);
    expect(r.results[0]).toMatchObject({ name: TYPECHECK_ROW, pass: false });
    expect(r.results[0].message).toMatch(/line 2: Type 'number' is not assignable to type 'string'/);
    expect(r.results[1]).toMatchObject({ name: 'adds', pass: true });
    expect(typeof r.typeCheckMs).toBe('number');
  });

  it('rejects implicit any in strict mode', async () => {
    const r = await gradeCode('export function pluck(items, key) { return items.map((i) => i[key]); }', 'ts', [{ name: 'x', code: 'assert.ok(true);' }]);
    expect(r.results[0].pass).toBe(false);
    expect(r.results[0].message).toMatch(/implicitly has an 'any' type/);
  });

  it('checks typeTests with @ts-expect-error in the same program', async () => {
    const typeTests = "import { pluck } from './solution';\n// @ts-expect-error unknown key\npluck([{ a: 1 }], 'nope');\nconst ok: number[] = pluck([{ a: 1 }], 'a');";
    const ex = codeEx({ ...base, language: 'ts', solution: 'export function pluck<T, K extends keyof T>(items: T[], key: K): T[K][] { return items.map((i) => i[key]); }',
      tests: [{ name: 'plucks', code: "assert.deepStrictEqual(mod.pluck([{ a: 1 }], 'a'), [1]);" }], typeTests });
    expect(ex.tests.at(-1).name).toBe(TYPE_TESTS_NAME);
    const good = await gradeCode(ex.solution, 'ts', ex.tests);
    expect(good.pass).toBe(true);
    expect(good.results.map((x) => x.name)).toEqual([TYPECHECK_ROW, 'plucks', TYPE_TESTS_NAME]);
    const loose = await gradeCode('export function pluck(items: any[], key: string): any[] { return items.map((i) => i[key]); }', 'ts', ex.tests);
    expect(loose.pass).toBe(false);
    expect(loose.results.find((x) => x.name === TYPE_TESTS_NAME).message).toMatch(/Unused '@ts-expect-error' directive/);
    expect(() => codeEx({ ...base, solution: 'x', tests: [{ name: 'a', code: '' }], typeTests: 'x' })).toThrow(/language: 'ts'/);
  });

  it('reuses the compiler host: a warm check is fast', async () => {
    await typeCheck('export const a = 1;');
    const started = performance.now();
    const out = await typeCheck('export const b: number = 2;');
    expect(out.solution).toEqual([]);
    expect(performance.now() - started).toBeLessThan(15000); // tens of ms normally; generous for a loaded machine
  });
});

// ---------- E1: real libraries ----------

describe('real libraries in the grader', () => {
  it('drives a real Express app in-process with inject()', async () => {
    const app = "import express from 'express';\nexport function makeApp() {\n  const app = express();\n  app.use(express.json());\n  app.post('/items', async (req, res) => { await null; res.status(201).set('X-Id', '7').json({ id: 7, ...req.body }); });\n  app.use((err, req, res, next) => res.status(400).json({ error: 'bad json' }));\n  return app;\n}";
    const r = await gradeCode(app, 'js', [
      { name: 'creates', code: "const r = await inject(mod.makeApp(), { method: 'POST', url: '/items', body: { title: 'a' } }); assert.equal(r.status, 201); assert.equal(r.headers['x-id'], '7'); assert.deepStrictEqual(r.json, { id: 7, title: 'a' });" },
      { name: 'unknown route is a 404', code: "const r = await inject(mod.makeApp(), { url: '/nope' }); assert.equal(r.status, 404);" },
      { name: 'bad JSON reaches the error middleware', code: "const r = await inject(mod.makeApp(), { method: 'POST', url: '/items', body: '{oops', headers: { 'content-type': 'application/json' } }); assert.equal(r.status, 400);" },
    ]);
    expect(r.results).toEqual(expect.arrayContaining([expect.objectContaining({ pass: true })]));
    expect(r.pass).toBe(true);
  });

  it('renders React with react-dom/server through render()', async () => {
    const r = await gradeCode("import React from 'react';\nexport function Count({ n }) { return React.createElement('span', { className: 'count' }, n > 99 ? '99+' : String(n)); }", 'js', [
      { name: 'caps at 99+', code: "const React = await import('react'); assert.equal(render(React.createElement(mod.Count, { n: 120 })), '<span class=\"count\">99+</span>');" },
    ]);
    expect(r.pass).toBe(true);
  });

  it('keeps the start-up marker out of learner output (gradeCode and runSnippet)', async () => {
    const r = await gradeCode("import express from 'express';\nconsole.log('hi');\nexport const kind = typeof express;", 'js', [{ name: 'k', code: "assert.equal(mod.kind, 'function');" }]);
    expect(r.pass).toBe(true);
    expect(r.stdout).toBe('hi\n');
    const s = await runSnippet("import express from 'express';\nconsole.log(typeof express);");
    expect(s.stdout.replace(/\r\n/g, '\n')).toBe('function\n');
    expect(s.timedOut).toBe(false);
  });

  it('still times out learner code that runs past the budget after start-up', async () => {
    const r = await gradeCode("import express from 'express';\nexport const x = express;\nwhile (true) {}", 'js', [{ name: 'x', code: 'assert.ok(mod.x);' }]);
    expect(r.pass).toBe(false);
    expect(r.results.at(-1)).toMatchObject({ name: 'finishes in time', pass: false });
  });

  it('does not resolve libraries outside the allowlist', async () => {
    const r = await gradeCode("import vite from 'vite';\nexport const x = vite;", 'js', [{ name: 'x', code: 'assert.ok(mod.x);' }]);
    expect(r.pass).toBe(false);
  });
});

// ---------- B4: SQL ----------

describe('SQL row checks and NOT NULL probes', () => {
  const seed = "CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT, score INTEGER); INSERT INTO t VALUES (1, 'a', 30), (2, 'b', 10), (3, 'c', 20);";
  const freshDb = () => { const db = new DatabaseSync(':memory:'); db.exec(seed); return db; };
  const test = (sql) => ({ name: 'rows', code: `const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec(${JSON.stringify(seed)});\n` + sqlRowsCheck({ freshDb, sql, call: 'db.prepare(mod.query).all().map((r) => ({ ...r }))' }) });
  const run = (query, t) => gradeCode(`export const query = ${JSON.stringify(query)};`, 'js', [t]);

  it('an ordered reference rejects a query that only matches by insertion order', async () => {
    const t = test('SELECT id, name FROM t ORDER BY id');
    expect((await run('SELECT id, name FROM t ORDER BY id', t)).pass).toBe(true);
    const missing = await run('SELECT id, name FROM t', t);
    expect(missing.pass).toBe(false);
    expect(missing.results[0].message).toMatch(/only ORDER BY guarantees/);
  });

  it('an unordered reference compares rows in any order', async () => {
    const t = test('SELECT name FROM t WHERE score > 15');
    expect((await run('SELECT name FROM t WHERE score > 15 ORDER BY name DESC', t)).pass).toBe(true);
    expect((await run('SELECT name FROM t WHERE score > 25', t)).pass).toBe(false);
  });

  it('adds a NULL-insert probe for each NOT NULL column the prompt names', async () => {
    const ddl = "CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL CHECK (kind IN ('a', 'b')));";
    const probes = notNullProbes({ ddl, prompt: 'Columns: `title TEXT NOT NULL`, `done` defaulting to 0, `kind` NOT NULL.', openDb: () => new DatabaseSync(':memory:') });
    expect(probes.map((p) => p.name)).toEqual(['tasks.title rejects NULL (NOT NULL)', 'tasks.kind rejects NULL (NOT NULL)']);
    const asTest = (p) => ({ name: p.name, code: "const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec(mod.ddl);\n" + p.code });
    expect((await gradeCode(`export const ddl = ${JSON.stringify(ddl)};`, 'js', probes.map(asTest))).pass).toBe(true);
    const loose = await gradeCode(`export const ddl = ${JSON.stringify(ddl.replace('title TEXT NOT NULL', 'title TEXT'))};`, 'js', probes.map(asTest));
    expect(loose.results.map((x) => x.pass)).toEqual([false, true]);
    expect(notNullProbes({ ddl, prompt: 'no constraint words here', openDb: () => new DatabaseSync(':memory:') })).toEqual([]);
  });
});

// ---------- B3: mutants ----------

describe('mutation tool', () => {
  it('never mutates strings, comments or regex literals, and skips known-equivalent classes', () => {
    const src = 'export function f(a, b) {\n  // a < b\n  const s = "x < y";\n  if (a === b) return 0;\n  return a < b && /a<b/.test(s) ? a ?? 1 : b;\n}';
    expect(maskSource(src)).toHaveLength(src.length);
    const ids = generateMutants(src).map((m) => m.id);
    expect(ids).toContain('lt->le@0');
    expect(ids).toContain('and->or@0');
    expect(ids).toContain('drop-guard@0');
    expect(ids.filter((id) => id.startsWith('lt->le'))).toHaveLength(1);
    for (const m of generateMutants(src)) {
      expect(m.src).toContain('"x < y"');
      expect(m.src).toContain('/a<b/');
      // Known-equivalent classes are never generated: `=== -> ==` and `?? -> ||`. (The drop-guard mutant
      // removes the whole `if (a === b)` line, and the literal after `??` may still be mutated by ±1.)
      expect(m.src).not.toMatch(/a == b(?!=)|a != b(?!=)/);
      expect(m.src).not.toMatch(/a \|\| \d/);
      if (m.op !== 'drop-guard') expect(m.src).toContain('a === b');
      expect(m.src).toMatch(/a \?\? \d/);
    }
  });

  it('generates SQL mutants for query exercises', () => {
    const sql = 'export const query = `\nSELECT name FROM t LEFT JOIN u ON u.t_id = t.id ORDER BY name DESC\n`;\n';
    expect(isSqlSolution(sql)).toBe(true);
    expect(generateMutants(sql).map((m) => m.op)).toEqual(expect.arrayContaining(['drop-order-by', 'left->inner-join', 'drop-desc']));
  });

  it('reports surviving mutants for a weakly tested exercise', async () => {
    const ex = { id: 'demo/m/l/adult', language: 'js', solution: 'export const isAdult = (age) => age >= 18;', tests: [{ name: 'adult', code: 'assert.equal(mod.isAdult(30), true); assert.equal(mod.isAdult(5), false);' }] };
    const [entry] = await runMutants([ex], { useCache: false, allow: {} });
    expect(entry.survivors.map((m) => m.op)).toContain('ge->gt');
    const [summary] = summarize([entry]);
    expect(summary.survivors).toBeGreaterThan(0);
    const [allowed] = await runMutants([ex], { useCache: false, allow: { [ex.id]: entry.survivors.map((m) => m.id) } });
    expect(allowed.survivors).toEqual([]);
  });
});

// ---------- validator rules ----------

describe('validator: tells, floor, strict courses, retired list', () => {
  const quiz = (id, options, answerIndex) => ({ id, type: 'quiz', options, answerIndex });
  const course = (extra, exercises) => ({ id: 'c', modules: [{ lessons: [{ exercises }] }], ...extra });
  const shortTell = (i) => quiz(`q${i}`, ['a long wrong option', 'another long wrong one', 'yes'], 2);
  const fair = (i) => quiz(`q${i}`, ['a long but wrong distractor', 'right', 'wrong'], 1);

  it('caps "correct option strictly the shortest" in strict courses', () => {
    expect(shortestOptionStats([{ id: 'a', options: ['xx', 'y', 'zz'], answerIndex: 1 }, { id: 'b', options: ['x', 'y', 'zz'], answerIndex: 1 }]).shortest).toBe(1);
    const items = [...Array.from({ length: 4 }, (_, i) => shortTell(i)), ...Array.from({ length: 6 }, (_, i) => fair(10 + i))];
    expect(tellErrors(course({ order: 70 }, items))[0]).toMatch(/strictly the shortest in 40.0% of quizzes/);
    expect(tellErrors(course({ order: 12 }, items))).toEqual([]);
    expect(tellErrors(course({ order: 12, strict: true }, items))).toHaveLength(1);
    expect(isStrictCourse({ order: 3, strict: true })).toBe(true);
    expect(isStrictCourse({ order: 69 })).toBe(false);
  });

  it('reports the d2+ floor: hints, tests, distinct expected values', () => {
    const weak = fnEx({ ...base, fn: 'f', difficulty: 2, hints: ['one'], cases: [{ args: [1], expect: true }, { args: [2], expect: true }], solution: 'export const f = () => true;' });
    expect(floorIssues({ ...weak, type: 'code' })).toEqual(['1 hint (floor 2)', '2 tests (floor 3)', '1 distinct expected value (floor 2: a constant could pass)']);
    const strong = fnEx({ ...base, fn: 'f', difficulty: 3, hints: ['a', 'b'], cases: [{ args: [1], expect: 1 }, { args: [2], expect: 2 }, { args: [3], expect: 3 }], solution: 'export const f = (x) => x;' });
    expect(floorIssues(strong)).toEqual([]);
    expect(floorIssues({ ...weak, difficulty: 1 })).toEqual([]);
  });

  it('flashcard() rejects unknown fields instead of dropping them', async () => {
    const { flashcard } = await import('../content/src/_lib.mjs');
    const card = { slug: 'c', front: 'Q?', back: 'A.', explanation: 'e' };
    expect(flashcard(card).type).toBe('flashcard');
    expect(() => flashcard({ ...card, accept: ['a'] })).toThrow(/typedFlashcard/);
    expect(() => flashcard({ ...card, answer: 'a' })).toThrow(/unknown field/);
  });

  it('reads content/retired.json as ids or { id } objects', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-retired-'));
    const file = path.join(dir, 'retired.json');
    expect(readRetiredIds(file)).toEqual({ ids: [], error: null });
    fs.writeFileSync(file, JSON.stringify(['a/b/c/d', { id: 'a/b/c/e', reason: 'merged' }]));
    expect(readRetiredIds(file)).toEqual({ ids: ['a/b/c/d', 'a/b/c/e'], error: null });
    fs.writeFileSync(file, '{"not": "an array"}');
    expect(readRetiredIds(file).error).toMatch(/array/);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

// ---------- retired exercises in the server ----------

describe('retired exercises (server/content.ts + review retargeting)', () => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-retired-test-'));
  const build = path.join(scratch, 'content');
  fs.mkdirSync(build);
  const ex = (lesson, slug, extra = {}) => ({
    id: `ret/core/${lesson}/${slug}`, type: 'code', title: slug, prompt: `Implement ${slug} for ${lesson}.`, difficulty: 2, xp: 10, hints: [], explanation: 'e',
    language: 'js', starter: '', solution: `export const v = '${slug}';`, tests: [{ name: 'works', code: 'assert.ok(mod);' }], ...extra,
  });
  const keep = ex('one', 'keep');
  const gone = ex('one', 'gone');
  const other = ex('one', 'other');
  const lonely = ex('two', 'lonely');
  fs.writeFileSync(path.join(build, 'ret.json'), JSON.stringify({ id: 'ret', order: 1, title: 'Retired Course', description: 'fixture', modules: [{ id: 'core', title: 'Core', lessons: [
    { id: 'one', title: 'One', explanation: 'Lesson one explains the retired search term zebra.', exercises: [keep, gone, other] },
    { id: 'two', title: 'Two', explanation: 'Lesson two.', exercises: [lonely] },
  ] }] }));
  fs.writeFileSync(path.join(scratch, 'retired.json'), JSON.stringify([gone.id, { id: lonely.id, reason: 'merged' }]));
  const env = { data: process.env.BOOTFORGE_DATA, content: process.env.BOOTFORGE_CONTENT };
  let content;
  let learning;
  let database;
  beforeAll(async () => {
    process.env.BOOTFORGE_DATA = scratch;
    process.env.BOOTFORGE_CONTENT = build;
    database = await import('../server/db.ts');
    content = await import('../server/content.ts');
    learning = await import('../server/learning.ts');
    content.loadContent();
  });
  afterAll(() => {
    if (env.data === undefined) delete process.env.BOOTFORGE_DATA; else process.env.BOOTFORGE_DATA = env.data;
    if (env.content === undefined) delete process.env.BOOTFORGE_CONTENT; else process.env.BOOTFORGE_CONTENT = env.content;
    try { database.db.close(); } catch { /* already closed */ }
    fs.rmSync(scratch, { recursive: true, force: true });
  });

  it('removes retired exercises from lessons, counts and search but still resolves them by id', () => {
    const course = content.getCourse('ret');
    expect(course.modules[0].lessons.map((l) => l.id)).toEqual(['one']); // lesson two had only a retired exercise
    expect(course.modules[0].lessons[0].exercises.map((e) => e.id)).toEqual([keep.id, other.id]);
    expect(content.exerciseCount()).toBe(2);
    expect(content.getExercise(gone.id)?.id).toBe(gone.id);
    expect(content.isRetired(gone.id)).toBe(true);
    expect(content.isRetired(keep.id)).toBe(false);
    expect(content.retiredIds().sort()).toEqual([gone.id, lonely.id].sort());
    expect(content.exerciseLocation(gone.id)).toBeNull();
    expect(content.searchContent('gone').some((r) => r.url.includes('gone'))).toBe(false);
  });

  it('lists the type-check row first for TypeScript exercises', () => {
    const view = content.toPublic({ ...keep, language: 'ts' });
    expect(view.testNames).toEqual([TYPECHECK_ROW, 'works']);
    expect(content.toPublic(keep).testNames).toEqual(['works']);
  });

  it('retargets a pending review whose task was retired, and drops one with nowhere to go', () => {
    const due = new Date(Date.now() - 3600_000).toISOString();
    const row = (skill, source, target) => ({ skill_id: skill, source_exercise_id: source, exercise_id: target, due_at: due, reason: 'test', interval_days: 1, kind: 'exercise', long_clears: 0, miss_streak: 0, last_miss_day: null, opened_at: null });
    database.saveReview(row('ret/core/one', keep.id, gone.id));
    database.saveReview(row('ret/core/nowhere', keep.id, lonely.id));
    learning.retargetRetiredReviews();
    const reviews = database.allReviews();
    const moved = reviews.find((r) => r.skill_id === 'ret/core/one');
    expect(moved.exercise_id).toBe(other.id);
    expect(moved.due_at).toBe(due);
    expect(reviews.find((r) => r.skill_id === 'ret/core/nowhere')).toBeUndefined();
  });
});
