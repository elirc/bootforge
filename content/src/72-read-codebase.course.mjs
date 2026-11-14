import strategies from './72-read-codebase/strategies.mjs';
import summarizing from './72-read-codebase/summarizing.mjs';
import testsAndFeatures from './72-read-codebase/tests-and-features.mjs';
import refactorReview from './72-read-codebase/refactor-review.mjs';
import practiceLab from './72-read-codebase/practice-lab.mjs';
import { applyCoreShape } from './72-read-codebase/shape.mjs';

// Reading a Codebase (wave 15, c18; review C-09). The strategy modules of course 53 (code-reading, archived: its id
// collided with the code-reading track id) move here; 53's tracing module is dropped because Reading JavaScript (66)
// owns tracing. The module files are copies of 53's, edited in place; shape.mjs adds the wave-15 core shape.
const course = {
  id: 'read-codebase',
  order: 72,
  track: 'code-reading',
  title: 'Reading a Codebase',
  description:
    'Work in code you did not write: start at the entry points and map the call graph before editing, follow the shape of the data instead of trusting names, write a one-sentence contract for a function before you change it, find and check the invariants every write must keep, learn a module from its tests, pin untested behaviour with characterization tests, add a feature in the house style, refactor in small steps under green tests, and review a diff for behaviour changes and weakened tests before style. Tracing by hand is assumed from Reading JavaScript. Every snippet is plain, deterministic JavaScript run in Node.',
  modules: [strategies, summarizing, testsAndFeatures, refactorReview, practiceLab],
};

applyCoreShape(course);
export default course;
