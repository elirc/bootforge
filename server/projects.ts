// Local projects checked by the `bf` CLI (tools/bf.mjs). Routes are registered from server/index.ts.
// The learner builds a project in their own folder; the CLI runs the step checks there (the step and
// every step before it) and reports a pass here. Completion is therefore self-reported, which is fine
// for a personal app. A reported pass also records skill evidence and a build-log row.
import fs from 'node:fs';
import path from 'node:path';
import type { Express } from 'express';
import { db, allProgress, knownLessons } from './db.ts';
import { getCourse } from './content.ts';
import { conceptTitle, skillCatalog } from './learning.ts';
import { CORE_PHASES } from '../shared/tracks.ts';
// @ts-ignore - plain JS module shared with the CLI and the project validator
import { REPO, loadProjects, buildLogMarkdown } from '../tools/bf.mjs';

/** A newly recorded step pass (never a repeated report of a done step, never an undo). */
export interface StepPassedEvent { projectId: string; stepId: string; keyIdeas: string[]; at: Date }
/**
 * Listeners called after a step pass is committed, in order. Other modules register here (the key-idea
 * scheduler credits the step's `keyIdeas` as a retrieval); this file imports nothing from them. A listener
 * that throws is logged and skipped: the pass is already recorded.
 */
export const onStepPassed: Array<(e: StepPassedEvent) => void> = [];

/** The exact commands the project page shows. The CLI is addressed by its full path so they work from the project folder. */
function commands(projectId: string) {
  const tool = `node "${path.join(REPO as string, 'tools', 'bf.mjs')}"`;
  return {
    init: `npm run bf -- init ${projectId}`,
    check: `${tool} check`,
    next: `${tool} next`,
    status: `${tool} status`,
    log: `${tool} log`,
    checkFromRepo: `npm run bf -- check --project ${projectId}`,
    repo: REPO as string,
  };
}

interface ProjectStep { id: string; title: string; xp: number; lessons: string[]; skills: string[]; keyIdeas?: string[]; number: number; slug: string; stepFile: string }
interface Project { id: string; title: string; summary: string; prerequisites: string[]; unlockAfter: string[]; steps: ProjectStep[] }

db.exec(`
  CREATE TABLE IF NOT EXISTS project_steps (
    project_id TEXT NOT NULL, step_id TEXT NOT NULL, completed_at TEXT NOT NULL,
    PRIMARY KEY (project_id, step_id)
  );
  CREATE TABLE IF NOT EXISTS project_workspaces (project_id TEXT PRIMARY KEY, path TEXT NOT NULL);
`);
// What bf reported with the pass (checks, commit), for the build log. Older databases lack the column.
if (!(db.prepare('PRAGMA table_info(project_steps)').all() as { name: string }[]).some((column) => column.name === 'summary_json')) {
  db.exec('ALTER TABLE project_steps ADD COLUMN summary_json TEXT;');
}

/**
 * The key of a step in other tables: XP events reuse the exercise_id column with it (so XP totals and
 * streaks include project steps), and automatic evidence rows use it as their artifact.
 */
const stepKey = (projectId: string, stepId: string) => `project:${projectId}/${stepId}`;

/** What the build log keeps about a pass. Everything is optional; unknown fields are dropped. */
export interface StepLog { checks?: number; totalChecks?: number; commit?: string; subject?: string; dirty?: boolean }

function cleanLog(report: unknown): StepLog {
  const raw = (report && typeof report === 'object' ? report : {}) as Record<string, unknown>;
  const log: StepLog = {};
  const count = (value: unknown) => (Number.isInteger(value) && (value as number) >= 0 && (value as number) < 100_000 ? value as number : undefined);
  if (count(raw.checks) !== undefined) log.checks = count(raw.checks);
  if (count(raw.totalChecks) !== undefined) log.totalChecks = count(raw.totalChecks);
  if (typeof raw.commit === 'string' && /^[0-9a-f]{4,40}$/.test(raw.commit)) log.commit = raw.commit;
  if (typeof raw.subject === 'string' && raw.subject.trim()) log.subject = raw.subject.trim().slice(0, 200);
  if (typeof raw.dirty === 'boolean') log.dirty = raw.dirty;
  return log;
}

interface StepRow { completedAt: string; log: StepLog }

function completedSteps(projectId: string): Map<string, StepRow> {
  const rows = db.prepare('SELECT step_id, completed_at, summary_json FROM project_steps WHERE project_id = ?').all(projectId) as { step_id: string; completed_at: string; summary_json: string | null }[];
  return new Map(rows.map((row) => {
    let log: StepLog = {};
    try { log = row.summary_json ? cleanLog(JSON.parse(row.summary_json)) : {}; } catch { /* A damaged row still counts as done. */ }
    return [row.step_id, { completedAt: row.completed_at, log }];
  }));
}

function workspaceOf(projectId: string): string | null {
  const row = db.prepare('SELECT path FROM project_workspaces WHERE project_id = ?').get(projectId) as { path: string } | undefined;
  return row?.path ?? null;
}

/** A lesson link with its title, or null when the lesson no longer exists. */
function lessonLink(url: string): { url: string; title: string; courseTitle: string } | null {
  const [, , courseId, moduleId, lessonId] = url.split('/');
  const course = getCourse(courseId);
  const lesson = course?.modules.find((module) => module.id === moduleId)?.lessons.find((candidate) => candidate.id === lessonId);
  return course && lesson ? { url, title: lesson.title, courseTitle: course.title } : null;
}

/**
 * The skills a pass of this step is evidence for: the module of every lesson the step links to
 * (`/lesson/<course>/<module>/<lesson>` → `<course>/<module>`) plus the step's explicit `skills`.
 * Only skills the app knows are kept, so every one shows up on the Progress page.
 */
export function stepSkills(step: Pick<ProjectStep, 'lessons' | 'skills'>): { id: string; title: string }[] {
  const catalog = skillCatalog();
  const ids = new Set<string>();
  for (const url of step.lessons) {
    const [, , courseId, moduleId] = url.split('/');
    ids.add(`${courseId}/${moduleId}`);
  }
  for (const id of step.skills ?? []) ids.add(id);
  return [...ids].flatMap((id) => {
    const skill = catalog.get(id);
    return skill && skill.kind !== 'lesson' ? [{ id, title: skill.title || conceptTitle(id) }] : [];
  });
}

// ---- Unlock points on the path ----

type Progress = Map<string, { status: string }>;
/** What the learner has finished, read once per request. */
interface Learner { progress: Progress; known: Set<string> }
const currentLearner = (): Learner => ({ progress: new Map(allProgress().map((row) => [row.exercise_id, row])), known: knownLessons() });

/** Whether every core lesson of the course is solved or tested out. */
function courseFinished(courseId: string, { progress, known }: Learner): boolean {
  const course = getCourse(courseId);
  if (!course) return true;
  for (const mod of course.modules) for (const lesson of mod.lessons) {
    const core = lesson.exercises.filter((ex) => ex.tier === 'core');
    if (!core.length || known.has(`${course.id}/${mod.id}/${lesson.id}`)) continue;
    if (!core.every((ex) => progress.get(ex.id)?.status === 'solved')) return false;
  }
  return true;
}

/** The unlockAfter courses that count: archived and unknown ones are skipped. */
const gateCourses = (project: Project) => (project.unlockAfter ?? project.prerequisites).flatMap((id) => {
  const course = getCourse(id);
  return course && !course.archived ? [course] : [];
});

const CORE_ORDER = CORE_PHASES.flatMap((phase) => phase.lanes.flatMap((lane) => lane.courses));
/** A course's place on the guided path: the core courses in path order, then every other course by its number. */
function pathPosition(courseId: string): number {
  const index = CORE_ORDER.indexOf(courseId);
  if (index >= 0) return index;
  const course = getCourse(courseId);
  return course ? CORE_ORDER.length + course.order : Number.MAX_SAFE_INTEGER;
}

/**
 * Where a project unlocks on the path: the latest of its unlockAfter courses, then the earliest (task-web,
 * after react-state and fullstack-crud, comes before inventory-api, after fullstack-crud alone), then its id.
 */
function compareUnlock(a: Project, b: Project): number {
  const rank = (project: Project) => {
    const positions = gateCourses(project).map((course) => pathPosition(course.id));
    return positions.length ? [Math.max(...positions), Math.min(...positions)] : [-1, -1];
  };
  const [ra, rb] = [rank(a), rank(b)];
  return ra[0] - rb[0] || ra[1] - rb[1] || a.id.localeCompare(b.id);
}

/** The projects in the order they unlock on the path (task-api, task-web, inventory-api, ship-it). */
export const inPathOrder = <T extends Project>(list: T[]): T[] => [...list].sort(compareUnlock);

/**
 * Null when the project is open: it is started, or every unlockAfter course is finished. Otherwise the
 * courses still to finish. A locked project can still be opened and read; Today does not offer it.
 */
function projectLock(project: Project, learner: Learner, started: boolean): { after: string[]; courses: { id: string; title: string }[] } | null {
  if (started) return null;
  const open = gateCourses(project).filter((course) => !courseFinished(course.id, learner));
  return open.length ? { after: open.map((course) => course.id), courses: open.map((course) => ({ id: course.id, title: course.title })) } : null;
}

function summary(project: Project, learner: Learner = currentLearner()) {
  const done = completedSteps(project.id);
  // Only an unbroken run of steps from the start counts; a row after a gap cannot exist, but stay safe.
  const firstOpen = project.steps.findIndex((step) => !done.has(step.id));
  const doneCount = firstOpen === -1 ? project.steps.length : firstOpen;
  const steps = project.steps.map((step, index) => ({
    id: step.id,
    number: step.number,
    title: step.title,
    xp: step.xp,
    done: index < doneCount,
    completedAt: index < doneCount ? done.get(step.id)?.completedAt ?? null : null,
    state: index < doneCount ? 'done' as const : index === doneCount ? 'current' as const : 'locked' as const,
    /** What bf reported with the pass: checks and commit. Empty until the step is done. */
    log: index < doneCount ? done.get(step.id)?.log ?? {} : {},
    skills: stepSkills(step),
    /** Key idea ids a pass of this step retrieves (project.json `keyIdeas`; empty when the step has none). */
    keyIdeas: step.keyIdeas ?? [],
  }));
  const workspace = workspaceOf(project.id);
  return {
    id: project.id,
    title: project.title,
    summary: project.summary,
    /** 1-based place in the path order of every project (see inPathOrder). */
    order: inPathOrder(projects()).findIndex((candidate) => candidate.id === project.id) + 1,
    prerequisites: project.prerequisites.flatMap((id) => { const course = getCourse(id); return course ? [{ id: course.id, title: course.title }] : []; }),
    locked: projectLock(project, learner, doneCount > 0),
    steps,
    stepsTotal: steps.length,
    stepsDone: doneCount,
    xpTotal: steps.reduce((sum, step) => sum + step.xp, 0),
    xpEarned: steps.reduce((sum, step) => sum + (step.done ? step.xp : 0), 0),
    complete: doneCount === steps.length,
    currentStepId: steps[doneCount]?.id ?? null,
    workspace,
  };
}

function detail(project: Project) {
  const base = summary(project);
  return {
    ...base,
    commands: commands(project.id),
    steps: base.steps.map((step, index) => ({
      ...step,
      // The file path comes from the project loader, never from the request.
      markdown: fs.readFileSync(project.steps[index].stepFile, 'utf8').replace(/\r\n/g, '\n'),
      lessons: project.steps[index].lessons.flatMap((url) => lessonLink(url) ?? []),
    })),
  };
}

let loaded: Project[] | null = null;
/** The projects on disk, read once per server process (registerProjects and nextProjectStep share them). */
function projects(): Project[] {
  loaded ??= loadProjects() as Project[];
  return loaded;
}

// ---- Projects on the path ----

export interface NextProjectStep {
  projectId: string;
  title: string;
  step: { id: string; number: number; title: string; xp: number; total: number };
  url: string;
  why: string;
}

/** Whether every core lesson of the project's unlockAfter courses is solved or tested out (null when not). */
function coursesFinished(project: Project, learner: Learner) {
  const courses = gateCourses(project);
  if (courses.some((course) => !courseFinished(course.id, learner))) return null;
  return { titles: courses.map((course) => course.title) };
}

const listTitles = (titles: string[]) => (titles.length <= 1 ? titles.join('') : `${titles.slice(0, -1).join(', ')} and ${titles.at(-1)}`);

/**
 * The project step Today should offer next, or null. A project is offered once the core of its
 * `unlockAfter` courses is complete (task-api: express-api + sql-data; task-web: react-state +
 * fullstack-crud). The step is the project's current (first open) one. A project in progress wins over
 * a new one; among new ones, the one that unlocks first on the path (the Projects page order).
 */
export function nextProjectStep(progress: Progress = new Map(allProgress().map((row) => [row.exercise_id, row])), known: Set<string> = knownLessons()): NextProjectStep | null {
  const candidates: { result: NextProjectStep; started: boolean; order: number; lastAt: string }[] = [];
  const ordered = inPathOrder(projects());
  for (const project of ordered) {
    const done = completedSteps(project.id);
    const index = project.steps.findIndex((step) => !done.has(step.id));
    if (index === -1) continue;
    const gate = coursesFinished(project, { progress, known });
    const started = index > 0;
    if (!gate && !started) continue;
    const step = project.steps[index];
    const lastAt = [...done.values()].reduce((latest, row) => (row.completedAt > latest ? row.completedAt : latest), '');
    const why = started
      ? `You are on step ${step.number} of ${project.steps.length} of ${project.title}.`
      : gate!.titles.length
        ? `You finished ${listTitles(gate!.titles)}. This project puts them to work in a real app in your own editor.`
        : `${project.title} is ready to start.`;
    candidates.push({
      result: {
        projectId: project.id, title: project.title,
        step: { id: step.id, number: step.number, title: step.title, xp: step.xp, total: project.steps.length },
        url: `/projects/${encodeURIComponent(project.id)}`, why,
      },
      started, order: ordered.indexOf(project), lastAt,
    });
  }
  candidates.sort((a, b) => Number(b.started) - Number(a.started) || b.lastAt.localeCompare(a.lastAt) || a.order - b.order);
  return candidates[0]?.result ?? null;
}

// ---- Evidence and the build log ----

/** Automatic evidence rows (newest first): one per skill of every passed project step. */
export function projectStepEvidence(): { projectId: string; stepId: string; skillId: string; title: string; note: string; createdAt: string }[] {
  const rows = db.prepare("SELECT skill_id, title, artifact, note, created_at FROM project_evidence WHERE artifact LIKE 'project:%' ORDER BY id DESC").all() as { skill_id: string; title: string; artifact: string; note: string; created_at: string }[];
  return rows.flatMap((row) => {
    const match = /^project:([^/]+)\/(.+)$/.exec(row.artifact);
    return match ? [{ projectId: match[1], stepId: match[2], skillId: row.skill_id, title: row.title, note: row.note, createdAt: row.created_at }] : [];
  });
}

function recordEvidence(project: Project, step: ProjectStep, log: StepLog, at: string) {
  const key = stepKey(project.id, step.id);
  db.prepare('DELETE FROM project_evidence WHERE artifact = ?').run(key);
  const checks = log.totalChecks ?? log.checks;
  const note = `${checks !== undefined ? `${checks} checks passed in steps 1-${step.number}` : `Steps 1-${step.number} passed`} (bf check)${log.commit ? `, commit ${log.commit}` : ''}.`;
  for (const skill of stepSkills(step)) {
    db.prepare('INSERT INTO project_evidence (skill_id, title, artifact, note, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(skill.id, `${project.title}, step ${step.number}: ${step.title}`, key, note, at);
  }
}

/** The build log of every project with at least one step done (or of one project) as Markdown. */
export function buildLog(projectId?: string, now = new Date()): string {
  const chosen = projects().filter((project) => !projectId || project.id === projectId);
  return buildLogMarkdown(chosen.map((project) => {
    const base = summary(project);
    return {
      id: project.id, title: project.title, workspace: base.workspace, stepsTotal: base.stepsTotal,
      entries: base.steps.filter((step) => step.done).map((step) => ({ number: step.number, title: step.title, completedAt: step.completedAt, ...step.log, skills: step.skills.map((skill) => skill.title) })),
    };
  }), { generatedAt: now.toISOString() }) as string;
}

// ---- Routes ----

export function registerProjects(app: Express): void {
  const list = projects();
  const byId = new Map(list.map((project) => [project.id, project]));
  // Ids from the URL are only ever used as keys into the loaded projects.
  const find = (projectId: string, stepId?: string) => {
    const project = byId.get(projectId);
    const index = project && stepId !== undefined ? project.steps.findIndex((step) => step.id === stepId) : -1;
    return { project, index, step: index >= 0 ? project!.steps[index] : undefined };
  };

  app.get('/api/projects', (_req, res) => {
    const learner = currentLearner();
    res.json(inPathOrder(list).map((project) => summary(project, learner)));
  });

  // Registered before /api/projects/:projectId, which would otherwise take these names as project ids.
  app.get('/api/projects/next', (_req, res) => res.json({ next: nextProjectStep() }));
  app.get('/api/projects/evidence', (_req, res) => res.json(projectStepEvidence()));
  app.get('/api/projects/log', (req, res) => {
    const projectId = typeof req.query.project === 'string' ? req.query.project : undefined;
    if (projectId && !byId.has(projectId)) return res.status(404).json({ error: 'project not found' });
    res.type('text/markdown; charset=utf-8').send(buildLog(projectId));
  });

  app.get('/api/projects/:projectId', (req, res) => {
    const { project } = find(req.params.projectId);
    if (!project) return res.status(404).json({ error: 'project not found' });
    res.json(detail(project));
  });

  // Remembers where the learner keeps the project, to show it in the UI. The server never reads from this path.
  app.post('/api/projects/:projectId/workspace', (req, res) => {
    const { project } = find(req.params.projectId);
    if (!project) return res.status(404).json({ error: 'project not found' });
    const folder = req.body?.path;
    if (typeof folder !== 'string' || !folder.trim() || folder.length > 1000 || folder.includes('\0') || !path.isAbsolute(folder))
      return res.status(400).json({ error: 'An absolute folder path of at most 1000 characters is required.' });
    db.prepare('INSERT INTO project_workspaces (project_id, path) VALUES (?, ?) ON CONFLICT(project_id) DO UPDATE SET path = excluded.path').run(project.id, path.normalize(folder));
    res.json({ workspace: workspaceOf(project.id) });
  });

  app.post('/api/projects/:projectId/steps/:stepId/complete', (req, res, next) => {
    const { project, step, index } = find(req.params.projectId, req.params.stepId);
    if (!project) return res.status(404).json({ error: 'project not found' });
    if (!step) return res.status(404).json({ error: 'step not found' });
    const report = req.body?.summary;
    if (report !== undefined && JSON.stringify(report).length > 4000) return res.status(400).json({ error: 'The summary is too large.' });
    const done = completedSteps(project.id);
    const blocking = project.steps.slice(0, index).find((earlier) => !done.has(earlier.id));
    if (blocking) return res.status(409).json({ error: `Steps are completed in order. Finish step ${blocking.number}, "${blocking.title}", first.` });
    let xpAwarded = 0;
    if (!done.has(step.id)) {
      const at = new Date();
      const now = at.toISOString();
      const log = cleanLog(report);
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('INSERT INTO project_steps (project_id, step_id, completed_at, summary_json) VALUES (?, ?, ?, ?)').run(project.id, step.id, now, JSON.stringify(log));
        // Repeated reports of a done step never get here, so XP is awarded once per completion. Undo
        // (DELETE below) removes the XP event too, so a step completed again after an undo earns it again;
        // this lookup only guards against an XP row that outlived its step row.
        if (!db.prepare('SELECT 1 FROM xp_events WHERE exercise_id = ?').get(stepKey(project.id, step.id))) {
          db.prepare('INSERT INTO xp_events (ts, exercise_id, xp) VALUES (?, ?, ?)').run(now, stepKey(project.id, step.id), step.xp);
          xpAwarded = step.xp;
        }
        recordEvidence(project, step, log, now);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        return next(error);
      }
      // After the commit, so a listener never sees (or breaks) a half-written pass.
      const event: StepPassedEvent = { projectId: project.id, stepId: step.id, keyIdeas: [...(step.keyIdeas ?? [])], at };
      for (const listener of onStepPassed) {
        try { listener(event); } catch (error) { console.warn(`[projects] an onStepPassed listener failed for ${project.id}/${step.id}: ${(error as Error)?.message ?? error}`); }
      }
    }
    res.json({ ...detail(project), xpAwarded, alreadyComplete: done.has(step.id) });
  });

  // Undo: clears this step and every later one, so the completed steps stay an unbroken run. Their XP and
  // their automatic evidence go with them.
  app.delete('/api/projects/:projectId/steps/:stepId', (req, res, next) => {
    const { project, step, index } = find(req.params.projectId, req.params.stepId);
    if (!project) return res.status(404).json({ error: 'project not found' });
    if (!step) return res.status(404).json({ error: 'step not found' });
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const later of project.steps.slice(index)) {
        db.prepare('DELETE FROM project_steps WHERE project_id = ? AND step_id = ?').run(project.id, later.id);
        db.prepare('DELETE FROM xp_events WHERE exercise_id = ?').run(stepKey(project.id, later.id));
        db.prepare('DELETE FROM project_evidence WHERE artifact = ?').run(stepKey(project.id, later.id));
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      return next(error);
    }
    res.json(detail(project));
  });
}
