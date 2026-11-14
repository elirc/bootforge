import express from 'express';
import { migrate } from './db.js';
import { tasksRouter } from './routes.js';
import { errorHandler, notFoundHandler } from './errors.js';
import { authRouter, requireAuth } from './auth.js';
import { projectsRouter } from './projectRoutes.js';

/**
 * Builds the Express app. Everything the app needs from the outside world is passed in:
 *   db   an open node:sqlite DatabaseSync
 *   now  a function that returns the current time in milliseconds
 * The checks (and later your own tests) call this with an in-memory database and a fake clock.
 */
export function createApp({ db, now }) {
  migrate(db);
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', time: now() });
  });

  app.use(authRouter({ db, now }));
  // Everything under /tasks needs a session. /health and sign-in stay open.
  app.use('/tasks', requireAuth({ db, now }), tasksRouter({ db, now }));
  app.use('/projects', requireAuth({ db, now }), projectsRouter({ db, now }));

  // These two go last: one catches requests no route answered, the other catches every thrown error.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
