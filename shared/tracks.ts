// Dashboard sections. A course declares `track` in its spec; older builds without one
// fall back to trackFor(): orders 1-16 are the core path, system-design ids form their
// own group, and everything else is an elective.

export interface Track { id: string; title: string; help: string }

export const TRACKS: Track[] = [
  { id: 'core', title: 'Core path', help: 'JavaScript to full-stack CRUD, in order.' },
  { id: 'crud-craft', title: 'CRUD feature craft', help: 'Upskilling for working engineers: the everyday features of a CRUD web app (edits, list screens, relationships) built the way production code needs them.' },
  { id: 'code-reading', title: 'Code reading & bug hunts', help: 'Read real 20–100 line JavaScript, TypeScript, React and Node code: step-through traces from real runs, code maps, and bugs with their fixes shown as diffs.' },
  { id: 'electives', title: 'Electives & deep dives', help: 'Take these once their prerequisites are done, or interleave them for review.' },
  { id: 'frontend', title: 'Frontend craft', help: 'The browser and the DOM, accessible forms, and React app architecture.' },
  { id: 'backend', title: 'Backend depth', help: 'Auth flows, data access, background work, files, and integrations.' },
  { id: 'tooling', title: 'Tools & delivery', help: 'Testing, debugging technique, and shipping: Git, the Node toolchain, containers, CI and deploys.' },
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
  // Wave-15 formats (f-formats, m-mock).
  { type: 'trace', label: 'Trace the state', icon: '🔎', method: 'Tracing', blurb: 'Type the value of each variable at a checkpoint, then step through the real run.' },
  { type: 'estimate', label: 'Estimates', icon: '📏', method: 'Back-of-envelope', blurb: 'Give a number with your assumptions; within 3× counts, then compare chains.' },
  { type: 'review', label: 'Diff reviews', icon: '🧐', method: 'Code review', blurb: 'Flag the lines you would block a merge for and say why.' },
  { type: 'branch', label: 'Debugging sessions', icon: '🧭', method: 'Incident paths', blurb: 'Pick the next move from the evidence; wrong moves show their cost.' },
  { type: 'diagram', label: 'Diagrams', icon: '🗺', method: 'Design sketching', blurb: 'Draw a system as boxes and arrows, or find the flaws in one, and check it against the requirements.' },
];
export const methodFor = (type: string) => METHODS.find((m) => m.type === type);

/** The core path as phases; a phase with two lanes can be taken in either order or interleaved. */
export const CORE_PHASES: { title: string; help: string; lanes: { title?: string; courses: string[] }[] }[] = [
  { title: 'JavaScript core', help: 'Strict order. Everything later leans on these.', lanes: [{ courses: ['js-fundamentals', 'arrays-objects', 'functions-deep', 'async-js', 'errors-modules'] }] },
  { title: 'TypeScript', help: 'Take it while the JavaScript is fresh.', lanes: [{ courses: ['ts-basics', 'ts-apps'] }] },
  { title: 'Backend and frontend', help: 'Two independent branches: do one first, or alternate.', lanes: [
    { title: 'Backend', courses: ['node-core', 'http-rest', 'express-api', 'sql-data'] },
    // Browser & DOM first (rv-reinforce-a 4.9): React leans on its routing, escaping and response.ok ideas.
    { title: 'Frontend', courses: ['dom-browser', 'react-fundamentals', 'react-state', 'react-ts'] },
  ] },
  { title: 'Full stack', help: 'Both branches meet here.', lanes: [{ courses: ['fullstack-crud', 'engineering-practice'] }] },
];

/** Learning goals. Each puts a set of courses first; the rest of the curriculum follows in order. */
export const PATHS: { id: 'ground-up' | 'ship' | 'interview' | 'read'; title: string; help: string; courses: string[] }[] = [
  { id: 'ground-up', title: 'Learn from the ground up', help: 'The core path in order, JavaScript to full-stack CRUD.', courses: [] },
  { id: 'ship', title: 'Ship CRUD features better', help: 'Everyday feature work: edits, list screens, relationships, forms, data access, tests.',
    courses: ['crud-updates', 'crud-lists', 'crud-relations', 'forms-ux', 'data-access', 'testing-quality', 'debugging-craft', 'read-js', 'read-react', 'read-node'] },
  { id: 'read', title: 'Read and debug code faster', help: 'Traces, bug hunts and debugging technique in JS, TS, React and Node, then reviewing assistant-written code.',
    // c20: ai-assisted-dev retrieves read-node, read-codebase, testing-quality and auth-flows ideas.
    courses: ['read-js', 'read-ts', 'read-react', 'read-node', 'debugging-craft', 'read-codebase', 'ai-assisted-dev'] },
  // C R9: system design for CRUD roles first, then the method, the case library and critique, then coding patterns
  // and concept recall (Today follows this order strictly). architecture-decisions and distributed-data follow in
  // curriculum order; design-follow-ups is the reference that mock mode draws from.
  { id: 'interview', title: 'Prepare for interviews', help: 'System design for CRUD roles first, then the method, cases and critique, then coding patterns and concept recall.',
    courses: ['system-design-fundamentals', 'system-design-crud', 'design-leveling', 'design-mock-loops', 'critique-design', 'interview-coding', 'interview-concepts'] },
];
