// Content schema shared between the generator toolchain, server, and client.

export type InteractiveType = 'parsons' | 'fill' | 'spot' | 'match' | 'flashcard' | 'steps';
export type ExerciseType = 'code' | 'quiz' | 'output' | 'written' | InteractiveType;
export type ExerciseFormat = 'debugging' | 'test-writing' | 'pr-review' | 'schema-migration' | 'incident' | 'project';
export type Mastery = 'assisted' | 'independent' | 'legacy' | null;

export interface ExerciseBase {
  /** Full id: "<courseId>/<moduleId>/<lessonId>/<slug>" */
  id: string;
  type: ExerciseType;
  title: string;
  /** Markdown prompt */
  prompt: string;
  /** 1 = warmup, 2 = standard, 3 = challenge */
  difficulty: 1 | 2 | 3;
  xp: number;
  hints: string[];
  /** Markdown shown after solving: why the solution works */
  explanation: string;
  format?: ExerciseFormat;
  skills?: string[];
  reviewOf?: string;
}

export interface CodeTest {
  name: string;
  /** JS statements evaluated as `new Function('mod', 'assert', code)` against the learner's module */
  code: string;
  input?: unknown;
}

export interface CodeExercise extends ExerciseBase {
  type: 'code';
  language: 'js' | 'ts';
  starter: string;
  solution: string;
  tests: CodeTest[];
}

export interface QuizExercise extends ExerciseBase {
  type: 'quiz';
  options: string[];
  answerIndex: number;
}

export interface OutputExercise extends ExerciseBase {
  type: 'output';
  /** Code the learner reads */
  code: string;
  /** Exact expected stdout (trailing whitespace trimmed per line) */
  expected: string;
}

export interface WrittenExercise extends ExerciseBase {
  type: 'written';
  starter?: string;
  rubric: { id: string; label: string }[];
  solution: string;
}

/** Parsons problem: arrange shuffled lines (plus optional distractors) into the correct program. */
export interface ParsonsExercise extends ExerciseBase {
  type: 'parsons';
  lines: string[];
  distractors?: string[];
}

/** Fill in the blanks: template contains "___" markers; blanks lists accepted answers per marker. */
export interface FillExercise extends ExerciseBase {
  type: 'fill';
  template: string;
  blanks: string[][];
  mode: 'code' | 'text';
  caseSensitive?: boolean;
}

/** Spot the bug: select the 1-based line numbers that cause the failure. */
export interface SpotExercise extends ExerciseBase {
  type: 'spot';
  code: string;
  bugLines: number[];
}

export interface MatchExercise extends ExerciseBase {
  type: 'match';
  pairs: { left: string; right: string }[];
}

/** Retrieval practice: prompt is the front; back is shown on flip; learner self-rates. */
export interface FlashcardExercise extends ExerciseBase {
  type: 'flashcard';
  back: string;
}

export interface WorkedStep {
  text: string;
  question?: string;
  options?: string[];
  answerIndex?: number;
}

/** Worked example with checkpoints that ask the learner to predict the next step. */
export interface StepsExercise extends ExerciseBase {
  type: 'steps';
  steps: WorkedStep[];
}

export type InteractiveExercise = ParsonsExercise | FillExercise | SpotExercise | MatchExercise | FlashcardExercise | StepsExercise;
export type Exercise = CodeExercise | QuizExercise | OutputExercise | WrittenExercise | InteractiveExercise;
/** JSON answer submitted for an interactive exercise. */
export type InteractiveAnswer = string[] | number[] | (number | null)[] | string;

export interface Lesson {
  id: string;
  title: string;
  /** Markdown: concept explanation with worked examples */
  explanation: string;
  exercises: Exercise[];
}

export interface Module {
  id: string;
  title: string;
  lessons: Lesson[];
}

export interface Course {
  id: string;
  order: number;
  /** Dashboard section (see shared/tracks.ts); older builds derive it from order and id. */
  track?: string;
  title: string;
  description: string;
  modules: Module[];
}

// ---- Client-facing (answers stripped) ----

export type PublicExercise =
  | (Omit<CodeExercise, 'solution' | 'tests' | 'explanation'> & { testNames: string[] })
  | Omit<QuizExercise, 'answerIndex' | 'explanation'>
  | Omit<OutputExercise, 'expected' | 'explanation'>
  | Omit<WrittenExercise, 'solution' | 'explanation'>
  | (Omit<ParsonsExercise, 'lines' | 'distractors' | 'explanation'> & { pieces: string[]; lineCount: number })
  | (Omit<FillExercise, 'blanks' | 'explanation'> & { blankCount: number })
  | (Omit<SpotExercise, 'bugLines' | 'explanation'> & { bugCount: number })
  | (Omit<MatchExercise, 'pairs' | 'explanation'> & { left: string[]; right: string[] })
  | Omit<FlashcardExercise, 'explanation'>
  | (Omit<StepsExercise, 'steps' | 'explanation'> & { steps: Omit<WorkedStep, 'answerIndex'>[] });

export interface TestResult {
  name: string;
  pass: boolean;
  message?: string;
  input?: string;
  expected?: string;
  actual?: string;
  operator?: string;
}

export interface GradeResult {
  pass: boolean;
  results: TestResult[];
  xpAwarded: number;
  explanation?: string;
  solution?: string;
  mastery?: Mastery;
  submissionId?: number;
  selfAssessed?: boolean;
  stdout?: string;
  stderr?: string;
  /** Passing this exercise independently cleared a pending review. */
  reviewCleared?: boolean;
  /** Bonus XP (included in xpAwarded) for clearing a review that was due. */
  reviewXp?: number;
}

export type MissReason = 'concept' | 'misread' | 'syntax' | 'careless';

export interface LessonLocation {
  courseId: string;
  moduleId: string;
  lessonId: string;
  exerciseId?: string;
  title: string;
  courseTitle: string;
  url: string;
}

export interface Submission {
  id: number;
  submittedAt: string;
  answer: string;
  pass: boolean;
  assisted: boolean;
  result: GradeResult;
  missReason?: MissReason;
}

export interface ProjectEvidence {
  id: number;
  skillId: string;
  title: string;
  artifact: string;
  note: string;
  createdAt: string;
  selfReported: true;
}

export interface SkillSummary {
  id: string;
  title: string;
  /** module = course/module progress; concept = shared id linking exercises across courses */
  kind?: 'module' | 'concept';
  total: number;
  assisted: number;
  independent: number;
  legacy: number;
  projectEvidence: ProjectEvidence[];
}

export interface ReviewItem {
  skillId: string;
  skillTitle: string;
  dueAt: string;
  reason: string;
  exerciseId: string;
  title: string;
  url: string;
  sourceExerciseId: string;
}

export interface SearchResult {
  title: string;
  excerpt: string;
  courseTitle: string;
  url: string;
  kind: 'lesson' | 'exercise';
}

export interface ExerciseState {
  attempts: number;
  hintsUsed: number;
  revealed: boolean;
  mastery: Mastery;
  submissions: Submission[];
}

export interface LearningOverview {
  resume: LessonLocation | null;
  bookmarks: LessonLocation[];
  skills: SkillSummary[];
  reviews: ReviewItem[];
  upcomingReviews?: ReviewItem[];
  weakSkills?: WeakSkill[];
}

export interface WeakSkill {
  id: string;
  title: string;
  kind: 'module' | 'concept';
  attempts: number;
  failed: number;
  assisted: number;
  conceptGaps: number;
  /** Share of attempts that were misses (failed or assisted); misses later passed unassisted count half. Capped at 1. */
  score: number;
}

// ---- Insights: stats page, achievements, practice ----

export interface CourseProgress {
  id: string;
  order: number;
  title: string;
  total: number;
  solved: number;
  independent: number;
  xp: number;
}

export interface ActivityStats {
  /** One entry per active day (local calendar date), oldest first. */
  days: { date: string; solves: number; xp: number }[];
  totals: {
    totalXp: number; level: number; nextLevelXp: number; streak: number; bestStreak: number;
    solved: number; independent: number; assisted: number; legacy: number; totalExercises: number;
    activeDays: number; submissions: number;
  };
  byDifficulty: { difficulty: 1 | 2 | 3; solved: number; total: number }[];
  byType: { type: ExerciseType; solved: number; total: number }[];
  courses: CourseProgress[];
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: 'milestones' | 'mastery' | 'consistency' | 'coverage';
  progress: number;
  goal: number;
  earned: boolean;
  /** Only independent (unassisted) solves count toward this badge. */
  independentOnly?: boolean;
}

export type PracticeMode = 'daily' | 'unsolved' | 'due' | 'solved' | 'any' | 'check';

export interface PracticeItem {
  exercise: PublicExercise & { status: 'new' | 'attempted' | 'solved' | 'revealed'; mastery: Mastery };
  url: string;
  courseTitle: string;
  lessonTitle: string;
  /** Daily review / skill check: why this item is in the set. */
  reason?: 'review' | 'refresh' | 'check';
  reviewReason?: string;
  skillTitle?: string;
}

export interface PracticeSet {
  items: PracticeItem[];
  /** How many exercises matched the filters before sampling. */
  available: number;
}
