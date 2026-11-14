// The project repository, and every query that reaches a task through its project.
// Each query is scoped by the owner, and each task query also by the project: a child is only ever
// found through its parent, so a task id that belongs to another project (or another person) is a miss.
import { toTask } from './tasks.js';
import { keyBetween } from './rank.js';

const toProject = (row) => ({
  id: row.id,
  ownerId: row.owner_id,
  name: row.name,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** A task as the project routes show it: the usual task plus where it sits. */
const toProjectTask = (row) => ({ ...toTask(row), projectId: row.project_id, rank: row.rank });

export function getProject(db, ownerId, id) {
  const row = db.prepare('SELECT * FROM projects WHERE id = ? AND owner_id = ?').get(id, ownerId);
  return row ? toProject(row) : null;
}

export function createProject(db, ownerId, name, now) {
  const result = db.prepare('INSERT INTO projects (owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?)').run(ownerId, name, now, now);
  return getProject(db, ownerId, Number(result.lastInsertRowid));
}

export function listProjects(db, ownerId) {
  return db.prepare('SELECT * FROM projects WHERE owner_id = ? ORDER BY created_at DESC, id DESC').all(ownerId).map(toProject);
}

/**
 * What stops the project from being deleted: the tasks that still point at it, in the list and in the
 * bin. Tasks in the bin count, because restoring one would bring back a task with no project.
 */
export function deleteBlockers(db, projectId) {
  const row = db.prepare('SELECT COUNT(*) - COUNT(deleted_at) AS tasks, COUNT(deleted_at) AS deletedTasks FROM tasks WHERE project_id = ?').get(projectId);
  return { tasks: row.tasks, deletedTasks: row.deletedTasks };
}

export const isBlocked = (blockers) => blockers.tasks + blockers.deletedTasks > 0;

/**
 * Delete policy "restrict": deletes the project only when no task points at it. The count and the
 * delete run in one transaction, so a task added in between cannot be left without its project.
 * Returns null when the project is not yours, else { deleted, blockers }.
 */
export function deleteProject(db, ownerId, id) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const project = getProject(db, ownerId, id);
    const blockers = project ? deleteBlockers(db, id) : null;
    if (project && !isBlocked(blockers)) db.prepare('DELETE FROM projects WHERE id = ? AND owner_id = ?').run(id, ownerId);
    db.exec('COMMIT');
    return project ? { deleted: !isBlocked(blockers), blockers } : null;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

// Soft-deleted tasks keep their rank (they may come back), so rank arithmetic looks at every row of the
// project, while reads only see the visible ones.
const VISIBLE_IN = 'project_id = ? AND owner_id = ? AND deleted_at IS NULL';

export function getProjectTask(db, ownerId, projectId, taskId) {
  const row = db.prepare(`SELECT * FROM tasks WHERE id = ? AND ${VISIBLE_IN}`).get(taskId, projectId, ownerId);
  return row ? toProjectTask(row) : null;
}

export function listProjectTasks(db, ownerId, projectId) {
  // `id` breaks ties, so even a duplicated rank (an import, a bug) gives a stable order.
  return db.prepare(`SELECT * FROM tasks WHERE ${VISIBLE_IN} ORDER BY rank, id`).all(projectId, ownerId).map(toProjectTask);
}

/** A new task goes to the end of the project's order. */
export function createProjectTask(db, ownerId, projectId, input, now) {
  const { last } = db.prepare('SELECT MAX(rank) AS last FROM tasks WHERE project_id = ?').get(projectId);
  const result = db
    .prepare('INSERT INTO tasks (owner_id, project_id, rank, title, description, priority, due_date, tags, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(ownerId, projectId, keyBetween(last ?? null, null), input.title, input.description, input.priority, input.dueDate, JSON.stringify(input.tags), now, now);
  return getProjectTask(db, ownerId, projectId, Number(result.lastInsertRowid));
}

/**
 * The rank for "directly after the task ranked `lower`" (null: at the top), between `lower` and the
 * next rank in the project. The moving task itself is left out: it is leaving its old place.
 */
export function rankAfter(db, projectId, lower, movingId) {
  const { next } = db
    .prepare('SELECT MIN(rank) AS next FROM tasks WHERE project_id = ? AND id != ? AND (? IS NULL OR rank > ?)')
    .get(projectId, movingId, lower, lower);
  return keyBetween(lower, next ?? null);
}

/** Writes the new rank only if the task is still at `version`, like every other update. */
export function moveProjectTask(db, ownerId, projectId, taskId, version, rank, now) {
  const result = db
    .prepare(`UPDATE tasks SET rank = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ? AND ${VISIBLE_IN}`)
    .run(rank, now, taskId, version, projectId, ownerId);
  return result.changes === 1 ? getProjectTask(db, ownerId, projectId, taskId) : null;
}
