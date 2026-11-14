import scale from './61-design-follow-ups/scale.mjs';
import failure from './61-design-follow-ups/failure.mjs';
import correctness from './61-design-follow-ups/correctness.mjs';
import change from './61-design-follow-ups/change.mjs';
import operability from './61-design-follow-ups/operability.mjs';
import practiceLab from './61-design-follow-ups/practice-lab.mjs';

export default {
  id: 'design-follow-ups',
  order: 61,
  track: 'architecture',
  title: 'The Follow-Up Gauntlet',
  description:
    'Prerequisites: System Design Fundamentals (29), System Design for CRUD Apps (31) and Design Leveling (55). Distributed Data (57), Production Architecture (58) and Security Architecture (59) are retrieved here, not re-taught. ' +
    'This course is the follow-up bank: the mock interview mode (/mock) injects these six structures into every case, and the Case Library (62) uses them in each case\'s follow-ups. ' +
    'Much of the second half of a typical design round is follow-ups, and this course trains six that come up often: "What happens at 10x?", "What about your biggest customer?", "What if this dies, and what happens when it comes back?", "How do you know the data is right?", "How would you roll it out and test it?", and "How would you know it is broken at 3am?". ' +
    'Each lesson teaches a repeatable answer structure, contrasts a mid-level answer with a senior one, and drills the mechanism behind it. ' +
    'Code drills are deterministic planners, rule tables, and small tick simulations; clusters, caches, fleets and queues are simulations that leave out real networks and timing. Tenant moves, invariant checks and repairs run on real in-memory SQLite.',
  modules: [scale, failure, correctness, change, operability, practiceLab],
};
