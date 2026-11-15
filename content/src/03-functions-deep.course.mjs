import higherOrder from './03-functions-deep/higher-order.mjs';
import appliedPatterns from './03-functions-deep/applied-patterns.mjs';
import practiceLab from './03-functions-deep/practice-lab.mjs';

export default {
  id: 'functions-deep',
  strict: true,
  order: 3,
  title: 'Functions Deep Dive',
  description:
    'Functions as values — the single idea powering every callback, middleware, event handler, and hook you will ever write.',
  modules: [higherOrder, appliedPatterns, practiceLab],
};
