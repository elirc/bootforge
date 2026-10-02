import errors from './05-errors-modules/errors.mjs';
import modulesAndData from './05-errors-modules/modules-and-data.mjs';

export default {
  id: 'errors-modules',
  order: 5,
  title: 'Errors, Modules & Defensive Code',
  description:
    'Make failure a feature: throw loudly, early, and recoverably — then organize code into modules, closures, dates, and regex you can trust.',
  modules: [errors, modulesAndData],
};
