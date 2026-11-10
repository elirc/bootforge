import { Router } from 'express';
import { createTask, getTask } from './tasks.js';
import { notFound } from './errors.js';
import { validateCreate } from './validation.js';

export function tasksRouter({ db, now }) {
  const router = Router();

  // Nobody signs in yet, so tasks have no owner. Step 8 changes this one line.
  const ownerOf = () => null;
  // Route parameters are text. Anything that is not a positive whole number cannot be a task id.
  const idOf = (req) => (/^[1-9]\d*$/.test(req.params.id) ? Number(req.params.id) : null);

  router.post('/', (req, res) => {
    const input = validateCreate(req.body);
    const task = createTask(db, ownerOf(req), input, now());
    res.status(201).location(`/tasks/${task.id}`).json(task);
  });

  router.get('/:id', (req, res) => {
    const task = getTask(db, ownerOf(req), idOf(req));
    if (!task) throw notFound('Task not found.');
    res.json(task);
  });

  return router;
}
