// A small in-memory stand-in for task-api, behind a fetch function. Tests hand its `fetch` to
// createClient, so the app runs against it exactly as it would against the real server.

const send = (status, body) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const problem = (status, code, message, details) => send(status, { error: { code, message, ...(details ? { details } : {}) } });

export function fakeApi({ tasks = [], pageSize = 20 } = {}) {
  let time = 1000;
  let nextId = 1;
  const rows = [];
  const calls = [];
  const failures = [];
  let holding = 0;
  const held = [];

  const add = (fields) => {
    time += 1000;
    const task = { id: nextId++, title: 'Untitled', status: 'todo', version: 1, createdAt: time, deleted: false, ...(typeof fields === 'string' ? { title: fields } : fields) };
    rows.push(task);
    return task;
  };
  tasks.forEach(add);
  const view = ({ deleted: _deleted, ...task }) => ({ ...task });
  const find = (id) => rows.find((task) => task.id === id && !task.deleted);

  function answer(method, url, body) {
    const failure = failures.findIndex((rule) => rule.method === method && rule.pattern.test(url.pathname));
    if (failure >= 0) return failures.splice(failure, 1)[0].response();
    const id = Number(/^\/tasks\/(\d+)/.exec(url.pathname)?.[1]);
    if (url.pathname === '/sessions' && method === 'POST') return send(201, { token: 'secret-token', expiresAt: time + 1e9 });
    if (url.pathname === '/sessions/current' && method === 'DELETE') return send(204, null);
    if (url.pathname === '/tasks' && method === 'GET') {
      const status = url.searchParams.get('status');
      const visible = rows.filter((task) => !task.deleted && (!status || task.status === status)).sort((a, b) => b.createdAt - a.createdAt);
      const start = Number(url.searchParams.get('cursor') ?? 0);
      const items = visible.slice(start, start + pageSize).map(view);
      return send(200, { items, nextCursor: start + pageSize < visible.length ? String(start + pageSize) : null });
    }
    if (url.pathname === '/tasks' && method === 'POST') {
      if (!body?.title?.trim()) return problem(422, 'validation_failed', 'Some fields are not valid.', [{ field: 'title', message: 'Title is required.' }]);
      return send(201, view(add({ title: body.title })));
    }
    if (method === 'GET' && find(id)) return send(200, view(find(id)));
    if (method === 'PATCH' && find(id)) {
      const task = find(id);
      if (body.version !== task.version) return problem(409, 'version_conflict', 'The task changed since you loaded it.');
      Object.assign(task, body, { version: task.version + 1 });
      return send(200, view(task));
    }
    if (method === 'DELETE' && find(id)) { find(id).deleted = true; return send(204, null); }
    if (method === 'POST' && url.pathname.endsWith('/restore')) {
      const task = rows.find((row) => row.id === id && row.deleted);
      if (!task) return problem(404, 'not_found', 'Task not found.');
      task.deleted = false;
      return send(200, view(task));
    }
    return problem(404, 'not_found', 'Task not found.');
  }

  async function fetch(input, init = {}) {
    const url = new URL(String(input));
    const method = (init.method ?? 'GET').toUpperCase();
    const body = init.body ? JSON.parse(init.body) : undefined;
    const headers = new Headers(init.headers);
    calls.push({ method, path: url.pathname, query: url.searchParams, body, authorization: headers.get('authorization'), signal: init.signal });
    const response = answer(method, url, body);
    if (holding > 0) {
      holding--;
      return new Promise((resolve, reject) => {
        held.push(() => resolve(response));
        init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
    }
    return response;
  }

  return {
    fetch,
    calls,
    rows,
    /** Changes a task on the "server", as another browser tab would. */
    edit: (id, changes) => Object.assign(find(id), changes, { version: find(id).version + 1 }),
    /** The next request matching method + pattern answers with this error. */
    fail: (method, pattern, status, code, message) => failures.push({ method, pattern, response: () => problem(status, code, message) }),
    /** Holds back the answers to the next n requests; release(i) delivers one. */
    hold: (n = 1) => { holding = n; },
    held,
  };
}
