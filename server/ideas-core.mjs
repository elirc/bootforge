// Key ideas: the review and transfer unit of the reinforcement engine (opus55review/r2/rv-reinforce-a.md section 4).
// Pure: no fs, no db, no clock. Shared by the server (k2/k4), tools/key-ideas.mjs, tools/validate.mjs and the tests.
//
// Data: content/key-ideas/<courseId>.json = { course, modules: { <moduleId>: KeyIdea[] } } (shared/types.ts).
// Retrieval sites are derived here, never authored into an ideas file:
//   - an exercise with `retrieves: <ideaId>` (_lib.mjs retrieve());
//   - a project step with `keyIdeas: [ideaId]` (content/projects/<id>/project.json);
//   - a mock case with `keyIdeas: [ideaId]`, and `idea` on its followUps[] and contrast.deltas[].
// Aliases (merged or renamed ids) resolve everywhere an id is accepted.
//
// A learner, for the set builders and serveIdea:
//   { solved: Set<exerciseId>, completeLessons: Set<'course/module/lesson'>, stability: Map<ideaId, number>,
//     lastServed: Map<ideaId, exerciseId>, mastered: Set<ideaId>, seed: number }
import { lessonKind, estimateMinutes } from './tiers-core.mjs';

// ---- Tables (spec 4.5, 4.6, 4.3) ----

/** Target retention of the idea item by priority. */
export const RETENTION = { 1: 0.9, 2: 0.85, 3: 0.8 };
/** Due-order weight by priority: due order is overdue ratio × weight. */
export const WEIGHT = { 1: 1.5, 2: 1.0, 3: 0.6 };
/** An idea item retires after `passes` passes at intervals of at least `minIntervalDays`. */
export const RETIRE = { 1: { passes: 2, minIntervalDays: 60 }, 2: { passes: 2, minIntervalDays: 21 }, 3: { passes: 1, minIntervalDays: 21 } };
/** Mastered = verified + a cleared idea review at an interval of at least this many days. */
export const MASTERED_INTERVAL_DAYS = 30;
/** Slipping = the last review was Again, or overdue by more than this factor × the interval. */
export const SLIPPING_OVERDUE_FACTOR = 2;
/** Checkpoints and course reviews pass at this share of unassisted passes. */
export const PASS_MARK = 0.8;
/** Scheduler item ids of idea items. */
export const IDEA_ITEM_PREFIX = 'idea:';
export const ideaItemId = (ideaId) => `${IDEA_ITEM_PREFIX}${ideaId}`;
/** Sizes of the generated sets. */
export const SET_SIZE = { checkpoint: 5, checkpointMax: 6, reviewMin: 8, reviewMax: 10, warmupMax: 4 };

export const IDEA_KINDS = ['pattern', 'concept', 'judgement'];
export const IDEA_FIELDS = ['id', 'idea', 'why', 'priority', 'kind', 'lessons', 'exercises', 'laterCourses', 'retrieves', 'aliases', 'senior', 'sig'];
export const IDEA_MAX_CHARS = 200;
export const MODULE_IDEAS = { min: 3, max: 6 };
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const IDEA_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** 'code' | 'predict' (output, trace, spot) | 'judge' (quiz, review, branch) | 'written' | 'card' | 'other'. */
export function formatOf(ex) {
  const t = ex?.type;
  if (t === 'code') return 'code';
  if (t === 'output' || t === 'trace' || t === 'spot') return 'predict';
  if (t === 'quiz' || t === 'review' || t === 'branch') return 'judge';
  if (t === 'written') return 'written';
  if (t === 'flashcard') return 'card';
  return 'other';
}
const modeOf = (ex) => (ex.type === 'code' ? 'recode' : ex.type === 'written' ? 'self-check' : 'check');

/** FNV-1a, for deterministic rotation. */
function hash(...parts) {
  let h = 0x811c9dc5;
  for (const ch of parts.join('\u0001')) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
const courseOfId = (id) => String(id).split('/')[0];

// ---- Index ----

/**
 * Builds the lookup structure for a set of ideas files.
 *   files:   KeyIdeaFile[] (live files; seeds only when you want them)
 *   courses: built courses with tiers assigned (server: getCourses(); tools: assignTiers on content/build);
 *            `prerequisites`, `archived` and lesson `goal` are used when present.
 *   sites:   { projects?: [{ id, steps: [{ id, keyIdeas? }] }], mocks?: [{ id, keyIdeas?, followUps?, contrast? }] }
 * Returns { files, byId, byLesson, byModule, byExercise, aliases, sitesOf(id), poolOf(id), resolve(id), ... }.
 */
export function indexIdeas(files, courses, sites = {}) {
  const courseList = [...(courses ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const courseById = new Map();
  const exercises = new Map();
  const lessons = new Map();
  const modules = new Map();
  let seq = 0;
  for (const course of courseList) {
    courseById.set(course.id, course);
    (course.modules ?? []).forEach((mod, mi) => {
      const lessonPaths = [];
      for (const lesson of mod.lessons ?? []) {
        const lp = `${course.id}/${mod.id}/${lesson.id}`;
        const kind = lessonKind(course, mod, lesson);
        lessons.set(lp, { path: lp, courseId: course.id, moduleId: mod.id, lessonId: lesson.id, lesson, kind, seq: seq++, order: course.order ?? 0 });
        lessonPaths.push(lp);
        for (const ex of lesson.exercises ?? []) exercises.set(ex.id, { id: ex.id, ex, courseId: course.id, moduleId: mod.id, lesson: lp, kind, order: course.order ?? 0, seq: lessons.get(lp).seq });
      }
      modules.set(`${course.id}/${mod.id}`, { key: `${course.id}/${mod.id}`, courseId: course.id, moduleId: mod.id, module: mod, index: mi, lessons: lessonPaths,
        teaching: lessonPaths.some((lp) => lessons.get(lp).kind === 'lesson') });
    });
  }

  const byId = new Map();
  const aliases = new Map();
  const byLesson = new Map();
  const byModule = new Map();
  const duplicates = [];
  const ideas = [];
  const push = (map, key, value) => { if (!map.has(key)) map.set(key, []); map.get(key).push(value); };
  for (const file of files ?? []) {
    for (const [moduleId, list] of Object.entries(file?.modules ?? {})) {
      for (const idea of Array.isArray(list) ? list : []) {
        if (!idea || typeof idea.id !== 'string') continue;
        const course = courseById.get(file.course);
        const mod = modules.get(`${file.course}/${moduleId}`);
        const ownerSeqs = (Array.isArray(idea.lessons) ? idea.lessons : []).map((lp) => lessons.get(lp)?.seq).filter((n) => n !== undefined);
        const firstSeq = ownerSeqs.length ? Math.min(...ownerSeqs) : mod ? lessons.get(mod.lessons[0])?.seq ?? Infinity : Infinity;
        const rec = { ...idea, courseId: file.course, moduleId, order: course?.order ?? Infinity, seq: firstSeq };
        if (byId.has(idea.id)) { duplicates.push(idea.id); continue; }
        byId.set(idea.id, rec);
        ideas.push(rec);
        push(byModule, `${file.course}/${moduleId}`, rec);
        for (const lp of Array.isArray(idea.lessons) ? idea.lessons : []) push(byLesson, lp, rec);
      }
    }
  }
  const aliasClashes = [];
  for (const rec of ideas) for (const alias of Array.isArray(rec.aliases) ? rec.aliases : []) {
    if (byId.has(alias) || aliases.has(alias)) aliasClashes.push({ alias, owner: rec.id });
    else aliases.set(alias, rec.id);
  }
  const resolve = (id) => (byId.has(id) ? id : aliases.get(id) ?? null);

  // Derived retrieval sites.
  const siteMap = new Map();
  const unknownSites = [];
  const addSite = (ideaRef, site) => {
    const id = resolve(ideaRef);
    if (!id) { unknownSites.push({ id: ideaRef, ...site }); return; }
    push(siteMap, id, site);
  };
  for (const info of exercises.values()) if (typeof info.ex.retrieves === 'string')
    addSite(info.ex.retrieves, { kind: 'exercise', ref: info.id, courseId: info.courseId, lesson: info.lesson, tier: info.ex.tier });
  for (const project of sites.projects ?? []) for (const step of project.steps ?? []) for (const ref of Array.isArray(step.keyIdeas) ? step.keyIdeas : [])
    addSite(ref, { kind: 'project', ref: `project:${project.id}/${step.id}`, projectId: project.id, stepId: step.id });
  for (const mock of sites.mocks ?? []) {
    const refs = new Set([...(Array.isArray(mock.keyIdeas) ? mock.keyIdeas : []),
      ...(mock.followUps ?? []).map((f) => f?.idea), ...(mock.contrast?.deltas ?? []).map((d) => d?.idea)].filter((x) => typeof x === 'string'));
    for (const ref of refs) addSite(ref, { kind: 'mock', ref: `mock:${mock.id}`, mockId: mock.id });
  }

  // The item pool of an idea: its own exercises, then its retrieval-site exercises. Unknown ids are skipped.
  const pools = new Map();
  const byExercise = new Map();
  for (const rec of ideas) {
    const ids = [...(Array.isArray(rec.exercises) ? rec.exercises : []), ...(siteMap.get(rec.id) ?? []).filter((s) => s.kind === 'exercise').map((s) => s.ref)];
    const pool = [...new Set(ids)].filter((id) => exercises.has(id));
    pools.set(rec.id, pool);
    for (const id of pool) push(byExercise, id, rec);
  }

  // Transitive prerequisites (course-meta `prerequisites`), nearest first.
  const prereqCache = new Map();
  const prerequisitesOf = (courseId) => {
    if (prereqCache.has(courseId)) return prereqCache.get(courseId);
    const out = [];
    const queue = [...(courseById.get(courseId)?.prerequisites ?? [])];
    while (queue.length) {
      const id = queue.shift();
      if (out.includes(id) || id === courseId) continue;
      out.push(id);
      queue.push(...(courseById.get(id)?.prerequisites ?? []));
    }
    prereqCache.set(courseId, out);
    return out;
  };

  return knowTargets({
    files: files ?? [], courses: courseList, courseById, exercises, lessons, modules, ideas,
    byId, byLesson, byModule, byExercise, aliases, duplicates, aliasClashes, unknownSites,
    resolve,
    get: (id) => byId.get(resolve(id) ?? '') ?? null,
    sitesOf: (id) => siteMap.get(resolve(id) ?? '') ?? [],
    poolOf: (id) => pools.get(resolve(id) ?? '') ?? [],
    prerequisitesOf,
  }, sites);
}

// ---- Learners ----

/** A learner with no history. */
export function emptyLearner(seed = 1) {
  return { solved: new Set(), completeLessons: new Set(), stability: new Map(), lastServed: new Map(), mastered: new Set(), seed };
}

/**
 * The synthetic learner of tools/key-ideas.mjs: solved every exercise and completed every lesson of the courses
 * before `courseId` (by order), and of `courseId` itself up to and including `moduleId` (all of it when
 * `moduleId` is '*', none of it when omitted).
 */
export function learnerUpTo(index, courseId, moduleId, seed = 1) {
  const learner = emptyLearner(seed);
  const target = index.courseById.get(courseId);
  const targetModules = (target?.modules ?? []).map((m) => m.id);
  const until = moduleId === '*' ? targetModules.length - 1 : moduleId === undefined ? -1 : targetModules.indexOf(moduleId);
  for (const info of index.lessons.values()) {
    const before = info.order < (target?.order ?? -Infinity);
    const within = info.courseId === courseId && targetModules.indexOf(info.moduleId) <= until;
    if (!before && !within) continue;
    learner.completeLessons.add(info.path);
    for (const ex of info.lesson.exercises ?? []) learner.solved.add(ex.id);
  }
  return learner;
}

const studiedCourses = (index, learner) => {
  const out = new Set();
  for (const lp of learner.completeLessons) { const info = index.lessons.get(lp); if (info) out.add(info.courseId); }
  return out;
};

/** The idea's owner lesson (the first one) is complete: its idea item exists. */
export function isStudied(idea, learner) {
  return (Array.isArray(idea?.lessons) ? idea.lessons : []).some((lp) => learner.completeLessons.has(lp));
}

/**
 * May this exercise be served to the learner as review? Never an unsolved core item (the leak guard), never an
 * unsolved item of a lesson they have not finished (except optional drill and enrichment lessons of a course they
 * study), never a flashcard (self-rated recall is not verified review).
 */
export function servable(index, exerciseId, learner, studied = studiedCourses(index, learner)) {
  const info = index.exercises.get(exerciseId);
  if (!info || info.ex.type === 'flashcard') return false;
  if (learner.solved.has(exerciseId)) return true;
  if (info.ex.tier === 'core') return false;
  if (learner.completeLessons.has(info.lesson)) return true;
  return (info.kind === 'drill' || info.kind === 'enrichment') && studied.has(info.courseId);
}

function candidatesOf(index, idea, learner, studied, { written = false } = {}) {
  return index.poolOf(idea.id).filter((id) => servable(index, id, learner, studied))
    .map((id) => index.exercises.get(id))
    .filter((info) => (written ? info.ex.type === 'written' : info.ex.type !== 'written'));
}

// ---- Serving one idea item (spec 4.5) ----

/**
 * Which exercise to serve for an idea review at `step` (0-based count of earlier reviews of this idea).
 * Skips the item served last time and every unsolved core item. Step 0 is a non-code check; step 1 is a blank-editor
 * code item for pattern ideas; later steps prefer an item from another course the learner studies (spiral credit),
 * then rotate. An idea whose servable items are all written is served as a self-check card.
 * Returns { exerciseId, mode: 'check' | 'recode' | 'self-check' } or null when nothing is servable.
 */
export function serveIdea(ideaOrId, index, learner, step = 0) {
  const idea = typeof ideaOrId === 'string' ? index.get(ideaOrId) : ideaOrId?.courseId ? ideaOrId : index.get(ideaOrId?.id);
  if (!idea) return null;
  const studied = studiedCourses(index, learner);
  const last = learner.lastServed?.get(idea.id);
  const avoidLast = (list) => (list.length > 1 ? list.filter((info) => info.id !== last) : list);
  const rotate = (list, salt) => {
    if (!list.length) return null;
    const ordered = [...list].sort((a, b) => hash(learner.seed, idea.id, a.id) - hash(learner.seed, idea.id, b.id));
    return ordered[(step + salt) % ordered.length];
  };
  const pick = (info) => (info ? { exerciseId: info.id, mode: modeOf(info.ex) } : null);
  const items = avoidLast(candidatesOf(index, idea, learner, studied));
  if (!items.length) return pick(rotate(avoidLast(candidatesOf(index, idea, learner, studied, { written: true })), 0));
  const code = items.filter((info) => info.ex.type === 'code');
  const checks = items.filter((info) => info.ex.type !== 'code');
  if (step === 0) return pick(rotate(checks.length ? checks : code, 0));
  if (step === 1 && idea.kind === 'pattern' && code.length) return pick(rotate(code, 0));
  if (step >= 2) {
    const elsewhere = items.filter((info) => info.courseId !== idea.courseId);
    if (elsewhere.length) return pick(rotate(elsewhere, 0));
  }
  return pick(rotate(items, 1));
}

// ---- Generated sets (spec 4.3, 4.4) ----

function setMinutes(index, items) {
  return Math.round(items.reduce((sum, item) => sum + estimateMinutes(index.exercises.get(item.exerciseId)?.ex ?? {}), 0));
}

/** Ideas sorted for a set: priority first, then the lowest stability, then a seeded rotation. */
function rankIdeas(list, learner, salt) {
  return [...list].sort((a, b) => (a.priority - b.priority)
    || ((learner.stability?.get(a.id) ?? 0) - (learner.stability?.get(b.id) ?? 0))
    || (hash(learner.seed, salt, a.id) - hash(learner.seed, salt, b.id)));
}
/** Interleave candidates: studied, not mastered first, lowest stability. */
function rankForRetrieval(list, learner, salt) {
  return [...list].sort((a, b) => (Number(learner.mastered?.has(a.id) ?? false) - Number(learner.mastered?.has(b.id) ?? false))
    || ((learner.stability?.get(a.id) ?? 0) - (learner.stability?.get(b.id) ?? 0))
    || (a.priority - b.priority)
    || (hash(learner.seed, salt, a.id) - hash(learner.seed, salt, b.id)));
}

/**
 * Picks one exercise per slot ({ idea, interleaved }), all distinct, meeting `needs` ({ code, predict, judge }:
 * minimum counts). Prefers unsolved extras of the same idea (transfer), avoids the item served last, and keeps
 * code to what the needs ask for (a set stays short). Slots with no servable item are dropped.
 */
function assign(index, slots, learner, needs, salt) {
  const studied = studiedCourses(index, learner);
  const score = (slot, info) => {
    let s = 0;
    if (!learner.solved.has(info.id)) s += 4;            // transfer: an item of the same idea they have not done
    if (learner.lastServed?.get(slot.idea.id) === info.id) s -= 8;
    if (info.ex.type === 'code') s -= 3;                  // code only where a need asks for it
    return s * 1e6 - (hash(learner.seed, salt, slot.idea.id, info.id) % 1e6);
  };
  const options = slots.map((slot) => candidatesOf(index, slot.idea, learner, studied).sort((a, b) => score(slot, b) - score(slot, a)));
  const used = new Set();
  const chosen = slots.map((slot, i) => {
    const info = options[i].find((o) => !used.has(o.id));
    if (info) used.add(info.id);
    return info ?? null;
  });
  const count = (fmt) => chosen.filter((info) => info && formatOf(info.ex) === fmt).length;
  for (const [fmt, min] of Object.entries(needs)) {
    let guard = 0;
    while (count(fmt) < min && guard++ < slots.length) {
      // A slot whose current item another need does not depend on, that can take an item of this format.
      const order = slots.map((slot, i) => i).sort((a, b) => (fmt === 'code' ? Number(slots[b].idea.kind === 'pattern') - Number(slots[a].idea.kind === 'pattern') : 0)
        || Number(slots[a].interleaved ?? false) - Number(slots[b].interleaved ?? false));
      let swapped = false;
      for (const i of order) {
        const current = chosen[i];
        const curFmt = current ? formatOf(current.ex) : null;
        if (curFmt === fmt) continue;
        if (curFmt && needs[curFmt] && count(curFmt) <= needs[curFmt]) continue;
        const next = options[i].find((o) => formatOf(o.ex) === fmt && !used.has(o.id));
        if (!next) continue;
        if (current) used.delete(current.id);
        used.add(next.id);
        chosen[i] = next;
        swapped = true;
        break;
      }
      if (!swapped) break;
    }
  }
  return slots.map((slot, i) => (chosen[i] ? { exerciseId: chosen[i].id, ideaId: slot.idea.id, mode: modeOf(chosen[i].ex), ...(slot.interleaved ? { interleaved: true } : {}) } : null))
    .filter(Boolean);
}

/** The formats a set is missing, e.g. ['prediction']; used by the tool and the validator's buildability warning. */
export function missingFormats(index, set) {
  const fmts = set.items.map((item) => formatOf(index.exercises.get(item.exerciseId)?.ex));
  const missing = [];
  if (set.kind === 'checkpoint') {
    if (!fmts.includes('code')) missing.push('code');
    if (!fmts.includes('predict')) missing.push('prediction');
    if (!fmts.includes('judge')) missing.push('judgement');
  } else if (set.kind === 'course-review') {
    if (fmts.filter((f) => f === 'code').length < 2) missing.push('2 code');
  }
  return missing;
}

const teachingLessons = (index, courseId, moduleId) => [...index.lessons.values()]
  .filter((info) => info.courseId === courseId && (moduleId === undefined || info.moduleId === moduleId) && info.kind === 'lesson');

/**
 * Module checkpoint: one item per idea, up to 4 (priority 1 first, then the lowest stability; a 5th when the module
 * has 5 or more priority-1 ideas), plus 1 item interleaved from an earlier module or a prerequisite course: 5 items
 * (6 at most). At least one blank-editor code item, one prediction (output, trace, spot) and one judgement (quiz,
 * review, branch); no flashcards and no written items. Modules with fewer ideas take a second item of their top ideas.
 * `available` is true once the module's teaching lessons are complete (the one-day delay is the session's rule).
 */
export function checkpointSet(index, courseId, moduleId, learner) {
  const mod = index.modules.get(`${courseId}/${moduleId}`);
  const title = `Checkpoint: ${mod?.module.title ?? moduleId}`;
  const base = { kind: 'checkpoint', courseId, moduleId, title };
  const ideas = index.byModule.get(`${courseId}/${moduleId}`) ?? [];
  if (!mod || !ideas.length) return { ...base, minutes: 0, available: false, reason: 'This module has no key ideas yet.', items: [] };
  const lessonsDone = teachingLessons(index, courseId, moduleId).every((info) => learner.completeLessons.has(info.path));
  const ranked = rankIdeas(ideas, learner, `cp:${moduleId}`);
  const own = ranked.filter((idea) => idea.priority === 1).length >= 5 ? SET_SIZE.checkpointMax - 1 : SET_SIZE.checkpoint - 1;
  const slots = ranked.slice(0, own).map((idea) => ({ idea }));
  for (let i = 0; slots.length < own && i < ranked.length * 2; i++) slots.push({ idea: ranked[i % ranked.length] });
  // Interleave: an idea from an earlier module of this course, or from a prerequisite course, that they studied.
  const prereqs = new Set(index.prerequisitesOf(courseId));
  const earlier = index.ideas.filter((idea) => isStudied(idea, learner)
    && ((idea.courseId === courseId && (index.modules.get(`${idea.courseId}/${idea.moduleId}`)?.index ?? Infinity) < mod.index) || prereqs.has(idea.courseId)));
  const studied = studiedCourses(index, learner);
  const pickInterleave = rankForRetrieval(earlier, learner, `cpi:${moduleId}`).find((idea) => candidatesOf(index, idea, learner, studied).length);
  if (pickInterleave) slots.push({ idea: pickInterleave, interleaved: true });
  else slots.push({ idea: ranked[slots.length % ranked.length] });
  let items = assign(index, slots, learner, { code: 1, predict: 1, judge: 1 }, `cp:${moduleId}`);
  // The interleaved item sits in the middle of the set.
  const inter = items.find((item) => item.interleaved);
  if (inter) { items = items.filter((item) => item !== inter); items.splice(Math.floor(items.length / 2), 0, inter); }
  const set = { ...base, minutes: setMinutes(index, items), available: lessonsDone && items.length >= 3, items };
  if (!lessonsDone) set.reason = "Finish the module's lessons first.";
  else if (items.length < 3) set.reason = 'Not enough review items for a checkpoint yet.';
  return set;
}

/**
 * Course review: one item per priority-1 idea (rotating when there are more than 7; topped up with priority-2 ideas
 * to at least 5), at least 2 blank-editor code items, 1 self-graded explain-back (the only written item in any
 * generated set) and 2 items interleaved from prerequisite courses: 8-10 items, about 20 minutes.
 * `available` once every teaching lesson of the course is complete (the 3-day and 7-day rules are the session's).
 */
export function courseReviewSet(index, courseId, learner) {
  const course = index.courseById.get(courseId);
  const base = { kind: 'course-review', courseId, title: `Course review: ${course?.title ?? courseId}` };
  const ideas = index.ideas.filter((idea) => idea.courseId === courseId);
  if (!course || !ideas.length) return { ...base, minutes: 0, available: false, reason: 'This course has no key ideas yet.', items: [] };
  const lessonsDone = teachingLessons(index, courseId).every((info) => learner.completeLessons.has(info.path));
  const ranked = rankIdeas(ideas, learner, `cr:${courseId}`);
  const p1 = ranked.filter((idea) => idea.priority === 1);
  const ownMax = SET_SIZE.reviewMax - 3;
  const ownMin = SET_SIZE.reviewMin - 3;
  const ownIdeas = p1.length >= ownMin ? p1.slice(0, ownMax) : [...p1, ...ranked.filter((idea) => idea.priority !== 1)].slice(0, ownMin);
  const slots = ownIdeas.map((idea) => ({ idea }));
  for (let i = 0; slots.length < ownMin && i < ranked.length * 2; i++) slots.push({ idea: ranked[i % ranked.length] });
  const studied = studiedCourses(index, learner);
  // The explain-back: a written item of one of the chosen ideas (priority 1 first), else of any course idea.
  const writtenFrom = [...ownIdeas, ...ranked.filter((idea) => !ownIdeas.includes(idea))];
  let written = null;
  for (const idea of writtenFrom) {
    const options = candidatesOf(index, idea, learner, studied, { written: true });
    if (options.length) {
      const info = [...options].sort((a, b) => hash(learner.seed, 'crw', a.id) - hash(learner.seed, 'crw', b.id))[0];
      written = { exerciseId: info.id, ideaId: idea.id, mode: 'self-check' };
      break;
    }
  }
  if (!written) slots.push({ idea: ranked[slots.length % ranked.length] });
  const prereqs = new Set(index.prerequisitesOf(courseId));
  const fromPrereqs = rankForRetrieval(index.ideas.filter((idea) => prereqs.has(idea.courseId) && isStudied(idea, learner)), learner, `cri:${courseId}`)
    .filter((idea) => candidatesOf(index, idea, learner, studied).length).slice(0, 2);
  for (const idea of fromPrereqs) slots.push({ idea, interleaved: true });
  for (let i = fromPrereqs.length; i < 2; i++) slots.push({ idea: ranked[(slots.length + i) % ranked.length] });
  const items = assign(index, slots, learner, { code: 2 }, `cr:${courseId}`).slice(0, SET_SIZE.reviewMax - (written ? 1 : 0));
  if (written) items.splice(Math.min(items.length, 4), 0, written);
  const set = { ...base, minutes: setMinutes(index, items), available: lessonsDone && items.length >= 5, items };
  if (!lessonsDone) set.reason = "Finish the course's lessons first.";
  else if (items.length < 5) set.reason = 'Not enough review items for a course review yet.';
  return set;
}

function courseRangeLabel(index, courseIds) {
  const orders = [...new Set(courseIds)].map((id) => index.courseById.get(id)?.order).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!orders.length) return 'earlier courses';
  if (orders.length === 1) return `course ${orders[0]}`;
  const contiguous = orders.every((n, i) => i === 0 || n === orders[i - 1] + 1);
  return contiguous ? `courses ${orders[0]}–${orders[orders.length - 1]}` : `courses ${orders.join(', ')}`;
}

/**
 * Warm-up ("Retrieve from course N"): up to 4 items from ideas whose `laterCourses` name this course or that a
 * prerequisite course owns, picking studied ideas that are not mastered, lowest stability first. Skipped
 * (available: false) when every source idea is mastered, with the "You're set" reason; the authored warmup-bridge
 * lessons stay the fallback for learners with no history.
 */
export function warmupSet(index, courseId, learner) {
  const course = index.courseById.get(courseId);
  const prereqs = new Set((course?.prerequisites ?? []).filter((id) => id !== courseId));
  const names = (entry) => typeof entry === 'string' && !entry.includes(':') && entry.split('/')[0] === courseId;
  const sources = index.ideas.filter((idea) => idea.courseId !== courseId && (prereqs.has(idea.courseId) || (idea.laterCourses ?? []).some(names)));
  const label = courseRangeLabel(index, sources.map((idea) => idea.courseId));
  const base = { kind: 'warmup', courseId, title: `Retrieve from ${label}` };
  if (!sources.length) return { ...base, minutes: 0, available: false, reason: 'No earlier key ideas feed this course.', items: [] };
  const mastered = sources.filter((idea) => learner.mastered?.has(idea.id));
  if (mastered.length === sources.length) return { ...base, minutes: 0, available: false, reason: `You're set: ${mastered.length}/${sources.length} ideas from ${label} are mastered.`, items: [] };
  const studied = studiedCourses(index, learner);
  const ranked = rankForRetrieval(sources.filter((idea) => isStudied(idea, learner) && !learner.mastered?.has(idea.id)), learner, `wu:${courseId}`)
    .filter((idea) => candidatesOf(index, idea, learner, studied).length);
  const slots = ranked.slice(0, SET_SIZE.warmupMax).map((idea) => ({ idea, interleaved: false }));
  const items = assign(index, slots, learner, {}, `wu:${courseId}`).map(({ interleaved: _i, ...item }) => item);
  const pickedLabel = courseRangeLabel(index, items.map((item) => index.get(item.ideaId)?.courseId));
  const set = { ...base, title: items.length ? `Retrieve from ${pickedLabel}` : base.title, minutes: setMinutes(index, items), available: items.length > 0, items };
  if (!items.length) set.reason = 'Nothing studied to retrieve yet; the warm-up lesson covers it.';
  return set;
}

// ---- States (spec 4.6) ----

/**
 * facts: { hasItem (the idea item exists), verified (an unassisted pass of a mapped item; code for pattern ideas),
 *          maxClearedIntervalDays (longest interval at which an idea review was cleared), lastAgain (last review
 *          was Again), overdueDays, intervalDays }
 */
export function ideaStateOf(facts = {}) {
  const { hasItem = false, verified = false, maxClearedIntervalDays = 0, lastAgain = false, overdueDays = 0, intervalDays = 0 } = facts;
  if (!hasItem && !verified) return 'new';
  if (hasItem && (lastAgain || (intervalDays > 0 && overdueDays > SLIPPING_OVERDUE_FACTOR * intervalDays))) return 'slipping';
  if (verified && maxClearedIntervalDays >= MASTERED_INTERVAL_DAYS) return 'mastered';
  if (verified) return 'verified';
  return 'learning';
}

/** Does an unassisted pass of this exercise verify the idea? Pattern ideas need a code item. */
export function verifies(idea, exercise, { assisted = false } = {}) {
  if (assisted || !idea || !exercise) return false;
  if (exercise.type === 'written' || exercise.type === 'flashcard') return false;
  return idea.kind !== 'pattern' || exercise.type === 'code';
}

/** A pass in a different context from the one that taught the idea: a later course's item, a project check or a mock. */
export function isTransfer(index, ideaId, site) {
  const idea = index.get(ideaId);
  if (!idea || !site) return false;
  if (typeof site === 'string') {
    if (site.startsWith('project:') || site.startsWith('mock:')) return true;
    const info = index.exercises.get(site);
    return Boolean(info && info.courseId !== idea.courseId);
  }
  return site.kind === 'project' || site.kind === 'mock' || (site.kind === 'exercise' && index.exercises.get(site.ref)?.courseId !== idea.courseId);
}

/** Due order of an idea item: overdue ratio × priority weight. */
export const dueWeight = (priority, overdueRatio) => overdueRatio * (WEIGHT[priority] ?? 1);

// ---- Validator (spec 4.10) ----

function sigRegex(sig) {
  try { return new RegExp(sig, 'i'); } catch { return null; }
}

/**
 * Errors and warnings for the ideas in `index` (all files, or only `courseId`'s file) and for the `retrieves`
 * fields of that course's exercises. `foreignIds`: ids and aliases that exist outside the index (seeds of courses
 * that have no live file yet); references to them resolve, and their course prefix counts as a known (planned) course.
 */
export function ideaErrors(index, courses = index.courses, { courseId, foreignIds = new Set() } = {}) {
  const errors = [];
  const warnings = [];
  const courseById = new Map((courses ?? []).map((c) => [c.id, c]));
  const inScope = (cid) => !courseId || cid === courseId;
  const foreignCourses = new Set([...foreignIds].map(courseOfId));
  const knownId = (id) => Boolean(index.resolve(id)) || foreignIds.has(id);
  const orderOfIdea = (id) => {
    const rec = index.get(id);
    if (rec) return { order: rec.order, seq: rec.seq, courseId: rec.courseId };
    const cid = courseOfId(id);
    return { order: courseById.get(cid)?.order ?? null, seq: null, courseId: cid };
  };

  // Files: schema, location, unknown references.
  for (const file of index.files) {
    if (!inScope(file?.course)) continue;
    const where = `key-ideas/${file?.course}`;
    if (!file || typeof file.course !== 'string' || typeof file.modules !== 'object' || file.modules === null || Array.isArray(file.modules)) {
      errors.push(`${where}: a key ideas file is { course, modules: { <moduleId>: KeyIdea[] } }`);
      continue;
    }
    const course = courseById.get(file.course);
    if (!course) errors.push(`${where}: unknown course ${file.course}`);
    for (const [moduleId, list] of Object.entries(file.modules)) {
      const mod = index.modules.get(`${file.course}/${moduleId}`);
      if (course && !mod) errors.push(`${where}: unknown module ${moduleId}`);
      else if (mod && !mod.teaching) errors.push(`${where}/${moduleId}: module has no teaching lessons (drill or enrichment only); key ideas belong to teaching modules`);
      if (!Array.isArray(list)) { errors.push(`${where}/${moduleId}: must be an array of key ideas`); continue; }
      if (list.length < MODULE_IDEAS.min || list.length > MODULE_IDEAS.max) errors.push(`${where}/${moduleId}: ${list.length} key ideas; a module has ${MODULE_IDEAS.min}-${MODULE_IDEAS.max}`);
      for (const idea of list) {
        const id = idea?.id;
        const at = typeof id === 'string' ? id : `${where}/${moduleId}/?`;
        if (!idea || typeof idea !== 'object') { errors.push(`${at}: not an object`); continue; }
        for (const key of Object.keys(idea)) if (!IDEA_FIELDS.includes(key)) errors.push(`${at}: unknown field ${key}`);
        if (typeof id !== 'string' || !IDEA_ID.test(id)) errors.push(`${at}: id must be course/module/slug`);
        else if (!id.startsWith(`${file.course}/${moduleId}/`)) errors.push(`${at}: id prefix does not match its place (${file.course}/${moduleId}/…)`);
        if (typeof idea.idea !== 'string' || !idea.idea.trim()) errors.push(`${at}: idea must be a nonempty sentence`);
        else if (idea.idea.length > IDEA_MAX_CHARS) warnings.push(`${at}: idea is ${idea.idea.length} characters (keep it under ${IDEA_MAX_CHARS})`);
        if (typeof idea.why !== 'string' || !idea.why.trim()) errors.push(`${at}: why must be a nonempty line`);
        if (![1, 2, 3].includes(idea.priority)) errors.push(`${at}: priority must be 1, 2 or 3`);
        if (!IDEA_KINDS.includes(idea.kind)) errors.push(`${at}: kind must be ${IDEA_KINDS.join(', ')}`);
        for (const key of ['lessons', 'exercises', 'laterCourses']) {
          if (!Array.isArray(idea[key]) || idea[key].some((x) => typeof x !== 'string')) errors.push(`${at}: ${key} must be an array of strings`);
          else if (new Set(idea[key]).size !== idea[key].length) errors.push(`${at}: ${key} has duplicates`);
        }
        if (idea.aliases !== undefined && (!Array.isArray(idea.aliases) || idea.aliases.some((x) => typeof x !== 'string' || !IDEA_ID.test(x)))) errors.push(`${at}: aliases must be idea ids`);
        for (const key of ['senior', 'sig', 'retrieves']) if (idea[key] !== undefined && (typeof idea[key] !== 'string' || !idea[key].trim())) errors.push(`${at}: ${key} must be a nonempty string`);
        if (typeof idea.sig === 'string' && !sigRegex(idea.sig)) errors.push(`${at}: sig is not a valid regex`);
        const lessons = Array.isArray(idea.lessons) ? idea.lessons : [];
        if (!lessons.length) errors.push(`${at}: needs at least one owner lesson`);
        for (const lp of lessons) {
          const info = index.lessons.get(lp);
          if (!info) errors.push(`${at}: unknown lesson ${lp}`);
          else if (info.courseId !== file.course) errors.push(`${at}: owner lesson ${lp} is in another course (owner lessons belong to the idea's course)`);
        }
        const exercises = Array.isArray(idea.exercises) ? idea.exercises : [];
        for (const exId of exercises) if (!index.exercises.has(exId)) errors.push(`${at}: unknown exercise ${exId}`);
        for (const entry of Array.isArray(idea.laterCourses) ? idea.laterCourses : []) {
          const problem = laterCourseProblem(index, entry, courseById, foreignCourses);
          if (problem?.error) errors.push(`${at}: laterCourses ${entry}: ${problem.error}`);
          else if (problem?.warning) warnings.push(`${at}: laterCourses ${entry}: ${problem.warning}`);
        }
        if (typeof idea.retrieves === 'string') {
          if (!knownId(idea.retrieves)) errors.push(`${at}: retrieves ${idea.retrieves}, which is not a key idea`);
          else {
            const target = orderOfIdea(index.resolve(idea.retrieves) ?? idea.retrieves);
            const self = orderOfIdea(id);
            if (target.order !== null && self.order !== null && (target.order > self.order || (target.courseId === self.courseId && (target.seq ?? -1) >= (self.seq ?? Infinity))))
              errors.push(`${at}: retrieves ${idea.retrieves}, which is not earlier in the path`);
          }
        }
      }
    }
    // Every teaching module of the course needs its ideas (one checkpoint per module).
    if (course) for (const mod of index.modules.values())
      if (mod.courseId === file.course && mod.teaching && !Object.hasOwn(file.modules, mod.moduleId)) errors.push(`${where}/${mod.moduleId}: teaching module has no key ideas (needs ${MODULE_IDEAS.min}-${MODULE_IDEAS.max})`);
  }
  for (const id of index.duplicates) if (inScope(courseOfId(id))) errors.push(`${id}: duplicate key idea id`);
  for (const { alias, owner } of index.aliasClashes) if (inScope(courseOfId(owner))) errors.push(`${owner}: alias ${alias} is already an id or another idea's alias`);
  for (const rec of index.ideas) if (inScope(rec.courseId)) for (const alias of rec.aliases ?? []) if (foreignIds.has(alias)) warnings.push(`${rec.id}: alias ${alias} is also in another course's seed (fine while that course is being folded in)`);

  // Per idea: core coverage, servable items, retrieval sites.
  const mappedTo = new Map();
  for (const idea of index.ideas) {
    if (!inScope(idea.courseId)) continue;
    const pool = index.poolOf(idea.id).map((exId) => index.exercises.get(exId));
    const own = pool.filter((info) => (idea.lessons ?? []).includes(info.lesson));
    const core = own.filter((info) => info.ex.tier === 'core');
    if (idea.priority === 1 && !core.length) errors.push(`${idea.id}: priority-1 idea has no core item in its owner lesson`);
    else if (idea.priority === 1 && idea.kind === 'pattern' && !core.some((info) => info.ex.type === 'code')) errors.push(`${idea.id}: priority-1 pattern idea has no core code item in its owner lesson`);
    else if (idea.priority === 2 && !core.length) warnings.push(`${idea.id}: priority-2 idea has no core item in its owner lesson`);
    const firstId = (idea.exercises ?? [])[0];
    if (firstId && index.exercises.get(firstId) && index.exercises.get(firstId).ex.tier !== 'core') warnings.push(`${idea.id}: exercises[0] (${firstId}) is not core; list a core item first`);
    if (pool.length && pool.every((info) => info.ex.type === 'written')) warnings.push(`${idea.id}: every item is written; it can only be reviewed as a self-check card`);
    const servableCount = pool.filter((info) => !['written', 'flashcard'].includes(info.ex.type)).length;
    if (servableCount < 2) warnings.push(`${idea.id}: ${servableCount} servable non-written item(s); give it at least 2 so reviews can vary`);
    if (idea.priority === 1 && !index.sitesOf(idea.id).length) warnings.push(`${idea.id}: priority-1 idea has no later retrieval site (a retrieve() item, a project step or a mock case)`);
    for (const exId of idea.exercises ?? []) mappedTo.set(exId, (mappedTo.get(exId) ?? 0) + 1);
  }
  for (const [exId, n] of mappedTo) if (n > 3) warnings.push(`${exId}: mapped to ${n} key ideas (at most 3)`);

  // Per module: enough items for a checkpoint, and a checkpoint that actually builds.
  for (const [key, list] of index.byModule) {
    const [cid, moduleId] = key.split('/');
    if (!inScope(cid) || !index.modules.get(key)) continue;
    const distinct = new Set(list.flatMap((idea) => index.poolOf(idea.id)).filter((exId) => !['written', 'flashcard'].includes(index.exercises.get(exId)?.ex.type)));
    if (distinct.size < 4) { errors.push(`${key}: ${distinct.size} distinct servable non-written items; a checkpoint needs at least 4`); continue; }
    const set = checkpointSet(index, cid, moduleId, learnerUpTo(index, cid, moduleId));
    const missing = missingFormats(index, set);
    if (set.items.length < SET_SIZE.checkpoint || missing.length)
      warnings.push(`${key}: the checkpoint builds ${set.items.length} item(s)${missing.length ? `, missing ${missing.join(', ')}` : ''} (wants ${SET_SIZE.checkpoint}: code, prediction, judgement)`);
  }
  if (courseId && index.ideas.some((idea) => idea.courseId === courseId)) {
    const review = courseReviewSet(index, courseId, learnerUpTo(index, courseId, '*'));
    const missing = missingFormats(index, review);
    if (review.items.length < SET_SIZE.reviewMin || missing.length)
      warnings.push(`${courseId}: the course review builds ${review.items.length} item(s)${missing.length ? `, missing ${missing.join(', ')}` : ''} (wants ${SET_SIZE.reviewMin}-${SET_SIZE.reviewMax})`);
  }

  // Exercises' `retrieves` (checked for the course in scope whether or not it has an ideas file).
  for (const info of index.exercises.values()) {
    if (!inScope(info.courseId) || info.ex.retrieves === undefined) continue;
    const ref = info.ex.retrieves;
    if (typeof ref !== 'string' || !knownId(ref)) { errors.push(`${info.id}: retrieves ${ref}, which is not a key idea`); continue; }
    const target = orderOfIdea(index.resolve(ref) ?? ref);
    const rec = index.get(ref);
    if (rec && (rec.lessons ?? []).includes(info.lesson)) errors.push(`${info.id}: retrieves ${ref} inside its own owner lesson (teach it there; retrieve it later)`);
    else if (target.order !== null && (target.order > info.order || (target.courseId === info.courseId && target.seq !== null && target.seq > info.seq)))
      errors.push(`${info.id}: retrieves ${ref}, which is taught later in the path`);
  }

  // Warm-up bridges (of courses with an ideas file): their items should retrieve prerequisite-course ideas.
  const withFile = new Set(index.files.map((f) => f?.course));
  for (const info of index.exercises.values()) {
    if (!inScope(info.courseId) || info.kind !== 'warmup' || !withFile.has(info.courseId)) continue;
    const prereqs = new Set(index.prerequisitesOf(info.courseId));
    const earlier = (cid) => prereqs.size ? prereqs.has(cid) : (courseById.get(cid)?.order ?? Infinity) < info.order;
    const mapped = (index.byExercise.get(info.id) ?? []).some((idea) => earlier(idea.courseId))
      || (typeof info.ex.retrieves === 'string' && earlier(courseOfId(index.resolve(info.ex.retrieves) ?? info.ex.retrieves)));
    if (!mapped) warnings.push(`${info.id}: warm-up item is not mapped to a prerequisite course's key idea (wrap it in retrieve('<ideaId>', …))`);
  }

  // Re-teach detector: a later course's lesson whose title or goal matches an idea's sig, with no item retrieving it.
  for (const idea of index.ideas) {
    const re = typeof idea.sig === 'string' ? sigRegex(idea.sig) : null;
    if (!re) continue;
    for (const info of index.lessons.values()) {
      if (info.kind !== 'lesson' || info.order <= idea.order || info.courseId === idea.courseId) continue;
      if (!inScope(idea.courseId) && !inScope(info.courseId)) continue;
      if (courseById.get(info.courseId)?.archived) continue;
      if (!re.test(`${info.lesson.title ?? ''}\n${info.lesson.goal ?? ''}`)) continue;
      const retrieved = (info.lesson.exercises ?? []).some((ex) => typeof ex.retrieves === 'string' && index.resolve(ex.retrieves) === idea.id);
      if (!retrieved) warnings.push(`${info.path}: re-teaches ${idea.id} (title or goal matches its sig) with no retrieve('${idea.id}', …) item`);
    }
  }
  return { errors, warnings };
}

/** Problems with one `laterCourses` entry: { error } | { warning } | null. */
function laterCourseProblem(index, entry, courseById, foreignCourses) {
  if (entry.startsWith('project:')) {
    const [projectId, stepId] = entry.slice(8).split('/');
    if (!projectId) return { error: 'project:<id>/<step>' };
    if (!index.projectsKnown) return null;
    const project = index.projectsKnown.get(projectId);
    if (!project) return { error: `unknown project ${projectId}` };
    if (stepId && stepId !== '*' && !project.has(stepId)) return { error: `unknown step ${stepId} of ${projectId}` };
    return null;
  }
  if (entry.startsWith('mock:')) {
    const caseId = entry.slice(5);
    if (!index.mocksKnown || caseId === '*') return null;
    return index.mocksKnown.has(caseId) ? null : { error: `unknown mock case ${caseId}` };
  }
  if (entry.startsWith('new:')) return { warning: 'a planned course; point it at the course id once it exists' };
  const [cid, moduleId, lessonId] = entry.split('/');
  const course = courseById.get(cid);
  if (!course) return foreignCourses.has(cid) ? { warning: 'course not built yet' } : { error: `unknown course ${cid}` };
  if (moduleId && !index.modules.has(`${cid}/${moduleId}`)) return { error: `unknown module ${cid}/${moduleId}` };
  if (lessonId && !index.lessons.has(`${cid}/${moduleId}/${lessonId}`)) return { error: `unknown lesson ${entry}` };
  if (course.archived) return { warning: 'points at an archived course' };
  return null;
}

/**
 * Registers the known projects and mock cases on an index, so `laterCourses` entries `project:` and `mock:` are
 * checked (indexIdeas does this when `sites` are given; call it when you have the lists but no site data).
 */
export function knowTargets(index, sites = {}) {
  if (sites.projects) index.projectsKnown = new Map(sites.projects.map((p) => [p.id, new Set((p.steps ?? []).map((s) => s.id))]));
  if (sites.mocks) index.mocksKnown = new Set(sites.mocks.map((m) => m.id));
  return index;
}
