import parentChild from './65-crud-relations/parent-child.mjs';
import hierarchies from './65-crud-relations/hierarchies.mjs';
import ordering from './65-crud-relations/ordering.mjs';
import manyToMany from './65-crud-relations/many-to-many.mjs';
import polymorphic from './65-crud-relations/polymorphic.mjs';
import aggregates from './65-crud-relations/aggregates.mjs';
import rollups from './65-crud-relations/rollups.mjs';
import practiceLab from './65-crud-relations/practice-lab.mjs';

export default {
  id: 'crud-relations',
  order: 65,
  strict: true,
  track: 'crud-craft',
  title: 'Relationships, Trees & Ordering',
  description:
    'The relational side of everyday CRUD features: children scoped through their parents and tenants, moves between parents, delete rules (cascade, restrict, set null) with impact previews, hierarchies stored as materialized paths with cycle-safe subtree moves, and user-chosen ordering with gapped positions and fractional rank keys. Then the harder shapes: many-to-many junctions with payload, idempotent attach/detach and set sync by diff; polymorphic associations and the integrity work they need; saving a parent with its children in one transaction under one version; and counter caches with drift detection and repair. SQL exercises run real in-memory SQLite.',
  modules: [parentChild, hierarchies, ordering, manyToMany, polymorphic, aggregates, rollups, practiceLab],
};
