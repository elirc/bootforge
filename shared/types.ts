// Content schema shared between the generator toolchain, server, and client.

export type InteractiveType = 'parsons' | 'fill' | 'spot' | 'match' | 'flashcard' | 'steps' | 'diagram' | 'trace' | 'estimate' | 'review' | 'branch';
export type ExerciseType = 'code' | 'quiz' | 'output' | 'written' | InteractiveType;
export type ExerciseFormat = 'debugging' | 'test-writing' | 'pr-review' | 'schema-migration' | 'incident' | 'project' | 'ticket';
export type Mastery = 'assisted' | 'independent' | 'legacy' | null;
/** core = defines "lesson done"; challenge = optional difficulty-3 work; extra = optional practice and the review pool. */
export type Tier = 'core' | 'extra' | 'challenge';
/** drill = optional practice lab; enrichment = optional "going further"; warmup = prerequisite check. */
export type LessonKind = 'lesson' | 'warmup' | 'enrichment' | 'drill';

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
  /** Set in the spec, or derived at load time by server/tiers-core.mjs. */
  tier?: Tier;
  /** The title was derived from the slug at load time and may hint at the answer: show it only once solved. */
  titleDerived?: boolean;
}

export interface CodeTest {
  name: string;
  /** JS statements evaluated as `new Function('mod', 'assert', code)` against the learner's module */
  code: string;
  input?: unknown;
}

export interface CodeExercise extends ExerciseBase {
  type: 'code';
  language: 'js' | 'ts' | 'jsx' | 'tsx';
  /** TypeScript answers are type-checked unless this is false. */
  typecheck?: boolean;
  /** Compiler-graded assertions appended in a separate file; never sent to the client. */
  typeTests?: string;
  /** Snippet that mounts the component in the live preview. */
  previewEntry?: string;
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
  /** 1-based solution line numbers that may appear in any order among themselves (f-formats). */
  groups?: number[][];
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

export type InteractiveExercise = ParsonsExercise | FillExercise | SpotExercise | MatchExercise | FlashcardExercise | StepsExercise | DiagramExercise | TraceExercise | EstimateExercise | ReviewExercise | BranchExercise;
export type Exercise = CodeExercise | QuizExercise | OutputExercise | WrittenExercise | InteractiveExercise;
/** JSON answer submitted for an interactive exercise. */
export type InteractiveAnswer = string[] | number[] | (number | null)[] | string;

export interface Lesson {
  id: string;
  title: string;
  /** One line: what the learner can do after this lesson. */
  goal?: string;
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
  /** Card text, at most about 20 words. Falls back to the first sentence of the description. */
  summary?: string;
  /** 3-5 "you will be able to" lines. */
  outcomes?: string[];
  /** Course ids worth finishing first. */
  prerequisites?: string[];
  /** Set from content/archive.json: the course left the guided path but stays readable in the Archive. */
  archived?: CourseArchive;
  modules: Module[];
}

export interface CourseArchive {
  /** One or two sentences: why the course left the path. */
  reason: string;
  /** Course ids that now cover this material. */
  replacedBy: string[];
  /** ISO date the course was archived. */
  date?: string;
}

// ---- Client-facing (answers stripped) ----

export type PublicExercise =
  | (Omit<CodeExercise, 'solution' | 'tests' | 'explanation' | 'typeTests'> & { testNames: string[] })
  | Omit<QuizExercise, 'answerIndex' | 'explanation'>
  | Omit<OutputExercise, 'expected' | 'explanation'>
  | (Omit<WrittenExercise, 'solution' | 'explanation'> & { minChars: number })
  | (Omit<ParsonsExercise, 'lines' | 'distractors' | 'groups' | 'explanation'> & { pieces: string[]; lineCount: number })
  | (Omit<FillExercise, 'blanks' | 'explanation'> & { blankCount: number })
  | (Omit<SpotExercise, 'bugLines' | 'explanation'> & { bugCount: number })
  | (Omit<MatchExercise, 'pairs' | 'explanation'> & { left: string[]; right: string[] })
  | Omit<FlashcardExercise, 'explanation'>
  | (Omit<StepsExercise, 'steps' | 'explanation'> & { steps: Omit<WorkedStep, 'answerIndex'>[] })
  | (Omit<DiagramExercise, 'reference' | 'constraints' | 'flaws' | 'explanation'> & { checkCount?: number; flawCount?: number })
  | PublicTraceExercise | PublicEstimateExercise | PublicReviewExercise | PublicBranchExercise;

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
  /** Moments worth celebrating that this submission caused. */
  leveledUp?: number;
  goalReached?: boolean;
  streakExtended?: number;
  newAchievements?: { id: string; title: string; icon: string }[];
  lessonCompleted?: boolean;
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
  coreTotal: number;
  coreSolved: number;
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

/** One request for the Today page. */
export interface Today {
  streak: number; bestStreak: number; todayXp: number; dailyGoal: number; level: number; totalXp: number; nextLevelXp: number;
  /** The lesson to continue; null when every core lesson is finished. */
  next: (LessonLocation & { coreLeft: number; coreTotal: number; minutes: number; started: boolean }) | null;
  isNewLearner: boolean;
  needsProfile: boolean;
  /** Due reviews offered today (capped). */
  reviewsDue: number;
  /** Every review that is due now; larger than reviewsDue when the queue has built up. */
  reviewsQueued: number;
  /** One optional challenge from a lesson whose core is done. */
  stretch: { title: string; url: string; lessonTitle: string } | null;
  /** The last 7 local days, oldest first. */
  week: { date: string; xp: number; active: boolean }[];
  /** `ideaId` is set when the weakest skill is a key idea (k2's weakSkills ranks those first). */
  weakest: { id: string; title: string; ideaId?: string } | null;
  /** Courses the learner could test out of before starting (experienced profiles only). */
  testOut: { courseId: string; title: string } | null;
  /** What has been done today, for the plan checklist. */
  done: { reviews: number; lessons: number; challenges: number; lessonTitles: string[] };
}

export interface ProfileInput { goal: 'ship' | 'interview' | 'read' | 'ground-up'; level: 'new' | 'working' | 'senior'; minutes: 10 | 20 | 40 }

export type PracticeMode = 'daily' | 'unsolved' | 'due' | 'solved' | 'any' | 'check';

export interface PracticeItem {
  exercise: PublicExercise & { status: 'new' | 'attempted' | 'solved' | 'revealed'; mastery: Mastery };
  url: string;
  courseTitle: string;
  lessonTitle: string;
  courseId: string;
  moduleId: string;
  lessonId: string;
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

// ---- e2-daily (wave 15): daily session, placement check units, drills, weekly review ----

/** Why an item is in a daily session. */
export type SessionItemKind = 'review' | 'card' | 'redo' | 'lesson' | 'recode';
/** Practice modes served by /api/practice plus the wave-15 ones (drill: studied lessons only, by method). */
export type PracticeModeV15 = PracticeMode | 'drill';

/** A practice item with the wave-15 extras. Older clients read it as a PracticeItem. */
export type PracticeItemV15 = Omit<PracticeItem, 'reason'> & {
  reason?: PracticeItem['reason'] | SessionItemKind | 'drill';
  /** The review format the engine chose ('recode' | 'alternate' | 'card' | 'check'), when it says. */
  reviewMode?: string;
  /** Lesson steps in a session: 1-based position in the lesson's core set and its size. */
  step?: number;
  stepOf?: number;
  /** Estimated minutes for this item. */
  minutes?: number;
  /** Blank-editor starter for recode/alternate reviews and redo items (pass to ExercisePanel as recodeStarter). */
  recodeStarter?: string;
  /** Placement check: the module (or group of up to three lessons) this probe stands for. */
  unit?: { key: string; title: string; lessons: { courseId: string; moduleId: string; lessonId: string; title: string }[] };
};

export interface PracticeSetV15 { items: PracticeItemV15[]; available: number; budgetMinutes?: number; minutes?: number }

/** Today's session: a server-composed playlist sized from the profile minutes. */
export interface DailySession {
  /** Minutes per day from the profile (20 without one). */
  budget: number;
  /** Estimated minutes of this playlist, recap included. */
  minutes: number;
  items: PracticeItemV15[];
  counts: { reviews: number; cards: number; redo: number; recode: number; lessonSteps: number };
  /** The lesson slice: "today: steps from–to of total". */
  lesson: {
    courseId: string; moduleId: string; lessonId: string; title: string; courseTitle: string; url: string; goal: string | null;
    from: number; to: number; total: number; started: boolean; readingMinutes: number; explanation: string;
  } | null;
  /** "Tomorrow you start with …". */
  tomorrow: string | null;
  /** The explain-it-in-a-sentence prompt for the recap (saved to the lesson's notes). */
  recapPrompt: string | null;
}

/** The next project step whose prerequisite lessons are complete (p-projects' nextProjectStep). */
export interface TodayProjectStep { projectId: string; projectTitle: string; stepTitle: string; url: string; stepNumber?: number; stepTotal?: number; why?: string }

export interface TodayV15 extends Today {
  /** Present when reviews, cards or redo items are due: the CTA becomes "Start today's session". */
  session: { minutes: number; reviews: number; cards: number; redo: number; recode: number; lessonSteps: { from: number; to: number; total: number } | null } | null;
  cardsDue: number;
  redoDue: number;
  projectStep: TodayProjectStep | null;
  /** Every 7 days Today offers the weekly review. */
  weekly: { due: boolean; lastAt: string | null };
  /** The session was finished today, or the day's work is done: show the closing state. */
  doneForToday: boolean;
  /** What the next session starts with. */
  tomorrow: string | null;
}

export interface WeeklyReview {
  since: string;
  /** Modules whose core progress moved this week. */
  moved: { id: string; title: string; solved: number; before: number; after: number; total: number }[];
  /** Exercises missed at least twice this week, with the learner's miss tags. */
  misses: { exerciseId: string; title: string; lessonTitle: string; url: string; misses: number; tags: MissReason[] }[];
  /** Where the "what I'd explain to a colleague" note is saved: the lesson worked on most this week. */
  noteLesson: { courseId: string; moduleId: string; lessonId: string; title: string } | null;
  plan: { lessons: { title: string; courseTitle: string; url: string }[]; reviewsNextWeek: number | null; projectStep: TodayProjectStep | null };
  stats: { activeDays: number; xp: number; solved: number; reviewsCleared: number; lessonsDone: number };
}

// ---- m-mock (wave 15): diagram exercises and mock interviews ----

export type DiagramKind = 'client' | 'cdn' | 'service' | 'worker' | 'queue' | 'cache' | 'db' | 'third-party';
export interface DiagramElement { id: string; kind: DiagramKind; label: string; replicas?: number }
export interface DiagramFlow { id: string; from: string; to: string; mode: 'sync' | 'async'; label?: string }
/** The elements + flows graph shape (course 59's data-flow diagrams; server/diagram-core.mjs). */
export interface DiagramGraph { elements: DiagramElement[]; flows: DiagramFlow[] }
/** One declarative graph check; the rule vocabulary is RULES in server/diagram-core.mjs. */
export interface DiagramConstraint { rule: string; label?: string; [arg: string]: unknown }
export interface DiagramFlaw { target: string; tag: string; why: string }

/** Draw a design (build) or flag the planted flaws in a drawn one (critique). */
export interface DiagramExercise extends ExerciseBase {
  type: 'diagram';
  task: 'build' | 'critique';
  /** build: named components offered in the palette (decoys allowed). */
  parts?: DiagramElement[];
  /** build: boxes and arrows already on the canvas. */
  start?: DiagramGraph;
  constraints?: DiagramConstraint[];
  reference?: DiagramGraph;
  /** critique: the design to review, its planted flaws, and the tag menu. */
  given?: DiagramGraph;
  flaws?: DiagramFlaw[];
  tags?: string[];
}

export type MockPhaseId = 'requirements' | 'estimates' | 'api' | 'data-model' | 'high-level' | 'deep-dives' | 'wrap-up';
export type FollowUpStructure = 'scale' | 'whale' | 'failure' | 'correctness' | 'change' | 'operability';
export interface MockPlanPhase { id: MockPhaseId; title: string; start: number; end: number; prompt: string }
export interface MockPlanEvent { at: number; kind: 'followup' | 'redirect'; id: string }
/** Clock plan for one mock: phase windows and injected interviewer events, in seconds from the start. */
export interface MockPlan { minutes: number; seed: number; phases: MockPlanPhase[]; events: MockPlanEvent[] }

// ---- p-projects (wave 15): projects on the path, automatic evidence ----
/** GET /api/projects/next: the project step Today offers (server/projects.ts nextProjectStep). */
export interface NextProjectStep {
  projectId: string;
  title: string;
  step: { id: string; number: number; title: string; xp: number; total: number };
  url: string;
  why: string;
}
/** GET /api/projects/evidence: one row per skill of every passed project step (newest first). */
export interface ProjectStepEvidence { projectId: string; stepId: string; skillId: string; title: string; note: string; createdAt: string }

// ---- f-formats (wave 15): trace the state, estimates, diff reviews, debugging-session paths ----

/** One trace checkpoint: the values of named probe expressions just before `line` runs for the `visit`-th time (line null = the end). */
export interface TraceCheckpoint { line: number | null; visit: number; vars: { name: string; value: string }[] }
/** Trace the state: values come from a build-time run (traceStateEx), never hand-written. Answer: string[][]. */
export interface TraceExercise extends ExerciseBase { type: 'trace'; code: string; lang: 'js' | 'ts' | 'jsx' | 'tsx'; checkpoints: TraceCheckpoint[] }
export type PublicTraceExercise = Omit<TraceExercise, 'checkpoints' | 'explanation'> & { checkpoints: { line: number | null; visit: number; vars: string[] }[] };

/** Numeric estimate with a tolerance. Answer: { value: string, assumptions?: string }. */
export interface EstimateExercise extends ExerciseBase {
  type: 'estimate'; unit: string; answer: number;
  /** One of: factor (default 3, value within answer/f..answer*f), abs (±n), rel (±fraction). */
  tolerance?: { factor?: number; abs?: number; rel?: number };
  /** Markdown reference chain of reasoning, and what the number decides; both shown after solving. */
  chain: string; decides: string;
  /** Show the optional assumptions box (default true). */
  assumptions?: boolean;
}
export type PublicEstimateExercise = Omit<EstimateExercise, 'answer' | 'tolerance' | 'chain' | 'decides' | 'explanation'> & { toleranceLabel: string };

export type ReviewCategory = 'bug' | 'security' | 'performance' | 'naming' | 'test-gap';
/** Diff review: flag lines and tag each. Answer: { line, category }[]. */
export interface ReviewExercise extends ExerciseBase {
  type: 'review'; code: string; lang: string;
  /** code is a unified diff: lines start with ' ', '+', '-' (or '@@'). */
  diff: boolean;
  issues: { from: number; to: number; category: ReviewCategory; note: string }[];
  /** False flags allowed (default 1). */
  maxFalse?: number;
}
export type PublicReviewExercise = Omit<ReviewExercise, 'issues' | 'explanation'> & { issueCount: number; maxFalse: number; categories: { id: ReviewCategory; label: string }[] };

export interface BranchOption { id: string; text: string; correct?: boolean; result?: string }
/** Debugging session: pick the next action at each step. Answer: the option ids picked, in order (detours included). */
export interface BranchExercise extends ExerciseBase {
  type: 'branch'; steps: { text: string; question?: string; options: BranchOption[] }[];
  /** Markdown shown when the path reaches the fix. */
  resolution: string;
  /** Wrong picks allowed (default 1). */
  maxDetours?: number;
}
export type PublicBranchExercise = Omit<BranchExercise, 'steps' | 'explanation'> & {
  maxDetours: number;
  /** Named branchSteps (not steps) so it never collides with worked-example steps. */
  branchSteps: { text: string; question?: string; options: { id: string; text: string; result?: string; advances?: true }[] }[];
};

// ---- e1-engine (wave 15): per-item scheduling, re-coding, confidence, mastery gate ----

/** How a due review is presented: 'recode' = the same exercise from a blank editor; 'alternate' = its reviewOf twin
 *  (blank editor); 'card' = a flashcard rated Again/Hard/Good/Easy; 'check' = a quick auto-graded item. */
export type ReviewMode = 'recode' | 'alternate' | 'card' | 'check';

export interface ReviewItem {
  mode: ReviewMode;
  /** The studied item this schedule belongs to (same as skillId and sourceExerciseId). */
  itemId: string;
  /** Interval that led to this due date, in days (0 for a new card). */
  intervalDays: number;
  /** Type of the served exercise (exerciseId). */
  exerciseType: ExerciseType;
  courseId: string; moduleId: string; lessonId: string; courseTitle: string; lessonTitle: string;
  /** recode/alternate: blank-editor starter for the served exercise. */
  starter?: string;
}

export interface RedoItem {
  /** redo = a core item passed only with help; remediation = queued by miss tags (worked example, extra code, Parsons). */
  kind: 'redo' | 'remediation';
  exerciseId: string; title: string; url: string; reason: string; exerciseType: ExerciseType;
  courseId: string; moduleId: string; lessonId: string; courseTitle: string; lessonTitle: string;
  /** True: start from `starter` (blank editor) and grade with context 'review'. */
  blank: boolean;
  starter?: string;
  /** When it was queued (the assisted pass, or the miss tag). */
  since: string;
}

export interface ReviewForecastDay { date: string; reviews: number; cards: number }

export interface LessonMastery {
  lessonKey: string; coreTotal: number; coreSolved: number;
  /** Core items whose first submission passed without help. */
  firstTry: number;
  /** Core items passed without help after earlier misses. */
  afterRetries: number;
  /** Core items passed only with help so far. */
  assisted: number;
  /** Assisted core items waiting for a blank-editor redo. */
  toRedo: number;
  /** Core set solved (the path moves on). */
  complete: boolean;
  /** Complete, and every core item has an unassisted pass. */
  mastered: boolean;
}

export type Confidence = 'sure' | 'unsure';

export interface GradeResult {
  /** The first submission of this exercise passed without help. */
  firstTry?: boolean;
  confidence?: Confidence;
  /** Failed although the learner tapped "Sure": the client offers "Surprised? Here is why". */
  confidentMiss?: boolean;
  /** Rating applied to the review this submission answered (1 Again … 4 Easy). */
  reviewRating?: 1 | 2 | 3 | 4;
  nextReviewAt?: string;
  /** Set on the pass that completes a lesson's core set. */
  lessonSummary?: LessonMastery;
}

export interface Submission { confidence?: Confidence }
export interface ExerciseState { firstTry?: boolean }

export interface SkillSummary {
  /** Module skills: lessons with a core set, how many are complete and how many mastered. */
  lessons?: number; lessonsComplete?: number; lessonsMastered?: number;
}

export interface LearningOverview {
  /** Blank-editor redos and remediation items. */
  redo?: RedoItem[];
  /** New flashcards available today (not yet rated). */
  newCards?: number;
  /** Reviews and cards due on each of the next 14 local days (day 0 includes overdue). */
  forecast?: ReviewForecastDay[];
}

export interface Achievement {
  /** A badge from before wave 15 (solve and XP counts) that the learner earned; kept visible, no longer awarded. */
  legacy?: boolean;
  /** Skill milestones: the course whose outcomes the badge stands for. */
  courseId?: string;
}

export interface CourseGrowth {
  courseId: string; title: string; order: number;
  /** Lessons with a core set, and how many are studied, complete and mastered. */
  lessons: number; studied: number; complete: number; mastered: number;
  /** Core items waiting for a blank-editor redo. */
  toRedo: number;
  outcomes: string[];
  /** All outcomes count as reached once every core lesson of the course is mastered (or tested out). */
  reached: boolean;
}

export interface Calibration {
  sure: { total: number; passed: number };
  unsure: { total: number; passed: number };
  /** Confident misses in the last 30 days. */
  surprises: number;
}

export interface CourseProgress {
  /** Lessons with a core set that the learner worked in (or tested out of). */
  lessonsStudied?: number;
}

export interface ActivityStats {
  /** Courses with lesson progress: outcomes reached and lesson mastery. */
  growth?: CourseGrowth[];
  calibration?: Calibration;
  /** Project evidence recorded from passed project steps (and older manual entries). */
  evidence?: ProjectEvidence[];
}

// ---- e1-engine for v-grader (wave 15): grader rule and environment fields on code exercises ----
export type ForbidRule = 'any' | 'as' | 'non-null' | 'ts-ignore';
export interface StructureRules {
  maxFunctionLines?: number; maxNesting?: number; helpers?: string[]; maxLiteralRepeats?: number; allowLiterals?: (string | number)[];
}
/** testEx / suiteEx: the learner's file is a node:test suite run against correct and buggy implementations. */
export interface SuiteConfig { subject: string; files?: Record<string, string>; perTestMs?: number }
export interface CodeExercise {
  /** Syntax the answer may not use (checked from the TypeScript syntax tree). */
  forbid?: ForbidRule[];
  /** Shape rules checked once the tests pass (refactoring exercises). */
  structure?: StructureRules;
  /** 'dom': tests run in jsdom with DOM Testing Library; `html` is the page reset before each test. */
  env?: 'dom';
  html?: string;
  suite?: SuiteConfig;
  /** refactorEx: the starter already passes; the task is to meet `structure`. */
  refactor?: true;
}

// ---- k-ideas (k1, wave 15 round 2): key ideas as data (content/key-ideas/<courseId>.json), server/ideas-core.mjs ----
/** An exercise that re-asks an earlier lesson's key idea (`retrieve()` in _lib.mjs); the value is the idea id. */
export interface ExerciseBase {
  retrieves?: string;
}
export interface KeyIdea {
  /** `<course>/<module>/<slug>`, stable. */
  id: string;
  /** One sentence, at most 200 characters. */
  idea: string;
  /** Why it matters on the job (the lesson-complete card's "Why this matters at work"). */
  why: string;
  /** 1 must keep, 2 standard, 3 reference. Sets retention, retirement and due-order weight. */
  priority: 1 | 2 | 3;
  kind: 'pattern' | 'concept' | 'judgement';
  /** Owner lessons (`course/module/lesson`) in this course. */
  lessons: string[];
  /** Exercise ids that test the idea, in preference order; [0] should be core. */
  exercises: string[];
  /** Authored intent: `course[/module[/lesson]]`, `project:<id>/<step>`, `mock:<case>`. Real sites are derived. */
  laterCourses: string[];
  /** This idea is a planned retrieval of an earlier owner idea. */
  retrieves?: string;
  /** Old ids that now mean this idea (merged or renamed ideas). */
  aliases?: string[];
  /** What a senior answer adds (design and interview tracks). */
  senior?: string;
  /** Regex source for the re-teach detector (matched case-insensitively against later lesson titles and goals). */
  sig?: string;
}
export interface KeyIdeaFile { course: string; modules: Record<string, KeyIdea[]> }
export type KeyIdeaState = 'new' | 'learning' | 'verified' | 'mastered' | 'slipping';
export interface KeyIdeaView {
  id: string; idea: string; why: string; priority: 1 | 2 | 3; kind: KeyIdea['kind'];
  courseId: string; moduleId: string; state: KeyIdeaState; transferred: boolean; dueAt?: string; ownerUrl: string;
}
export type GeneratedSetKind = 'checkpoint' | 'course-review' | 'warmup';
export interface GeneratedSetItem { exerciseId: string; ideaId: string; mode: 'check' | 'recode' | 'self-check'; interleaved?: boolean }
export interface GeneratedSet {
  kind: GeneratedSetKind; courseId: string; moduleId?: string; title: string;
  minutes: number; available: boolean; reason?: string;
  items: GeneratedSetItem[];
}
export interface KeySkillsView {
  mustKeep: { mastered: number; total: number };
  tracks: { id: string; title: string; courses: { id: string; title: string;
    review?: { state: 'locked' | 'open' | 'passed' | 'failed' };
    modules: { id: string; title: string; ideas: KeyIdeaView[];
      checkpoint?: { state: 'locked' | 'open' | 'passed' | 'failed'; score?: number } }[] }[] }[];
}

// ---- pj1 (wave 15): project list order, locked state, key ideas on steps (server/projects.ts) ----
/** GET /api/projects items gain `order` (1-based path order) and `locked`; null when the project is open. */
export interface ProjectLock { after: string[]; courses: { id: string; title: string }[] }
/** Passed to every `onStepPassed` listener in server/projects.ts when a new step pass is committed. */
export interface ProjectStepPassed { projectId: string; stepId: string; keyIdeas: string[]; at: Date }
// ---- x1 (wave 15, round 2): daily-loop fixes (RE-01, RE-02, RE-09) ----
/** Declaration merge: due items the session does not take ("N more due: Practice → Daily review"). */
export interface DailySession { moreDue: number }
/** Declaration merge: `moreDue` = due items today's session does not take (all due items once the session is done);
 *  `dueTotal` = the whole due queue (reviews + cards + redo, uncapped). */
export interface TodayV15 { moreDue: number; dueTotal: number }
// ---- k2 (wave 15, round 2): key ideas in the engine (idea items, credit, states, /api/key-ideas, /api/key-skills) ----
/** Declaration merge: an idea item (`itemId` = `idea:<ideaId>`) carries its idea. Its `mode` is 'check', 'recode' (a
 *  code item from a blank editor) or 'card' (a self-check: reveal `selfCheck.modelAnswer`, then rate Again/Good via
 *  POST /api/key-ideas/self-check). `courseId`…`lessonTitle` are the idea's first owner lesson. */
export interface ReviewItem {
  ideaId?: string;
  selfCheck?: { prompt: string; modelAnswer: string; idea: string };
}
/** Declaration merge: a weak key idea (weakSkills ranks these first for courses with an ideas file). `id` is then the
 *  idea's module skill (`course/module`), `title` the idea sentence. */
export interface WeakSkill { ideaId?: string }
/** Declaration merge: drill items from GET /api/drill?ideas= name the idea they retrieve. */
export interface PracticeItem { ideaId?: string }
/** GET /api/key-ideas/:courseId. Modules in course order; only modules with ideas. */
export interface KeyIdeasCourseView { courseId: string; title: string; modules: { id: string; title: string; ideas: KeyIdeaView[] }[] }
// ---- k4 (wave 15, round 2): checkpoints, course reviews and warm-ups (runs, session slot); contracts in opus55review/impl/k4.md ----
/** Declaration merge: an unfinished run of this set started today (resume it with POST /api/generated-runs). */
export interface GeneratedSet { openRunId?: number }
/** The daily session's one generated set (url = /practice?mode=<kind>&course=<id>[&module=<id>]). */
export interface GeneratedSlot { kind: GeneratedSetKind; courseId: string; moduleId?: string; title: string; minutes: number; url: string }
/** Declaration merge: at most one checkpoint, course review or warm-up per day, between the reviews and the lesson slice. */
export interface DailySession { generated?: GeneratedSlot }
/** Declaration merge: Today's plan line for the generated set; `done` once a run of it finished today. */
export interface TodayV15 { generated?: (GeneratedSlot & { done: boolean }) | null }
/** POST /api/generated-runs { kind, courseId, moduleId? }. */
export interface GeneratedRunStart { runId: number; set: GeneratedSet }
/** POST /api/generated-runs/:runId/finish. */
export interface GeneratedRunResult { passed: boolean; score: number; total: number; revisit: { ideaId: string; idea: string; ownerUrl: string }[] }
/** Declaration merge (weekly review, k4 stretch): key ideas that are slipping now and slipped this week. */
export interface WeeklyReview { slipped?: { ideaId: string; idea: string; courseTitle: string; ownerUrl: string }[] }
// ---- int1 (wave 15, phase 3 integration) ----
/** Declaration merge: a `recode` item of a generated set carries its blank-editor starter (server recodeStarter), added
 *  by the set routes; absent on items stored with a run and on older servers (fall back to the exercise starter). */
export interface GeneratedSetItem { starter?: string }
