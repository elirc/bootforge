// Child-process test runner for server/grade-core.mjs. Usage: node grade-runner.mjs <gradeDir>
// The grade dir holds solution.mjs, tests.json and config.json; results go to results.json.
// Each test body runs as `async (mod, assert, rtl, http) => { ... }`:
//   rtl   Testing Library (jsx/tsx exercises only), see setupDom()
//   http  real loopback HTTP against an app, see createHttpHelper()
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { inspect } from 'node:util';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

// Testing Library colours its messages for terminals; learners see them in a web page.
const plainMessage = (err) => String(err?.message ?? err).replace(/\x1b\[[0-9;]*m/g, '');
const dir = path.resolve(process.argv[2] ?? '.');
const tests = JSON.parse(fs.readFileSync(path.join(dir, 'tests.json'), 'utf8'));
const configFile = path.join(dir, 'config.json');
const config = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : {};
const results = [];
const describe = (value) => inspect(value, { depth: 5, maxArrayLength: 30, maxStringLength: 1500, customInspect: false, breakLength: 80 }).slice(0, 4000);
const finish = () => fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(results));
// Captured before the DOM replaces AbortSignal with jsdom's (Node's http needs its own).
const NodeAbortSignal = globalThis.AbortSignal;

/** Install a jsdom window as the global environment, then load React and Testing Library. */
async function setupDom() {
  // Prefer the single-file bundle from server/dom-setup.mjs; fall back to node_modules.
  const env = config.domBundle ? createRequire(import.meta.url)(config.domBundle) : null;
  const { JSDOM } = env ? env.jsdom() : await import('jsdom');
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true });
  const { window } = dom;
  // Node 22 has its own versions of these; React and Testing Library need the DOM's.
  const replace = new Set(['Event', 'EventTarget', 'CustomEvent', 'AbortController', 'AbortSignal', 'navigator']);
  for (const key of Object.getOwnPropertyNames(window)) {
    if (key.startsWith('_') || key === 'globalThis' || key === 'undefined') continue;
    if (key in globalThis && !replace.has(key)) continue;
    let value;
    try { value = window[key]; } catch { continue; }
    if (typeof value === 'function' && /^[a-z]/.test(key)) value = value.bind(window);
    try {
      // `navigator` is a getter-only global in Node 22: define, do not assign.
      Object.defineProperty(globalThis, key, { configurable: true, enumerable: false, writable: true, value });
    } catch {}
  }
  globalThis.window = window;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  // Import these only now: Testing Library binds `screen` to document.body at import time.
  const ReactNs = await import('react');
  globalThis.React = ReactNs.default ?? ReactNs;
  const loaded = env ? env.testingLibrary() : null;
  const lib = loaded ? loaded.rtl : await import('@testing-library/react');
  const ue = loaded ? loaded.userEvent : await import('@testing-library/user-event');
  const userEvent = ue.default?.default ?? ue.default ?? ue;
  return {
    render: lib.render, screen: lib.screen, within: lib.within, waitFor: lib.waitFor, cleanup: lib.cleanup,
    act: lib.act, fireEvent: lib.fireEvent, renderHook: lib.renderHook, userEvent,
  };
}

/**
 * Real HTTP over loopback (127.0.0.1, port 0) for Express exercises.
 *   const res = await http.serve(mod.createApp(), (client) => client.post('/tasks', { json: { title: 'x' } }));
 *   const client = await http.listen(app); await http.request(client, 'GET', '/tasks'); await client.close();
 * A response is { status, headers, text, json, body }; json is set when the body is JSON.
 * Servers still open after a test are closed before the next one.
 */
function createHttpHelper() {
  const open = new Set();
  const state = { used: false };

  function send(port, method, urlPath, { json, body, headers = {}, timeout = 4000 } = {}) {
    if (typeof urlPath !== 'string' || !urlPath.startsWith('/')) throw new Error(`request path must start with "/" (got ${String(urlPath)})`);
    const verb = String(method).toUpperCase();
    return new Promise((resolve, reject) => {
      const h = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
      let payload;
      if (json !== undefined) { payload = JSON.stringify(json); h['content-type'] ??= 'application/json'; }
      else if (body !== undefined) payload = typeof body === 'string' || Buffer.isBuffer(body) ? body : String(body);
      if (payload !== undefined) h['content-length'] = Buffer.byteLength(payload);
      const req = http.request({ host: '127.0.0.1', port, method: verb, path: urlPath, headers: h, agent: false, signal: NodeAbortSignal.timeout(timeout) }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('error', reject);
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let parsed;
          if (/\bjson\b/i.test(String(res.headers['content-type'] ?? '')) && text) { try { parsed = JSON.parse(text); } catch {} }
          resolve({ status: res.statusCode, headers: res.headers, text, json: parsed, body: parsed ?? text });
        });
      });
      req.on('error', (err) => reject(err?.name === 'AbortError' || err?.name === 'TimeoutError'
        ? new Error(`${verb} ${urlPath}: no response within ${timeout} ms. Does every path through the handler send a response?`)
        : err));
      if (payload !== undefined) req.write(payload);
      req.end();
    });
  }

  async function listen(app) {
    state.used = true;
    let server;
    if (app instanceof http.Server) server = app;
    else if (typeof app === 'function') server = http.createServer(app); // an Express app is a request handler
    else throw new TypeError('http.listen expects an Express app, a request handler or an http.Server');
    if (!server.listening) {
      await new Promise((resolve, reject) => {
        const onError = (err) => { server.off('listening', onListening); reject(err); };
        const onListening = () => { server.off('error', onError); resolve(); };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(0, '127.0.0.1');
      });
    }
    const { port } = server.address();
    let closed = false;
    const client = {
      server, port, base: `http://127.0.0.1:${port}`,
      request: (method, urlPath, opts) => send(port, method, urlPath, opts),
      get: (urlPath, opts) => send(port, 'GET', urlPath, opts),
      post: (urlPath, opts) => send(port, 'POST', urlPath, opts),
      put: (urlPath, opts) => send(port, 'PUT', urlPath, opts),
      patch: (urlPath, opts) => send(port, 'PATCH', urlPath, opts),
      delete: (urlPath, opts) => send(port, 'DELETE', urlPath, opts),
      close: async () => {
        if (closed) return;
        closed = true;
        open.delete(client);
        server.closeAllConnections?.();
        await new Promise((resolve) => server.close(() => resolve()));
      },
    };
    open.add(client);
    return client;
  }

  return {
    get used() { return state.used; },
    listen,
    async serve(app, fn) {
      const client = await listen(app);
      try { return await fn(client); } finally { await client.close(); }
    },
    /** target: a client from listen(), an http.Server that is listening, or a port number. */
    request(target, method, urlPath, opts) {
      const port = typeof target === 'number' ? target : target?.port ?? target?.address?.()?.port;
      if (typeof port !== 'number') throw new TypeError('http.request needs a listening client, server or port');
      return send(port, method, urlPath, opts);
    },
    async closeAll() { for (const client of [...open]) await client.close().catch(() => {}); },
  };
}

const httpHelper = createHttpHelper();
let rtl;
let mod;
// The parent's IPC channel only carries the "ready" signal; it must not keep this process alive.
process.channel?.unref?.();
try {
  if (config.dom) {
    try { rtl = await setupDom(); }
    catch (err) { throw new Error(`The React test environment could not start: ${plainMessage(err)}`); }
  }
  // Load the packages the solution imports (express, react...) before the clock starts: the 8 s budget
  // is for the learner's code, not for reading node_modules from a busy disk. Errors surface on import below.
  for (const spec of Array.isArray(config.preload) ? config.preload : []) {
    try { await import(spec); } catch {}
  }
  process.send?.('bootforge:ready');
  // Keep the actual namespace: wrapping exports changes function/object identity.
  // Input diagnostics come from author-supplied case metadata instead.
  mod = await import(pathToFileURL(path.join(dir, 'solution.mjs')).href);
} catch (err) {
  results.push({ name: 'code loads without errors', pass: false, message: plainMessage(err) });
  finish();
  process.exit(0);
}
const AsyncFunction = (async () => {}).constructor;
for (const t of tests) {
  try {
    const fn = new AsyncFunction('mod', 'assert', 'rtl', 'http', t.code);
    await fn(mod, assert, rtl, httpHelper);
    results.push({ name: t.name, pass: true });
  } catch (err) {
    results.push({
      name: t.name, pass: false, message: plainMessage(err).slice(0, 2000),
      input: t.input !== undefined ? describe(t.input) : undefined,
      ...((err && typeof err === 'object' && 'expected' in err) ? { expected: describe(err.expected), actual: describe(err.actual), operator: err.operator } : {}),
    });
  } finally {
    if (rtl) { try { rtl.cleanup(); } catch {} }
    await httpHelper.closeAll();
  }
}
finish();
// jsdom, React's scheduler and sockets can hold the event loop open after the last test.
if (config.dom || httpHelper.used) process.exit(0);
