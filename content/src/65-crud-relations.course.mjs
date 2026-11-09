import parentChild from './65-crud-relations/parent-child.mjs';
import hierarchies from './65-crud-relations/hierarchies.mjs';
import ordering from './65-crud-relations/ordering.mjs';
import practiceLab from './65-crud-relations/practice-lab.mjs';

export default {
  id: 'crud-relations',
  order: 65,
  track: 'crud-craft',
  title: 'Relationships, Trees & Ordering',
  description:
    'The relational side of everyday CRUD features: children scoped through their parents and tenants, moves between parents, delete rules (cascade, restrict, set null) with impact previews, hierarchies stored as materialized paths with cycle-safe subtree moves, and user-chosen ordering with gapped positions and fractional rank keys. SQL exercises run real in-memory SQLite.',
  modules: [parentChild, hierarchies, ordering, practiceLab],
};
