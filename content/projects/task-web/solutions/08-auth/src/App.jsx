import { useCallback, useEffect, useState } from 'react';
import { ApiError } from './api.js';
import { TaskItem } from './TaskItem.jsx';
import { NewTaskForm } from './NewTaskForm.jsx';
import { EditTaskForm } from './EditTaskForm.jsx';
import { SignInForm } from './SignInForm.jsx';
import { STATUSES, readStatus, writeStatus } from './url.js';

const LOADING = { phase: 'loading', items: [], nextCursor: null, error: '' };

/** Newest first, like GET /tasks: createdAt descending, then id descending. */
const byNewest = (a, b) => b.createdAt - a.createdAt || b.id - a.id;

export function App({ client }) {
  const [list, setList] = useState(LOADING);
  const [reload, setReload] = useState(0);
  const [problem, setProblem] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [deleted, setDeleted] = useState(null);
  const [status, setStatus] = useState(readStatus);
  const [loadingMore, setLoadingMore] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  /**
   * Handles what every failed request has in common. Returns true when nothing more needs to be
   * shown: the request was aborted on purpose, or the session is gone and the sign-in form takes over.
   */
  const handled = useCallback((error) => {
    if (error?.name === 'AbortError') return true;
    if (error instanceof ApiError && error.status === 401) {
      setSignedOut(true);
      setSignedIn(false);
      return true;
    }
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

  const replaceTask = (task) => setList((current) => ({ ...current, items: current.items.map((item) => (item.id === task.id ? task : item)) }));
  const matchesFilter = (task) => !status || task.status === status;

  /** Resolves to true once the task is created; throws the ApiError for the form to show. */
  const create = async (fields) => {
    setProblem('');
    try {
      const task = await client.createTask(fields);
      setList((current) => ({ ...current, phase: 'ready', items: matchesFilter(task) ? [task, ...current.items] : current.items }));
      return true;
    } catch (error) {
      if (handled(error)) return false;
      throw error;
    }
  };

  // Optimistic: show the new state at once, then take the server's copy (it has the new version).
  // If the server says no, put the old task back and say why.
  const toggle = async (task) => {
    const next = task.status === 'done' ? 'todo' : 'done';
    setProblem('');
    replaceTask({ ...task, status: next });
    try {
      replaceTask(await client.updateTask(task.id, task.version, { status: next }));
    } catch (error) {
      replaceTask(task);
      if (!handled(error)) setProblem(`Could not update "${task.title}": ${error.message}`);
    }
  };

  // No confirm dialog: the delete is soft, so Undo can bring the task back.
  const remove = async (task) => {
    setProblem('');
    try {
      await client.deleteTask(task.id);
      setList((current) => ({ ...current, items: current.items.filter((item) => item.id !== task.id) }));
      setDeleted(task);
    } catch (error) {
      if (!handled(error)) setProblem(`Could not delete "${task.title}": ${error.message}`);
    }
  };

  const undo = async () => {
    const task = deleted;
    if (!task) return;
    setDeleted(null);
    try {
      const restored = await client.restoreTask(task.id);
      if (matchesFilter(restored)) {
        setList((current) => ({ ...current, items: [...current.items.filter((item) => item.id !== restored.id), restored].sort(byNewest) }));
      }
    } catch (error) {
      if (!handled(error)) setProblem(`Could not restore "${task.title}": ${error.message}`);
    }
  };

  // The filter lives in the URL, so a reload or a shared link opens the same view, and Back undoes it.
  const chooseStatus = (value) => {
    writeStatus(value);
    setStatus(value);
    setDeleted(null);
  };
  useEffect(() => {
    const onPop = () => setStatus(readStatus());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const loadMore = async () => {
    if (!list.nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await client.listTasks({ status, cursor: list.nextCursor });
      setList((current) => ({
        ...current,
        items: [...current.items, ...page.items.filter((task) => !current.items.some((item) => item.id === task.id))],
        nextCursor: page.nextCursor,
      }));
    } catch (error) {
      if (!handled(error)) setProblem(`Could not load more tasks: ${error.message}`);
    } finally {
      setLoadingMore(false);
    }
  };

  const signOut = async () => {
    await client.signOut();
    setSignedIn(false);
    setSignedOut(true);
    setList(LOADING);
    setDeleted(null);
    setProblem('');
  };

  if (signedOut) {
    return (
      <main>
        <h1>Tasks</h1>
        <SignInForm client={client} onSignedIn={() => { setSignedIn(true); setSignedOut(false); }} />
      </main>
    );
  }

  return (
    <main>
      <h1>Tasks</h1>
      {signedIn && <button type="button" onClick={signOut}>Sign out</button>}
      <NewTaskForm onCreate={create} />
      <label htmlFor="status-filter">Status</label>
      <select id="status-filter" value={status} onChange={(event) => chooseStatus(event.target.value)}>
        <option value="">All</option>
        {STATUSES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      {problem && <p role="alert">{problem}</p>}
      {deleted && (
        <div role="status">
          Deleted “{deleted.title}”. <button type="button" onClick={undo}>Undo</button>
        </div>
      )}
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
          task.id === editingId
            ? (
              <li key={task.id}>
                <EditTaskForm
                  task={task}
                  client={client}
                  handled={handled}
                  onLatest={replaceTask}
                  onSaved={(saved) => { replaceTask(saved); setEditingId(null); }}
                  onCancel={() => setEditingId(null)}
                />
              </li>
            )
            :
          <TaskItem
            key={task.id}
            task={task}
            onToggle={toggle}
            onEdit={(item) => setEditingId(item.id)}
            onDelete={remove}
          />
        ))}
      </ul>
      {list.nextCursor && (
        <button type="button" onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Load more'}</button>
      )}
    </main>
  );
}
