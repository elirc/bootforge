// Not a check. 10-alerts-outbox runs this in a child process to play a worker that dies mid-job:
// it opens the same database file, claims a row and POSTs it; the check kills the process while the
// supplier holds the request open, so the worker never records the outcome.
//   node _outbox-child.mjs <workspace> <database file> <webhook url> <now in ms> <lease ms>
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const [workspace, file, webhookUrl, at, leaseMs] = process.argv.slice(2);
const { createWorker } = await import(pathToFileURL(path.join(workspace, 'src', 'worker.js')).href);
const db = new DatabaseSync(file);
const time = Number(at);
const worker = createWorker({ db, now: () => time, webhookUrl, timeoutMs: 60_000, leaseMs: Number(leaseMs), maxAttempts: 5, baseDelayMs: 1000, random: () => 1 });
await worker.runOnce();
