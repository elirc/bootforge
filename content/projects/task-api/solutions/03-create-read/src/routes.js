import { Router } from 'express';
import { createTask, getTask } from './tasks.js';

export function tasksRouter({ db, now }) {
  const router = Router();

  // Nobody signs in yet, so tasks have no owner. Step 8 changes this one line.
  const ownerOf = () => null;
  // Route parameters are text. Anything that is not a positive whole number cannot be a task id.
  const idOf = (req) => (/^[1-9]\d*$/.test(req.params.id) ? Number(req.params.id) : null);

  router.post('/', (req, res) => {
    const body = req.body ?? {};
    // Copy named fields only. Spreading the body would let a client set ownerId, status or version.
    const input = {
      title: String(body.title ?? '').trim(),
      description: body.description ?? '',
      priority: body.priority ?? 'medium',
      dueDate: body.dueDate ?? null,
      tags: [...(body.tags ?? [])],
    };
    const task = createTask(db, ownerOf(req), input, now());
    res.status(201).location(`/tasks/${task.id}`).json(task);
  });

  router.get('/:id', (req, res) => {
    const task = getTask(db, ownerOf(req), idOf(req));
    if (!task) return res.status(404).json({ error: 'Task not found.' });
    res.json(task);
  });

  return router;
}
