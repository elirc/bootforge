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
} from './content.ts';
import { recordAttempt, recordSolve, recordReveal, allProgress, stats } from './db.ts';
// @ts-ignore - plain JS module shared with tooling
import { gradeCode, normalizeOutput } from './grade-core.mjs';
import type { GradeResult } from '../shared/types.ts';

const PORT = Number(process.env.PORT ?? 8020);
const app = express();
app.use(express.json({ limit: '256kb' }));

loadContent();

// ---- Courses ----

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, exercises: exerciseCount() });
});

app.get('/api/courses', (_req, res) => {
  const progress = new Map(allProgress().map((p) => [p.exercise_id, p.status]));
  const list = getCourses().map((c) => {
    let total = 0;
    let solved = 0;
    for (const m of c.modules)
      for (const l of m.lessons)
        for (const ex of l.exercises) {
          total++;
          if (progress.get(ex.id) === 'solved') solved++;
        }
    return {
      id: c.id,
      order: c.order,
      title: c.title,
      description: c.description,
      moduleCount: c.modules.length,
      total,
      solved,
    };
  });
  res.json(list);
});

app.get('/api/courses/:courseId', (req, res) => {
  const course = getCourse(req.params.courseId);
  if (!course) return res.status(404).json({ error: 'course not found' });
  const progress = new Map(allProgress().map((p) => [p.exercise_id, p.status]));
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
        solved: l.exercises.filter((e) => progress.get(e.id) === 'solved').length,
      })),
    })),
  });
});

app.get('/api/lessons/:courseId/:moduleId/:lessonId', (req, res) => {
  const { courseId, moduleId, lessonId } = req.params;
  const found = getLesson(courseId, moduleId, lessonId);
  if (!found) return res.status(404).json({ error: 'lesson not found' });
  const progress = new Map(allProgress().map((p) => [p.exercise_id, p.status]));
  res.json({
    courseTitle: found.courseTitle,
    moduleTitle: found.moduleTitle,
    lesson: {
      id: found.lesson.id,
      title: found.lesson.title,
      explanation: found.lesson.explanation,
      exercises: found.lesson.exercises.map((ex) => ({
        ...toPublic(ex),
        status: progress.get(ex.id) ?? 'new',
      })),
    },
  });
});

// ---- Grading ----

app.post('/api/grade', async (req, res) => {
  const { exerciseId, code } = req.body as { exerciseId?: string; code?: string };
  if (!exerciseId || typeof code !== 'string')
    return res.status(400).json({ error: 'exerciseId and code required' });
  const ex = getExercise(exerciseId);
  if (!ex || ex.type !== 'code') return res.status(404).json({ error: 'code exercise not found' });
  recordAttempt(exerciseId);
  const { pass, results } = await gradeCode(code, ex.language, ex.tests);
  const out: GradeResult = { pass, results, xpAwarded: 0 };
  if (pass) {
    out.xpAwarded = recordSolve(exerciseId, ex.xp);
    out.explanation = ex.explanation;
    out.solution = ex.solution;
  }
  res.json(out);
});

app.post('/api/grade-quiz', (req, res) => {
  const { exerciseId, answerIndex } = req.body as { exerciseId?: string; answerIndex?: number };
  const ex = exerciseId ? getExercise(exerciseId) : undefined;
  if (!ex || ex.type !== 'quiz') return res.status(404).json({ error: 'quiz not found' });
  if (typeof answerIndex !== 'number') return res.status(400).json({ error: 'answerIndex required' });
  recordAttempt(ex.id);
  const pass = answerIndex === ex.answerIndex;
  const out: GradeResult = {
    pass,
    results: [{ name: 'correct answer', pass, message: pass ? undefined : 'Not quite — try again.' }],
    xpAwarded: 0,
  };
  if (pass) {
    out.xpAwarded = recordSolve(ex.id, ex.xp);
    out.explanation = ex.explanation;
  }
  res.json(out);
});

app.post('/api/grade-output', (req, res) => {
  const { exerciseId, answer } = req.body as { exerciseId?: string; answer?: string };
  const ex = exerciseId ? getExercise(exerciseId) : undefined;
  if (!ex || ex.type !== 'output') return res.status(404).json({ error: 'exercise not found' });
  if (typeof answer !== 'string') return res.status(400).json({ error: 'answer required' });
  recordAttempt(ex.id);
  const pass = normalizeOutput(answer) === normalizeOutput(ex.expected);
  const out: GradeResult = {
    pass,
    results: [
      { name: 'output matches', pass, message: pass ? undefined : 'Output does not match. Trace through the code line by line.' },
    ],
    xpAwarded: 0,
  };
  if (pass) {
    out.xpAwarded = recordSolve(ex.id, ex.xp);
    out.explanation = ex.explanation;
  }
  res.json(out);
});

app.post('/api/reveal', (req, res) => {
  const { exerciseId } = req.body as { exerciseId?: string };
  const ex = exerciseId ? getExercise(exerciseId) : undefined;
  if (!ex) return res.status(404).json({ error: 'exercise not found' });
  recordReveal(ex.id);
  if (ex.type === 'code') return res.json({ solution: ex.solution, explanation: ex.explanation });
  if (ex.type === 'quiz')
    return res.json({ solution: ex.options[ex.answerIndex], explanation: ex.explanation });
  return res.json({ solution: ex.expected, explanation: ex.explanation });
});

// ---- Run arbitrary scratch code (sandbox playground) ----
app.post('/api/run', async (req, res) => {
  const { code, language } = req.body as { code?: string; language?: 'js' | 'ts' };
  if (typeof code !== 'string') return res.status(400).json({ error: 'code required' });
  // @ts-ignore - plain JS module shared with tooling
  const { runSnippet } = await import('./grade-core.mjs');
  try {
    const r = await runSnippet(code, language === 'ts' ? 'ts' : 'js');
    res.json({ stdout: r.stdout, stderr: r.stderr, timedOut: r.timedOut });
  } catch (err: any) {
    res.json({ stdout: '', stderr: String(err?.message ?? err), timedOut: false });
  }
});

app.get('/api/stats', (_req, res) => {
  res.json({ ...stats(), totalExercises: exerciseCount() });
});

// ---- Static client (production build) ----
const dist = path.resolve('client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`BootForge server on http://localhost:${PORT}`);
});
