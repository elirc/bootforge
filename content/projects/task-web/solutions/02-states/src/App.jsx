import { useCallback, useEffect, useState } from 'react';
import { TaskItem } from './TaskItem.jsx';

const LOADING = { phase: 'loading', items: [], nextCursor: null, error: '' };

export function App({ client }) {
  const [list, setList] = useState(LOADING);
  const [reload, setReload] = useState(0);
  const status = ''; // The status filter comes in step 7.
  const signedOut = false; // Sign-in comes in step 8.

  /**
   * Handles what every failed request has in common. Returns true when nothing more needs to be
   * shown: the request was aborted on purpose, or the session is gone and the sign-in form takes over.
   */
  const handled = useCallback((error) => {
    if (error?.name === 'AbortError') return true;
    return false;
  }, []);

  // Load the first page when the app starts (and, once those steps exist, when "Try again" is
  // pressed, the filter changes or the learner signs in). The cleanup aborts the request that is
  // still running, so a slow answer for an old filter can never replace the list for the new one,
  // and nothing is set after the component is gone.
  useEffect(() => {
    if (signedOut) return undefined;
    const controller = new AbortController();
    setList(LOADING);
    client.listTasks({ status }, { signal: controller.signal })
      .then((page) => setList({ phase: 'ready', items: page.items, nextCursor: page.nextCursor, error: '' }))
      .catch((error) => {
        if (!handled(error)) setList({ ...LOADING, phase: 'error', error: error.message });
      });
    return () => controller.abort();
  }, [client, status, signedOut, handled, reload]);

  return (
    <main>
      <h1>Tasks</h1>
      {list.phase === 'loading' && <p role="status">Loading tasks…</p>}
      {list.phase === 'error' && (
        <div role="alert">
          <p>{list.error}</p>
          <button type="button" onClick={() => setReload((count) => count + 1)}>Try again</button>
        </div>
      )}
      {list.phase === 'ready' && list.items.length === 0 && <p>{status ? 'No tasks match this filter.' : 'No tasks yet. Add your first one above.'}</p>}
      <ul aria-label="Tasks">
        {list.items.map((task) => (
          <TaskItem
            key={task.id}
            task={task}
          />
        ))}
      </ul>
    </main>
  );
}
