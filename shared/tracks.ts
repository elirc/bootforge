// Dashboard sections. Courses 33 and later declare `track` in their spec; COURSE_TRACKS below places the
// courses whose builds have none (17-32) and the ones re-homed in the 2026-11 restructure, and wins over a
// spec's own value so the whole grouping can be read in one place. Orders 1-16 are the core path; anything
// else unplaced lands in "More courses", which the dashboard hides while it is empty.

export interface Track { id: string; title: string; help: string }

export const TRACKS: Track[] = [
  { id: 'core', title: 'Core path', help: 'JavaScript to full-stack CRUD, in order.' },
  { id: 'crud-craft', title: 'CRUD feature craft', help: 'Upskilling for working engineers: the everyday features of a CRUD web app (edits, list screens, relationships) built the way production code needs them.' },
  { id: 'code-reading', title: 'Code reading & bug hunts', help: 'A method for reading unfamiliar code, then real 20–100 line JavaScript, TypeScript, React and Node: step-through traces from real runs, code maps, and bugs with their fixes shown as diffs.' },
  { id: 'frontend', title: 'Frontend craft', help: 'Accessible HTML, layout, the DOM, forms, client state, React patterns, and routing.' },
  { id: 'backend', title: 'Backend depth', help: 'Web security, advanced SQL, API design, caching, code structure, real-time, auth flows, data access, background jobs, files, integrations, and LLM features.' },
  { id: 'tooling', title: 'Testing & delivery', help: 'Testing, git, the Node toolchain, deployment, debugging, testing real apps, working with AI assistants, and getting a ticket to a merged PR.' },
  { id: 'js-depth', title: 'JavaScript depth', help: 'Regex and text processing, dates and time, iterators and functional patterns: more depth in language skills the core path introduces.' },
  { id: 'projects', title: 'Guided projects', help: 'Build complete apps step by step, combining everything so far.' },
  { id: 'system-design', title: 'System design', help: 'Building blocks, classic and CRUD case studies, and interview practice: how the pieces you have built combine into systems at scale.' },
  { id: 'architecture', title: 'Architecture interviews', help: 'Mid & senior system design and architecture loops for CRUD web roles: defend decisions, survive follow-ups, and run full mocks.' },
  { id: 'interview', title: 'Coding & behavioral interviews', help: 'Algorithms and coding patterns, web concept recall, and behavioral rounds.' },
  { id: 'more', title: 'More courses', help: 'Courses not yet placed in a track.' },
];

/** Course homes (2026-11 restructure, seat 2 section 5). The old "Electives" bucket is dissolved into these. */
const COURSE_TRACKS: Record<string, string> = {
  'regex-text': 'js-depth', 'dates-formatting': 'js-depth', 'functional-patterns': 'js-depth',
  'algorithms': 'interview',
  'testing-quality': 'tooling',
  'security-auth': 'backend', 'sql-advanced': 'backend', 'api-design': 'backend',
  'performance-caching': 'backend', 'design-patterns': 'backend', 'realtime-events': 'backend',
  'web-a11y-html': 'frontend',
  'system-design-fundamentals': 'system-design', 'system-design-case-studies': 'system-design',
  'system-design-crud': 'system-design', 'system-design-crud-cases': 'system-design',
  'code-reading': 'code-reading',
};

export function trackFor(course: { id: string; order: number; track?: string }): string {
  const home = COURSE_TRACKS[course.id];
  if (home) return home;
  if (course.track && TRACKS.some((t) => t.id === course.track)) return course.track;
  if (course.order <= 16) return 'core';
  return course.id.startsWith('system-design') ? 'system-design' : 'more';
}

/** Display metadata for every exercise type, used by the study modes page, badges, and filters. */
export const METHODS: { type: string; label: string; icon: string; method: string; blurb: string }[] = [
  { type: 'code', label: 'Code', icon: '⌨', method: 'Deliberate practice', blurb: 'Write real code and run it against tests.' },
  { type: 'quiz', label: 'Quiz', icon: '❓', method: 'Retrieval practice', blurb: 'Pick the right answer from plausible options.' },
  { type: 'output', label: 'Predict the output', icon: '🔮', method: 'Code tracing', blurb: 'Trace code in your head and predict what it prints.' },
  { type: 'flashcard', label: 'Flashcards', icon: '🃏', method: 'Spaced recall', blurb: 'Recall the answer before you flip: type it when the card asks, otherwise rate yourself honestly.' },
  { type: 'parsons', label: 'Parsons problems', icon: '🧩', method: 'Structure first', blurb: 'Arrange scrambled lines into a working program; skip the distractors.' },
  { type: 'fill', label: 'Fill in the blanks', icon: '✏️', method: 'Completion problems', blurb: 'Complete partially written code or definitions.' },
  { type: 'spot', label: 'Spot the bug', icon: '🐞', method: 'Error detection', blurb: 'Read carefully and click the line that causes the failure.' },
  { type: 'match', label: 'Matching', icon: '🔗', method: 'Concept mapping', blurb: 'Connect terms, symptoms, and tools to what they mean.' },
  { type: 'steps', label: 'Worked examples', icon: '👣', method: 'Guided walkthroughs', blurb: 'Follow an expert solution step by step and predict each next move.' },
  { type: 'written', label: 'Written reviews', icon: '📝', method: 'Self-explanation', blurb: 'Explain your reasoning, then assess it against a rubric.' },
  { type: 'estimate', label: 'Estimates', icon: '📏', method: 'Fermi estimation', blurb: 'Write down your assumptions, then commit to a number and a unit. Within 2x passes.' },
  { type: 'diagram', label: 'Design diagrams', icon: '🗺️', method: 'Design by construction', blurb: 'Wire components with sync and async calls; checks prove where reads and writes really go.' },
  { type: 'interview', label: 'Mock interviews', icon: '🎙️', method: 'Scripted interviewing', blurb: 'Ask the clarifying questions that matter, then handle pushback. Scored per dimension.' },
  { type: 'calibrate', label: 'Calibration', icon: '⚖️', method: 'Calibrated judgement', blurb: 'Score sample answers against a rubric; pass within one point of the reference.' },
  { type: 'review', label: 'Code review', icon: '🔍', method: 'Review practice', blurb: 'Flag the lines in a diff that need a comment, and name each issue.' },
];
export const methodFor = (type: string) => METHODS.find((m) => m.type === type);
