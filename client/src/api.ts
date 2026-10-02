async function j<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
  return res.json() as Promise<T>;
}

export interface CourseSummary {
  id: string;
  order: number;
  title: string;
  description: string;
  moduleCount: number;
  total: number;
  solved: number;
}

export interface CourseDetail {
  id: string;
  title: string;
  description: string;
  modules: {
    id: string;
    title: string;
    lessons: { id: string; title: string; total: number; solved: number }[];
  }[];
}

export interface LessonPayload {
  courseTitle: string;
  moduleTitle: string;
  lesson: {
    id: string;
    title: string;
    explanation: string;
    exercises: PublicExercise[];
  };
}

export interface PublicExercise {
  id: string;
  type: 'code' | 'quiz' | 'output';
  title: string;
  prompt: string;
  difficulty: 1 | 2 | 3;
  xp: number;
  hints: string[];
  status: 'new' | 'attempted' | 'solved' | 'revealed';
  // code
  language?: 'js' | 'ts';
  starter?: string;
  testNames?: string[];
  // quiz
  options?: string[];
  // output
  code?: string;
}

export interface GradeResult {
  pass: boolean;
  results: { name: string; pass: boolean; message?: string }[];
  xpAwarded: number;
  explanation?: string;
  solution?: string;
}

export interface Stats {
  totalXp: number;
  solved: number;
  streak: number;
  level: number;
  nextLevelXp: number;
  totalExercises: number;
}

export const api = {
  courses: () => fetch('/api/courses').then((r) => j<CourseSummary[]>(r)),
  course: (id: string) => fetch(`/api/courses/${id}`).then((r) => j<CourseDetail>(r)),
  lesson: (c: string, m: string, l: string) =>
    fetch(`/api/lessons/${c}/${m}/${l}`).then((r) => j<LessonPayload>(r)),
  stats: () => fetch('/api/stats').then((r) => j<Stats>(r)),
  grade: (exerciseId: string, code: string) =>
    fetch('/api/grade', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ exerciseId, code }),
    }).then((r) => j<GradeResult>(r)),
  gradeQuiz: (exerciseId: string, answerIndex: number) =>
    fetch('/api/grade-quiz', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ exerciseId, answerIndex }),
    }).then((r) => j<GradeResult>(r)),
  gradeOutput: (exerciseId: string, answer: string) =>
    fetch('/api/grade-output', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ exerciseId, answer }),
    }).then((r) => j<GradeResult>(r)),
  reveal: (exerciseId: string) =>
    fetch('/api/reveal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ exerciseId }),
    }).then((r) => j<{ solution: string; explanation: string }>(r)),
  run: (code: string, language: 'js' | 'ts') =>
    fetch('/api/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, language }),
    }).then((r) => j<{ stdout: string; stderr: string; timedOut: boolean }>(r)),
};
