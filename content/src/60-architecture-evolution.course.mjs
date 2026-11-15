import reviewing from './60-architecture-evolution/reviewing.mjs';
import smells from './60-architecture-evolution/smells.mjs';
import strangler from './60-architecture-evolution/strangler.mjs';
import liveData from './60-architecture-evolution/live-data.mjs';
import legacyStrategy from './60-architecture-evolution/legacy-strategy.mjs';
import practiceLab from './60-architecture-evolution/practice-lab.mjs';

export default {
  id: 'architecture-evolution',
  order: 60,
  strict: true,
  track: 'architecture',
  title: 'Architecture Review & Legacy Evolution',
  description:
    'Prerequisites: System Design Fundamentals, Case Studies, and System Design for CRUD Apps and its cases (29-32), plus System Design Interview Practice (54). Many senior loops include a "critique this design" or "evolve our legacy system" round. This course trains reviewing a design doc for SPOFs, unbounded resources and risk; diagnosing distributed monoliths and shared databases from runtime evidence; strangling a monolith with a routing facade, parallel runs and cutover gates; moving live data between stores with a rollback window and resharding by range; and prioritizing debt, planning multi-quarter migrations and sunsetting systems. Code drills are deterministic plain-JS analyzers, routers and planners over injected topologies, traces, logs and metrics. Services, stores, replication streams and clusters are simulations over plain objects, and they simplify timing, networks and failure detection; nothing talks to a real network or database.',
  modules: [reviewing, smells, strangler, liveData, legacyStrategy, practiceLab],
};
