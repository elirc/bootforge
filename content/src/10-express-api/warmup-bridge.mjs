import { lesson, codeEx, fnEx, quiz, outputEx, code, retrieve } from '../_lib.mjs';

// Every item here retrieves an idea an earlier course owns (the owner rule): closures and factories from
// Functions Deep Dive, await-inside-try from Async JavaScript, status by scenario from HTTP & REST.
const CLOSURES = 'functions-deep/higher-order/closure-per-instance-state';
const FACTORIES = 'functions-deep/higher-order/factories-for-config';
const AWAIT_TRY = 'async-js/foundations/await-inside-try';
const STATUS = 'http-rest/http/status-by-scenario';

export default lesson(
  'warmup-bridge',
  'Warmup: what this course builds on',
  `
## The four ideas Express is made of

This course treats Express as plain functions you can call in a test. That only works if four earlier skills are solid, so this short lesson re-tests them before the first handler appears.

1. **Closures** (Functions Deep Dive). Every handler factory, such as \`makeGetUser(users)\`, returns a function that *remembers* the store it was given. If you can't predict what a closure captures, factories will look like magic.
2. **Higher-order functions** (Functions Deep Dive). Middleware is a function that receives \`next\`, a function. An error wrapper takes a handler and returns a new handler. Both are "functions in, functions out".
3. **Async error handling** (Async JavaScript, Errors & Modules). A rejected promise is not caught by a \`try\` block unless you \`await\` it *inside* that block. Error-handling middleware depends on that rule.
4. **HTTP status semantics** (HTTP & REST). 201 vs 200, 400 vs 404, 401 vs 403, and when a 204 has no body. Handlers pick these numbers on every line.

### Worked example: a factory that remembers

\`\`\`js
function makeCounter(start) {
  let n = start;                 // captured: one n per call to makeCounter
  return () => { n += 1; return n; };
}
const a = makeCounter(10);
const b = makeCounter(0);
a(); a();                        // a's n: 11, then 12
console.log(a(), b());           // 13 1
\`\`\`

Line 2 creates a fresh \`n\` *each time* \`makeCounter\` runs. Line 3 returns an arrow function that closes over that \`n\`. So \`a\` and \`b\` each keep their own counter. An Express handler factory works the same way: each call to \`makeGetUser(users)\` gets its own \`users\`.

### Common mistakes

- Wrapping \`promise.then(...)\` in \`try/catch\` without \`await\`. The rejection happens later, after the \`try\` block has already exited.
- Returning 200 for everything and putting \`{ error }\` in the body. Clients and monitoring read the **status** first.
- Calling the factory inside the handler on every request, which recreates the "remembered" state each time.
`,
  [
    retrieve(CLOSURES, outputEx({
      slug: 'output-counter-factory',
      title: 'Two counters, two closures',
      code: code`
        function makeCounter(start) {
          let n = start;
          return () => { n += 1; return n; };
        }
        const a = makeCounter(10);
        const b = makeCounter(0);
        a();
        console.log(a(), b(), a());
      `,
      skills: ['closures'],
      hints: ['Each call to makeCounter creates its own n.', 'a has been called once before the log line.'],
      explanation:
        '`a` and `b` each close over a separate `n`. `a` was bumped to 11 before the log, so the log line calls `a()` → 12, `b()` → 1, and `a()` → 13. Handler factories rely on the same thing: one captured store per factory call.',
    })),
    retrieve(FACTORIES, outputEx({
      slug: 'output-map-factory',
      title: 'Functions returning functions',
      code: code`
        const makeAdder = (k) => (x) => x + k;
        const add10 = makeAdder(10);
        console.log([1, 2, 3].map(add10).join(','));
        console.log(typeof makeAdder(1), makeAdder(1)(1));
      `,
      skills: ['higher-order-functions', 'closures'],
      hints: ['makeAdder(10) is itself a function waiting for x.'],
      explanation:
        '`makeAdder(10)` returns `x => x + 10`, which `map` calls once per element: `11,12,13`. `makeAdder(1)` is a function (`typeof` → `function`), and calling it with 1 gives 2. Middleware factories such as `requireRole(\'admin\')` have exactly this two-step shape.',
    })),
    retrieve(CLOSURES, codeEx({
      slug: 'once-wrapper',
      tier: 'core',
      title: 'once(fn)',
      prompt: code`
        Export \`once(fn)\`, a higher-order function. It returns a wrapper that calls \`fn\` (with the same arguments) the FIRST time it is invoked and returns fn's result. Every later call returns that same first result without calling \`fn\` again.

        This is the guard behind "a middleware must call next() at most once".
      `,
      difficulty: 2,
      starter: 'export function once(fn) {\n  // your code here\n}\n',
      solution: code`
        export function once(fn) {
          let called = false;
          let result;
          return (...args) => {
            if (!called) {
              called = true;
              result = fn(...args);
            }
            return result;
          };
        }
      `,
      tests: [
        {
          name: 'calls fn once and caches the result',
          code: `assert.equal(typeof mod.once, 'function', 'export a function named once'); let calls = 0; const f = mod.once((a, b) => { calls++; return a + b; }); assert.equal(f(2, 3), 5); assert.equal(f(10, 10), 5); assert.equal(calls, 1);`,
        },
        {
          name: 'separate wrappers have separate state',
          code: `let calls = 0; const g = () => ++calls; const w1 = mod.once(g); const w2 = mod.once(g); assert.equal(w1(), 1); assert.equal(w2(), 2); assert.equal(w1(), 1); assert.equal(calls, 2);`,
        },
        {
          name: 'a falsy first result is still cached',
          code: `let calls = 0; const f = mod.once(() => { calls++; return 0; }); assert.equal(f(), 0); assert.equal(f(), 0); assert.equal(calls, 1);`,
        },
      ],
      skills: ['higher-order-functions', 'closures'],
      hints: ['Keep a `called` flag and a `result` in the closure.', 'Do not test `result` for truthiness. A first result of 0 must stay cached.'],
      explanation:
        'The wrapper closes over two private variables: whether `fn` already ran, and what it returned. A separate boolean (not `if (!result)`) is what makes falsy results like `0` cache correctly. Each `once(...)` call gets fresh state, the same way each middleware factory call does.',
    })),
    retrieve(AWAIT_TRY, outputEx({
      slug: 'output-await-in-try',
      title: 'Which catch fires?',
      difficulty: 2,
      code: code`
        const fail = async () => { throw new Error('boom'); };

        async function noAwait() {
          try { return fail(); } catch { return 'caught-1'; }
        }
        async function withAwait() {
          try { return await fail(); } catch { return 'caught-2'; }
        }

        noAwait().then((v) => console.log('A', v), (e) => console.log('A rejected', e.message))
          .then(() => withAwait())
          .then((v) => console.log('B', v));
      `,
      skills: ['async-control-flow', 'error-handling'],
      hints: ['`return fail()` hands back the rejected promise without waiting for it inside the try.'],
      explanation:
        'In `noAwait`, `return fail()` passes the rejected promise out of the function, so the rejection settles after the `try` block is gone. The caller sees `A rejected boom`. In `withAwait`, `await` makes the rejection throw *inside* the `try`, so `catch` returns `caught-2`. An async error wrapper for handlers has to `await` the handler for the same reason.',
    })),
    retrieve(AWAIT_TRY, codeEx({
      slug: 'safe-call',
      title: 'Turn rejections into results',
      prompt: code`
        Export \`async function safeCall(fn, ...args)\`. It awaits \`fn(...args)\`:
        - resolves → \`{ ok: true, value }\`
        - throws or rejects → \`{ ok: false, error: <the error's message> }\`

        \`fn\` may be sync or async. A synchronous throw must also become \`{ ok: false, ... }\`, not a rejection of safeCall itself.
      `,
      difficulty: 2,
      starter: 'export async function safeCall(fn, ...args) {\n  // your code here\n}\n',
      solution: code`
        export async function safeCall(fn, ...args) {
          try {
            const value = await fn(...args);
            return { ok: true, value };
          } catch (err) {
            return { ok: false, error: err.message };
          }
        }
      `,
      tests: [
        {
          name: 'async success',
          code: `assert.equal(typeof mod.safeCall, 'function', 'export safeCall'); const r = await mod.safeCall(async (a, b) => a * b, 6, 7); assert.deepStrictEqual(r, { ok: true, value: 42 });`,
        },
        {
          name: 'async rejection',
          code: `const r = await mod.safeCall(async () => { throw new Error('db down'); }); assert.deepStrictEqual(r, { ok: false, error: 'db down' });`,
        },
        {
          name: 'sync throw is captured too',
          code: `const r = await mod.safeCall(() => { throw new Error('bad input'); }); assert.deepStrictEqual(r, { ok: false, error: 'bad input' });`,
        },
        {
          name: 'sync value works',
          code: `assert.deepStrictEqual(await mod.safeCall((s) => s.toUpperCase(), 'ok'), { ok: true, value: 'OK' });`,
        },
      ],
      skills: ['async-control-flow', 'error-handling'],
      hints: ['Put the call itself inside the try block.', '`await` on a plain value just gives the value back.'],
      explanation:
        'Calling `fn` inside the `try` catches synchronous throws, and `await` converts a rejection into a throw at that same line. One `try/catch` handles both. The error wrapper you build later in this course uses this pattern to turn any failure into a status code and a JSON body.',
    })),
    retrieve(STATUS, quiz({
      slug: 'quiz-status-pick',
      tier: 'core',
      title: 'Pick the status',
      prompt:
        'A logged-in user with role `viewer` sends `DELETE /projects/7`. Project 7 exists, but only admins may delete projects. Which status fits best?',
      options: ['401 Unauthorized', '403 Forbidden', '404 Not Found', '400 Bad Request'],
      answer: 1,
      skills: ['http-semantics'],
      hints: ['The server knows exactly who this is.'],
      explanation:
        '401 means "we don\'t know who you are" (missing or invalid credentials). Here identity is established, but the action is not allowed, so the answer is 403. Some APIs deliberately answer 404 to hide that a resource exists. That is a privacy choice and not the literal meaning.',
    })),
    retrieve(STATUS, fnEx({
      slug: 'status-class',
      tier: 'core',
      title: 'Classify a status code',
      prompt: code`
        Export \`statusClass(code)\` returning \`'success'\` for 200–299, \`'redirect'\` for 300–399, \`'client-error'\` for 400–499, \`'server-error'\` for 500–599, and \`'invalid'\` for anything else (including non-integers).
      `,
      fn: 'statusClass',
      difficulty: 1,
      cases: [
        { args: [204], expect: 'success' },
        { args: [301], expect: 'redirect' },
        { args: [404], expect: 'client-error' },
        { args: [429], expect: 'client-error' },
        { args: [503], expect: 'server-error' },
        { args: [99], expect: 'invalid' },
        { args: [200.5], expect: 'invalid' },
        { args: [600], expect: 'invalid' },
        { args: [200], expect: 'success' },
        { args: [299], expect: 'success' },
        { args: [300], expect: 'redirect' },
        { args: [399], expect: 'redirect' },
        { args: [400], expect: 'client-error' },
        { args: [499], expect: 'client-error' },
        { args: [500], expect: 'server-error' },
        { args: [599], expect: 'server-error' },
        { args: [199], expect: 'invalid' },
      ],
      starter: 'export function statusClass(code) {\n  // your code here\n}\n',
      solution: code`
        export function statusClass(code) {
          if (!Number.isInteger(code)) return 'invalid';
          if (code >= 200 && code <= 299) return 'success';
          if (code >= 300 && code <= 399) return 'redirect';
          if (code >= 400 && code <= 499) return 'client-error';
          if (code >= 500 && code <= 599) return 'server-error';
          return 'invalid';
        }
      `,
      skills: ['http-semantics'],
      hints: ['Check Number.isInteger first, then the ranges.'],
      explanation:
        'The first digit of a status code is its class. 4xx means the client should change the request, and 5xx means the server failed. Monitoring and retry logic usually branch on the class alone, which is why a 500 for a bad request body (or a 400 for a crash) misleads every tool downstream.',
    })),
  ]
);
