// Local projects checked by the `bf` CLI (tools/bf.mjs). Routes are registered from server/index.ts.
// The learner builds a project in their own folder; the CLI runs the step checks there and reports a
// pass here. Completion is therefore self-reported, which is fine for a personal app.
import fs from 'node:fs';
import path from 'node:path';
import type { Express } from 'express';
import { db } from './db.ts';
import { getCourse } from './content.ts';
// @ts-ignore - plain JS module shared with the CLI and the project validator
import { REPO, loadProjects } from '../tools/bf.mjs';

/** The exact commands the project page shows. The CLI is addressed by its full path so they work from the project folder. */
function commands(projectId: string) {
  const tool = `node "${path.join(REPO as string, 'tools', 'bf.mjs')}"`;
  return {
    init: `npm run bf -- init ${projectId}`,
    check: `${tool} check`,
    next: `${tool} next`,
    status: `${tool} status`,
    checkFromRepo: `npm run bf -- check --project ${projectId}`,
    repo: REPO as string,
  };
}

interface ProjectStep { id: string; title: string; xp: number; lessons: string[]; number: number; slug: string; stepFile: string }
interface Project { id: string; title: string; summary: string; prerequisites: string[]; steps: ProjectStep[] }

db.exec(`
  CREATE TABLE IF NOT EXISTS project_steps (
    project_id TEXT NOT NULL, step_id TEXT NOT NULL, completed_at TEXT NOT NULL,
    PRIMARY KEY (project_id, step_id)
  );
  CREATE TABLE IF NOT EXISTS project_workspaces (project_id TEXT PRIMARY KEY, path TEXT NOT NULL);
`);

/** XP events for project steps reuse the exercise_id column with this prefix, so XP totals and streaks include them. */
const xpKey = (projectId: string, stepId: string) => `project:${projectId}/${stepId}`;

function completedSteps(projectId: string): Map<string, string> {
  const rows = db.prepare('SELECT step_id, completed_at FROM project_steps WHERE project_id = ?').all(projectId) as { step_id: string; completed_at: string }[];
  return new Map(rows.map((row) => [row.step_id, row.completed_at]));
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

function summary(project: Project) {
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
    completedAt: index < doneCount ? done.get(step.id) ?? null : null,
    state: index < doneCount ? 'done' as const : index === doneCount ? 'current' as const : 'locked' as const,
  }));
  return {
    id: project.id,
    title: project.title,
    summary: project.summary,
    prerequisites: project.prerequisites.flatMap((id) => { const course = getCourse(id); return course ? [{ id: course.id, title: course.title }] : []; }),
    steps,
    stepsTotal: steps.length,
    stepsDone: doneCount,
    xpTotal: steps.reduce((sum, step) => sum + step.xp, 0),
    xpEarned: steps.reduce((sum, step) => sum + (step.done ? step.xp : 0), 0),
    complete: doneCount === steps.length,
    currentStepId: steps[doneCount]?.id ?? null,
    workspace: workspaceOf(project.id),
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

export function registerProjects(app: Express): void {
  const projects = loadProjects() as Project[];
  const byId = new Map(projects.map((project) => [project.id, project]));
  // Ids from the URL are only ever used as keys into the loaded projects.
  const find = (projectId: string, stepId?: string) => {
    const project = byId.get(projectId);
    const index = project && stepId !== undefined ? project.steps.findIndex((step) => step.id === stepId) : -1;
    return { project, index, step: index >= 0 ? project!.steps[index] : undefined };
  };

  app.get('/api/projects', (_req, res) => res.json(projects.map(summary)));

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
      const now = new Date().toISOString();
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('INSERT INTO project_steps (project_id, step_id, completed_at) VALUES (?, ?, ?)').run(project.id, step.id, now);
        // XP is awarded once per step, even if the step row was undone and completed again.
        if (!db.prepare('SELECT 1 FROM xp_events WHERE exercise_id = ?').get(xpKey(project.id, step.id))) {
          db.prepare('INSERT INTO xp_events (ts, exercise_id, xp) VALUES (?, ?, ?)').run(now, xpKey(project.id, step.id), step.xp);
          xpAwarded = step.xp;
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        return next(error);
      }
    }
    res.json({ ...detail(project), xpAwarded, alreadyComplete: done.has(step.id) });
  });

  // Undo: clears this step and every later one, so the completed steps stay an unbroken run. The XP goes with them.
  app.delete('/api/projects/:projectId/steps/:stepId', (req, res, next) => {
    const { project, step, index } = find(req.params.projectId, req.params.stepId);
    if (!project) return res.status(404).json({ error: 'project not found' });
    if (!step) return res.status(404).json({ error: 'step not found' });
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const later of project.steps.slice(index)) {
        db.prepare('DELETE FROM project_steps WHERE project_id = ? AND step_id = ?').run(project.id, later.id);
        db.prepare('DELETE FROM xp_events WHERE exercise_id = ?').run(xpKey(project.id, later.id));
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      return next(error);
    }
    res.json(detail(project));
  });
}
