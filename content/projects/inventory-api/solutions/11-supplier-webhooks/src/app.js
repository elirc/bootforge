import express from 'express';
import { migrate } from './db.js';
import { errorHandler, notFoundHandler } from './errors.js';
import { catalogRouter } from './catalog.js';
import { stockRouter } from './stock.js';
import { reservationsRouter } from './reservations.js';
import { transfersRouter } from './transfers.js';
import { importsRouter } from './imports.js';
import { reportsRouter } from './reports.js';
import { jobsRouter } from './outbox.js';
import { webhooksRouter } from './webhooks.js';

/**
 * Builds the Express app. Everything the app needs from the outside world is passed in:
 *   db   an open node:sqlite DatabaseSync
 *   now  a function that returns the current time in milliseconds
 *   webhookSecret  the secret the supplier signs its webhooks with (default: SUPPLIER_WEBHOOK_SECRET)
 * The checks (and later your own tests) call this with an in-memory database and a fake clock.
 */
export function createApp({ db, now, webhookSecret = process.env.SUPPLIER_WEBHOOK_SECRET }) {
  migrate(db);
  const app = express();
  app.disable('x-powered-by');
  // Before express.json(): the webhook signature is checked against the raw body, which json() would consume.
  app.use(webhooksRouter({ db, now, secret: webhookSecret }));
  app.use(express.json());

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', time: now() });
  });

  app.use(catalogRouter({ db, now }));
  app.use(stockRouter({ db, now }));
  app.use(reservationsRouter({ db, now }));
  app.use(transfersRouter({ db, now }));
  app.use(importsRouter({ db, now }));
  app.use(reportsRouter({ db, now }));
  app.use(jobsRouter({ db, now }));

  // These two go last: one answers requests no route handled, the other turns thrown errors into responses.
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
