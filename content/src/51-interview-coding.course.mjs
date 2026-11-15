import hashingPointers from './51-interview-coding/hashing-pointers.mjs';
import windowsStacks from './51-interview-coding/windows-stacks.mjs';
import searchIntervals from './51-interview-coding/search-intervals.mjs';
import graphsGrids from './51-interview-coding/graphs-grids.mjs';
import heapsDp from './51-interview-coding/heaps-dp.mjs';
import practiceLab from './51-interview-coding/practice-lab.mjs';

export default {
  id: 'interview-coding',
  order: 51,
  strict: true,
  track: 'interview',
  title: 'Coding Interview Patterns',
  description:
    'The handful of patterns behind most coding interview questions, and how to talk through them out loud: clarify, brute force, optimize, test edge cases, and state the complexity. Covers hash maps and prefix sums, two pointers, sliding windows, monotonic stacks and deques, binary search on the answer, intervals, BFS and DFS on grids and graphs, topological order, heaps you build yourself, and dynamic programming basics. It builds on the Algorithms course with new classic problems and puts the weight on recognizing which pattern fits.',
  modules: [hashingPointers, windowsStacks, searchIntervals, graphsGrids, heapsDp, practiceLab],
};
