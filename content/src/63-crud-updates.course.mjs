import patchSemantics from './63-crud-updates/patch-semantics.mjs';
import fieldControl from './63-crud-updates/field-control.mjs';
import jsonPatch from './63-crud-updates/json-patch.mjs';
import changeHistory from './63-crud-updates/change-history.mjs';
import practiceLab from './63-crud-updates/practice-lab.mjs';

export default {
  id: 'crud-updates',
  order: 63,
  strict: true,
  track: 'crud-craft',
  title: 'Partial Updates & Change History',
  description:
    'The edit path of a CRUD app done right: absent vs null in PATCH, minimal patches built from forms, field masks, per-role and per-state field policies, atomic JSON Patch, action endpoints for transitions, and field-level history with as-of views and safe reverts. Handlers run against a fake req/res recorder (a plain-JS simulation of Express); the audit exercise runs real in-memory SQLite.',
  modules: [patchSemantics, fieldControl, jsonPatch, changeHistory, practiceLab],
};
