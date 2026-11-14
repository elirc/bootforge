import isolationLocking from './57-distributed-data/isolation-locking.mjs';
import replicationFailover from './57-distributed-data/replication-failover.mjs';
import consistency from './57-distributed-data/consistency.mjs';
import deliverySagas from './57-distributed-data/delivery-sagas.mjs';
import cdcDerived from './57-distributed-data/cdc-derived.mjs';
import eventSourcingWorkflows from './57-distributed-data/event-sourcing-workflows.mjs';
import practiceLab from './57-distributed-data/practice-lab.mjs';
import { wave15 } from './57-distributed-data/wave15.mjs';

export default {
  id: 'distributed-data',
  order: 57,
  track: 'architecture',
  title: 'Distributed Data & Workflows',
  description:
    'The distributed-data follow-ups that come after a senior design answer, ordered roughly from most to least commonly probed. Prerequisites: courses 29 and 31 (system design fundamentals and CRUD system design) and 55 (the design interview). Covers isolation anomalies, row locks and deadlocks; quorums, read repair, failover with leases and fencing tokens; session guarantees, CAP/PACELC per operation and clock pitfalls; end-to-end delivery semantics, sagas, choreography and 2PC; change data capture and keeping derived stores correct; event sourcing, CQRS, durable timers and deterministic replay. Clusters, replicas, partitions, brokers and workflow engines are deterministic plain-JS simulations over injected state and time, and the isolation checkers are simplified teaching models (stricter than Postgres SSI). Lock-ordered transfers, polling cursors, event stores and timer tables run on real in-memory SQLite.',
  modules: [isolationLocking, replicationFailover, consistency, deliverySagas, cdcDerived, eventSourcingWorkflows, practiceLab].map(wave15),
};
