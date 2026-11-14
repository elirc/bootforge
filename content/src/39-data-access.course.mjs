import repositories from './39-data-access/repositories.mjs';
import queryBuilders from './39-data-access/query-builders.mjs';
import ormConcepts from './39-data-access/orm-concepts.mjs';
import nPlusOne from './39-data-access/n-plus-one.mjs';
import transactionsLifecycle from './39-data-access/transactions-lifecycle.mjs';
import practiceLab from './39-data-access/practice-lab.mjs';
import { applyCoreShape } from './39-data-access/core-shape.mjs';

export default applyCoreShape({
  id: 'data-access',
  order: 39,
  track: 'backend',
  title: 'Data Access Layers',
  description:
    'Build the layer between your code and the database: repositories and data mappers over real SQLite (node:sqlite, in memory), a safe query builder, reading the SQL that Prisma, Drizzle, Kysely and Knex calls send, the ideas inside ORMs (identity map, unit of work, lazy loading), N+1 detection and fixes in plain and ORM code, transactions that span repositories, migrations and seeding, and soft deletes with query scopes. Every database exercise runs real SQL; the ORMs are shown as code to read, and fakes and spies are plain JavaScript.',
  modules: [repositories, queryBuilders, ormConcepts, nPlusOne, transactionsLifecycle, practiceLab],
});
