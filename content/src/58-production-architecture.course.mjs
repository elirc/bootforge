import deploySafety from './58-production-architecture/deploy-safety.mjs';
import backupsDr from './58-production-architecture/backups-dr.mjs';
import capacityAutoscaling from './58-production-architecture/capacity-autoscaling.mjs';
import faultIsolation from './58-production-architecture/fault-isolation.mjs';
import multiRegion from './58-production-architecture/multi-region-residency.mjs';
import dataLifecycle from './58-production-architecture/data-lifecycle.mjs';
import smells from './58-production-architecture/smells.mjs';
import strangler from './58-production-architecture/strangler.mjs';
import liveData from './58-production-architecture/live-data.mjs';
import legacyStrategy from './58-production-architecture/legacy-strategy.mjs';
import practiceLab from './58-production-architecture/practice-lab.mjs';
import { applyCore } from './58-production-architecture/core.mjs';

// Production and evolution (wave 15, c17b): the production follow-ups of course 58 plus modules 2-5 of
// Architecture Review & Legacy Evolution (60, archived; its module 1 moved to Critique this design, 71).
// The four carried modules are copies of 60's sources (smells, strangler, live-data, legacy-strategy) with their
// own helper file `_ae.mjs`; 60's files stay unchanged for the archive.
export default applyCore({
  id: 'production-architecture',
  order: 58,
  track: 'architecture',
  title: 'Production and evolution',
  description:
    'A senior elective on the follow-ups that come after a design is on the board, and on changing a system that already runs. Prerequisites: courses 29-32 (system design) and 54 (System Design Interview Practice). ' +
    'Ship changes safely across mixed-version fleets, services and old mobile clients; defend RPO and RTO with backups, point-in-time recovery and DR tiers; size for AZ loss and growth runway and autoscale without flapping; ' +
    'bound blast radius with cells, shuffle sharding and static stability; home tenants in regions and audit every copy for residency; design retention, archival and erasure, including crypto-shredding; ' +
    'diagnose a distributed monolith and shared tables from evidence; strangle a monolith behind a routing seam with parallel runs and cutover gates; move live data and reshard by range with a rollback window; and fund debt work and sunset old systems. ' +
    'Practice is estimates, design reviews of real diffs, diagrams, debugging sessions and written answers with a senior upgrade, plus deterministic code drills: calculators, planners, analyzers and simulations over injected clocks. ' +
    'Point-in-time restore and archival run on real in-memory SQLite (node:sqlite), and crypto-shredding uses real AES-256-GCM from node:crypto with injected keys and fixed test-only IVs.',
  modules: [deploySafety, backupsDr, capacityAutoscaling, faultIsolation, multiRegion, dataLifecycle, smells, strangler, liveData, legacyStrategy, practiceLab],
});
