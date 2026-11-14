import { module_ } from './_lib.mjs';
import warmupBridge from './11-sql-data/warmup-bridge.mjs';
import selectBasics from './11-sql-data/select-basics.mjs';
import filteringAndFunctions from './11-sql-data/filtering-and-functions.mjs';
import grouping from './11-sql-data/grouping.mjs';
import joins from './11-sql-data/joins.mjs';
import insertUpdateDelete from './11-sql-data/insert-update-delete.mjs';
import schemaDesign from './11-sql-data/schema-design.mjs';
import moneyDatesBooleans from './11-sql-data/money-dates-booleans.mjs';
import constraintsAndIntegrity from './11-sql-data/constraints-and-integrity.mjs';
import indexesAndPlans from './11-sql-data/indexes-and-plans.mjs';
import queryBuildingJs from './11-sql-data/query-building-js.mjs';
import systemsView from './11-sql-data/systems-view.mjs';
import practiceLab from './11-sql-data/practice-lab.mjs';
import { withWave15 } from './11-sql-data/wave15.mjs';
import { applyMeta, tags, reviews } from './11-sql-data/_meta.mjs';

export default applyMeta(
  {
    id: 'sql-data',
    order: 11,
    title: 'SQL & Data Modeling',
    description:
      'The database layer under every CRUD app: real SQLite queries, joins, schemas designed from requirements, money and time columns, constraints, indexes read through EXPLAIN QUERY PLAN, and safe SQL built from JavaScript, with notes on what changes in Postgres.',
    modules: [
      module_('queries', 'Queries', [warmupBridge, selectBasics, filteringAndFunctions, grouping, joins].map(withWave15)),
      module_('mutations-and-modeling', 'Mutations & Modeling', [
        insertUpdateDelete,
        schemaDesign,
        moneyDatesBooleans,
        constraintsAndIntegrity,
        indexesAndPlans,
        queryBuildingJs,
        systemsView,
      ].map(withWave15)),
      practiceLab,
    ],
  },
  { tags, reviews }
);
