import generics from './07-ts-apps/generics.mjs';
import modeling from './07-ts-apps/modeling.mjs';

export default {
  id: 'ts-apps',
  order: 7,
  title: 'TypeScript for Applications',
  description:
    'Generics, constraints, discriminated unions, runtime validation, and DTO mapping — the type techniques real codebases lean on every day.',
  modules: [generics, modeling],
};
