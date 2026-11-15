import deploySafety from './58-production-architecture/deploy-safety.mjs';
import backupsDr from './58-production-architecture/backups-dr.mjs';
import capacityAutoscaling from './58-production-architecture/capacity-autoscaling.mjs';
import faultIsolation from './58-production-architecture/fault-isolation.mjs';
import multiRegion from './58-production-architecture/multi-region-residency.mjs';
import dataLifecycle from './58-production-architecture/data-lifecycle.mjs';
import practiceLab from './58-production-architecture/practice-lab.mjs';

export default {
  id: 'production-architecture',
  order: 58,
  strict: true,
  track: 'architecture',
  title: 'Production Architecture: Deploys, DR & Capacity',
  description:
    'The production follow-ups that come after a design is on the board, for mid and senior CRUD web interviews. Prerequisites: courses 29-32 (system design) and 54 (System Design Interview Practice). ' +
    'Ship changes safely across mixed-version fleets, services and old mobile clients; defend RPO and RTO with backups, point-in-time recovery and DR tiers; size for AZ loss, compute growth runway and design autoscaling that does not flap; ' +
    'bound blast radius with cells, shuffle sharding, tenant placement and static stability; home tenants in regions and audit data residency; and design retention, archival and erasure, including crypto-shredding. ' +
    'Code drills are deterministic calculators, planners and validators; fleets, regions, autoscalers and control planes are simplified simulations over injected clocks and tick indexes. ' +
    'Point-in-time restore and archival run on real in-memory SQLite (node:sqlite), and crypto-shredding uses real AES-256-GCM from node:crypto with injected keys and fixed test-only IVs.',
  modules: [deploySafety, backupsDr, capacityAutoscaling, faultIsolation, multiRegion, dataLifecycle, practiceLab],
};
