import express from 'express';
import { silentLogger } from './logger.js';

/**
 * Builds the notes API. Everything from the outside world is passed in:
 *   db        an open node:sqlite DatabaseSync
 *   now       a function that returns the current time in milliseconds
 *   readOnly  when true, writes answer 503 (used during maintenance)
 *   logger    { debug, info, warn, error }(msg, fields) from src/logger.js
 */
export function createApp({ db, now = () => Date.now(), readOnly = false, logger = silentLogger }) {
  db.exec(`CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
    created_at INTEGER NOT NULL
  )`);

  const app = express();
  app.disable('x-powered-by');

  // One line per request, written when the response has been sent, so the status is the real one.
  app.use((req, res, next) => {
    const started = now();
    res.on('finish', () => {
      logger.info('request', { method: req.method, path: req.path, status: res.statusCode, durationMs: now() - started });
    });
    next();
  });
  app.use(express.json());

  // Health check for the load balancer or orchestrator: it proves the process can still reach its database.
  app.get('/healthz', (req, res) => {
    try {
      db.prepare('SELECT 1').get();
      res.json({ status: 'ok' });
    } catch (error) {
      logger.warn('health check failed', { error });
      res.status(503).json({ status: 'unavailable' });
    }
  });

  app.get('/notes', (req, res) => {
    res.json({ items: db.prepare('SELECT id, title, created_at AS createdAt FROM notes ORDER BY id').all() });
  });

  app.get('/notes/:id', (req, res) => {
    const note = db.prepare('SELECT id, title, created_at AS createdAt FROM notes WHERE id = ?').get(Number(req.params.id));
    if (!note) return res.status(404).json({ error: { code: 'not_found', message: `There is no note ${req.params.id}.` } });
    res.json(note);
  });

  app.post('/notes', (req, res) => {
    if (readOnly) return res.status(503).json({ error: { code: 'read_only', message: 'The service is read-only right now. Try again later.' } });
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title || title.length > 200) return res.status(400).json({ error: { code: 'validation_failed', message: 'title must be 1 to 200 characters.' } });
    const createdAt = now();
    const { lastInsertRowid } = db.prepare('INSERT INTO notes (title, created_at) VALUES (?, ?)').run(title, createdAt);
    res.status(201).json({ id: Number(lastInsertRowid), title, createdAt });
  });

  app.use((req, res) => res.status(404).json({ error: { code: 'not_found', message: `There is no ${req.method} ${req.path} endpoint.` } }));
  // Express recognises an error handler by its four parameters.
  app.use((error, req, res, next) => {
    if (error?.type === 'entity.parse.failed') return res.status(400).json({ error: { code: 'invalid_json', message: 'The request body is not valid JSON.' } });
    logger.error('unhandled error', { method: req.method, path: req.path, error });
    res.status(500).json({ error: { code: 'internal', message: 'Something went wrong.' } });
  });

  return app;
}
