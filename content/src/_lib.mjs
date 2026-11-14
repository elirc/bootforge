// Authoring library for BootForge course specs.
// A course spec is content/src/NN-<id>.course.mjs exporting a default Course object
// built with these helpers. `npm run build:content` compiles specs to content/build/*.json.

export const AUTO = '__AUTO_OUTPUT__';

const XP = { 1: 10, 2: 20, 3: 35 };

export const EXERCISE_FORMATS = ['debugging', 'test-writing', 'pr-review', 'schema-migration', 'incident', 'project', 'ticket'];

export const EXERCISE_TIERS = ['core', 'extra', 'challenge'];

/** A key idea id: `<course>/<module>/<slug>` (content/key-ideas/<course>.json). */
export const IDEA_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Engine flags every helper keeps: explicit tier, type checking, compiler-graded type tests, preview entry, and
 * `retrieves` (the key idea this item retrieves; see retrieve() below).
 */
function engineFlags({ tier, typecheck, typeTests, previewEntry, retrieves }) {
  if (tier !== undefined && !EXERCISE_TIERS.includes(tier)) throw new Error(`unknown tier: ${tier}`);
  if (typecheck !== undefined && typeof typecheck !== 'boolean') throw new Error('typecheck must be true or false');
  if (typeTests !== undefined && (typeof typeTests !== 'string' || !typeTests.trim())) throw new Error('typeTests must be a nonempty string');
  if (previewEntry !== undefined && (typeof previewEntry !== 'string' || !previewEntry.trim())) throw new Error('previewEntry must be a nonempty string');
  if (retrieves !== undefined && (typeof retrieves !== 'string' || !IDEA_ID.test(retrieves))) throw new Error(`retrieves must be a key idea id (course/module/slug): ${retrieves}`);
  return {
    ...(tier === undefined ? {} : { tier }),
    ...(typecheck === undefined ? {} : { typecheck }),
    ...(typeTests === undefined ? {} : { typeTests }),
    ...(previewEntry === undefined ? {} : { previewEntry }),
    ...(retrieves === undefined ? {} : { retrieves }),
  };
}

/**
 * A retrieval item: `exercise` (built by any helper) re-asks the key idea `ideaId`, which an earlier lesson owns
 * (the owner rule, CONTENT_GUIDE "Key ideas"). Sets `retrieves`, prefixes the title with "Retrieve: " and makes the
 * item optional (`tier: 'extra'`) unless it already has a tier.
 *   retrieve('async-js/resilience/retry-with-backoff', codeEx({ slug: 'retry-provider-call', ... }))
 */
export function retrieve(ideaId, exercise) {
  if (typeof ideaId !== 'string' || !IDEA_ID.test(ideaId)) throw new Error(`retrieve: not a key idea id (course/module/slug): ${ideaId}`);
  if (!exercise || typeof exercise !== 'object' || typeof exercise.id !== 'string' || typeof exercise.type !== 'string')
    throw new Error(`retrieve(${ideaId}): the second argument must be a built exercise`);
  const title = String(exercise.title ?? '');
  return {
    ...exercise,
    title: /^Retrieve: /.test(title) ? title : `Retrieve: ${title}`,
    retrieves: ideaId,
    tier: exercise.tier ?? 'extra',
  };
}

function metadata({ format, skills, reviewOf, tier, typecheck, typeTests, previewEntry, retrieves }) {
  if (format !== undefined && !EXERCISE_FORMATS.includes(format)) throw new Error(`unknown exercise format: ${format}`);
  if (skills !== undefined && (!Array.isArray(skills) || skills.length === 0 || skills.some((s) => typeof s !== 'string' || !/^[a-z0-9]+(?:[/-][a-z0-9]+)*$/.test(s)) || new Set(skills).size !== skills.length))
    throw new Error('skills must be unique stable lowercase ids');
  if (reviewOf !== undefined && (typeof reviewOf !== 'string' || !reviewOf.trim())) throw new Error('reviewOf must be an exercise id');
  return {
    ...(format === undefined ? {} : { format }), ...(skills === undefined ? {} : { skills }), ...(reviewOf === undefined ? {} : { reviewOf }),
    ...engineFlags({ tier, typecheck, typeTests, previewEntry, retrieves }),
  };
}

/**
 * Grader options a code exercise keeps unchanged (validated by tools/validate.mjs and server/grade-core.mjs, see
 * opus55review/impl/v-grader.md): `forbid`, `structure`, `env` ('dom'), `html`, `suite`, `refactor`.
 * withRules (_ts.mjs), domEx (_dom.mjs) and testEx/refactorEx (_testing.mjs) still work on top of this.
 */
export const CODE_PASSTHROUGH = ['forbid', 'structure', 'env', 'html', 'suite', 'refactor'];
const passthrough = (meta) => Object.fromEntries(CODE_PASSTHROUGH.filter((k) => meta[k] !== undefined).map((k) => [k, meta[k]]));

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
    ...passthrough(meta),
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
    ...meta,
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

function base(kind, { slug, title, prompt, difficulty, hints = [], explanation, xp, tier, typecheck, typeTests, previewEntry, retrieves }, defaults) {
  req(slug, 'slug', kind);
  req(prompt ?? defaults.prompt, 'prompt', slug);
  req(explanation, 'explanation', slug);
  const d = difficulty ?? defaults.difficulty;
  return { id: slug, title: title ?? defaults.title, prompt: prompt ?? defaults.prompt, difficulty: d, xp: xp ?? defaults.xp?.[d] ?? XP[d], hints, explanation,
    ...engineFlags({ tier, typecheck, typeTests, previewEntry, retrieves }) };
}

/**
 * Parsons problem: learner arranges shuffled lines into a working program.
 * `lines` is the correct program, one string per line (keep indentation in the string).
 * Optional `distractors` are plausible wrong lines that must be left out.
 */
export function parsonsEx({ lines, distractors, code: source, groups, ...rest }) {
  const all = lines ?? (source ? source.split('\n').filter((l) => l.trim()) : undefined);
  if (!Array.isArray(all) || all.length < 3) throw new Error(`parsons ${rest.slug} needs 3+ lines`);
  // groups: lines that may appear in any order among themselves, as 1-based line numbers or exact line strings.
  const lineNo = (g) => {
    if (Number.isInteger(g)) return g;
    const at = all.reduce((acc, l, i) => (l === g ? [...acc, i + 1] : acc), []);
    if (at.length !== 1) throw new Error(`parsons ${rest.slug}: group line ${JSON.stringify(g)} must match exactly one solution line`);
    return at[0];
  };
  const grouped = groups === undefined ? undefined : groups.map((g) => g.map(lineNo).sort((a, b) => a - b));
  const { format, skills, reviewOf, ...own } = rest;
  return { ...base('parsonsEx', own, { title: 'Arrange the lines', prompt: 'Put the lines in the order that makes the program correct.', difficulty: 2 }),
    type: 'parsons', lines: all, ...(distractors?.length ? { distractors } : {}), ...(grouped ? { groups: grouped } : {}), ...metadata({ format, skills, reviewOf }) };
}

/**
 * Fill in the blanks. Mark each blank in `template` with ___ (three underscores) and give
 * `blanks`: one array of accepted answers per blank, in order (strings are wrapped for you).
 * mode 'code' (default) renders monospace and is case-sensitive; 'text' is prose and case-insensitive.
 * Code blanks already accept any quote style for string literals ('a' = "a" = `a`) and ignore whitespace that
 * cannot change meaning (`a=>a*2` = `a => a * 2`, but `typeof x` ≠ `typeofx`); list other spellings yourself.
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

// ---- Wave 15 formats: trace the state, estimate, diff review, debugging session (agent f-formats) ----

const TRUNCATED = /\[Object\]|\[Array\]|\bmore items?\b|\.\.\. \d+ more characters|\[Function|\[class|\[Circular/;
const ordinalWord = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

/**
 * Trace the state (async: `await traceStateEx({...})`). The code runs at build time through traceViz, and each
 * checkpoint's values are read from the recorded steps, so the answer key can never drift from the code.
 *   probes: the traceViz probes ({ [line]: ['expr', ...] }); end: expressions recorded after the program ends.
 *   ask: 2-4 checkpoints, each { line, visit = 1, vars } (the visit-th time the probe on `line` fires),
 *        { step, vars } (1-based index into the recorded steps) or { end: true, vars }. `vars` defaults to every
 *        probed expression at that step; values must be plain data (no functions or truncated objects).
 * The full step-through viz is appended to the explanation, so the learner can step through after solving.
 */
export async function traceStateEx({ slug, code: source, lang = 'js', probes = {}, end, notes = {}, react = false, maxSteps, ask, traceTitle, explanation, ...rest }) {
  req(slug, 'slug', 'traceStateEx');
  req(source, 'code', slug);
  if (!Array.isArray(ask) || ask.length < 2 || ask.length > 4) throw new Error(`traceStateEx ${slug}: ask for 2-4 checkpoints`);
  const { trace } = await import('./_viz.mjs');
  const run = await trace({ title: traceTitle ?? 'Step through the run', code: source, lang, probes, notes, react, ...(end ? { end } : {}), ...(maxSteps ? { maxSteps } : {}) });
  const steps = run.steps.filter((s) => !s.error);
  const visitOf = (index) => steps.slice(0, index + 1).filter((s) => s.line === steps[index].line).length;
  const checkpoints = ask.map((a, i) => {
    let index;
    if (a.end) index = steps.findIndex((s) => s.line === null && s.vars.length);
    else if (a.step !== undefined) index = Number.isInteger(a.step) && a.step >= 1 && a.step <= steps.length && steps[a.step - 1].line !== null ? a.step - 1 : -1;
    else {
      const visit = a.visit ?? 1;
      const hits = steps.map((s, k) => (s.line === a.line ? k : -1)).filter((k) => k >= 0);
      index = hits[visit - 1] ?? -1;
      if (index < 0) throw new Error(`traceStateEx ${slug}: checkpoint ${i + 1}: the probe on line ${a.line} fires ${hits.length} time(s), not ${visit}`);
    }
    if (index < 0) throw new Error(`traceStateEx ${slug}: checkpoint ${i + 1} does not match a recorded step (end needs \`end\` expressions; step must be a probe step)`);
    const step = steps[index];
    const recorded = new Map(step.vars);
    const names = a.vars ?? step.vars.map(([name]) => name);
    if (!names.length) throw new Error(`traceStateEx ${slug}: checkpoint ${i + 1} has no variables`);
    const vars = names.map((name) => {
      if (!recorded.has(name)) throw new Error(`traceStateEx ${slug}: checkpoint ${i + 1}: "${name}" is not recorded at that step (probe it, or it is not in scope yet)`);
      const value = recorded.get(name);
      if (TRUNCATED.test(value)) throw new Error(`traceStateEx ${slug}: checkpoint ${i + 1}: "${name}" is ${value}, which a learner cannot type; ask for a smaller value`);
      return { name, value };
    });
    return { line: step.line, visit: step.line === null ? 1 : visitOf(index), vars };
  });
  const keys = checkpoints.map((cp) => `${cp.line}:${cp.visit}`);
  if (new Set(keys).size !== keys.length) throw new Error(`traceStateEx ${slug}: two checkpoints point at the same step`);
  const where = (cp) => (cp.line === null ? 'the end' : `line ${cp.line}${cp.visit > 1 ? ` (${ordinalWord(cp.visit)} time)` : ''}`);
  const answers = checkpoints.map((cp, i) => `${i + 1}. Before ${where(cp)}: ${cp.vars.map((v) => `\`${v.name}\` = \`${v.value}\``).join(', ')}`).join('\n');
  const { format, skills, reviewOf, ...own } = rest;
  return { ...base('traceStateEx', { slug, ...own, explanation: `${explanation ? `${explanation}\n\n` : ''}**The recorded values**\n\n${answers}\n\nStep through the whole run:\n${run.md}` }, {
    title: 'Trace the state',
    prompt: 'Read the code and work out the value of each variable at each checkpoint. Type values as JavaScript literals: `3`, `"done"`, `[1, 2]`, `{ id: 1 }`.',
    difficulty: 2 }),
  type: 'trace', code: source, lang, checkpoints, ...metadata({ format, skills, reviewOf }) };
}

const fmtNumber = (n) => (Math.abs(n) >= 1e15 || (n !== 0 && Math.abs(n) < 1e-3) ? n.toExponential(2) : n.toLocaleString('en-US', { maximumSignificantDigits: 4 }));

/**
 * Estimate: the learner types a number (1200, 1.2k, 3e5, 4M) and, optionally, their assumptions.
 *   prompt (required): the question. unit: shown beside the box ('requests/s', 'GB/year').
 *   answer: the reference number. tolerance: a number (a factor) or { factor } | { abs } | { rel }; default factor 3.
 *   chain: markdown, the reference chain of reasoning. decides: one line, "what does this number decide?".
 * The explanation shows the reference, the chain and the decision line after solving (plus `explanation`, if given).
 */
export function estimateEx({ slug, prompt, unit, answer, tolerance, chain, decides, assumptions, explanation, ...rest }) {
  req(slug, 'slug', 'estimateEx');
  req(prompt, 'prompt', slug);
  req(unit, 'unit', slug);
  req(chain, 'chain', slug);
  req(decides, 'decides', slug);
  if (typeof answer !== 'number' || !Number.isFinite(answer)) throw new Error(`estimateEx ${slug}: answer must be a number`);
  const tol = tolerance === undefined ? undefined : typeof tolerance === 'number' ? { factor: tolerance } : tolerance;
  const { format, skills, reviewOf, ...own } = rest;
  const md = `**Reference estimate:** about ${fmtNumber(answer)} ${unit}.\n\n**How to get there**\n\n${chain}\n\n**What does this number decide?** ${decides}${explanation ? `\n\n${explanation}` : ''}`;
  return { ...base('estimateEx', { slug, prompt, ...own, explanation: md }, { title: 'Estimate it', difficulty: 2 }),
    type: 'estimate', unit, answer, ...(tol ? { tolerance: tol } : {}), chain, decides, ...(assumptions === false ? { assumptions: false } : {}), ...metadata({ format, skills, reviewOf }) };
}

function diffRows(a, b) {
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const rows = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { rows.push(` ${a[i]}`); i++; j++; }
    else if (i < a.length && (j === b.length || L[i + 1][j] >= L[i][j + 1])) { rows.push(`-${a[i]}`); i++; }
    else { rows.push(`+${b[j]}`); j++; }
  }
  return rows;
}

export const REVIEW_CATEGORY_IDS = ['bug', 'security', 'performance', 'naming', 'test-gap'];
const REVIEW_NAMES = { bug: 'Bug', security: 'Security', performance: 'Performance', naming: 'Naming / readability', 'test-gap': 'Test gap' };

/**
 * Diff review with inline flags. Give the code one of three ways:
 *   before + after (a unified diff is built for you), diff (unified diff text: lines start with ' ', '+', '-' or '@@'),
 *   or code (a whole file).
 * issues: 2-5 planted issues, each { line | lines: [from, to] | match: 'unique substring', category, note }.
 *   category: bug | security | performance | naming | test-gap. `match` prefers '+' lines in a diff.
 * The learner passes when every issue is flagged with the right category and at most `maxFalse` (default 1) other
 * lines are flagged. Each issue's note is listed in the explanation after solving.
 */
export function reviewEx({ slug, before, after, diff, code: source, lang = 'js', issues, maxFalse, explanation, ...rest }) {
  req(slug, 'slug', 'reviewEx');
  const isDiff = before !== undefined || diff !== undefined;
  const text = before !== undefined ? diffRows(String(before).split('\n'), String(after ?? '').split('\n')).join('\n') : diff ?? source;
  req(text, 'code, diff or before/after', slug);
  const lines = text.split('\n');
  if (!Array.isArray(issues) || issues.length < 2 || issues.length > 5) throw new Error(`reviewEx ${slug}: plant 2-5 issues`);
  const planted = issues.map((issue, i) => {
    let from;
    let to;
    if (issue.match !== undefined) {
      let hits = lines.map((l, k) => (l.includes(issue.match) ? k + 1 : 0)).filter(Boolean);
      if (isDiff && hits.length > 1) hits = hits.filter((n) => lines[n - 1].startsWith('+'));
      if (hits.length !== 1) throw new Error(`reviewEx ${slug}: issue ${i + 1} match ${JSON.stringify(issue.match)} hits ${hits.length} lines; make it unique`);
      from = to = hits[0];
    } else if (Array.isArray(issue.lines)) [from, to] = issue.lines;
    else from = to = issue.line;
    if (!REVIEW_CATEGORY_IDS.includes(issue.category)) throw new Error(`reviewEx ${slug}: issue ${i + 1} category must be one of ${REVIEW_CATEGORY_IDS.join(', ')}`);
    req(issue.note, `issue ${i + 1} note`, slug);
    return { from, to, category: issue.category, note: issue.note };
  });
  const list = [...planted].sort((a, b) => a.from - b.from)
    .map((p) => `- **Line ${p.from === p.to ? p.from : `${p.from}–${p.to}`} · ${REVIEW_NAMES[p.category]}.** ${p.note}`).join('\n');
  const { format, skills, reviewOf, ...own } = rest;
  return { ...base('reviewEx', { slug, ...own, explanation: `**The planted issues**\n\n${list}${explanation ? `\n\n${explanation}` : ''}` }, {
    title: 'Review the change',
    prompt: 'Review this change as you would a pull request. Flag each line that has a problem and tag it: bug, security, performance, naming/readability or test gap. Leave correct lines alone.',
    difficulty: 2 }),
  type: 'review', code: text, lang, diff: isDiff, issues: planted, ...(maxFalse === undefined ? {} : { maxFalse }), ...metadata({ format: format ?? 'pr-review', skills, reviewOf }) };
}

/**
 * Debugging session: a scenario (prompt) and 2-6 steps. Each step shows observations (`text`, markdown), an
 * optional `question`, and 3-4 options { text, result, correct?, id? }; mark the right move with correct: true or
 * give the step `answer` (index or exact option text). A wrong option's `result` is the consequence the learner
 * sees before choosing again; the right option's result (optional) is what that move reveals.
 * `resolution` is shown when the path reaches the fix. Pass = reached the fix with at most `maxDetours` (default 1) wrong picks.
 */
export function branchEx({ slug, steps, resolution, maxDetours, explanation, ...rest }) {
  req(slug, 'slug', 'branchEx');
  req(resolution, 'resolution', slug);
  if (!Array.isArray(steps) || steps.length < 2 || steps.length > 6) throw new Error(`branchEx ${slug}: needs 2-6 steps`);
  const list = steps.map((s, i) => {
    req(s.text, `step ${i + 1} text`, slug);
    if (!Array.isArray(s.options) || s.options.length < 3 || s.options.length > 4) throw new Error(`branchEx ${slug}: step ${i + 1} needs 3-4 options`);
    const answerIndex = s.answer === undefined ? s.options.findIndex((o) => o.correct) : typeof s.answer === 'number' ? s.answer : s.options.findIndex((o) => o.text === s.answer);
    if (answerIndex < 0 || answerIndex >= s.options.length || (s.answer !== undefined && s.options.some((o) => o.correct))) throw new Error(`branchEx ${slug}: step ${i + 1} needs exactly one right move (correct: true or answer)`);
    const options = s.options.map((o, j) => {
      req(o.text, `step ${i + 1} option ${j + 1} text`, slug);
      if (j !== answerIndex) req(o.result, `step ${i + 1} option ${j + 1} result (the consequence of this move)`, slug);
      return { id: o.id ?? 'abcd'[j], text: o.text, ...(o.result ? { result: o.result } : {}), ...(j === answerIndex ? { correct: true } : {}) };
    });
    return { text: s.text, ...(s.question ? { question: s.question } : {}), options };
  });
  const path = list.map((s, i) => { const o = s.options.find((x) => x.correct); return `${i + 1}. **${o.text}**${o.result ? ` ${o.result}` : ''}`; }).join('\n');
  const { format, skills, reviewOf, ...own } = rest;
  return { ...base('branchEx', { slug, ...own, explanation: `**The efficient path**\n\n${path}\n\n${resolution}${explanation ? `\n\n${explanation}` : ''}` }, {
    title: 'Debugging session',
    prompt: 'Work the incident one move at a time. At each step, choose the next action you would take.',
    difficulty: 2 }),
  type: 'branch', steps: list, resolution, ...(maxDetours === undefined ? {} : { maxDetours }), ...metadata({ format: format ?? 'debugging', skills, reviewOf }) };
}
