// Shared helpers for the "Code reading & bug hunts" track (courses 66-69).
//
// The point of the track is long, realistic snippets (20-100 lines), so the helpers make the
// expensive-to-get-right parts mechanical:
//   - spotFix:   a spot-the-bug exercise whose bug lines are DERIVED from the fix (buggy vs fixed),
//                with the fix rendered as a diff in the explanation.
//   - fixEx:     a code exercise whose starter is the buggy module and whose solution is the fix;
//                the validator proves the fix passes and the buggy starter fails.
//   - tracedOut: a predict-the-output exercise whose explanation steps through the same code.
//   - checkedQuiz: a quiz whose correct option is checked against a real run (trace output).
import { spotEx, codeEx, outputEx, quiz, retrieve } from './_lib.mjs';
import { testEx } from './_testing.mjs';
import { diffViz, trace } from './_viz.mjs';
import { runSnippet, normalizeOutput } from '../../server/grade-core.mjs';

export { traceViz, annotateViz, diffViz, trace } from './_viz.mjs';

/** A markdown code fence that needs no backtick escaping. */
export const fence = (src, lang = 'js') => `~~~${lang}\n${src}\n~~~`;

/** Strip one level of common indentation and the leading newline (like the `code` tag, for plain strings). */
export const src = (s) => {
  const lines = s.replace(/^\n/, '').trimEnd().split('\n');
  const min = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length));
  return lines.map((l) => l.slice(min)).join('\n');
};

const changedLines = (before, after) => {
  const a = before.split('\n');
  const b = after.split('\n');
  // Lines of `before` that do not survive into `after` (LCS on lines).
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const removed = [];
  let i = 0;
  let j = 0;
  while (i < a.length) {
    if (j < b.length && a[i] === b[j]) { i++; j++; } else if (j < b.length && L[i][j + 1] >= L[i + 1][j]) j++; else { removed.push(i + 1); i++; }
  }
  return removed;
};

/**
 * Spot the bug in a long snippet. Give `code` (buggy) and `fixed`; bugLines default to the lines
 * the fix changes. When the fix only ADDS lines, pass bugLines explicitly (the line the missing
 * statement belongs next to) — the helper refuses to guess.
 */
export async function spotFix({ code, fixed, bugLines, explanation, lang = 'js', fixTitle = 'The fix', check, ...rest }) {
  // check: { driver, buggy, fixed } — run each version + driver in real Node; outputs must match exactly.
  if (check) {
    for (const [label, source, want] of [['buggy', code, check.buggy], ['fixed', fixed, check.fixed]]) {
      let r;
      if (lang === 'jsx' || lang === 'tsx') {
        // React snippets run in the build-time React simulator (content/src/_viz.mjs).
        const run = await trace({ title: rest.slug, code: `${source}\n${check.driver}`, lang, react: true, minSteps: 0 });
        r = { stdout: run.output.join('\n'), stderr: run.error ? String(run.error.message) : '' };
      } else r = await runSnippet(`${source}\n${check.driver}`, lang);
      const got = normalizeOutput(r.stdout);
      // node:sqlite announces itself on stderr; that is not an error.
      r.stderr = r.stderr.split('\n').filter((l) => !/ExperimentalWarning|--trace-warnings/.test(l)).join('\n');
      if (r.stderr.trim() && !check.allowStderr) throw new Error(`spotFix ${rest.slug}: ${label} version errors: ${r.stderr.slice(0, 300)}`);
      if (got !== normalizeOutput(want)) throw new Error(`spotFix ${rest.slug}: ${label} version printed\n${got}\nexpected\n${want}`);
    }
  }
  const removed = changedLines(code, fixed);
  if (bugLines === undefined) {
    if (!removed.length) throw new Error(`spotFix ${rest.slug}: the fix only adds lines; pass bugLines`);
    bugLines = removed;
  } else {
    const want = [].concat(bugLines);
    if (removed.length && (removed.length !== want.length || removed.some((n, k) => n !== want[k])))
      throw new Error(`spotFix ${rest.slug}: bugLines ${want} do not match the lines the fix changes (${removed})`);
  }
  const lines = code.split('\n');
  for (const n of [].concat(bugLines)) if (!lines[n - 1]?.trim()) throw new Error(`spotFix ${rest.slug}: bug line ${n} is blank or out of range`);
  return spotEx({ code, bugLines, explanation: `${explanation}\n${diffViz({ title: fixTitle, before: code, after: fixed, lang })}`, ...rest });
}

/** Replace exactly one occurrence of `from` in `base` (throws when missing or ambiguous). */
export function swapOnce(base, from, to, label = 'variant') {
  const at = base.indexOf(from);
  if (at < 0) throw new Error(`${label}: text not found: ${from}`);
  if (base.indexOf(from, at + 1) >= 0) throw new Error(`${label}: text is ambiguous: ${from}`);
  return base.slice(0, at) + to + base.slice(at + from.length);
}

// ---------------------------------------------------------------- decoys (review D-02, wave 15, c19b)
// A hunt's variants used to differ from each other (and from the lesson's code map) only in the bug line, so a
// learner could find the bug by diffing. A decoy is a harmless edit that changes text but not behaviour:
//   { from, to }         replace one exact occurrence (multi-line text is fine, e.g. two independent lines swapped)
//   { rename: [a, b] }   rename an identifier everywhere (word boundaries; `a` must occur)
// hunt() gives every variant one or two decoys, a different set per variant, applied to the buggy AND the fixed
// version, so the fix diff still shows only the bug and every stated symptom still comes from a real run of the
// exact code the learner reads. Keep decoys line-count neutral when the same file is also shown as a map
// (annotateViz regions and traceViz probes are line numbers).

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Apply one decoy (throws when it does not apply cleanly). */
export function applyDecoy(source, d, label = 'decoy') {
  if (d && Array.isArray(d.rename)) {
    const [a, b] = d.rename;
    const re = new RegExp(`(?<![\\w$])${escapeRe(a)}(?![\\w$])`, 'g');
    if (!re.test(source)) throw new Error(`${label}: rename ${a} → ${b}: ${a} not found`);
    if (new RegExp(`(?<![\\w$])${escapeRe(b)}(?![\\w$])`).test(source)) throw new Error(`${label}: rename ${a} → ${b}: ${b} already exists`);
    return source.replace(re, b);
  }
  if (!d || typeof d.from !== 'string' || typeof d.to !== 'string' || d.from === d.to) throw new Error(`${label}: a decoy is { from, to } or { rename: [a, b] }`);
  return swapOnce(source, d.from, d.to, label);
}

/** Apply the decoys at `indices` (default: all of them) in order. Use it for the "equivalent" code map of a lesson. */
export function decoyed(base, decoys, indices = decoys.map((_, i) => i), label = 'decoyed') {
  return indices.reduce((s, i) => {
    if (!decoys[i]) throw new Error(`${label}: no decoy ${i}`);
    return applyDecoy(s, decoys[i], `${label} decoy ${i}`);
  }, base);
}

/** Candidate decoy sets in a fixed order: one decoy, then two, interleaved ([0], [0,1], [1], [0,2], [2], [1,2], ...). */
function decoySets(k) {
  const singles = Array.from({ length: k }, (_, i) => [i]);
  const pairs = [];
  for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) pairs.push([i, j]);
  const out = [];
  for (let n = 0; n < Math.max(singles.length, pairs.length); n++) { if (singles[n]) out.push(singles[n]); if (pairs[n]) out.push(pairs[n]); }
  return out;
}

/** Does decoy `d` apply to both versions without touching the bug edit? */
function decoyFits(base, buggy, from, d) {
  try { applyDecoy(base, d); applyDecoy(buggy, d); } catch { return false; }
  if (Array.isArray(d.rename)) {
    // A rename must hit the same number of places in both versions (the bug may add or remove a use).
    const re = new RegExp(`(?<![\\w$])${escapeRe(d.rename[0])}(?![\\w$])`, 'g');
    return (base.match(re) ?? []).length === (buggy.match(re) ?? []).length;
  }
  const at = base.indexOf(d.from);
  const bugAt = base.indexOf(from);
  return at + d.from.length <= bugAt || bugAt + from.length <= at;
}

/**
 * One correct base file, many single-bug variants. Each variant is
 * { slug, title, from, to, prompt, driver, buggy, fixed, hints, explanation, skills?, difficulty?, bugLines?, decoys? }:
 * the learner sees base-with-`to`, the fix is the base, and the driver's output proves the symptom.
 * `opts.prelude` is prepended to every driver.
 *
 * Decoys (optional, recommended): `opts.decoys` is a list of harmless edits (see applyDecoy). Each variant gets the
 * next unused set of one or two of them that does not overlap its bug (or `variant.decoys`, a list of indices), so
 * no two variants and no variant and the base differ only in the bug. `opts.mapDecoys` (indices) names the set the
 * lesson's code map uses (`decoyed(base, decoys, mapDecoys)`); no variant gets exactly that set. With 3 decoys
 * there are 6 sets, with 4 there are 10. Without `opts.decoys` the behaviour is the pre-wave-15 one.
 *
 * The result is the array of spot exercises. It also carries (non-enumerable) `base`, `lang`, `decoys` and
 * `sources[slug] = { code, fixed, from, to, driver, buggyOut, fixedOut, decoys }` for huntFix and huntTest.
 */
export async function hunt(base, opts, variants) {
  const { lang = 'js', prelude = '', skills = [], decoys = [], mapDecoys } = opts;
  const out = [];
  const sources = {};
  const sets = decoys.length ? decoySets(decoys.length) : [];
  const key = (set) => [...set].sort((a, b) => a - b).join(',');
  const used = new Set(mapDecoys ? [key(mapDecoys)] : []);
  for (const v of variants) {
    const { from, to, driver, buggy, fixed, skills: own = [], decoys: chosen, ...rest } = v;
    const raw = swapOnce(base, from, to, v.slug);
    let set = [];
    if (Array.isArray(chosen)) {
      set = chosen;
      for (const i of set) if (!decoys[i] || !decoyFits(base, raw, from, decoys[i])) throw new Error(`hunt ${v.slug}: decoy ${i} does not fit this variant`);
    } else if (decoys.length) {
      set = sets.find((s) => !used.has(key(s)) && s.every((i) => decoyFits(base, raw, from, decoys[i])));
      if (!set) throw new Error(`hunt ${v.slug}: no unused decoy set fits; add decoys (have ${decoys.length})`);
    }
    if (decoys.length && used.has(key(set)) && !Array.isArray(chosen)) throw new Error(`hunt ${v.slug}: decoy set reused`);
    used.add(key(set));
    const shown = decoyed(raw, decoys, set, v.slug);
    const fixedCode = decoyed(base, decoys, set, v.slug);
    const fullDriver = prelude ? `${prelude}\n${driver}` : driver;
    out.push(await spotFix({
      code: shown, fixed: fixedCode, lang,
      skills: [...new Set(['code-reading', 'debugging', ...skills, ...own])],
      check: { driver: fullDriver, buggy, fixed },
      ...rest,
    }));
    sources[v.slug] = { code: shown, fixed: fixedCode, from, to, driver: fullDriver, buggyOut: buggy, fixedOut: fixed, decoys: set };
  }
  Object.defineProperties(out, {
    base: { value: base }, lang: { value: lang }, decoys: { value: decoys }, sources: { value: sources },
  });
  return out;
}

/** Fix the bug in a module: starter = buggy, solution = fixed; the explanation shows the diff. */
export function fixEx({ buggy, fixed, explanation, language = 'js', ...rest }) {
  return codeEx({ starter: buggy, solution: fixed, language, format: 'debugging', explanation: `${explanation}\n${diffViz({ title: 'The fix', before: buggy, after: fixed, lang: language })}`, ...rest });
}

// ---------------------------------------------------------------- hunt twins (review D-07) and test-writing items

/**
 * A test that runs a hunt driver against the learner's module and compares what it logs. `uses` are the module
 * exports the driver (and its prelude) call by name; `expect` is the exact output (lines joined by \n).
 * Output is formatted like console.log (util.format), so drivers copied from hunt() work unchanged.
 */
export function logTest(name, { uses, driver, expect }) {
  if (!Array.isArray(uses) || !uses.length) throw new Error(`logTest ${name}: list the exports the driver uses`);
  return {
    name,
    code: [
      ...uses.map((u) => `assert.ok(mod.${u} !== undefined, 'export ${u}');`),
      `const { ${uses.join(', ')} } = mod;`,
      `const { format } = await import('node:util');`,
      'const lines = [];',
      'const realLog = console.log;',
      'console.log = (...args) => { lines.push(format(...args)); };',
      `try {\n  await (async () => {\n${driver}\n  })();\n} finally { console.log = realLog; }`,
      `assert.equal(lines.join('\\n'), ${JSON.stringify(expect)});`,
    ].join('\n'),
  };
}

const exportLine = (names) => `\n\nexport { ${names.join(', ')} };\n`;

/**
 * "Now fix it" (D-07): a code exercise twin of one hunt variant. The starter is exactly the code the learner hunted
 * in (decoys included) plus `export { ...exports }`; the solution is its fixed version. Node hunts get a default
 * test from the variant's own driver (`logTest`, so the twin is graded by the same real run that proved the
 * symptom); pass `tests` to add or replace them (`extraTests` adds). React (jsx/tsx) twins need `tests` written for
 * real React with Testing Library (`rtl`), which cross-checks the simulator; give `exports` for the components.
 * `transform(source)` (optional) rewrites both versions, e.g. to drop a simulator-only line.
 */
export function huntFix(hunts, slug, { exports, tests, extraTests = [], transform = (s) => s, language, regression = false, ...rest }) {
  const s = hunts?.sources?.[slug];
  if (!s) throw new Error(`huntFix: no hunt variant ${slug}`);
  if (!Array.isArray(exports) || !exports.length) throw new Error(`huntFix ${slug}: list the exports`);
  const lang = language ?? hunts.lang ?? 'js';
  const buggy = transform(s.code) + exportLine(exports);
  const fixed = transform(s.fixed) + exportLine(exports);
  let list = tests;
  if (!list) {
    if (lang === 'jsx' || lang === 'tsx') throw new Error(`huntFix ${slug}: React twins need tests for real React`);
    list = [logTest('the reported scenario now behaves correctly', { uses: exports, driver: s.driver, expect: s.fixedOut })];
  }
  // regression: also replay every OTHER variant's driver and expect its fixed output, so the fix cannot break what
  // the sibling hunts proved. Only for bases whose drivers build fresh state (a factory such as createRepo(openDb())):
  // the grader imports the module once per run, so module-level state is shared between tests.
  const siblings = regression && lang !== 'jsx' && lang !== 'tsx'
    ? Object.entries(hunts.sources).filter(([k]) => k !== slug).map(([k, o]) => logTest(`still correct: the "${k.replace(/^spot-/, '')}" scenario`, { uses: exports, driver: o.driver, expect: o.fixedOut }))
    : [];
  return fixEx({ slug: rest.slug ?? `fix-${slug.replace(/^spot-/, '')}`, buggy, fixed, language: lang, tests: [...list, ...extraTests, ...siblings], ...rest });
}

/** TypeScript → JavaScript for a test-writing subject (types stripped by esbuild; the grader imports plain JS). */
export async function stripTypes(source, loader = 'ts') {
  const { default: esbuild } = await import('esbuild');
  const r = await esbuild.transform(source, { loader, format: 'esm', target: 'es2022' });
  return r.code;
}

/**
 * "Write the failing test" from a hunt (review §3 format 2). The subject is the hunt's correct base plus
 * `export { ...exports }`; `bugs` are hunt variants ({ variant: '<slug>', name, hidden? }, applied as the same
 * single edit) and/or extra edits ({ name, replace: [from, to], hidden? }). For a ts hunt the subject and every
 * buggy version are stripped to JavaScript and the TypeScript source is shown in the prompt instead.
 * `retrieves` wraps the result in retrieve(); `tier`, `difficulty`, `hints`, `solution`, `explanation`, ... go to testEx.
 * Pass `base` instead of `hunts` (with `lang`) to use a file that has no hunt.
 */
export async function huntTest(hunts, { slug, subject, exports, bugs, prompt, retrieves, base: givenBase, lang: givenLang, ...rest }) {
  const base = givenBase ?? hunts?.base;
  const lang = givenLang ?? hunts?.lang ?? 'js';
  if (typeof base !== 'string') throw new Error(`huntTest ${slug}: needs a hunt result or base`);
  if (!['js', 'ts'].includes(lang)) throw new Error(`huntTest ${slug}: only js and ts subjects (React components are tested with componentEx)`);
  if (!Array.isArray(exports) || !exports.length) throw new Error(`huntTest ${slug}: list the exports`);
  const impl = base + exportLine(exports);
  const edits = bugs.map((b) => {
    if (b.variant) {
      const s = hunts?.sources?.[b.variant];
      if (!s) throw new Error(`huntTest ${slug}: no hunt variant ${b.variant}`);
      return { name: b.name, hidden: b.hidden, replace: [s.from, s.to] };
    }
    return b;
  });
  let implementation = impl;
  let bugList = edits;
  let shown = '';
  if (lang === 'ts') {
    implementation = await stripTypes(impl);
    bugList = [];
    for (const b of edits) bugList.push({ name: b.name, hidden: b.hidden, source: await stripTypes(swapOnce(impl, b.replace[0], b.replace[1], `${slug} bug ${b.name}`)) });
    shown = `\n\n\`${subject.replace(/\.m?js$/, '.ts')}\` (the correct version; the grader imports it as \`./${subject}\` with the types stripped):\n\n${fence(impl, 'ts')}`;
  }
  const ex = testEx({ slug, subject, implementation, bugs: bugList, prompt: prompt + shown, ...(lang === 'ts' ? { showSource: false } : {}), ...rest });
  return retrieves ? retrieve(retrieves, ex) : ex;
}

/**
 * Predict the output, with a step-through of the same code in the explanation.
 * `trace` holds traceViz options (probes, notes, ...); code and lang are shared.
 */
export async function tracedOut({ code, language = 'js', trace: t, explanation, ...rest }) {
  const run = await trace({ title: t.title ?? rest.title ?? 'Step through it', code, lang: language, ...t });
  // The step-through must agree with real Node, which is what grades the answer.
  const real = await runSnippet(code, language);
  if (!run.error && normalizeOutput(real.stdout) !== normalizeOutput(run.output.join('\n')))
    throw new Error(`tracedOut ${rest.slug}: trace output differs from real Node output:\n${run.output.join('\n')}\n---\n${real.stdout}${real.stderr}`);
  return outputEx({ code, language, explanation: `${explanation}\n${run.md}`, ...rest });
}

/**
 * A quiz whose answer is what the code actually printed. `run` is trace options; `answer` must equal
 * the output lines joined with `sep` (default ' / '). Adds the step-through to the explanation.
 */
export async function checkedQuiz({ run, answer, sep = ' / ', explanation, showTrace = true, ...rest }) {
  const r = await trace(run);
  const got = r.output.join(sep);
  const opt = typeof answer === 'number' ? rest.options[answer] : answer;
  if (opt !== got) throw new Error(`checkedQuiz ${rest.slug}: correct option ${JSON.stringify(opt)} but the code printed ${JSON.stringify(got)}`);
  const dupes = rest.options.filter((o) => o === got).length;
  if (dupes !== 1) throw new Error(`checkedQuiz ${rest.slug}: exactly one option must equal the real output`);
  return quiz({ answer, explanation: showTrace ? `${explanation}\n${r.md}` : explanation, ...rest });
}

/** Test-code helper: first assert the export exists. */
export const has = (fn, kind = 'function') => `assert.equal(typeof mod.${fn}, '${kind}', 'export a ${kind} named ${fn}');\n`;
export const t = (name, code) => ({ name, code });
