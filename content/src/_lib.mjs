// Authoring library for BootForge course specs.
// A course spec is content/src/NN-<id>.course.mjs exporting a default Course object
// built with these helpers. `npm run build:content` compiles specs to content/build/*.json.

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
  ...meta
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
    ...metadata(meta),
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
  ...meta
}) {
  req(fn, 'fn', slug);
  if (!Array.isArray(cases) || cases.length === 0) throw new Error(`no cases in ${slug}`);
  const tests = cases.map((c) => ({
    name: `${fn}(${c.args.map((a) => JSON.stringify(a)).join(', ')}) → ${JSON.stringify(c.expect)}`,
    input: c.args,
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
export function flashcard({ front, back, ...rest }) {
  req(front, 'front', rest.slug);
  req(back, 'back', rest.slug);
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
