// TypeScript authoring helpers (review A-04, D R13, A "will it compile?").
//   withRules(exercise, { forbid, structure })  attach grader source rules to any code exercise
//   compileQuiz({ code, answer, choices, ... }) a quiz whose answer the real compiler confirms at build time
// See the matching sections of CONTENT_GUIDE.md.
import { createRequire } from 'node:module';
import { quiz } from './_lib.mjs';

const require = createRequire(import.meta.url);
// Loaded on first use (synchronously, require(esm)): courses that never call compileQuiz do not pay for TypeScript.
let checker = null;
const getChecker = () => (checker ??= require('../../server/typecheck-worker.mjs'));

export const FORBID_RULES = ['any', 'as', 'non-null', 'ts-ignore'];
const STRUCTURE_KEYS = ['maxFunctionLines', 'maxNesting', 'helpers', 'maxLiteralRepeats', 'allowLiterals'];

/**
 * Attach source rules the grader checks on the learner's syntax tree (server/typecheck-worker.mjs analyzeCode).
 * The helpers in _lib.mjs keep only known fields, so wrap their result:
 *
 *   withRules(codeEx({ slug: 'parse-port', language: 'ts', ... }), { forbid: ['any', 'as', 'non-null'] })
 *
 * forbid (ts/tsx; 'ts-ignore' also js): 'any' explicit any type; 'as' type assertions (`as const` allowed) and
 *   `<T>x`; 'non-null' `x!`; 'ts-ignore' @ts-ignore / @ts-expect-error / @ts-nocheck comments. One result,
 *   "Code rules: ...", lists each offending line. The validator checks that the reference solution obeys it.
 * structure (any language), checked only after every test passes, one result per rule:
 *   maxFunctionLines: n   no function (declaration, arrow, method) longer than n lines
 *   maxNesting: n         if/for/while/switch/try nested at most n deep inside one function (else-if does not nest)
 *   helpers: ['name']     each named function exists and is used outside its own body
 *   maxLiteralRepeats: n  no string/number literal more than n times (0, 1, -1, '', imports, types, keys exempt)
 *   allowLiterals: [...]  literals exempt from maxLiteralRepeats
 */
export function withRules(exercise, { forbid, structure } = {}) {
  if (forbid === undefined && structure === undefined) return exercise;
  if (!exercise || exercise.type !== 'code') throw new Error('withRules: needs a code exercise');
  const out = { ...exercise };
  if (forbid !== undefined) {
    if (!Array.isArray(forbid) || !forbid.length || forbid.some((r) => !FORBID_RULES.includes(r))) throw new Error(`${exercise.id}: forbid must list ${FORBID_RULES.join(', ')}`);
    if (forbid.some((r) => r !== 'ts-ignore') && !['ts', 'tsx'].includes(exercise.language)) throw new Error(`${exercise.id}: forbid any/as/non-null needs language ts or tsx`);
    out.forbid = [...new Set(forbid)];
  }
  if (structure !== undefined) {
    if (!structure || typeof structure !== 'object' || Object.keys(structure).some((k) => !STRUCTURE_KEYS.includes(k))) throw new Error(`${exercise.id}: structure keys are ${STRUCTURE_KEYS.join(', ')}`);
    out.structure = structure;
  }
  return out;
}

const fence = (language, code) => `\`\`\`${language}\n${String(code).replace(/^\n+|\s+$/g, '')}\n\`\`\``;

/** Type-check a snippet (strict, same options as grading). Returns the snippet's diagnostics, 1-based. */
export function compileSnippet(code, { language = 'ts', dom = false } = {}) {
  return getChecker().checkSync({ code, jsx: language === 'tsx', dom }).filter((d) => d.file === 'solution');
}

/**
 * "Will it compile?" quiz, checked by the real compiler when the course is built.
 *
 *   compileQuiz({
 *     slug: 'compile-optional-length', title: 'Optional property access',
 *     code: code`
 *       type User = { nickname?: string };
 *       export function nickLength(u: User): number {
 *         return u.nickname.length;
 *       }
 *     `,
 *     answer: 18048,                      // 'compiles', or the TS error code of the FIRST error
 *     choices: [                          // the other options; 'compiles' is added unless listed
 *       { code: 18048, text: "Error: 'u.nickname' is possibly 'undefined'." },
 *       { code: 2339, text: "Error: Property 'length' does not exist on type 'string'." },
 *       { code: 2322, text: "Error: Type 'number | undefined' is not assignable to type 'number'." },
 *     ],
 *     explanation: 'Optional properties include undefined under strict null checks ...',
 *   })
 *
 * At build time the snippet is type-checked; the build fails if the real result differs from `answer`
 * (compiles vs not, and the first error's code), or if `line` is given and the first error is elsewhere.
 * The emitted quiz's explanation ends with the real compiler output. Options: `choices` (3+ recommended;
 * one may be { code: 'compiles', text }), `compilesText` (default 'It compiles without errors.'),
 * `prompt` (default 'Does this compile under strict TypeScript? If not, what is the first error?'),
 * `language` ts|tsx, `dom` (browser globals), and any quiz field (hints, skills, difficulty, tier...).
 */
export function compileQuiz({ slug, code, answer, line, choices = [], compilesText = 'It compiles without errors.', prompt, language = 'ts', dom = false, explanation, ...rest }) {
  if (!slug) throw new Error('compileQuiz: missing slug');
  if (typeof code !== 'string' || !code.trim()) throw new Error(`compileQuiz ${slug}: missing code`);
  if (answer !== 'compiles' && !Number.isInteger(answer)) throw new Error(`compileQuiz ${slug}: answer must be 'compiles' or a TS error code number`);
  if (!explanation) throw new Error(`compileQuiz ${slug}: missing explanation`);
  if (!['ts', 'tsx'].includes(language)) throw new Error(`compileQuiz ${slug}: language must be ts or tsx`);
  // Line numbers refer to the snippet exactly as the prompt shows it.
  code = code.replace(/^\n+/, '').replace(/\s+$/, '');
  const diagnostics = compileSnippet(code, { language, dom });
  const first = diagnostics[0];
  const actual = first ? first.code : 'compiles';
  const show = (d) => `line ${d.line}: TS${d.code} ${d.message}`;
  if (actual !== answer) {
    throw new Error(`compileQuiz ${slug}: claimed ${answer === 'compiles' ? 'that it compiles' : `TS${answer}`}, but the compiler says ${first ? diagnostics.slice(0, 3).map(show).join(' | ') : 'it compiles'}`);
  }
  if (line !== undefined && first && first.line !== line) throw new Error(`compileQuiz ${slug}: claimed the first error is on line ${line}, the compiler reports line ${first.line} (${show(first)})`);
  const options = [];
  let answerIndex = -1;
  const listed = choices.map((c) => (typeof c === 'string' ? { code: null, text: c } : c));
  if (!listed.some((c) => c.code === 'compiles')) listed.unshift({ code: 'compiles', text: compilesText });
  for (const c of listed) {
    if (typeof c.text !== 'string' || !c.text.trim()) throw new Error(`compileQuiz ${slug}: every choice needs text`);
    if (c.code === answer) {
      if (answerIndex >= 0) throw new Error(`compileQuiz ${slug}: two choices claim ${answer}`);
      answerIndex = options.length;
    }
    options.push(c.text);
  }
  if (answerIndex < 0) throw new Error(`compileQuiz ${slug}: no choice has code ${answer}; add one`);
  if (options.length < 2) throw new Error(`compileQuiz ${slug}: needs at least 2 options`);
  const compiler = first
    ? `The compiler (TypeScript, strict) reports:\n\n${fence('text', diagnostics.slice(0, 3).map(show).join('\n'))}`
    : 'The compiler (TypeScript, strict) reports no errors.';
  return quiz({
    slug,
    title: rest.title ?? 'Will it compile?',
    prompt: `${prompt ?? 'Does this compile under strict TypeScript? If not, what is the first error?'}\n\n${fence(language, code)}`,
    options,
    answer: answerIndex,
    explanation: `${explanation}\n\n${compiler}`,
    ...Object.fromEntries(Object.entries(rest).filter(([k]) => k !== 'title')),
  });
}
