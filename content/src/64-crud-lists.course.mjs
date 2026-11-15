import listStates from './64-crud-lists/list-states.mjs';
import selection from './64-crud-lists/selection.mjs';
import bulkActions from './64-crud-lists/bulk-actions.mjs';
import rowEdits from './64-crud-lists/row-edits.mjs';
import practiceLab from './64-crud-lists/practice-lab.mjs';

export default {
  id: 'crud-lists',
  order: 64,
  strict: true,
  track: 'crud-craft',
  title: 'List Screens: Selection, Bulk Actions & Inline Edits',
  description:
    'The list screen every CRUD app has, done properly: loading/empty/no-match/stale-error states, saved views that survive column changes, row selection with shift-ranges and "select all matching", bulk actions with honest partial-failure handling, bulk endpoints (best-effort vs atomic), inline cell editing with a per-row save queue, and undoable deletes. Reducers and queues are plain JS; bulk endpoints and restores run real in-memory SQLite.',
  modules: [listStates, selection, bulkActions, rowEdits, practiceLab],
};
