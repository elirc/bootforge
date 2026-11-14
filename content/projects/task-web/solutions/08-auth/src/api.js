// A small client for task-api. Every method resolves to the parsed JSON body (or null for 204)
// or throws: an ApiError for an answer that is not 2xx or a request that never got an answer,
// and the AbortError itself when the caller aborted the request.

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status; // 0 when the server could not be reached
    this.code = code;
    this.details = details;
  }
}

const NETWORK_MESSAGE = 'Could not reach the server. Check your connection and try again.';

/**
 * baseUrl: where task-api is, such as '/api' (the dev server forwards it) or 'http://127.0.0.1:3000'.
 * fetch:   the function that sends requests. Tests pass a fake one; the default is the browser's.
 */
export function createClient({ baseUrl = '/api', fetch = (...args) => globalThis.fetch(...args) } = {}) {
  // The session token lives only in memory: a reload signs you out, and no other script can read it
  // from storage. See the step 8 notes for the trade-off against cookies.
  let token = null;

  async function request(method, path, { body, signal } = {}) {
    const headers = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    let response;
    try {
      response = await fetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal });
    } catch (error) {
      // An abort is the caller's own decision: pass it on unchanged so the caller can ignore it.
      if (error?.name === 'AbortError') throw error;
      throw new ApiError(0, 'network_error', NETWORK_MESSAGE);
    }
    if (response.status === 204) return null;
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* Not JSON: a proxy error page, for example. */ }
    if (!response.ok) {
      // task-api always answers errors as { error: { code, message, details? } }. Anything else is a
      // proxy or a crash in between, so build a readable error from the status alone.
      const error = data && typeof data.error === 'object' ? data.error : null;
      throw new ApiError(response.status, error?.code ?? 'http_error', error?.message ?? `The server answered ${response.status}.`, error?.details);
    }
    return data;
  }

  return {
    /** GET /tasks with filters such as { status, cursor }. Empty values are left out of the query. */
    listTasks(params = {}, { signal } = {}) {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
      }
      const search = query.toString();
      return request('GET', `/tasks${search ? `?${search}` : ''}`, { signal });
    },
    getTask: (id, { signal } = {}) => request('GET', `/tasks/${id}`, { signal }),
    createTask: (fields) => request('POST', '/tasks', { body: fields }),
    /** PATCH with the version the change is based on; task-api answers 409 if the task moved on since. */
    updateTask: (id, version, changes) => request('PATCH', `/tasks/${id}`, { body: { ...changes, version } }),
    deleteTask: (id) => request('DELETE', `/tasks/${id}`),
    restoreTask: (id) => request('POST', `/tasks/${id}/restore`),
    signUp: (email, password) => request('POST', '/users', { body: { email, password } }),
    async signIn(email, password) {
      const session = await request('POST', '/sessions', { body: { email, password } });
      token = session.token;
      return { expiresAt: session.expiresAt };
    },
    /** Ends the session on the server if it can, and always forgets the token here. */
    async signOut() {
      try {
        if (token) await request('DELETE', '/sessions/current');
      } catch {
        // Offline, or the session had already expired: signed out locally either way.
      } finally {
        token = null;
      }
    },
  };
}
