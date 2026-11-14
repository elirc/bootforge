import formState from './35-forms-ux/form-state.mjs';
import validation from './35-forms-ux/validation.mjs';
import errorUx from './35-forms-ux/error-ux.mjs';
import asyncValidation from './35-forms-ux/async-validation.mjs';
import submissionWizards from './35-forms-ux/submission-wizards.mjs';
import practiceLab from './35-forms-ux/practice-lab.mjs';
import { formMarkup } from './35-forms-ux/new-lessons.mjs';
import { applyReinforcement } from './35-forms-ux/reinforce.mjs';

export default applyReinforcement({
  id: 'forms-ux',
  order: 35,
  track: 'frontend',
  title: 'Accessible Forms & UX',
  description:
    'Forms that work for everyone, graded on a real DOM with getByRole and getByLabelText: labels, groups and input types, ARIA state and live regions, built-in constraint validation, form state with FormData, composable rules and schemas, error messages people can act on, accessible error wiring and summaries, async and server-side validation, double-submit prevention, unsaved-changes warnings and versioned autosave, and multi-step wizards that keep focus. Deep-dive drills that rebuild the logic as plain functions stay as extras.',
  modules: [formMarkup, formState, validation, errorUx, asyncValidation, submissionWizards, practiceLab],
});
