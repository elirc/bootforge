// The task repository: the only file that knows the table and column names.
// Every function takes the owner's id and only ever touches that owner's rows.
// Until sign-in exists (step 8) the owner is null, and `owner_id IS ?` matches NULL as well as a number.

const VISIBLE = 'owner_id IS ?';

const toTask = (row) => ({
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