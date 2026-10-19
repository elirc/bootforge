import foundations from './04-async-js/foundations.mjs';
import patterns from './04-async-js/patterns.mjs';
import practiceLab from './04-async-js/practice-lab.mjs';

export default {
  id: 'async-js',
  order: 4,
  title: 'Asynchronous JavaScript',
  description:
    'Promises, async/await, and the event loop — how webapps talk to servers and databases without freezing.',
  modules: [foundations, patterns, practiceLab],
};
