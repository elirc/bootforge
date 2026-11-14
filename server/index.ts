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
  getDeepDive,
} from './content.ts';
import { recordReveal, recordHint, allProgress, stats, saveResume, setBookmark, isBookmarked, exerciseState, addProjectEvidence, DAILY_GOALS, setDailyGoal, getNote, saveNote, allNotes, NOTE_MAX_CHARS, getProfile, setProfile, clearProfile, PROFILE_GOALS, PROFILE_LEVELS, knownLessons, setLessonKnown, backupDatabase, listBackups, exportData, importData, seenBadges, rememberBadges, setOnboardingPending } from './db.ts';
import { today, nextAfter, courseCore, lessonEntry, lessonOfExercise, lessonProgress, allLessons, progressMap } from './path.ts';
import { dailySession, finishSession, weeklyReview, finishWeekly, drillCounts, appendNote } from './path.ts';
import { registerProjects } from './projects.ts';
import { registerEngineRoutes } from './engine-routes.ts';
import { registerMock } from './mock.ts'; // m-mock: /api/mock
import { registerItemStats } from './analytics.ts'; // v-grader: /api/item-stats
import { learningOverview, skillCatalog, completeSubmission, scheduleReview, deferReview, gradeWritten, tagMissReason, MISS_REASONS, cleanupReviews } from './learning.ts';
import { registerEngineV2Routes, ideaDrillRoute } from './learning-routes.ts';
import { runGradeOptions } from './ideas.ts'; // k4: grade requests during a generated-set run
import { activityStats, achievements, practiceSet } from './insights.ts';
// @ts-ignore - plain JS module shared with tooling
import { gradeCode, normalizeOutput, runSnippet } from './grade-core.mjs';
// @ts-ignore - plain JS module shared with tooling
import { INTERACTIVE_TYPES, gradeInteractive, optionOrder, solutionText, stepsToAuthored, stripCodeTicks } from './interactive-core.mjs';
import { trackFor } from '../shared/tracks.ts';
import type { Course, Exercise, GradeResult, InteractiveExercise, MissReason, PracticeMode } from '../shared/types.ts';

/** Skill-check probes: a failed probe measures what the learner hasn't studied yet, so it schedules no review. */
const isProbe = (req: express.Request) => req.body?.context === 'check';
const isInteractive = (ex: Exercise): ex is InteractiveExercise => INTERACTIVE_TYPES.includes(ex.type);
const EXERCISE_TYPES = ['code', 'quiz', 'output', 'written', ...INTERACTIVE_TYPES] as string[];

const PORT = Number(process.env.PORT ?? 8020);
const app = express();
// Imports carry a whole learning history; everything else stays small.
app.use('/api/import', express.json({ limit: '50mb' }));
app.use(express.json({ limit: '256kb' }));

loadContent();

const progressById = () => new Map(allProgress().map((p) => [p.exercise_id, p]));
const isSolved = (progress: ReturnType<typeof progressById>, id: string) => progress.get(id)?.status === 'solved';



/** Card text: the authored summary, else the first sentence of the description. */
const summaryOf = (course: { summary?: string; description: string }) => course.summary ?? (/^(.+?[.!?])(?:\s|$)/.exec(course.description)?.[1] ?? course.description);

/**
 * Saves a graded submission and reports the moments it caused (lesson finished, level up, daily goal reached,
 * badges earned), so the client can celebrate without extra requests.
 */
function recordGrade(ex: Exercise, answer: string, out: GradeResult, req: express.Request): GradeResult {
  // e1-engine: 'review' context (blank-editor review/redo) and the Sure/Not sure tap travel with every grade request.
  // k4: `origin: 'run:<id>'` of an open checkpoint/review/warm-up run is stored on the submission (runGradeOptions).
  const options = runGradeOptions(ex.id, req.body?.origin, out.pass, { probe: isProbe(req), context: req.body?.context === 'review' ? 'review' as const : undefined,
    confidence: req.body?.confidence === 'sure' || req.body?.confidence === 'unsure' ? req.body.confidence as 'sure' | 'unsure' : undefined });
  // A miss causes no moments: skip the before/after bookkeeping entirely.
  if (!out.pass) return completeSubmission(ex, answer, out, undefined, options);
  const before = stats();
  const entry = lessonOfExercise(ex.id);
  const wasComplete = entry ? lessonProgress(entry, progressMap(), knownLessons()).complete : false;
  const saved = completeSubmission(ex, answer, out, undefined, options);
  if (!saved.pass) return saved;
  const after = stats();
  // Finishing a lesson and extending the streak do not depend on XP (an assisted solve earns none).
  if (after.streak > before.streak) saved.streakExtended = after.streak;
  if (entry && !wasComplete && lessonProgress(entry, progressMap(), knownLessons()).complete) saved.lessonCompleted = true;
  if (saved.xpAwarded) {
    if (after.level > before.level) saved.leveledUp = after.level;
    if (after.dailyGoal > 0 && before.todayXp < after.dailyGoal && after.todayXp >= after.dailyGoal) saved.goalReached = true;
  }
  // Badges already announced are remembered, so this is one scan per pass instead of a before/after pair.
  const earned = achievements().filter((badge) => badge.earned);
  // First pass with this record: a learner with history already holds their badges (nothing to announce);
  // a brand-new learner starts from none.
  const known = seenBadges() ?? (before.solved > 0 ? earned.map((badge) => badge.id) : []);
  if (seenBadges() === null) rememberBadges(known);
  const fresh = earned.filter((badge) => !known.includes(badge.id));
  if (fresh.length) {
    saved.newAchievements = fresh.map((badge) => ({ id: badge.id, title: badge.title, icon: badge.icon }));
    rememberBadges([...known, ...fresh.map((badge) => badge.id)]);
  }
  return saved;
}

// ---- Courses ----

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, exercises: exerciseCount() });
});

app.get('/api/courses', (_req, res) => {
  const progress = progressById();
  const known = knownLessons();
  const list = getCourses().map((c) => {
    const core = courseCore(c, progress, known);
    const exercises = c.modules.flatMap((m) => m.lessons.flatMap((l) => l.exercises));
    const total = exercises.length;
    const solved = exercises.filter((ex) => isSolved(progress, ex.id)).length;
    return {
      id: c.id,
      order: c.order,
      track: trackFor(c),
      title: c.title,
      description: c.description,
      summary: summaryOf(c),
      prerequisites: c.prerequisites ?? [],
      moduleCount: c.modules.length,
      coreTotal: core.coreTotal,
      coreSolved: core.coreSolved,
      lessons: core.lessons,
      lessonsDone: core.lessonsDone,
      minutesLeft: core.minutesLeft,
      types: [...new Set(exercises.map((ex) => ex.type))],
      total,
      solved,
      archived: archiveInfo(c),
    };
  });
  res.json(list);
});

/** Archive details for a course, with the replacement courses' titles; null for courses on the path. */
function archiveInfo(course: Course) {
  if (!course.archived) return null;
  return {
    reason: course.archived.reason, date: course.archived.date ?? null,
    replacedBy: course.archived.replacedBy.flatMap((id) => { const c = getCourse(id); return c ? [{ id: c.id, title: c.title }] : []; }),
  };
}

app.get('/api/courses/:courseId', (req, res) => {
  const course = getCourse(req.params.courseId);
  if (!course) return res.status(404).json({ error: 'course not found' });
  const progress = progressById();
  const known = knownLessons();
  const core = courseCore(course, progress, known);
  res.json({
    id: course.id,
    order: course.order,
    track: trackFor(course),
    title: course.title,
    description: course.description,
    outcomes: course.outcomes ?? [],
    prerequisites: (course.prerequisites ?? []).flatMap((id) => { const c = getCourse(id); return c ? [{ id: c.id, title: c.title }] : []; }),
    coreTotal: core.coreTotal,
    coreSolved: core.coreSolved,
    minutesLeft: core.minutesLeft,
    archived: archiveInfo(course),
    modules: course.modules.map((m) => ({
      id: m.id,
      title: m.title,
      // A module of optional drills (the practice lab) has no core lessons.
      optional: m.lessons.every((l) => !lessonEntry(course.id, m.id, l.id)?.core.length),
      lessons: m.lessons.map((l) => {
        const state = lessonProgress(lessonEntry(course.id, m.id, l.id)!, progress, known);
        return { id: l.id, title: l.title, ...state, types: [...new Set(l.exercises.map((e) => e.type))] };
      }),
    })),
  });
});

app.get('/api/lessons/:courseId/:moduleId/:lessonId', (req, res) => {
  const { courseId, moduleId, lessonId } = req.params;
  const found = getLesson(courseId, moduleId, lessonId);
  if (!found) return res.status(404).json({ error: 'lesson not found' });
  const progress = progressById();
  const entry = lessonEntry(courseId, moduleId, lessonId)!;
  res.json({
    kind: entry.kind,
    known: knownLessons().has(entry.key),
    courseTitle: found.courseTitle,
    moduleTitle: found.moduleTitle,
    ...lessonNeighbors(courseId, moduleId, lessonId),
    pathNext: nextAfter(entry, progress, knownLessons()),
    bookmarked: isBookmarked(courseId, moduleId, lessonId),
    lesson: {
      id: found.lesson.id,
      title: found.lesson.title,
      goal: found.lesson.goal ?? null,
      explanation: found.lesson.explanation,
      // Optional in-depth notes behind the lesson's "Go deeper" button (content/deep/<course>.json).
      deep: getDeepDive(courseId, moduleId, lessonId),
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
    const { pass, results, stdout, stderr } = await gradeCode(code, ex.language, ex.tests, ex);
    const out: GradeResult = { pass, results, stdout, stderr, xpAwarded: 0 };
    if (pass) {
      out.explanation = ex.explanation;
      out.solution = ex.solution;
    }
    res.json(recordGrade(ex, code, out, req));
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
  res.json(recordGrade(ex, String(answerIndex), out, req));
});

app.post('/api/grade-output', (req, res) => {
  const { exerciseId, answer } = req.body as { exerciseId?: string; answer?: string };
  const ex = exerciseId ? getExercise(exerciseId) : undefined;
  if (!ex || ex.type !== 'output') return res.status(404).json({ error: 'exercise not found' });
  if (typeof answer !== 'string') return res.status(400).json({ error: 'answer required' });
  const pass = normalizeOutput(answer) === normalizeOutput(ex.expected);
  // The expected output is the whole answer, so a miss does not show it: the learner can try again for full
  // credit, and sees the expected output only by choosing Reveal (which counts as assistance).
  const lines = (text: string) => normalizeOutput(text).split('\n').length;
  const hint = pass ? undefined : lines(answer) !== lines(ex.expected)
    ? `Output does not match: you wrote ${lines(answer)} line${lines(answer) === 1 ? '' : 's'}, the program prints ${lines(ex.expected)}. Trace through the code line by line.`
    : 'Output does not match. Trace through the code line by line.';
  const out: GradeResult = {
    pass,
    results: [
      { name: 'Predicted output', pass, actual: answer, ...(pass ? { expected: ex.expected } : {}), message: hint },
    ],
    xpAwarded: 0,
  };
  if (pass) {
    out.explanation = ex.explanation;
  }
  res.json(recordGrade(ex, answer, out, req));
});

app.post('/api/grade-written', (req, res) => {
  const { exerciseId, answer, criteria } = req.body ?? {};
  const ex = typeof exerciseId === 'string' ? getExercise(exerciseId) : undefined;
  if (!ex || ex.type !== 'written') return res.status(404).json({ error: 'written exercise not found' });
  if (typeof answer !== 'string' || !Array.isArray(criteria) || criteria.some((id) => typeof id !== 'string'))
    return res.status(400).json({ error: 'An answer and an array of rubric criteria are required.' });
  res.json(recordGrade(ex, answer, gradeWritten(ex, answer, criteria), req));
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
  res.json(recordGrade(ex, JSON.stringify(answer), out, req));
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
  const { code, language } = req.body as { code?: string; language?: 'js' | 'ts' | 'jsx' | 'tsx' };
  if (typeof code !== 'string') return res.status(400).json({ error: 'code required' });
  try {
    const r = await runSnippet(code, ['ts', 'jsx', 'tsx'].includes(language as string) ? language! : 'js');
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

// ---- Today, profile, tested-out lessons ----

app.get('/api/today', (_req, res) => res.json(today()));

// e2-daily (wave 15): the daily session, its recap, the weekly review, and drills over studied lessons.
app.get('/api/session', (_req, res) => res.json(dailySession()));
const noteInput = (body: unknown) => {
  const b = (body ?? {}) as Record<string, unknown>;
  const text = typeof b.text === 'string' ? b.text.slice(0, 2000) : undefined;
  const pick = (key: string) => (typeof b[key] === 'string' ? b[key] as string : undefined);
  return { text, courseId: pick('courseId'), moduleId: pick('moduleId'), lessonId: pick('lessonId') };
};
app.post('/api/session/done', (req, res) => res.json(finishSession(noteInput(req.body))));
app.post('/api/lesson-reflection', (req, res) => {
  const { text, courseId, moduleId, lessonId } = noteInput(req.body);
  if (!text?.trim() || !courseId || !moduleId || !lessonId) return res.status(400).json({ error: 'A lesson and a reflection are required.' });
  res.json({ ok: appendNote(courseId, moduleId, lessonId, 'Reflection', text) });
});
app.get('/api/weekly', (_req, res) => res.json(weeklyReview()));
app.post('/api/weekly/done', (req, res) => res.json(finishWeekly(noteInput(req.body))));
app.get('/api/drill', ideaDrillRoute); // k2: ?ideas=<id,id> drills key ideas; otherwise passes on to the next line
app.get('/api/drill', (req, res) => {
  const { courseId, difficulty, type, count, skill, lesson } = req.query as Record<string, string | undefined>;
  if (difficulty && !['1', '2', '3'].includes(difficulty)) return res.status(400).json({ error: 'difficulty must be 1, 2, or 3' });
  if (type && !EXERCISE_TYPES.includes(type)) return res.status(400).json({ error: `type must be one of ${EXERCISE_TYPES.join(', ')}` });
  if (courseId && !getCourse(courseId)) return res.status(404).json({ error: 'course not found' });
  if (skill && !skillCatalog().has(skill)) return res.status(404).json({ error: 'skill not found' });
  res.json(practiceSet({ mode: 'drill', courseId, difficulty: difficulty ? Number(difficulty) : undefined, type, skill, lesson, count: count ? Number(count) || 10 : 10 }));
});
app.get('/api/drill/counts', (req, res) => {
  const courseId = typeof req.query.courseId === 'string' && getCourse(req.query.courseId) ? req.query.courseId : undefined;
  res.json(drillCounts(courseId));
});

app.get('/api/profile', (_req, res) => res.json({ profile: getProfile() }));

app.post('/api/profile', (req, res) => {
  const { goal, level, minutes } = req.body ?? {};
  if (!(PROFILE_GOALS as readonly string[]).includes(goal) || !(PROFILE_LEVELS as readonly string[]).includes(level) || ![10, 20, 40].includes(minutes))
    return res.status(400).json({ error: 'A goal, an experience level, and 10, 20 or 40 minutes a day are required.' });
  const profile = setProfile({ goal, level, minutes });
  setOnboardingPending(false);
  // Time per day sets the daily XP goal; it can still be changed on its own afterwards.
  setDailyGoal(minutes === 10 ? 20 : minutes === 20 ? 50 : 100);
  res.json({ profile });
});

// Clearing the profile is "reset onboarding": the setup questions show on Today again.
app.delete('/api/profile', (_req, res) => { clearProfile(); setOnboardingPending(true); res.json({ profile: null }); });

app.post('/api/lesson-status', (req, res) => {
  const { lessons, known } = req.body ?? {};
  if (!Array.isArray(lessons) || !lessons.length || lessons.length > 200 || typeof known !== 'boolean') return res.status(400).json({ error: 'A list of lessons and a known boolean are required.' });
  const entries = lessons.map((item) => (item && [item.courseId, item.moduleId, item.lessonId].every((value) => typeof value === 'string')) ? lessonEntry(item.courseId, item.moduleId, item.lessonId) : undefined);
  if (entries.some((entry) => !entry)) return res.status(404).json({ error: 'lesson not found' });
  for (const entry of entries) setLessonKnown(entry!.key, known);
  res.json({ ok: true, known: [...knownLessons()].length });
});

// ---- Backup, export, import ----

app.get('/api/backups', (_req, res) => res.json(listBackups()));
app.post('/api/backup', (_req, res) => { const file = backupDatabase(true); res.json({ created: Boolean(file), backups: listBackups() }); });
app.get('/api/export', (_req, res) => {
  res.setHeader('Content-Disposition', `attachment; filename="bootforge-export-${new Date().toISOString().slice(0, 10)}.json"`);
  res.json(exportData());
});
app.post('/api/import', (req, res, next) => {
  try {
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'Importing replaces all current progress. Send confirm: true to proceed.' });
    res.json(importData(req.body.data));
  } catch (error) { next(error); }
});

registerProjects(app);
registerEngineRoutes(app);
registerMock(app);
registerEngineV2Routes(app);
registerItemStats(app); // v-grader: GET /api/item-stats

// ---- Daily goal ----
app.post('/api/daily-goal', (req, res) => {
  const goal = req.body?.goal;
  if (!(DAILY_GOALS as readonly number[]).includes(goal)) return res.status(400).json({ error: `goal must be one of ${DAILY_GOALS.join(', ')}` });
  setDailyGoal(goal);
  // Choosing a goal by hand (including through Skip) settles onboarding.
  setOnboardingPending(false);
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

// HOST=127.0.0.1 keeps the server (which runs learner code) off the local network; unset, it listens on all interfaces.
const HOST = process.env.HOST;
const onListen = () => {
  console.log(`BootForge server on http://localhost:${PORT}`);
  try { const file = backupDatabase(); if (file) console.log(`[backup] wrote ${file}`); }
  catch (error) { console.warn('[backup] failed:', error); }
  // After the backup, so the pre-cleanup state is kept: drop reviews that point into never-studied lessons.
  try { const { removed, retargeted } = cleanupReviews(); if (removed || retargeted) console.log(`[reviews] cleaned up: ${removed} removed, ${retargeted} re-targeted`); }
  catch (error) { console.warn('[reviews] cleanup failed:', error); }
};
if (HOST) app.listen(PORT, HOST, onListen); else app.listen(PORT, onListen);
