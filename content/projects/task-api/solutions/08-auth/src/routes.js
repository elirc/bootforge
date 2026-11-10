import { Router } from 'express';
import { createTask, destroyTask, getTask, listTasks, restoreTask, softDeleteTask, updateTask } from './tasks.js';
import { ApiError, notFound } from './errors.js';
import { parseListQuery, validateCreate, validatePatch } from './validation.js';

export function tasksRouter({ db, now }) {
  const router = Router();

  // requireAuth ran before this router, so req.user is always set here.
  const ownerOf = (req) => req.user.id;
  // Route parameters are text. Anything that is not a positive whole number cannot be a task id.
  const idOf = (req) => (/^[1-9]\d*$/.test(req.params.id) ? Number(req.params.id) : null);

  router.post('/', (req, res) => {
    const input = validateCreate(req.body);
    const task = createTask(db, ownerOf(req), input, now());
    res.status(201).location(`/tasks/${task.id}`).json(task);
  });

  router.get('/', (req, res) => {
    res.json(listTasks(db, ownerOf(req), parseListQuery(req.query)));
  });

  router.get('/:id', (req, res) => {
    const task = getTask(db, ownerOf(req), idOf(req));
    if (!task) throw notFound('Task not found.');
    res.json(task);
  });

  router.patch('/:id', (req, res) => {
    const { version, changes } = validatePatch(req.body);
    const current = getTask(db, ownerOf(req), idOf(req));
    if (!current) throw notFound('Task not found.');
    if (changes.status !== undefined && changes.status !== current.status) {
      changes.completedAt = changes.status === 'done' ? now() : null;
    }
    const updated = version === current.version ? updateTask(db, ownerOf(req), current.id, version, changes, now()) : null;
    if (!updated) {
      throw new ApiError(409, 'version_conflict', 'The task changed since you loaded it. Fetch it again and retry.', { currentVersion: current.version });
    }
    res.json(updated);
  });

  router.delete('/:id', (req, res) => {
    const removed = req.query.permanent === 'true'
      ? destroyTask(db, ownerOf(req), idOf(req))
      : softDeleteTask(db, ownerOf(req), idOf(req), now());
    if (!removed) throw notFound('Task not found.');
    res.status(204).end();
  });

  router.post('/:id/restore', (req, res) => {
    const task = restoreTask(db, ownerOf(req), idOf(req), now());
    if (!task) throw notFound('Task not found.');
    res.json(task);
  });

  return router;
}
