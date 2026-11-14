// "Work in an existing codebase" tickets for crud-relations (format: 'ticket').
// Each starter is a working module; the tests cover the new behaviour AND the behaviour that must not change.
import { codeEx, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx } from '../_crud.mjs';

const { t, has } = crudHelpers('crud-relations');

/** Applies exact single-occurrence edits to a base module. Throws when an edit does not apply. */
function edit(base, ...pairs) {
  let out = base;
  for (const [from, to] of pairs) {
    if (out.split(from).length !== 2) throw new Error('ticket edit must match exactly once: ' + from);
    out = out.replace(from, () => to);
  }
  return out;
}

/** The frozen-input tests pureFnEx builds for one exported function. */
const pureCases = (fn, cases) => pureFnEx({ slug: fn, title: fn, prompt: fn, solution: fn, explanation: fn, fn, cases }).tests;

const FREEZE = 'const freeze = (v) => { if (v && typeof v === \'object\' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } return v; };';

const STARTER_NOTE = 'The starter is the current, working module. Read it before you change it: the tests also cover what it already does.';

// ---------- 1. Add a field end to end (lesson: scoped-children) ----------

const COMMENTS_BASE = code`
  // comments/service.js: comments live under a task, tasks under a project, projects under an organisation.
  // Every function walks the whole chain: a comment reached through the wrong parent is a 404.
  // 'db' holds Maps of id -> row (projects, tasks, comments) and a nextCommentId counter.

  const notFound = { status: 404, body: { error: { code: 'not_found' } } };
  // House conventions: a body field that breaks a rule is 422; a query value that cannot be read is 400.
  const invalid = (fields) => ({ status: 422, body: { error: { code: 'validation_failed', fields } } });
  const badQuery = (fields) => ({ status: 400, body: { error: { code: 'validation_failed', fields } } });

  function loadTask(db, user, projectId, taskId) {
    const project = db.projects.get(projectId);
    if (!project || project.orgId !== user.orgId) return null;
    const task = db.tasks.get(taskId);
    if (!task || task.projectId !== projectId) return null;
    return task;
  }

  function loadComment(db, user, projectId, taskId, commentId) {
    if (!loadTask(db, user, projectId, taskId)) return null;
    const comment = db.comments.get(commentId);
    if (!comment || comment.taskId !== taskId) return null;
    return comment;
  }

  function checkText(body) {
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (text === '') return { error: 'is required' };
    if (text.length > 2000) return { error: 'must be at most 2000 characters' };
    return { text };
  }

  export function toResponse(comment) {
    return {
      id: comment.id,
      taskId: comment.taskId,
      authorId: comment.authorId,
      text: comment.text,
      createdAt: comment.createdAt,
      editedAt: comment.editedAt,
    };
  }

  // POST /projects/:projectId/tasks/:taskId/comments
  export function createComment(db, user, projectId, taskId, body, now) {
    if (!loadTask(db, user, projectId, taskId)) return notFound;
    const checked = checkText(body);
    if (checked.error) return invalid({ text: checked.error });
    const comment = { id: db.nextCommentId++, taskId, authorId: user.id, text: checked.text, createdAt: now, editedAt: null };
    db.comments.set(comment.id, comment);
    return { status: 201, body: toResponse(comment) };
  }

  // GET /projects/:projectId/tasks/:taskId/comments?authorId=   (oldest first)
  export function listComments(db, user, projectId, taskId, query = {}) {
    if (!loadTask(db, user, projectId, taskId)) return notFound;
    let authorId = null;
    if (query.authorId !== undefined) {
      authorId = Number(query.authorId);
      if (!Number.isInteger(authorId) || authorId <= 0) return badQuery({ authorId: 'must be a positive integer' });
    }
    const items = [...db.comments.values()]
      .filter((comment) => comment.taskId === taskId)
      .filter((comment) => authorId === null || comment.authorId === authorId)
      .sort((a, b) => a.id - b.id)
      .map(toResponse);
    return { status: 200, body: { items, total: items.length } };
  }

  // PATCH /projects/:projectId/tasks/:taskId/comments/:commentId   (only the author may edit)
  export function updateComment(db, user, projectId, taskId, commentId, body, now) {
    const comment = loadComment(db, user, projectId, taskId, commentId);
    if (!comment) return notFound;
    if (comment.authorId !== user.id) return { status: 403, body: { error: { code: 'not_author' } } };
    const checked = checkText(body);
    if (checked.error) return invalid({ text: checked.error });
    const next = { ...comment, text: checked.text, editedAt: now };
    db.comments.set(commentId, next);
    return { status: 200, body: toResponse(next) };
  }
` + '\n';

const COMMENTS_SOLUTION = edit(COMMENTS_BASE,
  ['    editedAt: comment.editedAt,\n', '    editedAt: comment.editedAt,\n    resolvedAt: comment.resolvedAt,\n    resolvedBy: comment.resolvedBy,\n'],
  ['text: checked.text, createdAt: now, editedAt: null };', 'text: checked.text, createdAt: now, editedAt: null, resolvedAt: null, resolvedBy: null };'],
  ["  const items = [...db.comments.values()]\n", `  let resolved = null;
  if (query.resolved !== undefined) {
    if (query.resolved !== 'true' && query.resolved !== 'false') return badQuery({ resolved: 'must be true or false' });
    resolved = query.resolved === 'true';
  }
  const items = [...db.comments.values()]
`],
  ['    .filter((comment) => authorId === null || comment.authorId === authorId)\n', '    .filter((comment) => authorId === null || comment.authorId === authorId)\n    .filter((comment) => resolved === null || (comment.resolvedAt !== null) === resolved)\n'],
  ["  if (comment.authorId !== user.id) return { status: 403, body: { error: { code: 'not_author' } } };\n", "  if (comment.authorId !== user.id) return { status: 403, body: { error: { code: 'not_author' } } };\n  if (comment.resolvedAt !== null) return { status: 409, body: { error: { code: 'comment_resolved' } } };\n"],
) + code`
  // POST /projects/:projectId/tasks/:taskId/comments/:commentId/resolve
  export function resolveComment(db, user, projectId, taskId, commentId, now) {
    const comment = loadComment(db, user, projectId, taskId, commentId);
    if (!comment) return notFound;
    if (comment.resolvedAt !== null) return { status: 200, body: toResponse(comment) };
    const next = { ...comment, resolvedAt: now, resolvedBy: user.id };
    db.comments.set(commentId, next);
    return { status: 200, body: toResponse(next) };
  }
` + '\n';

const COMMENTS_PRE = `const db = { projects: new Map([[1, { id: 1, orgId: 1 }], [2, { id: 2, orgId: 1 }], [3, { id: 3, orgId: 2 }]]), tasks: new Map([[10, { id: 10, projectId: 1 }], [11, { id: 11, projectId: 1 }], [20, { id: 20, projectId: 2 }], [30, { id: 30, projectId: 3 }]]), comments: new Map(), nextCommentId: 1 }; const ana = { id: 1, orgId: 1 }; const bo = { id: 2, orgId: 1 }; const eve = { id: 9, orgId: 2 }; const T1 = '2026-05-01T09:00:00Z'; const T2 = '2026-05-02T09:00:00Z'; const T3 = '2026-05-03T09:00:00Z'; const NOT_FOUND = { status: 404, body: { error: { code: 'not_found' } } }; const add = (user, taskId, text) => mod.createComment(db, user, db.tasks.get(taskId).projectId, taskId, { text }, T1).body; const listIds = (query) => mod.listComments(db, ana, 1, 10, query).body.items.map((c) => c.id);`;

export const ticketResolveComments = codeEx({
  slug: 'ticket-resolve-comments',
  title: 'Ticket: resolve comments on a task',
  format: 'ticket',
  tier: 'core',
  difficulty: 2,
  prompt: `**COLLAB-56 · Resolve comments**

Reviewers want to mark a comment as dealt with and filter the thread by it. Add this to the comment service, from the stored row to the list filter.

**Acceptance criteria**

- A comment has \`resolvedAt\` and \`resolvedBy\`. Both are \`null\` on a new comment, and both are part of every comment in a response.
- New export \`resolveComment(db, user, projectId, taskId, commentId, now)\`. Anyone who can reach the comment through the parent chain may resolve it (not only the author). It stores \`resolvedAt: now\` and \`resolvedBy: user.id\` and responds \`200\` with the comment. A comment reached through the wrong project or task, or from another organisation, is the usual \`404\`.
- Resolving an already resolved comment responds \`200\` with the comment unchanged: the first resolver and time stay.
- \`listComments\` accepts \`query.resolved\`: \`'true'\` returns only resolved comments, \`'false'\` only unresolved ones, absent returns all. Any other value is \`400\` with the field error \`{ resolved: 'must be true or false' }\`. It combines with \`authorId\`, and \`total\` counts the filtered comments.
- A resolved comment can no longer be edited: \`updateComment\` responds \`409\` \`{ error: { code: 'comment_resolved' } }\`. A non-author still gets the \`403\` first, and the \`409\` comes before the text is validated.

**Do not change**

- The parent-chain checks, the existing status codes and error bodies, and the existing keys of a comment response.

${STARTER_NOTE}`,
  starter: COMMENTS_BASE,
  solution: COMMENTS_SOLUTION,
  tests: [
    t('new: a new comment is unresolved and the response says so', `${has('createComment')} ${COMMENTS_PRE} const res = mod.createComment(db, ana, 1, 10, { text: ' First ' }, T1); assert.equal(res.status, 201); assert.deepStrictEqual(res.body, { id: 1, taskId: 10, authorId: 1, text: 'First', createdAt: T1, editedAt: null, resolvedAt: null, resolvedBy: null }); assert.deepStrictEqual(Object.keys(mod.listComments(db, ana, 1, 10).body.items[0]).sort(), ['authorId', 'createdAt', 'editedAt', 'id', 'resolvedAt', 'resolvedBy', 'taskId', 'text']);`),
    t('new: anyone in the chain can resolve, and the row is stored', `${has('createComment')} ${COMMENTS_PRE} assert.equal(typeof mod.resolveComment, 'function', 'export a function named resolveComment'); const c = add(ana, 10, 'Please rename'); const res = mod.resolveComment(db, bo, 1, 10, c.id, T2); assert.equal(res.status, 200); assert.deepStrictEqual(res.body, { id: c.id, taskId: 10, authorId: 1, text: 'Please rename', createdAt: T1, editedAt: null, resolvedAt: T2, resolvedBy: 2 }); assert.equal(db.comments.get(c.id).resolvedAt, T2); assert.equal(mod.listComments(db, ana, 1, 10).body.items[0].resolvedBy, 2);`),
    t('new: resolving again keeps the first resolver and time', `${has('createComment')} ${COMMENTS_PRE} assert.equal(typeof mod.resolveComment, 'function', 'export a function named resolveComment'); const c = add(ana, 10, 'x'); mod.resolveComment(db, bo, 1, 10, c.id, T2); const again = mod.resolveComment(db, ana, 1, 10, c.id, T3); assert.equal(again.status, 200); assert.equal(again.body.resolvedAt, T2); assert.equal(again.body.resolvedBy, 2); assert.equal(db.comments.get(c.id).resolvedBy, 2);`),
    t('new: resolve walks the whole parent chain', `${has('createComment')} ${COMMENTS_PRE} assert.equal(typeof mod.resolveComment, 'function', 'export a function named resolveComment'); const c = add(ana, 10, 'x'); const other = add(eve, 30, 'theirs'); assert.deepStrictEqual(mod.resolveComment(db, ana, 1, 11, c.id, T2), NOT_FOUND); assert.deepStrictEqual(mod.resolveComment(db, ana, 2, 10, c.id, T2), NOT_FOUND); assert.deepStrictEqual(mod.resolveComment(db, ana, 3, 30, other.id, T2), NOT_FOUND); assert.deepStrictEqual(mod.resolveComment(db, eve, 1, 10, c.id, T2), NOT_FOUND); assert.deepStrictEqual(mod.resolveComment(db, ana, 1, 10, 999, T2), NOT_FOUND); assert.equal(db.comments.get(c.id).resolvedAt, null); assert.equal(db.comments.get(other.id).resolvedAt, null);`),
    t('new: the list filters by resolved and combines with authorId', `${has('listComments')} ${COMMENTS_PRE} assert.equal(typeof mod.resolveComment, 'function', 'export a function named resolveComment'); const a = add(ana, 10, 'a'); const b = add(bo, 10, 'b'); const c = add(ana, 10, 'c'); add(ana, 11, 'other task'); mod.resolveComment(db, bo, 1, 10, a.id, T2); mod.resolveComment(db, ana, 1, 10, b.id, T2); assert.deepStrictEqual(listIds({ resolved: 'true' }), [a.id, b.id]); assert.deepStrictEqual(listIds({ resolved: 'false' }), [c.id]); assert.deepStrictEqual(listIds({}), [a.id, b.id, c.id]); assert.deepStrictEqual(listIds({ resolved: 'true', authorId: '1' }), [a.id]); assert.equal(mod.listComments(db, ana, 1, 10, { resolved: 'true' }).body.total, 2);`),
    t('new: a bad resolved value is a validation error', `${has('listComments')} ${COMMENTS_PRE} for (const bad of ['yes', '1', '', 'TRUE']) assert.deepStrictEqual(mod.listComments(db, ana, 1, 10, { resolved: bad }), { status: 400, body: { error: { code: 'validation_failed', fields: { resolved: 'must be true or false' } } } }); assert.deepStrictEqual(mod.listComments(db, eve, 1, 10, { resolved: 'yes' }), NOT_FOUND);`),
    t('new: a resolved comment cannot be edited', `${has('updateComment')} ${COMMENTS_PRE} assert.equal(typeof mod.resolveComment, 'function', 'export a function named resolveComment'); const c = add(ana, 10, 'before'); mod.resolveComment(db, bo, 1, 10, c.id, T2); assert.deepStrictEqual(mod.updateComment(db, ana, 1, 10, c.id, { text: 'after' }, T3), { status: 409, body: { error: { code: 'comment_resolved' } } }); assert.equal(mod.updateComment(db, ana, 1, 10, c.id, { text: '' }, T3).status, 409); assert.equal(mod.updateComment(db, bo, 1, 10, c.id, { text: 'after' }, T3).status, 403); assert.equal(db.comments.get(c.id).text, 'before'); assert.equal(db.comments.get(c.id).editedAt, null);`),
    t('existing: create validates the text and checks the chain', `${has('createComment')} ${COMMENTS_PRE} const fields = (r) => r.body.error.fields; assert.equal(mod.createComment(db, ana, 1, 10, { text: '   ' }, T1).status, 422); assert.deepStrictEqual(fields(mod.createComment(db, ana, 1, 10, { text: '   ' }, T1)), { text: 'is required' }); assert.deepStrictEqual(fields(mod.createComment(db, ana, 1, 10, {}, T1)), { text: 'is required' }); assert.deepStrictEqual(fields(mod.createComment(db, ana, 1, 10, { text: 'x'.repeat(2001) }, T1)), { text: 'must be at most 2000 characters' }); assert.equal(mod.createComment(db, ana, 1, 11, { text: 'y'.repeat(2000) }, T1).status, 201); db.comments.clear(); assert.deepStrictEqual(mod.createComment(db, ana, 2, 10, { text: 'x' }, T1), NOT_FOUND); assert.deepStrictEqual(mod.createComment(db, ana, 3, 30, { text: 'x' }, T1), NOT_FOUND); assert.equal(db.comments.size, 0); const ok = mod.createComment(db, bo, 1, 10, { text: 'ok' }, T1); assert.equal(ok.status, 201); assert.equal(ok.body.authorId, 2); assert.equal(ok.body.taskId, 10);`),
    t('existing: the list is scoped to the task, oldest first, with the author filter', `${has('listComments')} ${COMMENTS_PRE} const a = add(ana, 10, 'a'); const b = add(bo, 10, 'b'); add(ana, 11, 'c'); const d = add(ana, 10, 'd'); assert.deepStrictEqual(listIds({}), [a.id, b.id, d.id]); assert.deepStrictEqual(listIds({ authorId: '2' }), [b.id]); assert.equal(mod.listComments(db, ana, 1, 10, { authorId: '1' }).body.total, 2); assert.deepStrictEqual(mod.listComments(db, ana, 1, 10, { authorId: 'x' }).body.error.fields, { authorId: 'must be a positive integer' }); assert.equal(mod.listComments(db, ana, 1, 10, { authorId: '0' }).status, 400); assert.deepStrictEqual(mod.listComments(db, ana, 2, 10), NOT_FOUND); assert.deepStrictEqual(mod.listComments(db, eve, 1, 10), NOT_FOUND); assert.deepStrictEqual(mod.listComments(db, ana, 2, 20).body, { items: [], total: 0 });`),
    t('existing: only the author edits, through the right parents', `${has('updateComment')} ${COMMENTS_PRE} const c = add(ana, 10, 'before'); const res = mod.updateComment(db, ana, 1, 10, c.id, { text: ' after ' }, T2); assert.equal(res.status, 200); assert.equal(res.body.text, 'after'); assert.equal(res.body.editedAt, T2); assert.deepStrictEqual(mod.updateComment(db, bo, 1, 10, c.id, { text: 'x' }, T2), { status: 403, body: { error: { code: 'not_author' } } }); assert.deepStrictEqual(mod.updateComment(db, ana, 1, 11, c.id, { text: 'x' }, T2), NOT_FOUND); assert.deepStrictEqual(mod.updateComment(db, eve, 1, 10, c.id, { text: 'x' }, T2), NOT_FOUND); assert.deepStrictEqual(mod.updateComment(db, ana, 1, 10, c.id, { text: '' }, T2).body.error.fields, { text: 'is required' }); assert.equal(db.comments.get(c.id).text, 'after');`),
  ],
  hints: [
    'List the places a comment field passes through: the object built in `createComment`, `toResponse`, the list filter, and the edit rules. Then add the new operation next to `updateComment`, because it needs the same first two lines.',
    '`resolveComment` loads through `loadComment`, so every wrong-parent case is already a 404. Return early when the comment is resolved already, otherwise store a spread copy with the two new values. In `listComments`, parse `query.resolved` the way `authorId` is parsed: validate, then turn it into `true`, `false` or `null`.',
    'Shape of the key lines: `.filter((comment) => resolved === null || (comment.resolvedAt !== null) === resolved)` in the list, and in `updateComment`, directly after the author check, `if (comment.resolvedAt !== null) return { status: 409, body: { error: { code: \'comment_resolved\' } } };`.',
  ],
  explanation: 'The two fields are added where a comment is created and where it is serialised, the new operation reuses `loadComment` so it inherits the whole parent-chain check, and the list parses the query value before it filters. Returning early for an already resolved comment keeps the first resolver and makes a retried request harmless. The order in `updateComment` is 404, then 403, then 409, then 422, so a non-author learns nothing new about the comment. The most common wrong approach looks the comment up by id alone inside `resolveComment`: the happy path works, and any user can then resolve a comment in another organisation by guessing its id.',
  skills: ['authorization', 'crud-validation'],
});

// ---------- 2. Fix a reported bug (lesson: delete-policies) ----------

const DELETE_BASE = code`
  // projects/delete.js: deleting a project and everything that hangs off it.
  // Delete rules (one product decision per relationship):
  //   project -> tasks          cascade   tasks have no meaning without their project
  //   task    -> comments       cascade
  //   task    -> time entries   detach    billing history stays; taskId becomes null
  //   project -> invoices       restrict  a project with invoices cannot be deleted
  // 'db' holds Maps of id -> row: projects, tasks, comments, timeEntries, invoices.

  const where = (map, test) => [...map.values()].filter(test);

  function tasksOf(db, projectId) {
    return where(db.tasks, (task) => task.projectId === projectId);
  }

  // For rows that point at a task (comments, time entries): is that task in this project?
  function belongsToProject(db, row, projectId) {
    const task = db.tasks.get(row.taskId);
    return Boolean(task) && task.projectId === projectId;
  }

  // What a delete would do, for the confirmation dialog. Changes nothing.
  export function deletePreview(db, projectId) {
    if (!db.projects.has(projectId)) return null;
    return {
      tasks: tasksOf(db, projectId).length,
      comments: where(db.comments, (comment) => belongsToProject(db, comment, projectId)).length,
      timeEntriesDetached: where(db.timeEntries, (entry) => belongsToProject(db, entry, projectId)).length,
      blockingInvoices: where(db.invoices, (invoice) => invoice.projectId === projectId).length,
    };
  }

  // DELETE /projects/:id
  export function deleteProject(db, user, projectId) {
    const project = db.projects.get(projectId);
    if (!project || project.orgId !== user.orgId) return { status: 404, body: { error: { code: 'not_found' } } };
    const preview = deletePreview(db, projectId);
    if (preview.blockingInvoices > 0) {
      return { status: 409, body: { error: { code: 'has_invoices', count: preview.blockingInvoices } } };
    }
    const deleted = { tasks: 0, comments: 0, timeEntriesDetached: 0 };

    for (const entry of where(db.timeEntries, (row) => belongsToProject(db, row, projectId))) {
      db.timeEntries.set(entry.id, { ...entry, taskId: null });
      deleted.timeEntriesDetached++;
    }
    for (const task of tasksOf(db, projectId)) {
      db.tasks.delete(task.id);
      deleted.tasks++;
    }
    for (const comment of where(db.comments, (row) => belongsToProject(db, row, projectId))) {
      db.comments.delete(comment.id);
      deleted.comments++;
    }
    db.projects.delete(projectId);
    return { status: 200, body: { deleted } };
  }

  // Integrity report for the nightly job: ids of rows whose parent is gone.
  export function findOrphans(db) {
    return {
      tasks: where(db.tasks, (task) => !db.projects.has(task.projectId)).map((task) => task.id),
      comments: where(db.comments, (comment) => !db.tasks.has(comment.taskId)).map((comment) => comment.id),
      timeEntries: where(db.timeEntries, (entry) => entry.taskId !== null && !db.tasks.has(entry.taskId)).map((entry) => entry.id),
    };
  }
` + '\n';

const DELETE_SOLUTION = edit(DELETE_BASE,
  [`  for (const task of tasksOf(db, projectId)) {
    db.tasks.delete(task.id);
    deleted.tasks++;
  }
  for (const comment of where(db.comments, (row) => belongsToProject(db, row, projectId))) {
    db.comments.delete(comment.id);
    deleted.comments++;
  }`, `  // Children first: belongsToProject looks the task up, so the comments must go while their tasks still exist.
  for (const comment of where(db.comments, (row) => belongsToProject(db, row, projectId))) {
    db.comments.delete(comment.id);
    deleted.comments++;
  }
  for (const task of tasksOf(db, projectId)) {
    db.tasks.delete(task.id);
    deleted.tasks++;
  }`],
);

const DELETE_PRE = `const rows = (list) => new Map(list.map((row) => [row.id, row])); const db = { projects: rows([{ id: 7, orgId: 1, name: 'Website' }, { id: 8, orgId: 1, name: 'App' }, { id: 9, orgId: 2, name: 'Other org' }]), tasks: rows([{ id: 70, projectId: 7 }, { id: 71, projectId: 7 }, { id: 80, projectId: 8 }, { id: 90, projectId: 9 }]), comments: rows([{ id: 41, taskId: 70 }, { id: 42, taskId: 70 }, { id: 57, taskId: 71 }, { id: 58, taskId: 80 }, { id: 59, taskId: 90 }]), timeEntries: rows([{ id: 500, taskId: 70, minutes: 30 }, { id: 501, taskId: 80, minutes: 15 }]), invoices: rows([{ id: 900, projectId: 8 }]) }; const ana = { id: 12, orgId: 1 }; const NO_ORPHANS = { tasks: [], comments: [], timeEntries: [] }; const snapshot = () => JSON.stringify(Object.values(db).map((map) => [...map.entries()]));`;

export const ticketCascadeOrphans = codeEx({
  slug: 'ticket-cascade-orphans',
  title: 'Ticket: deleted projects leave comments behind',
  format: 'ticket',
  tier: 'core',
  difficulty: 2,
  prompt: `**BUG-640 · Orphaned comments after deleting a project**

The nightly integrity job reports comments whose task no longer exists. Support traced the first ones to a project that was deleted the same afternoon. The confirmation dialog had promised to delete three comments.

**Log excerpt**

\`\`\`
14:22:05 [api] GET /projects/7/delete-preview -> {"tasks":2,"comments":3,"timeEntriesDetached":1,"blockingInvoices":0}
14:22:10 [api] DELETE /projects/7 user=12 -> 200 {"deleted":{"tasks":2,"comments":0,"timeEntriesDetached":1}}
03:00:02 [integrity] orphans: tasks=0 comments=3 (ids 41,42,57) timeEntries=0
\`\`\`

**Failing test added by QA**

\`\`\`js
const preview = deletePreview(db, 7);                 // { tasks: 2, comments: 3, ... }
const res = deleteProject(db, user, 7);
assert.equal(res.body.deleted.comments, preview.comments);   // fails: 0 !== 3
assert.deepStrictEqual(findOrphans(db), { tasks: [], comments: [], timeEntries: [] });
\`\`\`

**Acceptance criteria**

- After a successful delete there are no orphans, and the counts in the response equal what \`deletePreview\` reported just before.
- The delete rules in the header comment still hold: time entries are detached (kept, with \`taskId: null\`), invoices block the delete, and a blocked or not-found delete changes nothing.
- Rows of other projects are untouched.

${STARTER_NOTE}`,
  starter: DELETE_BASE,
  solution: DELETE_SOLUTION,
  tests: [
    t('reported: the delete removes the comments it promised and leaves no orphans', `${has('deleteProject')} ${DELETE_PRE} const preview = mod.deletePreview(db, 7); assert.deepStrictEqual(preview, { tasks: 2, comments: 3, timeEntriesDetached: 1, blockingInvoices: 0 }); const res = mod.deleteProject(db, ana, 7); assert.equal(res.status, 200); assert.deepStrictEqual(res.body, { deleted: { tasks: 2, comments: 3, timeEntriesDetached: 1 } }); assert.deepStrictEqual(mod.findOrphans(db), NO_ORPHANS); assert.deepStrictEqual([...db.comments.keys()], [58, 59]);`),
    t('the project and its tasks are gone, other projects are untouched', `${has('deleteProject')} ${DELETE_PRE} mod.deleteProject(db, ana, 7); assert.equal(db.projects.has(7), false); assert.deepStrictEqual([...db.tasks.keys()], [80, 90]); assert.deepStrictEqual([...db.projects.keys()], [8, 9]); assert.deepStrictEqual(db.comments.get(58), { id: 58, taskId: 80 }); assert.deepStrictEqual(db.timeEntries.get(501), { id: 501, taskId: 80, minutes: 15 }); assert.equal(db.invoices.size, 1);`),
    t('existing: time entries are detached, not deleted', `${has('deleteProject')} ${DELETE_PRE} mod.deleteProject(db, ana, 7); assert.equal(db.timeEntries.size, 2); assert.deepStrictEqual(db.timeEntries.get(500), { id: 500, taskId: null, minutes: 30 });`),
    t('existing: invoices block the delete and nothing changes', `${has('deleteProject')} ${DELETE_PRE} const before = snapshot(); const res = mod.deleteProject(db, ana, 8); assert.deepStrictEqual(res, { status: 409, body: { error: { code: 'has_invoices', count: 1 } } }); assert.equal(snapshot(), before);`),
    t('existing: missing projects and other organisations are 404 and change nothing', `${has('deleteProject')} ${DELETE_PRE} const before = snapshot(); assert.deepStrictEqual(mod.deleteProject(db, ana, 9), { status: 404, body: { error: { code: 'not_found' } } }); assert.deepStrictEqual(mod.deleteProject(db, ana, 123), { status: 404, body: { error: { code: 'not_found' } } }); assert.equal(snapshot(), before); assert.equal(mod.deletePreview(db, 123), null);`),
    t('existing: the preview changes nothing and findOrphans reports real orphans', `${has('findOrphans')} ${DELETE_PRE} const before = snapshot(); mod.deletePreview(db, 7); mod.deletePreview(db, 8); assert.equal(snapshot(), before); assert.deepStrictEqual(mod.findOrphans(db), NO_ORPHANS); db.tasks.delete(80); assert.deepStrictEqual(mod.findOrphans(db), { tasks: [], comments: [58], timeEntries: [501] });`),
    t('the same holds for another project, and an empty project deletes cleanly',`${has('deleteProject')} ${DELETE_PRE} db.invoices.clear(); const res = mod.deleteProject(db, ana, 8); assert.deepStrictEqual(res.body, { deleted: { tasks: 1, comments: 1, timeEntriesDetached: 1 } }); assert.deepStrictEqual(mod.findOrphans(db), NO_ORPHANS); db.projects.set(5, { id: 5, orgId: 1, name: 'Empty' }); assert.deepStrictEqual(mod.deleteProject(db, ana, 5).body, { deleted: { tasks: 0, comments: 0, timeEntriesDetached: 0 } });`),
  ],
  hints: [
    'The preview counts three comments and the delete removes none, yet both use the same test, `belongsToProject`. Read what that helper needs in order to answer, and then look at what `deleteProject` has already done by the time it asks.',
    '`belongsToProject` finds the comment\'s task in `db.tasks`. The time-entry loop runs while the tasks still exist and works; the comment loop runs after the tasks were deleted, so no comment matches any more. In a cascade, rows are removed from the leaves up.',
    'Shape of the fix: the same three loops in a different order: detach the time entries, delete the comments, then delete the tasks, then the project. (Collecting the task ids into a `Set` first and filtering comments by `ids.has(comment.taskId)` works as well.)',
  ],
  explanation: 'A comment belongs to a project only through its task. `deleteProject` removed the tasks first and then asked which comments belong to the project, and with the tasks gone the answer was "none". The comments stayed behind with a `taskId` that points nowhere, which is exactly what the integrity job reported. Deleting children before their parents fixes the count and the orphans together; the time-entry loop already ran early enough. A real database with foreign keys would have refused the task delete or cascaded it itself. The most common wrong fix deletes every comment whose task is missing after the loop: it also cleans up orphans from other projects, hides the cause, and the count in the response no longer matches the preview.',
  skills: ['debugging', 'schema-design'],
});

// ---------- 3. Refactor without behaviour change (lesson: tree-paths) ----------

const PATHS_BASE = code`
  // categories/paths.js: helpers for the category tree.
  // Each category row has a materialized path of ids from the root down to itself: '/1/4/9/'.

  // Ids of the ancestors of the node with this path, root first (the node itself is not included).
  export function ancestorIds(path) {
    const ids = path.split('/').filter((part) => part !== '').map(Number);
    return ids.slice(0, -1);
  }

  // 0 for a root category.
  export function depth(path) {
    return path.split('/').filter((part) => part !== '').length - 1;
  }

  // The id of the parent, or null for a root.
  export function parentId(path) {
    const parts = path.split('/').filter((part) => part !== '');
    return parts.length > 1 ? Number(parts[parts.length - 2]) : null;
  }

  // True when 'path' is strictly below 'ancestorPath'.
  export function isDescendant(path, ancestorPath) {
    return path !== ancestorPath && path.startsWith(ancestorPath);
  }

  // The path of a child with the given id under a parent path ('' makes a root).
  export function childPath(parentPath, id) {
    return (parentPath === '' ? '/' : parentPath) + id + '/';
  }

  // [{ id, name }] from the root down to the node, for the breadcrumb bar. Unknown ids are skipped.
  export function breadcrumbs(path, namesById) {
    const crumbs = [];
    for (const part of path.split('/')) {
      if (part === '') continue;
      const id = Number(part);
      if (Object.hasOwn(namesById, id)) crumbs.push({ id, name: namesById[id] });
    }
    return crumbs;
  }

  // Whether the node may be moved under the target: not under itself, not under one of its descendants.
  export function canMove(nodePath, targetPath) {
    const nodeParts = nodePath.split('/').filter((part) => part !== '');
    const targetParts = targetPath.split('/').filter((part) => part !== '');
    if (targetParts.length < nodeParts.length) return true;
    for (let i = 0; i < nodeParts.length; i++) {
      if (nodeParts[i] !== targetParts[i]) return true;
    }
    return false;
  }

  // New paths for a node and its subtree after the node moves under newParentPath ('' makes it a root).
  // rows: [{ id, path }]. Returns [{ id, path }] for the rows that change, in input order.
  export function movePaths(rows, nodePath, newParentPath) {
    const nodeParts = nodePath.split('/').filter((part) => part !== '');
    const nodeId = nodeParts[nodeParts.length - 1];
    const newNodePath = (newParentPath === '' ? '/' : newParentPath) + nodeId + '/';
    const changed = [];
    for (const row of rows) {
      if (row.path.startsWith(nodePath)) {
        changed.push({ id: row.id, path: newNodePath + row.path.slice(nodePath.length) });
      }
    }
    return changed;
  }
` + '\n';

const PATHS_SOLUTION = code`
  // categories/paths.js: helpers for the category tree.
  // Each category row has a materialized path of ids from the root down to itself: '/1/4/9/'.
  // parsePath and formatPath are the only functions that know how a path is written.

  // '/1/4/9/' -> [1, 4, 9]; '' -> [].
  export function parsePath(path) {
    return path.split('/').filter((part) => part !== '').map(Number);
  }

  // [1, 4, 9] -> '/1/4/9/'; [] -> ''.
  export function formatPath(ids) {
    return ids.length === 0 ? '' : '/' + ids.join('/') + '/';
  }

  // Ids of the ancestors of the node with this path, root first (the node itself is not included).
  export function ancestorIds(path) {
    return parsePath(path).slice(0, -1);
  }

  // 0 for a root category.
  export function depth(path) {
    return parsePath(path).length - 1;
  }

  // The id of the parent, or null for a root.
  export function parentId(path) {
    const ids = parsePath(path);
    return ids.length > 1 ? ids[ids.length - 2] : null;
  }

  // True when 'path' is strictly below 'ancestorPath'.
  export function isDescendant(path, ancestorPath) {
    return path !== ancestorPath && path.startsWith(ancestorPath);
  }

  // The path of a child with the given id under a parent path ('' makes a root).
  export function childPath(parentPath, id) {
    return formatPath([...parsePath(parentPath), id]);
  }

  // [{ id, name }] from the root down to the node, for the breadcrumb bar. Unknown ids are skipped.
  export function breadcrumbs(path, namesById) {
    return parsePath(path)
      .filter((id) => Object.hasOwn(namesById, id))
      .map((id) => ({ id, name: namesById[id] }));
  }

  // Whether the node may be moved under the target: not under itself, not under one of its descendants.
  export function canMove(nodePath, targetPath) {
    const node = parsePath(nodePath);
    const target = parsePath(targetPath);
    return target.length < node.length || node.some((id, i) => id !== target[i]);
  }

  // New paths for a node and its subtree after the node moves under newParentPath ('' makes it a root).
  // rows: [{ id, path }]. Returns [{ id, path }] for the rows that change, in input order.
  export function movePaths(rows, nodePath, newParentPath) {
    const nodeId = parsePath(nodePath).at(-1);
    const newNodePath = formatPath([...parsePath(newParentPath), nodeId]);
    return rows
      .filter((row) => row.path.startsWith(nodePath))
      .map((row) => ({ id: row.id, path: newNodePath + row.path.slice(nodePath.length) }));
  }
` + '\n';

const TREE_ROWS = [{ id: 1, path: '/1/' }, { id: 4, path: '/1/4/' }, { id: 9, path: '/1/4/9/' }, { id: 12, path: '/1/4/9/12/' }, { id: 40, path: '/1/40/' }, { id: 2, path: '/2/' }];

export const ticketPathHelpers = codeEx({
  slug: 'ticket-path-helpers',
  title: 'Ticket: one place that knows the path format',
  format: 'ticket',
  tier: 'core',
  difficulty: 2,
  prompt: `**TECH-140 · Put the path format in one place (no behaviour change)**

Seven functions in \`categories/paths.js\` take a materialized path such as \`'/1/4/9/'\` apart or put one together, each in its own way. The id format is going to change next quarter, and nobody wants to find every \`split('/')\` again. Move the knowledge of the format into two functions and make the rest use them.

**Acceptance criteria**

- Export \`parsePath(path)\`: the ids of the path as numbers, root first, the node itself last. \`'/1/4/9/'\` gives \`[1, 4, 9]\` and \`''\` gives \`[]\`.
- Export \`formatPath(ids)\`: the inverse. \`[1, 4, 9]\` gives \`'/1/4/9/'\` and \`[]\` gives \`''\`.
- \`ancestorIds\`, \`depth\`, \`parentId\`, \`isDescendant\`, \`childPath\`, \`breadcrumbs\`, \`canMove\` and \`movePaths\` return exactly what they return now.
- **Structural check:** the tests read the source of each function with \`String(fn)\`. Outside \`parsePath\` and \`formatPath\`, no function may call \`split(\` or contain the separator as a string literal (\`'/'\`). \`isDescendant\` may stay as it is: comparing whole path strings with \`startsWith\` does not depend on how the ids are written.`,
  starter: PATHS_BASE,
  solution: PATHS_SOLUTION,
  tests: [
    ...pureCases('parsePath', [
      { args: ['/1/4/9/'], expect: [1, 4, 9] },
      { args: ['/12/'], expect: [12] },
      { args: [''], expect: [] },
    ]),
    ...pureCases('formatPath', [
      { args: [[1, 4, 9]], expect: '/1/4/9/' },
      { args: [[12]], expect: '/12/' },
      { args: [[]], expect: '' },
    ]),
    t('structure: only parsePath and formatPath know the separator', `${has('parsePath')} ${has('formatPath')} for (const name of ['ancestorIds', 'depth', 'parentId', 'isDescendant', 'childPath', 'breadcrumbs', 'canMove', 'movePaths']) { assert.equal(typeof mod[name], 'function', 'export a function named ' + name); const source = String(mod[name]); assert.ok(!source.includes('split('), name + ' still splits the path itself: call parsePath'); assert.ok(!source.includes("'/'") && !source.includes('"/"') && !source.includes('\`/\`'), name + ' still contains the separator: use parsePath or formatPath'); } for (const path of ['/1/4/9/', '/7/', '']) assert.equal(mod.formatPath(mod.parsePath(path)), path);`),
    ...pureCases('ancestorIds', [
      { args: ['/1/4/9/'], expect: [1, 4] },
      { args: ['/1/'], expect: [] },
    ]),
    ...pureCases('depth', [
      { args: ['/1/'], expect: 0 },
      { args: ['/1/4/9/12/'], expect: 3 },
    ]),
    ...pureCases('parentId', [
      { args: ['/1/4/9/'], expect: 4 },
      { args: ['/1/40/'], expect: 1 },
      { args: ['/1/'], expect: null },
    ]),
    ...pureCases('isDescendant', [
      { args: ['/1/4/9/', '/1/4/'], expect: true },
      { args: ['/1/4/', '/1/4/'], expect: false },
      { args: ['/1/40/', '/1/4/'], expect: false },
    ]),
    ...pureCases('childPath', [
      { args: ['/1/4/', 9], expect: '/1/4/9/' },
      { args: ['', 7], expect: '/7/' },
    ]),
    ...pureCases('breadcrumbs', [
      { args: ['/1/4/9/', { 1: 'Home', 4: 'Kitchen', 9: 'Knives' }], expect: [{ id: 1, name: 'Home' }, { id: 4, name: 'Kitchen' }, { id: 9, name: 'Knives' }] },
      { args: ['/1/4/9/', { 1: 'Home', 9: 'Knives' }], expect: [{ id: 1, name: 'Home' }, { id: 9, name: 'Knives' }] },
      { args: ['/1/', {}], expect: [] },
    ]),
    ...pureCases('canMove', [
      { args: ['/1/4/', '/1/4/'], expect: false },
      { args: ['/1/4/', '/1/4/9/'], expect: false },
      { args: ['/1/4/', '/1/40/'], expect: true },
      { args: ['/1/4/', '/1/'], expect: true },
      { args: ['/1/4/9/', '/2/'], expect: true },
      { args: ['/1/4/', ''], expect: true },
    ]),
    ...pureCases('movePaths', [
      { args: [TREE_ROWS, '/1/4/', '/2/'], expect: [{ id: 4, path: '/2/4/' }, { id: 9, path: '/2/4/9/' }, { id: 12, path: '/2/4/9/12/' }] },
      { args: [TREE_ROWS, '/1/4/9/', ''], expect: [{ id: 9, path: '/9/' }, { id: 12, path: '/9/12/' }] },
      { args: [TREE_ROWS, '/2/', '/1/40/'], expect: [{ id: 2, path: '/1/40/2/' }] },
    ]),
  ],
  hints: [
    'Every function does one of two things with the format: it turns a path into a list of ids, or it builds a path from ids. Write those two functions first and check that `formatPath(parsePath(path))` gives the path back, including for the empty string.',
    'Then go through the functions one at a time and replace the hand-written splitting with `parsePath(path)`. The two that build paths (`childPath`, and the new node path in `movePaths`) become "parse the parent, append the id, format". Run the tests after each function: nothing may change.',
    'Shape of the two helpers: `path.split(\'/\').filter((part) => part !== \'\').map(Number)` and `ids.length === 0 ? \'\' : \'/\' + ids.join(\'/\') + \'/\'`. After that, for example, `childPath` is `formatPath([...parsePath(parentPath), id])`.',
  ],
  explanation: 'Before the change, seven functions each knew that a path is ids between slashes with a slash at both ends, and two of them rebuilt that format by concatenation. After it, `parsePath` and `formatPath` are the only code that knows, and the rest works on arrays of ids, so a new id format is a change to two functions. `isDescendant` and the subtree test in `movePaths` keep comparing whole path strings, which is safe because of the trailing slash and does not depend on how ids are written. The most common wrong approach adds `parsePath` and uses it in the readers but leaves `childPath` and `movePaths` gluing strings together: all behaviour tests pass, and the format still lives in three places.',
  skills: ['data-transformation', 'design-patterns'],
});

// ---------- 4. Review, then fix (lesson: positions) ----------

const BOARD_BASE = code`
  // board/positions.js: card order on a board. A card is { id, listId, position }.
  // Invariant: inside every list the positions are 0, 1, 2, ... with no gaps and no duplicates.
  // Every function returns a new array. A card that changes is a new object; the input is never modified.

  const inList = (cards, listId) => cards.filter((card) => card.listId === listId).sort((a, b) => a.position - b.position);
  const clamp = (index, max) => Math.max(0, Math.min(index, max));

  // Cards of one list in display order.
  export function listCards(cards, listId) {
    return inList(cards, listId);
  }

  // Sets the positions of one list to follow the given order of ids. Other cards are returned as they are.
  function renumber(cards, listId, orderedIds) {
    return cards.map((card) => {
      if (card.listId !== listId) return card;
      const position = orderedIds.indexOf(card.id);
      return card.position === position ? card : { ...card, position };
    });
  }

  // True when every list satisfies the invariant. Used by the board's debug overlay.
  export function isDense(cards) {
    const byList = new Map();
    for (const card of cards) byList.set(card.listId, [...(byList.get(card.listId) ?? []), card.position]);
    return [...byList.values()].every((positions) => positions.sort((a, b) => a - b).every((position, i) => position === i));
  }

  // Adds a new card to a list at the given index (clamped to the list).
  export function insertCard(cards, card, listId, index) {
    const ids = inList(cards, listId).map((c) => c.id);
    ids.splice(clamp(index, ids.length), 0, card.id);
    return renumber([...cards, { ...card, listId, position: 0 }], listId, ids);
  }

  // Moves a card to another index of its own list (clamped). Unknown id: the same array is returned.
  export function moveWithin(cards, id, toIndex) {
    const card = cards.find((c) => c.id === id);
    if (!card) return cards;
    const ids = inList(cards, card.listId).map((c) => c.id).filter((other) => other !== id);
    ids.splice(clamp(toIndex, ids.length), 0, id);
    return renumber(cards, card.listId, ids);
  }

  // Removes a card and closes the gap it leaves.
  export function removeCard(cards, id) {
    const card = cards.find((c) => c.id === id);
    if (!card) return cards;
    const rest = cards.filter((c) => c.id !== id);
    return renumber(rest, card.listId, inList(rest, card.listId).map((c) => c.id));
  }

  // ---- added in PR #77: "Drag a card to another list" ----

  // Moves a card to the given index of another list.
  export function moveToList(cards, id, toListId, toIndex) {
    const card = cards.find((c) => c.id === id);
    card.listId = toListId;
    card.position = toIndex;
    return cards;
  }
` + '\n';

const BOARD_SOLUTION = edit(BOARD_BASE,
  [`  const card = cards.find((c) => c.id === id);
  card.listId = toListId;
  card.position = toIndex;
  return cards;`, `  const card = cards.find((c) => c.id === id);
  if (!card) return cards;
  if (card.listId === toListId) return moveWithin(cards, id, toIndex);
  const sourceIds = inList(cards, card.listId).map((c) => c.id).filter((other) => other !== id);
  const targetIds = inList(cards, toListId).map((c) => c.id);
  targetIds.splice(clamp(toIndex, targetIds.length), 0, id);
  const moved = cards.map((c) => (c.id === id ? { ...c, listId: toListId } : c));
  return renumber(renumber(moved, card.listId, sourceIds), toListId, targetIds);`],
);

const BOARD_PRE = `${FREEZE} const cards = freeze([{ id: 'a', listId: 'todo', position: 0 }, { id: 'd', listId: 'doing', position: 0 }, { id: 'b', listId: 'todo', position: 1 }, { id: 'e', listId: 'doing', position: 1 }, { id: 'c', listId: 'todo', position: 2 }]); const view = (cs) => { const out = {}; for (const c of [...cs].sort((x, y) => x.position - y.position)) (out[c.listId] ??= []).push(c.id + ':' + c.position); return out; }; const guard = (fn) => { try { return fn(); } catch (error) { if (error instanceof TypeError) assert.fail('the input must not be modified, and an unknown id must not crash (' + error.message + ')'); throw error; } };`;

export const ticketReviewMoveToList = codeEx({
  slug: 'ticket-review-move-to-list',
  title: 'Ticket: review the cross-list move PR, then fix it',
  format: 'ticket',
  tier: 'core',
  difficulty: 2,
  prompt: `**PR #77 · "Drag a card to another list"** is assigned to you for review. The starter is the PR branch: everything above the marker comment is on main and works; \`moveToList\` is new.

The rules of this module (they are in its header comment and in the review checklist):

1. **Positions stay dense in every list.** After any operation each list has positions \`0, 1, 2, ...\` with no gaps and no duplicates. The list a card leaves closes the gap; the list it enters makes room at the index.
2. **The input is never modified.** The function returns a new array, and a card that changes is a new object. The board state is frozen in development builds.
3. **The index is clamped** to the target list: below \`0\` means the top, beyond the end means the end.
4. **An unknown card id returns the same array**, like \`moveWithin\` and \`removeCard\`.
5. **A move to the list the card is already in** behaves exactly like \`moveWithin\`.

**Your task:** review \`moveToList\` against the five rules, then fix every violation you find. The functions on main must keep working, and they already do most of what you need.`,
  starter: BOARD_BASE,
  solution: BOARD_SOLUTION,
  tests: [
    t('rule 1: the source list closes the gap and the target list makes room', `${has('moveToList')} ${BOARD_PRE} const next = guard(() => mod.moveToList(cards, 'b', 'doing', 1)); assert.deepStrictEqual(view(next), { todo: ['a:0', 'c:1'], doing: ['d:0', 'b:1', 'e:2'] }); assert.equal(mod.isDense(next), true); assert.equal(next.length, 5); const top = guard(() => mod.moveToList(cards, 'a', 'doing', 0)); assert.deepStrictEqual(view(top), { todo: ['b:0', 'c:1'], doing: ['a:0', 'd:1', 'e:2'] });`),
    t('rule 2: the input array and its cards are not modified', `${has('moveToList')} ${BOARD_PRE} const before = JSON.stringify(cards); const next = guard(() => mod.moveToList(cards, 'c', 'doing', 2)); assert.notEqual(next, cards); assert.equal(JSON.stringify(cards), before); assert.deepStrictEqual(view(next), { todo: ['a:0', 'b:1'], doing: ['d:0', 'e:1', 'c:2'] });`),
    t('rule 3: the index is clamped to the target list', `${has('moveToList')} ${BOARD_PRE} assert.deepStrictEqual(view(guard(() => mod.moveToList(cards, 'a', 'doing', 99))).doing, ['d:0', 'e:1', 'a:2']); assert.deepStrictEqual(view(guard(() => mod.moveToList(cards, 'a', 'doing', -5))).doing, ['a:0', 'd:1', 'e:2']); const toEmpty = guard(() => mod.moveToList(cards, 'e', 'done', 3)); assert.deepStrictEqual(view(toEmpty), { todo: ['a:0', 'b:1', 'c:2'], doing: ['d:0'], done: ['e:0'] }); assert.equal(mod.isDense(toEmpty), true);`),
    t('rule 4: an unknown id returns the same array', `${has('moveToList')} ${BOARD_PRE} assert.equal(guard(() => mod.moveToList(cards, 'zzz', 'doing', 0)), cards);`),
    t('rule 5: a move inside the same list is moveWithin', `${has('moveToList')} ${BOARD_PRE} const same = guard(() => mod.moveToList(cards, 'a', 'todo', 2)); assert.deepStrictEqual(view(same), { todo: ['b:0', 'c:1', 'a:2'], doing: ['d:0', 'e:1'] }); assert.deepStrictEqual(same, mod.moveWithin(cards, 'a', 2)); assert.equal(mod.isDense(same), true);`),
    t('several moves in a row keep every list dense', `${has('moveToList')} ${BOARD_PRE} let state = cards; for (const [id, list, index] of [['b', 'doing', 0], ['d', 'todo', 5], ['a', 'done', 0], ['b', 'done', 0], ['e', 'todo', 1], ['c', 'doing', 0]]) { state = guard(() => mod.moveToList(freeze(state), id, list, index)); assert.equal(mod.isDense(state), true, 'not dense after moving ' + id + ' to ' + list); assert.equal(state.length, 5); } assert.deepStrictEqual(view(state), { todo: ['e:0', 'd:1'], doing: ['c:0'], done: ['b:0', 'a:1'] });`),
    t('existing: listCards, insertCard, moveWithin and removeCard', `${has('moveWithin')} ${BOARD_PRE} assert.deepStrictEqual(mod.listCards(cards, 'todo').map((c) => c.id), ['a', 'b', 'c']); assert.deepStrictEqual(mod.listCards(cards, 'done'), []); assert.deepStrictEqual(view(mod.insertCard(cards, { id: 'x' }, 'todo', 1)).todo, ['a:0', 'x:1', 'b:2', 'c:3']); assert.deepStrictEqual(view(mod.insertCard(cards, { id: 'x' }, 'done', 7)).done, ['x:0']); assert.deepStrictEqual(view(mod.moveWithin(cards, 'c', 0)).todo, ['c:0', 'a:1', 'b:2']); assert.deepStrictEqual(view(mod.moveWithin(cards, 'a', 99)).todo, ['b:0', 'c:1', 'a:2']); assert.equal(mod.moveWithin(cards, 'zzz', 0), cards); assert.deepStrictEqual(view(mod.removeCard(cards, 'a')), { todo: ['b:0', 'c:1'], doing: ['d:0', 'e:1'] }); assert.equal(mod.removeCard(cards, 'zzz'), cards);`),
    t('existing: isDense detects gaps and duplicates', `${has('isDense')} ${BOARD_PRE} assert.equal(mod.isDense(cards), true); assert.equal(mod.isDense([]), true); assert.equal(mod.isDense([{ id: 'a', listId: 't', position: 0 }, { id: 'b', listId: 't', position: 2 }]), false); assert.equal(mod.isDense([{ id: 'a', listId: 't', position: 1 }, { id: 'b', listId: 't', position: 1 }, { id: 'c', listId: 'u', position: 0 }]), false);`),
  ],
  hints: [
    'Read the four lines of `moveToList` against the rules one by one. Two of them assign to the card that `find` returned, which is an object inside the input array. Nothing looks at the other cards of either list, nothing checks the index, and `card` may be `undefined`.',
    'The functions on main already contain every building block: `inList` gives the ids of a list in order, `clamp` limits an index, `splice` inserts an id into that order, and `renumber` turns an order back into positions without touching cards that are already right. A cross-list move is: the source order without the card, the target order with the card spliced in, one copy of the card with the new `listId`, then `renumber` for both lists.',
    'Shape of the fix: `if (!card) return cards; if (card.listId === toListId) return moveWithin(cards, id, toIndex);` then `targetIds.splice(clamp(toIndex, targetIds.length), 0, id);`, `const moved = cards.map((c) => (c.id === id ? { ...c, listId: toListId } : c));` and `return renumber(renumber(moved, card.listId, sourceIds), toListId, targetIds);`.',
  ],
  explanation: 'The PR broke every rule. It assigned to the card inside the input array (which throws on a frozen board and otherwise changes state behind the reducer\'s back), left a gap where the card had been, put the card on top of whatever already had that position in the target list, used the index without clamping, and crashed on an unknown id. The fix builds the new order of both lists as arrays of ids and lets `renumber` assign positions, so the invariant holds by construction, and it delegates the same-list case to `moveWithin`. The most common partial fix copies the card and sets `position: toIndex` on the copy: the mutation is gone, but both lists still break the invariant, which shows up as two cards that swap places on every re-render.',
  skills: ['immutability', 'data-transformation'],
});
