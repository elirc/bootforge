import type { LearningOverview, SearchResult, ProjectEvidence, Submission, LessonLocation, ActivityStats, Achievement, PracticeSet, PracticeMode, MissReason, PathOverview, TodayOverview, DailyQueue, OnboardingState, MasteryMap, WeekReview } from '../../shared/types';
export type { KeyIdeaStatus, KeyIdeaStatusName, KeyIdeaTrack, KeyIdeaCounts, KeyIdeaEvidence, CheckpointSummary, CheckpointResult, CheckpointResultIdea, ReviewItem } from '../../shared/types';
import type { KeyIdeaStatus, KeyIdeaTrack, KeyIdeaCounts, CheckpointSummary, CheckpointResult, ReviewItem } from '../../shared/types';
export type { LearningOverview, SearchResult, ProjectEvidence, Submission, LessonLocation, ActivityStats, Achievement, PracticeSet, PracticeMode, MissReason, WeakSkill, PathOverview, PathSummary, PathRecommendation, PathContinueItem, PathCourseDetail, TodayOverview, DailyQueue, OnboardingState, MasteryMap, MasteryCell, MasteryState, WeekReview, ReviewGroup, RereadItem, PracticeItem } from '../../shared/types';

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
  /** C4: teaching lessons complete (≥80% with the challenge solved, or tested out) out of all teaching lessons. */
  lessonsDone?: number;
  lessonsTotal?: number;
  complete?: boolean;
}

export interface CourseDetail {
  id: string;
  title: string;
  description: string;
  complete?: boolean;
  lessonsDone?: number;
  lessonsTotal?: number;
  modules: {
    id: string;
    title: string;
    /** The Practice Lab: mastery extras outside completion. */
    lab?: boolean;
    lessons: { id: string; title: string; total: number; solved: number; types: string[]; complete?: boolean; testedOut?: boolean; extrasLeft?: number }[];
  }[];
  /** Wave 16: the course's key ideas (taught here, or its track's ideas it carries) with the learner's status. */
  keyIdeas?: KeyIdeaStatus[];
  /** The saved resume point, when it is in this course. */
  resume?: LessonLocation | null;
}

export interface LessonPayload {
  bookmarked: boolean;
  previousLesson: LessonLocation | null;
  nextLesson: LessonLocation | null;
  courseTitle: string;
  moduleTitle: string;
  /** C4 lesson completion and test-out state. */
  complete?: boolean;
  testedOut?: boolean;
  lab?: boolean;
  lesson: {
    id: string;
    title: string;
    explanation: string;
    exercises: PublicExercise[];
    /** Quick recall: key ideas taught earlier (with `recallOf`), then Practice Lab items; own ids, shared progress. */
    recall?: (PublicExercise & { recallOf?: { id: string; title: string } })[];
    /** Try-first probes for a lesson not started yet. */
    pretest?: PublicExercise[];
  };
  /** Wave 17: the learner skipped this lesson's try-first questions (stored on the server). */
  pretestDismissed?: boolean;
  /** Due reviews whose task is on this page (the review banner). */
  reviews?: ReviewItem[];
  /** Last teaching lesson of a module: that module's key ideas, and one first-try probe per idea from elsewhere. */
  recap?: KeyIdeaStatus[];
  recapProbes?: (PublicExercise & { recallOf?: { id: string; title: string } })[];
}

export interface PublicExercise {
  id: string;
  type: 'code' | 'quiz' | 'output' | 'written' | 'parsons' | 'fill' | 'spot' | 'match' | 'flashcard' | 'steps' | 'estimate' | 'diagram' | 'interview' | 'calibrate' | 'review';
  format?: 'debugging' | 'test-writing' | 'pr-review' | 'schema-migration' | 'incident' | 'project';
  skills?: string[];
  reviewOf?: string;
  mastery?: string | null;
  rubric?: { id: string; label: string }[];
  title: string;
  prompt: string;
  difficulty: 1 | 2 | 3;
  xp: number;
  /** Always empty from current servers: hint texts come one at a time from POST /api/hint (B-5). */
  hints: string[];
  /** How many hints the exercise has. */
  hintCount?: number;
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
  /** Typed recall: the learner types the answer before the flip. */
  typed?: boolean;
  // steps
  steps?: { text: string; question?: string; options?: string[] }[];
  // estimate
  givens?: string[];
  units?: string[];
  tolerance?: number;
  suggestedSeconds?: number;
  assumptionsPrompt?: string;
  // diagram
  palette?: { kind: string; label: string; availability?: number; latencyMs?: number }[];
  starterGraph?: { nodes: { id: string; kind: string }[]; edges: { from: string; to: string; mode: 'sync' | 'async'; op: 'read' | 'write' | 'both' }[] };
  nodeLimit?: number;
  // interview, calibrate
  dimensions?: { id: string; label: string; floor?: number; anchors?: string[] }[];
  threshold?: number;
  clarify?: { maxQuestions: number; questions: { id: string; text: string; answer: string }[] };
  start?: string;
  nodes?: { id: string; text: string; responses?: { text: string; next: string | null }[] }[];
  samples?: { title: string; text: string }[];
  maxMeanError?: number;
  // review
  diffLines?: { n: number; text: string; kind: 'header' | 'hunk' | 'add' | 'del' | 'context'; oldNo?: number; newNo?: number; selectable: boolean }[];
  categories?: { id: string; label: string }[];
  issueCount?: number;
  allowedExtra?: number;
}

export interface GradeResult {
  pass: boolean;
  results: { name: string; pass: boolean; message?: string; input?: string; expected?: string; actual?: string; operator?: string; optional?: boolean }[];
  mastery?: string | null;
  submissionId?: number;
  selfAssessed?: boolean;
  stdout?: string;
  stderr?: string;
  reviewCleared?: boolean;
  reviewXp?: number;
  refreshXp?: number;
  retried?: boolean;
  level?: 'mid' | 'senior';
  criteria?: string[];
  testedOut?: { lessonKey: string; title: string };
  rereadCleared?: boolean;
  /** Typed-recall flashcard: the back of the card, returned with the grade (never in the lesson payload). */
  back?: string;
  /** Checkpoint answer: recorded, correctness withheld until the checkpoint ends (pass is always true). */
  masked?: boolean;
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
  /** XP earned today (server-local day): flavour, the goal is the queue. */
  todayXp: number;
  /** New exercises in today's queue (on top of every due review). */
  dailyNew: number;
  queue?: DailyQueue;
}

/** New exercises per day that the daily goal asks for, on top of clearing every due review. */
export const DAILY_NEW_OPTIONS = [0, 3, 5, 10];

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
  /** The texts of the hints already taken (the first `hintsUsed`). */
  hintTexts?: string[];
  /** An unfinished checkpoint holds answers to this exercise: they are left out until it ends. */
  checkpointPending?: boolean;
}
export interface RunResult {
  stdout: string; stderr: string; timedOut: boolean; exitCode?: number | null; error?: string;
}
export interface ServerSettings {
  dataDir: string; dbPath: string; backupDir: string; host: string; port: number;
  /** True when only this computer can reach the server (the default). */
  loopbackOnly: boolean; lanUrls: string[]; allowedHosts: string[];
  /** Devices other than the server's own computer get shortened paths (no OS user name). */
  pathsRedacted: boolean;
  /** An older ./data/progress.db in the server's working directory that is NOT the database in use, if any. */
  legacyDbPath: string | null;
}
export interface BackupFile { name: string; kind: 'daily' | 'pre-import' | 'pre-restore'; bytes: number; createdAt: string }
export interface RestoreSummary { restored: string; backup: string | null; tables: { table: string; rows: number }[] }
/** 'recall' / 'recap' (wave 17): a Quick recall item or recap probe the lesson page served; the server confirms it by `lessonKey`. */
export type GradeContext = 'check' | 'pretest' | 'checkpoint' | 'recall' | 'recap';
export interface PracticeDefaults { mode: PracticeMode; courseId?: string; courseIds?: string[]; reason: 'due' | 'path' | 'started' | 'first' }
export interface ImportSummary {
  dryRun: boolean; formatVersion: number; schemaVersion: number | null; exportedAt: string | null; backup: string | null;
  /** inFile false: the export has no such table, so it is left untouched (incoming === current). */
  tables: { table: string; current: number; incoming: number; inFile: boolean }[];
}
export const EXPORT_URL = '/api/export';
/** Anki TSV download; `misses` keeps only what the learner missed. */
export const ankiUrl = (options: { courseId?: string; misses?: boolean } = {}) => {
  const params = new URLSearchParams();
  if (options.courseId) params.set('course', options.courseId);
  if (options.misses) params.set('misses', '1');
  const query = params.toString();
  return `/api/export/anki${query ? `?${query}` : ''}`;
};
type LocationInput ={ courseId: string; moduleId: string; lessonId: string; exerciseId?: string };
const get = <T,>(url: string) => fetch(url).then(j<T>);
const post = <T,>(url: string, body: unknown) => fetch(url, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}).then(j<T>);

/** Set while a skill-check session is active; grade requests carry it so failed probes don't schedule reviews. */
let gradeContext: GradeContext | undefined;
export const setGradeContext = (context: GradeContext | undefined) => { gradeContext = context; };
export const getGradeContext = () => gradeContext;
const withContext = <T extends object,>(body: T, context?: GradeContext) => { const c = context ?? gradeContext; return c ? { ...body, context: c } : body; };
/**
 * Grade options from the exercise panel. `assisted`: an answer was shown during this visit, so a pass must not count
 * as independent. `context`: a per-panel grade context (the lesson pre-test), which wins over the session-wide one.
 */
export interface GradeOptions { assisted?: boolean; context?: GradeContext; lessonKey?: string }
const graded = <T extends object,>(body: T, options?: GradeOptions) => {
  const extra = { ...(options?.assisted ? { assisted: true } : {}), ...(options?.lessonKey ? { lessonKey: options.lessonKey } : {}) };
  return withContext({ ...body, ...extra }, options?.context);
};

/** Dismissed cards (wave 17): Today's placement offers and lesson pre-tests, stored on the server. */
export interface Dismissals { placement: string[]; pretest: string[] }
export const addDismissals = (add: Partial<Dismissals>) => post<Dismissals>('/api/dismissals', add);
/** Older builds kept these lists in this browser; hand them to the server once, then forget them. */
const LEGACY_DISMISSAL_KEYS = { placement: 'bootforge:placement-done', pretest: 'bootforge:pretest-dismissed' } as const;
let dismissalMigration: Promise<void> | null = null;
export function migrateDismissals(): Promise<void> {
  dismissalMigration ??= (async () => {
    const lists: Partial<Dismissals> = {};
    try {
      for (const [kind, key] of Object.entries(LEGACY_DISMISSAL_KEYS) as [keyof Dismissals, string][]) {
        const value = JSON.parse(localStorage.getItem(key) ?? 'null');
        if (Array.isArray(value) && value.length) lists[kind] = value.filter((item): item is string => typeof item === 'string');
      }
    } catch { return; }
    if (!lists.placement?.length && !lists.pretest?.length) return;
    try {
      await addDismissals(lists);
      try { for (const key of Object.values(LEGACY_DISMISSAL_KEYS)) localStorage.removeItem(key); } catch { /* ignore */ }
    } catch { /* Server unavailable: keep the old lists and try again next load. */ }
  })();
  return dismissalMigration;
}

/**
 * The chosen learning path lives on the server (learning_state), so it is part of exports. Older builds kept it
 * in this browser under this key; migrateChosenPath() hands that value over once and then forgets it.
 */
const LEGACY_PATH_KEY = 'bootforge:path';
let migration: Promise<void> | null = null;
export function migrateChosenPath(): Promise<void> {
  migration ??= (async () => {
    let legacy = '';
    try { legacy = localStorage.getItem(LEGACY_PATH_KEY) ?? ''; } catch { return; }
    if (!legacy) return;
    try {
      await post('/api/path/choice', { pathId: legacy, migrate: true });
      try { localStorage.removeItem(LEGACY_PATH_KEY); } catch { /* ignore */ }
    } catch { /* Unknown id or server unavailable: keep the old value and try again next load. */ }
  })();
  return migration;
}

/** Project workspace (wave 17): see server/workspaces.ts. Hidden tests never reach the client. */
export type FileTree = Record<string, string>;
export interface WorkspaceSummary { id: string; title: string; summary: string; language: 'js' | 'ts'; milestones: number; accepted: number }
export interface WorkspaceMilestoneView { id: string; title: string; brief: string; tests: FileTree; hiddenCount: number; xp: number; acceptedAt: string | null; unlocked: boolean }
export interface WorkspaceView {
  id: string; title: string; summary: string; language: 'js' | 'ts';
  milestones: WorkspaceMilestoneView[]; final: { title: string; hiddenCount: number };
  nextMilestoneId: string | null; complete: boolean; files: FileTree; startedFrom: string;
  limits: { maxFiles: number; maxFileChars: number; maxTotalChars: number };
}
export interface WorkspaceTestResult { name: string; pass: boolean; message?: string; hidden: boolean; milestoneId: string }
export interface WorkspaceRunResult { pass: boolean; milestoneId: string; accepted: boolean; firstAcceptance: boolean; xpAwarded: number; results: WorkspaceTestResult[]; stdout: string; timedOut: boolean }
const put = <T,>(url: string, body: unknown) => fetch(url, {
  method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}).then(j<T>);

export const api = {
  workspaces: () => get<WorkspaceSummary[]>('/api/workspaces'),
  workspace: (id: string) => get<WorkspaceView>(`/api/workspaces/${encodeURIComponent(id)}`),
  saveWorkspace: (id: string, files: FileTree) => put<{ ok: true }>(`/api/workspaces/${encodeURIComponent(id)}/files`, { files }),
  resetWorkspace: (id: string) => post<{ from: string; files: FileTree }>(`/api/workspaces/${encodeURIComponent(id)}/reset`, {}),
  runWorkspace: (id: string, milestoneId: string, files: FileTree) => post<WorkspaceRunResult>(`/api/workspaces/${encodeURIComponent(id)}/run`, { milestoneId, files }),
  workspaceExportUrl: (id: string) => `/api/workspaces/${encodeURIComponent(id)}/export`,
  /** Key ideas: every track, one track, or one course's ideas, each with the learner's status. */
  keyIdeas: () => get<{ tracks: KeyIdeaTrack[] }>('/api/key-ideas'),
  keyIdeasFor: (scope: { track: string } | { course: string }) => get<{ ideas: KeyIdeaStatus[]; counts: KeyIdeaCounts }>(`/api/key-ideas?${new URLSearchParams(scope as Record<string, string>)}`),
  checkpoints: () => get<CheckpointSummary[]>('/api/checkpoints'),
  startCheckpoint: (track: string) => post<PracticeSet & { track: string; attempt: number }>(`/api/checkpoints/${encodeURIComponent(track)}/start`, {}),
  finishCheckpoint: (track: string) => post<CheckpointResult>(`/api/checkpoints/${encodeURIComponent(track)}/finish`, {}),
  /** Resumable courses, per-path progress and the recommended next step; `courseId` adds that course's detail. */
  path: (options: { pathId?: string; courseId?: string } = {}) => {
    const params = new URLSearchParams();
    // Without an explicit path the server applies the stored choice.
    if (options.pathId) params.set('path', options.pathId);
    if (options.courseId) params.set('course', options.courseId);
    const query = params.toString();
    return get<PathOverview>(`/api/path${query ? `?${query}` : ''}`);
  },
  exerciseState: (exerciseId: string) => get<ExerciseState>(`/api/exercise-state?exerciseId=${encodeURIComponent(exerciseId)}`),
  learning: () => get<LearningOverview>('/api/learning'),
  activity: () => get<ActivityStats>('/api/activity'),
  achievements: () => get<Achievement[]>('/api/achievements'),
  missReason: (submissionId: number, reason: MissReason) => post<{ ok: true }>('/api/miss-reason', { submissionId, reason }),
  practice: (filters: { mode: PracticeMode; courseId?: string; courseIds?: string[]; difficulty?: string; type?: string; skill?: string; count: number }) => {
    const params = new URLSearchParams({ mode: filters.mode, count: String(filters.count) });
    if (filters.courseId) params.set('courseId', filters.courseId);
    else if (filters.courseIds?.length) params.set('courses', filters.courseIds.join(','));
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
  /** Records one more hint and returns the texts of every hint taken so far. */
  hint: (exerciseId: string, context?: GradeContext) => post<ExerciseState>('/api/hint', withContext({ exerciseId }, context)),
  gradeWritten: (exerciseId: string, answer: string, criteria: string[], options?: GradeOptions) => post<GradeResult>('/api/grade-written', graded({ exerciseId, answer, criteria }, options)),
  gradeInteractive: (exerciseId: string, answer: unknown, options?: GradeOptions) => post<GradeResult>('/api/grade-interactive', graded({ exerciseId, answer }, options)),
  courses: () => fetch('/api/courses').then((r) => j<CourseSummary[]>(r)),
  course: (id: string) => fetch(`/api/courses/${id}`).then((r) => j<CourseDetail>(r)),
  lesson: (c: string, m: string, l: string) =>
    fetch(`/api/lessons/${c}/${m}/${l}`).then((r) => j<LessonPayload>(r)),
  stats: () => fetch('/api/stats').then((r) => j<Stats>(r)),
  setDailyNew: (newCount: number) => post<{ dailyNew: number; queue: DailyQueue }>('/api/daily-goal', { newCount }),
  today: () => get<TodayOverview>('/api/today'),
  practiceDefaults: () => get<PracticeDefaults>('/api/practice/defaults'),
  logSession: (session: { mode: PracticeMode; timed: boolean; limitSeconds?: number; items: { exerciseId: string; ms: number; outcome: string | null }[] }) => post<{ id: number }>('/api/practice/sessions', session),
  choosePath: (pathId: string | null) => post<{ pathId: string | null }>('/api/path/choice', { pathId }),
  onboarding: () => get<OnboardingState>('/api/onboarding'),
  saveOnboarding: (answers: { pathId: string; experience: 'new' | 'some' | 'pro'; minutesPerDay: number } | { dismissed: true }) => post<OnboardingState>('/api/onboarding', answers),
  lessonOpened: (c: string, m: string, l: string) => post<{ opened: number }>(`/api/lessons/${encodeURIComponent(c)}/${encodeURIComponent(m)}/${encodeURIComponent(l)}/opened`, {}),
  masteryMap: (courseId: string) => get<MasteryMap>(`/api/mastery-map?course=${encodeURIComponent(courseId)}`),
  week: () => get<WeekReview>('/api/week'),
  restoreBackup: (name: string) => post<RestoreSummary>('/api/backups/restore', { name }),
  notes: () => get<NoteListItem[]>('/api/notes'),
  note: (c: string, m: string, l: string) => get<LessonNote>(`/api/notes/${encodeURIComponent(c)}/${encodeURIComponent(m)}/${encodeURIComponent(l)}`),
  saveNote: (c: string, m: string, l: string, body: string) => fetch(`/api/notes/${encodeURIComponent(c)}/${encodeURIComponent(m)}/${encodeURIComponent(l)}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body }),
  }).then(j<LessonNote>),
  settings: () => get<ServerSettings>('/api/settings'),
  backups: () => get<{ dir: string; backups: BackupFile[] }>('/api/backups'),
  /** `json` is the export file's text, sent as-is. A dry run only reports per-table row counts. */
  importProgress: (json: string, dryRun: boolean) => fetch(`/api/import${dryRun ? '?dryRun=1' : ''}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: json,
  }).then(j<ImportSummary>),
  grade: (exerciseId: string, code: string, options?: GradeOptions) =>
    fetch('/api/grade', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(graded({ exerciseId, code }, options)),
    }).then((r) => j<GradeResult>(r)),
  gradeQuiz: (exerciseId: string, answerIndex: number, options?: GradeOptions) =>
    fetch('/api/grade-quiz', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(graded({ exerciseId, answerIndex }, options)),
    }).then((r) => j<GradeResult>(r)),
  gradeOutput: (exerciseId: string, answer: string, options?: GradeOptions) =>
    fetch('/api/grade-output', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(graded({ exerciseId, answer }, options)),
    }).then((r) => j<GradeResult>(r)),
  reveal: (exerciseId: string, context?: GradeContext) =>
    fetch('/api/reveal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(withContext({ exerciseId }, context)),
    }).then((r) => j<{ solution: string; explanation: string }>(r)),
  run: (code: string, language: 'js' | 'ts') =>
    fetch('/api/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, language }),
    }).then((r) => j<RunResult>(r)),
};
