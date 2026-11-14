// The entry point: reads the config, opens the database and listens.
import { DatabaseSync } from 'node:sqlite';
import { createApp } from './app.js';
import { ConfigError, loadConfig } from './config.js';

function start() {
  let config;
  try {
    config = loadConfig(process.env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    // Fail fast, before opening anything: the message lists every bad variable.
    console.error(error.message);
    process.exitCode = 1;
    return;
  }
  const db = new DatabaseSync(config.databaseFile);
  const app = createApp({ db, readOnly: config.readOnly });
  const server = app.listen(config.port, config.host, () => {
    console.error(`pinboard listening on http://${config.host}:${server.address().port}`);
  });
}

start();
