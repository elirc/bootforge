import typeAnnotations from './06-ts-basics/type-annotations.mjs';
import unionsNarrowing from './06-ts-basics/unions-narrowing.mjs';
import systemsView from './06-ts-basics/systems-view.mjs';
import practiceLab from './06-ts-basics/practice-lab.mjs';

export default {
  id: 'ts-basics',
  strict: true,
  order: 6,
  title: 'TypeScript Basics',
  description:
    'Annotations, interfaces, unions, and narrowing — the type system that catches CRUD bugs before the code ever runs.',
  modules: [typeAnnotations, { ...unionsNarrowing, lessons: [...unionsNarrowing.lessons, systemsView] }, practiceLab],
};
