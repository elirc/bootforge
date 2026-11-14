import type { LearningOverview, SearchResult, ProjectEvidence, Submission, LessonLocation, ActivityStats, Achievement, PracticeSet, PracticeMode, MissReason, Today, ProfileInput, Tier, LessonKind } from '../../shared/types';
export type { LearningOverview, SearchResult, ProjectEvidence, Submission, LessonLocation, ActivityStats, Achievement, PracticeSet, PracticeMode, MissReason, WeakSkill, Today, ProfileInput, Tier, LessonKind } from '../../shared/types';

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
  /** Card text: at most about 20 words. */
  summary: string;
  prerequisites: string[];
  moduleCount: number;
  /** All exercises, including optional extra practice and challenges. */
  total: number;
  solved: number;
  /** The exercises that define completion. Progress bars use these. */
  coreTotal: number;
  coreSolved: number;
  /** Lessons that have a core set, and how many of them are finished or tested out. */
  lessons: number;
  lessonsDone: number;
  /** Estimated minutes of core work left. */
  minutesLeft: number;
  track: string;
  types: string[];
  /** Set when the course left the guided path; it is listed on the Archive page instead. */
  archived: ArchiveInfo | null;
}

export interface ArchiveInfo {
  reason: string;
  date: string | null;
  replacedBy: { id: string; title: string }[];
}

/** Per-lesson progress on the course page. `complete` = core set solved; `optional` = no core set (drills, going further). */
export interface LessonRow {
  id: string; title: string; types: string[];
  total: number; solved: number; coreTotal: number; coreSolved: number; extraTotal: number; challengeTotal: number;
  kind: LessonKind; optional: boolean; known: boolean; complete: boolean;
}

export interface CourseDetail {
  id: string;
  order: number;
  track: string;
  title: string;
  description: string;
  outcomes: string[];
  prerequisites: { id: string; title: string }[];
  coreTotal: number;
  coreSolved: number;
  minutesLeft: number;
  archived: ArchiveInfo | null;
  modules: {
    id: string;
    title: string;
    /** True for a module of optional drills (the practice lab). */
    optional: boolean;
    lessons: LessonRow[];
  }[];
}

export interface LessonPayload {
  kind: LessonKind;
  /** The learner tested out of this lesson in a skill check. */
  known: boolean;
  bookmarked: boolean;
  previousLesson: LessonLocation | null;
  nextLesson: LessonLocation | null;
  /** Where "Next lesson" should go: the next unfinished lesson that was not tested out (skips optional lessons). */
  pathNext: { title: string; courseId: string; courseTitle: string; url: string } | null;
  courseTitle: string;
  moduleTitle: string;
  lesson: {
    id: string;
    title: string;
    /** One line: what the learner can do after this lesson. */
    goal: string | null;
    explanation: string;
    /** Optional in-depth notes shown behind the "Go deeper" button. */
    deep?: string | null;
    exercises: PublicExercise[];
  };
}

export interface PublicExercise {
  id: string;
  type: 'code' | 'quiz' | 'output' | 'written' | 'parsons' | 'fill' | 'spot' | 'match' | 'flashcard' | 'steps' | 'trace' | 'estimate' | 'review' | 'branch' | 'diagram';
  format?: 'debugging' | 'test-writing' | 'pr-review' | 'schema-migration' | 'incident' | 'project' | 'ticket';
  skills?: string[];
  reviewOf?: string;
  /** The title was derived from the slug and may hint at the answer: show it only once solved. */
  titleDerived?: boolean;
  /** core = counts toward finishing the lesson; challenge and extra are optional. Always set by the server. */
  tier?: Tier;
  mastery?: string | null;
  rubric?: { id: string; label: string }[];
  /** written: characters of the learner's own text needed to submit (scaled to the model answer). */
  minChars?: number;
  title: string;
  prompt: string;
  difficulty: 1 | 2 | 3;
  xp: number;
  hints: string[];
  status: 'new' | 'attempted' | 'solved' | 'revealed';
  // code
  language?: 'js' | 'ts' | 'jsx' | 'tsx';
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
  /** Moments this submission caused (see shared/types GradeResult). */
  leveledUp?: number;
  goalReached?: boolean;
  streakExtended?: number;
  newAchievements?: { id: string; title: string; icon: string }[];
  lessonCompleted?: boolean;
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
/** e1-engine: per-submission extras (blank-editor review context, Sure/Not sure). ExercisePanel sets them just before grading. */
let gradeExtras: { context?: 'review'; confidence?: 'sure' | 'unsure' } | undefined;
export const setGradeExtras = (extras: typeof gradeExtras) => { gradeExtras = extras; };
const withContext = <T extends object,>(body: T) => ({ ...body, ...(gradeExtras?.confidence ? { confidence: gradeExtras.confidence } : {}),
  ...(gradeContext ? { context: gradeContext } : gradeExtras?.context ? { context: gradeExtras.context } : {}), ...runExtras() });

export interface Profile extends ProfileInput { setAt: string }
export interface BackupFile { name: string; bytes: number }
type LessonRef = { courseId: string; moduleId: string; lessonId: string };

export const api = {
  today: () => get<Today>('/api/today'),
  profile: () => get<{ profile: Profile | null }>('/api/profile'),
  saveProfile: (profile: ProfileInput) => post<{ profile: Profile }>('/api/profile', profile),
  clearProfile: () => fetch('/api/profile', { method: 'DELETE' }).then(j<{ profile: null }>),
  /** Marks lessons as tested out (known: true) or undoes it. */
  lessonStatus: (lessons: LessonRef[], known: boolean) => post<{ ok: true; known: number }>('/api/lesson-status', { lessons, known }),
  backups: () => get<BackupFile[]>('/api/backups'),
  backupNow: () => post<{ created: boolean; backups: BackupFile[] }>('/api/backup', {}),
  /** URL of the JSON export download. */
  exportUrl: '/api/export',
  importData: (data: unknown) => post<{ rows: number }>('/api/import', { confirm: true, data }),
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
  preview: (exerciseId: string, code: string) => post<{ html: string }>('/api/preview', { exerciseId, code }),
  run: (code: string, language: 'js' | 'ts' | 'jsx' | 'tsx') =>
    fetch('/api/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, language }),
    }).then((r) => j<RunResult>(r)),
};

// ---- p-projects (wave 15): projects on the path, automatic evidence, build log ----
export const projectsApi = {
  /** The project step Today offers next, or null (server/projects.ts nextProjectStep). */
  next: () => get<{ next: import('../../shared/types').NextProjectStep | null }>('/api/projects/next').then((r) => r.next),
  /** Automatic evidence: one row per skill of every passed project step. */
  evidence: () => get<import('../../shared/types').ProjectStepEvidence[]>('/api/projects/evidence'),
  /** The build log as Markdown (every project, or one). */
  buildLog: (projectId?: string) => fetch(`/api/projects/log${projectId ? `?project=${encodeURIComponent(projectId)}` : ''}`).then(async (r) => {
    if (!r.ok) throw new Error(`${r.status}: the build log could not be made`);
    return r.text();
  }),
};

// ---- f-formats (wave 15): public fields of the trace, estimate, review and branch formats (merged into PublicExercise) ----
export interface BranchStepPublic { text: string; question?: string; options: { id: string; text: string; result?: string; advances?: true }[] }
export interface PublicExercise {
  /** trace, review: language of `code` for highlighting. */
  lang?: string;
  // trace: where to stop and which values to give (no values).
  checkpoints?: { line: number | null; visit: number; vars: string[] }[];
  // estimate
  unit?: string;
  toleranceLabel?: string;
  /** false hides the optional assumptions box. */
  assumptions?: boolean;
  // review: `code` is a unified diff when diff is true.
  diff?: boolean;
  issueCount?: number;
  maxFalse?: number;
  categories?: { id: string; label: string }[];
  // branch
  branchSteps?: BranchStepPublic[];
  resolution?: string;
  maxDetours?: number;
}

// ---- e2-daily (wave 15): daily session, weekly review, drills over studied lessons ----
export type { TodayV15, DailySession, WeeklyReview, PracticeItemV15, PracticeSetV15, TodayProjectStep } from '../../shared/types';
type NoteTarget = { text?: string; courseId?: string; moduleId?: string; lessonId?: string };
type DrillFilters = { courseId?: string; difficulty?: string; type?: string; skill?: string; lesson?: string; count: number };
export const dailyApi = {
  /** /api/today with the wave-15 fields (session, cards, project step, weekly review, closing state). */
  today: () => get<import('../../shared/types').TodayV15>('/api/today'),
  /** Today's session playlist: due reviews, a slice of the next lesson, one re-code item. */
  session: () => get<import('../../shared/types').DailySession>('/api/session'),
  /** The session recap: saves the one-sentence explanation to the lesson notes and closes the day. */
  finishSession: (input: NoteTarget) => post<{ ok: true; noteSaved: boolean }>('/api/session/done', input),
  weekly: () => get<import('../../shared/types').WeeklyReview>('/api/weekly'),
  /** Closes (or skips, without text) this week's review. */
  finishWeekly: (input: NoteTarget) => post<{ ok: true; noteSaved: boolean }>('/api/weekly/done', input),
  /** A one-line reflection appended to a lesson's notes (the lesson-complete card). */
  reflect: (input: NoteTarget) => post<{ ok: boolean }>('/api/lesson-reflection', input),
  /** Practice sets typed with the wave-15 item fields (placement units, review modes). */
  practice: (filters: Parameters<typeof api.practice>[0]) => api.practice(filters) as unknown as Promise<import('../../shared/types').PracticeSetV15>,
  drill: (filters: DrillFilters) => {
    const params = new URLSearchParams({ count: String(filters.count) });
    for (const key of ['courseId', 'difficulty', 'type', 'skill', 'lesson'] as const) if (filters[key]) params.set(key, filters[key]!);
    return get<import('../../shared/types').PracticeSetV15>(`/api/drill?${params}`);
  },
  /** Per-method counts over studied lessons (optionally one course). */
  drillCounts: (courseId?: string) => get<Record<string, number>>(`/api/drill/counts${courseId ? `?courseId=${encodeURIComponent(courseId)}` : ''}`),
};

// ---- e1-engine (wave 15): review queue, lesson mastery, confidence ----
export type { ReviewMode, RedoItem, ReviewForecastDay, LessonMastery, Confidence, CourseGrowth, Calibration, ReviewItem } from '../../shared/types';
/** Grade-response fields added in wave 15 (mirrors shared/types GradeResult). */
export interface GradeResult {
  firstTry?: boolean;
  confidence?: import('../../shared/types').Confidence;
  confidentMiss?: boolean;
  reviewRating?: 1 | 2 | 3 | 4;
  nextReviewAt?: string;
  lessonSummary?: import('../../shared/types').LessonMastery;
}
export const engineApi = {
  /** The true queue: due reviews (not cards), due cards (with today's new ones), redos, and a 14-day forecast. */
  reviewQueue: () => get<{ reviews: import('../../shared/types').ReviewItem[]; cards: import('../../shared/types').ReviewItem[]; redo: import('../../shared/types').RedoItem[]; forecast: import('../../shared/types').ReviewForecastDay[] }>('/api/reviews/queue'),
  lessonMastery: (c: string, m: string, l: string) => get<import('../../shared/types').LessonMastery>(`/api/lesson-mastery/${encodeURIComponent(c)}/${encodeURIComponent(m)}/${encodeURIComponent(l)}`),
  /** "Surprised? Here is why" after a confident miss; reading it counts as help for the next pass. */
  explainMiss: (exerciseId: string) => post<{ explanation: string }>('/api/explain-miss', { exerciseId }),
  /** The last rungs of the hint ladder that exist for an exercise (nothing is recorded). */
  helpOptions: (exerciseId: string) => get<{ firstLine: boolean; parsons: { url: string; title: string } | null }>(`/api/help-options?exerciseId=${encodeURIComponent(exerciseId)}`),
  /** "Show the first line": counts as help, like a hint. */
  firstLine: (exerciseId: string) => post<{ line: string }>('/api/first-line', withContext({ exerciseId })),
};

// ---- m-mock (wave 15): diagram exercises and mock interviews ----
export type { DiagramGraph, DiagramElement, DiagramFlow, DiagramKind, MockPlan, MockPlanPhase, MockPlanEvent } from '../../shared/types';
/** Public fields of a `diagram` exercise (the constraints, reference and planted flaws stay on the server). */
export interface DiagramFields {
  task?: 'build' | 'critique';
  parts?: import('../../shared/types').DiagramElement[];
  start?: import('../../shared/types').DiagramGraph;
  given?: import('../../shared/types').DiagramGraph;
  tags?: string[];
  checkCount?: number;
  flawCount?: number;
}
export interface MockFrameworkPhase { id: string; title: string; minutes: number; short: number; prompt: string; notes: string }
export interface MockCaseSummary { id: string; order: number; title: string; summary: string; sessions: number; last: MockSessionSummary | null }
export interface MockSessionSummary {
  id: number; caseId: string; title: string; minutes: number; startedAt: string; finishedAt: string;
  found: number; total: number; noise: number; phases: { id: string; title: string; budget: number; spent: number }[];
  level: 'senior' | 'mid' | 'not-yet' | null; mid: number | null; midTotal: number | null; senior: number | null; seniorTotal: number | null;
  contrast: { correct: number; total: number } | null;
}
export interface MockPublicCase {
  id: string; title: string; summary: string; prompt: string;
  clarify: { id: string; q: string; a: string }[];
  followUps: { id: string; structure: string; ask: string }[];
  redirects: { id: string; say: string }[];
}
export interface MockScore {
  navigation: { hidden: { id: string; text: string; found: boolean; at: number | null }[]; found: number; total: number; asked: number; noise: number; late: number; numbers: boolean };
  phases: { id: string; title: string; budget: number; spent: number; over: number }[];
  diagram: { name: string; pass: boolean; message?: string }[] | null;
  words: Record<string, number>;
  followUpsAnswered: number;
}
export interface MockReveal {
  hidden: { id: string; text: string; askedBy: string[] }[]; numbers: string;
  modelAnswer: { title: string; text: string }[];
  rubric: { id: string; level: 'mid' | 'senior'; label: string }[];
  midSenior: { mid: string; senior: string }[]; mistakes: string[];
  source: { course: string; module: string; lesson: string };
  followUps: { id: string; structure: string; ask: string; lookFor: string[]; model: string; structureTitle?: string; steps: string[] }[];
  redirects: { id: string; say: string; lookFor: string[]; model: string }[];
  contrast: { mid: string; senior: string; deltas: { id: string; text: string }[] };
}
export interface MockGrade {
  rubric: string[]; deltas: string[]; level: 'senior' | 'mid' | 'not-yet';
  mid: number; midTotal: number; senior: number; seniorTotal: number;
  contrast: { correct: number; total: number; items: { id: string; senior: boolean; marked: boolean; correct: boolean; why: string }[] };
}
export interface MockSubmission {
  caseId: string; minutes: number; seed: number; elapsed: number;
  asked: { id: string; at: number }[];
  phaseLog: { id: string; start: number; end: number }[];
  notes: Record<string, string>;
  diagram: import('../../shared/types').DiagramGraph | null;
  followUps: { id: string; answer: string }[];
  redirect: { id: string; answer: string } | null;
}
export const mockApi = {
  cases: () => get<{ framework: { phases: MockFrameworkPhase[]; overBudget: string }; lengths: number[]; cases: MockCaseSummary[] }>('/api/mock/cases'),
  start: (caseId: string, minutes: number) => get<{ case: MockPublicCase; plan: import('../../shared/types').MockPlan; framework: { phases: MockFrameworkPhase[]; overBudget: string } }>(`/api/mock/cases/${encodeURIComponent(caseId)}?minutes=${minutes}`),
  finish: (submission: MockSubmission) => post<{ id: number; score: MockScore; reveal: MockReveal }>('/api/mock/sessions', submission),
  grade: (id: number, rubric: string[], deltas: string[]) => fetch(`/api/mock/sessions/${id}/grade`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rubric, deltas }),
  }).then(j<MockGrade>),
  history: (caseId?: string) => get<MockSessionSummary[]>(`/api/mock/sessions${caseId ? `?case=${encodeURIComponent(caseId)}` : ''}`),
  session: (id: number) => get<MockSessionSummary & { answer: MockSubmission; score: MockScore; grade: MockGrade | null; reveal: MockReveal; case: MockPublicCase; plan: import('../../shared/types').MockPlan }>(`/api/mock/sessions/${id}`),
};
/** e1-engine for v-grader: grader fields the public code exercise carries (see shared/types CodeExercise). */
export interface PublicExercise {
  env?: 'dom';
  suite?: { subject: string; files?: Record<string, string>; perTestMs?: number };
  forbid?: ('any' | 'as' | 'non-null' | 'ts-ignore')[];
  refactor?: true;
}

// ---- k3 (wave 15, round 2): key ideas in the client (course and lesson cards, /skills, generated-set runs) ----
export type { KeyIdeaState, KeyIdeaView, KeyIdeasCourseView, KeySkillsView, GeneratedSet, GeneratedSetKind, GeneratedSetItem, GeneratedSlot, GeneratedRunStart, GeneratedRunResult } from '../../shared/types';
type KeyIdeasCourse = import('../../shared/types').KeyIdeasCourseView;
type KeySkills = import('../../shared/types').KeySkillsView;
type GenSet = import('../../shared/types').GeneratedSet;
type GenKind = import('../../shared/types').GeneratedSetKind;
type IdeaState = import('../../shared/types').KeyIdeaState;
/**
 * While a generated-set run item is on screen every grade request carries `origin: 'run:<id>'` and `context: 'review'`
 * (k4's contract). Kept apart from setGradeExtras, which ExercisePanel replaces on each submit.
 */
let gradeRunOrigin: string | undefined;
export const setGradeOrigin = (origin: string | undefined) => { gradeRunOrigin = origin; };
function runExtras(): { origin?: string; context?: 'review' } {
  return gradeRunOrigin ? { origin: gradeRunOrigin, context: 'review' } : {};
}
/** A 404 (a server without key ideas, or a course or module without an ideas file) resolves to null: the UI adds nothing. */
const orNull = <T,>(pending: Promise<T>): Promise<T | null> => pending.catch((e: unknown) => {
  if (e instanceof Error && /^404\b/.test(e.message)) return null;
  throw e;
});
const enc = encodeURIComponent;
/** Text labels for the five idea states (never colour alone). */
export const IDEA_STATE_LABEL: Record<IdeaState, string> = { new: 'Not started', learning: 'Learning', verified: 'Verified', mastered: 'Mastered', slipping: 'Slipping' };
export const IDEA_PRIORITY_LABEL: Record<1 | 2 | 3, string> = { 1: 'Must keep', 2: 'Standard', 3: 'Reference' };
export const SET_KIND_LABEL: Record<GenKind, string> = { checkpoint: 'Checkpoint', 'course-review': 'Course review', warmup: 'Warm-up' };
type Revisit = import('../../shared/types').GeneratedRunResult['revisit'];
const revisitKey = (kind: GenKind, courseId: string, moduleId?: string) => `bootforge:revisit:${kind}:${courseId}/${moduleId ?? ''}`;
/** The last finished run's "ideas to revisit", kept in this browser so the course page can list them (a convenience only). */
export function rememberRevisit(kind: GenKind, courseId: string, moduleId: string | undefined, revisit: Revisit, passed: boolean): void {
  try {
    if (passed || !revisit.length) localStorage.removeItem(revisitKey(kind, courseId, moduleId));
    else localStorage.setItem(revisitKey(kind, courseId, moduleId), JSON.stringify(revisit.slice(0, 12)));
  } catch { /* Storage unavailable: the course page falls back to the ideas that are due or slipping. */ }
}
export function readRevisit(kind: GenKind, courseId: string, moduleId?: string): Revisit | null {
  try {
    const value = JSON.parse(localStorage.getItem(revisitKey(kind, courseId, moduleId)) ?? 'null') as unknown;
    return Array.isArray(value) ? value.filter((r): r is Revisit[number] => !!r && typeof r.ideaId === 'string' && typeof r.idea === 'string' && typeof r.ownerUrl === 'string') : null;
  } catch { return null; }
}
export type RunStartOutcome ={ ok: true; runId: number; set: GenSet } | { ok: false; reason: string; set: GenSet | null };
export const ideasApi = {
  /** GET /api/key-ideas/:courseId (modules with ideas, each idea with its state); null without the feature. */
  course: (courseId: string) => orNull(get<KeyIdeasCourse>(`/api/key-ideas/${enc(courseId)}`)),
  /** GET /api/key-skills: every course with ideas, by track; checkpoint and course review states (k4). */
  skills: () => orNull(get<KeySkills>('/api/key-skills')),
  checkpoint: (courseId: string, moduleId: string) => orNull(get<GenSet>(`/api/checkpoint/${enc(courseId)}/${enc(moduleId)}`)),
  courseReview: (courseId: string) => orNull(get<GenSet>(`/api/course-review/${enc(courseId)}`)),
  warmup: (courseId: string) => orNull(get<GenSet>(`/api/warmup/${enc(courseId)}`)),
  /** The set behind a /practice?mode=<kind> link. */
  set: (kind: GenKind, courseId: string, moduleId?: string) => kind === 'checkpoint' ? ideasApi.checkpoint(courseId, moduleId ?? '')
    : kind === 'course-review' ? ideasApi.courseReview(courseId) : ideasApi.warmup(courseId),
  /** POST /api/generated-runs: starts (or resumes today's) run. 409 = not available, with the reason; 404 → null. */
  startRun: async (input: { kind: GenKind; courseId: string; moduleId?: string }): Promise<RunStartOutcome | null> => {
    const res = await fetch('/api/generated-runs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (res.status === 404) return null;
    if (res.status === 409) {
      const body = await res.json().catch(() => ({})) as { error?: string; set?: GenSet };
      return { ok: false, reason: body.error ?? body.set?.reason ?? 'This set is not available.', set: body.set ?? null };
    }
    const out = await j<import('../../shared/types').GeneratedRunStart>(res);
    return { ok: true, runId: out.runId, set: out.set };
  },
  /** POST /api/generated-runs/:runId/finish: score, pass or fail, and the ideas to revisit (idempotent). */
  finishRun: (runId: number) => orNull(post<import('../../shared/types').GeneratedRunResult>(`/api/generated-runs/${runId}/finish`, {})),
  /** GET /api/drill?ideas=: a drill over the items of these key ideas (studied lessons only). */
  drill: (ideas: string[], filters: { type?: string; difficulty?: string; count: number }) => {
    const params = new URLSearchParams({ ideas: ideas.join(','), count: String(filters.count) });
    if (filters.type) params.set('type', filters.type);
    if (filters.difficulty) params.set('difficulty', filters.difficulty);
    return get<import('../../shared/types').PracticeSetV15>(`/api/drill?${params}`);
  },
  /** POST /api/key-ideas/self-check: rate an idea's self-check card after revealing the model answer. */
  selfCheck: (ideaId: string, rating: 'again' | 'good') => post<{ rating: 1 | 3; nextReviewAt: string | null }>('/api/key-ideas/self-check', { ideaId, rating }),
};
// ---- int1 (wave 15, phase 3): mid-level mock rounds (c16b cases with level 'mid' and minutes 25) ----
/** Declaration merge: a mid-level round is marked `level: 'mid'`; `minutes` is the case's default clock (45 or 25). */
export interface MockCaseSummary { level?: 'mid'; minutes: number }
export interface MockPublicCase { level?: 'mid'; minutes?: number }
