import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { DATA_DIR, DB_PATH } from './db.ts';
import { BACKUP_DIR, dailyBackup, exportData, importData, legacyDbPath, listBackups, redactPath, restoreBackup } from './backup.ts';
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
} from './content.ts';
import { db, recordReveal, recordHint, progressMap, stats, saveResume, setBookmark, isBookmarked, exerciseState, addProjectEvidence, DAILY_NEW_OPTIONS, LEGACY_XP_GOALS, newCountForXpGoal, setDailyNew, getDailyNew, getNote, saveNote, allNotes, NOTE_MAX_CHARS, testedOutLessons, getDismissals, addDismissals, DISMISSALS_MAX } from './db.ts';
import { learningOverview, skillCatalog, completeSubmission, scheduleReview, deferReview, gradeWritten, tagMissReason, markRereadOpened, MISS_REASONS } from './learning.ts';
import { activityStats, achievements, practiceSet } from './insights.ts';
import { getChosenPath, pathOverview, setChosenPath } from './path.ts';
import { courseState, courseStates } from './completion.ts';
import { search } from './search.ts';
import { dailyQueue, getOnboarding, newCountForMinutes, practiceDefaults, saveOnboarding, todayOverview } from './today.ts';
import { ankiExport, masteryMap, pretestFor, weekReview } from './progress.ts';
import { pathById } from '../shared/paths.ts';
// @ts-ignore - plain JS module shared with tooling
import { gradeCode, normalizeOutput, runSnippet } from './grade-core.mjs';
// @ts-ignore - plain JS module shared with tooling
import { INTERACTIVE_TYPES, gradeInteractive, optionOrder, solutionText, stepsToAuthored, stripCodeTicks } from './interactive-core.mjs';
import { trackFor } from '../shared/tracks.ts';
import type { Exercise, GradeResult, InteractiveExercise, MissReason, PracticeMode } from '../shared/types.ts';
// Wave 16 F2 (assessment integrity): server-side grade contexts, issued probes, search warm-up.
import type { CompleteOptions } from './learning.ts';
import { closedOnlyLesson, isIssuedCheckProbe, issueCheckProbes, recordServed, registerGradeContext, resolveGradeContext, wasServed } from './probes.ts';
import { isPretestProbe } from './progress.ts';
import { warmSearchIndex } from './search.ts';
// @ts-ignore - plain JS module shared with tooling
import { TYPECHECK_ROW } from './grade-core.mjs';
// Wave 16 F1 (key ideas): statuses, recaps, key-idea Quick recall, section checkpoints, type-check warm-up.
import { allTrackStatuses, courseStatuses, countStatuses, loadEvidence, moduleRecap, recapProbes, trackStatuses } from './key-ideas.ts';
import { checkpointSummaries, finishCheckpoint, startCheckpoint } from './checkpoints.ts';
// F2 wiring of the checkpoint context: no correctness leaves the server before the checkpoint ends.
import { activeCheckpointFor, activeProbeContext, maskCheckpointResult } from './checkpoints.ts';
import { lessonRecall } from './progress.ts';
import { dueReviews } from './learning.ts';
import { getResume } from './db.ts';
import { KEY_IDEAS } from '../shared/key-ideas.ts';
// @ts-ignore - plain JS module shared with tooling
import { warmTypeCheck } from './grade-core.mjs';
import { loadWorkspaces, workspaceDefinition, workspaceSummaries, workspaceView, treeError, saveFiles, resetFiles, runMilestone, currentFiles, type FileTree } from './workspaces.ts';
import { zipFiles } from './workspace-zip.ts';

// ---- Server-authoritative grade contexts (wave 16, B-2) ----
// A grade request may CLAIM a context in its body, but the claim only counts when the context's resolver confirms
// it against server state; anything else is an ordinary lesson submission.
// EXTENSION POINT: register further contexts here, one line each (resolver: (exerciseId, consume) => boolean).
registerGradeContext('pretest', (exerciseId) => isPretestProbe(exerciseId)); // a served pre-test probe, first submission only
registerGradeContext('check', (exerciseId, consume) => isIssuedCheckProbe(exerciseId, consume)); // a probe of an issued skill check, one try
// F1 section checkpoints: an item of a started, unfinished checkpoint, first answer since the start (server/checkpoints.ts).
registerGradeContext('checkpoint', (exerciseId) => activeProbeContext(exerciseId) === 'checkpoint');
// Wave 17: a Quick recall item (key-idea or Practice Lab) or an end-of-module recap probe that GET /api/lessons served
// for the lesson the request names (`lessonKey`), within 6 hours. Ordinary graded work (misses count, reviews and idea
// status as usual); the context only keeps its first solve out of the daily goal's "new" count (server/today.ts).
registerGradeContext('recall', (exerciseId, _consume, claim) => wasServed('recall', exerciseId, claim.lessonKey));
registerGradeContext('recap', (exerciseId, _consume, claim) => wasServed('recap', exerciseId, claim.lessonKey));
const resolvedContexts = new WeakMap<express.Request, { value: CompleteOptions['context'] }>();
/**
 * Skill-check probes and pre-test questions ("try first, no penalty"): a failed probe measures what the learner
 * hasn't studied yet, so it schedules no review. The context is resolved once per request; `consume` is false for
 * hint and reveal requests, which must not use up a one-try probe.
 * A checkpoint item's first answer is in context 'checkpoint' even when the client does not claim it, so leaving
 * the context out of the body cannot unmask the result (it is an ordinary miss for retry limits and reviews).
 */
function gradeContext(req: express.Request, consume = true): CompleteOptions['context'] {
  const cached = resolvedContexts.get(req);
  if (cached) return cached.value;
  const exerciseId = req.body?.exerciseId;
  const value = (resolveGradeContext(exerciseId, req.body?.context, consume, { lessonKey: req.body?.lessonKey })
    ?? (typeof exerciseId === 'string' ? activeProbeContext(exerciseId) : undefined)) as CompleteOptions['context'];
  resolvedContexts.set(req, { value });
  return value;
}
const isProbe = (req: express.Request, consume = true) => { const context = gradeContext(req, consume); return context === 'check' || context === 'pretest'; };
const isPretest = (req: express.Request) => gradeContext(req) === 'pretest';
/**
 * Viewing the solution of SOLVED work records no reveal (it is reference), but a pass submitted soon after must not
 * count as independent recall, whatever the client's `assisted` flag says (reviewer B F5). In memory, per exercise.
 */
const VIEWED_ANSWER_MS = 12 * 3600 * 1000;
const viewedAnswers = new Map<string, number>();
const viewedAnswerRecently = (exerciseId: unknown) => typeof exerciseId === 'string' && (viewedAnswers.get(exerciseId) ?? 0) > Date.now();
/** `assisted`: the client showed an answer during this visit (a restored passing answer or a viewed solution). */
const submitOptions = (req: express.Request) => {
  const context = gradeContext(req);
  return { probe: context === 'check' || context === 'pretest', assisted: req.body?.assisted === true || viewedAnswerRecently(req.body?.exerciseId), context };
};
/** B-4: directives that switch the TypeScript gate off for a line or a whole file. */
const TS_SUPPRESSIONS = ['@ts-nocheck', '@ts-ignore', '@ts-expect-error'];
const TS_SUPPRESSION_MESSAGE = 'TypeScript suppression comments are not allowed in graded exercises. Remove the // @ts-nocheck, // @ts-ignore or // @ts-expect-error comment and fix the type error it hides.';
/** The suppression directives in learner code that the exercise's own starter does not already contain. */
const forbiddenSuppressions = (code: string, starter = '') => TS_SUPPRESSIONS.filter((directive) => new RegExp(`${directive}(?![\\w-])`).test(code) && !starter.includes(directive));
/** Hint texts the learner has already taken (B-5: the lesson payload carries only the count). */
const withHintTexts = (ex: Exercise) => { const state = exerciseState(ex.id); return { ...state, hintTexts: ex.hints.slice(0, state.hintsUsed) }; };
const isInteractive = (ex: Exercise): ex is InteractiveExercise => INTERACTIVE_TYPES.includes(ex.type);
const EXERCISE_TYPES = ['code', 'quiz', 'output', 'written', ...INTERACTIVE_TYPES] as string[];

const PORT = Number(process.env.PORT ?? 8020);
// /api/run and /api/grade execute learner code on this machine, so the server is loopback-only
// unless BOOTFORGE_HOST opts in (e.g. 0.0.0.0 to reach it from a phone on the same network).
const HOST = (process.env.BOOTFORGE_HOST ?? '').trim() || '127.0.0.1';
const WILDCARD_HOST = HOST === '0.0.0.0' || HOST === '::';
const LOOPBACK_ONLY = HOST === 'localhost' || HOST === '::1' || /^127\./.test(HOST);
const bareHost = (value: string) => value.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
const EXTRA_HOSTS = (process.env.BOOTFORGE_ALLOWED_HOSTS ?? '').split(',').map(bareHost).filter(Boolean);
const STATIC_HOSTS = new Set(['localhost', '127.0.0.1', '::1', ...EXTRA_HOSTS, ...(WILDCARD_HOST ? [] : [bareHost(HOST)])]);

/** This machine's own addresses and name; trusted as a Host only when listening on every interface. */
function lanHosts(): string[] {
  const addresses = Object.values(os.networkInterfaces()).flatMap((list) => list ?? []).filter((entry) => !entry.internal).map((entry) => entry.address.toLowerCase().split('%')[0]);
  const name = os.hostname().toLowerCase();
  return [...addresses, name, `${name}.local`];
}
const isAllowedHost = (host: string | null) => host !== null && (STATIC_HOSTS.has(host) || (WILDCARD_HOST && lanHosts().includes(host)));

/** Host name without the port: "localhost:8020" -> "localhost", "[::1]:8020" -> "::1". */
function hostnameOf(header: string | undefined): string | null {
  const value = (header ?? '').trim().toLowerCase();
  if (!value) return null;
  if (value.startsWith('[')) return value.includes(']') ? value.slice(1, value.indexOf(']')) : null;
  return bareHost(value.replace(/:\d*$/, '')) || null;
}
// Full origins (scheme://host[:port]) trusted besides the page's own, e.g. an HTTPS reverse proxy in front of BootForge.
const EXTRA_ORIGINS = new Set((process.env.BOOTFORGE_ALLOWED_ORIGINS ?? '').split(',').map((value) => value.trim().toLowerCase().replace(/\/+$/, '')).filter(Boolean));
/**
 * Same-origin means scheme, host AND port: the Origin must be exactly http://<the Host this request was addressed to>.
 * Another app on localhost:9999 is a different origin. The Vite dev client still passes because its proxy forwards the
 * browser's Host unchanged (Origin http://localhost:5192, Host localhost:5192). "null" origins never match.
 */
const isOwnOrigin = (origin: string, host: string | undefined) => {
  const value = origin.trim().toLowerCase();
  return value === `http://${(host ?? '').trim().toLowerCase()}` || EXTRA_ORIGINS.has(value);
};
/** The request came from this computer AND was addressed to a loopback name (a LAN phone behind the dev proxy fails the second test). */
const isLoopbackRequest = (req: express.Request) => {
  const remote = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
  return (remote === '::1' || /^127\./.test(remote)) && ['localhost', '127.0.0.1', '::1'].includes(hostnameOf(req.headers.host) ?? '');
};

const app = express();
// DNS-rebinding and cross-site defence for the API. A hostile page can make the browser send requests
// here, but it cannot forge the Host header (it stays the attacker's domain) or hide its Origin.
app.use('/api', (req, res, next) => {
  if (!isAllowedHost(hostnameOf(req.headers.host)))
    return res.status(403).json({ error: 'This BootForge server only answers requests addressed to localhost. Add other names to BOOTFORGE_ALLOWED_HOSTS.' });
  const origin = req.headers.origin;
  if (origin !== undefined && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !isOwnOrigin(origin, req.headers.host))
    return res.status(403).json({ error: 'Cross-site requests to BootForge are not allowed.' });
  next();
});
// A progress export holds every submission ever made, so only the import route accepts a large body.
const jsonBody = express.json({ limit: '256kb' });
const importBody = express.json({ limit: '128mb' });
// A project workspace tree is up to 200,000 characters, which JSON escaping can push past 256 kB.
const workspaceBody = express.json({ limit: '1mb' });
app.use((req, res, next) => (req.method === 'POST' && req.path === '/api/import' ? importBody : req.path.startsWith('/api/workspaces/') ? workspaceBody : jsonBody)(req, res, next));

loadContent();

// Wave 17: the shared progress map (db.ts progressMap, re-read only after a write to progress). Read-only.
const progressById = () => progressMap();
/** Previous/next lesson, memoized per loaded catalog (lessonNeighbors rebuilds every lesson location on each call). */
let neighborMemo: { courses: unknown; byKey: Map<string, ReturnType<typeof lessonNeighbors>> } | null = null;
function neighborsOf(courseId: string, moduleId: string, lessonId: string) {
  const courses = getCourses();
  if (neighborMemo?.courses !== courses) neighborMemo = { courses, byKey: new Map() };
  const key = `${courseId}/${moduleId}/${lessonId}`;
  let found = neighborMemo.byKey.get(key);
  if (!found) neighborMemo.byKey.set(key, found = lessonNeighbors(courseId, moduleId, lessonId));
  return found;
}
const isSolved = (progress: ReturnType<typeof progressById>, id: string) => progress.get(id)?.status === 'solved';

// ---- Courses ----

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, exercises: exerciseCount() });
});

app.get('/api/courses', (_req, res) => {
  const progress = progressById();
  const states = new Map(courseStates(progress).map((state) => [state.course.id, state]));
  const list = getCourses().map((c) => {
    const exercises = c.modules.flatMap((m) => m.lessons.flatMap((l) => l.exercises));
    const total = exercises.length;
    const solved = exercises.filter((ex) => isSolved(progress, ex.id)).length;
    const state = states.get(c.id)!;
    return {
      lessonsDone: state.lessonsDone,
      lessonsTotal: state.lessonsTotal,
      complete: state.complete,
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
  const state = courseState(course, progress);
  const lessonState = new Map(state.lessons.map((lesson) => [lesson.lessonKey, lesson]));
  res.json({
    id: course.id,
    title: course.title,
    description: course.description,
    complete: state.complete,
    lessonsDone: state.lessonsDone,
    lessonsTotal: state.lessonsTotal,
    // Wave 16: the course's key ideas with the learner's status, and the saved resume point when it is in this course
    // (the page used to fetch all of /api/learning for that one field).
    keyIdeas: courseStatuses(course.id, loadEvidence(new Date(), progress)),
    resume: (() => { const r = getResume(); return r && r.courseId === course.id ? lessonLocation(r.courseId, r.moduleId, r.lessonId, r.exerciseId) : null; })(),
    modules: course.modules.map((m) => ({
      id: m.id,
      title: m.title,
      // Practice Lab: course-wide "mastery extras", never part of completion.
      lab: m.id === 'practice-lab',
      lessons: m.lessons.map((l) => {
        const ls = lessonState.get(`${course.id}/${m.id}/${l.id}`)!;
        return {
          id: l.id,
          title: l.title,
          total: l.exercises.length,
          solved: l.exercises.filter((e) => isSolved(progress, e.id)).length,
          types: [...new Set(l.exercises.map((e) => e.type))],
          complete: ls.complete,
          testedOut: ls.testedOut,
          extrasLeft: ls.extrasLeft,
        };
      }),
    })),
  });
});

app.get('/api/lessons/:courseId/:moduleId/:lessonId', (req, res) => {
  const { courseId, moduleId, lessonId } = req.params;
  const found = getLesson(courseId, moduleId, lessonId);
  if (!found) return res.status(404).json({ error: 'lesson not found' });
  const progress = progressById();
  const withState = (ex: Exercise) => ({ ...toPublic(ex), status: progress.get(ex.id)?.status ?? 'new', mastery: progress.get(ex.id)?.mastery ?? null });
  const course = getCourse(courseId)!;
  const state = courseState(course, progress).lessons.find((lesson) => lesson.moduleId === moduleId && lesson.lessonId === lessonId)!;
  // One submissions read per request at most, and only when key ideas need it (shared by recall and the recap).
  let evidence: ReturnType<typeof loadEvidence> | undefined;
  const getEvidence = () => (evidence ??= loadEvidence(new Date(), progress));
  const recall = lessonRecall(courseId, moduleId, found.lesson, new Date(), progress, getEvidence);
  const lessonKey = `${courseId}/${moduleId}/${lessonId}`;
  const pretestDismissed = getDismissals().pretest.includes(lessonKey);
  recordServed('recall', lessonKey, recall.map((item) => item.exercise.id));
  const extras = lessonExtras(courseId, moduleId, found.lesson, progress, withState, getEvidence, new Set([...found.lesson.exercises, ...recall.map((item) => item.exercise)].map((ex) => ex.id)));
  if (extras.recapProbes?.length) recordServed('recap', lessonKey, extras.recapProbes.map((probe) => probe.id));
  res.json({
    courseTitle: found.courseTitle,
    moduleTitle: found.moduleTitle,
    ...neighborsOf(courseId, moduleId, lessonId),
    bookmarked: isBookmarked(courseId, moduleId, lessonId),
    // C4: complete = ≥80% of the teaching exercises with any d3 challenge solved, or tested out.
    complete: state.complete,
    testedOut: state.testedOut,
    lab: moduleId === 'practice-lab',
    lesson: {
      id: found.lesson.id,
      title: found.lesson.title,
      explanation: found.lesson.explanation,
      exercises: found.lesson.exercises.map(withState),
      // Quick recall (C6 + wave 16): up to two key ideas taught earlier, then Practice Lab items; all keep their own ids.
      recall: recall.map((item) => ({ ...withState(item.exercise), ...(item.recallOf ? { recallOf: item.recallOf } : {}) })),
      // Try-first questions for a lesson the learner has not started, unless they skipped them (stored on the server).
      pretest: pretestDismissed ? [] : pretestFor(found.lesson).map(withState),
    },
    pretestDismissed,
    ...extras,
  });
});

/**
 * Wave 16 extras for the lesson payload: `reviews` (due reviews whose task is on this page, for the review banner,
 * replacing a full /api/learning fetch) and, on the last teaching lesson of a module, `recap` (that module's key
 * ideas with the learner's status) plus `recapProbes` (one first-try probe per idea from elsewhere, output/fill first).
 */
function lessonExtras(courseId: string, moduleId: string, lesson: { id: string; exercises: Exercise[] }, progress: ReturnType<typeof progressById>, withState: (ex: Exercise) => { id: string }, getEvidence: () => ReturnType<typeof loadEvidence>, pageIds: Set<string>) {
  const mod = getCourse(courseId)?.modules.find((m) => m.id === moduleId);
  const last = moduleId !== 'practice-lab' && mod?.lessons[mod.lessons.length - 1]?.id === lesson.id;
  const recap = last ? moduleRecap(courseId, moduleId, getEvidence()) : [];
  const due = dueReviews();
  return {
    reviews: due.filter((review) => pageIds.has(review.exerciseId)),
    ...(recap.length ? { recap, recapProbes: recapProbes(recap.map((idea) => idea.id), `${courseId}/${moduleId}/${lesson.id}`, progress).map((item) => ({ ...withState(item.exercise), recallOf: item.recallOf })) } : {}),
  };
}

// ---- Learning history and navigation ----

app.get('/api/learning', (_req, res) => res.json(learningOverview()));

app.get('/api/search', (req, res) => {
  if (typeof req.query.q !== 'string') return res.json([]);
  res.json(search(req.query.q.slice(0, 300)));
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
  const state = withHintTexts(getExercise(exerciseId)!);
  // An unfinished checkpoint hides its answers here too: the history would otherwise show pass/fail before the end.
  const active = activeCheckpointFor(exerciseId);
  if (!active) return res.json(state);
  const before = state.submissions.filter((submission) => submission.submittedAt < active.startedAt);
  if (before.length === state.submissions.length) return res.json(state);
  res.json({ ...state, submissions: before, mastery: before.some((submission) => submission.pass) ? state.mastery : null, checkpointPending: true });
});

/** Grade responses: under an unfinished checkpoint the result is masked (F1 maskCheckpointResult) until it ends. */
const sendGraded = (req: express.Request, res: express.Response, result: GradeResult) => res.json(maskCheckpointResult(gradeContext(req), result));

// B-5: the only way to read a hint. Each call records one more hint (assistance) and returns the texts taken so far.
app.post('/api/hint', (req, res) => {
  const ex = typeof req.body?.exerciseId === 'string' ? getExercise(req.body.exerciseId) : undefined;
  if (!ex) return res.status(404).json({ error: 'exercise not found' });
  // Refused for every item of an unfinished checkpoint, answered or not: a hint after the masked answer would leak before the end.
  if (gradeContext(req, false) === 'checkpoint' || activeCheckpointFor(ex.id)) return res.status(400).json({ error: 'Hints are not available during a checkpoint.' });
  const probe = isProbe(req, false);
  recordHint(ex.id, ex.hints.length);
  if (ex.hints.length && !probe) scheduleReview(ex, false, true);
  res.json(withHintTexts(ex));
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
    // B-4: `// @ts-nocheck` and friends turn the type-check off; they fail before the grader runs (unless the starter has them).
    const suppressed = ex.language === 'ts' ? forbiddenSuppressions(code, ex.starter ?? '') : [];
    if (suppressed.length) {
      const refused: GradeResult = { pass: false, xpAwarded: 0, results: [{ name: TYPECHECK_ROW, pass: false, actual: suppressed.join(', '), message: TS_SUPPRESSION_MESSAGE }] };
      return sendGraded(req, res, completeSubmission(ex, code, refused, undefined, submitOptions(req)));
    }
    const { pass, results, stdout, stderr } = await gradeCode(code, ex.language, ex.tests);
    const out: GradeResult = { pass, results, stdout, stderr, xpAwarded: 0 };
    if (pass) {
      out.explanation = ex.explanation;
      out.solution = ex.solution;
    }
    sendGraded(req, res, completeSubmission(ex, code, out, undefined, submitOptions(req)));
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
    results: [{ name: 'Your answer', pass, actual: stripCodeTicks(ex.options[authored]), message: pass ? undefined : 'Not the right answer. The explanation below says why.' }],
    xpAwarded: 0,
  };
  // A miss teaches something only if the learner learns why. Any later pass of this quiz is
  // recorded as assisted anyway (RETRY_LIMITS), so explaining after a miss gives nothing away.
  // A missed pre-test is the exception: it carries no penalty, so it must not reveal the answer either.
  if (pass || !isPretest(req)) out.explanation = ex.explanation;
  else out.results[0].message = 'Not quite. The lesson below explains it; you can try this one again later.';
  sendGraded(req, res, completeSubmission(ex, String(answerIndex), out, undefined, submitOptions(req)));
});

app.post('/api/grade-output', (req, res) => {
  const { exerciseId, answer } = req.body as { exerciseId?: string; answer?: string };
  const ex = exerciseId ? getExercise(exerciseId) : undefined;
  if (!ex || ex.type !== 'output') return res.status(404).json({ error: 'exercise not found' });
  if (typeof answer !== 'string') return res.status(400).json({ error: 'answer required' });
  const pass = normalizeOutput(answer) === normalizeOutput(ex.expected);
  // Expected output is the entire answer for this exercise format. Once shown in
  // diagnostic feedback it must count as assistance on subsequent submissions.
  // A missed pre-test ("try first, no penalty") shows no expected output, so it reveals nothing.
  const pretest = isPretest(req);
  // A checkpoint answer is masked (no expected output is shown), so its miss reveals nothing either.
  if (!pass && !pretest && gradeContext(req) !== 'checkpoint') recordReveal(ex.id);
  const out: GradeResult = {
    pass,
    results: [
      { name: 'output matches', pass, input: ex.code, ...(pretest && !pass ? {} : { expected: ex.expected }), actual: answer, operator: 'normalized equality',
        message: pass ? undefined : pretest ? 'Not quite. The lesson below explains it; you can try this one again later.' : 'Output does not match. Trace through the code line by line.' },
    ],
    xpAwarded: 0,
  };
  if (pass) {
    out.explanation = ex.explanation;
  }
  sendGraded(req, res, completeSubmission(ex, answer, out, undefined, submitOptions(req)));
});

app.post('/api/grade-written', (req, res) => {
  const { exerciseId, answer, criteria } = req.body ?? {};
  const ex = typeof exerciseId === 'string' ? getExercise(exerciseId) : undefined;
  if (!ex || ex.type !== 'written') return res.status(404).json({ error: 'written exercise not found' });
  if (typeof answer !== 'string' || !Array.isArray(criteria) || criteria.some((id) => typeof id !== 'string'))
    return res.status(400).json({ error: 'An answer and an array of rubric criteria are required.' });
  // The ticked rubric items ride along with the stored result, so restoring an answer restores them (P3-30).
  const known = new Set(ex.rubric.map((criterion) => criterion.id));
  sendGraded(req, res, completeSubmission(ex, answer, { ...gradeWritten(ex, answer, criteria), criteria: criteria.filter((id: string) => known.has(id)) }, undefined, submitOptions(req)));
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
  } else if (ex.type === 'steps' && !isPretest(req)) {
    // Worked-example checkpoints allow no free retry (RETRY_LIMITS), so a miss can explain the reasoning.
    out.explanation = ex.explanation;
  }
  // B-6: the back of a typed-recall card is withheld from the lesson payload and shown once an answer was committed
  // (typed text, or a self-rating). A miss costs the independent mark anyway (RETRY_LIMITS flashcard: 0).
  const committed = typeof answer === 'string' || (typeof answer === 'object' && answer !== null && typeof answer.typed === 'string' && answer.typed.trim() !== '');
  if (ex.type === 'flashcard' && ex.accept?.length && committed) out.back = ex.back;
  sendGraded(req, res, completeSubmission(ex, JSON.stringify(answer), out, undefined, submitOptions(req)));
});

app.post('/api/reveal', (req, res) => {
  const { exerciseId } = req.body as { exerciseId?: string };
  const ex = exerciseId ? getExercise(exerciseId) : undefined;
  if (!ex) return res.status(404).json({ error: 'exercise not found' });
  // Viewing the solution after solving is reference, not assistance: no reveal mark, no review. A pass submitted in
  // the next hours still counts as assisted, even if the client forgets to say so (viewedAnswers).
  if (gradeContext(req, false) === 'checkpoint' || activeCheckpointFor(ex.id)) return res.status(400).json({ error: 'Solutions are shown when the checkpoint ends.' });
  const probe = isProbe(req, false);
  if (!isSolved(progressById(), ex.id)) {
    recordReveal(ex.id);
    if (!probe) scheduleReview(ex, false, true);
  } else viewedAnswers.set(ex.id, Date.now() + VIEWED_ANSWER_MS);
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
  res.json({ ...stats(), totalExercises: exerciseCount(), queue: dailyQueue() });
});

// ---- Insights: stats page, achievements, practice drills ----

app.get('/api/activity', (_req, res) => res.json(activityStats()));

app.get('/api/achievements', (_req, res) => res.json(achievements()));

// 'due' and 'any' are no longer offered in the UI; they stay accepted so old links keep working.
const PRACTICE_MODES: PracticeMode[] = ['daily', 'unsolved', 'due', 'solved', 'any', 'check'];
/** What Practice starts with when the URL does not say (F5). */
app.get('/api/practice/defaults', (_req, res) => res.json(practiceDefaults()));
app.get('/api/practice', (req, res) => {
  const { mode, courseId, difficulty, type, count, courses } = req.query as Record<string, string | undefined>;
  // `concept=<id>` (wave 16, Practice this idea) is the same filter as `skill=<id>`.
  const skill = (req.query.skill ?? req.query.concept) as string | undefined;
  const courseIds = typeof courses === 'string' && courses ? courses.split(',').filter(Boolean).slice(0, 80) : undefined;
  if (courseIds?.some((id) => !getCourse(id))) return res.status(404).json({ error: 'course not found' });
  if (mode && !PRACTICE_MODES.includes(mode as PracticeMode)) return res.status(400).json({ error: `mode must be one of ${PRACTICE_MODES.join(', ')}` });
  if (difficulty && !['1', '2', '3'].includes(difficulty)) return res.status(400).json({ error: 'difficulty must be 1, 2, or 3' });
  if (type && !EXERCISE_TYPES.includes(type)) return res.status(400).json({ error: `type must be one of ${EXERCISE_TYPES.join(', ')}` });
  if (courseId && !getCourse(courseId)) return res.status(404).json({ error: 'course not found' });
  if (mode === 'check' && !courseId) return res.status(400).json({ error: 'a skill check needs a courseId' });
  if (skill && !skillCatalog().has(skill)) return res.status(404).json({ error: 'skill not found' });
  const set = practiceSet({ mode: mode as PracticeMode | undefined, courseId, courseIds, difficulty: difficulty ? Number(difficulty) : undefined, type, skill, count: count ? Number(count) || 10 : 10 });
  if (mode !== 'check') return res.json(set);
  // B-2: only probes of a set the server issued may be graded in context 'check' (one try each, see probes.ts).
  issueCheckProbes(set.items.map((item) => item.exercise.id));
  // B-8: lessons whose only gradable probes are click formats cannot be tested out; the check says how many.
  const course = getCourse(courseId!)!;
  const closedOnly = course.modules.filter((mod) => mod.id !== 'practice-lab').flatMap((mod) => mod.lessons).filter((lesson) => closedOnlyLesson(lesson.exercises)).length;
  res.json({ ...set, closedOnlyLessons: closedOnly });
});

// ---- Daily goal: clear today's queue (due reviews + N new exercises) ----
app.post('/api/daily-goal', (req, res) => {
  const { newCount, goal } = req.body ?? {};
  // `goal` is the pre-wave-C XP goal from an old client; it maps onto a new-exercise count.
  const count = newCount !== undefined ? newCount : (LEGACY_XP_GOALS as readonly number[]).includes(goal) ? newCountForXpGoal(goal) : undefined;
  if (!(DAILY_NEW_OPTIONS as readonly number[]).includes(count)) return res.status(400).json({ error: `newCount must be one of ${DAILY_NEW_OPTIONS.join(', ')}` });
  setDailyNew(count);
  res.json({ dailyNew: count, queue: dailyQueue() });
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

// ---- Settings: data location, backups, export/import ----

app.get('/api/settings', (req, res) => {
  // Absolute paths contain the OS user name: only this computer sees them, a LAN device gets "…/data/progress.db".
  const local = isLoopbackRequest(req);
  const shown = (full: string) => (local ? full : redactPath(full));
  const legacy = legacyDbPath();
  res.json({
    dataDir: shown(DATA_DIR), dbPath: shown(DB_PATH), backupDir: shown(BACKUP_DIR), pathsRedacted: !local,
    legacyDbPath: legacy ? shown(legacy) : null,
    host: HOST, port: PORT, loopbackOnly: LOOPBACK_ONLY,
    lanUrls: LOOPBACK_ONLY ? [] : (WILDCARD_HOST ? lanHosts().filter((host) => /^\d+\.\d+\.\d+\.\d+$/.test(host)) : [HOST]).map((host) => `http://${host}:${PORT}`),
    allowedHosts: EXTRA_HOSTS,
  });
});

app.get('/api/backups', (req, res) => res.json({ dir: isLoopbackRequest(req) ? BACKUP_DIR : redactPath(BACKUP_DIR), backups: listBackups() }));

app.get('/api/export', (_req, res) => {
  const day = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Disposition', `attachment; filename="bootforge-progress-${day}.json"`);
  res.setHeader('Cache-Control', 'no-store');
  res.json(exportData());
});

app.post('/api/import', (req, res) => {
  res.json(importData(req.body, ['1', 'true'].includes(String(req.query.dryRun ?? ''))));
});

// ---- Learning paths: resumable courses, per-path progress and the recommended next step ----
// The chosen path is stored on the server (learning_state 'path', see POST /api/path/choice); ?path= overrides it
// for one request (previewing another path) and ?course= adds detail for one course.
app.get('/api/path', (req, res) => {
  const { path: chosen, course } = req.query;
  res.json(pathOverview(typeof chosen === 'string' ? chosen : undefined, typeof course === 'string' ? course : undefined));
});

// The chosen path is stored server-side (learning_state 'path') so it is part of exports. `migrate: true` is the
// one-time hand-over from the old browser-only choice: it never overwrites a choice the server already has.
app.post('/api/path/choice', (req, res) => {
  const { pathId, migrate } = req.body ?? {};
  if (pathId !== null && (typeof pathId !== 'string' || !pathById(pathId))) return res.status(400).json({ error: 'Unknown learning path.' });
  if (!(migrate === true && getChosenPath())) setChosenPath(pathId);
  res.json({ pathId: getChosenPath() });
});

// ---- Dismissed cards (wave 17, A13): placement offers on Today and lesson pre-tests ----
// GET returns both lists; POST adds to them (unknown course ids and lesson keys are dropped) and never removes one, so
// the one-time hand-over of the old browser-only lists (client/src/api.ts migrateDismissals) can simply re-post them.
app.get('/api/dismissals', (_req, res) => res.json(getDismissals()));
app.post('/api/dismissals', (req, res) => {
  const { placement, pretest } = req.body ?? {};
  const strings = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').slice(0, DISMISSALS_MAX) : undefined);
  const courses = strings(placement), lessons = strings(pretest);
  if ((placement !== undefined && !courses) || (pretest !== undefined && !lessons) || (!courses && !lessons))
    return res.status(400).json({ error: 'Send placement (course ids) and/or pretest (course/module/lesson keys) as arrays.' });
  const knownLesson = (key: string) => { const [c, m, l, ...rest] = key.split('/'); return !rest.length && Boolean(c && m && l && getLesson(c, m, l)); };
  res.json(addDismissals({ placement: courses?.filter((id) => Boolean(getCourse(id))), pretest: lessons?.filter(knownLesson) }));
});

// ---- Project workspace (wave 17, server/workspaces.ts) ----
const workspacesReady = loadWorkspaces().catch((error) => { console.error('[workspaces] could not load project definitions:', error); return 0; });
async function findWorkspace(req: express.Request, res: express.Response) {
  await workspacesReady;
  const def = workspaceDefinition(String(req.params.id));
  if (!def) res.status(404).json({ error: 'project not found' });
  return def;
}
app.get('/api/workspaces', async (_req, res) => { await workspacesReady; res.json(workspaceSummaries()); });
app.get('/api/workspaces/:id', async (req, res) => { const def = await findWorkspace(req, res); if (def) res.json(workspaceView(def)); });
app.put('/api/workspaces/:id/files', async (req, res) => {
  const def = await findWorkspace(req, res);
  if (!def) return;
  const problem = treeError(req.body?.files);
  if (problem) return res.status(400).json({ error: problem });
  saveFiles(def, req.body.files as FileTree);
  res.json({ ok: true });
});
app.post('/api/workspaces/:id/reset', async (req, res) => { const def = await findWorkspace(req, res); if (def) res.json(resetFiles(def)); });
app.post('/api/workspaces/:id/run', async (req, res) => {
  const def = await findWorkspace(req, res);
  if (!def) return;
  const problem = treeError(req.body?.files);
  if (problem) return res.status(400).json({ error: problem });
  const result = await runMilestone(def, String(req.body?.milestoneId ?? ''), req.body.files as FileTree);
  if ('error' in result) return res.status(400).json(result);
  res.json(result);
});
app.get('/api/workspaces/:id/export', async (req, res) => {
  const def = await findWorkspace(req, res);
  if (!def) return;
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${def.id}.zip"`);
  res.send(zipFiles(currentFiles(def), def.id));
});

// ---- Today (C1) ----
app.get('/api/today', (_req, res) => res.json(todayOverview()));

// ---- Onboarding (C3): path, prior experience, minutes per day; offers a placement check ----
app.get('/api/onboarding', (_req, res) => res.json(getOnboarding()));
app.post('/api/onboarding', (req, res) => {
  const { pathId, experience, minutesPerDay, dismissed } = req.body ?? {};
  if (dismissed === true) return res.json(saveOnboarding({ dismissed: true }));
  if (typeof pathId !== 'string' || !pathById(pathId)) return res.status(400).json({ error: 'Pick a learning path.' });
  if (!['new', 'some', 'pro'].includes(experience)) return res.status(400).json({ error: 'experience must be new, some or pro' });
  if (!Number.isInteger(minutesPerDay) || minutesPerDay < 5 || minutesPerDay > 240) return res.status(400).json({ error: 'minutesPerDay must be a whole number of minutes (5–240).' });
  setChosenPath(pathId);
  setDailyNew(newCountForMinutes(minutesPerDay));
  res.json(saveOnboarding({ pathId, experience, minutesPerDay }));
});

// ---- Leech handling: opening a lesson starts its "re-read" reviews' probe step ----
app.post('/api/lessons/:courseId/:moduleId/:lessonId/opened', (req, res) => {
  const { courseId, moduleId, lessonId } = req.params;
  if (!getLesson(courseId, moduleId, lessonId)) return res.status(404).json({ error: 'lesson not found' });
  res.json({ opened: markRereadOpened(courseId, moduleId, lessonId) });
});

// ---- Progress views ----
app.get('/api/mastery-map', (req, res) => {
  const courseId = typeof req.query.course === 'string' ? req.query.course : '';
  const map = masteryMap(courseId);
  if (!map) return res.status(404).json({ error: 'course not found' });
  res.json(map);
});
app.get('/api/week', (_req, res) => res.json(weekReview()));
app.get('/api/tested-out', (_req, res) => res.json([...testedOutLessons().values()].map((row) => ({ lessonKey: row.lesson_key, testedAt: row.tested_at }))));

// Timed practice sessions: time per item is recorded (no penalty) for the session summary and the weekly review.
app.post('/api/practice/sessions', (req, res) => {
  const { mode, timed, limitSeconds, items } = req.body ?? {};
  if (!PRACTICE_MODES.includes(mode) || !Array.isArray(items) || items.length > 100) return res.status(400).json({ error: 'mode and up to 100 items are required' });
  const clean = items.flatMap((item: unknown) => {
    const entry = item as { exerciseId?: unknown; ms?: unknown; outcome?: unknown };
    if (typeof entry?.exerciseId !== 'string' || !getExercise(entry.exerciseId)) return [];
    const ms = Number(entry.ms);
    return [{ exerciseId: entry.exerciseId, ms: Number.isFinite(ms) ? Math.max(0, Math.min(Math.round(ms), 6 * 3600000)) : 0, outcome: ['passed', 'missed', 'skipped'].includes(entry.outcome as string) ? entry.outcome : null }];
  });
  const result = db.prepare('INSERT INTO practice_sessions (started_at, mode, timed, limit_seconds, items_json) VALUES (?, ?, ?, ?, ?)')
    .run(new Date().toISOString(), mode, timed ? 1 : 0, Number.isInteger(limitSeconds) && limitSeconds > 0 ? limitSeconds : null, JSON.stringify(clean));
  res.status(201).json({ id: Number(result.lastInsertRowid), items: clean.length });
});

// Anki: TSV of flashcards plus the learner's missed quizzes and output predictions.
app.get('/api/export/anki', (req, res) => {
  const courseId = typeof req.query.course === 'string' && req.query.course ? req.query.course : undefined;
  if (courseId && !getCourse(courseId)) return res.status(404).json({ error: 'course not found' });
  const misses = ['1', 'true'].includes(String(req.query.misses ?? ''));
  const { tsv } = ankiExport({ courseId, misses });
  const name = `bootforge-anki-${courseId ?? 'all'}${misses ? '-misses' : ''}-${new Date().toISOString().slice(0, 10)}.txt`;
  res.setHeader('Content-Type', 'text/tab-separated-values; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(tsv);
});

// "Restore this backup": snapshots the current data first, then replaces every table from the backup.
app.post('/api/backups/restore', (req, res) => {
  res.json(restoreBackup(req.body?.name));
});

// ---- Key ideas and section checkpoints (wave 16) ----
// GET /api/key-ideas: every track; ?track=<id>: one track; ?course=<id>: the course page's ideas.
app.get('/api/key-ideas', (req, res) => {
  const { track, course } = req.query as Record<string, string | undefined>;
  if (track) {
    if (!KEY_IDEAS[track]) return res.status(404).json({ error: 'track not found' });
    const ideas = trackStatuses(track);
    return res.json({ track, ideas, counts: countStatuses(ideas) });
  }
  if (course) {
    if (!getCourse(course)) return res.status(404).json({ error: 'course not found' });
    const ideas = courseStatuses(course);
    return res.json({ course, ideas, counts: countStatuses(ideas) });
  }
  res.json({ tracks: allTrackStatuses() });
});
app.get('/api/checkpoints', (_req, res) => res.json(checkpointSummaries()));
app.post('/api/checkpoints/:track/start', (req, res) => {
  const started = startCheckpoint(req.params.track);
  if ('error' in started) return res.status(started.status).json({ error: started.error });
  res.json(started);
});
app.post('/api/checkpoints/:track/finish', (req, res) => {
  const result = finishCheckpoint(req.params.track);
  if ('error' in result) return res.status(result.status).json({ error: result.error });
  res.json(result);
});

// ADD NEW API ROUTES ABOVE THIS LINE: the error handler and the static/SPA fallback must stay last.
const errorHandler: express.ErrorRequestHandler = (error, _req, res, _next) => {
  console.error('[api]', error);
  const status = typeof error?.status === 'number' && error.status >= 400 && error.status < 500 ? error.status : 500;
  res.status(status).json({ error: status === 500 ? 'The request could not be completed. Please retry; previous submissions remain in history.' : String(error?.message ?? 'Invalid request.') });
};
app.use(errorHandler);

// ---- Static client (production build) ----
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'dist');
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

try {
  const backup = dailyBackup();
  if (backup) console.log(`BootForge backup written: ${backup}`);
} catch (error) {
  console.error('[backup] Daily backup failed; continuing without one.', error);
}

const server = app.listen(PORT, HOST, () => {
  const bound = server.address();
  const address = bound && typeof bound === 'object' ? bound.address : HOST;
  console.log(`BootForge server listening on http://${address.includes(':') ? `[${address}]` : address}:${PORT}${LOOPBACK_ONLY ? ' (this computer only)' : ' (reachable from your network)'}`);
  console.log(`BootForge progress database: ${DB_PATH}`);
  console.log(LOOPBACK_ONLY
    ? 'Phone/LAN access is off. To enable: set BOOTFORGE_HOST=0.0.0.0 (plus BOOTFORGE_ALLOWED_HOSTS=name1,name2 for extra hostnames) and restart.'
    : 'LAN access is ON: anyone on this network can run code on this computer through BootForge. Unset BOOTFORGE_HOST to turn it off.');
  warmSearchIndex(); // A8: build the search index now, not on the first Ctrl+K
  // Start the TypeScript worker in the background so the first TS submission does not pay for it (not awaited).
  setTimeout(() => { void warmTypeCheck(); }, 0);
});
server.on('error', (error) => {
  console.error(`BootForge could not listen on ${HOST}:${PORT}: ${error.message}`);
  process.exit(1);
});
