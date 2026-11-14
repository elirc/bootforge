// The entry point: the only file that touches the real clock, the real database file and the network.
// Everything else gets those handed in, which is what makes the app testable.
import { DatabaseSync } from 'node:sqlite';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3000);
const db = new DatabaseSync(process.env.DATABASE_FILE ?? 'inventory.db');
const app = createApp({ db, now: () => Date.now() });

// 127.0.0.1 keeps the API off your local network while you develop.
app.listen(port, '127.0.0.1', () => {
  console.log(`inventory-api listening on http://127.0.0.1:${port}`);
});
