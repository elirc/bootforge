import reviewLens from './71-critique-design/review-lens.mjs';
import plantedFlaws from './71-critique-design/planted-flaws.mjs';
import { applyCore } from './71-critique-design/core.mjs';

// Critique this design (wave 15, c17b; C R7). Module 1 is module 1 of Architecture Review & Legacy Evolution
// (60, archived), copied with its helper file as `_cd.mjs`, plus "Review your own design". Module 2 turns the design
// PR reviews of courses 29-32 into diff reviews and diagram critiques with planted flaws.
export default applyCore({
  id: 'critique-design',
  order: 71,
  track: 'architecture',
  title: 'Critique this design',
  description:
    'The "here is our design, what concerns you?" round, and the weekly senior duty behind it. Prerequisites: System Design Fundamentals (29) and System Design for CRUD Apps (31); Production and evolution (58) and Security Architecture (59) help. ' +
    'Read a design like a reviewer: single points of failure, unbounded things, failure handling, data ownership and operability, judged against the stated scale; write findings with evidence, impact, a fix and a blocking label; ' +
    'find planted flaws on design diagrams (a synchronous vendor call on the request path, a single point of failure, a sync cycle, publish before persist, a cache nothing invalidates, a shared database) and in real pull requests; then review your own inventory-api design document. ' +
    'Practice is diagram critiques, diff reviews, small deterministic graph analyzers and written reviews graded against a checklist.',
  modules: [reviewLens, plantedFlaws],
});
