import fs from 'node:fs';
import path from 'node:path';
import type { Course, Exercise, Lesson, LessonLocation, PublicExercise, SearchResult } from '../shared/types.ts';
import { writtenMinChars } from '../shared/written.ts';
// @ts-ignore - plain JS module shared with tooling
import { checkpointKey, optionOrder, publicInteractive, publicPieces, publicRight } from './interactive-core.mjs';
// @ts-ignore - plain JS module shared with tooling
import { TYPECHECK_RESULT, typeTestLabels } from './grade-core.mjs';
// @ts-ignore - plain JS module shared with tooling
import { assignTiers } from './tiers-core.mjs';
// @ts-ignore - plain JS module shared with tooling
import { deriveTitles } from './titles-core.mjs';
// @ts-ignore - plain JS module shared with tooling
import { indexIdeas } from './ideas-core.mjs';
import type { IdeaIndex } from './ideas.ts';
import type { KeyIdeaFile } from '../shared/types.ts';

const BUILD_DIR = path.resolve(process.env.BOOTFORGE_CONTENT ?? 'content/build');

const META_FILE = path.resolve(process.env.BOOTFORGE_META ?? 'content/course-meta.json');
interface CourseMeta {
  courses?: Record<string, { summary?: string; outcomes?: string[]; prerequisites?: string[] }>;
  /** Lesson goals keyed by `course/module/lesson`. */
  lessons?: Record<string, string>;
}

const ARCHIVE_FILE = path.resolve(process.env.BOOTFORGE_ARCHIVE ?? 'content/archive.json');
interface ArchiveFile { courses?: Record<string, { reason?: string; replacedBy?: string[]; date?: string }> }

// k2: key ideas (content/key-ideas/<courseId>.json) live beside course-meta.json and load without a regeneration.
// Files and folders whose name starts with "_" are not live (`_seed/` holds the reviewer seeds). Retrieval sites come
// from project steps' and mock cases' `keyIdeas` (ideas-core.mjs indexIdeas).
const KEY_IDEAS_DIR = path.resolve(process.env.BOOTFORGE_KEY_IDEAS ?? path.join(path.dirname(META_FILE), 'key-ideas'));
const PROJECTS_DIR = path.resolve(process.env.BOOTFORGE_PROJECTS ?? 'content/projects');
const MOCK_CASES_DIR = path.join(path.resolve(process.env.BOOTFORGE_MOCKS ?? 'content/mocks'), 'cases');

let courses: Course[] = [];
const exerciseIndex = new Map<string, Exercise>();
let keyIdeaFileList: KeyIdeaFile[] = [];
let ideaIndexCache: IdeaIndex | null = null;

const readJsonOr = <T,>(file: string, fallback: T): T => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) as T; } catch { return fallback; } };
const liveJson = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort() : []);

/** Reads the live key-ideas files (a missing folder or a course without a file is not an error) and rebuilds the index. */
export function loadKeyIdeas(dir = KEY_IDEAS_DIR): { files: number; ideas: number } {
  keyIdeaFileList = [];
  for (const f of liveJson(dir)) {
    const data = readJsonOr<KeyIdeaFile | null>(path.join(dir, f), null);
    if (!data || typeof data.course !== 'string' || data.course !== f.replace(/\.json$/, '') || typeof data.modules !== 'object' || data.modules === null) {
      console.warn(`[content] skipped key-ideas/${f}: not a { course, modules } file for course ${f.replace(/\.json$/, '')}`);
      continue;
    }
    keyIdeaFileList.push(data);
  }
  const projects = (fs.existsSync(PROJECTS_DIR) ? fs.readdirSync(PROJECTS_DIR) : []).sort()
    .map((name) => readJsonOr<{ id?: unknown; steps?: { id: string; keyIdeas?: string[] }[] } | null>(path.join(PROJECTS_DIR, name, 'project.json'), null))
    .filter((p): p is { id: string; steps?: { id: string; keyIdeas?: string[] }[] } => Boolean(p) && typeof p!.id === 'string')
    .map((p) => ({ id: p.id, steps: (p.steps ?? []).map((s) => ({ id: s.id, keyIdeas: s.keyIdeas })) }));
  const mocks = liveJson(MOCK_CASES_DIR).map((f) => readJsonOr<Record<string, unknown> | null>(path.join(MOCK_CASES_DIR, f), null))
    .filter((m): m is Record<string, unknown> => Boolean(m) && typeof m!.id === 'string')
    .map((m) => ({ id: m.id, keyIdeas: m.keyIdeas, followUps: m.followUps, contrast: m.contrast }));
  ideaIndexCache = indexIdeas(keyIdeaFileList, courses, { projects, mocks }) as IdeaIndex;
  return { files: keyIdeaFileList.length, ideas: ideaIndexCache.ideas.length };
}

/** The key-ideas index over the loaded courses (ideas-core.mjs indexIdeas). Empty when no ideas files exist. */
export function getIdeaIndex(): IdeaIndex {
  if (!ideaIndexCache) loadKeyIdeas();
  return ideaIndexCache!;
}

/** The live key-ideas files, as loaded. */
export const keyIdeaFiles = (): KeyIdeaFile[] => keyIdeaFileList;

/** "Go deeper" notes: content/deep/<course>.json, keyed `course/module/lesson`. Optional, loaded with the content. */
const DEEP_DIR = path.resolve(process.env.BOOTFORGE_DEEP ?? 'content/deep');
const deepDives = new Map<string, string>();
function loadDeepDives(): void {
  deepDives.clear();
  if (!fs.existsSync(DEEP_DIR)) return;
  for (const f of fs.readdirSync(DEEP_DIR).filter((name) => name.endsWith('.json'))) {
    try {
      const file = JSON.parse(fs.readFileSync(path.join(DEEP_DIR, f), 'utf8')) as { course?: string; lessons?: Record<string, { markdown?: string }> };
      if (typeof file.course !== 'string') continue;
      for (const [key, entry] of Object.entries(file.lessons ?? {})) {
        if (typeof entry?.markdown === 'string' && entry.markdown.trim()) deepDives.set(`${file.course}/${key}`, entry.markdown);
      }
    } catch (error) { console.warn(`[content] could not read ${f}:`, error); }
  }
}
/** The lesson's optional in-depth explanation, or null. */
export const getDeepDive = (courseId: string, moduleId: string, lessonId: string): string | null => deepDives.get(`${courseId}/${moduleId}/${lessonId}`) ?? null;

/** Archived courses stay loaded (lessons, progress and links keep working) but leave the guided path. */
export const isArchived = (course: Course): boolean => Boolean(course.archived);
/** Courses on the path and in the catalog: everything that is not archived. */
export const activeCourses = (): Course[] => courses.filter((course) => !course.archived);

export function loadContent(): void {
  courses = [];
  exerciseIndex.clear();
  if (!fs.existsSync(BUILD_DIR)) {
    console.warn(`[content] build dir missing: ${BUILD_DIR} — run "npm run build:content"`);
    return;
  }
  // Card summaries, outcomes, prerequisites and lesson goals live beside the builds, so adding them needs no regeneration.
  let meta: CourseMeta = {};
  try { if (fs.existsSync(META_FILE)) meta = JSON.parse(fs.readFileSync(META_FILE, 'utf8')) as CourseMeta; }
  catch (error) { console.warn(`[content] could not read ${META_FILE}:`, error); }
  let archive: ArchiveFile = {};
  try { if (fs.existsSync(ARCHIVE_FILE)) archive = JSON.parse(fs.readFileSync(ARCHIVE_FILE, 'utf8')) as ArchiveFile; }
  catch (error) { console.warn(`[content] could not read ${ARCHIVE_FILE}:`, error); }
  const files = fs.readdirSync(BUILD_DIR).filter((f) => f.endsWith('.json')).sort();
  for (const f of files) {
    const course = JSON.parse(fs.readFileSync(path.join(BUILD_DIR, f), 'utf8')) as Course;
    // Tiers and readable titles are derived here, so older build JSON needs no regeneration.
    assignTiers(course);
    deriveTitles(course);
    const extra = meta.courses?.[course.id];
    if (extra) {
      if (typeof extra.summary === 'string') course.summary = extra.summary;
      if (Array.isArray(extra.outcomes)) course.outcomes = extra.outcomes.filter((line) => typeof line === 'string');
      if (Array.isArray(extra.prerequisites)) course.prerequisites = extra.prerequisites.filter((id) => typeof id === 'string');
    }
    const archived = archive.courses?.[course.id];
    if (archived) course.archived = {
      reason: typeof archived.reason === 'string' ? archived.reason : 'Moved out of the guided path.',
      replacedBy: Array.isArray(archived.replacedBy) ? archived.replacedBy.filter((id) => typeof id === 'string') : [],
      ...(typeof archived.date === 'string' ? { date: archived.date } : {}),
    };
    for (const m of course.modules) for (const l of m.lessons) {
      const goal = meta.lessons?.[`${course.id}/${m.id}/${l.id}`];
      if (typeof goal === 'string') l.goal = goal;
    }
    courses.push(course);
    for (const m of course.modules)
      for (const l of m.lessons)
        for (const ex of l.exercises) exerciseIndex.set(ex.id, ex);
  }
  courses.sort((a, b) => a.order - b.order);
  const archivedCount = courses.filter((course) => course.archived).length;
  console.log(`[content] loaded ${courses.length} courses (${archivedCount} archived), ${exerciseIndex.size} exercises`);
  const ideas = loadKeyIdeas();
  if (ideas.files) console.log(`[content] loaded ${ideas.ideas} key ideas from ${ideas.files} file(s)`);
  loadDeepDives();
  if (deepDives.size) console.log(`[content] loaded ${deepDives.size} deep dives`);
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

const KIND_LABEL: Record<string, string> = { code: 'Code exercise', quiz: 'Quiz', output: 'Predict the output', written: 'Written review', flashcard: 'Flashcard', parsons: 'Parsons problem', fill: 'Fill in the blanks', spot: 'Spot the bug', match: 'Matching', steps: 'Worked example', trace: 'Trace the state', estimate: 'Estimate', review: 'Diff review', branch: 'Debugging session', diagram: 'Design diagram' };

/** A label that gives nothing away, for lists that may show an exercise before it is solved. */
export function neutralTitle(ex: Exercise, lessonTitle: string): string {
  return `${KIND_LABEL[ex.type] ?? 'Exercise'}: ${lessonTitle}`;
}

/** The exercise title, or a neutral label when the title was derived and the exercise is not solved yet. */
export function listTitle(ex: Exercise, lessonTitle: string, solved: boolean): string {
  return ex.titleDerived && !solved ? neutralTitle(ex, lessonTitle) : ex.title;
}

export function getExercise(id: string): Exercise | undefined {
  return exerciseIndex.get(id);
}

export function exerciseCount(): number {
  return exerciseIndex.size;
}

/** Strip answers for the client. */
export function toPublic(ex: Exercise): PublicExercise {
  if (ex.type === 'code') {
    const { solution: _s, explanation: _e, tests, typeTests, ...rest } = ex;
    // Type tests are an answer key: the client only sees their labels.
    const typeNames = typeTests ? [TYPECHECK_RESULT as string, ...(typeTestLabels(typeTests) as { label: string }[]).map((l) => l.label)] : [];
    return { ...rest, testNames: [...typeNames, ...tests.map((t) => t.name)] };
  }
  if (ex.type === 'quiz') {
    const { answerIndex: _a, explanation: _e, options, ...rest } = ex;
    return { ...rest, options: (optionOrder(ex.id, options.length) as number[]).map((i) => options[i]) };
  }
  if (ex.type === 'written') {
    const { solution, explanation: _e, ...rest } = ex;
    return { ...rest, minChars: writtenMinChars(solution, ex.starter ?? '') };
  }
  if (ex.type === 'output') {
    const { expected: _e, explanation: _explanation, ...rest } = ex;
    return rest;
  }
  if (ex.type === 'parsons') {
    // `groups` (lines that may go in any order) only matters to the grader.
    const { lines, distractors: _d, groups: _g, explanation: _e, ...rest } = ex;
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
  // f-formats: trace values, estimate answers/tolerance/chain, planted review issues and branch option order.
  if (ex.type === 'trace' || ex.type === 'estimate' || ex.type === 'review' || ex.type === 'branch') return publicInteractive(ex) as PublicExercise;
  if (ex.type === 'diagram') {
    // m-mock: the constraints, reference graph and planted flaws are the answer key; only their counts are public.
    const { reference: _r, constraints, flaws, explanation: _e, ...rest } = ex;
    return { ...rest, ...(constraints ? { checkCount: constraints.length } : {}), ...(flaws ? { flawCount: flaws.length } : {}) };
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
    // Archived courses stay searchable, labelled, and rank below the same match on the path.
    const courseTitle = course.archived ? `${course.title} (archived)` : course.title;
    const penalty = course.archived ? 0.5 : 0;
    if (matches(`${context} ${lesson.title} ${plain(lesson.explanation)}`)) results.push({
      title: lesson.title, excerpt: excerpt(lesson.explanation), courseTitle,
      url: lessonLocation(course.id, mod.id, lesson.id)!.url, kind: 'lesson', score: (matches(lesson.title) ? 3 : 1) - penalty,
    });
    for (const ex of lesson.exercises) {
      // Derived titles can hint at answers, so search neither matches on them nor shows them.
      const title = ex.titleDerived ? neutralTitle(ex, lesson.title) : ex.title;
      if (matches(`${context} ${lesson.title} ${ex.titleDerived ? '' : ex.title} ${plain(ex.prompt)}${(ex.skills ?? []).join(' ')} ${ex.format ?? ''}`)) results.push({
        title, excerpt: excerpt(ex.prompt), courseTitle,
        url: lessonLocation(course.id, mod.id, lesson.id, ex.id)!.url, kind: 'exercise', score: (!ex.titleDerived && matches(ex.title) ? 4 : 0) - penalty,
      });
    }
  }
  return results.sort((a, b) => b.score - a.score).slice(0, 60).map(({ score: _score, ...result }) => result);
}
