// The entry point: reads the config, opens the database, listens, and shuts down cleanly.
import { DatabaseSync } from 'node:sqlite';
import { createApp } from './app.js';
import { ConfigError, loadConfig } from './config.js';
import { createLogger } from './logger.js';

function start() {
  let config;
  try {
    config = loadConfig(process.env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    // Fail fast, before opening anything. The logger is not set up yet, so this goes to stderr.
    console.error(error.message);
    process.exitCode = 1;
    return;
  }

  const logger = createLogger({ level: config.logLevel });
  const db = new DatabaseSync(config.databaseFile);
  const app = createApp({ db, readOnly: config.readOnly, logger });
  const server = app.listen(config.port, config.host, () => {
    logger.info('listening', { host: config.host, port: server.address().port, nodeEnv: config.nodeEnv });
  });

  let stopping = false;
  function shutdown(signal) {
    if (stopping) return;
    stopping = true;
    logger.info('shutting down', { signal, timeoutMs: config.shutdownTimeoutMs });

    // If open requests do not finish in time, cut them off: the platform would kill us soon anyway.
    let timedOut = false;
    const deadline = setTimeout(() => {
      timedOut = true;
      logger.error('shutdown timed out with requests still open', { timeoutMs: config.shutdownTimeoutMs });
      server.closeAllConnections();
    }, config.shutdownTimeoutMs);
    deadline.unref();

    // close() stops accepting connections and waits for the open ones. A keep-alive connection that
    // goes idle after its last response would hold it open, so close idle ones as they appear.
    const sweep = setInterval(() => server.closeIdleConnections(), 100);
    sweep.unref();
    server.close((error) => {
      clearInterval(sweep);
      clearTimeout(deadline);
      db.close();
      logger.info('stopped', { signal, clean: !timedOut });
      // A non-zero code tells the platform that requests were dropped.
      process.exitCode = error || timedOut ? 1 : 0;
    });
  }
  // Docker, Kubernetes and most platforms send SIGTERM; Ctrl+C in a terminal sends SIGINT.
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start();
