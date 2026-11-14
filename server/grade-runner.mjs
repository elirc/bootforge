// Child-process test runner for server/grade-core.mjs. Usage: node grade-runner.mjs <gradeDir>
// The grade dir holds solution.mjs, tests.json and config.json; results go to results.json.
// Each test body runs as `async (mod, assert, rtl, http, suite) => { ... }`:
//   rtl    Testing Library (jsx/tsx exercises, and env: 'dom' exercises), see setupDom()
//   http   real loopback HTTP against an app, see createHttpHelper()
//   suite  runs the learner's own tests against an implementation (test-writing exercises), see createSuiteHelper()
//
// Isolation: learner code shares this process, so the grader keeps private copies of what it relies on
// (assert, fs.writeFileSync, JSON.stringify, process.send) taken before learner code loads, and the results
// file carries a nonce that only reaches this closure over IPC. This stops accidental or casual tampering
// (patching assert, writing results.json, exiting early), not a determined attacker in the same process.
import assertModule from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { inspect } from 'node:util';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

/** A frozen copy of node:assert/strict: learner code that patches the module cannot change the grader's checks. */
function frozenAssert(source) {
  const copy = function assert(...args) { return source(...args); };
  for (const key of Object.keys(source)) copy[key] = source[key];
  copy.strict = copy;
  return Object.freeze(copy);
}
const assert = frozenAssert(assertModule);
const writeFile = fs.writeFileSync;
const stringify = JSON.stringify;
const sendToParent = process.send ? process.send.bind(process) : null;

// Testing Library colours its messages for terminals; learners see them in a web page.
const plainMessage = (err) => String(err?.message ?? err).replace(/\x1b\[[0-9;]*m/g, '');
const dir = path.resolve(process.argv[2] ?? '.');
const tests = JSON.parse(fs.readFileSync(path.join(dir, 'tests.json'), 'utf8'));
const configFile = path.join(dir, 'config.json');
const config = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : {};
const results = [];
let nonce = null;
const describe = (value) => inspect(value, { depth: 5, maxArrayLength: 30, maxStringLength: 1500, customInspect: false, breakLength: 80 }).slice(0, 4000);
const finish = () => writeFile(path.join(dir, 'results.json'), stringify({ nonce, results }));
// Captured before the DOM replaces AbortSignal with jsdom's (Node's http needs its own).
const NodeAbortSignal = globalThis.AbortSignal;
const plainDom = config.env === 'dom';
/** Listeners learner code adds to window/document; removed after each test so tests stay independent. */
const trackedListeners = [];

/** Wrap addEventListener on window and document so cleanupDom() can remove what learner code attached. */
function trackListeners(window) {
  for (const target of [window, window.document]) {
    const original = target.addEventListener;
    const wrapped = function addEventListener(type, listener, options) {
      trackedListeners.push([target, type, listener, options]);
      return original.call(target, type, listener, options);
    };
    Object.defineProperty(target, 'addEventListener', { configurable: true, writable: true, value: wrapped });
  }
  globalThis.addEventListener = window.addEventListener;
}

/** Plain-DOM exercises: a fresh fixture and no leftover window/document listeners before each test. */
function resetDom() {
  for (const [target, type, listener, options] of trackedListeners.splice(0)) {
    try { target.removeEventListener(type, listener, options); } catch {}
  }
  document.head.innerHTML = '';
  document.body.innerHTML = typeof config.html === 'string' ? config.html : '';
}

/** Install a jsdom window as the global environment, then load React and Testing Library (or plain DOM Testing Library). */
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
  if (plainDom) {
    // Import only now: Testing Library binds `screen` to document.body at import time.
    const loaded = env?.testingDom ? env.testingDom() : null;
    const lib = loaded ? loaded.dom : await import('@testing-library/dom');
    const ue = loaded ? loaded.userEvent : await import('@testing-library/user-event');
    const userEvent = ue.default?.default ?? ue.default ?? ue;
    // user-event prepares the document once (its own listeners); do that before tracking learner listeners.
    try { userEvent.setup(); } catch {}
    trackListeners(window);
    const helpers = { screen: lib.screen, within: lib.within, waitFor: lib.waitFor, fireEvent: lib.fireEvent, userEvent, prettyDOM: lib.prettyDOM };
    // Tests (and learners reading them) can write getByRole(...) etc. directly: queries bound to document.body.
    const queries = {};
    for (const key of Object.keys(lib.screen)) if (/^(?:get|getAll|query|queryAll|find|findAll)By/.test(key)) queries[key] = lib.screen[key];
    Object.assign(globalThis, helpers, queries);
    return { ...helpers, ...queries, cleanup: resetDom };
  }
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

/**
 * Test-writing exercises (config.suite): the learner's file is a test suite that imports `./<subject>`.
 * `suite.run(source)` writes that implementation next to a fresh copy of the learner's tests, imports them,
 * and runs every registered `test()`/`it()` (from the node:test shim, see SUITE_SHIM in grade-core.mjs).
 * Top-level assertions count too: a suite whose import throws has failed.
 * @returns {Promise<{ tests: { name: string, pass: boolean, message?: string }[], failed: object[], passed: object[] }>}
 */
function createSuiteHelper() {
  let runs = 0;
  const subject = config.suite?.subject ?? 'subject.js';
  const perTestMs = config.suite?.perTestMs ?? 2000;
  const withTimeout = (promise, name) => {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`test "${name}" did not finish within ${perTestMs} ms (a missing await, or a promise that never settles?)`)), perTestMs); }),
    ]).finally(() => clearTimeout(timer));
  };
  async function run(source) {
    const vdir = path.join(dir, `suite-${++runs}`);
    fs.mkdirSync(vdir, { recursive: true });
    for (const [name, text] of Object.entries(config.suite?.files ?? {})) writeFile(path.join(vdir, name), String(text));
    writeFile(path.join(vdir, subject), String(source));
    fs.copyFileSync(path.join(dir, 'bootforge-test.mjs'), path.join(vdir, 'bootforge-test.mjs'));
    fs.copyFileSync(path.join(dir, 'solution.mjs'), path.join(vdir, 'tests.mjs'));
    const registry = { tests: [], before: [] };
    globalThis.__bootforgeSuite = registry;
    const out = [];
    try {
      await withTimeout(import(pathToFileURL(path.join(vdir, 'tests.mjs')).href), 'top level');
    } catch (err) {
      out.push({ name: '(top level)', pass: false, message: plainMessage(err).slice(0, 600) });
    }
    if (!out.length) {
      try { for (const fn of registry.before) await withTimeout(Promise.resolve().then(fn), 'before'); }
      catch (err) { out.push({ name: '(before hook)', pass: false, message: plainMessage(err).slice(0, 600) }); }
    }
    if (!out.length) {
      for (const t of registry.tests) {
        if (t.skip) continue;
        try {
          for (const hook of t.beforeEach) await withTimeout(Promise.resolve().then(hook), t.name);
          await withTimeout(Promise.resolve().then(() => t.fn({ name: t.name, diagnostic() {}, skip() {}, todo() {} })), t.name);
          for (const hook of t.afterEach) await withTimeout(Promise.resolve().then(hook), t.name);
          out.push({ name: t.name, pass: true });
        } catch (err) {
          out.push({ name: t.name, pass: false, message: plainMessage(err).slice(0, 600) });
        }
      }
      if (!registry.tests.length) out.push({ name: '(top level)', pass: true });
    }
    return { tests: out, failed: out.filter((r) => !r.pass), passed: out.filter((r) => r.pass) };
  }
  const list = (rows) => rows.slice(0, 4).map((r) => `"${r.name}"${r.message ? `: ${r.message.split('\n')[0].slice(0, 160)}` : ''}`).join('; ');
  return {
    run,
    /** The suite must pass against a correct implementation. */
    expectPass(report, label = 'the correct implementation') {
      if (report.failed.length) throw new assert.AssertionError({ message: `Your tests fail against ${label}, so they would block correct code. Failing: ${list(report.failed)}` });
    },
    /** The suite must fail (any failing test, or a throwing top level) against a buggy implementation. */
    expectFail(report, bug) {
      if (!report.failed.length) throw new assert.AssertionError({ message: `Every test passed against the buggy version (${bug}), so this bug would ship. Add a test whose input exposes it.` });
    },
  };
}

const httpHelper = createHttpHelper();
const suiteHelper = config.suite ? createSuiteHelper() : undefined;
let rtl;
let mod;
// The parent's IPC channel only carries the "ready" signal and the nonce; it must not keep this process alive.
process.channel?.unref?.();
try {
  if (config.dom) {
    try { rtl = await setupDom(); }
    catch (err) { throw new Error(`The ${plainDom ? 'DOM' : 'React'} test environment could not start: ${plainMessage(err)}`); }
  }
  // Load the packages the solution imports (express, react...) before the clock starts: the 8 s budget
  // is for the learner's code, not for reading node_modules from a busy disk. Errors surface on import below.
  for (const spec of Array.isArray(config.preload) ? config.preload : []) {
    try { await import(spec); } catch {}
  }
  if (sendToParent) {
    // The parent answers "ready" with this run's nonce; learner code (imported next) never sees it.
    process.channel?.ref?.();
    const got = new Promise((resolve) => {
      const onMessage = (msg) => { if (msg && msg.type === 'bootforge:nonce') { process.off('message', onMessage); resolve(String(msg.value)); } };
      process.on('message', onMessage);
    });
    sendToParent('bootforge:ready');
    nonce = await got;
    process.channel?.unref?.();
  }
} catch (err) {
  results.push({ name: 'code loads without errors', pass: false, message: plainMessage(err) });
  finish();
  process.exit(0);
}
const AsyncFunction = (async () => {}).constructor;

/** Import one solution file and run every test against it. */
async function gradeFile(file) {
  const out = [];
  const solutionUrl = pathToFileURL(path.join(dir, file)).href;
  try {
    if (plainDom) resetDom();
    // Keep the actual namespace: wrapping exports changes function/object identity.
    // Input diagnostics come from author-supplied case metadata instead.
    // A test-writing exercise's file imports a subject that only exists per run (suite.run), so it is not loaded here.
    mod = config.suite ? undefined : await import(solutionUrl);
  } catch (err) {
    return [{ name: 'code loads without errors', pass: false, message: plainMessage(err) }];
  }
  for (const [index, t] of tests.entries()) {
    try {
      // Plain-DOM scripts may wire up the page at import time: each test gets a fresh fixture and a fresh module.
      if (plainDom && index > 0) { resetDom(); mod = await import(`${solutionUrl}?test=${index}`); }
      const fn = new AsyncFunction('mod', 'assert', 'rtl', 'http', 'suite', t.code);
      await fn(mod, assert, rtl, httpHelper, suiteHelper);
      out.push({ name: t.name, pass: true });
    } catch (err) {
      out.push({
        name: t.name, pass: false, message: plainMessage(err).slice(0, 2000),
        input: t.input !== undefined ? describe(t.input) : undefined,
        ...((err && typeof err === 'object' && 'expected' in err) ? { expected: describe(err.expected), actual: describe(err.actual), operator: err.operator } : {}),
      });
    } finally {
      if (rtl) { try { rtl.cleanup(); } catch {} }
      await httpHelper.closeAll();
    }
  }
  return out;
}

if (Number.isInteger(config.batch) && config.batch > 0) {
  // Mutation testing (tools/mutate.mjs): solution-0.mjs ... solution-<n-1>.mjs share one process.
  const batch = [];
  for (let i = 0; i < config.batch; i++) {
    batch.push(await gradeFile(`solution-${i}.mjs`));
    // Written after every file, so a timeout still reports the files graded so far.
    writeFile(path.join(dir, 'results.json'), stringify({ nonce, batch }));
  }
} else {
  results.push(...(await gradeFile('solution.mjs')));
  finish();
}
// jsdom, React's scheduler and sockets can hold the event loop open after the last test.
// A learner's suite may leave timers behind too.
if (config.dom || httpHelper.used || config.suite || config.batch) process.exit(0);
