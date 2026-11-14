// A fake task-api for the task-web checks: an in-memory implementation of the same HTTP contract
// (tasks, versions, soft delete, cursor pages, sessions), behind a `fetch` function. Checks can hold
// a response back, make the next request fail, or change a task "from another tab". Not a check itself.

export const BASE = 'http://api.test';
const START = 1_750_000_000_000;
const STATUSES = ['todo', 'doing', 'done'];

const json = (status, body) => ({ status, body });
const failure = (status, code, message, details) => json(status, { error: { code, message, ...(details ? { details } : {}) } });
const abortError = () => new DOMException('This operation was aborted', 'AbortError');

const encodeCursor = (task) => Buffer.from(JSON.stringify([task.createdAt, task.id])).toString('base64url');
function decodeCursor(text) {
  try {
    const [createdAt, id] = JSON.parse(Buffer.from(String(text), 'base64url').toString('utf8'));
    return Number.isInteger(id) ? { createdAt, id } : null;
  } catch { return null; }
}

/**
 * options.tasks: titles or partial tasks to start with (the first is the oldest).
 * options.requireAuth: answer 401 to /tasks without a valid session.
 * options.accounts: { email: password } that can sign in.
 */
export function createFakeApi({ tasks = [], requireAuth = false, accounts = {} } = {}) {
  let clock = START;
  let nextId = 1;
  let sessionCount = 0;
  const store = new Map();
  const users = new Map(Object.entries(accounts));
  const sessions = new Map();
  const calls = [];
  const holds = [];
  const failures = [];
  const held = [];

  const view = ({ deletedAt: _deleted, ...task }) => ({ ...task, tags: [...task.tags] });
  const tick = () => { clock += 1000; return clock; };

  function addTask(fields = {}) {
    const at = tick();
    const id = nextId++;
    const task = { id, ownerId: null, title: 'Untitled', description: '', status: 'todo', priority: 'medium', dueDate: null, tags: [], version: 1, createdAt: at, updatedAt: at, completedAt: null, deletedAt: null, ...(typeof fields === 'string' ? { title: fields } : fields), id };
    if (task.status === 'done' && task.completedAt === null) task.completedAt = at;
    store.set(id, task);
    return view(task);
  }
  for (const task of tasks) addTask(task);

  const visible = (id) => { const task = store.get(id); return task && !task.deletedAt ? task : null; };

  /** Changes a task the way another browser tab would: the version moves on. */
  function update(id, changes) {
    const task = visible(id);
    if (!task) throw new Error(`fake api: no task ${id}`);
    Object.assign(task, changes, { version: task.version + 1, updatedAt: tick() });
    return view(task);
  }

  function route(method, url, body, headers) {
    const path = url.pathname;
    const idMatch = /^\/tasks\/(\d+)(\/restore)?$/.exec(path);
    const id = idMatch ? Number(idMatch[1]) : null;
    const signedIn = () => { const match = /^Bearer (.+)$/.exec(headers.authorization ?? ''); return match && sessions.has(match[1]) ? match[1] : null; };

    if (method === 'POST' && path === '/users') {
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof body?.password !== 'string' || body.password.length < 8) return failure(422, 'validation_failed', 'Some fields are not valid.', [{ field: 'email', message: 'Enter a valid email address.' }]);
      if (users.has(email)) return failure(409, 'email_taken', 'An account with this email already exists.');
      users.set(email, body.password);
      return json(201, { id: users.size, email });
    }
    if (method === 'POST' && path === '/sessions') {
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!users.has(email) || users.get(email) !== body?.password) return failure(401, 'invalid_credentials', 'Email or password is incorrect.');
      // Like task-api (step 8): a sign-in ends the session of any token the request still carries.
      const presented = signedIn();
      if (presented) sessions.delete(presented);
      const token = `token-${++sessionCount}`;
      sessions.set(token, email);
      return json(201, { token, expiresAt: clock + 7 * 24 * 3600 * 1000 });
    }
    if (method === 'DELETE' && path === '/sessions/current') {
      const token = signedIn();
      if (!token) return failure(401, 'unauthorized', 'Sign in and send your token in the Authorization header.');
      sessions.delete(token);
      return json(204, null);
    }
    if (path === '/tasks' || idMatch) {
      if (requireAuth && !signedIn()) return failure(401, 'unauthorized', 'Sign in and send your token in the Authorization header.');
    }

    if (method === 'GET' && path === '/tasks') {
      const status = url.searchParams.get('status');
      if (status !== null && !STATUSES.includes(status)) return failure(400, 'validation_failed', 'The query is not valid.', [{ field: 'status', message: `status must be one of: ${STATUSES.join(', ')}.` }]);
      const limit = url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : 20;
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) return failure(400, 'validation_failed', 'The query is not valid.', [{ field: 'limit', message: 'limit must be a whole number from 1 to 100.' }]);
      let after = null;
      if (url.searchParams.has('cursor')) {
        after = decodeCursor(url.searchParams.get('cursor'));
        if (!after) return failure(400, 'validation_failed', 'The query is not valid.', [{ field: 'cursor', message: 'cursor is not valid.' }]);
      }
      let rows = [...store.values()].filter((task) => !task.deletedAt && (status === null || task.status === status))
        .sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
      if (after) rows = rows.filter((task) => task.createdAt < after.createdAt || (task.createdAt === after.createdAt && task.id < after.id));
      const items = rows.slice(0, limit);
      return json(200, { items: items.map(view), nextCursor: rows.length > limit ? encodeCursor(items.at(-1)) : null });
    }
    if (method === 'POST' && path === '/tasks') {
      if (body === null || typeof body !== 'object') return failure(400, 'validation_failed', 'Some fields are not valid.', [{ field: 'body', message: 'Send a JSON object.' }]);
      if (typeof body.title !== 'string' || !body.title.trim()) return failure(422, 'validation_failed', 'Some fields are not valid.', [{ field: 'title', message: 'Title is required.' }]);
      if (body.title.trim().length > 200) return failure(422, 'validation_failed', 'Some fields are not valid.', [{ field: 'title', message: 'Title must be at most 200 characters.' }]);
      return json(201, addTask({ title: body.title.trim() }));
    }
    if (id !== null && !idMatch[2]) {
      if (method === 'GET') { const task = visible(id); return task ? json(200, view(task)) : failure(404, 'not_found', 'Task not found.'); }
      if (method === 'PATCH') {
        const task = visible(id);
        if (!task) return failure(404, 'not_found', 'Task not found.');
        if (!Number.isInteger(body?.version) || body.version < 1) return failure(422, 'validation_failed', 'Some fields are not valid.', [{ field: 'version', message: 'Send the version of the task you are editing.' }]);
        if (body.title !== undefined && (typeof body.title !== 'string' || !body.title.trim())) return failure(422, 'validation_failed', 'Some fields are not valid.', [{ field: 'title', message: 'Title is required.' }]);
        if (body.status !== undefined && !STATUSES.includes(body.status)) return failure(422, 'validation_failed', 'Some fields are not valid.', [{ field: 'status', message: 'Status must be one of: todo, doing, done.' }]);
        if (body.version !== task.version) return failure(409, 'version_conflict', 'The task changed since you loaded it. Fetch it again and retry.', { currentVersion: task.version });
        const at = tick();
        if (body.title !== undefined) task.title = body.title.trim();
        if (body.status !== undefined && body.status !== task.status) { task.status = body.status; task.completedAt = body.status === 'done' ? at : null; }
        task.version += 1;
        task.updatedAt = at;
        return json(200, view(task));
      }
      if (method === 'DELETE') {
        const task = visible(id);
        if (!task) return failure(404, 'not_found', 'Task not found.');
        task.deletedAt = tick();
        task.version += 1;
        return json(204, null);
      }
    }
    if (id !== null && idMatch[2] && method === 'POST') {
      const task = store.get(id);
      if (!task || !task.deletedAt) return failure(404, 'not_found', 'Task not found.');
      task.deletedAt = null;
      task.version += 1;
      task.updatedAt = tick();
      return json(200, view(task));
    }
    return failure(404, 'not_found', `No route for ${method} ${path}.`);
  }

  const matches = (rule, call) => rule.method === call.method && (rule.path instanceof RegExp ? rule.path.test(call.path) : rule.path === call.path);

  function respond(result) {
    if (result.network) throw new TypeError('fetch failed');
    if (result.html) return new Response(`<!doctype html><title>${result.status}</title><h1>Bad gateway</h1>`, { status: result.status, headers: { 'content-type': 'text/html' } });
    return new Response(result.status === 204 ? null : JSON.stringify(result.body), { status: result.status, headers: result.status === 204 ? {} : { 'content-type': 'application/json; charset=utf-8' } });
  }

  async function fakeFetch(input, init = {}) {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url ?? String(input);
    const url = new URL(href, 'http://localhost/');
    const method = String(init.method ?? input?.method ?? 'GET').toUpperCase();
    const headers = Object.fromEntries(new Headers(init.headers ?? {}).entries());
    let body = init.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { /* left as text */ } }
    const call = { method, url: url.href, path: url.origin === BASE ? url.pathname : null, query: url.searchParams, headers, body, rawBody: init.body, signal: init.signal ?? null };
    calls.push(call);
    if (init.signal?.aborted) throw abortError();

    let result;
    if (url.origin !== BASE) result = { status: 404, html: true };
    else {
      const failIndex = failures.findIndex((rule) => matches(rule, call));
      if (failIndex >= 0) result = failures.splice(failIndex, 1)[0].result;
      else result = route(method, url, body ?? null, headers);
    }

    const holdIndex = holds.findIndex((rule) => matches(rule, call));
    if (holdIndex < 0) return respond(result);
    const rule = holds[holdIndex];
    if (--rule.times <= 0) holds.splice(holdIndex, 1);
    return new Promise((resolve, reject) => {
      const entry = { call, release: () => { held.splice(held.indexOf(entry), 1); try { resolve(respond(result)); } catch (error) { reject(error); } } };
      held.push(entry);
      init.signal?.addEventListener('abort', () => { const at = held.indexOf(entry); if (at >= 0) held.splice(at, 1); reject(abortError()); }, { once: true });
    });
  }

  return {
    fetch: fakeFetch,
    calls,
    /** The requests to BASE with this method and path (a string, or a RegExp for /tasks/:id). */
    callsTo: (method, path) => calls.filter((call) => call.path !== null && matches({ method, path }, call)),
    /** Requests that did not go to BASE (the client used the wrong base URL). */
    strayCalls: () => calls.filter((call) => call.path === null),
    addTask,
    update,
    task: (id) => (store.get(id) ? view(store.get(id)) : null),
    tasks: () => [...store.values()].filter((task) => !task.deletedAt).map(view),
    /** Holds back the answers to the next `times` matching requests until released (or aborted). */
    hold(method, path, times = 1) { holds.push({ method, path, times }); },
    held,
    releaseAll() { for (const entry of [...held]) entry.release(); },
    /** The next matching request fails: { status, code, message, details } | { network: true } | { html: true, status }. */
    failNext(method, path, how) {
      const result = how.network ? { network: true } : how.html ? { html: true, status: how.status ?? 502 } : failure(how.status, how.code ?? 'internal', how.message ?? 'Something went wrong on our side.', how.details);
      failures.push({ method, path, result });
    },
    addAccount: (email, password) => users.set(email.toLowerCase(), password),
    sessions,
  };
}
