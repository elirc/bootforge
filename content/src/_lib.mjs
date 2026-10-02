// Authoring library for BootForge course specs.
// A course spec is content/src/NN-<id>.course.mjs exporting a default Course object
// built with these helpers. `npm run build:content` compiles specs to content/build/*.json.

export const AUTO = '__AUTO_OUTPUT__';

const XP = { 1: 10, 2: 20, 3: 35 };

function req(v, name, ctx) {
  if (v === undefined || v === null || v === '') throw new Error(`missing ${name} in ${ctx}`);
  return v;
}

/** Code exercise: learner writes/fixes code; graded by running tests against their module exports. */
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
}) {
  req(slug, 'slug', 'codeEx');
  req(title, 'title', slug);
  req(prompt, 'prompt', slug);
  req(solution, 'solution', slug);
  req(explanation, 'explanation', slug);
  if (!Array.isArray(tests) || tests.length === 0) throw new Error(`no tests in ${slug}`);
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
    tests,
    hints,
    explanation,
  };
}

/**
 * Convenience: code exercise graded by calling one exported function against cases.
 * cases: [{ args: [...], expect: value }] — deep-equal comparison.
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
}) {
  req(fn, 'fn', slug);
  if (!Array.isArray(cases) || cases.length === 0) throw new Error(`no cases in ${slug}`);
  const tests = cases.map((c) => ({
    name: `${fn}(${c.args.map((a) => JSON.stringify(a)).join(', ')}) → ${JSON.stringify(c.expect)}`,
    code: `
      assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');
      const got = ${c.await ? 'await ' : ''}mod.${fn}(...${JSON.stringify(c.args)});
      assert.deepStrictEqual(got, ${JSON.stringify(c.expect)});
    `,
  }));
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
  };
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
