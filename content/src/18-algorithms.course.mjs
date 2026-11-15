import complexity from './18-algorithms/complexity.mjs';
import twoPointers from './18-algorithms/two-pointers.mjs';
import mapsSets from './18-algorithms/maps-sets.mjs';
import stacksQueues from './18-algorithms/stacks-queues.mjs';
import recursionTrees from './18-algorithms/recursion-trees.mjs';
import sorting from './18-algorithms/sorting.mjs';
import practiceLab from './18-algorithms/practice-lab.mjs';

export default {
  id: 'algorithms',
  strict: true,
  order: 18,
  title: 'Data Structures & Algorithms',
  description:
    'The classic toolbox behind fast code: Big-O reasoning, two-pointer and sliding-window array techniques, hash maps and sets, stacks and queues, recursion over nested data and trees, and sorting with binary search variants.',
  modules: [complexity, twoPointers, mapsSets, stacksQueues, recursionTrees, sorting, practiceLab],
};
