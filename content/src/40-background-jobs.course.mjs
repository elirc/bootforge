import foundations from './40-background-jobs/foundations.mjs';
import queuesWorkers from './40-background-jobs/queues-workers.mjs';
import retriesFailures from './40-background-jobs/retries-failures.mjs';
import scheduling from './40-background-jobs/scheduling.mjs';
import outboxObservability from './40-background-jobs/outbox-observability.mjs';
import practiceLab from './40-background-jobs/practice-lab.mjs';

export default {
  id: 'background-jobs',
  order: 40,
  strict: true,
  track: 'backend',
  title: 'Background Jobs & Queues',
  description:
    'Move slow and fragile work out of the request: design job payloads and state machines, build an in-memory queue with leases, write workers with concurrency limits, retry with backoff into dead-letter queues, make handlers idempotent, parse cron expressions and schedule jobs, relay a transactional outbox over real SQLite, and observe queues in production. Queues, workers, and clocks are deterministic plain-JS simulations driven by a fake clock; the outbox, processed-job markers, and schedule claims use real node:sqlite in memory.',
  modules: [foundations, queuesWorkers, retriesFailures, scheduling, outboxObservability, practiceLab],
};
