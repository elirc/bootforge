import { module_ } from './_lib.mjs';
import warmupBridge from './11-sql-data/warmup-bridge.mjs';
import selectBasics from './11-sql-data/select-basics.mjs';
import filteringAndFunctions from './11-sql-data/filtering-and-functions.mjs';
import grouping from './11-sql-data/grouping.mjs';
import joins from './11-sql-data/joins.mjs';
import insertUpdateDelete from './11-sql-data/insert-update-delete.mjs';
import schemaDesign from './11-sql-data/schema-design.mjs';
import constraintsAndIntegrity from './11-sql-data/constraints-and-integrity.mjs';
import queryBuildingJs from './11-sql-data/query-building-js.mjs';
import systemsView from './11-sql-data/systems-view.mjs';
import practiceLab from './11-sql-data/practice-lab.mjs';
import { applyMeta, tags, reviews } from './11-sql-data/_meta.mjs';

export default applyMeta(
  {
    id: 'sql-data',
    order: 11,
    strict: true,
    title: 'SQL & Data Modeling',
    description:
      'The database layer under every CRUD app: real SQLite queries, joins, schema design, constraints, and building safe SQL from JavaScript.',
    modules: [
      module_('queries', 'Queries', [warmupBridge, selectBasics, filteringAndFunctions, grouping, joins]),
      module_('mutations-and-modeling', 'Mutations & Modeling', [
        insertUpdateDelete,
        schemaDesign,
        constraintsAndIntegrity,
        queryBuildingJs,
        systemsView,
      ]),
      practiceLab,
    ],
  },
  { tags, reviews }
);
