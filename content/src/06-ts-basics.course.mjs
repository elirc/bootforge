import typeAnnotations from './06-ts-basics/type-annotations.mjs';
import unionsNarrowing from './06-ts-basics/unions-narrowing.mjs';

export default {
  id: 'ts-basics',
  order: 6,
  title: 'TypeScript Basics',
  description:
    'Annotations, interfaces, unions, and narrowing — the type system that catches CRUD bugs before the code ever runs.',
  modules: [typeAnnotations, unionsNarrowing],
};
