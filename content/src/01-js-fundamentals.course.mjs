import values from './01-js-fundamentals/values.mjs';
import controlFlow from './01-js-fundamentals/control-flow.mjs';
import functions from './01-js-fundamentals/functions.mjs';
import practiceLab from './01-js-fundamentals/practice-lab.mjs';

export default {
  id: 'js-fundamentals',
  strict: true,
  order: 1,
  title: 'JavaScript Fundamentals',
  description:
    'Variables, types, numbers, strings, control flow, and functions — the bedrock under every webapp.',
  modules: [values, controlFlow, functions, practiceLab],
};
