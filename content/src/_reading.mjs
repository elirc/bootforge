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
import { spotEx, codeEx, outputEx, quiz } from './_lib.mjs';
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

/**
 * One correct base file, many single-bug variants. Each variant is
 * { slug, title, from, to, prompt, driver, buggy, fixed, hints, explanation, skills?, difficulty?, bugLines? }:
 * the learner sees base-with-`to`, the fix is the base, and the driver's output proves the symptom.
 * `opts.prelude` is prepended to every driver.
 */
export async function hunt(base, opts, variants) {
  const { lang = 'js', prelude = '', skills = [] } = opts;
  const out = [];
  for (const v of variants) {
    const { from, to, driver, buggy, fixed, skills: own = [], ...rest } = v;
    out.push(await spotFix({
      code: swapOnce(base, from, to, v.slug), fixed: base, lang,
      skills: [...new Set(['code-reading', 'debugging', ...skills, ...own])],
      check: { driver: prelude ? `${prelude}\n${driver}` : driver, buggy, fixed },
      ...rest,
    }));
  }
  return out;
}

/** Fix the bug in a module: starter = buggy, solution = fixed; the explanation shows the diff. */
export function fixEx({ buggy, fixed, explanation, language = 'js', ...rest }) {
  return codeEx({ starter: buggy, solution: fixed, language, format: 'debugging', explanation: `${explanation}\n${diffViz({ title: 'The fix', before: buggy, after: fixed, lang: language })}`, ...rest });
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
