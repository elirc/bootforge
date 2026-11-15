import contract from './50-project-expenses/contract.mjs';
import uiState from './50-project-expenses/ui-state.mjs';
import forms from './50-project-expenses/forms.mjs';
import budgetsReports from './50-project-expenses/budgets-reports.mjs';
import offlineSync from './50-project-expenses/offline-sync.mjs';
import practiceLab from './50-project-expenses/practice-lab.mjs';

export default {
  id: 'project-expenses',
  order: 50,
  strict: true,
  track: 'projects',
  title: 'Project: Expense Tracker (React + API)',
  description:
    'Build an expense tracker front to back, one layer at a time: a typed API contract with DTO parsers and a shared error envelope, money math in integer cents with deterministic Intl currency formatting, reducer-driven UI state rendered as element trees, an expense form with validation, retries and idempotency keys, category budgets and chart-ready monthly reports, and an offline outbox that syncs and resolves version conflicts with a three-way merge. Everything runs as plain Node: components are simulated as pure functions returning { type, props, children } trees, the server is a set of pure handlers, and the network and browser storage are fakes. Nothing starts a browser, a server, or a real connection.',
  modules: [contract, uiState, forms, budgetsReports, offlineSync, practiceLab],
};
