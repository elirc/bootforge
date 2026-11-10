// Authoring library for BootForge course specs.
// A course spec is content/src/NN-<id>.course.mjs exporting a default Course object
// built with these helpers. `npm run build:content` compiles specs to content/build/*.json.

export const AUTO = '__AUTO_OUTPUT__';

const XP = { 1: 10, 2: 20, 3: 35 };

export const EXERCISE_FORMATS = ['debugging', 'test-writing', 'pr-review', 'schema-migration', 'incident', 'project', 'ticket'];

export const EXERCISE_TIERS = ['core', 'extra', 'challenge'];

/** Engine flags every helper keeps: explicit tier, type checking, compiler-graded type tests, preview entry. */
function engineFlags({ tier, typecheck, typeTests, previewEntry }) {
  if (tier !== undefined && !EXERCISE_TIERS.includes(tier)) throw new Error(`unknown tier: ${tier}`);
  if (typecheck !== undefined && typeof typecheck !== 'boolean') throw new Error('typecheck must be true or false');
  if (typeTests !== undefined && (typeof typeTests !== 'string' || !typeTests.trim())) throw new Error('typeTests must be a nonempty string');
  if (previewEntry !== undefined && (typeof previewEntry !== 'string' || !previewEntry.trim())) throw new Error('previewEntry must be a nonempty string');
  return {
    ...(tier === undefined ? {} : { tier }),
    ...(typecheck === undefined ? {} : { typecheck }),
    ...(typeTests === undefined ? {} : { typeTests }),
    ...(previewEntry === undefined ? {} : { previewEntry }),
  };
}

function metadata({ format, skills, reviewOf, tier, typecheck, typeTests, previewEntry }) {
  if (format !== undefined && !EXERCISE_FORMATS.includes(format)) throw new Error(`unknown exercise format: ${format}`);
  if (skills !== undefined && (!Array.isArray(skills) || skills.length === 0 || skills.some((s) => typeof s !== 'string' || !/^[a-z0-9]+(?:[/-][a-z0-9]+)*$/.test(s)) || new Set(skills).size !== skills.length))
    throw new Error('skills must be unique stable lowercase ids');
  if (reviewOf !== undefined && (typeof reviewOf !== 'string' || !reviewOf.trim())) throw new Error('reviewOf must be an exercise id');
  return {
    ...(format === undefined ? {} : { format }), ...(skills === undefined ? {} : { skills }), ...(reviewOf === undefined ? {} : { reviewOf }),
    ...engineFlags({ tier, typecheck, typeTests, previewEntry }),
  };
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
  // A compiler-graded exercise (typeTests) may have no run-time tests.
  if (!Array.isArray(tests) || (tests.length === 0 && !meta.typeTests)) throw new Error(`no tests in ${slug}`);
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

/**
 * Type-level exercise, graded by the TypeScript compiler (strict). `typeTests` is a separate file that
 * sees the learner's module as `mod` (`import * as mod from './solution'` is added for you) and the
 * global helper types `Expect<T extends true>`, `Equal<X, Y>`, `NotEqual<X, Y>`, `IsAny<T>`.
 * Label each check with a `// test: <label>` comment; diagnostics are reported under the nearest label.
 * A line that must NOT compile goes under `// @ts-expect-error` (unused directives fail).
 * `tests` (run-time) are optional here.
 *
 *   typeEx({ slug: 'pick-id', title: 'Type the id getter', language: 'ts',
 *     prompt: 'Export `getId(user)` typed so it only accepts objects with a numeric `id`.',
 *     solution: 'export function getId(u: { id: number }): number { return u.id; }',
 *     typeTests: code`
 *       // test: returns a number
 *       const r: Expect<Equal<ReturnType<typeof mod.getId>, number>> = true;
 *       // test: rejects a missing id
 *       // @ts-expect-error
 *       mod.getId({});
 *     `, explanation: '…' })
 */
export function typeEx({ language = 'ts', typeTests, tests = [], ...rest }) {
  req(typeTests, 'typeTests', rest.slug);
  if (!['ts', 'tsx'].includes(language)) throw new Error(`typeEx ${rest.slug}: language must be ts or tsx`);
  if (!/\/\/\s*test:\s*\S/.test(typeTests)) throw new Error(`typeEx ${rest.slug}: label each check with a "// test: <label>" comment`);
  if (rest.typecheck === false) throw new Error(`typeEx ${rest.slug}: type tests need the type checker on`);
  return codeEx({ ...rest, language, tests, typeTests });
}

/**
 * React component exercise (language jsx or tsx), graded in jsdom with Testing Library.
 * Test bodies get `rtl` = { render, screen, within, waitFor, cleanup, userEvent, act, fireEvent, renderHook }
 * and a global `React`; `cleanup()` runs after each test. Test code is plain JS (no JSX):
 *   { name: 'increments on click', code: `rtl.render(React.createElement(mod.Counter));
 *       await rtl.userEvent.click(rtl.screen.getByRole('button', { name: 'Count: 0' }));
 *       assert.ok(rtl.screen.getByRole('button', { name: 'Count: 1' }));` }
 * Query by role and label. Time and data come in as props (`delay`, `fetcher`): no fake timers, no network.
 * `previewEntry` (optional) is the live preview's mount code, with `mod`, `React` and `root` in scope,
 * e.g. `root.render(<mod.TodoList initial={['milk']} />)`; a bare expression is rendered for you.
 * Default preview: the default export, else the first exported component.
 */
export function componentEx({ language = 'jsx', ...rest }) {
  if (!['jsx', 'tsx'].includes(language)) throw new Error(`componentEx ${rest.slug}: language must be jsx or tsx`);
  return codeEx({ ...rest, language });
}

/**
 * Express exercise graded over real HTTP on 127.0.0.1 (port 0). The learner's module exports
 * `createApp(deps)` returning an Express app. This is the only network the content may use.
 * Each test is either raw code (`{ name, code }`, with `http` as the fourth argument, see below) or
 * declarative:
 *   { name, deps?: 'js expression', requests: [{ method, path, json?, headers?, body?,
 *       expect: { status?, headers?: { name: 'exact' | /regex/ }, json?, includes? } }] }
 * Requests in one test share one app instance, so later requests see earlier effects.
 * Raw tests can use `await http.serve(app, async (client) => { const res = await client.post('/x', { json }); })`;
 * a response is { status, headers, text, json, body }.
 */
export function httpEx({ tests, deps, ...rest }) {
  if (!Array.isArray(tests) || !tests.length) throw new Error(`httpEx ${rest.slug}: needs tests`);
  const built = tests.map((t, i) => {
    req(t?.name, `test ${i + 1} name`, rest.slug);
    if (typeof t.code === 'string') return { name: t.name, code: t.code, ...(t.input === undefined ? {} : { input: t.input }) };
    if (!Array.isArray(t.requests) || !t.requests.length) throw new Error(`httpEx ${rest.slug}: test "${t.name}" needs code or requests`);
    const lines = [
      `assert.equal(typeof mod.createApp, 'function', 'export a function named createApp');`,
      `const app = await mod.createApp(${t.deps ?? deps ?? ''});`,
      `await http.serve(app, async (client) => {`,
      `  let res;`,
    ];
    for (const r of t.requests) {
      const method = String(req(r.method, 'method', rest.slug)).toUpperCase();
      const urlPath = req(r.path, 'path', rest.slug);
      const opts = { ...(r.json === undefined ? {} : { json: r.json }), ...(r.headers ? { headers: r.headers } : {}), ...(r.body === undefined ? {} : { body: r.body }) };
      const label = JSON.stringify(`${method} ${urlPath}`);
      lines.push(`  res = await client.request(${JSON.stringify(method)}, ${JSON.stringify(urlPath)}, ${JSON.stringify(opts)});`);
      const e = r.expect ?? {};
      if (e.status !== undefined) lines.push(`  assert.equal(res.status, ${JSON.stringify(e.status)}, ${label} + ' status');`);
      for (const [name, value] of Object.entries(e.headers ?? {})) {
        const h = JSON.stringify(name.toLowerCase());
        if (value instanceof RegExp) lines.push(`  assert.match(String(res.headers[${h}] ?? ''), ${value}, ${label} + ' header ' + ${h});`);
        else lines.push(`  assert.equal(res.headers[${h}], ${JSON.stringify(String(value))}, ${label} + ' header ' + ${h});`);
      }
      if (e.json !== undefined) lines.push(`  assert.deepStrictEqual(res.json, ${JSON.stringify(e.json)}, ${label} + ' JSON body');`);
      if (e.includes !== undefined) lines.push(`  assert.ok(res.text.includes(${JSON.stringify(e.includes)}), ${label} + ' body should include ' + ${JSON.stringify(JSON.stringify(e.includes))});`);
    }
    lines.push(`});`);
    return { name: t.name, code: lines.join('\n'), input: t.requests.map((r) => ({ method: String(r.method).toUpperCase(), path: r.path, ...(r.json === undefined ? {} : { json: r.json }) })) };
  });
  return codeEx({ ...rest, tests: built });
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

function base(kind, { slug, title, prompt, difficulty, hints = [], explanation, xp, tier, typecheck, typeTests, previewEntry }, defaults) {
  req(slug, 'slug', kind);
  req(prompt ?? defaults.prompt, 'prompt', slug);
  req(explanation, 'explanation', slug);
  const d = difficulty ?? defaults.difficulty;
  return { id: slug, title: title ?? defaults.title, prompt: prompt ?? defaults.prompt, difficulty: d, xp: xp ?? defaults.xp?.[d] ?? XP[d], hints, explanation,
    ...engineFlags({ tier, typecheck, typeTests, previewEntry }) };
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
