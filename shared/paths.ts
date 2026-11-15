// Role-based routes through the catalog, plus soft "best after" prerequisite hints.
// Pure data and pure helpers: the server (server/path.ts), the client pages and the tests all import this.
// Every id here must exist in content/build or be listed in IN_FLIGHT_COURSE_IDS (tests/path.test.mjs checks),
// and every consumer must skip ids whose course is not loaded.
import { TRACKS, trackFor } from './tracks';

export interface PathStep {
  courseId: string;
  /** Why this course sits at this point of the path. */
  note?: string;
  /** Optional steps are suggested only after every required step is done. */
  optional?: boolean;
}

export interface LearningPath {
  id: string;
  title: string;
  blurb: string;
  audience: string;
  /** Rough length of the required steps, counting teaching lessons (Practice Labs are extras) under the completion rule (80% of a lesson plus its d3): about two lessons a day, except the interview sprint, which assumes about three. */
  estWeeks: number;
  steps: PathStep[];
}

/** Courses still being authored: referenced by paths and prerequisites, but possibly not built yet. */
export const IN_FLIGHT_COURSE_IDS: readonly string[] = [];

export const MAIN_PATH_ID = 'job-ready';

export const PATHS: LearningPath[] = [
  {
    id: 'job-ready',
    title: 'Job-ready mid-level CRUD developer',
    blurb: 'The main spine: JavaScript and TypeScript, the backend, React, a full-stack capstone, then the production habits and two guided projects that make it hireable.',
    audience: 'New to web development, or self-taught and filling gaps. Start here if unsure.',
    estWeeks: 24,
    steps: [
      { courseId: 'js-fundamentals', note: 'Skim if you already write JavaScript daily.' },
      { courseId: 'arrays-objects', note: 'The data-shaping habits every handler, query mapper and reducer reuses.' },
      { courseId: 'functions-deep', note: 'Closures and callbacks power middleware and hooks.' },
      { courseId: 'async-js', note: 'Required before anything that talks to a server.' },
      { courseId: 'errors-modules' },
      { courseId: 'ts-basics' },
      { courseId: 'ts-apps', note: 'Can wait until just before React with TypeScript.' },
      { courseId: 'git-workflow', note: 'Light course; interleave it with the TypeScript phase.' },
      { courseId: 'node-core' },
      { courseId: 'http-rest' },
      { courseId: 'express-api' },
      { courseId: 'sql-data' },
      { courseId: 'testing-quality', note: 'Before the capstone, so you can test what you build.' },
      { courseId: 'react-fundamentals' },
      { courseId: 'web-a11y-html', note: 'Semantic, accessible markup: what every component you render should produce.' },
      { courseId: 'css-layout', note: 'Flexbox, grid and responsive layout for the screens you build.' },
      { courseId: 'react-state' },
      { courseId: 'client-state', optional: true, note: 'Stores, caches and data fetching beyond component state.' },
      { courseId: 'react-ts' },
      { courseId: 'fullstack-crud', note: 'The capstone: needs both the backend and React branches.' },
      { courseId: 'security-auth' },
      { courseId: 'api-design' },
      { courseId: 'forms-ux' },
      { courseId: 'auth-flows' },
      { courseId: 'data-access' },
      { courseId: 'testing-apps', note: 'Test doubles, HTTP handlers, databases and components.' },
      { courseId: 'project-task-api', note: 'First guided project: a complete API.' },
      { courseId: 'project-expenses', note: 'Second guided project: React plus an API.' },
      { courseId: 'crud-updates', note: 'Everyday production features, built properly.' },
      { courseId: 'engineering-practice', note: 'Debugging tickets, PR reviews, migrations and incidents.' },
      { courseId: 'delivery-workflow', note: 'From a ticket to a merged pull request in an existing codebase.' },
      { courseId: 'crud-lists', optional: true },
      { courseId: 'debugging-craft', optional: true },
      { courseId: 'sql-advanced', optional: true, note: 'Indexes, query plans and window functions: where indexing is taught in depth.' },
      { courseId: 'deployment-ops', optional: true, note: 'Config, secrets, health checks and rollbacks for the app you can now build.' },
      { courseId: 'background-jobs', optional: true, note: 'Queues, retries and idempotent workers for slow or unreliable work.' },
      { courseId: 'api-integrations', optional: true, note: 'Calling third-party APIs: timeouts, backoff and signed webhooks.' },
      { courseId: 'ai-assisted-dev', optional: true, note: 'Working with an AI assistant and verifying what it produces.' },
      { courseId: 'react-routing-rendering', optional: true },
      { courseId: 'interview-concepts', optional: true, note: 'Recall drill before you interview.' },
      { courseId: 'system-design-crud', optional: true, note: 'The one design course worth taking at mid level.' },
    ],
  },
  {
    id: 'interview-sprint',
    title: 'Interview sprint',
    blurb: 'Interview-shaped practice: concept recall, coding patterns, a CRUD-flavoured system design round, how design rounds are leveled, and behavioral answers. Use each course\'s skill check to spend time only where you miss.',
    audience: 'You can already build CRUD apps and have interviews coming up.',
    estWeeks: 4,
    steps: [
      { courseId: 'interview-concepts', note: 'Start here: it shows which areas need a refresher.' },
      { courseId: 'algorithms', optional: true, note: 'Refresher if the coding patterns feel unfamiliar.' },
      { courseId: 'interview-coding' },
      { courseId: 'system-design-fundamentals' },
      { courseId: 'system-design-crud' },
      { courseId: 'system-design-interview' },
      { courseId: 'design-leveling', note: 'How design rounds are scored at mid versus senior level.' },
      { courseId: 'interview-behavioral', note: 'A story bank and follow-ups for the behavioral and project deep-dive rounds.' },
      { courseId: 'read-js', optional: true, note: 'For practical rounds: read, trace and fix unfamiliar code.' },
      { courseId: 'ai-assisted-dev', optional: true, note: 'For AI-assisted coding rounds.' },
      { courseId: 'sql-advanced', optional: true, note: 'Refresher: joins, window functions, transactions.' },
      { courseId: 'async-js', optional: true, note: 'Refresher: event loop and promise ordering questions.' },
      { courseId: 'design-follow-ups', optional: true, note: 'Senior loops only.' },
    ],
  },
  {
    id: 'working-engineer',
    title: 'Working engineer: skip the basics',
    blurb: 'No syntax lessons. Production CRUD features, reading real code, the delivery toolchain, and backend depth.',
    audience: 'Already employed building web apps and upskilling toward a stronger mid level.',
    estWeeks: 15,
    steps: [
      { courseId: 'api-design', note: 'The contract vocabulary (pagination, validation, error shapes) the CRUD craft courses assume.' },
      { courseId: 'crud-updates' },
      { courseId: 'crud-lists' },
      { courseId: 'read-js' },
      { courseId: 'read-ts' },
      { courseId: 'read-react' },
      { courseId: 'read-node' },
      { courseId: 'code-reading' },
      { courseId: 'debugging-craft' },
      { courseId: 'testing-apps' },
      { courseId: 'ai-assisted-dev' },
      { courseId: 'delivery-workflow' },
      { courseId: 'deployment-ops' },
      { courseId: 'sql-advanced' },
      { courseId: 'crud-relations', note: 'Trees, ordering and many-to-many, once the SQL is sharp.' },
      { courseId: 'data-access' },
      { courseId: 'auth-flows' },
      { courseId: 'background-jobs' },
      { courseId: 'api-integrations' },
      { courseId: 'system-design-crud', note: 'Design thinking at the scale you actually work at.' },
      { courseId: 'git-workflow', optional: true },
      { courseId: 'node-tooling', optional: true },
      { courseId: 'testing-quality', optional: true, note: 'Take it before Testing Real Apps if test design is new.' },
      { courseId: 'files-streams', optional: true },
      { courseId: 'performance-caching', optional: true },
      { courseId: 'react-routing-rendering', optional: true },
      { courseId: 'llm-features', optional: true, note: 'Calling a model from the backend: streaming, structured output and injection boundaries.' },
      { courseId: 'observability', optional: true, note: 'Logs, metrics, traces and SLO alerts for the services you ship.' },
      { courseId: 'postgres-practice', optional: true, note: 'Postgres features CRUD code leans on: upserts, partial indexes, jsonb, keyset pages and SKIP LOCKED queues.' },
      { courseId: 'ts-advanced', optional: true, note: 'Type-level TypeScript, each idea paired with the runtime check that makes it honest.' },
    ],
  },
  {
    id: 'senior-design',
    title: 'Senior design loop',
    blurb: 'System design, then the architecture-interviews track. Courses 55–62 are mostly senior material: trade-off defence, distributed data, production architecture and full mock loops.',
    audience: 'Experienced engineers preparing for senior system design and architecture rounds.',
    estWeeks: 11,
    steps: [
      { courseId: 'system-design-fundamentals' },
      { courseId: 'system-design-crud' },
      { courseId: 'system-design-crud-cases' },
      { courseId: 'system-design-interview' },
      { courseId: 'design-leveling', note: 'Read first if you only have a week: it defines the senior bar.' },
      { courseId: 'architecture-decisions' },
      { courseId: 'distributed-data' },
      { courseId: 'production-architecture' },
      { courseId: 'security-architecture' },
      { courseId: 'architecture-evolution' },
      { courseId: 'design-follow-ups' },
      { courseId: 'design-mock-loops', note: 'Six full cases: the dress rehearsal.' },
      { courseId: 'interview-behavioral', note: 'Senior loops weigh the behavioral and project deep-dive rounds as heavily as design.' },
      { courseId: 'system-design-case-studies', optional: true, note: 'Classic non-CRUD prompts (feeds, chat, autocomplete).' },
    ],
  },
];

/**
 * Soft "best after" hints: the one to three courses each course builds on most directly.
 * Nothing is locked; the app only uses these to explain an order and to pick a sensible next course.
 * js-fundamentals is the only course with no entry.
 */
export const PREREQS: Record<string, string[]> = {
  // Core path (1-16)
  'arrays-objects': ['js-fundamentals'],
  'functions-deep': ['arrays-objects'],
  'async-js': ['functions-deep'],
  'errors-modules': ['async-js'],
  'ts-basics': ['errors-modules'],
  'ts-apps': ['ts-basics'],
  'node-core': ['async-js', 'errors-modules'],
  'http-rest': ['node-core'],
  'express-api': ['functions-deep', 'http-rest'],
  'sql-data': ['errors-modules', 'node-core'],
  'react-fundamentals': ['arrays-objects', 'functions-deep'],
  'react-state': ['async-js', 'react-fundamentals'],
  'react-ts': ['ts-apps', 'react-state'],
  'fullstack-crud': ['express-api', 'sql-data', 'react-state'],
  'engineering-practice': ['express-api', 'sql-data', 'fullstack-crud'],
  // Former electives (17-28), now homed in JS depth, backend, frontend, testing and interview tracks
  'regex-text': ['arrays-objects', 'errors-modules'],
  'algorithms': ['functions-deep'],
  'testing-quality': ['errors-modules'],
  'security-auth': ['express-api', 'sql-data'],
  'sql-advanced': ['sql-data'],
  'dates-formatting': ['errors-modules'],
  'functional-patterns': ['functions-deep', 'async-js'],
  'api-design': ['http-rest', 'express-api'],
  'performance-caching': ['async-js', 'http-rest', 'fullstack-crud'],
  'design-patterns': ['functions-deep', 'express-api', 'sql-data'],
  'realtime-events': ['async-js', 'node-core', 'http-rest'],
  'web-a11y-html': ['arrays-objects', 'react-fundamentals'],
  // System design (29-32, 54)
  'system-design-fundamentals': ['fullstack-crud', 'performance-caching', 'realtime-events'],
  'system-design-case-studies': ['system-design-fundamentals'],
  'system-design-crud': ['fullstack-crud', 'sql-advanced'],
  'system-design-crud-cases': ['system-design-crud'],
  'system-design-interview': ['system-design-fundamentals', 'system-design-crud'],
  // Frontend craft (33-37, 73)
  'css-layout': ['web-a11y-html'],
  'dom-browser': ['functions-deep', 'async-js'],
  'forms-ux': ['react-state', 'web-a11y-html'],
  'client-state': ['http-rest', 'react-state'],
  'react-patterns': ['react-state', 'react-ts'],
  'react-routing-rendering': ['react-state', 'client-state'],
  // Backend depth (38-42)
  'auth-flows': ['express-api', 'security-auth'],
  'data-access': ['sql-data', 'sql-advanced'],
  'background-jobs': ['node-core', 'realtime-events'],
  'files-streams': ['node-core', 'http-rest'],
  'api-integrations': ['async-js', 'http-rest', 'api-design'],
  // Shipping LLM features (75): a model provider is one more third-party API, with untrusted output.
  'llm-features': ['api-integrations', 'security-auth'],
  // Tools & delivery (43-46, 70-72)
  'git-workflow': ['js-fundamentals'],
  'node-tooling': ['errors-modules', 'node-core'],
  'deployment-ops': ['express-api', 'node-tooling'],
  'debugging-craft': ['async-js', 'node-core'],
  'testing-apps': ['testing-quality', 'express-api', 'react-state'],
  'ai-assisted-dev': ['testing-quality', 'code-reading'],
  'delivery-workflow': ['git-workflow', 'engineering-practice'],
  // Guided projects (47-50)
  'project-task-api': ['express-api', 'sql-data', 'security-auth'],
  'project-inventory': ['sql-advanced', 'project-task-api'],
  'project-blog': ['regex-text', 'project-task-api'],
  'project-expenses': ['react-ts', 'fullstack-crud', 'forms-ux'],
  // Interview & career prep (51-53)
  'interview-coding': ['algorithms'],
  'interview-concepts': ['sql-data', 'react-state', 'fullstack-crud'],
  'code-reading': ['functions-deep', 'testing-quality'],
  // Behavioral and project deep-dive rounds (74): needs real delivery stories and an architecture vocabulary.
  'interview-behavioral': ['delivery-workflow', 'system-design-crud'],
  // Architecture interviews (55-62): mostly senior material
  'design-leveling': ['system-design-interview'],
  'architecture-decisions': ['system-design-crud', 'design-leveling'],
  'distributed-data': ['sql-advanced', 'system-design-fundamentals', 'architecture-decisions'],
  'production-architecture': ['deployment-ops', 'architecture-decisions'],
  'security-architecture': ['security-auth', 'auth-flows', 'architecture-decisions'],
  'architecture-evolution': ['architecture-decisions', 'distributed-data'],
  'design-follow-ups': ['distributed-data', 'production-architecture'],
  'design-mock-loops': ['system-design-crud-cases', 'design-follow-ups'],
  // CRUD feature craft (63-65)
  'crud-updates': ['fullstack-crud', 'api-design'],
  'crud-lists': ['react-state', 'crud-updates'],
  'crud-relations': ['sql-advanced', 'crud-updates'],
  // Code reading & bug hunts (66-69)
  'read-js': ['functions-deep', 'async-js'],
  'read-ts': ['ts-apps', 'read-js'],
  'read-react': ['react-state', 'read-js'],
  'read-node': ['express-api', 'read-js'],
  // Wave 17 courses (76-78)
  'observability': ['deployment-ops', 'debugging-craft'],
  'ts-advanced': ['ts-apps', 'react-ts'],
  'postgres-practice': ['sql-advanced', 'data-access'],
};

type IdSet = ReadonlySet<string> | readonly string[];
const has = (set: IdSet, id: string) => (Array.isArray(set) ? set.includes(id) : (set as ReadonlySet<string>).has(id));
/** Treats every id as loaded when the caller does not know the catalog. */
const everything = () => true;

export function pathById(id: string | null | undefined): LearningPath | undefined {
  return id ? PATHS.find((path) => path.id === id) : undefined;
}

export function pathsIncluding(courseId: string): { path: LearningPath; index: number; step: PathStep }[] {
  return PATHS.flatMap((path) => {
    const index = path.steps.findIndex((step) => step.courseId === courseId);
    return index < 0 ? [] : [{ path, index, step: path.steps[index] }];
  });
}

export function prereqsFor(courseId: string): string[] {
  return PREREQS[courseId] ?? [];
}

/**
 * The next step of a path: the first required step that is not complete, then the first optional one.
 * Steps whose course is not loaded (`isAvailable` returns false) are skipped. Null when nothing is left.
 */
export function nextInPath(path: LearningPath, completed: IdSet, isAvailable: (courseId: string) => boolean = everything): PathStep | null {
  const open = path.steps.filter((step) => isAvailable(step.courseId) && !has(completed, step.courseId));
  return open.find((step) => !step.optional) ?? open[0] ?? null;
}

/** Completed/total counts for a path, counting only steps whose course is loaded. */
export function pathProgress(path: LearningPath, completed: IdSet, isAvailable: (courseId: string) => boolean = everything) {
  const steps = path.steps.filter((step) => isAvailable(step.courseId));
  const required = steps.filter((step) => !step.optional);
  return {
    total: steps.length,
    done: steps.filter((step) => has(completed, step.courseId)).length,
    requiredTotal: required.length,
    requiredDone: required.filter((step) => has(completed, step.courseId)).length,
  };
}

/** Share of a lesson's teaching exercises that must be solved for the lesson to count as learned. */
export const LESSON_COMPLETE_SHARE = 0.8;
/** The module that holds each course's Practice Lab: course-wide "mastery extras", not part of completion. */
export const LAB_MODULE_ID = 'practice-lab';

export interface LessonTally {
  /** Teaching exercises (retired ones excluded). */
  total: number;
  solved: number;
  /** d3 challenges among them, and how many are solved. */
  challenges: number;
  challengesSolved: number;
  testedOut?: boolean;
}

/**
 * "Complete" means learned (C4): tested out, or at least 80% of the teaching exercises solved with every d3
 * challenge solved. The remaining exercises (variants, extra drills) are optional mastery extras.
 */
export function lessonComplete(tally: LessonTally): boolean {
  if (tally.testedOut) return true;
  if (tally.total <= 0) return false;
  return tally.solved >= Math.ceil(tally.total * LESSON_COMPLETE_SHARE - 1e-9) && tally.challengesSolved >= tally.challenges;
}

/** A course is complete when every teaching (non-lab) lesson is complete, and it has at least one. */
export function courseComplete(lessons: { lab: boolean; complete: boolean }[]): boolean {
  const teaching = lessons.filter((lesson) => !lesson.lab);
  return teaching.length > 0 && teaching.every((lesson) => lesson.complete);
}

/** Lesson-level progress of a path: required steps only, counting only courses whose lesson counts are known. */
export function pathLessonProgress(path: LearningPath, lessonCounts: (courseId: string) => { done: number; total: number } | undefined) {
  let done = 0, total = 0;
  for (const step of path.steps) {
    if (step.optional) continue;
    const counts = lessonCounts(step.courseId);
    if (!counts) continue;
    done += counts.done;
    total += counts.total;
  }
  return { lessonsDone: done, lessonsTotal: total };
}

export interface CatalogCourse { id: string; order: number; track?: string }

/**
 * The next course when no path applies (none chosen, or the chosen one is finished): walk the tracks in
 * their display order and each track by course order, and take the first unfinished course whose loaded
 * prerequisites are all complete. Falls back to the first unfinished course in that walk.
 */
export function nextInCatalog(courses: CatalogCourse[], completed: IdSet): string | null {
  const loaded = new Set(courses.map((course) => course.id));
  const trackIndex = (course: CatalogCourse) => { const index = TRACKS.findIndex((track) => track.id === trackFor(course)); return index < 0 ? TRACKS.length : index; };
  const open = courses.filter((course) => !has(completed, course.id)).sort((a, b) => trackIndex(a) - trackIndex(b) || a.order - b.order);
  const ready = open.find((course) => prereqsFor(course.id).every((id) => !loaded.has(id) || has(completed, id)));
  return (ready ?? open[0])?.id ?? null;
}

/** Path-aware recommendation: the chosen path's next step, else the catalog walk. */
export function recommendNext(pathId: string | null | undefined, courses: CatalogCourse[], completed: IdSet): { courseId: string; reason: 'path' | 'catalog'; pathId: string | null; step: PathStep | null } | null {
  const loaded = new Set(courses.map((course) => course.id));
  const path = pathById(pathId);
  const step = path ? nextInPath(path, completed, (id) => loaded.has(id)) : null;
  if (path && step) return { courseId: step.courseId, reason: 'path', pathId: path.id, step };
  const courseId = nextInCatalog(courses, completed);
  return courseId ? { courseId, reason: 'catalog', pathId: null, step: null } : null;
}

/** A prerequisite cycle as a list of ids (first id repeated at the end), or null when PREREQS is acyclic. */
export function findPrereqCycle(prereqs: Record<string, string[]> = PREREQS): string[] | null {
  const state = new Map<string, 'visiting' | 'done'>();
  const stack: string[] = [];
  const visit = (id: string): string[] | null => {
    if (state.get(id) === 'done') return null;
    if (state.get(id) === 'visiting') return [...stack.slice(stack.indexOf(id)), id];
    state.set(id, 'visiting');
    stack.push(id);
    for (const next of prereqs[id] ?? []) { const cycle = visit(next); if (cycle) return cycle; }
    stack.pop();
    state.set(id, 'done');
    return null;
  };
  for (const id of Object.keys(prereqs)) { const cycle = visit(id); if (cycle) return cycle; }
  return null;
}
