import { lesson, codeEx, fnEx, quiz, outputEx, code } from '../_lib.mjs';

// Warmup bridge: re-tests the async, module and error-handling skills Node.js Core builds on.

/** Each warm-up item retrieves an idea owned by an earlier course (key ideas, wave 15). Tiers stay derived. */
const RETRIEVES = {
  'quiz-named-import': 'errors-modules/modules-and-data/small-public-api',
  'quiz-side-effect-module': 'errors-modules/modules-and-data/no-side-effects-on-import',
  'output-microtask-order': 'async-js/foundations/event-loop-order',
  'output-await-throws': 'async-js/foundations/await-inside-try',
  'parse-port-or-throw': 'errors-modules/errors/guard-the-boundary',
  'load-all-settled': 'async-js/patterns/pick-the-combinator',
  'first-ok': 'async-js/foundations/await-inside-try',
};
const withRetrieves = (l) => {
  for (const ex of l.exercises) if (RETRIEVES[ex.id]) ex.retrieves = RETRIEVES[ex.id];
  return l;
};

export default withRetrieves(lesson(
  'warmup-bridge',
  'Warmup: what this course builds on',
  `
## What you should already have

Node.js Core is about the runtime and the tools around it: process arguments and env, buffers, events, npm and tests, files, streams, a server on \`node:http\` and graceful shutdown. It assumes three skills from the earlier JavaScript courses:

1. **Async control flow** (Async JavaScript). You know that \`await\` pauses only the current async function, that promise callbacks run as *microtasks* after the current synchronous code, and when to use sequential \`await\` or \`Promise.all\`.
2. **Modules** (Errors, Modules & Defensive Code). You can export named functions, import them with \`import { x } from '...'\`, and keep a module free of side effects so it can be imported in a test.
3. **Error handling** (Errors, Modules & Defensive Code). You throw \`Error\` objects with useful messages, catch them at a boundary, and remember that a rejected promise you \`await\` throws *at the await*.

### Worked example

\`\`\`js
export async function loadAll(ids, fetchOne) {
  const results = [];
  for (const id of ids) {
    try {
      results.push({ id, ok: true, value: await fetchOne(id) });
    } catch (err) {
      results.push({ id, ok: false, error: err.message });
    }
  }
  return results;
}
\`\`\`

Line by line: \`export\` makes the function importable, and \`fetchOne\` is *injected*, so a test can pass a fake instead of doing real I/O. The \`for...of\` loop with \`await\` runs the fetches one after another. Because the \`await\` sits inside the \`try\`, a rejection becomes a caught exception and one bad id cannot abort the whole batch. Each id gets a result object, so the caller sees every outcome.

### Common mistakes

- **Forgetting \`await\` inside \`try\`.** \`try { return fetchOne(id) }\` returns the promise before it settles, so the \`catch\` never sees the rejection.
- **Using \`forEach\` with an async callback.** \`forEach\` ignores the promises it gets back, so nothing waits for them.
- **Throwing strings.** \`throw 'bad'\` has no \`.message\` and no stack. Always throw \`new Error('bad')\`.

These exercises re-test those habits before the runtime lessons start.
`,
  [
    quiz({
      slug: 'quiz-named-import',
      prompt: 'A module contains `export function parsePort(s) { ... }` and nothing else. Which import works?',
      options: [
        "`import parsePort from './config.js'`",
        "`import { parsePort } from './config.js'`",
        "`const parsePort = require('./config.js').default`",
        "`import * as parsePort from './config.js'` and then call `parsePort(s)`",
      ],
      answer: 1,
      skills: ['modules'],
      hints: ['There is no `export default` in that module.'],
      explanation:
        'A named export is imported by name inside braces. A default import would be `undefined` because the module has no default export. A namespace import gives an object, so you would have to call `parsePort.parsePort(s)`. Named exports also make it obvious in the importing file exactly which functions it uses.',
    }),
    quiz({
      slug: 'quiz-side-effect-module',
      prompt: 'Why do Node.js Core exercises take `env` or `argv` as parameters instead of reading `process.env` at the top of the module?',
      options: [
        "`process.env` is undefined inside ES modules",
        "A top-level read runs once at import and ties the module to global state",
        "Reading a property at the top level is slower than passing it",
        "Node forbids reading `process` outside a function body",
      ],
      answer: 1,
      skills: ['modules'],
      hints: ['Think about what happens when a test imports the module twice with different settings in mind.'],
      explanation:
        'Module top-level code runs once, on first import. A value read there is frozen for the whole process, and every test has to change global state to influence it. Passing `env` in keeps the module pure: the real entry point passes `process.env`, and tests pass a small object.',
    }),
    outputEx({
      slug: 'output-microtask-order',
      code: code`
        console.log('start');
        setTimeout(() => console.log('timeout'), 0);
        Promise.resolve().then(() => console.log('then'));
        (async () => {
          console.log('async body');
          await null;
          console.log('after await');
        })();
        console.log('end');
      `,
      skills: ['async-control-flow'],
      hints: ['Synchronous code runs to completion first, including the start of the async function.', 'Microtasks (promise callbacks, code after `await`) run before timer callbacks.'],
      explanation:
        'The synchronous pass prints "start", then "async body" (an async function runs synchronously up to its first `await`), then "end". Next the microtask queue drains in the order jobs were queued: "then", then "after await". The `setTimeout` callback is a macrotask, so "timeout" prints last even with a 0 ms delay.',
    }),
    outputEx({
      slug: 'output-await-throws',
      difficulty: 2,
      code: code`
        async function load(id) {
          if (id < 0) throw new Error('bad id ' + id);
          return 'item' + id;
        }
        async function main() {
          for (const id of [1, -2, 3]) {
            try {
              console.log(await load(id));
            } catch (err) {
              console.log('caught:', err.message);
            } finally {
              console.log('done', id);
            }
          }
        }
        main();
      `,
      skills: ['error-handling', 'async-control-flow'],
      hints: ['A throw inside an async function becomes a rejected promise, and awaiting it throws at the `await`.', '`finally` runs on both paths.'],
      explanation:
        'For id 1 the await produces "item1", then `finally` prints "done 1". For -2 the async function rejects, so the `await` throws inside the `try`, the catch prints "caught: bad id -2", and `finally` still prints "done -2". The loop continues to 3 because the error was handled inside the loop body.',
    }),
    fnEx({
      slug: 'parse-port-or-throw',
      title: 'parsePortOrThrow',
      prompt:
        'Export `parsePortOrThrow(text)` that returns the port as a number when `text` is a string of digits only, with a value from 1 to 65535. Otherwise throw an `Error` whose message is `invalid port: <text>`. The tests call a wrapper that reports either `{ port }` or `{ error: message }`.',
      fn: 'tryParse',
      difficulty: 2,
      cases: [
        { args: ['8080'], expect: { port: 8080 } },
        { args: ['1'], expect: { port: 1 } },
        { args: ['0'], expect: { error: 'invalid port: 0' } },
        { args: ['70000'], expect: { error: 'invalid port: 70000' } },
        { args: ['80a'], expect: { error: 'invalid port: 80a' } },
        { args: [''], expect: { error: 'invalid port: ' } },
        { args: ['65535'], expect: { port: 65535 } },
        { args: ['65536'], expect: { error: 'invalid port: 65536' } },
      ],
      starter:
        "export function parsePortOrThrow(text) {\n  // your code here\n}\n\n// Test helper (leave as-is): reports the result or the error message.\nexport function tryParse(text) {\n  try {\n    return { port: parsePortOrThrow(text) };\n  } catch (err) {\n    return { error: err.message };\n  }\n}\n",
      solution:
        "export function parsePortOrThrow(text) {\n  const n = Number(text);\n  if (!/^\\d+$/.test(text) || n < 1 || n > 65535) throw new Error('invalid port: ' + text);\n  return n;\n}\n\nexport function tryParse(text) {\n  try {\n    return { port: parsePortOrThrow(text) };\n  } catch (err) {\n    return { error: err.message };\n  }\n}",
      skills: ['error-handling', 'crud-validation'],
      hints: ['Check the format with a regular expression before trusting `Number()`.', "`Number('')` is 0 and `parseInt('80a')` is 80, so neither alone is a validator."],
      explanation:
        'The function either returns a valid number or throws an `Error` with a message the caller can show. The digits-only regex rejects `"80a"` and `""`, which `parseInt` and `Number` would quietly turn into numbers. The range check rejects 0 and 70000. The provided `tryParse` is the catch-at-the-boundary pattern you will use around config loading.',
    }),
    codeEx({
      slug: 'load-all-settled',
      title: 'loadAll with per-item errors',
      difficulty: 2,
      prompt:
        'Export `async function loadAll(ids, fetchOne)` that awaits `fetchOne(id)` for each id **in order, one at a time**, and returns an array of `{ id, ok: true, value }` or `{ id, ok: false, error: <message> }`. One failing id must not stop the others.',
      starter: 'export async function loadAll(ids, fetchOne) {\n  // your code here\n}\n',
      solution:
        'export async function loadAll(ids, fetchOne) {\n  const results = [];\n  for (const id of ids) {\n    try {\n      results.push({ id, ok: true, value: await fetchOne(id) });\n    } catch (err) {\n      results.push({ id, ok: false, error: err.message });\n    }\n  }\n  return results;\n}',
      tests: [
        {
          name: 'collects successes and failures in order',
          code: `
            assert.equal(typeof mod.loadAll, 'function', 'export an async function named loadAll');
            const fake = async (id) => { if (id === 2) throw new Error('missing 2'); return 'v' + id; };
            const got = await mod.loadAll([1, 2, 3], fake);
            assert.deepStrictEqual(got, [
              { id: 1, ok: true, value: 'v1' },
              { id: 2, ok: false, error: 'missing 2' },
              { id: 3, ok: true, value: 'v3' },
            ]);
          `,
        },
        {
          name: 'runs one fetch at a time',
          code: `
            assert.equal(typeof mod.loadAll, 'function', 'export an async function named loadAll');
            let active = 0, peak = 0;
            const fake = async (id) => { active++; peak = Math.max(peak, active); await null; await null; active--; return id * 10; };
            const got = await mod.loadAll([1, 2, 3, 4], fake);
            assert.deepStrictEqual(got.map((r) => r.value), [10, 20, 30, 40]);
            assert.equal(peak, 1, 'fetches must not overlap: await each one before starting the next');
          `,
        },
        {
          name: 'empty input gives an empty array',
          code: `
            assert.equal(typeof mod.loadAll, 'function', 'export an async function named loadAll');
            assert.deepStrictEqual(await mod.loadAll([], async () => 1), []);
          `,
        },
      ],
      skills: ['async-control-flow', 'error-handling'],
      hints: ['Use `for...of` with `await`, not `forEach`.', 'Put the `await` inside a `try` so a rejection becomes a catchable exception.'],
      explanation:
        'A `for...of` loop with `await` is the simplest sequential pattern, and the second test checks that no two fetches overlap. The `try` has to wrap the `await` itself, because that is where a rejection is thrown. Turning each outcome into a result object keeps one failure from aborting the batch, which is the same idea as `Promise.allSettled` done one at a time.',
    }),
    fnEx({
      slug: 'first-ok',
      title: 'firstOk',
      prompt:
        'Export `async function firstOk(values)` where `values` is an array of numbers. Treat each number as an attempt: negative numbers fail, others succeed. Try them in order (use the provided `attempt` helper and `await` it) and return the FIRST successful result. If every attempt fails, throw an `Error` with message `all failed` — the test wrapper reports it as `{ error }`.',
      fn: 'report',
      difficulty: 2,
      cases: [
        { args: [[-1, 4, 5]], expect: { value: 8 }, await: true },
        { args: [[3]], expect: { value: 6 }, await: true },
        { args: [[-1, -2]], expect: { error: 'all failed' }, await: true },
        { args: [[]], expect: { error: 'all failed' }, await: true },
        { args: [[0, 5]], expect: { value: 0 }, await: true },
      ],
      starter:
        "// Provided: resolves to n * 2, or rejects for negative n.\nexport async function attempt(n) {\n  if (n < 0) throw new Error('negative ' + n);\n  return n * 2;\n}\n\nexport async function firstOk(values) {\n  // your code here\n}\n\n// Test helper (leave as-is)\nexport async function report(values) {\n  try {\n    return { value: await firstOk(values) };\n  } catch (err) {\n    return { error: err.message };\n  }\n}\n",
      solution:
        "export async function attempt(n) {\n  if (n < 0) throw new Error('negative ' + n);\n  return n * 2;\n}\n\nexport async function firstOk(values) {\n  for (const v of values) {\n    try {\n      return await attempt(v);\n    } catch {\n      // try the next value\n    }\n  }\n  throw new Error('all failed');\n}\n\nexport async function report(values) {\n  try {\n    return { value: await firstOk(values) };\n  } catch (err) {\n    return { error: err.message };\n  }\n}",
      skills: ['async-control-flow', 'error-handling'],
      hints: ['Loop with `for...of` and wrap each attempt in `try/catch`.', 'Write `return await attempt(v)` inside the `try`. Without `await`, a rejection escapes the catch.'],
      explanation:
        '`return await` inside the `try` is the important detail: it waits for the promise to settle while the `catch` can still see it, so a rejection moves on to the next value. Without `await` the function would return the rejected promise and stop at the first failure. The final `throw` runs only after every attempt failed, including the empty-array case.',
    }),
  ]
));
