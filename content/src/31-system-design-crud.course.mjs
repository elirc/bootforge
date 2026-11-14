import dataModeling from './31-system-design-crud/data-modeling.mjs';
import multiTenancy from './31-system-design-crud/multi-tenancy.mjs';
import concurrency from './31-system-design-crud/concurrency.mjs';
import schemaEvolution from './31-system-design-crud/schema-evolution.mjs';
import listsSearch from './31-system-design-crud/lists-search.mjs';
import sideEffects from './31-system-design-crud/side-effects.mjs';
import practiceLab from './31-system-design-crud/practice-lab.mjs';
import directUploads from './31-system-design-crud/uploads.mjs';
import { applyDesignCore } from './31-system-design-crud/design-core.mjs';

export default applyDesignCore({
  id: 'system-design-crud',
  order: 31,
  title: 'System Design for CRUD Apps',
  description:
    'The systems problems a CRUD developer actually hits as an app grows from one Express + SQLite box into a multi-tenant product: data models that survive deletes, history and new id schemes; tenant isolation and authorization; races and lost updates; zero-downtime schema changes; fast lists, search and reports; and side effects like cache invalidation, webhooks, background jobs and direct-to-storage uploads. Data-layer exercises run real in-memory SQLite; everything else is a deterministic plain-JS simulation.',
  modules: [dataModeling, multiTenancy, concurrency, schemaEvolution, listsSearch, { ...sideEffects, lessons: [...sideEffects.lessons, directUploads] }, practiceLab],
});
