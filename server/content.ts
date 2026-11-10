import fs from 'node:fs';
import path from 'node:path';
import type { Course, Exercise, Lesson, LessonLocation, PublicExercise, SearchResult } from '../shared/types.ts';
// @ts-ignore - plain JS module shared with tooling
import { checkpointKey, optionOrder, publicPieces, publicRight } from './interactive-core.mjs';
// @ts-ignore - plain JS module shared with tooling
import { TYPECHECK_RESULT, typeTestLabels } from './grade-core.mjs';
// @ts-ignore - plain JS module shared with tooling
import { assignTiers } from './tiers-core.mjs';
// @ts-ignore - plain JS module shared with tooling
import { deriveTitles } from './titles-core.mjs';

const BUILD_DIR = path.resolve(process.env.BOOTFORGE_CONTENT ?? 'content/build');

const META_FILE = path.resolve(process.env.BOOTFORGE_META ?? 'content/course-meta.json');
interface CourseMeta {
  courses?: Record<string, { summary?: string; outcomes?: string[]; prerequisites?: string[] }>;
  /** Lesson goals keyed by `course/module/lesson`. */
  lessons?: Record<string, string>;
}

let courses: Course[] = [];
const exerciseIndex = new Map<string, Exercise>();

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
  console.log(`[content] loaded ${courses.length} courses, ${exerciseIndex.size} exercises`);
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

const KIND_LABEL: Record<string, string> = { code: 'Code exercise', quiz: 'Quiz', output: 'Predict the output', written: 'Written review', flashcard: 'Flashcard', parsons: 'Parsons problem', fill: 'Fill in the blanks', spot: 'Spot the bug', match: 'Matching', steps: 'Worked example' };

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
      // Derived titles can hint at answers, so search neither matches on them nor shows them.
      const title = ex.titleDerived ? neutralTitle(ex, lesson.title) : ex.title;
      if (matches(`${context} ${lesson.title} ${ex.titleDerived ? '' : ex.title} ${plain(ex.prompt)}${(ex.skills ?? []).join(' ')} ${ex.format ?? ''}`)) results.push({
        title, excerpt: excerpt(ex.prompt), courseTitle: course.title,
        url: lessonLocation(course.id, mod.id, lesson.id, ex.id)!.url, kind: 'exercise', score: !ex.titleDerived && matches(ex.title) ? 4 : 0,
      });
    }
  }
  return results.sort((a, b) => b.score - a.score).slice(0, 60).map(({ score: _score, ...result }) => result);
}
