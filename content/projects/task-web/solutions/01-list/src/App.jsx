import { useCallback, useEffect, useState } from 'react';
import { TaskItem } from './TaskItem.jsx';

const LOADING = { items: [], nextCursor: null };

export function App({ client }) {
  const [list, setList] = useState(LOADING);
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
      .then((page) => setList({ items: page.items, nextCursor: page.nextCursor }))
      .catch((error) => { handled(error); });
    return () => controller.abort();
  }, [client, status, signedOut, handled]);

  return (
    <main>
      <h1>Tasks</h1>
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
