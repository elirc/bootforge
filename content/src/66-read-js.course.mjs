import traceState from './66-read-js/trace-state.mjs';
import closuresThis from './66-read-js/closures-this.mjs';
import asyncOrder from './66-read-js/async-order.mjs';
import bugHuntLab from './66-read-js/bug-hunt-lab.mjs';
import crudLogic from './66-read-js/crud-logic.mjs';
import crudAuth from './66-read-js/crud-auth.mjs';

export default {
  id: 'read-js',
  order: 66,
  strict: true,
  track: 'code-reading',
  title: 'Reading JavaScript: Traces & Bug Hunts',
  description:
    'Read realistic 20–100 line JavaScript the way a debugger runs it: find the accumulators, follow references and mutation, untangle closures and `this`, and predict async order. Step-through visualizations generated from real runs show every variable, call stack and timer, and every bug comes with its fix as a diff.',
  modules: [traceState, closuresThis, asyncOrder, crudLogic, crudAuth, bugHuntLab],
};
