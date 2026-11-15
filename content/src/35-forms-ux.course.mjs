import formState from './35-forms-ux/form-state.mjs';
import validation from './35-forms-ux/validation.mjs';
import errorUx from './35-forms-ux/error-ux.mjs';
import asyncValidation from './35-forms-ux/async-validation.mjs';
import submissionWizards from './35-forms-ux/submission-wizards.mjs';
import practiceLab from './35-forms-ux/practice-lab.mjs';

export default {
  id: 'forms-ux',
  order: 35,
  strict: true,
  track: 'frontend',
  title: 'Forms, Validation & UX',
  description:
    'Build forms that are correct and pleasant to use: form state models (values, touched, dirty), composable validation rules and schemas, error messages people can act on, accessible error wiring, async and server-side validation, submission states with double-submit prevention, and multi-step wizards. Node has no browser, so inputs, forms, focus, and servers are honest plain-JS simulations; the logic is the same logic you would run in a real UI.',
  modules: [formState, validation, errorUx, asyncValidation, submissionWizards, practiceLab],
};
