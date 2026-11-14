import { useId, useState } from 'react';
import { ApiError } from './api.js';
import { fieldMessage } from './NewTaskForm.jsx';

/**
 * Edits a task's title. The save sends the version the form is based on. When task-api answers 409,
 * someone else saved first: the form fetches the task as it is now, says what changed, keeps the
 * learner's text, and bases the next save on the new version, so saving again is a deliberate choice.
 */
export function EditTaskForm({ task, client, handled, onLatest, onSaved, onCancel }) {
  const [title, setTitle] = useState(task.title);
  const [base, setBase] = useState(task);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(null);
  const [busy, setBusy] = useState(false);
  const fieldId = useId();
  const errorId = `${fieldId}-error`;

  const save = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!title.trim()) {
      setError('Enter a title.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      onSaved(await client.updateTask(base.id, base.version, { title: title.trim() }));
    } catch (failure) {
      if (handled(failure)) return;
      if (failure instanceof ApiError && failure.status === 409) {
        try {
          const latest = await client.getTask(base.id);
          setBase(latest);
          setConflict(latest);
          onLatest(latest);
        } catch (again) {
          if (!handled(again)) setError(again.message);
        }
      } else {
        setError(fieldMessage(failure, 'title') ?? failure.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form aria-label="Edit task" onSubmit={save} noValidate>
      <label htmlFor={fieldId}>Title</label>
      <input
        id={fieldId}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {error && <p id={errorId} className="field-error">{error}</p>}
      {conflict && (
        <p role="alert">
          Someone changed this task while you were editing. It is now called “{conflict.title}”.
          Save again to replace it with your text, or cancel to keep theirs.
        </p>
      )}
      <button type="submit" disabled={busy}>Save</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </form>
  );
}
