import foundations from './40-background-jobs/foundations.mjs';
import queuesWorkers from './40-background-jobs/queues-workers.mjs';
import retriesFailures from './40-background-jobs/retries-failures.mjs';
import scheduling from './40-background-jobs/scheduling.mjs';
import outboxObservability from './40-background-jobs/outbox-observability.mjs';
import liveUpdates from './40-background-jobs/live-updates.mjs';
import practiceLab from './40-background-jobs/practice-lab.mjs';
import { applyCoreShape } from './40-background-jobs/core-shape.mjs';

export default applyCoreShape({
  id: 'background-jobs',
  order: 40,
  track: 'backend',
  title: 'Background Work & Live Updates',
  description:
    'Move slow and fragile work out of the request and keep the page up to date while it runs: job payloads and state machines, an in-memory queue with leases, workers that claim jobs atomically and drain on shutdown, concurrency limits, job retry policies with budgets and circuit breakers, dead-letter queues, idempotent handlers, cron schedules, a transactional outbox over real SQLite, queue observability, and live updates with Server-Sent Events, reconnects, heartbeats, presence and ordered state sync. Queues, workers, clocks and connections are deterministic simulations; the outbox, job claims and schedule claims use real node:sqlite in memory. Absorbs the real-time part of the archived Events, Queues & Real-Time Apps course.',
  modules: [foundations, queuesWorkers, retriesFailures, scheduling, outboxObservability, liveUpdates, practiceLab],
});
