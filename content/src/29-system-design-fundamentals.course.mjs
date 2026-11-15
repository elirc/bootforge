import requirementsEstimation from './29-system-design-fundamentals/requirements-estimation.mjs';
import scalingReads from './29-system-design-fundamentals/scaling-reads.mjs';
import scalingWrites from './29-system-design-fundamentals/scaling-writes.mjs';
import asyncQueues from './29-system-design-fundamentals/async-queues.mjs';
import reliability from './29-system-design-fundamentals/reliability.mjs';
import observability from './29-system-design-fundamentals/observability.mjs';
import practiceLab from './29-system-design-fundamentals/practice-lab.mjs';

export default {
  id: 'system-design-fundamentals',
  order: 29,
  strict: true,
  title: 'System Design Fundamentals',
  description:
    'Reason about whole systems: turn requirements into back-of-envelope numbers, scale reads with load balancers, replicas and cache tiers, scale writes with partitioning and consistent hashing, decouple work with queues and the outbox pattern, survive failure with timeouts, retries, breakers and SLO math, and see inside it all with logs, metrics, percentiles and traces. Every component is a deterministic in-memory simulation in plain JavaScript that reuses techniques from earlier courses.',
  modules: [requirementsEstimation, scalingReads, scalingWrites, asyncQueues, reliability, observability, practiceLab],
};
