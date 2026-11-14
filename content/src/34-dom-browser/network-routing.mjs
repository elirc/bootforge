import { lesson, module_, quiz, outputEx, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, withItems } from './_kit.mjs';
import { FETCH, ROUTING } from './_real.mjs';
import { fileInputs } from './file-inputs.mjs';

const C = 'dom-browser/network-routing';

// Test-side fake fetch: no network. Returns Node's real Response objects and honors AbortSignal.
// routes[url] = { status, body, delay, fail, type } or an array of those consumed one per call.
const FAKE_FETCH = `
const calls = [];
const routes = {};
function fakeFetch(url, opts = {}) {
  url = String(url);
  calls.push({ url, opts });
  let spec = routes[url];
  if (Array.isArray(spec)) spec = spec.length > 1 ? spec.shift() : spec[0];
  return new Promise((resolve, reject) => {
    const signal = opts.signal;
    const abortErr = () => signal.reason ?? new DOMException('This operation was aborted', 'AbortError');
    if (signal && signal.aborted) return reject(abortErr());
    const timer = setTimeout(() => {
      if (!spec || spec.fail) return reject(new TypeError('Failed to fetch'));
      const status = spec.status ?? 200;
      const nullBody = [204, 205, 304].includes(status) || spec.body === undefined;
      const text = nullBody ? null : typeof spec.body === 'string' ? spec.body : JSON.stringify(spec.body);
      resolve(new Response(text, { status, headers: { 'content-type': spec.type ?? 'application/json' } }));
    }, spec?.delay ?? 0);
    if (signal) signal.addEventListener('abort', () => { clearTimeout(timer); reject(abortErr()); }, { once: true });
  });
}
`;

// ---------------------------------------------------------------- Lesson 1

const fetchAbort = lesson('fetch-abort', 'fetch, Responses and AbortController', `
## What fetch promises, and what it does not

\`fetch(url)\` returns a promise for a \`Response\`. The rule that surprises people:

- The promise **rejects only when no HTTP response arrives**: network failure, DNS error, CORS block, or an abort.
- A \`404\` or \`500\` is still a response. The promise **resolves**, and \`response.ok\` is \`false\`.

So every call needs an explicit status check. Reading the body is a second async step, and a body can be read **once**: calling \`res.json()\` twice throws because the body has already been used.

This lesson never touches the network. Tests pass in a fake \`fetch\` that returns Node's **real** \`Response\` objects (the same class browsers use) and honors abort signals.

### Worked example: a careful JSON helper

\`\`\`js
async function getJSON(fetchFn, url, signal) {
  const res = await fetchFn(url, { signal });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}
\`\`\`

1. Line 2 awaits the response headers. Network failures and aborts reject here.
2. Line 3 turns HTTP errors into rejections, so callers have a single failure path.
3. Line 4 returns the body-parsing promise. Invalid JSON rejects there.

Taking \`fetchFn\` as a parameter (dependency injection) is what makes this testable without a server.

### Cancelling with AbortController

\`\`\`js
const controller = new AbortController();
fetch(url, { signal: controller.signal });
controller.abort();          // the fetch rejects with an AbortError
fetch(url, { signal: AbortSignal.timeout(5000) }); // rejects with a TimeoutError after 5 s
\`\`\`

Typical uses: cancel the previous search when the user types again ("latest request wins"), cancel requests when a component unmounts, and put an upper bound on slow requests.

### Common mistakes

- \`try { await fetch(...) } catch\` as the only error handling. 404s sail through.
- Treating an \`AbortError\` as a failure to show the user. It usually means "superseded, ignore".
- Retrying \`POST\` requests blindly, which can create duplicates.
- Letting an older, slower search response overwrite a newer one.
`, [
  quiz({
    slug: 'quiz-fetch-404',
    prompt: '`await fetch("/api/missing")` gets a 404 response. What happens?',
    options: ['It resolves with a Response whose `ok` is false', 'It rejects with an Error whose message is "404"', 'fetch retries once, then rejects with a TypeError', 'The promise never settles until a timeout fires'],
    answer: 0,
    hints: ['When does the fetch promise reject?'],
    explanation: 'fetch rejects only when no response arrives (network errors, aborts, CORS). An HTTP error status is still a successful round trip, so you must check `res.ok` or `res.status` yourself.',
    skills: ['http-semantics'],
  }),
  outputEx({
    slug: 'output-response-body',
    prompt: 'Node\'s real `Response` class behaves like the browser\'s. Predict the output.',
    code: code`
      const res = new Response('{"error":"not found"}', { status: 404 });
      console.log(res.ok, res.status);
      res.json()
        .then((body) => {
          console.log(body.error, res.bodyUsed);
          return res.json();
        })
        .catch((err) => console.log(err.name));`,
    hints: ['A body stream can only be consumed once.'],
    explanation: 'A 404 response has `ok === false` but a perfectly readable body. After the first `json()`, `bodyUsed` is true, and a second read rejects with a `TypeError`. Use `res.clone()` if you truly need to read it twice.',
    skills: ['http-semantics'],
  }),
  stepsEx({
    slug: 'worked-latest-wins', tier: 'core',
    title: 'Latest search wins',
    prompt: 'A search box calls `search(q)` on every keystroke. Typing "ca" sends a request for "c" and then one for "ca". The "c" response is slower and arrives last.',
    steps: [
      { text: 'Without any coordination, whichever response arrives **last** gets rendered.',
        question: 'What does the user see after typing "ca"?', options: ['Results for "ca", the newest query', 'Results for "c", which finished last', 'Nothing, the two responses cancel out'], answer: 1 },
      { text: 'The stale "c" results overwrite the correct ones: a race condition. The fix is to cancel the previous request when a new one starts. Keep the current `AbortController` in a closure variable.',
        question: 'What should `search` do first on each call?', options: ['Abort the previous controller, then create a new one', 'Wait for the previous request to finish', 'Create a new controller and keep both running'], answer: 0 },
      { text: 'Aborting makes the old `fetch` reject with an `AbortError`. That is not a real failure, so it should not show an error message.',
        question: 'What should `search` return for an aborted (superseded) call?', options: ['Throw, so the UI shows an error banner', 'A sentinel like `null` the caller skips', 'The stale data, since it is still valid'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction createSearch(fetchFn) {\n  let current = null;\n  return async function search(q) {\n    current?.abort();\n    const controller = (current = new AbortController());\n    try {\n      const res = await fetchFn(\'/search?q=\' + encodeURIComponent(q), { signal: controller.signal });\n      return await res.json();\n    } catch (err) {\n      if (err.name === \'AbortError\') return null;\n      throw err;\n    }\n  };\n}\n```' },
    ],
    hints: ['Only one request should be in flight at a time.'],
    explanation: 'Aborting the previous request guarantees that only the newest response can resolve with data, which removes the race. Treating `AbortError` as "ignore" keeps superseded calls from surfacing as user-facing errors.',
    skills: ['async-control-flow'],
  }),
  tested({
    slug: 'get-json', title: 'getJSON with a status check', difficulty: 1,
    prompt: 'Export `async getJSON(fetchFn, url)`. Call `fetchFn(url)`. If the response is not `ok`, throw an `Error` with the message `"HTTP <status>"`. Otherwise return the parsed JSON body. Let network errors propagate.',
    fn: 'getJSON', params: 'fetchFn, url',
    starter: 'export async function getJSON(fetchFn, url) {\n  // your code here\n}\n',
    sol: code`
      export async function getJSON(fetchFn, url) {
        const res = await fetchFn(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      }`,
    pre: FAKE_FETCH,
    tests: [
      ['returns parsed JSON for 200', `routes['/u/1'] = { body: { id: 1, name: 'Ada' } }; assert.deepStrictEqual(await mod.getJSON(fakeFetch, '/u/1'), { id: 1, name: 'Ada' });`],
      ['404 rejects with HTTP 404', `routes['/u/9'] = { status: 404, body: { error: 'nope' } }; await assert.rejects(mod.getJSON(fakeFetch, '/u/9'), { message: 'HTTP 404' });`],
      ['500 rejects with HTTP 500', `routes['/boom'] = { status: 500, body: 'oops', type: 'text/plain' }; await assert.rejects(mod.getJSON(fakeFetch, '/boom'), { message: 'HTTP 500' });`],
      ['network errors propagate', `routes['/down'] = { fail: true }; await assert.rejects(mod.getJSON(fakeFetch, '/down'), TypeError);`],
    ],
    hints: ['`res.ok` is true for statuses 200 to 299.'],
    why: 'Because fetch resolves for HTTP errors, the status check is what turns a 404 or 500 into a rejection. Callers then handle every failure in one `catch`, and the error message carries the status for logging.',
    skills: ['http-semantics', 'error-handling'],
  }),
  drill({
    slug: 'build-request', title: 'Build fetch options',
    prompt: 'Export `buildRequest(method, url, body, token)` returning `{ url, init }` for `fetch(url, init)`. `init.method` is the method. `init.headers` always has `Accept: "application/json"`, plus `"Content-Type": "application/json"` and `init.body = JSON.stringify(body)` when `body` is not `null`, plus `Authorization: "Bearer <token>"` when `token` is truthy. Leave `body` out of `init` when there is none.',
    fn: 'buildRequest', params: 'method, url, body, token',
    sol: code`
      export function buildRequest(method, url, body, token) {
        const headers = { Accept: 'application/json' };
        const init = { method, headers };
        if (body !== null) {
          headers['Content-Type'] = 'application/json';
          init.body = JSON.stringify(body);
        }
        if (token) headers.Authorization = 'Bearer ' + token;
        return { url, init };
      }`,
    cases: [
      [['GET', '/api/todos', null, null], { url: '/api/todos', init: { method: 'GET', headers: { Accept: 'application/json' } } }],
      [['POST', '/api/todos', { title: 'x' }, 'abc'], { url: '/api/todos', init: { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: 'Bearer abc' }, body: '{"title":"x"}' } }],
      [['DELETE', '/api/todos/3', null, 't'], { url: '/api/todos/3', init: { method: 'DELETE', headers: { Accept: 'application/json', Authorization: 'Bearer t' } } }],
      [['PUT', '/x', [], ''], { url: '/x', init: { method: 'PUT', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: '[]' } }],
    ],
    hints: ['Only add a body and Content-Type when there is something to send.'],
    why: 'fetch sends exactly what you put in `init`. A JSON body must be stringified and labeled with `Content-Type`, or many servers will not parse it. GET requests should carry no body at all, and the bearer token header is added only when there is a token.',
    skills: ['http-semantics', 'tokens'],
  }),
  tested({
    slug: 'parse-body', title: 'Read the body by content type',
    prompt: 'Export `async parseBody(res)` for a real `Response`. Return `null` for status 204 or 205. If the `content-type` header includes `application/json`, return `res.json()`. If it starts with `text/`, return `res.text()`. Otherwise return `res.arrayBuffer()`.',
    fn: 'parseBody', params: 'res',
    starter: 'export async function parseBody(res) {\n  // your code here\n}\n',
    sol: code`
      export async function parseBody(res) {
        if (res.status === 204 || res.status === 205) return null;
        const type = res.headers.get('content-type') || '';
        if (type.includes('application/json')) return res.json();
        if (type.startsWith('text/')) return res.text();
        return res.arrayBuffer();
      }`,
    tests: [
      ['json with charset', `const r = new Response('{"a":1}', { headers: { 'content-type': 'application/json; charset=utf-8' } }); assert.deepStrictEqual(await mod.parseBody(r), { a: 1 });`],
      ['plain text', `const r = new Response('hello', { headers: { 'content-type': 'text/plain' } }); assert.equal(await mod.parseBody(r), 'hello');`],
      ['204 has no body', `assert.strictEqual(await mod.parseBody(new Response(null, { status: 204 })), null);`],
      ['binary falls back to ArrayBuffer', `const r = new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/png' } }); const b = await mod.parseBody(r); assert.ok(b instanceof ArrayBuffer, 'return an ArrayBuffer'); assert.equal(b.byteLength, 3);`],
    ],
    hints: ['`res.headers.get("content-type")` may include `; charset=...`, so use `includes`.'],
    why: 'Calling `res.json()` on an empty 204 or an HTML error page throws. Dispatching on status and `Content-Type` reads each body the right way, and it reads it exactly once.',
    skills: ['http-semantics'],
  }),
  tested({
    slug: 'with-timeout', title: 'Give up after a deadline',
    prompt: 'Export `async getWithTimeout(fetchFn, url, ms)`. Pass a signal that aborts after `ms` milliseconds (for example `AbortSignal.timeout(ms)`). Return the parsed JSON for an ok response and throw `Error("HTTP <status>")` otherwise. When the deadline passes, the returned promise must reject with an error whose `name` is `"TimeoutError"`.',
    fn: 'getWithTimeout', params: 'fetchFn, url, ms',
    starter: 'export async function getWithTimeout(fetchFn, url, ms) {\n  // your code here\n}\n',
    sol: code`
      export async function getWithTimeout(fetchFn, url, ms) {
        const res = await fetchFn(url, { signal: AbortSignal.timeout(ms) });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      }`,
    pre: FAKE_FETCH,
    tests: [
      ['fast responses succeed', `routes['/fast'] = { body: [1, 2] }; assert.deepStrictEqual(await mod.getWithTimeout(fakeFetch, '/fast', 500), [1, 2]);`],
      ['slow responses time out', `routes['/slow'] = { body: 'late', delay: 400 }; await assert.rejects(mod.getWithTimeout(fakeFetch, '/slow', 20), (e) => e.name === 'TimeoutError');`],
      ['a signal is passed to fetch', `routes['/x'] = { body: {} }; await mod.getWithTimeout(fakeFetch, '/x', 500); assert.ok(calls[0].opts && calls[0].opts.signal, 'pass { signal } to fetchFn');`],
      ['HTTP errors still reject', `routes['/e'] = { status: 503, body: {} }; await assert.rejects(mod.getWithTimeout(fakeFetch, '/e', 500), { message: 'HTTP 503' });`],
    ],
    hints: ['`AbortSignal.timeout(ms)` creates a signal that aborts with a `TimeoutError`.'],
    why: 'Without a deadline, a hung request leaves a spinner forever. `AbortSignal.timeout` aborts with a distinct `TimeoutError`, so callers can tell "too slow" apart from a user-initiated `AbortError` and show a retry option.',
    skills: ['async-control-flow', 'reliability'],
  }),
  tested({
    slug: 'latest-search', title: 'Cancel superseded searches',
    prompt: 'Export `createSearch(fetchFn)` returning an async `search(q)`. Each call aborts the previous in-flight request, then fetches `"/search?q=" + encodeURIComponent(q)` with a fresh signal and returns the parsed JSON. A call that was aborted because a newer one started resolves to `null`. Other errors propagate.',
    fn: 'createSearch', params: 'fetchFn',
    sol: code`
      export function createSearch(fetchFn) {
        let current = null;
        return async function search(q) {
          if (current) current.abort();
          const controller = new AbortController();
          current = controller;
          try {
            const res = await fetchFn('/search?q=' + encodeURIComponent(q), { signal: controller.signal });
            return await res.json();
          } catch (err) {
            if (err.name === 'AbortError') return null;
            throw err;
          }
        };
      }`,
    pre: FAKE_FETCH,
    tests: [
      ['the older, slower request is cancelled', `routes['/search?q=c'] = { body: ['cat', 'cow'], delay: 80 }; routes['/search?q=ca'] = { body: ['cat'], delay: 5 };
const search = mod.createSearch(fakeFetch);
const results = await Promise.all([search('c'), search('ca')]);
assert.deepStrictEqual(results, [null, ['cat']]);
assert.equal(calls[0].opts.signal.aborted, true);`],
      ['queries are URL-encoded', `routes['/search?q=rock%20%26%20roll'] = { body: [1] }; const search = mod.createSearch(fakeFetch); assert.deepStrictEqual(await search('rock & roll'), [1]);`],
      ['sequential searches both succeed', `routes['/search?q=a'] = { body: ['a'] }; routes['/search?q=b'] = { body: ['b'] }; const search = mod.createSearch(fakeFetch); assert.deepStrictEqual(await search('a'), ['a']); assert.deepStrictEqual(await search('b'), ['b']);`],
      ['network errors still reject', `routes['/search?q=x'] = { fail: true }; const search = mod.createSearch(fakeFetch); await assert.rejects(search('x'), TypeError);`],
      ['an abort while reading the body also gives null', `const search = mod.createSearch(async () => ({ ok: true, json: () => Promise.reject(new DOMException('The operation was aborted.', 'AbortError')) }));
assert.equal(await search('slow body'), null);`],
    ],
    hints: ['Keep the current controller in a variable shared by all calls.', 'Catch `AbortError` and return `null`; rethrow anything else.'],
    why: 'Aborting the previous request means a stale response can never resolve with data, so whichever request the user made last is the only one that renders. Aborting a request that already finished is harmless, which is why sequential searches are unaffected.',
    skills: ['async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-get-json', title: 'A cancellable JSON request',
    prompt: 'Arrange the lines into `getJSON(fetchFn, url, signal)`, which throws on HTTP errors and returns parsed JSON.',
    lines: [
      'async function getJSON(fetchFn, url, signal) {',
      '  const res = await fetchFn(url, { signal });',
      '  if (!res.ok) {',
      "    throw new Error('HTTP ' + res.status);",
      '  }',
      '  return res.json();',
      '}',
    ],
    distractors: ["  if (res.status === 'ok') {"],
    hints: ['`status` is a number; there is a boolean property for 2xx.'],
    explanation: 'The response must be awaited before you can inspect it, the `ok` check comes before reading the body, and the body is read last. The distractor compares a number with the string `"ok"`, which is never true.',
    skills: ['http-semantics'],
  }),
  spotEx({
    slug: 'spot-only-5xx', title: 'Error bodies treated as data',
    prompt: '`loadUser(99)` for a user that does not exist returns `{ error: "not found" }` instead of `null`. Click the buggy line.',
    code: code`
      async function loadUser(fetchFn, id) {
        try {
          const res = await fetchFn('/api/users/' + id);
          if (res.status >= 500) throw new Error('HTTP ' + res.status);
          return await res.json();
        } catch (err) {
          return null;
        }
      }`,
    bugLines: [4],
    hints: ['Which statuses get through the check on line 4?'],
    explanation: 'Line 4 only rejects 5xx responses, so a 404 falls through and its error body is returned as if it were a user. Check `!res.ok` to treat every non-2xx status as a failure.',
    skills: ['debugging', 'http-semantics'],
  }),
  fillEx({
    slug: 'fill-abort', title: 'Cancel a request',
    prompt: 'Complete the code that cancels an in-flight request and ignores the resulting error.',
    template: "const controller = new ___();\nconst pending = fetch('/api/report', { ___: controller.signal });\ncontroller.___();\npending.catch((err) => {\n  if (err.name === '___') return; // cancelled on purpose\n  showError(err);\n});",
    blanks: [['AbortController'], ['signal'], ['abort'], ['AbortError']],
    hints: ['The controller owns a `signal`; aborting rejects fetch with a named error.'],
    explanation: 'An `AbortController` exposes a `signal` you pass to fetch. Calling `abort()` makes the fetch reject with a `DOMException` named `"AbortError"`, which you usually ignore because it was intentional.',
    skills: ['async-control-flow'],
  }),
  tested({
    slug: 'fetch-retry', title: 'Challenge: retry with backoff and abort', difficulty: 3,
    prompt: [
      'Export `async fetchWithRetry(fetchFn, url, options)` where `options` is `{ retries, signal, sleep }`: `retries` extra attempts (default 2), an optional `AbortSignal`, and an async `sleep(ms)` function supplied by the caller.',
      'Rules:',
      '- Call `fetchFn(url, { signal })`. An ok response returns its parsed JSON.',
      '- **Retryable** failures: a network error (a rejected fetch that is not an abort), status 429, or any status of 500 or above. Before each retry, `await sleep(100 * 2 ** (n - 1))` where `n` is the retry number (100, 200, 400, ...).',
      '- Non-retryable statuses (other 4xx) throw `Error("HTTP <status>")` right away.',
      '- When retries run out, throw `Error("HTTP <status>")` for a status failure, or rethrow the last network error.',
      '- If the signal is aborted (an `AbortError` from fetch, or `signal.aborted` after a sleep), stop immediately and throw the abort reason. Never retry an abort.',
    ].join('\n'),
    fn: 'fetchWithRetry', params: 'fetchFn, url, options = {}',
    starter: 'export async function fetchWithRetry(fetchFn, url, options = {}) {\n  // your code here\n}\n',
    sol: code`
      export async function fetchWithRetry(fetchFn, url, { retries = 2, signal, sleep } = {}) {
        for (let attempt = 0; ; attempt++) {
          let res = null;
          let failure;
          try {
            res = await fetchFn(url, { signal });
          } catch (err) {
            if (err.name === 'AbortError' || (signal && signal.aborted)) throw err;
            failure = err;
          }
          if (res) {
            if (res.ok) return res.json();
            failure = new Error('HTTP ' + res.status);
            if (res.status !== 429 && res.status < 500) throw failure;
          }
          if (attempt >= retries) throw failure;
          await sleep(100 * 2 ** attempt);
          if (signal && signal.aborted) throw signal.reason;
        }
      }`,
    pre: FAKE_FETCH + `const slept = []; const sleep = async (ms) => { slept.push(ms); };`,
    tests: [
      ['succeeds after two 503s with backoff 100, 200', `routes['/r'] = [{ status: 503, body: {} }, { status: 503, body: {} }, { body: { ok: 1 } }];
assert.deepStrictEqual(await mod.fetchWithRetry(fakeFetch, '/r', { sleep }), { ok: 1 });
assert.equal(calls.length, 3); assert.deepStrictEqual(slept, [100, 200]);`],
      ['404 is not retried', `routes['/nf'] = { status: 404, body: {} }; await assert.rejects(mod.fetchWithRetry(fakeFetch, '/nf', { sleep }), { message: 'HTTP 404' }); assert.equal(calls.length, 1); assert.deepStrictEqual(slept, []);`],
      ['429 is retried', `routes['/rl'] = [{ status: 429, body: {} }, { body: 7 }];
assert.equal(await mod.fetchWithRetry(fakeFetch, '/rl', { sleep }), 7); assert.equal(calls.length, 2);`],
      ['gives up after retries with the last status', `routes['/down'] = { status: 500, body: {} }; await assert.rejects(mod.fetchWithRetry(fakeFetch, '/down', { retries: 3, sleep }), { message: 'HTTP 500' }); assert.equal(calls.length, 4); assert.deepStrictEqual(slept, [100, 200, 400]);`],
      ['network errors are retried, then rethrown', `routes['/net'] = { fail: true }; await assert.rejects(mod.fetchWithRetry(fakeFetch, '/net', { retries: 1, sleep }), TypeError); assert.equal(calls.length, 2);`],
      ['an abort during the request is not retried', `routes['/slow'] = { body: {}, delay: 200 }; const c = new AbortController(); setTimeout(() => c.abort(), 10);
await assert.rejects(mod.fetchWithRetry(fakeFetch, '/slow', { signal: c.signal, sleep }), (e) => e.name === 'AbortError'); assert.equal(calls.length, 1);`],
      ['an abort during the backoff stops before the next attempt', `routes['/flaky'] = { status: 502, body: {} }; const c = new AbortController(); const abortingSleep = async (ms) => { slept.push(ms); c.abort(); };
await assert.rejects(mod.fetchWithRetry(fakeFetch, '/flaky', { signal: c.signal, sleep: abortingSleep }), (e) => e.name === 'AbortError'); assert.equal(calls.length, 1);`],
      ['waits for sleep() before retrying', `let release; const seen = [];
const slowSleep = () => new Promise((resolve) => { release = resolve; });
const flaky = async (url) => { seen.push(url); return seen.length === 1 ? { ok: false, status: 503, json: async () => null } : { ok: true, status: 200, json: async () => 'done' }; };
const pending = mod.fetchWithRetry(flaky, '/w', { retries: 1, sleep: slowSleep });
await new Promise((r) => setTimeout(r, 10));
assert.equal(seen.length, 1, 'the retry must wait until sleep() resolves');
release();
assert.equal(await pending, 'done');
assert.equal(seen.length, 2);`],
      ['the signal is passed to fetch', `routes['/s'] = { body: 1 }; const c = new AbortController(); await mod.fetchWithRetry(fakeFetch, '/s', { signal: c.signal, sleep }); assert.equal(calls[0].opts.signal, c.signal);`],
    ],
    hints: ['Loop over attempts; classify each outcome as success, retryable, or fatal.', 'Check for aborts both when fetch rejects and right after each sleep.', 'The n-th retry waits `100 * 2 ** (n - 1)` ms, so attempt index 0 is followed by 100.'],
    why: 'A good retry loop separates three outcomes: success, transient failure (network, 429, 5xx) worth another try after an exponentially growing pause, and permanent failure (other 4xx) or cancellation that must stop at once. Checking the signal after each pause matters because a user can cancel while the loop is sleeping, and an injected `sleep` keeps the timing testable.',
    skills: ['reliability', 'async-control-flow'],
  }),
  drill({
    slug: 'should-retry', title: 'Decide whether to retry',
    prompt: [
      'Export `shouldRetry(info)` where `info` is `{ outcome, status, method, attempt, maxAttempts }`. `outcome` is `"network"`, `"http"`, or `"aborted"`; `attempt` counts attempts made so far.',
      'Return `false` if `attempt >= maxAttempts`, if the outcome is `"aborted"`, or if the method is not idempotent (only `GET`, `HEAD`, `PUT`, `DELETE`, and `OPTIONS` are). Otherwise retry network failures, and HTTP failures with status 429 or 500 and above.',
    ].join('\n\n'),
    fn: 'shouldRetry', params: 'info',
    sol: code`
      const IDEMPOTENT = ['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS'];
      export function shouldRetry({ outcome, status, method, attempt, maxAttempts }) {
        if (attempt >= maxAttempts || outcome === 'aborted') return false;
        if (!IDEMPOTENT.includes(method.toUpperCase())) return false;
        if (outcome === 'network') return true;
        return status === 429 || status >= 500;
      }`,
    cases: [
      [[{ outcome: 'http', status: 503, method: 'GET', attempt: 1, maxAttempts: 3 }], true],
      [[{ outcome: 'http', status: 500, method: 'GET', attempt: 1, maxAttempts: 3 }], true],
      [[{ outcome: 'http', status: 499, method: 'GET', attempt: 1, maxAttempts: 3 }], false],
      [[{ outcome: 'http', status: 404, method: 'GET', attempt: 1, maxAttempts: 3 }], false],
      [[{ outcome: 'network', status: null, method: 'POST', attempt: 1, maxAttempts: 3 }], false],
      [[{ outcome: 'network', status: null, method: 'put', attempt: 2, maxAttempts: 3 }], true],
      [[{ outcome: 'aborted', status: null, method: 'GET', attempt: 1, maxAttempts: 3 }], false],
      [[{ outcome: 'http', status: 429, method: 'DELETE', attempt: 3, maxAttempts: 3 }], false],
      [[{ outcome: 'http', status: 429, method: 'HEAD', attempt: 0, maxAttempts: 1 }], true],
    ],
    hints: ['Check the stop conditions first, then the retryable conditions.'],
    why: 'Retrying is only safe when repeating the request cannot cause extra side effects, which is what idempotent methods promise. A POST that timed out may already have created the record, so blind retries create duplicates unless the API supports idempotency keys. Aborts are deliberate and must never be retried.',
    skills: ['reliability', 'idempotency'],
    reviewOf: `${C}/fetch-abort/fetch-retry`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const routing = lesson('urls-routing', 'URLs, History and Client-Side Routing', `
## The URL is application state

A single-page app (SPA) changes what is on screen without loading a new page, but it should still keep the URL in sync. Then reload, bookmarks, sharing, and the back button all work. Three browser pieces make this possible:

- **\`URL\` and \`URLSearchParams\`** parse and build URLs with correct encoding. Both are real built-ins in Node too, so this lesson uses them directly.
- **The History API**: \`history.pushState(state, '', path)\` adds an entry and changes the address bar **without** a request. \`replaceState\` swaps the current entry. When the user presses back or forward, the browser fires **\`popstate\`**. \`pushState\` itself never fires \`popstate\`.
- **A router** maps the path to a view, extracting parameters such as \`/users/:id\`.

### Worked example: matching a route

\`\`\`js
function matchRoute(pattern, path) {
  const p = pattern.split('/').filter(Boolean);   // ['users', ':id']
  const s = path.split('/').filter(Boolean);      // ['users', '42']
  if (p.length !== s.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(s[i]);
    else if (p[i] !== s[i]) return null;
  }
  return params;
}
\`\`\`

1. \`filter(Boolean)\` drops empty segments, so \`/users/42/\` and \`/users/42\` match the same way.
2. Segment counts must agree.
3. A \`:name\` segment captures the value, decoded, because \`%20\` in a URL means a space.
4. Any literal segment that differs means no match.

### Intercepting links

A router listens for clicks on \`<a>\` elements and calls \`pushState\` instead of letting the browser navigate. It must leave alone any click the user meant for the browser: middle clicks, Ctrl/Cmd/Shift/Alt clicks (new tab or window), \`target="_blank"\`, \`download\` links, and links to other origins.

### Common mistakes

- Building query strings by concatenation, which breaks on \`&\`, \`=\`, \`#\`, or spaces.
- Expecting \`popstate\` after your own \`pushState\` call.
- Hijacking Ctrl-click, which stops users from opening a link in a new tab.
- Forgetting the server side: a deep link like \`/users/42\` must serve the app's HTML, not a 404.
`, [
  quiz({
    slug: 'quiz-pushstate-popstate',
    prompt: 'Your router calls `history.pushState({}, "", "/settings")`. Does a `popstate` event fire?',
    options: ['No. It fires on Back and Forward, not on pushState', 'Yes, synchronously, right before pushState returns', 'Yes, but only when the new path differs from the old', 'Only in browsers that support the Navigation API'],
    answer: 0,
    hints: ['Who triggered the navigation?'],
    explanation: 'Your own code already knows it navigated, so `pushState` and `replaceState` fire nothing. `popstate` tells you that the user (or `history.back()`) moved to another entry, and your router should then render that entry.',
    skills: ['event-driven'],
  }),
  outputEx({
    slug: 'output-url-params',
    prompt: '`URL` and `URLSearchParams` are real built-ins in both browsers and Node. Predict the output.',
    code: code`
      const u = new URL('/search?q=rock+%26+roll&tag=a&tag=b', 'https://shop.example');
      console.log(u.pathname, u.searchParams.get('q'));
      console.log(u.searchParams.getAll('tag').join(','), u.searchParams.get('missing'));
      u.searchParams.set('page', '2');
      u.searchParams.delete('tag');
      console.log(u.href);`,
    hints: ['In query strings `+` decodes to a space and `%26` to `&`.', '`get` returns `null` for a missing name.'],
    explanation: '`URLSearchParams` decodes `+` as a space and `%26` as `&`, so `q` is "rock & roll". `getAll` returns every value of a repeated key. After editing, the URL re-serializes with correct encoding, including the new `page` parameter.',
  }),
  stepsEx({
    slug: 'worked-intercept', tier: 'core',
    title: 'Should the router take this click?',
    prompt: 'A router listens for clicks on links. Work out when it should call `preventDefault()` and `pushState`, and when it should let the browser handle the click.',
    steps: [
      { text: 'Start with the user\'s intent. A middle click (`button === 1`) or a Ctrl/Cmd click means "open in a new tab".',
        question: 'Should the router intercept a Cmd-click on an internal link?', options: ['Yes, internal links always go through the router', 'No, let the browser open a new tab', 'Yes, but open the route in a new window yourself'], answer: 1 },
      { text: 'Never intercept modified or non-primary clicks. Next, look at the link itself: `target="_blank"` and the `download` attribute both ask for browser behavior.',
        question: 'A plain left click on `<a href="https://other.site/x">` from `https://app.example`. Intercept?', options: ['Yes, every left click is routed', 'No, it is a different origin', 'Yes, if the path exists in the route table'], answer: 1 },
      { text: 'Resolve the href against the current page with `new URL(href, location.href)` and compare `origin`. Only same-origin links can be handled with `pushState`.',
        question: 'Another listener already called `preventDefault()` on this click. Should the router act?', options: ['Yes, the router runs last and overrides it', 'No, respect `event.defaultPrevented`', 'Yes, but only for links with `data-link`'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction shouldIntercept(e, link, origin) {\n  if (e.defaultPrevented || e.button !== 0) return false;\n  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;\n  if (link.target && link.target !== \'_self\') return false;\n  if (link.download) return false;\n  return new URL(link.href, origin).origin === origin;\n}\n```' },
    ],
    hints: ['List the cases where the user wants normal browser behavior.'],
    explanation: 'A router should take over only plain left clicks on same-origin links that no one else has handled. Everything else (new-tab gestures, downloads, external links) keeps native behavior, which users rely on.',
    skills: ['dom-events'],
  }),
  drill({
    slug: 'build-query', title: 'Build a query string', difficulty: 1,
    prompt: 'Export `buildQuery(filters)`. Use `URLSearchParams` to turn an object into `"?a=1&b=2"` (or `""` when nothing remains). Skip values that are `null` or `""`. Arrays add the key once per non-empty value. Other values are converted with `String`. Keep the object order.',
    fn: 'buildQuery', params: 'filters',
    sol: code`
      export function buildQuery(filters) {
        const params = new URLSearchParams();
        for (const [k, v] of Object.entries(filters)) {
          const values = Array.isArray(v) ? v : [v];
          for (const x of values) if (x !== null && x !== undefined && x !== '') params.append(k, String(x));
        }
        const s = params.toString();
        return s ? '?' + s : '';
      }`,
    cases: [
      [[{ q: 'rock & roll', page: 2 }], '?q=rock+%26+roll&page=2'],
      [[{ tag: ['a', 'b', ''], empty: '', none: null }], '?tag=a&tag=b'],
      [[{}], ''],
      [[{ q: 'café', sort: 'price-desc' }], '?q=caf%C3%A9&sort=price-desc'],
      [[{ inStock: false, n: 0 }], '?inStock=false&n=0'],
    ],
    hints: ['`params.append(key, value)` allows repeated keys.', '`false` and `0` are real values; only `null` and `""` are skipped.'],
    why: '`URLSearchParams` handles encoding for you: spaces become `+`, `&` becomes `%26`, and non-ASCII characters are percent-encoded as UTF-8. Skipping only empty values keeps meaningful falsy filters such as `inStock=false`.',
    skills: ['data-transformation'],
  }),
  drill({
    slug: 'read-filters', title: 'Read filters from a URL',
    prompt: 'Export `readFilters(href)` returning `{ q, page, tags }` from an absolute URL: `q` is the `q` parameter or `""`, `page` is the `page` parameter as an integer when it is a whole number of at least 1, otherwise `1`, and `tags` is every `tag` value in order.',
    fn: 'readFilters', params: 'href',
    sol: code`
      export function readFilters(href) {
        const p = new URL(href).searchParams;
        const n = Number(p.get('page'));
        return {
          q: p.get('q') ?? '',
          page: Number.isInteger(n) && n >= 1 ? n : 1,
          tags: p.getAll('tag'),
        };
      }`,
    cases: [
      [['https://x.example/s?q=red+shoes&page=3&tag=a&tag=b'], { q: 'red shoes', page: 3, tags: ['a', 'b'] }],
      [['https://x.example/s'], { q: '', page: 1, tags: [] }],
      [['https://x.example/s?page=abc'], { q: '', page: 1, tags: [] }],
      [['https://x.example/s?page=-2&q='], { q: '', page: 1, tags: [] }],
      [['https://x.example/s?page=2.5&q=%26'], { q: '&', page: 1, tags: [] }],
    ],
    hints: ['`new URL(href).searchParams` gives you `get` and `getAll`.', 'Validate the page number; URLs are user input.'],
    why: 'Anything in the URL can be edited by hand, so parsing must validate and fall back to defaults. Reading view state from the URL is what makes a filtered page shareable and reload-safe.',
    skills: ['crud-validation'],
  }),
  drill({
    slug: 'match-route', title: 'Match a route pattern',
    prompt: 'Export `matchRoute(pattern, path)`. Split both on `/`, ignoring empty segments. Segment counts must be equal. A pattern segment starting with `:` captures the path segment (decoded with `decodeURIComponent`) under that name; other segments must match exactly. Return the params object, or `null` for no match.',
    fn: 'matchRoute', params: 'pattern, path',
    sol: code`
      export function matchRoute(pattern, path) {
        const p = pattern.split('/').filter(Boolean);
        const s = path.split('/').filter(Boolean);
        if (p.length !== s.length) return null;
        const params = {};
        for (let i = 0; i < p.length; i++) {
          if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(s[i]);
          else if (p[i] !== s[i]) return null;
        }
        return params;
      }`,
    cases: [
      [['/users/:id', '/users/42'], { id: '42' }],
      [['/users/:id/posts/:postId', '/users/7/posts/hello%20world'], { id: '7', postId: 'hello world' }],
      [['/users/:id', '/users/42/'], { id: '42' }],
      [['/users/:id', '/users'], null],
      [['/users/:id', '/teams/42'], null],
      [['/', '/'], {}],
    ],
    hints: ['`split("/").filter(Boolean)` removes the empty strings from leading and trailing slashes.'],
    why: 'Segment-by-segment matching is the core of every router. Decoding captured values matters because paths are percent-encoded on the wire, and ignoring empty segments makes trailing slashes harmless.',
    skills: ['data-transformation'],
  }),
  drill({
    slug: 'resolve-route', title: 'Resolve a path against a route table',
    prompt: 'Export `resolveRoute(routes, url)`. `routes` is an array of `[pattern, name]` in priority order; `url` is a path that may include a `?query` or `#hash`, which are ignored for matching. Return `{ name, params }` for the first matching route (same rules as `matchRoute`), or `{ name: "not-found", params: {} }`.',
    fn: 'resolveRoute', params: 'routes, url',
    sol: code`
      function matchRoute(pattern, path) {
        const p = pattern.split('/').filter(Boolean);
        const s = path.split('/').filter(Boolean);
        if (p.length !== s.length) return null;
        const params = {};
        for (let i = 0; i < p.length; i++) {
          if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(s[i]);
          else if (p[i] !== s[i]) return null;
        }
        return params;
      }
      export function resolveRoute(routes, url) {
        const path = url.split(/[?#]/)[0];
        for (const [pattern, name] of routes) {
          const params = matchRoute(pattern, path);
          if (params) return { name, params };
        }
        return { name: 'not-found', params: {} };
      }`,
    cases: [
      [[[['/users/new', 'newUser'], ['/users/:id', 'user']], '/users/new'], { name: 'newUser', params: {} }],
      [[[['/users/:id', 'user'], ['/users/new', 'newUser']], '/users/new'], { name: 'user', params: { id: 'new' } }],
      [[[['/', 'home'], ['/users/:id', 'user']], '/users/5?tab=posts#top'], { name: 'user', params: { id: '5' } }],
      [[[['/', 'home']], '/nope'], { name: 'not-found', params: {} }],
      [[[['/', 'home']], '/?ref=mail'], { name: 'home', params: {} }],
    ],
    hints: ['Cut the url at the first `?` or `#` before matching.', 'Order matters: the first match wins.'],
    why: 'Route order encodes priority, so specific static routes like `/users/new` must come before `/users/:id`, as the second case shows. Stripping the query and hash keeps matching about the path only.',
    skills: ['data-transformation'],
  }),
  drill({
    slug: 'should-intercept', title: 'Decide whether to intercept a click',
    prompt: 'Export `shouldIntercept(click, origin)`. `click` is `{ button, metaKey, ctrlKey, shiftKey, altKey, defaultPrevented, href, target, download }`. Return `true` only for a primary click (`button` 0) with no modifier keys, not already prevented, whose `target` is empty or `"_self"`, with no `download`, and whose `href` (resolved against `origin`) has the same origin.',
    fn: 'shouldIntercept', params: 'click, origin',
    sol: code`
      export function shouldIntercept(click, origin) {
        if (click.defaultPrevented || click.button !== 0) return false;
        if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return false;
        if (click.target && click.target !== '_self') return false;
        if (click.download) return false;
        return new URL(click.href, origin).origin === origin;
      }`,
    cases: [
      [[{ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false, href: '/users/1', target: '', download: false }, 'https://app.example'], true],
      [[{ button: 0, metaKey: true, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false, href: '/users/1', target: '', download: false }, 'https://app.example'], false],
      [[{ button: 1, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false, href: '/users/1', target: '', download: false }, 'https://app.example'], false],
      [[{ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false, href: 'https://other.example/x', target: '', download: false }, 'https://app.example'], false],
      [[{ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false, href: 'https://app.example/a', target: '_self', download: false }, 'https://app.example'], true],
      [[{ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false, href: '/a', target: '_blank', download: false }, 'https://app.example'], false],
      [[{ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: true, href: '/a', target: '', download: false }, 'https://app.example'], false],
      [[{ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false, href: '/report.csv', target: '', download: true }, 'https://app.example'], false],
    ],
    hints: ['Reject every case where the user expects browser behavior first.', '`new URL(href, origin).origin` resolves relative links.'],
    why: 'Hijacking modified clicks, downloads, or external links breaks expectations users rely on, such as opening a link in a new tab. Resolving relative hrefs with `URL` and comparing origins is the reliable way to know a link stays inside the app.',
    skills: ['dom-events'],
  }),
  parsonsEx({
    slug: 'parsons-navigate', title: 'Navigate and render',
    prompt: 'Arrange the lines into `startRouter(render)`. It re-renders on back/forward (`popstate`) and returns a `navigate(path)` function that updates history and then renders. On `popstate` the browser has already moved, so the handler only renders.',
    lines: [
      'function startRouter(render) {',
      "  window.addEventListener('popstate', () => render(location.pathname));",
      '  return function navigate(path) {',
      "    history.pushState({}, '', path);",
      '    render(location.pathname);',
      '  };',
      '}',
    ],
    distractors: ["  window.addEventListener('popstate', () => history.pushState({}, '', location.pathname));"],
    hints: ['`pushState` changes `location` before `render` reads it.', 'Nothing after a `return` runs, so the listener must be added first.'],
    explanation: 'The listener is registered before the `return`, and `navigate` pushes the new entry first so `location.pathname` is current when it renders. On `popstate` the browser has already changed the entry, so the handler only renders. Pushing there (the distractor) would add duplicate entries and break forward navigation.',
    skills: ['event-driven'],
  }),
  spotEx({
    slug: 'spot-query-concat', title: 'Broken search links',
    prompt: 'Searching for `rock & roll` sends the server `q=rock ` and an extra parameter named ` roll`. Click the buggy line.',
    code: code`
      function searchUrl(base, query, page) {
        const url = new URL('/search', base);
        url.search = '?q=' + query + '&page=' + page;
        return url.href;
      }`,
    bugLines: [3],
    hints: ['What does `&` mean inside a query string?'],
    explanation: 'Line 3 concatenates raw user input, so the `&` in the query starts a new parameter. Use `url.searchParams.set("q", query)` (or `encodeURIComponent`), which encodes `&` as `%26`.',
    skills: ['debugging', 'injection-defense'],
  }),
  matchEx({
    slug: 'match-history-api', title: 'URL and History APIs',
    prompt: 'Match each API with what it does.',
    pairs: [
      ['`history.pushState()`', 'Adds an entry and changes the URL without a request'],
      ['`history.replaceState()`', 'Swaps the current entry in place'],
      ['`popstate` event', 'User moved back or forward through entries'],
      ['`url.searchParams.getAll(k)`', 'Every value of a repeated query key'],
      ['`encodeURIComponent()`', 'Escapes one value for use inside a URL'],
      ['`hashchange` event', 'Fragment after # changed'],
    ],
    explanation: 'pushState and replaceState write history silently; popstate and hashchange report navigation you did not trigger yourself. URLSearchParams and encodeURIComponent handle encoding so user input cannot break the URL structure.',
    skills: ['event-driven'],
  }),
  tested({
    slug: 'history-sim', title: 'Challenge: simulate the History API', difficulty: 3,
    prompt: [
      'Export `createHistory(initialPath)`. It starts with one entry `{ path: initialPath, state: null }` and returns an object with:',
      '- `current`: a getter returning a copy of the current entry `{ path, state }`; `length`: a getter for the number of entries.',
      '- `push(path, state = null)`: drop every entry after the current one, append the new entry, and make it current. No listeners are called.',
      '- `replace(path, state = null)`: overwrite the current entry. No listeners are called.',
      '- `go(n)`: move by `n` entries. If `n` is 0 or the target is out of range, do nothing. Otherwise move and call every listener with a copy of the new current entry (this is `popstate`).',
      '- `back()` and `forward()`: `go(-1)` and `go(1)`.',
      '- `listen(fn)`: register a listener and return an unsubscribe function.',
    ].join('\n'),
    fn: 'createHistory', params: 'initialPath',
    sol: code`
      export function createHistory(initialPath) {
        const entries = [{ path: initialPath, state: null }];
        let index = 0;
        const listeners = [];
        const go = (n) => {
          const target = index + n;
          if (n === 0 || target < 0 || target >= entries.length) return;
          index = target;
          for (const fn of [...listeners]) fn({ ...entries[index] });
        };
        return {
          get current() { return { ...entries[index] }; },
          get length() { return entries.length; },
          push(path, state = null) {
            entries.splice(index + 1);
            entries.push({ path, state });
            index = entries.length - 1;
          },
          replace(path, state = null) { entries[index] = { path, state }; },
          go,
          back: () => go(-1),
          forward: () => go(1),
          listen(fn) {
            listeners.push(fn);
            return () => {
              const i = listeners.indexOf(fn);
              if (i >= 0) listeners.splice(i, 1);
            };
          },
        };
      }`,
    tests: [
      ['starts with one entry', `const h = mod.createHistory('/'); assert.deepStrictEqual(h.current, { path: '/', state: null }); assert.equal(h.length, 1);`],
      ['push adds entries without notifying', `const h = mod.createHistory('/'); const seen = []; h.listen((e) => seen.push(e.path)); h.push('/a', { n: 1 }); h.push('/b'); assert.deepStrictEqual(h.current, { path: '/b', state: null }); assert.equal(h.length, 3); assert.deepStrictEqual(seen, []);`],
      ['back and forward notify with the entry', `const h = mod.createHistory('/'); const seen = []; h.listen((e) => seen.push(e)); h.push('/a', { n: 1 }); h.push('/b'); h.back(); h.back(); h.forward(); assert.deepStrictEqual(seen, [{ path: '/a', state: { n: 1 } }, { path: '/', state: null }, { path: '/a', state: { n: 1 } }]); assert.equal(h.current.path, '/a');`],
      ['push after back truncates forward entries', `const h = mod.createHistory('/'); h.push('/a'); h.push('/b'); h.back(); h.push('/c'); assert.equal(h.length, 3); h.forward(); assert.equal(h.current.path, '/c'); h.back(); assert.equal(h.current.path, '/a');`],
      ['out of range and go(0) do nothing', `const h = mod.createHistory('/'); let calls = 0; h.listen(() => calls++); h.back(); h.forward(); h.go(0); h.push('/a'); h.go(5); h.go(-2); assert.equal(calls, 0); assert.equal(h.current.path, '/a'); h.go(-1); assert.equal(calls, 1);`],
      ['replace swaps the current entry only', `const h = mod.createHistory('/'); h.push('/a'); h.replace('/a2', { x: 1 }); assert.equal(h.length, 2); assert.deepStrictEqual(h.current, { path: '/a2', state: { x: 1 } }); h.back(); h.forward(); assert.equal(h.current.path, '/a2');`],
      ['unsubscribe stops notifications', `const h = mod.createHistory('/'); let calls = 0; const off = h.listen(() => calls++); h.push('/a'); h.back(); off(); h.forward(); assert.equal(calls, 1);`],
      ['current returns a copy', `const h = mod.createHistory('/'); const c = h.current; c.path = '/hacked'; assert.equal(h.current.path, '/');`],
    ],
    hints: ['Keep an `entries` array and an `index`.', '`entries.splice(index + 1)` drops the forward entries before a push.', 'Only `go` (and therefore `back`/`forward`) notifies listeners.'],
    why: 'The session history is a list with a cursor. Pushing after going back discards the forward branch, just as a browser does, and only cursor moves that the app did not initiate are announced. A router built on this model renders on `popstate` and calls `push` for its own navigation.',
    skills: ['event-driven'],
  }),
  drill({
    slug: 'history-after', title: 'Trace a history session',
    prompt: 'Export `historyAfter(initialPath, ops)`. Each op is a string: `"push /path"`, `"replace /path"`, `"back"`, `"forward"`, or `"go N"` (N may be negative). Apply them with the same rules as a browser history (push truncates forward entries; out-of-range or zero moves do nothing). Return `{ entries, index, pops }`: the list of paths, the current index, and how many `popstate` notifications happened.',
    fn: 'historyAfter', params: 'initialPath, ops',
    sol: code`
      export function historyAfter(initialPath, ops) {
        const entries = [initialPath];
        let index = 0;
        let pops = 0;
        const go = (n) => {
          const t = index + n;
          if (n === 0 || t < 0 || t >= entries.length) return;
          index = t;
          pops++;
        };
        for (const op of ops) {
          const [cmd, arg] = op.split(' ');
          if (cmd === 'push') { entries.splice(index + 1); entries.push(arg); index = entries.length - 1; }
          else if (cmd === 'replace') entries[index] = arg;
          else if (cmd === 'back') go(-1);
          else if (cmd === 'forward') go(1);
          else if (cmd === 'go') go(Number(arg));
        }
        return { entries, index, pops };
      }`,
    cases: [
      [['/', ['push /a', 'push /b', 'back']], { entries: ['/', '/a', '/b'], index: 1, pops: 1 }],
      [['/', ['push /a', 'push /b', 'back', 'back', 'push /c']], { entries: ['/', '/c'], index: 1, pops: 2 }],
      [['/', ['back', 'forward', 'go 0']], { entries: ['/'], index: 0, pops: 0 }],
      [['/home', ['push /a', 'push /b', 'push /c', 'go -2', 'replace /x', 'forward']], { entries: ['/home', '/x', '/b', '/c'], index: 2, pops: 2 }],
      [['/', ['push /a', 'go -5', 'go 1']], { entries: ['/', '/a'], index: 1, pops: 0 }],
    ],
    hints: ['Split each op on the space to get the command and its argument.'],
    why: 'Tracing a session by hand builds the same model as the simulator: a list plus a cursor, with pushes discarding the forward branch. Counting `popstate` notifications shows which steps a router must react to.',
    skills: ['event-driven'],
    reviewOf: `${C}/urls-routing/history-sim`,
  }),
]);

export default module_('network-routing', 'Fetch, URLs and Routing', [withItems(fetchAbort, FETCH), fileInputs, withItems(routing, ROUTING)]);
