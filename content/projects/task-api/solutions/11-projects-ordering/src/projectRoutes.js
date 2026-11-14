import { Router } from 'express';
import { ApiError, badRequest, notFound, validationFailed } from './errors.js';
import { validateCreate } from './validation.js';
import {
  createProject, createProjectTask, deleteBlockers, deleteProject, getProject, getProjectTask,
  isBlocked, listProjectTasks, listProjects, moveProjectTask, rankAfter,
} from './projects.js';

const idOf = (text) => (/^[1-9]\d*$/.test(String(text)) ? Number(text) : null);

function validateName(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 100) throw validationFailed([{ field: 'name', message: 'Name is required, at most 100 characters.' }]);
  return name;
}

/** { after: task id or null (the top), version }. Every problem at once, as elsewhere in the API. */
function validateMove(body) {
  const problems = [];
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw badRequest([{ field: 'body', message: 'Send a JSON object.' }]);
  if (!('after' in body) || (body.after !== null && !Number.isInteger(body.after))) problems.push({ field: 'after', message: 'after is the id of the task to move behind, or null to move to the top.' });
  if (!Number.isInteger(body.version) || body.version < 1) problems.push({ field: 'version', message: 'Send the version of the task you are moving.' });
  if (problems.length) throw validationFailed(problems);
  return { after: body.after, version: body.version };
}

const notEmpty = (blockers) => new ApiError(409, 'project_not_empty',
  'This project still has tasks. Move or permanently delete them first; GET /projects/:id?dryRun=delete shows what is left.', blockers);

export function projectsRouter({ db, now }) {
  const router = Router();
  const ownerOf = (req) => req.user.id;

  /** The project of the URL, or a 404 when it does not exist or is someone else's. */
  const projectOf = (req) => {
    const project = getProject(db, ownerOf(req), idOf(req.params.id));
    if (!project) throw notFound('Project not found.');
    return project;
  };
  const taskOf = (req, project) => {
    const task = getProjectTask(db, ownerOf(req), project.id, idOf(req.params.taskId));
    if (!task) throw notFound('Task not found in this project.');
    return task;
  };

  router.post('/', (req, res) => {
    const project = createProject(db, ownerOf(req), validateName(req.body), now());
    res.status(201).location(`/projects/${project.id}`).json(project);
  });

  router.get('/', (req, res) => {
    res.json({ items: listProjects(db, ownerOf(req)) });
  });

  router.get('/:id', (req, res) => {
    const project = projectOf(req);
    if (req.query.dryRun === undefined) return res.json(project);
    if (req.query.dryRun !== 'delete') throw badRequest([{ field: 'dryRun', message: 'dryRun can only be "delete".' }]);
    // The impact preview: what DELETE would do, without doing it.
    const blockers = deleteBlockers(db, project.id);
    res.json({ action: 'delete', allowed: !isBlocked(blockers), blockers });
  });

  router.delete('/:id', (req, res) => {
    const result = deleteProject(db, ownerOf(req), idOf(req.params.id));
    if (!result) throw notFound('Project not found.');
    if (!result.deleted) throw notEmpty(result.blockers);
    res.status(204).end();
  });

  router.post('/:id/tasks', (req, res) => {
    const project = projectOf(req);
    const task = createProjectTask(db, ownerOf(req), project.id, validateCreate(req.body), now());
    res.status(201).location(`/projects/${project.id}/tasks/${task.id}`).json(task);
  });

  router.get('/:id/tasks', (req, res) => {
    const project = projectOf(req);
    res.json({ items: listProjectTasks(db, ownerOf(req), project.id) });
  });

  router.get('/:id/tasks/:taskId', (req, res) => {
    res.json(taskOf(req, projectOf(req)));
  });

  router.post('/:id/tasks/:taskId/move', (req, res) => {
    const project = projectOf(req);
    const task = taskOf(req, project);
    const { after, version } = validateMove(req.body);
    let lower = null;
    if (after !== null) {
      const anchor = after === task.id ? null : getProjectTask(db, ownerOf(req), project.id, after);
      if (!anchor) throw validationFailed([{ field: 'after', message: 'after must be another task in this project, or null for the top.' }]);
      lower = anchor.rank;
    }
    const moved = version === task.version
      ? moveProjectTask(db, ownerOf(req), project.id, task.id, version, rankAfter(db, project.id, lower, task.id), now())
      : null;
    if (!moved) {
      throw new ApiError(409, 'version_conflict', 'The task changed since you loaded it. Fetch it again and retry.', { currentVersion: task.version });
    }
    res.json(moved);
  });

  return router;
}
