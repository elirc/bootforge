import boundaries from './56-architecture-decisions/boundaries.mjs';
import communication from './56-architecture-decisions/communication.mjs';
import dataStores from './56-architecture-decisions/data-stores.mjs';
import edges from './56-architecture-decisions/edges.mjs';
import judgment from './56-architecture-decisions/judgment.mjs';
import adrs from './56-architecture-decisions/adrs.mjs';
import practiceLab from './56-architecture-decisions/practice-lab.mjs';
import { wave15 } from './56-architecture-decisions/wave15.mjs';

export default {
  id: 'architecture-decisions',
  order: 56,
  track: 'architecture',
  title: 'Architecture Decisions & Boundaries',
  description:
    'Prerequisites: courses 29 and 31 (system design fundamentals and CRUD system design) and 55 (the design interview: method and scoring). Make and defend the big architecture choices interviewers ask about for CRUD web products: monolith, modular monolith or services and where module boundaries go; which calls stay synchronous and how contracts evolve between independently deployed services; which data stores and key designs fit the access patterns; API style, page rendering and client data architecture, and policies for clients you cannot force-upgrade; build versus buy and cost models; and recording, defending and revisiting decisions in ADRs. Every topic lesson includes mid-versus-senior guidance, "which answer is senior?" checks, and written mock answers with split Mid bar and Senior bar rubrics (self-assessed). Code drills are deterministic plain-JS analyzers, rule tables and toy cost models over dependency graphs, schemas, access patterns and decision logs; the service, cache, CDN and cloud-billing models are simplified simulations, and no real network, cluster or bill is involved.',
  modules: [boundaries, communication, dataStores, edges, judgment, adrs, practiceLab].map(wave15),
};
