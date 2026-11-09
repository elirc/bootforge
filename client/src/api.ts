import type { LearningOverview, SearchResult, ProjectEvidence, Submission, LessonLocation, ActivityStats, Achievement, PracticeSet, PracticeMode, MissReason } from '../../shared/types';
export type { LearningOverview, SearchResult, ProjectEvidence, Submission, LessonLocation, ActivityStats, Achievement, PracticeSet, PracticeMode, MissReason, WeakSkill } from '../../shared/types';

async function j<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try { message = JSON.parse(text).error ?? text; } catch { /* Plain-text error response. */ }
    throw new Error(`${res.status}: ${String(message).slice(0, 500)}`);
  }
  return res.json() as Promise<T>;
}

const NETWORK_ERROR = /failed to fetch|networkerror|network request failed|load failed/i;

/** Turns a thrown value into learner-facing copy, e.g. "Error: 404: course not found" -> "Course not found". */
export function errMsg(e: unknown): string {
  const raw = (e instanceof Error ? e.message : String(e ?? '')).trim();
  if (NETWORK_ERROR.test(raw)) return "Can't reach the BootForge server — is it running?";
  const withoutName = raw.replace(/^[A-Za-z]*Error:\s*/, '');
  const status = /^(\d{3}):\s*/.exec(withoutName);
  const message = (status ? withoutName.slice(status[0].length) : withoutName).trim();
  if (!message) return status ? `Request failed (${status[1]})` : 'Something went wrong';
  return message.charAt(0).toUpperCase() + message.slice(1);
}

export interface CourseSummary {
  id: string;
  order: number;
  title: string;
  description: string;
  moduleCount: number;
  total: number;
  solved: number;
  track: string;
  types: string[];
}

export interface CourseDetail {
  id: string;
  title: string;
  description: string;
  modules: {
    id: string;
    title: string;
    lessons: { id: string; title: string; total: number; solved: number; types: string[] }[];
  }[];
}

export interface LessonPayload {
  bookmarked: boolean;
  previousLesson: LessonLocation | null;
  nextLesson: LessonLocation | null;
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
  type: 'code' | 'quiz' | 'output' | 'written' | 'parsons' | 'fill' | 'spot' | 'match' | 'flashcard' | 'steps';
  format?: 'debugging' | 'test-writing' | 'pr-review' | 'schema-migration' | 'incident' | 'project';
  skills?: string[];
  reviewOf?: string;
  mastery?: string | null;
  rubric?: { id: string; label: string }[];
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
  // output, spot
  code?: string;
  // parsons
  pieces?: string[];
  lineCount?: number;
  // fill
  template?: string;
  blankCount?: number;
  mode?: 'code' | 'text';
  // spot
  bugCount?: number;
  // match
  left?: string[];
  right?: string[];
  // flashcard
  back?: string;
  // steps
  steps?: { text: string; question?: string; options?: string[] }[];
}

export interface GradeResult {
  pass: boolean;
  results: { name: string; pass: boolean; message?: string; input?: string; expected?: string; actual?: string; operator?: string }[];
  mastery?: string | null;
  submissionId?: number;
  selfAssessed?: boolean;
  stdout?: string;
  stderr?: string;
  reviewCleared?: boolean;
  reviewXp?: number;
  xpAwarded: number;
  explanation?: string;
  solution?: string;
}

export interface Stats {
  totalXp: number;
  solved: number;
  streak: number;
  bestStreak: number;
  level: number;
  nextLevelXp: number;
  totalExercises: number;
  /** XP earned today (server-local day). */
  todayXp: number;
  /** Daily XP goal; 0 means off. */
  dailyGoal: number;
}

export const DAILY_GOALS = [0, 20, 50, 100, 200];

export interface LessonNote {
  courseId: string; moduleId: string; lessonId: string; body: string; updatedAt: string | null;
}
export interface NoteListItem extends LessonNote {
  courseTitle: string; courseOrder: number; lessonTitle: string; lessonOrder: number; missing: boolean;
}
/** Matches the server's NOTE_MAX_CHARS. */
export const NOTE_MAX_CHARS = 20000;

export interface ExerciseState {
  hintsUsed: number; revealed: boolean; mastery: string | null; submissions: Submission[]; attempts: number;
}
export interface RunResult {
  stdout: string; stderr: string; timedOut: boolean; exitCode?: number | null; error?: string;
}
type LocationInput = { courseId: string; moduleId: string; lessonId: string; exerciseId?: string };
const get = <T,>(url: string) => fetch(url).then(j<T>);
const post = <T,>(url: string, body: unknown) => fetch(url, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}).then(j<T>);

/** Set while a skill-check session is active; grade requests carry it so failed probes don't schedule reviews. */
let gradeContext: 'check' | undefined;
export const setGradeContext = (context: 'check' | undefined) => { gradeContext = context; };
const withContext = <T extends object,>(body: T) => (gradeContext ? { ...body, context: gradeContext } : body);

export const api = {
  exerciseState: (exerciseId: string) => get<ExerciseState>(`/api/exercise-state?exerciseId=${encodeURIComponent(exerciseId)}`),
  learning: () => get<LearningOverview>('/api/learning'),
  activity: () => get<ActivityStats>('/api/activity'),
  achievements: () => get<Achievement[]>('/api/achievements'),
  missReason: (submissionId: number, reason: MissReason) => post<{ ok: true }>('/api/miss-reason', { submissionId, reason }),
  practice: (filters: { mode: PracticeMode; courseId?: string; difficulty?: string; type?: string; skill?: string; count: number }) => {
    const params = new URLSearchParams({ mode: filters.mode, count: String(filters.count) });
    if (filters.courseId) params.set('courseId', filters.courseId);
    if (filters.difficulty) params.set('difficulty', filters.difficulty);
    if (filters.type) params.set('type', filters.type);
    if (filters.skill) params.set('skill', filters.skill);
    return get<PracticeSet>(`/api/practice?${params}`);
  },
  deferReview: (skillId: string) => post<{ ok: boolean }>('/api/reviews/defer', { skillId }),
  search: (q: string) => get<SearchResult[]>(`/api/search?q=${encodeURIComponent(q)}`),
  saveResume: (location: LocationInput) => post<void>('/api/resume', location),
  bookmark: (location: LocationInput & { bookmarked: boolean }) => post<void>('/api/bookmarks', location),
  projectEvidence: (evidence: { skillId: string; title: string; artifact: string; note: string }) => post<ProjectEvidence>('/api/project-evidence', evidence),
  hint: (exerciseId: string) => post<{ hintsUsed: number }>('/api/hint', withContext({ exerciseId })),
  gradeWritten: (exerciseId: string, answer: string, criteria: string[]) => post<GradeResult>('/api/grade-written', withContext({ exerciseId, answer, criteria })),
  gradeInteractive: (exerciseId: string, answer: unknown) => post<GradeResult>('/api/grade-interactive', withContext({ exerciseId, answer })),
  courses: () => fetch('/api/courses').then((r) => j<CourseSummary[]>(r)),
  course: (id: string) => fetch(`/api/courses/${id}`).then((r) => j<CourseDetail>(r)),
  lesson: (c: string, m: string, l: string) =>
    fetch(`/api/lessons/${c}/${m}/${l}`).then((r) => j<LessonPayload>(r)),
  stats: () => fetch('/api/stats').then((r) => j<Stats>(r)),
  setDailyGoal: (goal: number) => post<{ dailyGoal: number }>('/api/daily-goal', { goal }),
  notes: () => get<NoteListItem[]>('/api/notes'),
  note: (c: string, m: string, l: string) => get<LessonNote>(`/api/notes/${encodeURIComponent(c)}/${encodeURIComponent(m)}/${encodeURIComponent(l)}`),
  saveNote: (c: string, m: string, l: string, body: string) => fetch(`/api/notes/${encodeURIComponent(c)}/${encodeURIComponent(m)}/${encodeURIComponent(l)}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body }),
  }).then(j<LessonNote>),
  grade: (exerciseId: string, code: string) =>
    fetch('/api/grade', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(withContext({ exerciseId, code })),
    }).then((r) => j<GradeResult>(r)),
  gradeQuiz: (exerciseId: string, answerIndex: number) =>
    fetch('/api/grade-quiz', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(withContext({ exerciseId, answerIndex })),
    }).then((r) => j<GradeResult>(r)),
  gradeOutput: (exerciseId: string, answer: string) =>
    fetch('/api/grade-output', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(withContext({ exerciseId, answer })),
    }).then((r) => j<GradeResult>(r)),
  reveal: (exerciseId: string) =>
    fetch('/api/reveal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(withContext({ exerciseId })),
    }).then((r) => j<{ solution: string; explanation: string }>(r)),
  run: (code: string, language: 'js' | 'ts') =>
    fetch('/api/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, language }),
    }).then((r) => j<RunResult>(r)),
};
