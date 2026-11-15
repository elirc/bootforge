import pgBasics from './77-postgres-practice/pg-basics.mjs';
import upserts from './77-postgres-practice/upserts-constraints.mjs';
import jsonbArrays from './77-postgres-practice/jsonb-arrays.mjs';
import pgQueries from './77-postgres-practice/pg-queries.mjs';
import pgTransactions from './77-postgres-practice/pg-transactions.mjs';
import practiceLab from './77-postgres-practice/practice-lab.mjs';
import { tagByDoing } from './77-postgres-practice/_local.mjs';

export default {
  id: 'postgres-practice',
  order: 77,
  track: 'backend',
  strict: true,
  title: 'Postgres in Practice',
  description:
    'Move a CRUD backend from SQLite habits to Postgres, against a real Postgres engine (PGlite, Postgres compiled to WebAssembly, running inside the grader): strict types, $1 placeholders and = ANY($1) arrays; INSERT, UPDATE and DELETE with RETURNING; SQLSTATE error codes mapped to HTTP; ON CONFLICT upserts, insert-once and newest-version-wins writes; partial and expression unique indexes with soft deletes, and CHECK constraints in migrations; jsonb containment and in-place updates, array columns; DISTINCT ON, aggregate FILTER, generate_series reports in UTC and keyset pagination with row comparisons; and transactions, atomic transfers and FOR UPDATE SKIP LOCKED job queues. Functions take a client with the node-postgres query(text, params) shape.',
  modules: [pgBasics, upserts, jsonbArrays, pgQueries, pgTransactions, practiceLab].map(tagByDoing),
};
