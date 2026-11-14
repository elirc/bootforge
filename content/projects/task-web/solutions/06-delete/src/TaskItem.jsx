/**
 * One row of the list. The checkbox is named by the title (through the label), and the buttons say
 * which task they act on, so a screen reader user hears "Delete Write report", not just "Delete".
 */
export function TaskItem({ task, onToggle, onEdit, onDelete }) {
  const id = `task-${task.id}`;
  return (
    <li>
      <input type="checkbox" id={id} checked={task.status === 'done'} onChange={() => onToggle(task)} />
      <label htmlFor={id}>{task.title}</label>
      {onEdit && <button type="button" aria-label={`Edit ${task.title}`} onClick={() => onEdit(task)}>Edit</button>}
      {onDelete && <button type="button" aria-label={`Delete ${task.title}`} onClick={() => onDelete(task)}>Delete</button>}
    </li>
  );
}
