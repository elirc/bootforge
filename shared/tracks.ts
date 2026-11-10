// Dashboard sections. A course declares `track` in its spec; older builds without one
// fall back to trackFor(): orders 1-16 are the core path, system-design ids form their
// own group, and everything else is an elective.

export interface Track { id: string; title: string; help: string }

export const TRACKS: Track[] = [
  { id: 'core', title: 'Core path', help: 'JavaScript to full-stack CRUD, in order.' },
  { id: 'crud-craft', title: 'CRUD feature craft', help: 'Upskilling for working engineers: the everyday features of a CRUD web app (edits, list screens, relationships) built the way production code needs them.' },
  { id: 'code-reading', title: 'Code reading & bug hunts', help: 'Read real 20–100 line JavaScript, TypeScript, React and Node code: step-through traces from real runs, code maps, and bugs with their fixes shown as diffs.' },
  { id: 'electives', title: 'Electives & deep dives', help: 'Take these once their prerequisites are done, or interleave them for review.' },
  { id: 'frontend', title: 'Frontend craft', help: 'Layout, the DOM, forms, client state, and React patterns.' },
  { id: 'backend', title: 'Backend depth', help: 'Auth flows, data access, background work, files, and integrations.' },
  { id: 'tooling', title: 'Tools & delivery', help: 'Git, the Node toolchain, deployment, and debugging technique.' },
  { id: 'projects', title: 'Guided projects', help: 'Build complete apps step by step, combining everything so far.' },
  { id: 'system-design', title: 'System design', help: 'Put it all together: how the pieces you have built combine into systems at scale.' },
  { id: 'architecture', title: 'Architecture interviews', help: 'Mid & senior system design and architecture loops for CRUD web roles: defend decisions, survive follow-ups, and run full mocks.' },
  { id: 'interview', title: 'Interview & career prep', help: 'Problem-solving patterns, concept recall, and code reading under time pressure.' },
];

export function trackFor(course: { id: string; order: number; track?: string }): string {
  if (course.track && TRACKS.some((t) => t.id === course.track)) return course.track;
  if (course.order <= 16) return 'core';
  return course.id.startsWith('system-design') ? 'system-design' : 'electives';
}

/** Display metadata for every exercise type, used by the study modes page, badges, and filters. */
export const METHODS: { type: string; label: string; icon: string; method: string; blurb: string }[] = [
  { type: 'code', label: 'Code', icon: '⌨', method: 'Deliberate practice', blurb: 'Write real code and run it against tests.' },
  { type: 'quiz', label: 'Quiz', icon: '❓', method: 'Retrieval practice', blurb: 'Pick the right answer from plausible options.' },
  { type: 'output', label: 'Predict the output', icon: '🔮', method: 'Code tracing', blurb: 'Trace code in your head and predict what it prints.' },
  { type: 'flashcard', label: 'Flashcards', icon: '🃏', method: 'Spaced recall', blurb: 'Recall the answer before you flip, then rate yourself honestly.' },
  { type: 'parsons', label: 'Parsons problems', icon: '🧩', method: 'Structure first', blurb: 'Arrange scrambled lines into a working program; skip the distractors.' },
  { type: 'fill', label: 'Fill in the blanks', icon: '✏️', method: 'Completion problems', blurb: 'Complete partially written code or definitions.' },
  { type: 'spot', label: 'Spot the bug', icon: '🐞', method: 'Error detection', blurb: 'Read carefully and click the line that causes the failure.' },
  { type: 'match', label: 'Matching', icon: '🔗', method: 'Concept mapping', blurb: 'Connect terms, symptoms, and tools to what they mean.' },
  { type: 'steps', label: 'Worked examples', icon: '👣', method: 'Guided walkthroughs', blurb: 'Follow an expert solution step by step and predict each next move.' },
  { type: 'written', label: 'Written reviews', icon: '📝', method: 'Self-explanation', blurb: 'Explain your reasoning, then assess it against a rubric.' },
];
export const methodFor = (type: string) => METHODS.find((m) => m.type === type);

/** The core path as phases; a phase with two lanes can be taken in either order or interleaved. */
export const CORE_PHASES: { title: string; help: string; lanes: { title?: string; courses: string[] }[] }[] = [
  { title: 'JavaScript core', help: 'Strict order. Everything later leans on these.', lanes: [{ courses: ['js-fundamentals', 'arrays-objects', 'functions-deep', 'async-js', 'errors-modules'] }] },
  { title: 'TypeScript', help: 'Take it while the JavaScript is fresh.', lanes: [{ courses: ['ts-basics', 'ts-apps'] }] },
  { title: 'Backend and frontend', help: 'Two independent branches: do one first, or alternate.', lanes: [
    { title: 'Backend', courses: ['node-core', 'http-rest', 'express-api', 'sql-data'] },
    { title: 'Frontend', courses: ['react-fundamentals', 'react-state', 'react-ts'] },
  ] },
  { title: 'Full stack', help: 'Both branches meet here.', lanes: [{ courses: ['fullstack-crud', 'engineering-practice'] }] },
];

/** Learning goals. Each puts a set of courses first; the rest of the curriculum follows in order. */
export const PATHS: { id: 'ground-up' | 'ship' | 'interview' | 'read'; title: string; help: string; courses: string[] }[] = [
  { id: 'ground-up', title: 'Learn from the ground up', help: 'The core path in order, JavaScript to full-stack CRUD.', courses: [] },
  { id: 'ship', title: 'Ship CRUD features better', help: 'Everyday feature work: edits, list screens, relationships, forms, data access, tests.',
    courses: ['crud-updates', 'crud-lists', 'crud-relations', 'forms-ux', 'data-access', 'testing-quality', 'read-js', 'read-react', 'read-node'] },
  { id: 'read', title: 'Read and debug code faster', help: 'Traces, bug hunts and debugging technique in JS, TS, React and Node.',
    courses: ['read-js', 'read-ts', 'read-react', 'read-node', 'debugging-craft', 'code-reading'] },
  { id: 'interview', title: 'Prepare for interviews', help: 'Coding patterns, concept recall, and system design loops for CRUD web roles.',
    courses: ['interview-coding', 'interview-concepts', 'system-design-crud', 'system-design-interview', 'design-leveling', 'architecture-decisions', 'design-follow-ups', 'design-mock-loops'] },
];
