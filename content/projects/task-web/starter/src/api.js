// The client for task-api. Step 1 builds it: every request goes through one function that
// checks response.ok and turns failures into an ApiError.

/**
 * baseUrl: where task-api is, such as '/api' (serve.mjs forwards it) or 'http://127.0.0.1:3000'.
 * fetch:   the function that sends requests. The checks pass a fake one; the default is the browser's.
 */
export function createClient({ baseUrl = '/api', fetch = (...args) => globalThis.fetch(...args) } = {}) {
  return {};
}
