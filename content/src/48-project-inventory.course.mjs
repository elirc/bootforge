import catalog from './48-project-inventory/catalog.mjs';
import ledger from './48-project-inventory/ledger.mjs';
import reservations from './48-project-inventory/reservations.mjs';
import alertsIo from './48-project-inventory/alerts-io.mjs';
import reportsAudit from './48-project-inventory/reports-audit.mjs';
import practiceLab from './48-project-inventory/practice-lab.mjs';

export default {
  id: 'project-inventory',
  order: 48,
  strict: true,
  track: 'projects',
  title: 'Project: Inventory Manager',
  description:
    'Build the core of an inventory manager one layer at a time: a validated product catalog with integer-cents money, a stock movements ledger with cached balances, reservations that cannot oversell, low-stock alerts, CSV import and export, valuation and turnover reports, and a tamper-evident audit log. Each lesson builds on the last. Database exercises run real in-memory SQLite (node:sqlite); everything else is plain JavaScript with no server or network.',
  modules: [catalog, ledger, reservations, alertsIo, reportsAudit, practiceLab],
};
