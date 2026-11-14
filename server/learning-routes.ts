// Routes for the wave-15 learning engine (e1-engine): review queues, lesson mastery, "Surprised? Here is why".
import type express from 'express';
import { cardsDue, dueReviews, explainMiss, firstLineOf, helpOptions, lessonMastery, recodeStarter, redoQueue, reviewForecast } from './learning.ts';
import { getExercise } from './content.ts';
import { attachIdeaListeners, keyIdeasForCourse, keySkills, selfCheckIdea } from './ideas.ts';
import { finishRun, generatedSet, startRun } from './ideas.ts';
import type { GeneratedSet, GeneratedSetKind } from '../shared/types.ts';

const SET_KINDS: readonly string[] = ['checkpoint', 'course-review', 'warmup'];
import { ideaDrill } from './path.ts';
import { onStepPassed } from './projects.ts';

const EXERCISE_TYPE = /^[a-z-]{2,20}$/;
/**
 * int1 (k3 request): a set's `recode` items carry `starter` (recodeStarter: signatures with empty bodies), so a run
 * opens a truly blank editor instead of the exercise's authored starter. Added on the way out, never stored with the run.
 */
export function withRecodeStarters<T extends GeneratedSet | undefined>(set: T): T {
  if (!set) return set;
  return { ...set, items: set.items.map((item) => {
    if (item.mode !== 'recode') return item;
    const ex = getExercise(item.exerciseId);
    return ex && ex.type === 'code' ? { ...item, starter: recodeStarter(ex) } : item;
  }) };
}

/**
 * k2: GET /api/drill?ideas=<id,id>[&type=&difficulty=&count=]: the drill set limited to servable items of those key
 * ideas. Registered in index.ts before the plain drill route; without `ideas` it passes the request on.
 */
export const ideaDrillRoute: express.RequestHandler = (req, res, next) => {
  if (typeof req.query.ideas !== 'string') return next();
  const ids = req.query.ideas.split(',').map((id) => id.trim()).filter(Boolean).slice(0, 50);
  if (!ids.length) return res.status(400).json({ error: 'ideas must list key idea ids, comma-separated' });
  const { type, difficulty, count } = req.query as Record<string, string | undefined>;
  if (difficulty && !['1', '2', '3'].includes(difficulty)) return res.status(400).json({ error: 'difficulty must be 1, 2, or 3' });
  if (type && !EXERCISE_TYPE.test(type)) return res.status(400).json({ error: 'type is not an exercise type' });
  res.json(ideaDrill(ids, { type, difficulty: difficulty ? Number(difficulty) : undefined, count: count ? Number(count) || 10 : 10 }));
};

export function registerEngineV2Routes(app: express.Express): void {
  // k2: passed project steps credit their key ideas.
  attachIdeaListeners(onStepPassed);

  /** k2: a course's key ideas by module, with each idea's state for this learner. */
  app.get('/api/key-ideas/:courseId', (req, res) => {
    const view = keyIdeasForCourse(req.params.courseId);
    if (!view) return res.status(404).json({ error: 'course not found' });
    res.json(view);
  });

  /** k2: the key skills page: ideas grouped by track, course and module; "Core path: n/m must-keep ideas mastered". */
  app.get('/api/key-skills', (_req, res) => res.json(keySkills()));

  /** k2: rate the self-check card of an all-written key idea after revealing its model answer. */
  app.post('/api/key-ideas/self-check', (req, res) => {
    const { ideaId, rating } = req.body ?? {};
    if (typeof ideaId !== 'string' || (rating !== 'again' && rating !== 'good')) return res.status(400).json({ error: "ideaId and a rating ('again' or 'good') are required" });
    const out = selfCheckIdea(ideaId, rating);
    if (!out) return res.status(404).json({ error: 'No review item for this key idea yet.' });
    res.json(out);
  });

  // k4: generated sets (module checkpoint, course review, warm-up) and their runs. Contracts: opus55review/impl/k4.md.
  app.get('/api/checkpoint/:courseId/:moduleId', (req, res) => {
    const set = generatedSet('checkpoint', req.params.courseId, req.params.moduleId);
    if (!set) return res.status(404).json({ error: 'course or module not found' });
    res.json(withRecodeStarters(set));
  });
  app.get('/api/course-review/:courseId', (req, res) => {
    const set = generatedSet('course-review', req.params.courseId);
    if (!set) return res.status(404).json({ error: 'course not found' });
    res.json(withRecodeStarters(set));
  });
  app.get('/api/warmup/:courseId', (req, res) => {
    const set = generatedSet('warmup', req.params.courseId);
    if (!set) return res.status(404).json({ error: 'course not found' });
    res.json(withRecodeStarters(set));
  });
  app.post('/api/generated-runs', (req, res) => {
    const { kind, courseId, moduleId } = req.body ?? {};
    if (typeof kind !== 'string' || !SET_KINDS.includes(kind)) return res.status(400).json({ error: "kind must be 'checkpoint', 'course-review' or 'warmup'" });
    if (typeof courseId !== 'string' || !courseId) return res.status(400).json({ error: 'courseId required' });
    if (kind === 'checkpoint' && (typeof moduleId !== 'string' || !moduleId)) return res.status(400).json({ error: 'moduleId required for a checkpoint' });
    const out = startRun(kind as GeneratedSetKind, courseId, typeof moduleId === 'string' ? moduleId : undefined);
    res.status(out.status).json({ ...out.body, set: withRecodeStarters(out.body.set) });
  });
  app.post('/api/generated-runs/:runId/finish', (req, res) => {
    const runId = Number(req.params.runId);
    const out = Number.isInteger(runId) && runId > 0 ? finishRun(runId) : null;
    if (!out) return res.status(404).json({ error: 'run not found' });
    res.json(out);
  });

  /** The true review queue: due reviews (not cards), due cards (incl. today's new ones), redos, and a 14-day forecast. */
  app.get('/api/reviews/queue', (_req, res) => {
    const now = new Date();
    res.json({ reviews: dueReviews(now), cards: cardsDue(now), redo: redoQueue(now), forecast: reviewForecast(14, now) });
  });

  app.get('/api/lesson-mastery/:courseId/:moduleId/:lessonId', (req, res) => {
    const { courseId, moduleId, lessonId } = req.params;
    const state = lessonMastery(`${courseId}/${moduleId}/${lessonId}`);
    if (!state) return res.status(404).json({ error: 'lesson not found or it has no core set' });
    res.json(state);
  });

  /** Hint ladder, last rungs: whether a first line can be shown, and the lesson's Parsons version of the exercise. */
  app.get('/api/help-options', (req, res) => {
    const out = typeof req.query.exerciseId === 'string' ? helpOptions(req.query.exerciseId) : null;
    if (!out) return res.status(404).json({ error: 'exercise not found' });
    res.json(out);
  });

  /** "Show the first line" of a solution. Counts as help, like a hint. */
  app.post('/api/first-line', (req, res) => {
    const line = typeof req.body?.exerciseId === 'string' ? firstLineOf(req.body.exerciseId) : null;
    if (line === null) return res.status(404).json({ error: 'No first line is available for this exercise.' });
    res.json({ line });
  });

  /** After a confident miss: the explanation. Reading it counts as help (the next pass is assisted). */
  app.post('/api/explain-miss', (req, res) => {
    const exerciseId = req.body?.exerciseId;
    if (typeof exerciseId !== 'string') return res.status(400).json({ error: 'exerciseId required' });
    const out = explainMiss(exerciseId);
    if (!out) return res.status(404).json({ error: 'No confident miss to explain for this exercise.' });
    res.json(out);
  });
}
