import { codeEx, outputEx, spotEx, code } from '../_lib.mjs';

// Core items for "a module runs once" and "importing must not do the work" (c01, rv-reinforce-a row 5).

export const importEffectItems = [
  codeEx({
    slug: 'connect-on-first-use',
    tier: 'core',
    skills: ['modules'],
    title: 'Connect on first use, not on import',
    prompt: code`
      This module connects as soon as anything imports it, so every test file that only wants \`connectionCount\` opens a connection. Change it so that importing does no work:
      - export \`getDb()\`, which connects on its FIRST call and returns the same connection on every later call;
      - keep \`connect\` and \`connectionCount\` as they are;
      - remove the top-level \`db\` export.
    `,
    difficulty: 2,
    starter: code`
      let connections = 0;

      export function connect() {
        connections += 1;
        return { id: connections, query: (sql) => 'ran ' + sql + ' on connection ' + connections };
      }

      export function connectionCount() {
        return connections;
      }

      export const db = connect(); // runs on import!
    `,
    solution: code`
      let connections = 0;

      export function connect() {
        connections += 1;
        return { id: connections, query: (sql) => 'ran ' + sql + ' on connection ' + connections };
      }

      export function connectionCount() {
        return connections;
      }

      let db = null;

      export function getDb() {
        db ??= connect();
        return db;
      }
    `,
    tests: [
      { name: 'importing opened no connection', code: "assert.equal(typeof mod.getDb, 'function', 'export a function named getDb'); assert.equal(mod.connectionCount(), 0, 'the module connected while it was being imported');" },
      { name: 'the first call connects once and later calls share it', code: 'const a = mod.getDb(); const b = mod.getDb(); assert.strictEqual(a, b); assert.equal(mod.connectionCount(), 1); assert.equal(a.id, 1);' },
      { name: 'no top-level db export', code: "assert.equal('db' in mod, false, 'remove the db export that connects on import');" },
    ],
    hints: [
      'Move the `connect()` call out of the top level and into a function.',
      'Keep the connection in a module-level `let` that starts as `null`; `db ??= connect()` assigns only the first time.',
    ],
    explanation:
      'The grader imports your module before any test runs, so the first test sees exactly what importing did. With `getDb`, importing only defines functions; the first caller pays for the connection, and since the module is evaluated once, every importer that calls `getDb()` shares it. This is the lazy-singleton shape of database clients, config loaders and SDK clients.',
  }),
  outputEx({
    slug: 'output-import-twice',
    tier: 'core',
    skills: ['modules'],
    difficulty: 2,
    prompt: 'This script writes a tiny module next to itself and imports it three ways. Predict exactly what it prints.',
    code: code`
      import fs from 'node:fs';

      const file = new URL('./counter.mjs', import.meta.url);
      fs.writeFileSync(file, "console.log('evaluating'); export let hits = 0; export const hit = () => ++hits;");

      const a = await import('./counter.mjs');
      const b = await import('./counter.mjs');
      a.hit();
      console.log(a === b, b.hits);
      const c = await import('./counter.mjs?fresh');
      console.log(c.hits);
      fs.unlinkSync(file);
    `,
    hints: ['How many times can the same module URL be evaluated in one process?', 'Is `./counter.mjs?fresh` the same URL as `./counter.mjs`?'],
    explanation:
      'The first import evaluates the module and prints `evaluating`; the second import of the same URL gets the cached namespace, so `a === b`, and the hit made through `a` shows as `b.hits === 1` (a live binding). A different URL, even just a query string, is a different module, so it evaluates again with its own `hits` at 0. That cache is why module-level state is a singleton, and why top-level side effects run once per process.',
  }),
  spotEx({
    slug: 'spot-listen-on-import',
    skills: ['modules'],
    prompt: 'Two test files each import `app` from this module to send requests to it. The test run crashes with `EADDRINUSE: address already in use :::3000`. Click the line that causes it.',
    code: code`
      import express from 'express';
      import { router } from './routes.js';

      export const app = express();
      app.use(express.json());
      app.use('/api', router);
      app.listen(3000);
    `,
    bugLines: [7],
    hints: ['Which line does work that only the entry point should do?'],
    explanation:
      'Line 7 starts a server as a side effect of importing the module, so every importer tries to bind port 3000. Export the app (or a `createApp()` factory) and call `listen` only in the entry point, `server.js`; tests can then start it on port 0 or hand it to a test client.',
  }),
];
