import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import {
  loadContent,
  getCourses,
  getCourse,
  getLesson,
  getExercise,
  toPublic,
  exerciseCount,
  lessonLocation,
  lessonNeighbors,
  searchContent,
} from './content.ts';
import { recordReveal, recordHint, allProgress, stats, saveResume, setBookmark, isBookmarked, exerciseState, addProjectEvidence, DAILY_GOALS, setDailyGoal, getNote, saveNote, allNotes, NOTE_MAX_CHARS } from './db.ts';
import { learningOverview, skillCatalog, completeSubmission, scheduleReview, deferReview, gradeWritten, tagMissReason, MISS_REASONS } from './learning.ts';
import { activityStats, achievements, practiceSet } from './insights.ts';
// @ts-ignore - plain JS module shared with tooling
import { gradeCode, normalizeOutput, runSnippet } from './grade-core.mjs';
// @ts-ignore - plain JS module shared with tooling
import { INTERACTIVE_TYPES, gradeInteractive, optionOrder, solutionText, stepsToAuthored, stripCodeTicks } from './interactive-core.mjs';
import { trackFor } from '../shared/tracks.ts';
import type { Exercise, GradeResult, InteractiveExercise, MissReason, PracticeMode } from '../shared/types.ts';

/** Skill-check probes: a failed probe measures what the learner hasn't studied yet, so it schedules no review. */
const isProbe = (req: express.Request) => req.body?.context === 'check';
const isInteractive = (ex: Exercise): ex is InteractiveExercise => INTERACTIVE_TYPES.includes(ex.type);
const EXERCISE_TYPES = ['code', 'quiz', 'output', 'written', ...INTERACTIVE_TYPES] as string[];

const PORT = Number(process.env.PORT ?? 8020);
const app = express();
app.use(express.json({ limit: '256kb' }));

loadContent();

const progressById = () => new Map(allProgress().map((p) => [p.exercise_id, p]));
const isSolved = (progress: ReturnType<typeof progressById>, id: string) => progress.get(id)?.status === 'solved';

// ---- Courses ----

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, exercises: exerciseCount() });
});

app.get('/api/courses', (_req, res) => {
  const progress = progressById();
  const list = getCourses().map((c) => {
    const exercises = c.modules.flatMap((m) => m.lessons.flatMap((l) => l.exercises));
    const total = exercises.length;
    const solved = exercises.filter((ex) => isSolved(progress, ex.id)).length;
    return {
      id: c.id,
      order: c.order,
      track: trackFor(c),
      title: c.title,
      description: c.description,
      moduleCount: c.modules.length,
      types: [...new Set(exercises.map((ex) => ex.type))],
      total,
      solved,
    };
  });
  res.json(list);
});

app.get('/api/courses/:courseId', (req, res) => {
  const course = getCourse(req.params.courseId);
  if (!course) return res.status(404).json({ error: 'course not found' });
  const progress = progressById();
  res.json({
    id: course.id,
    title: course.title,
    description: course.description,
    modules: course.modules.map((m) => ({
      id: m.id,
      title: m.title,
      lessons: m.lessons.map((l) => ({
        id: l.id,
        title: l.title,
        total: l.exercises.length,
        solved: l.exercises.filter((e) => isSolved(progress, e.id)).length,
        types: [...new Set(l.exercises.map((e) => e.type))],
      })),
    })),
  });
});

app.get('/api/lessons/:courseId/:moduleId/:lessonId', (req, res) => {
  const { courseId, moduleId, lessonId } = req.params;
  const found = getLesson(courseId, moduleId, lessonId);
  if (!found) return res.status(404).json({ error: 'lesson not found' });
  const progress = progressById();
  res.json({
    courseTitle: found.courseTitle,
    moduleTitle: found.moduleTitle,
    ...lessonNeighbors(courseId, moduleId, lessonId),
    bookmarked: isBookmarked(courseId, moduleId, lessonId),
    lesson: {
      id: found.lesson.id,
      title: found.lesson.title,
      explanation: found.lesson.explanation,
      exercises: found.lesson.exercises.map((ex) => ({
        ...toPublic(ex),
        status: progress.get(ex.id)?.status ?? 'new',
        mastery: progress.get(ex.id)?.mastery ?? null,
      })),
    },
  });
});

// ---- Learning history and navigation ----

app.get('/api/learning', (_req, res) => res.json(learningOverview()));

app.get('/api/search', (req, res) => {
  if (typeof req.query.q !== 'string') return res.json([]);
  res.json(searchContent(req.query.q.slice(0, 300)));
});

app.post('/api/resume', (req, res) => {
  const { courseId, moduleId, lessonId, exerciseId } = req.body ?? {};
  if (![courseId, moduleId, lessonId].every((value) => typeof value === 'string') || (exerciseId !== undefined && typeof exerciseId !== 'string'))
    return res.status(400).json({ error: 'A valid lesson location is required.' });
  const location = lessonLocation(courseId, moduleId, lessonId, exerciseId);
  if (!location) return res.status(404).json({ error: 'lesson or exercise not found' });
  saveResume(location);
  res.json(location);
});

app.post('/api/bookmarks', (req, res) => {
  const { courseId, moduleId, lessonId, bookmarked } = req.body ?? {};
  if (![courseId, moduleId, lessonId].every((value) => typeof value === 'string') || typeof bookmarked !== 'boolean')
    return res.status(400).json({ error: 'A lesson location and bookmarked boolean are required.' });
  const location = lessonLocation(courseId, moduleId, lessonId);
  if (!location) return res.status(404).json({ error: 'lesson not found' });
  setBookmark(location, bookmarked);
  res.json({ bookmarked });
});

app.get('/api/exercise-state', (req, res) => {
  const exerciseId = req.query.exerciseId;
  if (typeof exerciseId !== 'string' || !getExercise(exerciseId)) return res.status(404).json({ error: 'exercise not found' });
  res.json(exerciseState(exerciseId));
});

app.post('/api/hint', (req, res) => {
  const ex = typeof req.body?.exerciseId === 'string' ? getExercise(req.body.exerciseId) : undefined;
  if (!ex) return res.status(404).json({ error: 'exercise not found' });
  recordHint(ex.id, ex.hints.length);
  if (ex.hints.length && !isProbe(req)) scheduleReview(ex, false, true);
  res.json(exerciseState(ex.id));
});

app.post('/api/project-evidence', (req, res) => {
  const { skillId, title, artifact, note } = req.body ?? {};
  if (typeof skillId !== 'string' || !skillCatalog().has(skillId)) return res.status(400).json({ error: 'Select a known skill.' });
  if ([title, artifact, note].some((value) => typeof value !== 'string' || !value.trim()))
    return res.status(400).json({ error: 'A title, artifact URL or path, and notes describing your demonstration are required.' });
  if (title.trim().length > 200 || artifact.trim().length > 2000 || note.trim().length > 10000)
    return res.status(400).json({ error: 'Keep the title under 200, artifact under 2000, and notes under 10000 characters.' });
  if (/^(?:javascript|data|vbscript):/i.test(artifact.trim())) return res.status(400).json({ error: 'Use a repository, document URL, or local file path for the artifact.' });
  res.status(201).json(addProjectEvidence(skillId, title.trim(), artifact.trim(), note.trim()));
});

app.post('/api/reviews/defer', (req, res) => {
  if (typeof req.body?.skillId !== 'string' || !deferReview(req.body.skillId)) return res.status(404).json({ error: 'review not found' });
  res.json({ ok: true });
});

// ---- Grading ----

app.post('/api/grade', async (req, res, next) => {
  try {
    const { exerciseId, code } = req.body as { exerciseId?: string; code?: string };
    if (!exerciseId || typeof code !== 'string')
      return res.status(400).json({ error: 'exerciseId and code required' });
    const ex = getExercise(exerciseId);
    if (!ex || ex.type !== 'code') return res.status(404).json({ error: 'code exercise not found' });
    const { pass, results, stdout, stderr } = await gradeCode(code, ex.language, ex.tests);
    const out: GradeResult = { pass, results, stdout, stderr, xpAwarded: 0 };
    if (pass) {
      out.explanation = ex.explanation;
      out.solution = ex.solution;
    }
    res.json(completeSubmission(ex, code, out, undefined, { probe: isProbe(req) }));
  } catch (error) { next(error); }
});

app.post('/api/grade-quiz', (req, res) => {
  const { exerciseId, answerIndex } = req.body as { exerciseId?: string; answerIndex?: number };
  const ex = exerciseId ? getExercise(exerciseId) : undefined;
  if (!ex || ex.type !== 'quiz') return res.status(404).json({ error: 'quiz not found' });
  if (!Number.isInteger(answerIndex) || answerIndex! < 0 || answerIndex! >= ex.options.length) return res.status(400).json({ error: 'A valid answerIndex is required.' });
  // answerIndex is a position in the shuffled public order (see optionOrder).
  const authored = (optionOrder(ex.id, ex.options.length) as number[])[answerIndex!];
  const pass = authored === ex.answerIndex;
  const out: GradeResult = {
    pass,
    results: [{ name: 'Your answer', pass, actual: stripCodeTicks(ex.options[authored]), message: pass ? undefined : 'That answer does not satisfy the prompt. Try again.' }],
    xpAwarded: 0,
  };
  if (pass) {
    out.explanation = ex.explanation;
  }
  res.json(completeSubmission(ex, String(answerIndex), out, undefined, { probe: isProbe(req) }));
});

app.post('/api/grade-output', (req, res) => {
  const { exerciseId, answer } = req.body as { exerciseId?: string; answer?: string };
  const ex = exerciseId ? getExercise(exerciseId) : undefined;
  if (!ex || ex.type !== 'output') return res.status(404).json({ error: 'exercise not found' });
  if (typeof answer !== 'string') return res.status(400).json({ error: 'answer required' });
  const pass = normalizeOutput(answer) === normalizeOutput(ex.expected);
  // Expected output is the entire answer for this exercise format. Once shown in
  // diagnostic feedback it must count as assistance on subsequent submissions.
  if (!pass) recordReveal(ex.id);
  const out: GradeResult = {
    pass,
    results: [
      { name: 'output matches', pass, input: ex.code, expected: ex.expected, actual: answer, operator: 'normalized equality', message: pass ? undefined : 'Output does not match. Trace through the code line by line.' },
    ],
    xpAwarded: 0,
  };
  if (pass) {
    out.explanation = ex.explanation;
  }
  res.json(completeSubmission(ex, answer, out, undefined, { probe: isProbe(req) }));
});

app.post('/api/grade-written', (req, res) => {
  const { exerciseId, answer, criteria } = req.body ?? {};
  const ex = typeof exerciseId === 'string' ? getExercise(exerciseId) : undefined;
  if (!ex || ex.type !== 'written') return res.status(404).json({ error: 'written exercise not found' });
  if (typeof answer !== 'string' || !Array.isArray(criteria) || criteria.some((id) => typeof id !== 'string'))
    return res.status(400).json({ error: 'An answer and an array of rubric criteria are required.' });
  res.json(completeSubmission(ex, answer, gradeWritten(ex, answer, criteria), undefined, { probe: isProbe(req) }));
});

app.post('/api/grade-interactive', (req, res) => {
  const { exerciseId, answer } = req.body ?? {};
  const ex = typeof exerciseId === 'string' ? getExercise(exerciseId) : undefined;
  if (!ex || !isInteractive(ex)) return res.status(404).json({ error: 'interactive exercise not found' });
  if (answer === undefined || JSON.stringify(answer).length > 20000) return res.status(400).json({ error: 'An answer is required.' });
  // Checkpoint answers arrive as positions in the shuffled public order.
  const graded = gradeInteractive(ex, ex.type === 'steps' ? stepsToAuthored(ex, answer) : answer) as Pick<GradeResult, 'pass' | 'results' | 'selfAssessed'>;
  const out: GradeResult = { ...graded, xpAwarded: 0 };
  if (out.pass) {
    out.explanation = ex.explanation;
    out.solution = solutionText(ex);
  }
  res.json(completeSubmission(ex, JSON.stringify(answer), out, undefined, { probe: isProbe(req) }));
});

app.post('/api/reveal', (req, res) => {
  const { exerciseId } = req.body as { exerciseId?: string };
  const ex = exerciseId ? getExercise(exerciseId) : undefined;
  if (!ex) return res.status(404).json({ error: 'exercise not found' });
  // Viewing the solution after solving is reference, not assistance: no reveal mark, no review.
  if (!isSolved(progressById(), ex.id)) {
    recordReveal(ex.id);
    if (!isProbe(req)) scheduleReview(ex, false, true);
  }
  if (ex.type === 'code' || ex.type === 'written') return res.json({ solution: ex.solution, explanation: ex.explanation });
  if (isInteractive(ex)) return res.json({ solution: solutionText(ex), explanation: ex.explanation });
  if (ex.type === 'quiz')
    return res.json({ solution: ex.options[ex.answerIndex], explanation: ex.explanation });
  return res.json({ solution: ex.expected, explanation: ex.explanation });
});

// ---- Run arbitrary scratch code (sandbox playground) ----
app.post('/api/run', async (req, res) => {
  const { code, language } = req.body as { code?: string; language?: 'js' | 'ts' };
  if (typeof code !== 'string') return res.status(400).json({ error: 'code required' });
  try {
    const r = await runSnippet(code, language === 'ts' ? 'ts' : 'js');
    res.json({ stdout: r.stdout, stderr: r.stderr, timedOut: r.timedOut, exitCode: r.exitCode, error: r.error });
  } catch (err: any) {
    res.status(500).json({ error: `Could not run the code: ${String(err?.message ?? err)}` });
  }
});

app.get('/api/stats', (_req, res) => {
  res.json({ ...stats(), totalExercises: exerciseCount() });
});

// ---- Insights: stats page, achievements, practice drills ----

app.get('/api/activity', (_req, res) => res.json(activityStats()));

app.get('/api/achievements', (_req, res) => res.json(achievements()));

const PRACTICE_MODES: PracticeMode[] = ['daily', 'unsolved', 'due', 'solved', 'any', 'check'];
app.get('/api/practice', (req, res) => {
  const { mode, courseId, difficulty, type, count, skill } = req.query as Record<string, string | undefined>;
  if (mode && !PRACTICE_MODES.includes(mode as PracticeMode)) return res.status(400).json({ error: `mode must be one of ${PRACTICE_MODES.join(', ')}` });
  if (difficulty && !['1', '2', '3'].includes(difficulty)) return res.status(400).json({ error: 'difficulty must be 1, 2, or 3' });
  if (type && !EXERCISE_TYPES.includes(type)) return res.status(400).json({ error: `type must be one of ${EXERCISE_TYPES.join(', ')}` });
  if (courseId && !getCourse(courseId)) return res.status(404).json({ error: 'course not found' });
  if (mode === 'check' && !courseId) return res.status(400).json({ error: 'a skill check needs a courseId' });
  if (skill && !skillCatalog().has(skill)) return res.status(404).json({ error: 'skill not found' });
  res.json(practiceSet({ mode: mode as PracticeMode | undefined, courseId, difficulty: difficulty ? Number(difficulty) : undefined, type, skill, count: count ? Number(count) || 10 : 10 }));
});

// ---- Daily goal ----
app.post('/api/daily-goal', (req, res) => {
  const goal = req.body?.goal;
  if (!(DAILY_GOALS as readonly number[]).includes(goal)) return res.status(400).json({ error: `goal must be one of ${DAILY_GOALS.join(', ')}` });
  setDailyGoal(goal);
  res.json({ dailyGoal: goal });
});

// ---- Lesson notes ----
function noteTitles(courseId: string, moduleId: string, lessonId: string) {
  const course = getCourse(courseId);
  const mod = course?.modules.find((m) => m.id === moduleId);
  const lesson = mod?.lessons.find((l) => l.id === lessonId);
  if (!lesson) return null;
  // Position of the lesson in the whole course, so notes can be listed in curriculum order.
  const lessonOrder = course!.modules.flatMap((m) => m.lessons.map((l) => `${m.id}/${l.id}`)).indexOf(`${moduleId}/${lessonId}`);
  return { courseTitle: course!.title, courseOrder: course!.order, lessonTitle: lesson.title, lessonOrder };
}

app.get('/api/notes', (_req, res) => {
  res.json(allNotes().map((note) => {
    const titles = noteTitles(note.courseId, note.moduleId, note.lessonId);
    return { ...note, courseTitle: titles?.courseTitle ?? note.courseId, courseOrder: titles?.courseOrder ?? Number.MAX_SAFE_INTEGER, lessonTitle: titles?.lessonTitle ?? note.lessonId, lessonOrder: titles?.lessonOrder ?? Number.MAX_SAFE_INTEGER, missing: !titles };
  }));
});

app.get('/api/notes/:courseId/:moduleId/:lessonId', (req, res) => {
  const { courseId, moduleId, lessonId } = req.params;
  if (!noteTitles(courseId, moduleId, lessonId)) return res.status(404).json({ error: 'lesson not found' });
  res.json(getNote(courseId, moduleId, lessonId) ?? { courseId, moduleId, lessonId, body: '', updatedAt: null });
});

app.put('/api/notes/:courseId/:moduleId/:lessonId', (req, res) => {
  const { courseId, moduleId, lessonId } = req.params;
  const body = req.body?.body;
  if (typeof body !== 'string') return res.status(400).json({ error: 'body must be a string' });
  if (body.length > NOTE_MAX_CHARS) return res.status(400).json({ error: `notes are limited to ${NOTE_MAX_CHARS.toLocaleString()} characters` });
  // Clearing is always allowed, so notes left behind by a removed lesson can still be deleted.
  if (body.trim() && !noteTitles(courseId, moduleId, lessonId)) return res.status(404).json({ error: 'lesson not found' });
  res.json(saveNote(courseId, moduleId, lessonId, body) ?? { courseId, moduleId, lessonId, body: '', updatedAt: null });
});

app.post('/api/miss-reason', (req, res) => {
  const { submissionId, reason } = req.body ?? {};
  if (!Number.isInteger(submissionId) || !MISS_REASONS.includes(reason)) return res.status(400).json({ error: `submissionId and a reason (${MISS_REASONS.join(', ')}) are required` });
  const result = tagMissReason(submissionId, reason as MissReason);
  if ('error' in result) return res.status(result.status).json({ error: result.error });
  res.json(result);
});

const errorHandler: express.ErrorRequestHandler = (error, _req, res, _next) => {
  console.error('[api]', error);
  const status = typeof error?.status === 'number' && error.status >= 400 && error.status < 500 ? error.status : 500;
  res.status(status).json({ error: status === 500 ? 'The request could not be completed. Please retry; previous submissions remain in history.' : String(error?.message ?? 'Invalid request.') });
};
app.use(errorHandler);

// ---- Static client (production build) ----
const dist = path.resolve('client/dist');
if (fs.existsSync(dist)) {
  const indexHtml = path.join(dist, 'index.html');
  app.use(express.static(dist, {
    setHeaders: (res, filePath) => {
      // Vite emits content-hashed file names under assets/, so they never change in place.
      const relative = path.relative(dist, filePath);
      if (relative.split(path.sep)[0] === 'assets') res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      else if (relative === 'index.html') res.setHeader('Cache-Control', 'no-cache');
    },
  }));
  // A missing asset or file (e.g. a stale hashed bundle after a rebuild) is a real 404, not the app shell.
  app.use((req, res, next) => {
    if ((req.method === 'GET' || req.method === 'HEAD') && !req.path.startsWith('/api/') && (req.path.startsWith('/assets/') || /\.[a-z0-9]+$/i.test(req.path)))
      return res.status(404).type('text/plain').send('Not found');
    next();
  });
  // Client-side routes (/course/x, /lesson/a/b/c) have no extension and get the app shell.
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(indexHtml, { headers: { 'Cache-Control': 'no-cache' } }));
}

app.listen(PORT, () => {
  console.log(`BootForge server on http://localhost:${PORT}`);
});
