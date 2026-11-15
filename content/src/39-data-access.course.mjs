import repositories from './39-data-access/repositories.mjs';
import queryBuilders from './39-data-access/query-builders.mjs';
import ormConcepts from './39-data-access/orm-concepts.mjs';
import nPlusOne from './39-data-access/n-plus-one.mjs';
import transactionsLifecycle from './39-data-access/transactions-lifecycle.mjs';
import practiceLab from './39-data-access/practice-lab.mjs';

export default {
  id: 'data-access',
  order: 39,
  strict: true,
  track: 'backend',
  title: 'Data Access Layers',
  description:
    'Build the layer between your code and the database: repositories and data mappers over real SQLite (node:sqlite, in memory), a safe query builder, the ideas inside ORMs (identity map, unit of work, lazy loading), N+1 detection and fixes, transactions that span repositories, migrations and seeding, and soft deletes with query scopes. Every database exercise runs real SQL; fakes and spies are plain JavaScript.',
  modules: [repositories, queryBuilders, ormConcepts, nPlusOne, transactionsLifecycle, practiceLab],
};
