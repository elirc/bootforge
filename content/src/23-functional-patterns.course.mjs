import currying from './23-functional-patterns/currying.mjs';
import composition from './23-functional-patterns/composition.mjs';
import iterators from './23-functional-patterns/iterators.mjs';
import generators from './23-functional-patterns/generators.mjs';
import fpUtilities from './23-functional-patterns/fp-utilities.mjs';
import practiceLab from './23-functional-patterns/practice-lab.mjs';

export default {
  id: 'functional-patterns',
  strict: true,
  order: 23,
  title: 'Iterators, Generators & Functional Patterns',
  description:
    'Advanced function craft beyond Functions Deep Dive — currying and point-free composition, the iterator and generator protocols, lazy sequences, and the memoize/debounce/immutable-update utilities every FP toolkit is made of.',
  modules: [currying, composition, iterators, generators, fpUtilities, practiceLab],
};
