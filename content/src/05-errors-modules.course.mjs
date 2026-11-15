import errors from './05-errors-modules/errors.mjs';
import modulesAndData from './05-errors-modules/modules-and-data.mjs';
import systemsView from './05-errors-modules/systems-view.mjs';
import practiceLab from './05-errors-modules/practice-lab.mjs';

export default {
  id: 'errors-modules',
  strict: true,
  order: 5,
  title: 'Errors, Modules & Defensive Code',
  description:
    'Make failure a feature: throw loudly, early, and recoverably — then organize code into modules, closures, dates, and regex you can trust.',
  modules: [errors, { ...modulesAndData, lessons: [...modulesAndData.lessons, systemsView] }, practiceLab],
};
