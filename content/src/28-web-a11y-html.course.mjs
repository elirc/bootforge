import semanticStructure from './28-web-a11y-html/semantic-structure.mjs';
import escaping from './28-web-a11y-html/escaping.mjs';
import forms from './28-web-a11y-html/forms.mjs';
import ariaKeyboard from './28-web-a11y-html/aria-keyboard.mjs';
import auditing from './28-web-a11y-html/auditing.mjs';
import practiceLab from './28-web-a11y-html/practice-lab.mjs';

export default {
  id: 'web-a11y-html',
  strict: true,
  order: 28,
  title: 'Semantic HTML, Forms & Accessibility',
  description:
    'Build pages everyone can use — semantic landmarks and outlines, safe escaping and URL handling, labelled and validated forms, correct ARIA and keyboard patterns, and automated audits from linters to WCAG contrast math, all on plain HTML strings and element trees.',
  modules: [semanticStructure, escaping, forms, ariaKeyboard, auditing, practiceLab],
};
