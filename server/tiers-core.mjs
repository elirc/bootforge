// Exercise tiers, shared by the server, the validator, the stats tool and the tests.
//
// Every exercise is one of:
//   core       the handful of exercises that define "lesson done"
//   challenge  difficulty-3 work: optional, clearly marked
//   extra      everything else: optional practice, and the pool reviews and drills draw from
//
// An exercise may carry an explicit `tier` in its spec. Otherwise assignTiers() derives one from the
// lesson's shape, at load time, so existing build JSON needs no regeneration.
//
// Core-set rules (wave 15, E-06/E-08):
//   - at most CORE_MAX (5) items, of which at most CORE_CODE_MAX (2) are code: an entry item and a capstone;
//   - near-identical code items (same solution shape, e.g. isString/isBoolean) are never both core;
//   - author-marked `tier: 'core'` always wins. Marked code/quiz/output/... items replace the derived practice;
//     a marked explain-back (`written`) or worked example (`steps`) is added on top of the derived set, which
//     shrinks to keep the lesson at CORE_MAX (an author may still mark one item beyond that: tierErrors allows
//     CORE_MAX + 1).

export const TIERS = ['core', 'extra', 'challenge'];
export const CORE_MIN = 3;
export const CORE_TARGET = 4;
export const CORE_MAX = 5;
/** Derived core sets hold at most this many code exercises (one entry, one capstone). */
export const CORE_CODE_MAX = 2;
/** Author-marked core items of these types are an explain-back / worked-example slot on top of the derived set. */
export const EXPLAIN_TYPES = new Set(['written', 'steps']);
/** Modules that are optional drills: nothing in them is core. */
export const DRILL_MODULES = new Set(['practice-lab']);
/** Lessons that are enrichment outside the system-design tracks. */
export const ENRICHMENT_LESSONS = new Set(['systems-view']);
/** Prerequisite checks at the start of a course: a short core set. */
export const WARMUP_LESSONS = new Set(['warmup-bridge']);
const WARMUP_CORE = 3;
/** Reading speed for lesson-text estimates. */
export const WORDS_PER_MINUTE = 200;

const designTrack = (course) => course.track === 'system-design' || course.track === 'architecture' || String(course.id).startsWith('system-design');

/** 'drill' | 'enrichment' | 'warmup' | 'lesson' */
export function lessonKind(course, mod, lesson) {
  if (DRILL_MODULES.has(mod.id)) return 'drill';
  if (ENRICHMENT_LESSONS.has(lesson.id) && !designTrack(course)) return 'enrichment';
  if (WARMUP_LESSONS.has(lesson.id)) return 'warmup';
  return 'lesson';
}

const KEYWORDS = new Set(['export', 'function', 'const', 'let', 'var', 'return', 'if', 'else', 'for', 'while', 'of', 'in', 'new', 'typeof',
  'instanceof', 'async', 'await', 'class', 'extends', 'this', 'null', 'undefined', 'true', 'false', 'try', 'catch', 'throw', 'switch', 'case',
  'break', 'continue', 'default', 'import', 'from', 'type', 'interface']);

/**
 * The shape of a solution: identifiers, strings and numbers become placeholders, so `typeof v === 'string'` and
 * `typeof v === 'boolean'` share one shape. Comments and whitespace are dropped.
 */
export function solutionShape(source) {
  const text = String(source ?? '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
  const tokens = text.match(/`(?:\\.|[^`\\])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\d[\d_.]*|[A-Za-z_$][\w$]*|===|!==|=>|&&|\|\||\?\?|[^\s\w]/g) ?? [];
  // Short strings ('string', 'id') are values like any other; long ones (SQL, templates) are the solution's substance.
  return tokens.flatMap((t) => /^[`'"]/.test(t) ? (t.length > 14 ? ['S(', ...(t.slice(1, -1).match(/[A-Za-z_]\w*|[^\s\w]/g) ?? []).map((w) => w.toLowerCase()), ')'] : ['S'])
    : /^\d/.test(t) ? ['N'] : /^[A-Za-z_$]/.test(t) ? [KEYWORDS.has(t) ? t : 'I'] : [t]);
}

/** Dice coefficient over token bigrams of two solution shapes, 0..1. */
export function solutionSimilarity(a, b) {
  const grams = (tokens) => { const out = new Map(); for (let i = 0; i < tokens.length - 1; i++) { const g = `${tokens[i]} ${tokens[i + 1]}`; out.set(g, (out.get(g) ?? 0) + 1); } return out; };
  const sa = solutionShape(a), sb = solutionShape(b);
  if (sa.join(' ') === sb.join(' ')) return 1;
  const ga = grams(sa), gb = grams(sb);
  let shared = 0, total = 0;
  for (const n of ga.values()) total += n;
  for (const n of gb.values()) total += n;
  for (const [g, n] of ga) shared += Math.min(n, gb.get(g) ?? 0);
  return total ? (2 * shared) / total : 0;
}
/** Two code items at or above this similarity are near-duplicates (one of them is enough for the core). */
export const NEAR_DUPLICATE = 0.9;
const nearDuplicate = (a, b) => a.type === 'code' && b.type === 'code' && typeof a.solution === 'string' && typeof b.solution === 'string' &&
  a.solution.trim() !== '' && solutionSimilarity(a.solution, b.solution) >= NEAR_DUPLICATE;

/**
 * Picks the default core set of one lesson. Eligible: difficulty <= 2, not a flashcard or written response.
 *   1. retrieval: the first quiz
 *   2. entry:     the first code exercise
 *   3. capstone:  the difficulty-2 alternate of the lesson's challenge (`reviewOf`), else the last code exercise,
 *                 skipping code that is a near-duplicate of the entry (solution shape)
 *   4. predict:   the first difficulty-2 output or spot, else the first output or spot
 * then filled to CORE_TARGET with the earliest eligible non-code items, preferring types not yet picked and
 * prediction formats over a second quiz. A third code item is added only when the core would otherwise fall
 * below CORE_MIN. Lessons without code get one each of steps, quiz, spot/output, match/fill first.
 * Author-marked core items win (see the header). Returns a Set of ids.
 */
export function defaultCore(exercises, limit = CORE_MAX) {
  const explicit = exercises.filter((ex) => ex.tier === 'core');
  const explainSlot = explicit.filter((ex) => EXPLAIN_TYPES.has(ex.type));
  const explicitMain = explicit.filter((ex) => !EXPLAIN_TYPES.has(ex.type));
  const eligible = exercises.filter((ex) => ex.difficulty <= 2 && ex.type !== 'flashcard' && ex.type !== 'written' && ex.tier === undefined);
  // The explain-back slot comes out of the derived budget so the lesson stays at `limit`, keeping at least the
  // retrieval item and an entry code item (or two items in a lesson without code).
  const budget = Math.max(Math.min(limit, 2), limit - explainSlot.length);
  const picked = [];
  const has = (ex) => picked.includes(ex);
  const take = (ex) => { if (ex && !has(ex) && picked.length < budget) picked.push(ex); };
  const first = (test) => eligible.find((ex) => !has(ex) && test(ex));
  const predict = () => first((ex) => (ex.type === 'output' || ex.type === 'spot') && ex.difficulty === 2) ?? first((ex) => ex.type === 'output' || ex.type === 'spot');
  const code = eligible.filter((ex) => ex.type === 'code' && ex.reviewOf === undefined);
  const alternates = eligible.filter((ex) => ex.type === 'code' && ex.reviewOf !== undefined && ex.difficulty === 2);
  const codeCount = () => picked.filter((ex) => ex.type === 'code').length;
  // Exercises an author marked core are the lesson's practice: they replace the derived code picks and are
  // always kept, with one retrieval and one prediction item in front of them when there is room.
  if (explicitMain.length) {
    const lead = [first((ex) => ex.type === 'quiz'), predict()].filter(Boolean);
    const room = Math.max(0, limit - explicitMain.length - explainSlot.length);
    return new Set([...lead.slice(0, room), ...explicitMain, ...explainSlot].map((ex) => ex.id));
  }
  take(first((ex) => ex.type === 'quiz'));
  if (code.length || alternates.length) {
    const entry = code[0] ?? alternates[0];
    take(entry);
    const fresh = (ex) => ex !== entry && !(entry && nearDuplicate(ex, entry));
    const capstone = alternates.find((ex) => ex !== entry && fresh(ex))
      ?? [...code].reverse().find(fresh)
      ?? alternates.find((ex) => ex !== entry) ?? (code.length > 1 ? code[code.length - 1] : undefined);
    take(capstone);
    take(predict());
  } else {
    take(predict());
    take(first((ex) => ex.type === 'steps'));
    take(first((ex) => ex.type === 'match' || ex.type === 'fill'));
  }
  const target = Math.min(budget, CORE_TARGET);
  while (picked.length < target) {
    const types = new Set(picked.map((ex) => ex.type));
    const nonCode = (ex) => ex.type !== 'code';
    const next = first((ex) => nonCode(ex) && !types.has(ex.type))
      ?? first((ex) => nonCode(ex) && ex.type !== 'quiz')
      ?? first(nonCode)
      // A lesson of mostly code: a third code item only to reach the minimum, never a near-duplicate.
      ?? (picked.length + explainSlot.length < CORE_MIN || codeCount() < CORE_CODE_MAX
        ? (first((ex) => ex.type === 'code' && !picked.some((p) => nearDuplicate(ex, p))) ?? first((ex) => ex.type === 'code'))
        : undefined)
      // Thin lessons (written-only interview material) fall back to whatever is left at difficulty <= 2, up to the minimum.
      ?? (picked.length + explainSlot.length < CORE_MIN
        ? exercises.find((ex) => !has(ex) && ex.difficulty <= 2 && ex.tier === undefined && ex.type !== 'flashcard' && !(ex.type === 'code' && codeCount() >= CORE_CODE_MAX))
        : undefined);
    if (!next) break;
    picked.push(next);
  }
  return new Set([...picked, ...explainSlot].map((ex) => ex.id));
}

/** Sets `tier` on every exercise of a course (mutates). Explicit tiers are kept. */
export function assignTiers(course) {
  for (const mod of course.modules ?? []) for (const lesson of mod.lessons ?? []) {
    const kind = lessonKind(course, mod, lesson);
    const exercises = lesson.exercises ?? [];
    const core = kind === 'drill' || kind === 'enrichment' ? new Set(exercises.filter((ex) => ex.tier === 'core').map((ex) => ex.id))
      : defaultCore(exercises, kind === 'warmup' ? WARMUP_CORE : CORE_MAX);
    for (const ex of exercises) {
      if (TIERS.includes(ex.tier)) continue;
      ex.tier = core.has(ex.id) ? 'core' : ex.difficulty === 3 ? 'challenge' : 'extra';
    }
  }
  return course;
}

/** Problems with a course's tiers, for the validator. Call after assignTiers(). */
export function tierErrors(course) {
  const errors = [];
  for (const mod of course.modules ?? []) for (const lesson of mod.lessons ?? []) {
    const where = `${course.id}/${mod.id}/${lesson.id}`;
    const kind = lessonKind(course, mod, lesson);
    const core = (lesson.exercises ?? []).filter((ex) => ex.tier === 'core');
    for (const ex of core) if (ex.type === 'flashcard') errors.push(`${ex.id}: a flashcard cannot be core`);
    for (const ex of lesson.exercises ?? []) if (!TIERS.includes(ex.tier)) errors.push(`${ex.id}: unknown tier ${ex.tier}`);
    if (kind === 'drill' || kind === 'enrichment') continue;
    const available = (lesson.exercises ?? []).filter((ex) => ex.difficulty <= 2 && ex.type !== 'flashcard').length;
    const min = kind === 'warmup' ? Math.min(2, available) : Math.min(CORE_MIN, available);
    if (core.length < min) errors.push(`${where}: only ${core.length} core exercise(s); needs at least ${min}`);
    if (core.length > CORE_MAX + 1) errors.push(`${where}: ${core.length} core exercises; at most ${CORE_MAX + 1}`);
  }
  return errors;
}

/** Rough minutes to finish an exercise, for "about n min" estimates. */
export function estimateMinutes(ex) {
  if (ex.type === 'code') return ex.difficulty >= 3 ? 12 : ex.difficulty === 2 ? 6 : 3;
  if (ex.type === 'written') return 8;
  if (ex.type === 'flashcard') return 1;
  if (ex.type === 'steps') return 3;
  return 2;
}

/** Words in a Markdown lesson text, code included (it is read too). */
export function lessonWords(lesson) {
  return (String(lesson?.explanation ?? '').match(/[A-Za-z0-9_$'’-]+/g) ?? []).length;
}

/** Minutes to read a lesson's text at WORDS_PER_MINUTE, to the nearest half minute (0 for no text). */
export function readingMinutes(lesson) {
  const words = lessonWords(lesson);
  return words ? Math.max(0.5, Math.round((words / WORDS_PER_MINUTE) * 2) / 2) : 0;
}

/** Minutes for a lesson: its reading time plus the estimate of the given exercises (default: its core set). */
export function lessonMinutes(lesson, exercises = (lesson?.exercises ?? []).filter((ex) => ex.tier === 'core'), { reading = true } = {}) {
  return (reading ? readingMinutes(lesson) : 0) + exercises.reduce((sum, ex) => sum + estimateMinutes(ex), 0);
}
