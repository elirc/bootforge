import { module_ } from './_lib.mjs';
import multiTableJoins from './21-sql-advanced/multi-table-joins.mjs';
import selfAndAntiJoins from './21-sql-advanced/self-and-anti-joins.mjs';
import groupHaving from './21-sql-advanced/group-having.mjs';
import conditionalAggregation from './21-sql-advanced/conditional-aggregation.mjs';
import subqueries from './21-sql-advanced/subqueries.mjs';
import ctes from './21-sql-advanced/ctes.mjs';
import rankingWindows from './21-sql-advanced/ranking-windows.mjs';
import windowAggregates from './21-sql-advanced/window-aggregates.mjs';
import schemaIntegrity from './21-sql-advanced/schema-integrity.mjs';
import indexes from './21-sql-advanced/indexes.mjs';
import transactions from './21-sql-advanced/transactions.mjs';
import upserts from './21-sql-advanced/upserts.mjs';
import systemsView from './21-sql-advanced/systems-view.mjs';
import practiceLab from './21-sql-advanced/practice-lab.mjs';

export default {
  id: 'sql-advanced',
  order: 21,
  strict: true,
  title: 'Advanced SQL & Data Modeling',
  description:
    'The sequel to SQL & Data Modeling: multi-table and self-joins, reporting aggregation, subqueries and recursive CTEs, window functions, defensive schema design, and transactional writes — all against real SQLite.',
  modules: [
    module_('joins-mastery', 'Joins Mastery', [multiTableJoins, selfAndAntiJoins]),
    module_('aggregation', 'Aggregation Deep Dive', [groupHaving, conditionalAggregation]),
    module_('subqueries-ctes', 'Subqueries & CTEs', [subqueries, ctes]),
    module_('window-functions', 'Window Functions', [rankingWindows, windowAggregates]),
    module_('schema-integrity', 'Schema Design & Integrity', [schemaIntegrity, indexes]),
    module_('transactions-upserts', 'Transactions, Upserts & Migrations', [transactions, upserts, systemsView]),
    practiceLab,
  ],
};
