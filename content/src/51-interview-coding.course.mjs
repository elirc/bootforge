import hashingPointers from './51-interview-coding/hashing-pointers.mjs';
import windowsStacks from './51-interview-coding/windows-stacks.mjs';
import searchIntervals from './51-interview-coding/search-intervals.mjs';
import graphsGrids from './51-interview-coding/graphs-grids.mjs';
import heapsDp from './51-interview-coding/heaps-dp.mjs';
import practiceLab from './51-interview-coding/practice-lab.mjs';
import mixedSet from './51-interview-coding/mixed-set.mjs';
import { treesLesson } from './51-interview-coding/trees.mjs';
import { applyCoreShape } from './51-interview-coding/shape.mjs';

// Wave 15 (c18): trees lesson in graphs-grids, the timed mixed set before the practice lab, and the core shape
// (explain-backs, absorbed Algorithms patterns, core traces, stronger tests) from shape.mjs.
graphsGrids.lessons.push(treesLesson);

const course = {
  id: 'interview-coding',
  order: 51,
  track: 'interview',
  title: 'Coding Interview Patterns',
  description:
    'The handful of patterns behind most coding interview questions, and how to talk through them out loud: clarify, brute force, optimize, test edge cases, and state the complexity. Covers hash maps, prefix sums and grouping keys, two pointers, sliding windows, stacks for nesting, monotonic stacks and deques, binary search on the answer and lower bounds, intervals, BFS and DFS on grids and graphs, topological order, trees and recursion, heaps you build yourself, and dynamic programming basics. Every lesson asks you to say your plan before you code, and a timed mixed set of unlabelled problems trains the part interviews actually test: recognizing which pattern fits.',
  modules: [hashingPointers, windowsStacks, searchIntervals, graphsGrids, heapsDp, mixedSet, practiceLab],
};

applyCoreShape(course);
export default course;
