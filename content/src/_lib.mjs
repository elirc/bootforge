// Authoring library for BootForge course specs.
// A course spec is content/src/NN-<id>.course.mjs exporting a default Course object
// built with these helpers. `npm run build:content` compiles specs to content/build/*.json.

import { transformSync } from 'esbuild';

export const AUTO = '__AUTO_OUTPUT__';

const XP = { 1: 10, 2: 20, 3: 35 };

export const EXERCISE_FORMATS = ['debugging', 'test-writing', 'pr-review', 'schema-migration', 'incident', 'project'];

function metadata({ format, skills, reviewOf }) {
  if (format !== undefined && !EXERCISE_FORMATS.includes(format)) throw new Error(`unknown exercise format: ${format}`);
  if (skills !== undefined && (!Array.isArray(skills) || skills.length === 0 || skills.some((s) => typeof s !== 'string' || !/^[a-z0-9]+(?:[/-][a-z0-9]+)*$/.test(s)) || new Set(skills).size !== skills.length))
    throw new Error('skills must be unique stable lowercase ids');
  if (reviewOf !== undefined && (typeof reviewOf !== 'string' || !reviewOf.trim())) throw new Error('reviewOf must be an exercise id');
  return { ...(format === undefined ? {} : { format }), ...(skills === undefined ? {} : { skills }), ...(reviewOf === undefined ? {} : { reviewOf }) };
}

function req(v, name, ctx) {
  if (v === undefined || v === null || v === '') throw new Error(`missing ${name} in ${ctx}`);
  return v;
}

/**
 * Code exercise: learner writes/fixes code; graded by running tests against their module exports.
 * `typeTests` (TypeScript only): source that imports the learner module from './solution' and uses
 * `// @ts-expect-error` lines for calls that must NOT compile. It is type-checked together with the
 * learner's module (strict mode) and becomes one extra check, "type-level checks".
 */
export function codeEx({
  slug,
  title,
  prompt,
  difficulty = 2,
  language = 'js',
  starter,
  solution,
  tests,
  hints = [],
  explanation,
  xp,
  typeTests,
  ...meta
}) {
  req(slug, 'slug', 'codeEx');
  req(title, 'title', slug);
  req(prompt, 'prompt', slug);
  req(solution, 'solution', slug);
  req(explanation, 'explanation', slug);
  if (!Array.isArray(tests) || tests.length === 0) throw new Error(`no tests in ${slug}`);
  if (typeTests !== undefined && (language !== 'ts' || typeof typeTests !== 'string' || !typeTests.trim()))
    throw new Error(`typeTests in ${slug} must be TypeScript source on a language: 'ts' exercise`);
  return {
    id: slug, // expanded to full path id at build time
    type: 'code',
    title,
    prompt,
    difficulty,
    xp: xp ?? XP[difficulty],
    language,
    starter: starter ?? '',
    solution,
    tests: typeTests === undefined ? tests : [...tests, { name: TYPE_TESTS_NAME, code: '', typeTests }],
    hints,
    explanation,
    ...metadata(meta),
  };
}

export const TYPE_TESTS_NAME = 'type-level checks';

const lit = (v) => (v === undefined ? 'undefined' : JSON.stringify(v));
const callText = (fn, args) => `${fn}(${args.map((a) => JSON.stringify(a)).join(', ')})`;

/** Default number of cases shown with their values: 1 when there are 1-3 cases, 2 when there are more. */
export const defaultExampleCount = (n) => (n <= 3 ? 1 : 2);

/** Deep-freeze helper source shared by every frozen case. */
const FREEZE_SRC = "const freeze = (v) => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } return v; };";
const FROZEN_RE_SRC = '/read.only|frozen|not extensible|Cannot (assign|delete|add|define)/i';

/** The call plus the mutation guard, shared by example, hidden and property cases. Defines `args` and `got`. */
function guardedCall(fn, argsExpr, { awaitIt, frozen }) {
  if (!frozen) return [`const args = ${argsExpr};`, `const got = ${awaitIt ? 'await ' : ''}mod.${fn}(...args);`];
  return [
    FREEZE_SRC,
    `const args = freeze(${argsExpr});`,
    'let got;',
    `try { got = ${awaitIt ? 'await ' : ''}mod.${fn}(...args); }`,
    'catch (error) {',
    `  if (error instanceof TypeError && ${FROZEN_RE_SRC}.test(error.message)) {`,
    `    const message = '${fn} must not modify its inputs: build and return a new value instead (' + error.message + ')';`,
    '    throw Object.assign(new Error(message), { bootforgePublic: message });',
    '  }',
    '  throw error;',
    '}',
  ];
}

/** Seeded PRNG (mulberry32) plus the generators a property `gen` expression may use. */
const GEN_PRELUDE = (seed) => [
  `let __s = ${seed} >>> 0;`,
  'const rng = () => { __s = (__s + 0x6D2B79F5) >>> 0; let t = __s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };',
  'const int = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));',
  'const pick = (list) => list[Math.floor(rng() * list.length)];',
  'const bool = () => rng() < 0.5;',
  'const array = (n, make) => Array.from({ length: n }, (_, i) => make(i));',
  "const string = (n, chars = 'abcdefghijklmnopqrstuvwxyz') => Array.from({ length: n }, () => chars[Math.floor(rng() * chars.length)]).join('');",
].join('\n');

const hashSeed = (text) => { let h = 2166136261; for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

/** Builds the property test: seeded generated inputs, learner vs. the reference solution inlined as a data: module. */
function propertyTest({ slug, fn, solution, language, property, frozen }) {
  const { gen, runs = 50, label, seed = hashSeed(slug) } = property;
  if (typeof gen !== 'string' || !gen.trim()) throw new Error(`property.gen in ${slug} must be a JS expression string`);
  if (!Number.isInteger(runs) || runs < 1 || runs > 500) throw new Error(`property.runs in ${slug} must be 1-500`);
  // The generator must produce an args array (checked once here, at build time).
  const sample = new Function(`${GEN_PRELUDE(seed)}\nreturn (${gen});`)();
  if (!Array.isArray(sample)) throw new Error(`property.gen in ${slug} must evaluate to an args array`);
  const js = language === 'ts' ? transformSync(solution, { loader: 'ts', format: 'esm' }).code : solution;
  const refUrl = `data:text/javascript;base64,${Buffer.from(js, 'utf8').toString('base64')}`;
  const call = guardedCall(fn, 'structuredClone(input)', { awaitIt: true, frozen });
  return {
    name: label ?? `${fn} agrees with the reference solution on ${runs} generated inputs`,
    code: [
      `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');`,
      "const { inspect, isDeepStrictEqual } = await import('node:util');",
      `const __bfRef = (await import(${JSON.stringify(refUrl)})).${fn};`,
      'const show = (v) => inspect(v, { depth: 4, maxArrayLength: 12, maxStringLength: 120, breakLength: Infinity });',
      GEN_PRELUDE(seed),
      `for (let run = 1; run <= ${runs}; run++) {`,
      `  const input = (${gen});`,
      '  const want = await __bfRef(...structuredClone(input));',
      '  const result = await (async () => {',
      ...call.map((line) => `    ${line}`),
      '    return got;',
      '  })();',
      '  if (!isDeepStrictEqual(result, want)) {',
      `    const message = 'Wrong result on generated input ' + run + ' of ${runs}: ${fn}(' + input.map(show).join(', ') + ') returned ' + show(result) + '. Work out by hand what the prompt says it should return.';`,
      '    throw Object.assign(new Error(message), { bootforgePublic: message });',
      '  }',
      '}',
    ].join('\n'),
  };
}

/**
 * Convenience: code exercise graded by calling one exported function against cases.
 * cases: [{ args: [...], expect: value, await?: true, label?: 'edge: empty input', show?: true }] (deep-equal comparison).
 *
 * - Object/array arguments are deep-frozen before the call, so a solution that mutates its inputs
 *   fails with a clear message. Pass `mutates: true` only when the prompt asks for in-place mutation.
 * - Only the first `examples` cases (default: 1 when there are up to 3 cases, else 2) are named with
 *   their values; a case with `show: true` is also named. The rest are hidden cases, named
 *   "hidden case N (label)". A failing hidden case shows its label but never its input, expected or
 *   actual value, so a lookup table of the visible names cannot pass.
 * - `property: { gen, runs = 50, label?, seed? }` adds one check that compares the learner's function
 *   with the reference `solution` on `runs` seeded generated inputs. `gen` is a JS expression that
 *   returns an args array; it can use rng(), int(lo, hi), pick(list), bool(), array(n, (i) => ...)
 *   and string(n, chars?).
 * - `check(c, i)` may return extra assertion code per case; it can use `args` (the frozen arguments) and `got`.
 */
export function fnEx({
  slug,
  title,
  prompt,
  fn,
  cases,
  difficulty = 2,
  language = 'js',
  starter,
  solution,
  hints = [],
  explanation,
  xp,
  mutates = false,
  examples,
  property,
  check,
  typeTests,
  ...meta
}) {
  req(fn, 'fn', slug);
  if (!Array.isArray(cases) || cases.length === 0) throw new Error(`no cases in ${slug}`);
  const shown = examples ?? defaultExampleCount(cases.length);
  if (!Number.isInteger(shown) || shown < 1) throw new Error(`examples in ${slug} must be a positive integer`);
  const frozen = !mutates;
  const tests = cases.map((c, i) => {
    if (!Array.isArray(c.args)) throw new Error(`case ${i + 1} in ${slug} needs an args array`);
    const visible = i < shown || c.show === true;
    const code = [
      '',
      `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');`,
      ...guardedCall(fn, JSON.stringify(c.args), { awaitIt: Boolean(c.await), frozen }),
      `assert.deepStrictEqual(got, ${lit(c.expect)});`,
      check ? check(c, i) ?? '' : '',
      '',
    ].join('\n');
    if (visible) return { name: `${callText(fn, c.args)} → ${lit(c.expect)}`, input: c.args, code };
    return { name: `hidden case ${i + 1}${c.label ? ` (${c.label})` : ''}`, hidden: true, ...(c.label ? { label: c.label } : {}), code };
  });
  if (property) tests.push(propertyTest({ slug, fn, solution: req(solution, 'solution', slug), language, property, frozen }));
  return codeEx({
    slug,
    title,
    prompt,
    difficulty,
    language,
    starter,
    solution,
    tests,
    hints,
    explanation,
    xp,
    typeTests,
    ...metadata(meta),
  });
}

/** Multiple choice. `answer` is the index into options, or the exact option string. */
export function quiz({
  slug,
  title,
  prompt,
  options,
  answer,
  difficulty = 1,
  hints = [],
  explanation,
  xp,
  ...meta
}) {
  req(slug, 'slug', 'quiz');
  req(prompt, 'prompt', slug);
  req(explanation, 'explanation', slug);
  if (!Array.isArray(options) || options.length < 2) throw new Error(`need 2+ options in ${slug}`);
  let answerIndex = typeof answer === 'number' ? answer : options.indexOf(answer);
  if (answerIndex < 0 || answerIndex >= options.length)
    throw new Error(`bad answer in ${slug}`);
  return {
    id: slug,
    type: 'quiz',
    title: title ?? 'Quick check',
    prompt,
    difficulty,
    xp: xp ?? Math.max(5, XP[difficulty] - 5),
    options,
    answerIndex,
    hints,
    explanation,
    ...metadata(meta),
  };
}

/** Predict-the-output. Use expected: AUTO to have the build run the code and capture stdout. */
export function outputEx({
  slug,
  title,
  prompt,
  code,
  expected = AUTO,
  difficulty = 1,
  language = 'js',
  hints = [],
  explanation,
  xp,
  ...meta
}) {
  req(slug, 'slug', 'outputEx');
  req(code, 'code', slug);
  req(explanation, 'explanation', slug);
  return {
    id: slug,
    type: 'output',
    title: title ?? 'Predict the output',
    prompt: prompt ?? 'Read the code below and predict exactly what it prints.',
    difficulty,
    xp: xp ?? XP[difficulty],
    code,
    expected,
    language,
    hints,
    explanation,
    ...metadata(meta),
  };
}

/** A reasoned response, assessed by the learner against an explicit evidence rubric. */
export function writtenEx({ slug, title, prompt, solution, rubric, starter = '', difficulty = 3, hints = [], explanation, xp, ...meta }) {
  req(slug, 'slug', 'writtenEx');
  req(title, 'title', slug);
  req(prompt, 'prompt', slug);
  req(solution, 'solution', slug);
  req(explanation, 'explanation', slug);
  if (!Array.isArray(rubric) || !rubric.length || rubric.some((r) => !r || typeof r.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.id) || typeof r.label !== 'string' || !r.label.trim()) || new Set(rubric.map((r) => r.id)).size !== rubric.length)
    throw new Error(`written exercise ${slug} needs unique rubric ids and nonempty labels`);
  return { id: slug, type: 'written', title, prompt, solution, rubric, starter, difficulty, hints, explanation, xp: xp ?? XP[difficulty], ...metadata(meta) };
}

/** A lesson: explanation markdown (with worked examples) + exercises. */
export function lesson(id, title, explanation, exercises) {
  req(id, 'id', 'lesson');
  req(explanation, 'explanation', id);
  if (!Array.isArray(exercises) || exercises.length === 0)
    throw new Error(`lesson ${id} has no exercises`);
  const seen = new Set();
  for (const ex of exercises) {
    if (seen.has(ex.id)) throw new Error(`duplicate exercise slug "${ex.id}" in lesson ${id}`);
    seen.add(ex.id);
  }
  return { id, title, explanation, exercises };
}

export function module_(id, title, lessons) {
  return { id, title, lessons };
}

/**
 * Expand a parameterized template into many exercises.
 * variants(params, (p, i) => exercise) — slugs must come out unique (use p in the slug).
 */
export function variants(params, fn) {
  return params.map((p, i) => fn(p, i));
}

/** Tag template literal passthrough for nicer authoring (dedents common indentation). */
export function code(strings, ...vals) {
  const raw = strings.reduce((acc, s, i) => acc + s + (vals[i] ?? ''), '');
  const lines = raw.replace(/^\n/, '').trimEnd().split('\n');
  const indents = lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length);
  const min = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(min)).join('\n');
}

// ---- Teaching-method formats (graded by server/interactive-core.mjs) ----

function base(kind, { slug, title, prompt, difficulty, hints = [], explanation, xp }, defaults) {
  req(slug, 'slug', kind);
  req(prompt ?? defaults.prompt, 'prompt', slug);
  req(explanation, 'explanation', slug);
  const d = difficulty ?? defaults.difficulty;
  return { id: slug, title: title ?? defaults.title, prompt: prompt ?? defaults.prompt, difficulty: d, xp: xp ?? defaults.xp?.[d] ?? XP[d], hints, explanation };
}

/**
 * Parsons problem: learner arranges shuffled lines into a working program.
 * `lines` is the correct program, one string per line (keep indentation in the string).
 * Optional `distractors` are plausible wrong lines that must be left out.
 */
export function parsonsEx({ lines, distractors, code: source, ...rest }) {
  const all = lines ?? (source ? source.split('\n').filter((l) => l.trim()) : undefined);
  if (!Array.isArray(all) || all.length < 3) throw new Error(`parsons ${rest.slug} needs 3+ lines`);
  const { format, skills, reviewOf, ...own } = rest;
  return { ...base('parsonsEx', own, { title: 'Arrange the lines', prompt: 'Put the lines in the order that makes the program correct.', difficulty: 2 }),
    type: 'parsons', lines: all, ...(distractors?.length ? { distractors } : {}), ...metadata({ format, skills, reviewOf }) };
}

/**
 * Fill in the blanks. Mark each blank in `template` with ___ (three underscores) and give
 * `blanks`: one array of accepted answers per blank, in order (strings are wrapped for you).
 * mode 'code' (default) renders monospace and is case-sensitive; 'text' is prose and case-insensitive.
 */
export function fillEx({ template, blanks, mode = 'code', caseSensitive, ...rest }) {
  req(template, 'template', rest.slug);
  const list = (blanks ?? []).map((b) => (Array.isArray(b) ? b : [b]));
  const count = template.split('___').length - 1;
  if (count < 1 || list.length !== count) throw new Error(`fill ${rest.slug}: ${count} blanks in template but ${list.length} answer lists`);
  const { format, skills, reviewOf, ...own } = rest;
  return { ...base('fillEx', own, { title: 'Fill in the blanks', prompt: 'Fill each blank so the code does what the comments describe.', difficulty: 1 }),
    type: 'fill', template, blanks: list, mode, ...(caseSensitive === undefined ? {} : { caseSensitive }), ...metadata({ format, skills, reviewOf }) };
}

/** Spot the bug: learner clicks the line(s) that cause the described failure. bugLines are 1-based. */
export function spotEx({ code: source, bugLines, ...rest }) {
  req(source, 'code', rest.slug);
  const lines = Array.isArray(bugLines) ? bugLines : [bugLines];
  const { format, skills, reviewOf, ...own } = rest;
  return { ...base('spotEx', own, { title: 'Spot the bug', prompt: 'Click the line that causes the bug.', difficulty: 2 }),
    type: 'spot', code: source, bugLines: lines, ...metadata({ format: format ?? 'debugging', skills, reviewOf }) };
}

/** Matching: pair each left item with its right item. Give 3-8 pairs; the right column is shuffled for the learner. */
export function matchEx({ pairs, ...rest }) {
  const list = (pairs ?? []).map((p) => (Array.isArray(p) ? { left: p[0], right: p[1] } : p));
  if (list.length < 3) throw new Error(`match ${rest.slug} needs 3+ pairs`);
  const { format, skills, reviewOf, ...own } = rest;
  return { ...base('matchEx', own, { title: 'Match them up', prompt: 'Match each item on the left with the one that fits it on the right.', difficulty: 1, xp: { 1: 5, 2: 15, 3: 30 } }),
    type: 'match', pairs: list, ...metadata({ format, skills, reviewOf }) };
}

/** Flashcard: retrieval practice. `front` is the question (markdown), `back` the answer (markdown). Self-rated. */
const FLASHCARD_FIELDS = new Set(['slug', 'title', 'difficulty', 'hints', 'explanation', 'xp', 'format', 'skills', 'reviewOf']);
export function flashcard({ front, back, ...rest }) {
  req(front, 'front', rest.slug);
  req(back, 'back', rest.slug);
  // Unknown fields used to be dropped silently (an `accept` list made a self-rated card look auto-graded).
  const unknown = Object.keys(rest).filter((key) => !FLASHCARD_FIELDS.has(key));
  if (unknown.length) {
    const typed = unknown.some((key) => key === 'accept' || key === 'caseSensitive');
    throw new Error(`flashcard ${rest.slug}: unknown field(s) ${unknown.join(', ')}${typed ? ' (a typed-answer card is typedFlashcard from content/src/_formats.mjs)' : ''}`);
  }
  const { format, skills, reviewOf, ...own } = rest;
  return { ...base('flashcard', { ...own, prompt: front }, { title: 'Recall', difficulty: 1, xp: { 1: 5, 2: 10, 3: 15 } }),
    type: 'flashcard', back, ...metadata({ format, skills, reviewOf }) };
}

/**
 * Worked example with checkpoints. Each step has markdown `text`; a step may add a
 * checkpoint { question, options, answer } (answer = index or exact option string)
 * asking the learner to predict what the NEXT step will show.
 */
export function stepsEx({ steps, ...rest }) {
  if (!Array.isArray(steps) || steps.length < 2) throw new Error(`steps ${rest.slug} needs 2+ steps`);
  const list = steps.map((s, i) => {
    req(s.text, `step ${i + 1} text`, rest.slug);
    if (!s.options) return { text: s.text };
    const answerIndex = typeof s.answer === 'number' ? s.answer : s.options.indexOf(s.answer);
    if (answerIndex < 0 || answerIndex >= s.options.length) throw new Error(`bad checkpoint answer in ${rest.slug} step ${i + 1}`);
    return { text: s.text, question: req(s.question, `step ${i + 1} question`, rest.slug), options: s.options, answerIndex };
  });
  const { format, skills, reviewOf, ...own } = rest;
  return { ...base('stepsEx', own, { title: 'Worked example', prompt: 'Work through the example one step at a time. Predict each next step before you reveal it.', difficulty: 2 }),
    type: 'steps', steps: list, ...metadata({ format, skills, reviewOf }) };
}

// ---- SQL exercise support (used by the per-course SQL helpers) ----

/**
 * Test code that compares a learner SELECT's rows with the reference's, computed at build time.
 * - A reference with ORDER BY must match row for row twice: once normally and once with
 *   PRAGMA reverse_unordered_selects = ON, which makes SQLite return rows that no ORDER BY pins in a
 *   different order. A query that forgets ORDER BY therefore fails even though the seed rows were
 *   inserted in id order.
 * - A reference without ORDER BY promises no order, so the comparison ignores row order.
 * `freshDb()` returns a seeded build-time database; `call` is the test-time JS expression that
 * returns the learner's rows (plain objects) from a variable `db`.
 */
export function sqlRowsCheck({ freshDb, sql, params = [], call }) {
  const run = (reverse) => {
    const db = freshDb();
    if (reverse) db.exec('PRAGMA reverse_unordered_selects = ON');
    return db.prepare(sql).all(...params).map((r) => ({ ...r }));
  };
  const normal = run(false);
  if (!/\bORDER\s+BY\b/i.test(sql.replace(/--[^\n]*/g, ''))) {
    return `
const __key = (rows) => rows.map((r) => JSON.stringify(Object.entries(r).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))).sort();
const rows = ${call};
assert.deepStrictEqual(rows.length, ${normal.length}, 'expected ${normal.length} row(s)');
assert.deepStrictEqual(__key(rows), __key(${JSON.stringify(normal)}), 'wrong rows (row order does not matter here)');
`;
  }
  const reversed = run(true);
  return `
const rows = ${call};
assert.deepStrictEqual(rows, ${JSON.stringify(normal)});
db.exec('PRAGMA reverse_unordered_selects = ON');
const reorderedRows = ${call};
assert.deepStrictEqual(reorderedRows, ${JSON.stringify(reversed)}, 'the rows came back in a different order once SQLite scanned the table differently: only ORDER BY guarantees the order the prompt asks for');
`;
}

/**
 * Automatic NOT NULL probes for a DDL exercise. For every column the reference DDL declares NOT NULL
 * (no default, not the primary key) that the prompt also mentions together with "NOT NULL", the probe
 * inserts an otherwise valid row with that column NULL and expects SQLite's NOT NULL error.
 * A column is skipped unless the reference schema itself rejects that row with the NOT NULL error.
 * `openDb()` returns a fresh build-time DatabaseSync.
 */
export function notNullProbes({ ddl, prompt, openDb }) {
  if (!/NOT\s+NULL/i.test(prompt ?? '')) return [];
  const sample = (type) => (/INT/i.test(type) ? 1 : /REAL|FLOA|DOUB|NUM|DEC/i.test(type) ? 1.5 : /BLOB/i.test(type) ? null : 'x');
  const probes = [];
  const probeDb = () => { const db = openDb(); db.exec('PRAGMA foreign_keys = OFF;'); db.exec(ddl); return db; };
  let tables;
  try { tables = probeDb().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((r) => r.name); } catch { return []; }
  for (const table of tables) {
    const cols = probeDb().prepare(`SELECT name, type, "notnull" AS nn, dflt_value AS dflt, pk FROM pragma_table_info(?)`).all(table).map((c) => ({ ...c }));
    const required = cols.filter((c) => c.nn && c.dflt === null && !c.pk);
    for (const col of required) {
      if (!new RegExp(String.raw`\b${col.name}\b`).test(prompt)) continue;
      const values = required.map((c) => (c.name === col.name ? null : sample(c.type)));
      if (values.some((v, i) => v === null && required[i].name !== col.name)) continue;
      const names = required.map((c) => `"${c.name}"`).join(', ');
      const marks = required.map(() => '?').join(', ');
      const insert = `INSERT INTO "${table}" (${names}) VALUES (${marks})`;
      // Build-time check: on the reference schema the NULL row fails on NOT NULL for this column.
      // SQLite checks NOT NULL before CHECK, UNIQUE and foreign keys, so the other sample values only
      // need to be non-null.
      let message = '';
      try { probeDb().prepare(insert).run(...values); } catch (err) { message = String(err?.message ?? err); }
      const pattern = String.raw`NOT NULL constraint failed: ${table}\.${col.name}\b`;
      if (!new RegExp(pattern, 'i').test(message)) continue;
      probes.push({
        name: `${table}.${col.name} rejects NULL (NOT NULL)`,
        code: `db.exec('PRAGMA foreign_keys = OFF;');
assert.throws(() => db.prepare(${JSON.stringify(insert)}).run(...${JSON.stringify(values)}), new RegExp(${JSON.stringify(pattern)}, 'i'), ${JSON.stringify(`${table}.${col.name} must be declared NOT NULL`)});`,
      });
    }
  }
  return probes;
}
