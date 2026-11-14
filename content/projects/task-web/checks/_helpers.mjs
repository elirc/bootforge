// Shared by the task-web checks. Not a check itself (checks are named NN-<step>.test.mjs).
// Each check file runs in its own Node process with a jsdom page, Testing Library and the learner's
// src/App.jsx and src/api.js compiled with esbuild (React stays outside the bundle, so the app and
// Testing Library share one React).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BASE, createFakeApi } from './_fake-api.mjs';

export { BASE, createFakeApi };

export const workspace = process.env.BOOTFORGE_WORKSPACE;
if (!workspace) throw new Error('BOOTFORGE_WORKSPACE is not set. Run the checks through the bf tool.');
export const inWorkspace = (...parts) => path.join(workspace, ...parts);

export const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const repo = path.resolve(projectDir, '..', '..', '..');
const require = createRequire(path.join(repo, 'package.json'));
export const bf = await import(pathToFileURL(path.join(repo, 'tools', 'bf.mjs')).href);

// Testing Library prints the whole page when a query fails; keep that readable in a terminal.
process.env.DEBUG_PRINT_LIMIT ??= '1200';

async function installDom() {
  const { ensureDomBundle } = await import(pathToFileURL(path.join(repo, 'server', 'dom-setup.mjs')).href);
  const bundle = await ensureDomBundle();
  process.env.BOOTFORGE_DOM_BUNDLE = bundle; // For step 9: the learner's harness loads the same bundle.
  const env = require(bundle);
  const { JSDOM } = env.jsdom();
  const { window } = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true });
  // AbortController and AbortSignal stay Node's: Node's fetch (used against the real task-api) needs them.
  const replace = new Set(['Event', 'EventTarget', 'CustomEvent', 'navigator']);
  for (const key of Object.getOwnPropertyNames(window)) {
    if (key.startsWith('_') || key === 'globalThis' || key === 'undefined') continue;
    if (key in globalThis && !replace.has(key)) continue;
    let value;
    try { value = window[key]; } catch { continue; }
    if (typeof value === 'function' && /^[a-z]/.test(key)) value = value.bind(window);
    try { Object.defineProperty(globalThis, key, { configurable: true, enumerable: false, writable: true, value }); } catch { /* read-only */ }
  }
  globalThis.window = window;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  // Printing a page node (in a failed assertion) walks the whole page and can take minutes.
  window.Node.prototype[Symbol.for('nodejs.util.inspect.custom')] = function inspectNode() {
    return this.nodeType === 1 ? `<${this.tagName.toLowerCase()}>` : `[${this.nodeName}]`;
  };
  // React 18 logs every state update that lands outside act(); that is noise here, not a learner error.
  const original = console.error;
  console.error = (...args) => { if (!/not wrapped in act|ReactDOMTestUtils\.act/.test(String(args[0]))) original(...args); };
  const { rtl, userEvent } = env.testingLibrary();
  return { rtl, userEvent: userEvent.default?.default ?? userEvent.default ?? userEvent };
}

const dom = await installDom();
export const { screen, within, waitFor, act } = dom.rtl;
export const React = require('react');

/** Compiles the learner's src/App.jsx and src/api.js. Throws an Error that names the file and line. */
async function compile() {
  for (const file of ['src/App.jsx', 'src/api.js']) assert.ok(fs.existsSync(inWorkspace(file)), `${file} does not exist in your project.`);
  const esbuild = require('esbuild');
  let built;
  try {
    built = await esbuild.build({
      stdin: { contents: `export * as app from ${JSON.stringify(inWorkspace('src', 'App.jsx'))};\nexport * as api from ${JSON.stringify(inWorkspace('src', 'api.js'))};`, resolveDir: workspace, sourcefile: 'check-entry.js', loader: 'js' },
      bundle: true, write: false, format: 'cjs', platform: 'browser', target: 'es2022',
      jsx: 'automatic', loader: { '.js': 'jsx', '.jsx': 'jsx' },
      external: ['react', 'react-dom', 'react/*', 'react-dom/*'], logLevel: 'silent',
    });
  } catch (error) {
    const first = error.errors?.[0];
    const where = first?.location ? `${path.relative(workspace, path.resolve(workspace, first.location.file)).replace(/\\/g, '/')}:${first.location.line}:${first.location.column + 1}: ` : '';
    throw new Error(`Your code does not compile. ${where}${first?.text ?? error.message}`);
  }
  const module = { exports: {} };
  try {
    new Function('require', 'module', 'exports', built.outputFiles[0].text)(require, module, module.exports);
  } catch (error) {
    throw new Error(`Your code throws while it loads: ${error.message}`);
  }
  return module.exports;
}

let source = null;
/** { App, createClient, ApiError } from the learner's code, with readable errors when one is missing. */
export async function load() {
  source ??= await compile();
  const { app, api } = source;
  assert.equal(typeof api.createClient, 'function', 'src/api.js must export a function named createClient.');
  assert.equal(typeof app.App, 'function', 'src/App.jsx must export a component named App: export function App({ client }) { ... }.');
  return { App: app.App, createClient: api.createClient, ApiError: api.ApiError };
}

let mounted = [];
/** Unmounts everything and resets the address bar. Registered with afterEach in every check file. */
export function cleanup() {
  dom.rtl.cleanup();
  mounted = [];
  window.history.replaceState(null, '', '/');
}

/**
 * Renders <App client={createClient({ baseUrl: BASE, fetch: fake.fetch })} />.
 * Returns { fake, client, user, unmount }. `url` sets the address bar first (for example '/?status=done').
 */
export async function mount({ fake = createFakeApi(), url, client } = {}) {
  const { App, createClient } = await load();
  if (url) window.history.replaceState(null, '', url);
  client ??= createClient({ baseUrl: BASE, fetch: fake.fetch });
  const user = dom.userEvent.setup({ delay: null });
  const view = dom.rtl.render(React.createElement(App, { client }));
  mounted.push(view);
  return { fake, client, user, unmount: view.unmount };
}

/**
 * Waits (up to `timeout` ms) until `check` stops throwing; the last assertion's message is the failure
 * (without Testing Library's dump of the page). The limit is generous because a busy machine is slow,
 * not wrong; a passing check returns as soon as the condition holds.
 */
export const until = (check, timeout = 10_000) => waitFor(check, { timeout, onTimeout: (error) => error });

/** The list named "Tasks" (a <ul aria-label="Tasks">). */
export function taskList() {
  const list = screen.queryByRole('list', { name: 'Tasks' });
  assert.ok(list, 'There is no list named "Tasks". Render the tasks as <ul aria-label="Tasks"> with one <li> per task.');
  return list;
}

/** The text of each row of the Tasks list. */
export const rowTexts = () => within(taskList()).queryAllByRole('listitem').map((item) => item.textContent.replace(/\s+/g, ' ').trim());

/** Waits until the Tasks list shows exactly these titles, in this order. */
export async function expectTitles(titles, message) {
  await until(() => {
    const rows = rowTexts();
    assert.equal(rows.length, titles.length, `${message ?? 'The Tasks list'} should have ${titles.length} rows (${titles.join(', ') || 'none'}), but it has ${rows.length}: ${rows.map((row) => `"${row}"`).join(', ') || 'none'}.`);
    titles.forEach((title, index) => assert.ok(rows[index].includes(title), `${message ?? 'The Tasks list'}: row ${index + 1} should show "${title}", but it shows "${rows[index]}".`));
  });
}

/** Waits until some role="alert" element contains `pattern`. */
export async function expectAlert(pattern, hint = '') {
  await until(() => {
    const alerts = screen.queryAllByRole('alert').map((element) => element.textContent.replace(/\s+/g, ' ').trim());
    assert.ok(alerts.some((text) => pattern.test(text)), `Expected an element with role="alert" that says ${pattern}${hint ? ` (${hint})` : ''}. Alerts on the page: ${alerts.map((text) => `"${text}"`).join(', ') || 'none'}.`);
  });
}

/** The <form> with this accessible name, such as <form aria-label="New task">. */
export function form(name) {
  const element = screen.queryByRole('form', { name });
  assert.ok(element, `There is no form named "${name}". Give the <form> aria-label="${name}".`);
  return element;
}

/** A field inside `container` by its label. */
export function field(container, label) {
  const element = within(container).queryByLabelText(label);
  assert.ok(element, `There is no field labelled "${label}"${container === document.body ? '' : ' in that form'}. Connect a <label htmlFor> to the input.`);
  return element;
}

/** A button by its accessible name (text or aria-label). */
export function button(name, container = document.body) {
  const element = within(container).queryByRole('button', { name });
  assert.ok(element, `There is no button named ${name instanceof RegExp ? name : `"${name}"`}.`);
  return element;
}

export const isDisabled = (element) => element.disabled || element.getAttribute('aria-disabled') === 'true';

/** Asserts that `input` is marked invalid and described by an element whose text matches `pattern`. */
export function expectFieldError(input, pattern, label) {
  assert.equal(input.getAttribute('aria-invalid'), 'true', `The ${label} field should have aria-invalid="true" while it has an error.`);
  const ids = (input.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
  const text = ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
  assert.ok(ids.length && text, `The ${label} field should point at its error message with aria-describedby="<id of the message>".`);
  assert.match(text, pattern, `The ${label} field's error message says "${text}".`);
}

/** Lets pending promises and React updates settle. */
export const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

/** Temporary files for this check process, outside any repository. */
export function scratch(prefix) {
  const made = bf.makeScratch(prefix);
  after(() => made.remove());
  return made.dir;
}
