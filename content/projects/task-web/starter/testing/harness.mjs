// Test harness for task-web: a browser-like page (jsdom), Testing Library, and your components,
// compiled from src/ on the fly (JSX included). You do not need to change this file.
//
//   import { test, afterEach } from 'node:test';
//   import { setup } from '../testing/harness.mjs';
//   const { renderApp, createClient, screen, userEvent, waitFor, cleanup } = await setup();
//   afterEach(cleanup);
//
//   test('shows the tasks', async () => {
//     const client = createClient({ baseUrl: 'http://api.test', fetch: myFakeFetch });
//     renderApp(client);
//     await screen.findByText('Write report');
//   });
//
// Test files are plain JavaScript (test/*.test.mjs), so they build elements with React.createElement
// (exported as `h`) instead of JSX; renderApp(client) covers the usual case.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const require = createRequire(import.meta.url);

/** BootForge prebuilds jsdom + Testing Library into one file, which loads much faster than node_modules. */
async function domBundle() {
  if (process.env.BOOTFORGE_DOM_BUNDLE) return process.env.BOOTFORGE_DOM_BUNDLE;
  try {
    const { repo } = JSON.parse(fs.readFileSync(path.join(root, '.bootforge.json'), 'utf8'));
    const { ensureDomBundle } = await import(pathToFileURL(path.join(repo, 'server', 'dom-setup.mjs')).href);
    return await ensureDomBundle();
  } catch {
    return null; // Not a BootForge workspace: load the packages directly (slower, same result).
  }
}

async function installDom() {
  const bundle = await domBundle();
  const env = bundle ? require(bundle) : null;
  const { JSDOM } = env ? env.jsdom() : require('jsdom');
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true });
  const { window } = dom;
  // Node has its own versions of these; React and Testing Library need the page's. AbortController and
  // AbortSignal stay Node's, because Node's fetch only accepts its own signals.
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
  // A failed assert.equal(element, ...) prints its values. Printing a page node walks the whole page
  // and can take minutes, so nodes print as their tag instead.
  window.Node.prototype[Symbol.for('nodejs.util.inspect.custom')] = function inspectNode() {
    return this.nodeType === 1 ? `<${this.tagName.toLowerCase()}>` : `[${this.nodeName}]`;
  };
  // Loaded only now: Testing Library binds `screen` to document.body when it loads.
  const loaded = env ? env.testingLibrary() : { rtl: require('@testing-library/react'), userEvent: require('@testing-library/user-event') };
  const userEvent = loaded.userEvent.default?.default ?? loaded.userEvent.default ?? loaded.userEvent;
  // findBy... and waitFor give up after 5 s instead of 1 s: a busy machine is slow, not wrong.
  loaded.rtl.configure({ asyncUtilTimeout: 5000 });
  return { rtl: loaded.rtl, userEvent };
}

/** Compiles src/App.jsx and src/api.js (and what they import) into one module, with React left outside. */
async function loadSource() {
  const esbuild = require('esbuild');
  const entry = ['App.jsx', 'api.js'].map((file) => `export * from ${JSON.stringify(path.join(root, 'src', file))};`).join('\n');
  const built = await esbuild.build({
    stdin: { contents: entry, resolveDir: root, sourcefile: 'harness-entry.js', loader: 'js' },
    bundle: true, write: false, format: 'cjs', platform: 'browser', target: 'es2022',
    jsx: 'automatic', loader: { '.js': 'jsx', '.jsx': 'jsx' },
    external: ['react', 'react-dom', 'react/*', 'react-dom/*'], logLevel: 'silent',
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', built.outputFiles[0].text)(require, module, module.exports);
  return module.exports;
}

let ready = null;

/** Sets everything up once per test file and returns the tools. */
export function setup() {
  ready ??= (async () => {
    const { rtl, userEvent } = await installDom();
    const React = require('react');
    const source = await loadSource();
    const cleanup = () => {
      rtl.cleanup();
      window.history.replaceState(null, '', '/');
    };
    return {
      ...source, // App, createClient, ApiError
      React, h: React.createElement,
      render: rtl.render, screen: rtl.screen, within: rtl.within, waitFor: rtl.waitFor, act: rtl.act,
      userEvent, cleanup,
      /** render(<App client={client} />), and a userEvent instance for this test. */
      renderApp(client) {
        // delay: null types without a timer per key, which keeps big suites fast.
        const user = userEvent.setup({ delay: null });
        return { user, ...rtl.render(React.createElement(source.App, { client })) };
      },
    };
  })();
  return ready;
}
