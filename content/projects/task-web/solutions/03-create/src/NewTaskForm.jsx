import { useId, useRef, useState } from 'react';

/** The message for one field from a 422 validation_failed answer, if the server named that field. */
export function fieldMessage(error, field) {
  return Array.isArray(error?.details) ? error.details.find((problem) => problem?.field === field)?.message : undefined;
}

/**
 * The "New task" form. The error is tied to the field with aria-describedby, and aria-invalid marks
 * the field, so a screen reader announces the problem when the field gets focus.
 */
export function NewTaskForm({ onCreate }) {
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // A ref, not state: two clicks in the same frame both see the old `busy` value.
  const pending = useRef(false);
  const fieldId = useId();
  const errorId = `${fieldId}-error`;

  const submit = async (event) => {
    event.preventDefault();
    if (pending.current) return;
    if (!title.trim()) {
      setError('Enter a title.');
      return;
    }
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      if (await onCreate({ title: title.trim() })) setTitle('');
    } catch (failure) {
      setError(fieldMessage(failure, 'title') ?? failure.message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return (
    <form aria-label="New task" onSubmit={submit} noValidate>
      <label htmlFor={fieldId}>Title</label>
      <input
        id={fieldId}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {error && <p id={errorId} className="field-error">{error}</p>}
      <button type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add task'}</button>
    </form>
  );
}
