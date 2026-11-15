import fs from 'node:fs';
import path from 'node:path';
import type { Course, Exercise, Lesson, LessonLocation, PublicExercise, SearchResult } from '../shared/types.ts';
// @ts-ignore - plain JS module shared with tooling
import { checkpointKey, optionOrder, publicPieces, publicRight, publicView } from './interactive-core.mjs';
// @ts-ignore - plain JS module shared with tooling
import { TYPECHECK_ROW } from './grade-core.mjs';

const BUILD_DIR = path.resolve(process.env.BOOTFORGE_CONTENT ?? 'content/build');

/** content/retired.json (next to the build dir): exercise ids taken out of circulation. */
const RETIRED_FILE = path.resolve(process.env.BOOTFORGE_RETIRED ?? path.join(BUILD_DIR, '..', 'retired.json'));

let courses: Course[] = [];
const exerciseIndex = new Map<string, Exercise>();
let retired = new Set<string>();

/**
 * Read the retired list: a JSON array of exercise ids, or of `{ id, reason }` objects.
 * A missing file means nothing is retired; a malformed one is reported and ignored.
 */
export function readRetired(file = RETIRED_FILE): Set<string> {
  if (!fs.existsSync(file)) return new Set();
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
    if (!Array.isArray(data)) throw new Error('expected an array');
    return new Set(data.map((item) => (typeof item === 'string' ? item : (item as { id?: unknown })?.id)).filter((id): id is string => typeof id === 'string' && id.length > 0));
  } catch (err) {
    console.warn(`[content] ignoring ${file}: ${String((err as Error)?.message ?? err)}`);
    return new Set();
  }
}

export function loadContent(): void {
  courses = [];
  exerciseIndex.clear();
  retired = readRetired();
  if (!fs.existsSync(BUILD_DIR)) {
    console.warn(`[content] build dir missing: ${BUILD_DIR} — run "npm run build:content"`);
    return;
  }
  const files = fs.readdirSync(BUILD_DIR).filter((f) => f.endsWith('.json')).sort();
  let hidden = 0;
  for (const f of files) {
    const course = JSON.parse(fs.readFileSync(path.join(BUILD_DIR, f), 'utf8')) as Course;
    courses.push(course);
    // Every exercise stays resolvable by id (old progress, history and reviews point at it), but a
    // retired one leaves its lesson, so practice pools, search, counts and completion never see it.
    // A lesson (or module) left with no exercises goes too.
    for (const m of course.modules) {
      for (const l of m.lessons) {
        for (const ex of l.exercises) exerciseIndex.set(ex.id, ex);
        if (retired.size) {
          const before = l.exercises.length;
          l.exercises = l.exercises.filter((ex) => !retired.has(ex.id));
          hidden += before - l.exercises.length;
        }
      }
      if (retired.size) m.lessons = m.lessons.filter((l) => l.exercises.length > 0);
    }
    if (retired.size) course.modules = course.modules.filter((m) => m.lessons.length > 0);
  }
  courses.sort((a, b) => a.order - b.order);
  const overlay = readConceptOverlay();
  overlayMerges = overlay.merge;
  overlayStats = applyConceptOverlay(overlay, exerciseIndex);
  if (overlayStats.unknown.length) console.warn(`[content] concept overlay names ${overlayStats.unknown.length} unknown exercise id(s), e.g. ${overlayStats.unknown.slice(0, 3).join(', ')}`);
  console.log(`[content] loaded ${courses.length} courses, ${exerciseIndex.size - hidden} exercises${hidden ? ` (${hidden} retired)` : ''}`);
}

// ---- Concept overlay (content/concept-overlay.json, wave 16) ----
// Lets concept ids (key ideas) gain carriers without editing course specs:
//   { "add": { "<exercise id>": ["concept", ...] }, "remove": { "<exercise id>": ["concept"] }, "merge": { "<old id>": "<new id>" } }
// Applied to exercise.skills at load, after the build is read: merge renames ids everywhere, then remove, then add.
// skills[0] (the module skill) is never touched. A missing file is an empty overlay; a malformed one is reported and ignored.
const OVERLAY_FILE = path.resolve(process.env.BOOTFORGE_OVERLAY ?? path.join(BUILD_DIR, '..', 'concept-overlay.json'));

export interface ConceptOverlay { add: Record<string, string[]>; remove: Record<string, string[]>; merge: Record<string, string> }
export interface OverlayStats { added: number; removed: number; merged: number; unknown: string[] }
let overlayStats: OverlayStats = { added: 0, removed: 0, merged: 0, unknown: [] };
let overlayMerges: Record<string, string> = {};
/** The overlay's `merge` map (old concept id -> new id), so stored reviews keyed by an old id can move. */
export function conceptMerges(): Record<string, string> {
  return overlayMerges;
}

export function readConceptOverlay(file = OVERLAY_FILE): ConceptOverlay {
  const empty: ConceptOverlay = { add: {}, remove: {}, merge: {} };
  if (!fs.existsSync(file)) return empty;
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<ConceptOverlay>;
    const lists = (value: unknown) => Object.fromEntries(Object.entries(value && typeof value === 'object' ? value : {})
      .map(([id, ids]) => [id, (Array.isArray(ids) ? ids : []).filter((x): x is string => typeof x === 'string' && x.length > 0)]));
    const merge = Object.fromEntries(Object.entries(data.merge && typeof data.merge === 'object' ? data.merge : {}).filter(([, to]) => typeof to === 'string' && to.length > 0)) as Record<string, string>;
    return { add: lists(data.add), remove: lists(data.remove), merge };
  } catch (err) {
    console.warn(`[content] ignoring ${file}: ${String((err as Error)?.message ?? err)}`);
    return empty;
  }
}

/** Applies an overlay to the exercises in `index` (mutating their `skills`). Pure apart from that; returns what changed. */
export function applyConceptOverlay(overlay: ConceptOverlay, index: Map<string, Exercise>): OverlayStats {
  const stats: OverlayStats = { added: 0, removed: 0, merged: 0, unknown: [] };
  const merges = Object.keys(overlay.merge).length;
  for (const id of new Set([...Object.keys(overlay.add), ...Object.keys(overlay.remove)])) if (!index.has(id)) stats.unknown.push(id);
  for (const ex of index.values()) {
    const add = overlay.add[ex.id], remove = overlay.remove[ex.id];
    if (!merges && !add && !remove) continue;
    const skills = ex.skills ?? [];
    const head = skills.slice(0, 1), rest = skills.slice(1);
    const drop = new Set(remove ?? []);
    const next: string[] = [];
    for (const id of rest) {
      const renamed = overlay.merge[id] ?? id;
      if (renamed !== id) stats.merged++;
      if (drop.has(renamed) || drop.has(id)) { stats.removed++; continue; }
      if (!next.includes(renamed) && renamed !== head[0]) next.push(renamed);
    }
    for (const id of add ?? []) if (!next.includes(id) && id !== head[0] && !drop.has(id)) { next.push(id); stats.added++; }
    ex.skills = [...head, ...next];
  }
  return stats;
}

/** What the concept overlay changed at the last load (unknown = exercise ids it names that do not exist). */
export function conceptOverlayStats(): OverlayStats {
  return overlayStats;
}

/** True for an exercise listed in content/retired.json: resolvable by id, but no longer offered anywhere. */
export function isRetired(id: string): boolean {
  return retired.has(id);
}

/** The retired ids that exist in the loaded content. */
export function retiredIds(): string[] {
  return [...retired].filter((id) => exerciseIndex.has(id));
}

export function getCourses(): Course[] {
  return courses;
}

export function getCourse(id: string): Course | undefined {
  return courses.find((c) => c.id === id);
}

export function getLesson(
  courseId: string,
  moduleId: string,
  lessonId: string
): { lesson: Lesson; courseTitle: string; moduleTitle: string } | undefined {
  const course = getCourse(courseId);
  const mod = course?.modules.find((m) => m.id === moduleId);
  const lesson = mod?.lessons.find((l) => l.id === lessonId);
  if (!course || !mod || !lesson) return undefined;
  return { lesson, courseTitle: course.title, moduleTitle: mod.title };
}

export function getExercise(id: string): Exercise | undefined {
  return exerciseIndex.get(id);
}

/** Active (not retired) exercises. */
export function exerciseCount(): number {
  return exerciseIndex.size - retiredIds().length;
}

/** Strip answers for the client. */
export function toPublic(ex: Exercise): PublicExercise {
  // B-5: hint texts never ride in a lesson/practice payload (reading them there skipped the assisted mark).
  // The client gets the count; POST /api/hint records each hint and returns its text.
  const view: PublicExercise & { back?: string } = { ...publicBody(ex), hints: [], hintCount: ex.hints?.length ?? 0 } as PublicExercise & { hintCount: number };
  // B-6: a typed-recall card's back is its answer key; it arrives with the grade response (`back`), after the learner commits.
  if (ex.type === 'flashcard' && ex.accept?.length) {
    const { back: _back, ...rest } = view;
    return rest as unknown as PublicExercise;
  }
  return view;
}

function publicBody(ex: Exercise): PublicExercise {
  // Flashcards and the newer formats (estimate, diagram, interview, calibrate, review) strip their own answer keys.
  const view = publicView(ex) as PublicExercise | undefined;
  if (view) return view;
  if (ex.type === 'code') {
    // Test names only: hidden cases are named by label ("hidden case 3 (edge: empty input)"), never by value.
    // TypeScript submissions are also type-checked (server/grade-core.mjs), which is listed as the first check.
    const { solution: _s, explanation: _e, tests, ...rest } = ex;
    return { ...rest, testNames: [...(ex.language === 'ts' ? [TYPECHECK_ROW] : []), ...tests.map((t) => t.name)] };
  }
  if (ex.type === 'quiz') {
    const { answerIndex: _a, explanation: _e, options, ...rest } = ex;
    return { ...rest, options: (optionOrder(ex.id, options.length) as number[]).map((i) => options[i]) };
  }
  if (ex.type === 'written') {
    const { solution: _s, explanation: _e, ...rest } = ex;
    return rest;
  }
  if (ex.type === 'output') {
    const { expected: _e, explanation: _explanation, ...rest } = ex;
    return rest;
  }
  if (ex.type === 'parsons') {
    const { lines, distractors: _d, explanation: _e, ...rest } = ex;
    return { ...rest, pieces: publicPieces(ex), lineCount: lines.length };
  }
  if (ex.type === 'fill') {
    const { blanks, explanation: _e, ...rest } = ex;
    return { ...rest, blankCount: blanks.length };
  }
  if (ex.type === 'spot') {
    const { bugLines, explanation: _e, ...rest } = ex;
    return { ...rest, bugCount: bugLines.length };
  }
  if (ex.type === 'match') {
    const { pairs, explanation: _e, ...rest } = ex;
    return { ...rest, left: pairs.map((p) => p.left), right: publicRight(ex) };
  }
  if (ex.type === 'steps') {
    const { steps, explanation: _e, ...rest } = ex;
    return { ...rest, steps: steps.map(({ answerIndex: _a, ...step }, i) => step.options
      ? { ...step, options: (optionOrder(checkpointKey(ex.id, i), step.options.length) as number[]).map((j) => step.options![j]) } : step) };
  }
  const { explanation: _e, ...rest } = ex;
  return rest;
}

export function lessonLocation(courseId: string, moduleId: string, lessonId: string, exerciseId?: string): LessonLocation | null {
  const found = getLesson(courseId, moduleId, lessonId);
  if (!found || (exerciseId && !found.lesson.exercises.some((ex) => ex.id === exerciseId))) return null;
  return {
    courseId, moduleId, lessonId, ...(exerciseId ? { exerciseId } : {}),
    title: found.lesson.title, courseTitle: found.courseTitle,
    url: `/lesson/${encodeURIComponent(courseId)}/${encodeURIComponent(moduleId)}/${encodeURIComponent(lessonId)}${exerciseId ? `?exercise=${encodeURIComponent(exerciseId)}` : ''}`,
  };
}

export function allLessonLocations(): LessonLocation[] {
  return courses.flatMap((course) => course.modules.flatMap((mod) => mod.lessons.map((lesson) =>
    lessonLocation(course.id, mod.id, lesson.id)!
  )));
}

export function exerciseLocation(exerciseId: string): LessonLocation | null {
  for (const course of courses) for (const mod of course.modules) for (const lesson of mod.lessons) {
    if (lesson.exercises.some((exercise) => exercise.id === exerciseId)) {
      return lessonLocation(course.id, mod.id, lesson.id, exerciseId);
    }
  }
  return null;
}

export function lessonNeighbors(courseId: string, moduleId: string, lessonId: string) {
  const locations = allLessonLocations();
  const index = locations.findIndex((location) => location.courseId === courseId && location.moduleId === moduleId && location.lessonId === lessonId);
  return { previousLesson: index > 0 ? locations[index - 1] : null, nextLesson: index >= 0 ? locations[index + 1] ?? null : null };
}

export function searchContent(query: string): SearchResult[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const matches = (value: string) => terms.every((term) => value.toLowerCase().includes(term));
  // Visualization fences (one line of JSON each) are not searchable prose.
  const plain = (value: string) => value.replace(/~~~viz\n[^\n]*\n~~~/g, ' ');
  const excerpt = (value: string) => plain(value).replace(/[`#*_>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 180);
  const results: (SearchResult & { score: number })[] = [];
  for (const course of courses) for (const mod of course.modules) for (const lesson of mod.lessons) {
    const context = `${course.title} ${mod.title}`;
    if (matches(`${context} ${lesson.title} ${plain(lesson.explanation)}`)) results.push({
      title: lesson.title, excerpt: excerpt(lesson.explanation), courseTitle: course.title,
      url: lessonLocation(course.id, mod.id, lesson.id)!.url, kind: 'lesson', score: matches(lesson.title) ? 3 : 1,
    });
    for (const ex of lesson.exercises) {
      if (matches(`${context} ${lesson.title} ${ex.title} ${plain(ex.prompt)}${(ex.skills ?? []).join(' ')} ${ex.format ?? ''}`)) results.push({
        title: ex.title, excerpt: excerpt(ex.prompt), courseTitle: course.title,
        url: lessonLocation(course.id, mod.id, lesson.id, ex.id)!.url, kind: 'exercise', score: matches(ex.title) ? 4 : 0,
      });
    }
  }
  return results.sort((a, b) => b.score - a.score).slice(0, 60).map(({ score: _score, ...result }) => result);
}
