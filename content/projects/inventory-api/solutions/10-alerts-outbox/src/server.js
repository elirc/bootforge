// The entry point: the only file that touches the real clock, the real database file and the network.
// Everything else gets those handed in, which is what makes the app testable.
import { DatabaseSync } from 'node:sqlite';
import { createApp } from './app.js';
import { createWorker } from './worker.js';

const port = Number(process.env.PORT ?? 3000);
const db = new DatabaseSync(process.env.DATABASE_FILE ?? 'inventory.db');
const now = () => Date.now();
const app = createApp({ db, now });

// 127.0.0.1 keeps the API off your local network while you develop.
app.listen(port, '127.0.0.1', () => {
  console.log(`inventory-api listening on http://127.0.0.1:${port}`);
});

// The outbox worker runs in the same process here; in production it would usually be its own process.
if (process.env.SUPPLIER_WEBHOOK_URL) {
  const worker = createWorker({ db, now, webhookUrl: process.env.SUPPLIER_WEBHOOK_URL });
  const tick = () => worker.drain().catch((error) => console.error('outbox worker:', error)).finally(() => setTimeout(tick, 1000).unref());
  tick();
}
