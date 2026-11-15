import strategies from './53-code-reading/strategies.mjs';
import tracing from './53-code-reading/tracing.mjs';
import summarizing from './53-code-reading/summarizing.mjs';
import testsAndFeatures from './53-code-reading/tests-and-features.mjs';
import refactorReview from './53-code-reading/refactor-review.mjs';
import practiceLab from './53-code-reading/practice-lab.mjs';

export default {
  id: 'code-reading',
  order: 53,
  strict: true,
  track: 'code-reading',
  title: 'Reading Unfamiliar Code',
  description:
    'Read code you did not write: find entry points and map call graphs, follow names and data shapes, trace execution by hand (loops, references, closures, async order), summarize what a function really does, state its invariants and contract, learn a module from its tests, add features and refactor while the tests stay green, and review diffs for behavior changes. Every snippet is plain, deterministic JavaScript run in Node.',
  modules: [strategies, tracing, summarizing, testsAndFeatures, refactorReview, practiceLab],
};
