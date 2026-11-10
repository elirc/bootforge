// Exercise tiers, shared by the server, the validator, the stats tool and the tests.
//
// Every exercise is one of:
//   core       the handful of exercises that define "lesson done"
//   challenge  difficulty-3 work: optional, clearly marked
//   extra      everything else: optional practice, and the pool reviews and drills draw from
//
// An exercise may carry an explicit `tier` in its spec. Otherwise assignTiers() derives one from the
// lesson's shape, at load time, so existing build JSON needs no regeneration.

export const TIERS = ['core', 'extra', 'challenge'];
export const CORE_MIN = 3;
export const CORE_TARGET = 4;
export const CORE_MAX = 5;
/** Modules that are optional drills: nothing in them is core. */
export const DRILL_MODULES = new Set(['practice-lab']);
/** Lessons that are enrichment outside the system-design tracks. */
export const ENRICHMENT_LESSONS = new Set(['systems-view']);
/** Prerequisite checks at the start of a course: a short core set. */
export const WARMUP_LESSONS = new Set(['warmup-bridge']);
const WARMUP_CORE = 3;

const designTrack = (course) => course.track === 'system-design' || course.track === 'architecture' || String(course.id).startsWith('system-design');

/** 'drill' | 'enrichment' | 'warmup' | 'lesson' */
export function lessonKind(course, mod, lesson) {
  if (DRILL_MODULES.has(mod.id)) return 'drill';
  if (ENRICHMENT_LESSONS.has(lesson.id) && !designTrack(course)) return 'enrichment';
  if (WARMUP_LESSONS.has(lesson.id)) return 'warmup';
  return 'lesson';
}

/** First hyphen token of an exercise slug: near-duplicate drills usually share it. */
const prefix = (ex) => String(ex.id).split('/').pop().split('-')[0];

/**
 * Picks the default core set of one lesson. Eligible: difficulty <= 2, not a flashcard or written response.
 *   1. retrieval: the first quiz
 *   2. predict:   the first difficulty-2 output or spot, else the first output or spot
 *   3. entry:     the first code exercise
 *   4. middle:    a code exercise from the second half whose slug prefix differs from the entry's
 *   5. capstone:  the difficulty-2 alternate of the lesson's challenge (`reviewOf`), else the last code exercise
 * then filled to CORE_TARGET with the earliest eligible items, preferring types not yet picked.
 * Lessons without code get one each of steps, quiz, spot/output, match/fill first.
 * Returns ids in presentation order.
 */
export function defaultCore(exercises, limit = CORE_MAX) {
  const explicit = exercises.filter((ex) => ex.tier === 'core');
  const eligible = exercises.filter((ex) => ex.difficulty <= 2 && ex.type !== 'flashcard' && ex.type !== 'written' && ex.tier === undefined);
  const picked = [];
  const has = (ex) => picked.includes(ex);
  const take = (ex) => { if (ex && !has(ex) && picked.length < limit) picked.push(ex); };
  const first = (test) => eligible.find((ex) => !has(ex) && test(ex));
  const code = eligible.filter((ex) => ex.type === 'code' && ex.reviewOf === undefined);
  const alternates = eligible.filter((ex) => ex.type === 'code' && ex.reviewOf !== undefined && ex.difficulty === 2);
  take(first((ex) => ex.type === 'quiz'));
  take(first((ex) => (ex.type === 'output' || ex.type === 'spot') && ex.difficulty === 2) ?? first((ex) => ex.type === 'output' || ex.type === 'spot'));
  // Exercises an author marked core are the lesson's practice: they replace the derived code picks and are
  // always kept, with one retrieval and one prediction item in front of them when there is room.
  if (explicit.length) {
    const lead = picked.slice(0, Math.max(0, limit - explicit.length));
    return new Set([...lead, ...explicit].map((ex) => ex.id));
  }
  if (code.length || alternates.length) {
    const entry = code[0];
    take(entry);
    const half = Math.floor(code.length / 2);
    if (code.length >= 3) take(code.slice(half, -1).find((ex) => ex !== entry && prefix(ex) !== prefix(entry)) ?? (code[half] !== entry ? code[half] : undefined));
    take(alternates[0] ?? (code.length > 1 ? code[code.length - 1] : undefined));
  } else {
    take(first((ex) => ex.type === 'steps'));
    take(first((ex) => ex.type === 'match' || ex.type === 'fill'));
  }
  const target = Math.min(limit, CORE_TARGET);
  while (picked.length < target) {
    const types = new Set(picked.map((ex) => ex.type));
    const next = first((ex) => !types.has(ex.type)) ?? first(() => true)
      // Thin lessons (written-only interview material) fall back to whatever is left at difficulty <= 2.
      ?? exercises.find((ex) => !has(ex) && ex.difficulty <= 2 && ex.tier === undefined && ex.type !== 'flashcard');
    if (!next) break;
    picked.push(next);
  }
  return new Set(picked.map((ex) => ex.id));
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
  return 2;
}
