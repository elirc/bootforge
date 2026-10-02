import fs from 'node:fs';
import path from 'node:path';
import type { Course, Exercise, Lesson, PublicExercise } from '../shared/types.ts';

const BUILD_DIR = path.resolve(process.env.BOOTFORGE_CONTENT ?? 'content/build');

let courses: Course[] = [];
const exerciseIndex = new Map<string, Exercise>();

export function loadContent(): void {
  courses = [];
  exerciseIndex.clear();
  if (!fs.existsSync(BUILD_DIR)) {
    console.warn(`[content] build dir missing: ${BUILD_DIR} — run "npm run build:content"`);
    return;
  }
  const files = fs.readdirSync(BUILD_DIR).filter((f) => f.endsWith('.json')).sort();
  for (const f of files) {
    const course = JSON.parse(fs.readFileSync(path.join(BUILD_DIR, f), 'utf8')) as Course;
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

export function getExercise(id: string): Exercise | undefined {
  return exerciseIndex.get(id);
}

export function exerciseCount(): number {
  return exerciseIndex.size;
}

/** Strip answers for the client. */
export function toPublic(ex: Exercise): PublicExercise {
  if (ex.type === 'code') {
    const { solution: _s, tests, ...rest } = ex;
    return { ...rest, testNames: tests.map((t) => t.name) };
  }
  if (ex.type === 'quiz') {
    const { answerIndex: _a, ...rest } = ex;
    return rest;
  }
  const { expected: _e, ...rest } = ex;
  return rest;
}
