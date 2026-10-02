// Content schema shared between the generator toolchain, server, and client.

export type ExerciseType = 'code' | 'quiz' | 'output';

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
}

export interface CodeTest {
  name: string;
  /** JS statements evaluated as `new Function('mod', 'assert', code)` against the learner's module */
  code: string;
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

export type Exercise = CodeExercise | QuizExercise | OutputExercise;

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
  title: string;
  description: string;
  modules: Module[];
}

// ---- Client-facing (answers stripped) ----

export type PublicExercise =
  | (Omit<CodeExercise, 'solution' | 'tests'> & { testNames: string[] })
  | Omit<QuizExercise, 'answerIndex'>
  | Omit<OutputExercise, 'expected'>;

export interface GradeResult {
  pass: boolean;
  results: { name: string; pass: boolean; message?: string }[];
  xpAwarded: number;
  explanation?: string;
  solution?: string;
}
