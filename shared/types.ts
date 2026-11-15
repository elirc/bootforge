// Content schema shared between the generator toolchain, server, and client.

export type InteractiveType = 'parsons' | 'fill' | 'spot' | 'match' | 'flashcard' | 'steps' | 'estimate' | 'diagram' | 'interview' | 'calibrate' | 'review';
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
  /** A held-out case: its result never reports input, expected or actual values (see server/grade-core.mjs). */
  hidden?: boolean;
  /** Category shown for a hidden case, e.g. "edge: empty input". */
  label?: string;
  /** TypeScript type-level checks (imports './solution'); type-checked with the learner's module, never run. */
  typeTests?: string;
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
  /** Typed recall: accepted answers (graded like a prose blank). Absent = self-rated card. */
  accept?: string[];
  caseSensitive?: boolean;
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

/** Fermi estimate: assumptions (stored, not graded), then a number and a unit; passes within `tolerance`x (default 2). */
export interface EstimateExercise extends ExerciseBase {
  type: 'estimate';
  givens?: string[];
  units: string[];
  answer: { value: number; unit: string };
  tolerance?: number;
  /** Countdown shown and recorded; never blocks. */
  suggestedSeconds?: number;
  assumptionsPrompt?: string;
  /** Worked estimate (markdown). */
  solution: string;
}

export interface DiagramNodeKind { kind: string; label: string; availability?: number; latencyMs?: number }
export interface DiagramGraph {
  nodes: { id: string; kind: string }[];
  edges: { from: string; to: string; mode: 'sync' | 'async'; op: 'read' | 'write' | 'both' }[];
}
export type DiagramEdgeFilter = 'sync' | 'async' | 'read' | 'write';
/** Assertions name node kinds; `mode` filters the edges a path may use. */
export type DiagramAssertion = { message: string } & (
  | { kind: 'path'; from: string; to: string; via?: string[]; mode?: DiagramEdgeFilter | DiagramEdgeFilter[] }
  | { kind: 'noPath'; from: string; to: string; mode?: DiagramEdgeFilter | DiagramEdgeFilter[] }
  | { kind: 'pathPasses'; from: string; to: string; through: string; mode?: DiagramEdgeFilter | DiagramEdgeFilter[] }
  | { kind: 'onlyAsync'; from?: string; to: string }
  | { kind: 'redundant'; nodeKind: string }
  | { kind: 'maxNodes'; n: number; nodeKind?: string });
/** Design canvas graded by assertions over the learner's graph. */
export interface DiagramExercise extends ExerciseBase {
  type: 'diagram';
  palette: DiagramNodeKind[];
  starterGraph?: DiagramGraph;
  nodeLimit?: number;
  assertions: DiagramAssertion[];
  reference: DiagramGraph;
}

export interface InterviewDimension { id: string; label: string; floor?: number }
export interface InterviewResponse { text: string; next: string | null; scores: Record<string, number> }
export interface InterviewNode { id: string; text: string; responses?: InterviewResponse[] }
/** Scripted interviewer: clarifying questions, then a graph of turns scored per dimension. */
export interface InterviewExercise extends ExerciseBase {
  type: 'interview';
  dimensions: InterviewDimension[];
  threshold: number;
  clarify?: { maxQuestions: number; questions: { id: string; text: string; answer: string; tag: 'useful' | 'neutral' | 'costly'; scores: Record<string, number> }[] };
  start: string;
  nodes: InterviewNode[];
}

/** Rubric calibration: score pre-written samples 0-3 per dimension; pass within 1 of the reference. */
export interface CalibrateExercise extends ExerciseBase {
  type: 'calibrate';
  dimensions: { id: string; label: string; anchors?: string[] }[];
  samples: { title: string; text: string; scores: Record<string, number>; rationale?: string }[];
  maxMeanError?: number;
}

/** Code review of a unified diff: flag the lines that need a comment and categorize each. */
export interface ReviewExercise extends ExerciseBase {
  type: 'review';
  diff: string;
  categories?: { id: string; label: string }[];
  /** `line` is 1-based in the diff text; category 'ok-nit' marks an optional nit. */
  issues: { line: number; category: string; note?: string }[];
  allowedExtra?: number;
}

export type InteractiveExercise = ParsonsExercise | FillExercise | SpotExercise | MatchExercise | FlashcardExercise | StepsExercise
  | EstimateExercise | DiagramExercise | InterviewExercise | CalibrateExercise | ReviewExercise;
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
  | (Omit<FlashcardExercise, 'explanation' | 'accept'> & { typed?: boolean })
  | (Omit<StepsExercise, 'steps' | 'explanation'> & { steps: Omit<WorkedStep, 'answerIndex'>[] })
  | (Omit<EstimateExercise, 'answer' | 'solution' | 'explanation'> & { tolerance?: number })
  | (Omit<DiagramExercise, 'assertions' | 'reference' | 'explanation'> & { nodeLimit?: number })
  | (Omit<InterviewExercise, 'clarify' | 'nodes' | 'explanation'> & {
      clarify?: { maxQuestions: number; questions: { id: string; text: string; answer: string }[] };
      nodes?: { id: string; text: string; responses?: { text: string; next: string | null }[] }[] })
  | (Omit<CalibrateExercise, 'samples' | 'explanation'> & { samples?: { title: string; text: string }[] })
  | (Omit<ReviewExercise, 'diff' | 'issues' | 'explanation'> & {
      diffLines?: { n: number; text: string; kind: 'header' | 'hunk' | 'add' | 'del' | 'context'; oldNo?: number; newNo?: number; selectable: boolean }[];
      issueCount?: number });

export interface TestResult {
  name: string;
  pass: boolean;
  message?: string;
  input?: string;
  expected?: string;
  actual?: string;
  operator?: string;
  /** Not required to pass (for example a Senior bar rubric item). */
  optional?: boolean;
  /** A hidden case: only its label is reported. */
  hidden?: boolean;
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
  /** Bonus XP (included in xpAwarded) for passing solved work again, unassisted, a week or more after the last pass. */
  refreshXp?: number;
  /** First pass of a closed-answer exercise after wrong guesses: recorded as assisted, half XP. */
  retried?: boolean;
  /** Written work: the level the learner's ticked rubric items reach. Mid bar items are required; Senior bar items are optional. */
  level?: 'mid' | 'senior';
  /** Written work: the rubric items the learner ticked, stored so a restored answer restores them too. */
  criteria?: string[];
  /** Skill-check probe: this pass completed the lesson's probes, so the lesson is now tested out. */
  testedOut?: { lessonKey: string; title: string };
  /** A due "re-read the lesson" review was cleared by this pass. */
  rereadCleared?: boolean;
  /** Typed-recall flashcard: the back of the card, sent only once the learner has committed an answer (B-6). */
  back?: string;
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
  /** Leech items: re-read the lesson first; `opened` once the lesson was opened. */
  kind?: 'reread';
  opened?: boolean;
}

export interface SearchResult {
  title: string;
  excerpt: string;
  courseTitle: string;
  url: string;
  kind: 'course' | 'lesson' | 'exercise';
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
  /** Due reviews grouped by task: the count that matches what a session actually contains. */
  reviewGroups?: ReviewGroup[];
  upcomingGroups?: ReviewGroup[];
  rereads?: RereadItem[];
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

/** 'due' and 'any' are no longer offered in the UI but stay accepted for old links. */
export type PracticeMode = 'daily' | 'unsolved' | 'due' | 'solved' | 'any' | 'check';

export interface PracticeItem {
  exercise: PublicExercise & { status: 'new' | 'attempted' | 'solved' | 'revealed'; mastery: Mastery };
  url: string;
  courseTitle: string;
  lessonTitle: string;
  /** Daily review / skill check: why this item is in the set. */
  reason?: 'review' | 'refresh' | 'check' | 'checkpoint';
  /** Section checkpoint: the key idea this item stands for. */
  ideaId?: string;
  ideaTitle?: string;
  reviewReason?: string;
  skillTitle?: string;
}

export interface PracticeSet {
  items: PracticeItem[];
  /** How many exercises matched the filters before sampling. */
  available: number;
  /** Skill check: lessons whose only probes are click formats, so they cannot be tested out. */
  closedOnlyLessons?: number;
}

// ---- Learning paths (GET /api/path) ----

/** A course as the path views show it. `complete` means every exercise is solved (and there is at least one). */
export interface PathCourse {
  id: string; title: string; order: number; track: string;
  total: number; solved: number; complete: boolean;
  /** The course page. */
  url: string;
  /** Teaching lessons (Practice Lab excluded) that count as complete: ≥80% solved with any d3 challenge solved, or tested out. */
  lessonsDone?: number;
  lessonsTotal?: number;
}
/** A started, unfinished course with the first lesson that still has an unsolved exercise. */
export interface PathContinueItem extends PathCourse {
  nextLesson: LessonLocation;
  /** Lessons that still have unsolved exercises. */
  lessonsLeft: number;
  /** ISO time of the latest solve in this course, when recorded. */
  lastSolvedAt: string | null;
}
export interface PathStepProgress {
  courseId: string; note?: string; optional?: boolean;
  /** False when the course is not built yet; such steps are left out of the counts. */
  available: boolean;
  title: string; solved: number; total: number; complete: boolean;
}
export interface PathSummary {
  id: string; title: string; blurb: string; audience: string; estWeeks: number;
  steps: PathStepProgress[];
  total: number; done: number; requiredTotal: number; requiredDone: number;
  nextCourseId: string | null;
  /** Path progress counted in lessons across the required steps (C4). */
  lessonsDone?: number;
  lessonsTotal?: number;
}
export interface PathRecommendation {
  course: PathCourse;
  /** Where to start or continue in that course; null only for a course without lessons. */
  lesson: LessonLocation | null;
  /** 'path': next step of the effective path. 'catalog': track order plus prerequisites. */
  reason: 'path' | 'catalog';
  pathId: string | null;
  pathTitle: string | null;
  note: string | null;
  /** Unfinished "best after" courses, as a soft warning. */
  unmetPrereqs: { id: string; title: string }[];
}
/** Detail for one course, returned when /api/path is called with ?course=. */
export interface PathCourseDetail extends PathCourse {
  /** XP earned from this course's exercises so far. */
  xpEarned: number;
  /** Lessons that still have unsolved exercises, in course order (capped). */
  remainingLessons: (LessonLocation & { left: number })[];
  lessonsLeft: number;
  prereqs: { id: string; title: string; complete: boolean }[];
  paths: { id: string; title: string; position: number; steps: number; optional: boolean; note: string | null }[];
}
export interface PathOverview {
  /** The valid path id sent by the client (the choice lives in the browser), or null. */
  chosenPathId: string | null;
  /** The path recommendations follow: the chosen one, else the main path. */
  effectivePathId: string;
  inProgress: PathContinueItem[];
  paths: PathSummary[];
  recommendation: PathRecommendation | null;
  course?: PathCourseDetail;
}

// ---- Wave C: Today, completion, mastery map, weekly review ----

/** Due reviews grouped by their task: several units (a lesson and its concepts) can point at one exercise. */
export interface ReviewGroup {
  exerciseId: string;
  title: string;
  url: string;
  courseTitle: string;
  lessonTitle: string;
  dueAt: string;
  reason: string;
  /** Unit titles this one task covers, e.g. ["Debugging", "Outbox"] (lesson units first). */
  covers: string[];
  skillIds: string[];
}

/** A leech: three missed days on one unit. Re-read the lesson, then pass one probe. */
export interface RereadItem {
  skillId: string;
  skillTitle: string;
  lessonUrl: string;
  lessonTitle: string;
  courseTitle: string;
  /** The probe to pass once the lesson has been opened. */
  exerciseId: string;
  opened: boolean;
  dueAt: string;
}

/** Today's queue: every due review task plus `newTarget` new exercises. */
export interface DailyQueue {
  newTarget: number;
  newDone: number;
  reviewsDue: number;
  reviewsCleared: number;
  rereadsDue: number;
  /** Items finished out of items in today's queue; 1 when cleared. */
  progress: number;
  cleared: boolean;
  todayXp: number;
  /** First day, nothing due and nothing done yet: the goal is the first lesson, not an empty "cleared" queue. */
  startHere?: boolean;
}

export interface OnboardingState {
  pathId: string | null;
  experience: 'new' | 'some' | 'pro' | null;
  minutesPerDay: number | null;
  /** Courses offered for placement, in path order. */
  placement: string[];
  completedAt: string | null;
  dismissed: boolean;
}

export interface TodayOverview {
  queue: DailyQueue;
  reviews: ReviewGroup[];
  rereads: RereadItem[];
  /** The shakiest skill and how many unsolved exercises a drill can draw from. */
  drill: { skill: WeakSkill; available: number } | null;
  next: PathRecommendation | null;
  lastVisited: LessonLocation | null;
  pathId: string | null;
  pathTitle: string | null;
  pathLessons: { done: number; total: number } | null;
  /** True for a fresh learner who has neither picked a path nor submitted anything. */
  needsOnboarding: boolean;
  onboarding: OnboardingState;
  streak: number;
  /** A section checkpoint worth taking today (at most one a day). */
  checkpoint?: CheckpointSummary | null;
  /** Wave 17: course ids whose placement offer was finished or put off (server-stored dismissals). */
  placementDone?: string[];
}

export type MasteryState = 'independent' | 'assisted' | 'retried' | 'tested-out' | 'review-due' | 'started' | 'new';
export interface MasteryCell {
  lessonId: string; title: string; url: string; state: MasteryState;
  solved: number; total: number; complete: boolean; testedOut: boolean; reviewDue: boolean;
}
export interface MasteryMap {
  courseId: string; courseTitle: string;
  modules: { id: string; title: string; lab: boolean; lessons: MasteryCell[] }[];
}

export interface WeekReview {
  from: string; to: string;
  days: { date: string; solves: number; xp: number; reviews: number }[];
  totals: { activeDays: number; solves: number; xp: number; reviewsCleared: number; newIndependent: number; newRetried: number; newAssisted: number; notesWritten: number; testedOut: number; minutesTimed: number };
  missReasons: { reason: string; count: number }[];
  shakiest: { now: WeakSkill[]; lastWeek: WeakSkill[] };
  notes: { title: string; courseTitle: string; url: string; updatedAt: string }[];
}

// ---- Wave 16: key ideas, recaps and section checkpoints ----

export type KeyIdeaStatusName = 'not-started' | 'taught' | 'retrieved' | 'shaky' | 'mastered';
export interface KeyIdeaEvidence {
  /** Independent (unassisted, not retried) passes on carriers, one per exercise per day. */
  independentPasses: number;
  /** Lessons those passes came from. */
  distinctLessons: number;
  /** Latest qualifying retrieval: a first-try pass outside the teaching lesson, 2+ days after the idea was first passed. */
  lastRetrievedAt: string | null;
  /** Misses (failed or assisted/retried passes) on carriers in the last 14 days. */
  recentMisses: number;
  /** When this idea's own review unit is next due, if one is pending. */
  nextReviewAt: string | null;
}
export interface KeyIdeaStatus {
  id: string; title: string; statement: string; track: string;
  /** `course/module/lesson`, and the lesson page. */
  taughtIn: string; taughtUrl: string | null; taughtTitle: string | null;
  status: KeyIdeaStatusName;
  /** Active exercises that carry the idea's concept id (self-assessed ones excluded). */
  carriers: number;
  evidence: KeyIdeaEvidence;
  /** Practice filtered to this idea. */
  practiceUrl: string;
}
export interface KeyIdeaCounts { total: number; mastered: number; retrieved: number; shaky: number; taught: number; notStarted: number }
export interface KeyIdeaTrack { track: string; title: string; ideas: KeyIdeaStatus[]; counts: KeyIdeaCounts }

export interface CheckpointSummary {
  track: string; title: string;
  /** At least CHECKPOINT_MIN_IDEAS ideas are taught and have carriers to draw from. */
  available: boolean;
  ideasTaught: number; ideasTotal: number;
  last: { takenAt: string; score: number; passed: number; total: number } | null;
  /** A course of this track was completed since the last checkpoint (or none was ever taken). */
  recommended: boolean;
  attempts: number;
}
export interface CheckpointResultIdea { id: string; title: string; outcome: 'passed' | 'missed' | 'skipped'; items: number; passed: number;
  /** All items passed for an idea whose teaching lesson is not started: test out through that course's skill check. */
  skillCheckUrl?: string }
export interface CheckpointResult {
  track: string; title: string; takenAt: string; score: number; passed: number; total: number;
  ideas: CheckpointResultIdea[];
  items: { exerciseId: string; title: string; ideaId: string; outcome: 'passed' | 'missed' | 'skipped'; url: string }[];
}
