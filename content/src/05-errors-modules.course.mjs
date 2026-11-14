import errors from './05-errors-modules/errors.mjs';
import modulesAndData from './05-errors-modules/modules-and-data.mjs';
import systemsView from './05-errors-modules/systems-view.mjs';
import practiceLab from './05-errors-modules/practice-lab.mjs';

export default {
  id: 'errors-modules',
  order: 5,
  title: 'Errors, Modules & Defensive Code',
  description:
    'Make failure a feature: throw loudly and early, wrap errors with causes, validate at the boundary, and organize code into ES modules with a small public API.',
  modules: [errors, { ...modulesAndData, lessons: [...modulesAndData.lessons, systemsView] }, practiceLab],
};
