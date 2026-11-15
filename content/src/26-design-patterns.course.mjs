import creationalWiring from './26-design-patterns/creational-wiring.mjs';
import structural from './26-design-patterns/structural.mjs';
import behavioral from './26-design-patterns/behavioral.mjs';
import dataAccess from './26-design-patterns/data-access.mjs';
import refactoring from './26-design-patterns/refactoring.mjs';
import practiceLab from './26-design-patterns/practice-lab.mjs';

export default {
  id: 'design-patterns',
  strict: true,
  order: 26,
  title: 'Design Patterns for Web Apps',
  description:
    'The patterns working web code is built from: factories and dependency injection, adapters, facades, decorators and proxies, strategy/observer/command/state, repositories and units of work over real SQLite, and refactoring tangled conditionals toward them.',
  modules: [creationalWiring, structural, behavioral, dataAccess, refactoring, practiceLab],
};
