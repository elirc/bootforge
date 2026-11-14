// The task repository: the only file that knows the table and column names.
// Every function takes the owner's id and only ever touches that owner's rows.
// Until sign-in exists (step 8) the owner is null, and `owner_id IS ?` matches NULL as well as a number.
import { encodeCursor } from './cursor.js';

// Soft-deleted rows stay in the table but are invisible to every normal query.
const VISIBLE = 'owner_id IS ? AND deleted_at IS NULL';

// Exported for the project queries (src/projects.js), so a task looks the same through every route.
export const toTask = (row) => ({
  id: row.id,
  ownerId: row.owner_id,
  title: row.title,
  description: row.description,
  status: row.status,
  priority: row.priority,
  dueDate: row.due_date,
  tags: JSON.parse(row.tags),
  version: row.version,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  completedAt: row.completed_at,
});

export function getTask(db, ownerId, id) {
  const row = db.prepare(`SELECT * FROM tasks WHERE id = ? AND ${VISIBLE}`).get(id, ownerId);
  return row ? toTask(row) : null;
}

export function createTask(db, ownerId, input, now) {
  const result = db
    .prepare('INSERT INTO tasks (owner_id, title, description, priority, due_date, tags, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(ownerId, input.title, input.description, input.priority, input.dueDate, JSON.stringify(input.tags), now, now);
  return getTask(db, ownerId, Number(result.lastInsertRowid));
}

const COLUMNS = { title: 'title', description: 'description', status: 'status', priority: 'priority', dueDate: 'due_date', tags: 'tags', completedAt: 'completed_at' };

/**
 * Writes `changes` only if the row is still at `version`. Returns the updated task, or null when
 * the version did not match. The check lives in the WHERE clause, so two requests that both read
 * version 3 cannot both succeed.
 */
export function updateTask(db, ownerId, id, version, changes, now) {
  const sets = ['version = version + 1', 'updated_at = ?'];
  const values = [now];
  for (const [field, value] of Object.entries(changes)) {
    // Column names come from COLUMNS, never from the request, so building the SQL here is safe.
    sets.push(`${COLUMNS[field]} = ?`);
    values.push(field === 'tags' ? JSON.stringify(value) : value);
  }
  const result = db.prepare(`UPDATE tasks SET ${sets.join(', ')} WHERE id = ? AND version = ? AND ${VISIBLE}`).run(...values, id, version, ownerId);
  return result.changes === 1 ? getTask(db, ownerId, id) : null;
}

/** Hides the task. Returns false when there was no visible task to hide. */
export function softDeleteTask(db, ownerId, id, now) {
  const result = db.prepare(`UPDATE tasks SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ? AND ${VISIBLE}`).run(now, now, id, ownerId);
  return result.changes === 1;
}

/** Removes the row for good, whether or not it was soft-deleted first. */
export function destroyTask(db, ownerId, id) {
  return db.prepare('DELETE FROM tasks WHERE id = ? AND owner_id IS ?').run(id, ownerId).changes === 1;
}

export function restoreTask(db, ownerId, id, now) {
  const result = db
    .prepare('UPDATE tasks SET deleted_at = NULL, updated_at = ?, version = version + 1 WHERE id = ? AND owner_id IS ? AND deleted_at IS NOT NULL')
    .run(now, id, ownerId);
  return result.changes === 1 ? getTask(db, ownerId, id) : null;
}

const SORT_COLUMNS = { createdAt: 'created_at', updatedAt: 'updated_at', title: 'title' };

/** One page of tasks. `options` comes from parseListQuery, so every value in it is already checked. */
export function listTasks(db, ownerId, { status, priority, tag, sort, order, limit, after }) {
  const where = [VISIBLE];
  const params = [ownerId];
  if (status) { where.push('status = ?'); params.push(status); }
  if (priority) { where.push('priority = ?'); params.push(priority); }
  if (tag) { where.push('EXISTS (SELECT 1 FROM json_each(tasks.tags) WHERE value = ?)'); params.push(tag); }

  const column = SORT_COLUMNS[sort];
  const direction = order === 'asc' ? 'ASC' : 'DESC';
  if (after) {
    // Keyset pagination: continue strictly after the last row of the previous page.
    // Many rows can share a sort value, so the id breaks ties and makes the order total.
    const beyond = order === 'asc' ? '>' : '<';
    where.push(`(${column} ${beyond} ? OR (${column} = ? AND id ${beyond} ?))`);
    params.push(after.value, after.value, after.id);
  }

  // Ask for one row more than the page size: if it arrives, there is a next page.
  const rows = db
    .prepare(`SELECT * FROM tasks WHERE ${where.join(' AND ')} ORDER BY ${column} ${direction}, id ${direction} LIMIT ?`)
    .all(...params, limit + 1);
  const items = rows.slice(0, limit).map(toTask);
  const last = items.at(-1);
  return { items, nextCursor: rows.length > limit ? encodeCursor(last[sort], last.id) : null };
}
