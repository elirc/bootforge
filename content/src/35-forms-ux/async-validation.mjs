import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, ASYNC_KIT } from './_kit.mjs';
import { asyncChecksExtras } from './w16-key-ideas.mjs';

const C = 'forms-ux/async-validation';

// ---------------------------------------------------------------- Lesson 1

const asyncChecks = lesson('async-checks', 'Async Field Checks: Debounce, Races and Caching', `
## Some rules need the server

"Is this username free?" and "Is this coupon valid?" cannot be answered in the browser. These **async validators** call an API, which brings four new problems:

1. **Too many requests.** Checking on every keystroke of "adalovelace" sends 11 requests. **Debounce**: wait until the user pauses (say 400 ms) and check once.
2. **Out-of-order responses.** The request for "ada" can return *after* the request for "adam". If you show whatever arrives last, the field says "taken" for the wrong value. Keep only the **latest** request's answer.
3. **Wasted work.** Typing "adam", deleting the "m", then typing it again repeats the same check. **Cache** answers per value.
4. **Failure.** The check can time out or fail. That must not block the user forever. Show "could not check", let them continue, and let the server decide at submit.

Always run cheap **sync rules first**: there is no point asking the server whether "a!" is free when usernames need three letters or digits.

### Worked example: latest wins

\`\`\`js
let latest = 0;
async function checkUsername(value, api, show) {
  const id = ++latest;              // this request's ticket
  show({ status: 'checking' });
  const taken = await api.isTaken(value);
  if (id !== latest) return;        // a newer request started: drop this answer
  show({ status: taken ? 'taken' : 'available' });
}
\`\`\`

1. Each call takes a ticket number before awaiting.
2. While the request is in flight, newer calls bump \`latest\`.
3. When the answer arrives, it is only shown if its ticket is still the latest. Older answers are ignored no matter when they arrive.

An \`AbortController\` goes one step further and cancels the stale request itself, saving bandwidth. The ticket check is still useful, because some APIs (and caches) cannot be aborted.

### Field status

An async field has more states than valid or invalid: \`invalid\` (a sync rule failed), \`pending\` (waiting for the debounce), \`checking\` (request in flight), \`taken\`, \`available\`, and \`unknown\` (the check failed). Each deserves its own UI: nothing, a spinner, an error, a check mark, a soft warning.

### Common mistakes

- Showing the last response to arrive instead of the response to the latest request.
- Calling the API before sync rules pass.
- Caching failures, so one network blip makes a username "unknown" forever.
- Disabling Submit while a check is pending with no timeout, so a slow API locks the form.
`, [
  quiz({
    slug: 'quiz-out-of-order',
    prompt: 'A user types `ada`, then `adam`. The check for `adam` returns "available" first; the check for `ada` returns "taken" a moment later. What should the field show?',
    options: [
      '"adam is available", because adam is the latest request',
      '"taken", because that response arrived last and the newest response always wins',
      'Both messages',
      'Nothing until the user types again',
    ],
    answer: 0,
    hints: ['Which value is in the input right now?'],
    explanation: 'The input contains "adam", so only the answer to the latest request is relevant. Showing the last response to arrive would label "adam" as taken based on a check for a different value.',
    skills: ['async-control-flow'],
  }),
  outputEx({
    slug: 'output-naive-race',
    prompt: 'A naive handler shows every response as it arrives. The fake API answers faster for longer names. Predict the output.',
    code: code`
      const isTaken = (name) => new Promise((resolve) =>
        setTimeout(() => resolve(name === 'ada'), 50 - name.length * 10));
      let shown = '';
      async function naive(name) {
        const taken = await isTaken(name);
        shown = name + ': ' + (taken ? 'taken' : 'available');
        console.log('show', shown);
      }
      naive('ada');
      naive('adam');
      setTimeout(() => console.log('final', shown), 100);`,
    hints: ['`ada` waits 20 ms, `adam` waits 10 ms.'],
    explanation: 'The request for "adam" resolves first (10 ms) and the one for "ada" resolves later (20 ms), so the naive handler ends on "ada: taken" even though the input says "adam". That final line is the bug that a latest-wins guard prevents.',
    skills: ['async-control-flow'],
  }),
  stepsEx({
    slug: 'worked-latest-wins',
    title: 'Tickets for requests',
    prompt: 'Using the ticket pattern (`const id = ++latest` before awaiting, `if (id !== latest) return` after), trace: type `ada` (request A), then `adam` (request B). B resolves first, then A.',
    steps: [
      { text: 'Request A takes ticket 1, so `latest = 1`. Request B takes ticket 2, so `latest = 2`. Both are in flight.',
        question: 'B resolves first. Is its answer shown?', options: ['Yes, because 2 === latest', 'No, because A started first', 'Only if A failed'], answer: 0 },
      { text: 'B\'s ticket (2) equals `latest` (2), so "adam: available" is shown.',
        question: 'Now A resolves with "taken". What happens?', options: ['It is dropped, because 1 !== 2', 'It replaces the message on screen', 'It throws an error'], answer: 0 },
      { text: 'A\'s ticket is stale, so its answer is ignored. The field keeps "adam: available".',
        question: 'The user deletes the "m" (request C for `ada`). What is latest now, and which answers can be shown?', options: ['latest = 3; only C\'s answer', 'latest = 1; A\'s old answer', 'latest = 2; B\'s answer stays'], answer: 0 },
      { text: 'C takes ticket 3. Only C\'s answer can be shown, even though A already checked the same value earlier. A cache keyed by value could answer C instantly, which is the next improvement.' },
    ],
    hints: ['Compare each response\'s ticket with `latest` at the moment it arrives.'],
    explanation: 'Tickets turn "which response is current?" into an integer comparison. The check happens after the await, so arrival order no longer matters, and adding a value cache on top avoids repeating checks the app has already done.',
    skills: ['async-control-flow'],
  }),
  tested({
    slug: 'check-username', title: 'Sync rules before the server', difficulty: 1,
    prompt: [
      'Export `async function checkUsername(name, api)`. Resolve to an error message or `null`:',
      '- shorter than 3 characters: `"Use at least 3 characters"`.',
      '- anything other than lowercase letters, digits, and `_`: `"Use lowercase letters, numbers, and _ only"`.',
      '- otherwise call `await api.isTaken(name)`: `"That username is taken"` when true, else `null`.',
      'Never call the API when a sync rule fails.',
    ].join('\n'),
    fn: 'checkUsername', params: 'name, api',
    starter: 'export async function checkUsername(name, api) {\n  // your code here\n}\n',
    sol: code`
      export async function checkUsername(name, api) {
        if (name.length < 3) return 'Use at least 3 characters';
        if (!/^[a-z0-9_]+$/.test(name)) return 'Use lowercase letters, numbers, and _ only';
        return (await api.isTaken(name)) ? 'That username is taken' : null;
      }`,
    pre: `const calls = []; const api = { isTaken: async (n) => { calls.push(n); return n === 'ada'; } };`,
    tests: [
      ['too short, no API call', `assert.equal(await mod.checkUsername('ad', api), 'Use at least 3 characters'); assert.deepStrictEqual(calls, []);`],
      ['bad characters, no API call', `assert.equal(await mod.checkUsername('Ada!', api), 'Use lowercase letters, numbers, and _ only'); assert.deepStrictEqual(calls, []);`],
      ['taken', `assert.equal(await mod.checkUsername('ada', api), 'That username is taken'); assert.deepStrictEqual(calls, ['ada']);`],
      ['available', `assert.equal(await mod.checkUsername('ada_99', api), null);`],
    ],
    hints: ['Return early from each sync check before the `await`.'],
    why: 'Cheap local rules filter out most bad input without a network round trip, and they give instant feedback. The server check only runs for values that could actually be accepted.',
    skills: ['async-control-flow', 'crud-validation'],
  }),
  tested({
    slug: 'latest-only', title: 'Wrap a check so stale answers are flagged',
    prompt: 'Export `latestOnly(fn)`. It returns an async wrapper with the same arguments. Each call awaits `fn(...args)` and resolves to `{ stale: false, value }` if no newer call started in the meantime, or `{ stale: true }` if one did. If `fn` rejects, the wrapper rejects too (stale or not).',
    fn: 'latestOnly', params: 'fn',
    sol: code`
      export function latestOnly(fn) {
        let latest = 0;
        return async (...args) => {
          const id = ++latest;
          const value = await fn(...args);
          return id === latest ? { stale: false, value } : { stale: true };
        };
      }`,
    pre: ASYNC_KIT,
    tests: [
      ['single call', `const w = mod.latestOnly(async (x) => x * 2); assert.deepStrictEqual(await w(4), { stale: false, value: 8 });`],
      ['older call resolving last is stale', `const d1 = deferred(); const d2 = deferred(); const q = [d1, d2];
const w = mod.latestOnly(() => q.shift().promise);
const p1 = w('ada'); const p2 = w('adam');
d2.resolve('available'); d1.resolve('taken');
assert.deepStrictEqual(await p2, { stale: false, value: 'available' });
assert.deepStrictEqual(await p1, { stale: true });`],
      ['older call resolving first is still stale', `const d1 = deferred(); const d2 = deferred(); const q = [d1, d2];
const w = mod.latestOnly(() => q.shift().promise);
const p1 = w(1); const p2 = w(2); d1.resolve('one');
assert.deepStrictEqual(await p1, { stale: true }); d2.resolve('two'); assert.deepStrictEqual(await p2, { stale: false, value: 'two' });`],
      ['passes arguments and propagates rejection', `const w = mod.latestOnly(async (a, b) => { if (b) throw new Error('down'); return a; });
assert.deepStrictEqual(await w('x'), { stale: false, value: 'x' }); await assert.rejects(w('x', true), /down/);`],
    ],
    hints: ['Keep a counter in the closure; take a ticket before awaiting.', "`const ticket = ++latest; const value = await fn(...args); return { stale: ticket !== latest, value };` Only the most recent call can come back with `stale: false`."],
    why: 'Staleness is decided by start order, not finish order: a call is stale as soon as any newer call has started, even if it finishes first. Wrapping the pattern once lets every async validator reuse it.',
    skills: ['async-control-flow', 'closures'],
  }),
  tested({
    slug: 'debounce-async', title: 'Debounce an async check',
    prompt: [
      'Export `debounceAsync(fn, ms, timers)`. Return a function that returns a promise. Each call restarts a timer of `ms` (use `timers.setTimeout`/`timers.clearTimeout`). When the timer finally fires, call `fn` once with the **last** call\'s arguments.',
      'Every caller from that burst gets a promise that settles with that one result (resolve or reject).',
    ].join('\n'),
    fn: 'debounceAsync', params: 'fn, ms, timers',
    sol: code`
      export function debounceAsync(fn, ms, timers) {
        let timer = null;
        let waiting = [];
        return (...args) => new Promise((resolve, reject) => {
          waiting.push({ resolve, reject });
          if (timer !== null) timers.clearTimeout(timer);
          timer = timers.setTimeout(() => {
            timer = null;
            const batch = waiting;
            waiting = [];
            Promise.resolve()
              .then(() => fn(...args))
              .then((v) => batch.forEach((w) => w.resolve(v)), (e) => batch.forEach((w) => w.reject(e)));
          }, ms);
        });
      }`,
    pre: ASYNC_KIT + `const t = fakeTimers(); const calls = []; const check = async (v) => { calls.push(v); return v + '!'; };`,
    tests: [
      ['one call per burst, with the last arguments', `const d = mod.debounceAsync(check, 300, t);
const a = d('a'); t.advance(100); const b = d('ad'); t.advance(100); const c = d('ada');
t.advance(299); assert.deepStrictEqual(calls, []); t.advance(1); await tick();
assert.deepStrictEqual(calls, ['ada']);
assert.deepStrictEqual(await Promise.all([a, b, c]), ['ada!', 'ada!', 'ada!']);`],
      ['separate bursts run separately', `const d = mod.debounceAsync(check, 100, t);
const a = d('x'); t.advance(100); await tick(); const b = d('y'); t.advance(100);
assert.equal(await a, 'x!'); assert.equal(await b, 'y!'); assert.deepStrictEqual(calls, ['x', 'y']);`],
      ['rejections reach every caller', `const d = mod.debounceAsync(async () => { throw new Error('offline'); }, 50, t);
const a = d(1); const b = d(2); t.advance(50);
await assert.rejects(a, /offline/); await assert.rejects(b, /offline/);`],
    ],
    hints: ['Collect each caller\'s `resolve`/`reject` in a list.', 'When the timer fires, take the current list and start a fresh one before calling `fn`.'],
    why: 'A debounced validator sends one request after the user pauses instead of one per keystroke. Settling every pending caller with the shared result means no promise is left hanging, which matters when a submit handler awaits the latest check.',
    skills: ['async-control-flow'],
  }),
  tested({
    slug: 'cached-check', title: 'Cache answers, share in-flight requests',
    prompt: [
      'Export `cachedCheck(check)`. Return an async function `(value) => result` that:',
      '- normalizes the key with `value.trim().toLowerCase()` and calls `check(key)`.',
      '- returns a cached result for a key that already succeeded, without calling `check`.',
      '- shares one in-flight promise between concurrent calls for the same key.',
      '- does **not** cache failures: after a rejection, the next call retries.',
    ].join('\n'),
    fn: 'cachedCheck', params: 'check',
    sol: code`
      export function cachedCheck(check) {
        const cache = new Map();
        return (value) => {
          const key = value.trim().toLowerCase();
          if (!cache.has(key)) {
            const p = Promise.resolve().then(() => check(key));
            cache.set(key, p);
            p.catch(() => cache.delete(key));
          }
          return cache.get(key);
        };
      }`,
    pre: ASYNC_KIT + `let calls = []; const check = async (k) => { calls.push(k); return k === 'ada'; };`,
    tests: [
      ['normalizes and caches', `const c = mod.cachedCheck(check);
assert.equal(await c('Ada '), true); assert.equal(await c('ada'), true); assert.equal(await c('bo'), false);
assert.deepStrictEqual(calls, ['ada', 'bo']);`],
      ['concurrent calls share one request', `const d = deferred(); let n = 0; const c = mod.cachedCheck(() => { n++; return d.promise; });
const a = c('x'); const b = c('X'); d.resolve('ok');
assert.deepStrictEqual(await Promise.all([a, b]), ['ok', 'ok']); assert.equal(n, 1);`],
      ['failures are retried', `let n = 0; const c = mod.cachedCheck(async () => { n++; if (n === 1) throw new Error('blip'); return 'fine'; });
await assert.rejects(c('x'), /blip/); assert.equal(await c('x'), 'fine'); assert.equal(n, 2);`],
    ],
    hints: ['Cache the promise, not the value; that handles in-flight sharing for free.', 'Attach a `catch` that deletes the key on failure.'],
    why: 'Caching the promise means a second call during the request waits on the same request instead of firing another. Removing rejected promises keeps one network blip from poisoning the cache, and normalizing the key matches how the server compares usernames.',
    skills: ['caching', 'async-control-flow'],
  }),
  drill({
    slug: 'async-field-status', title: 'Status and message for an async field',
    prompt: [
      'Export `asyncFieldStatus(f)` where `f` is `{ value, syncError, pending, inFlight, result, resultFor, failed }`. Return `{ status, message }`, checking in this order:',
      '1. `syncError`: `{ status: "invalid", message: syncError }`.',
      '2. `value` is empty: `{ status: "idle", message: null }`.',
      '3. `pending` (debounce waiting): `"pending"`, `null`. 4. `inFlight`: `"checking"`, `"Checking…"`.',
      '5. `resultFor !== value` (the stored result is for another value): `"pending"`, `null`.',
      '6. `failed`: `"unknown"`, `"We could not check this right now. You can still continue."`',
      '7. `result === "taken"`: `"taken"`, `"That username is taken"`; otherwise `"available"`, `"Available"`.',
    ].join('\n'),
    fn: 'asyncFieldStatus', params: 'f',
    sol: code`
      export function asyncFieldStatus(f) {
        if (f.syncError) return { status: 'invalid', message: f.syncError };
        if (!f.value) return { status: 'idle', message: null };
        if (f.pending) return { status: 'pending', message: null };
        if (f.inFlight) return { status: 'checking', message: 'Checking…' };
        if (f.resultFor !== f.value) return { status: 'pending', message: null };
        if (f.failed) return { status: 'unknown', message: 'We could not check this right now. You can still continue.' };
        if (f.result === 'taken') return { status: 'taken', message: 'That username is taken' };
        return { status: 'available', message: 'Available' };
      }`,
    cases: [
      [[{ value: 'a!', syncError: 'Too short' }], { status: 'invalid', message: 'Too short' }],
      [[{ value: '' }], { status: 'idle', message: null }],
      [[{ value: 'ada', inFlight: true }], { status: 'checking', message: 'Checking…' }],
      [[{ value: 'adam', result: 'taken', resultFor: 'ada' }], { status: 'pending', message: null }],
      [[{ value: 'ada', result: 'taken', resultFor: 'ada' }], { status: 'taken', message: 'That username is taken' }],
      [[{ value: 'ada', failed: true, resultFor: 'ada' }], { status: 'unknown', message: 'We could not check this right now. You can still continue.' }],
      [[{ value: 'ada_1', result: 'free', resultFor: 'ada_1' }], { status: 'available', message: 'Available' }],
    ],
    hints: ['The order of checks is the whole exercise: return at the first match.', "Write one `if` per rule in the prompt's order. A result only counts when `resultFor === value`, because an answer for an older value says nothing about the current one."],
    why: 'Deriving the status from facts, rather than storing it, prevents impossible combinations like "checking" with a stale "taken" message. Step 5 is the subtle one: a result that belongs to a different value must never be shown.',
    skills: ['forms', 'async-control-flow'],
  }),
  tested({
    slug: 'check-timeout', title: 'Give up gracefully',
    prompt: [
      'Export `checkWithTimeout(check, value, ms, timers)`, returning a promise that resolves (never rejects) to:',
      '- `{ ok: true, result }` when `check(value)` resolves within `ms`.',
      '- `{ ok: false, reason: "timeout" }` when `ms` passes first (a later answer is ignored).',
      '- `{ ok: false, reason: "network" }` when `check` rejects first.',
      'Clear the timer once the check settles.',
    ].join('\n'),
    fn: 'checkWithTimeout', params: 'check, value, ms, timers',
    sol: code`
      export function checkWithTimeout(check, value, ms, timers) {
        return new Promise((resolve) => {
          let done = false;
          const finish = (r) => { if (!done) { done = true; resolve(r); } };
          const timer = timers.setTimeout(() => finish({ ok: false, reason: 'timeout' }), ms);
          Promise.resolve()
            .then(() => check(value))
            .then(
              (result) => { timers.clearTimeout(timer); finish({ ok: true, result }); },
              () => { timers.clearTimeout(timer); finish({ ok: false, reason: 'network' }); },
            );
        });
      }`,
    pre: ASYNC_KIT + `const t = fakeTimers();`,
    tests: [
      ['fast answer', `const r = mod.checkWithTimeout(async (v) => v === 'ada', 'ada', 1000, t); assert.deepStrictEqual(await r, { ok: true, result: true }); assert.equal(t.pending(), 0, 'clear the timer');`],
      ['timeout wins', `const d = deferred(); const r = mod.checkWithTimeout(() => d.promise, 'x', 500, t);
t.advance(500); assert.deepStrictEqual(await r, { ok: false, reason: 'timeout' }); d.resolve(true); await tick();`],
      ['network failure', `const r = mod.checkWithTimeout(async () => { throw new Error('offline'); }, 'x', 500, t);
assert.deepStrictEqual(await r, { ok: false, reason: 'network' }); assert.equal(t.pending(), 0);`],
    ],
    hints: ['A `done` flag makes sure only the first outcome counts.', "Start the timer with `timers.setTimeout`, and have both the timer and `check(value).then(...)` / `.catch(...)` call one `finish(outcome)` that does nothing after the first call and clears the timer."],
    why: 'An async validator is a convenience, not a gate. Resolving to a status instead of rejecting lets the field show a soft "could not check" message and lets the user continue, while the server re-checks on submit. Clearing the timer avoids stray work after the answer arrives.',
    skills: ['reliability', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-latest-wins', title: 'Latest wins',
    prompt: 'Arrange the lines so that only the answer to the latest request is shown.',
    lines: [
      'let latest = 0;',
      'async function validate(value, api, show) {',
      '  const id = ++latest;',
      '  const taken = await api.isTaken(value);',
      '  if (id !== latest) return;',
      "  show(taken ? 'taken' : 'available');",
      '}',
    ],
    distractors: ['  const id = latest;'],
    hints: ['The ticket must be taken before the await, and checked after it.'],
    explanation: 'Each call increments `latest` and keeps its own `id` before awaiting. After the await, a mismatch means a newer call has started, so the stale answer is dropped. The distractor reads `latest` without incrementing it, so every call shares a ticket and nothing is ever detected as stale.',
    skills: ['async-control-flow'],
  }),
  spotEx({
    slug: 'spot-ticket-overwrite', title: 'Stale answers still win',
    prompt: 'Typing `ada` then `adam` sometimes leaves "taken" on screen for `adam`, because the slow response for `ada` is shown last. Click the buggy line.',
    code: code`
      let latest = 0;
      async function validateUsername(value, api, show) {
        const id = ++latest;
        show('checking');
        const taken = await api.isTaken(value);
        latest = id;
        show(taken ? 'taken' : 'available');
      }`,
    bugLines: [6],
    hints: ['After the await, should the code change `latest` or compare against it?'],
    explanation: 'Line 6 overwrites `latest` with the old ticket instead of comparing. The stale request then looks current and its answer is shown. It should be `if (id !== latest) return;`.',
    skills: ['debugging', 'async-control-flow'],
  }),
  matchEx({
    slug: 'match-async-tools', title: 'Async validation tools',
    prompt: 'Match each technique with the problem it solves.',
    pairs: [
      ['Debounce', 'One request per keystroke'],
      ['Request tickets', 'Old answers arriving after new ones'],
      ['AbortController', 'Bandwidth spent on requests nobody needs'],
      ['Value cache', 'Re-checking a value already checked'],
      ['Timeout with soft failure', 'A slow API locking the form'],
    ],
    hints: ['Two of these deal with stale requests in different ways.'],
    explanation: 'Debounce reduces request count, tickets ignore stale answers, and aborting cancels stale requests outright. A cache skips repeated work, and a timeout with a soft failure keeps a slow dependency from blocking the user.',
    skills: ['async-control-flow'],
  }),
  ...asyncChecksExtras,
  tested({
    slug: 'async-field', title: 'Challenge: a complete async field', difficulty: 3,
    prompt: [
      'Export `createAsyncField({ syncRule, check, delay, timers })`. `syncRule(value)` returns a message or `null`; `check(value)` returns a promise of `true` (taken) or `false`. Return `{ input(value), getState() }`. State is `{ value, status, message }`, starting as `{ value: "", status: "idle", message: null }`.',
      '`input(value)`: set `value`, cancel any pending debounce timer, and mark in-flight checks stale. Then:',
      '- empty value: `status: "idle"`, `message: null`.',
      '- `syncRule` fails: `"invalid"` with its message.',
      '- a cached result for this value exists: show it immediately (`"taken"` / `"That username is taken"`, or `"available"` / `null`).',
      '- otherwise `"pending"`, `null`, and schedule the check after `delay` ms. When the timer fires: `"checking"`, `null`, call `check`. When it resolves and is still the latest: cache it and show it. If it rejects and is still latest: `"unknown"`, `"Could not check right now"` (do not cache).',
    ].join('\n'),
    fn: 'createAsyncField', params: '{ syncRule, check, delay, timers }',
    sol: code`
      export function createAsyncField({ syncRule, check, delay, timers }) {
        let state = { value: '', status: 'idle', message: null };
        let timer = null;
        let latest = 0;
        const cache = new Map();
        const set = (patch) => { state = { ...state, ...patch }; };
        const show = (taken) => set(taken ? { status: 'taken', message: 'That username is taken' } : { status: 'available', message: null });
        return {
          getState: () => state,
          input(value) {
            const id = ++latest;
            if (timer !== null) { timers.clearTimeout(timer); timer = null; }
            set({ value });
            if (value === '') return set({ status: 'idle', message: null });
            const err = syncRule(value);
            if (err) return set({ status: 'invalid', message: err });
            if (cache.has(value)) return show(cache.get(value));
            set({ status: 'pending', message: null });
            timer = timers.setTimeout(() => {
              timer = null;
              set({ status: 'checking', message: null });
              Promise.resolve()
                .then(() => check(value))
                .then(
                  (taken) => { if (id !== latest) return; cache.set(value, taken); show(taken); },
                  () => { if (id !== latest) return; set({ status: 'unknown', message: 'Could not check right now' }); },
                );
            }, delay);
          },
        };
      }`,
    pre: ASYNC_KIT + `const t = fakeTimers(); const pend = new Map(); const calls = [];
const check = (v) => { calls.push(v); const d = deferred(); pend.set(v, d); return d.promise; };
const syncRule = (v) => (v.length < 3 ? 'Use at least 3 characters' : null);
const make = () => mod.createAsyncField({ syncRule, check, delay: 300, timers: t });`,
    tests: [
      ['sync errors never reach the server', `const f = make(); f.input('ad'); t.advance(1000);
assert.deepStrictEqual(f.getState(), { value: 'ad', status: 'invalid', message: 'Use at least 3 characters' }); assert.deepStrictEqual(calls, []);`],
      ['debounce, check, then result', `const f = make(); f.input('ada'); assert.equal(f.getState().status, 'pending');
t.advance(300); assert.equal(f.getState().status, 'checking'); await tick(); assert.deepStrictEqual(calls, ['ada']);
pend.get('ada').resolve(true); await tick(); await tick();
assert.deepStrictEqual(f.getState(), { value: 'ada', status: 'taken', message: 'That username is taken' });`],
      ['a burst only checks the last value', `const f = make(); f.input('ada'); t.advance(100); f.input('adam'); t.advance(300); await tick();
assert.deepStrictEqual(calls, ['adam']);`],
      ['stale responses are ignored', `const f = make(); f.input('ada'); t.advance(300); await tick(); f.input('adam'); t.advance(300); await tick();
pend.get('adam').resolve(false); await tick(); await tick(); pend.get('ada').resolve(true); await tick(); await tick();
assert.deepStrictEqual(f.getState(), { value: 'adam', status: 'available', message: null });`],
      ['cached answers are instant', `const f = make(); f.input('ada'); t.advance(300); await tick(); pend.get('ada').resolve(true); await tick(); await tick();
f.input('adam'); f.input('ada'); assert.deepStrictEqual(f.getState(), { value: 'ada', status: 'taken', message: 'That username is taken' });
assert.equal(t.pending(), 0, 'no check should be scheduled for a cached value');`],
      ['failures show unknown and are not cached', `const f = make(); f.input('bob'); t.advance(300); await tick(); pend.get('bob').reject(new Error('down')); await tick(); await tick();
assert.deepStrictEqual(f.getState(), { value: 'bob', status: 'unknown', message: 'Could not check right now' });
f.input('bobb'); f.input('bob'); assert.equal(f.getState().status, 'pending');`],
      ['clearing the field goes idle and cancels', `const f = make(); f.input('ada'); f.input(''); t.advance(300);
assert.deepStrictEqual(f.getState(), { value: '', status: 'idle', message: null }); assert.deepStrictEqual(calls, []);`],
    ],
    hints: ['Take a ticket at the start of every `input`, including ones that never call the server, so older checks become stale.', 'Clear the debounce timer before deciding what to do with the new value.', 'Check the cache before scheduling; cache only successful results.'],
    why: 'This combines every technique from the lesson: sync rules first, debounce, tickets for stale responses, a value cache, and a soft failure state. Taking a ticket on every input is the key detail, since even an input that ends in "invalid" or "idle" must make older in-flight checks irrelevant.',
    skills: ['async-control-flow', 'forms'],
  }),
  drill({
    slug: 'displayed-results', title: 'Replay a race on paper',
    prompt: [
      'Export `displayedResults(requests)`. Each request is `{ value, sentAt, arrivesAt, taken }`, listed in sending order (`sentAt` increasing). Simulate a latest-wins field: process arrivals in `arrivesAt` order (ties keep sending order). A response is shown only if no later request was sent before it arrived (a request sent at the exact arrival time does not count).',
      'Return the list of shown strings, `"<value>: taken"` or `"<value>: available"`, in display order.',
    ].join('\n'),
    fn: 'displayedResults', params: 'requests',
    sol: code`
      export function displayedResults(requests) {
        const order = requests.map((r, i) => ({ ...r, i })).sort((a, b) => a.arrivesAt - b.arrivesAt || a.i - b.i);
        const out = [];
        for (const r of order) {
          const newer = requests.some((o, j) => j > r.i && o.sentAt < r.arrivesAt);
          if (!newer) out.push(r.value + ': ' + (r.taken ? 'taken' : 'available'));
        }
        return out;
      }`,
    cases: [
      [[[{ value: 'ada', sentAt: 0, arrivesAt: 50, taken: true }, { value: 'adam', sentAt: 10, arrivesAt: 30, taken: false }]], ['adam: available']],
      [[[{ value: 'ada', sentAt: 0, arrivesAt: 5, taken: true }, { value: 'adam', sentAt: 10, arrivesAt: 30, taken: false }]], ['ada: taken', 'adam: available']],
      [[[{ value: 'a1', sentAt: 0, arrivesAt: 100, taken: false }, { value: 'a12', sentAt: 20, arrivesAt: 90, taken: true }, { value: 'a123', sentAt: 40, arrivesAt: 60, taken: false }]], ['a123: available']],
      [[[{ value: 'x', sentAt: 0, arrivesAt: 10, taken: false }, { value: 'xy', sentAt: 10, arrivesAt: 20, taken: false }]], ['x: available', 'xy: available']],
    ],
    hints: ['Sort a copy by arrival, remembering each request\'s sending index.', 'A response is stale if any request with a higher index was sent before it arrived.'],
    why: 'Replaying timelines on paper is how you reason about races before you write async code. The rule is the ticket check stated in time: an answer is only useful if no newer request existed when it arrived.',
    skills: ['async-control-flow'],
    reviewOf: `${C}/async-checks/async-field`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const serverErrors = lesson('server-errors', 'Server Validation and Error Mapping', `
## The server always decides

Client-side validation is for speed and kindness. It is **not** protection: anyone can skip your JavaScript and post directly to the API. The server validates again, and some rules (unique email, stock left, coupon expired) can only be checked there. So every form needs a path for **server errors**.

A typical failed response is \`422 Unprocessable Content\` (or \`400\`) with a body that says which fields failed. Formats vary. A common one follows the RFC 9457 problem-details style, using JSON Pointers to name fields:

\`\`\`json
{
  "title": "Your request has validation errors",
  "errors": [
    { "pointer": "/email", "detail": "This email is already registered" },
    { "pointer": "/items/1/qty", "detail": "Only 2 left in stock" },
    { "pointer": "/coupon_code", "detail": "Coupon expired" }
  ]
}
\`\`\`

### Worked example: mapping it onto the form

1. Convert each pointer to the form's dotted path: \`/items/1/qty\` becomes \`items.1.qty\`.
2. If the path is a field the form knows, store the message as that field's error. Otherwise (for example, \`coupon_code\` when the form calls it \`coupon\`), show it as a **form-level** error so it is never lost.
3. Keep the user's values. A failed submit must never clear the form.
4. When the user edits a field that has a server error, drop that error: the server judged the old value, not the new one.

### Not every failure is about fields

- \`409 Conflict\`: someone else changed the record; offer to review their changes.
- \`401\`: the session expired; keep the draft and ask the user to sign in.
- \`429\`: too many attempts; say when to try again.
- \`5xx\` or a network error: "Something went wrong on our side", keep everything, offer retry.

### Common mistakes

- Resetting the form after any error.
- Dropping errors for fields the form does not recognize.
- Leaving a server error on screen after the user changed the value it was about.
- Showing raw server text that contains internal names or stack traces.
`, [
  flashcard({
    slug: 'card-why-server-validate',
    front: 'If the client already validates, why must the server validate again?',
    back: 'Client code can be skipped or modified, so it is not a security boundary. Some rules also need server data: uniqueness, stock, permissions, and expiry.',
    explanation: 'Client validation is a user-experience feature; server validation is the source of truth.',
    skills: ['crud-validation'],
  }),
  quiz({
    slug: 'quiz-keep-values',
    prompt: 'The server rejects a long signup form with "This email is already registered". What should happen to the other fields the user filled in?',
    options: [
      'Keep every value; show the error on the email field',
      'Clear the form so the user starts fresh',
      'Clear only the password fields and reset the rest to their initial values',
      'Redirect to a generic error page',
    ],
    answer: 0,
    hints: ['How would you feel retyping 15 fields?'],
    explanation: 'The user should only have to fix the one problem. Keeping values and attaching the message to the email field lets them correct it and resubmit. Some apps clear password fields for security, but that should be a deliberate, explained choice, not the default.',
  }),
  stepsEx({
    slug: 'worked-map-problem',
    title: 'From a 422 body to field errors',
    prompt: 'The form has fields `email`, `items.0.qty`, `items.1.qty`, and `coupon`. The server answers 422 with pointers `/email`, `/items/1/qty`, and `/coupon_code`.',
    steps: [
      { text: 'Start by converting pointers to dotted paths. A JSON Pointer is a list of `/`-separated tokens.',
        question: 'What does `/items/1/qty` become?', options: ['`items.1.qty`', '`items[1].qty`', '`/items.1.qty`'], answer: 0 },
      { text: '`/email` becomes `email` and `/items/1/qty` becomes `items.1.qty`. Both are fields the form knows.',
        question: 'What about `coupon_code`, which is not a form field name?', options: ['Show it as a form-level error', 'Drop it silently', 'Attach it to the first field'], answer: 0 },
      { text: 'Unknown paths become form-level errors, shown in the summary, so the user still learns the coupon expired. (A better fix is aligning names, but the fallback guarantees nothing is lost.)',
        question: 'The user now edits the email. What happens to the email server error?', options: ['It is removed, because it described the old value', 'It stays until the next submit, even after the user edits it', 'All server errors are removed'], answer: 0 },
      { text: 'Editing a field clears only that field\'s server error. The quantity and coupon messages stay until those fields change or the next submit returns a fresh answer.' },
    ],
    hints: ['Every server message must land somewhere visible.'],
    explanation: 'Mapping server errors is path conversion plus a fallback bucket. Clearing a field\'s server error on edit keeps messages truthful, because the server only judged the value that was submitted.',
    skills: ['error-contracts', 'forms'],
  }),
  drill({
    slug: 'pointer-to-path', title: 'JSON Pointer to a field path', difficulty: 1,
    prompt: 'Export `pointerToPath(pointer)`. A JSON Pointer is `""` (the whole document) or a string of `/`-prefixed tokens. Return the tokens joined with `.`. Unescape each token: `~1` becomes `/` and `~0` becomes `~` (in that order).',
    fn: 'pointerToPath', params: 'pointer',
    sol: code`
      export function pointerToPath(pointer) {
        if (pointer === '') return '';
        return pointer.slice(1).split('/').map((t) => t.replace(/~1/g, '/').replace(/~0/g, '~')).join('.');
      }`,
    cases: [
      [['/email'], 'email'],
      [['/items/1/qty'], 'items.1.qty'],
      [[''], ''],
      [['/a~1b'], 'a/b'],
      [['/m~0n'], 'm~n'],
      [['/address/postal_code'], 'address.postal_code'],
    ],
    hints: ['Drop the leading slash, split on `/`, unescape, join.'],
    why: 'JSON Pointer (RFC 6901) is the standard way problem-details responses name a location in the request. Converting to the form\'s dotted names lets server errors use the same lookup as client errors. Unescaping `~1` before `~0` is required by the spec.',
    skills: ['error-contracts'],
  }),
  drill({
    slug: 'map-server-errors', title: 'Field errors and form errors',
    prompt: 'Export `mapServerErrors(body, fields)`. `body.errors` is a list of `{ pointer, detail }`; `fields` lists the form\'s dotted field names. Return `{ fieldErrors, formErrors }`: each known path gets its first `detail` in `fieldErrors`; details for unknown paths (or the empty pointer) go to the `formErrors` list in order. If `body.errors` is missing, use `body.detail` (when present) as the only form error.',
    fn: 'mapServerErrors', params: 'body, fields',
    sol: code`
      const toPath = (p) => (p === '' ? '' : p.slice(1).split('/').map((t) => t.replace(/~1/g, '/').replace(/~0/g, '~')).join('.'));
      export function mapServerErrors(body, fields) {
        const fieldErrors = {};
        const formErrors = [];
        if (!Array.isArray(body.errors)) {
          if (body.detail) formErrors.push(body.detail);
          return { fieldErrors, formErrors };
        }
        for (const { pointer, detail } of body.errors) {
          const path = toPath(pointer ?? '');
          if (fields.includes(path)) { if (!(path in fieldErrors)) fieldErrors[path] = detail; }
          else formErrors.push(detail);
        }
        return { fieldErrors, formErrors };
      }`,
    cases: [
      [[{ errors: [{ pointer: '/email', detail: 'This email is already registered' }, { pointer: '/items/1/qty', detail: 'Only 2 left in stock' }] }, ['email', 'items.0.qty', 'items.1.qty']],
        { fieldErrors: { email: 'This email is already registered', 'items.1.qty': 'Only 2 left in stock' }, formErrors: [] }],
      [[{ errors: [{ pointer: '/coupon_code', detail: 'Coupon expired' }, { pointer: '', detail: 'Basket changed' }] }, ['coupon']],
        { fieldErrors: {}, formErrors: ['Coupon expired', 'Basket changed'] }],
      [[{ errors: [{ pointer: '/email', detail: 'First' }, { pointer: '/email', detail: 'Second' }] }, ['email']],
        { fieldErrors: { email: 'First' }, formErrors: [] }],
      [[{ detail: 'Validation failed' }, ['email']], { fieldErrors: {}, formErrors: ['Validation failed'] }],
    ],
    hints: ['Convert the pointer, then decide between the two buckets.', "Turn `/items/0/qty` into `items.0.qty`. A path in `fields` goes into `fieldErrors` (first detail wins); anything else, including an empty pointer, goes into `formErrors`."],
    why: 'The form-level bucket is the safety net: a renamed field or a rule that spans several fields still reaches the user. Keeping the first message per field matches how client errors are shown, so both sources look the same on screen.',
    skills: ['error-contracts', 'forms'],
  }),
  drill({
    slug: 'response-outcome', title: 'Classify a submit response',
    prompt: [
      'Export `submitOutcome(status, body, headers)`. Return:',
      '- 200 or 201: `{ kind: "success", data: body }`.',
      '- 400 or 422: `{ kind: "invalid", errors: body.errors ?? [] }`.',
      '- 401: `{ kind: "auth", message: "Your session has ended. Sign in again; your answers are kept." }`.',
      '- 409: `{ kind: "conflict", message: "Someone else changed this. Review their changes before saving." }`.',
      '- 429: `{ kind: "rate-limited", retryAfter: Number(headers["retry-after"] ?? 60) }`.',
      '- any other status from 500 up: `{ kind: "server", message: "Something went wrong on our side. Your answers are kept; please try again." }`.',
      '- anything else: `{ kind: "unexpected", status }`.',
    ].join('\n'),
    fn: 'submitOutcome', params: 'status, body, headers',
    sol: code`
      export function submitOutcome(status, body, headers) {
        if (status === 200 || status === 201) return { kind: 'success', data: body };
        if (status === 400 || status === 422) return { kind: 'invalid', errors: body.errors ?? [] };
        if (status === 401) return { kind: 'auth', message: 'Your session has ended. Sign in again; your answers are kept.' };
        if (status === 409) return { kind: 'conflict', message: 'Someone else changed this. Review their changes before saving.' };
        if (status === 429) return { kind: 'rate-limited', retryAfter: Number(headers['retry-after'] ?? 60) };
        if (status >= 500) return { kind: 'server', message: 'Something went wrong on our side. Your answers are kept; please try again.' };
        return { kind: 'unexpected', status };
      }`,
    cases: [
      [[201, { id: 7 }, {}], { kind: 'success', data: { id: 7 } }],
      [[422, { errors: [{ pointer: '/email', detail: 'Taken' }] }, {}], { kind: 'invalid', errors: [{ pointer: '/email', detail: 'Taken' }] }],
      [[400, {}, {}], { kind: 'invalid', errors: [] }],
      [[409, {}, {}], { kind: 'conflict', message: 'Someone else changed this. Review their changes before saving.' }],
      [[429, {}, { 'retry-after': '30' }], { kind: 'rate-limited', retryAfter: 30 }],
      [[503, {}, {}], { kind: 'server', message: 'Something went wrong on our side. Your answers are kept; please try again.' }],
      [[404, {}, {}], { kind: 'unexpected', status: 404 }],
    ],
    hints: ['Check specific statuses first, then the 5xx range.', "Use a `switch` or `if` chain for 200/201, 400/422, 401 and the other listed statuses, then `status >= 500` for server errors, and a final fallback for anything else."],
    why: 'Each kind needs different UI: field errors, a sign-in prompt, a conflict review, a countdown, or a retry button. Classifying once keeps that decision out of components, and every message reassures the user that their answers are kept.',
    skills: ['http-semantics', 'error-contracts'],
  }),
  drill({
    slug: 'fresh-server-errors', title: 'Drop server errors for edited fields',
    prompt: 'Export `freshServerErrors(serverErrors, submitted, current)`. Keep a field\'s server error only while its current value still equals (`===`) the submitted value. The `_form` key is always kept. Return a new object.',
    fn: 'freshServerErrors', params: 'serverErrors, submitted, current',
    sol: code`
      export function freshServerErrors(serverErrors, submitted, current) {
        const out = {};
        for (const [field, msg] of Object.entries(serverErrors)) {
          if (field === '_form' || current[field] === submitted[field]) out[field] = msg;
        }
        return out;
      }`,
    cases: [
      [[{ email: 'Taken' }, { email: 'a@x.io' }, { email: 'a@x.io' }], { email: 'Taken' }],
      [[{ email: 'Taken' }, { email: 'a@x.io' }, { email: 'b@x.io' }], {}],
      [[{ email: 'Taken', _form: 'Try again' }, { email: 'a' }, { email: 'b' }], { _form: 'Try again' }],
      [[{ email: 'Taken', zip: 'Unknown zip' }, { email: 'a', zip: '1' }, { email: 'a', zip: '2' }], { email: 'Taken' }],
    ],
    hints: ['Compare current with submitted, not with initial.', "Build a new object: always copy `_form`, and copy a field's message only when `current[field] === submitted[field]`."],
    why: 'A server error is a statement about a specific submitted value. Once the user changes it, the message is unproven and can be wrong, so it should disappear. Changing a value back makes the old error true again, which this rule also handles.',
  }),
  drill({
    slug: 'merge-errors', title: 'Merge client and server errors',
    prompt: 'Export `mergeErrors(client, server)`. Both map fields to messages. A field\'s client error wins over its server error (it describes the current value). Keep server errors for other fields. Output keys: client keys first in their order, then remaining server keys in their order.',
    fn: 'mergeErrors', params: 'client, server',
    sol: code`
      export function mergeErrors(client, server) {
        const out = { ...client };
        for (const [k, v] of Object.entries(server)) if (!(k in out)) out[k] = v;
        return out;
      }`,
    cases: [
      [[{ email: 'Enter a valid email' }, { email: 'Taken', zip: 'Unknown' }], { email: 'Enter a valid email', zip: 'Unknown' }],
      [[{}, { _form: 'Try again' }], { _form: 'Try again' }],
      [[{ name: 'Required' }, {}], { name: 'Required' }],
    ],
    hints: ['Spread the client errors, then add server entries that are missing.', "`const out = { ...client }; for (const [k, v] of Object.entries(server)) if (!(k in out)) out[k] = v;` keeps the client message for a field that has both."],
    why: 'Client errors are recomputed on every change, so they always describe the current input. Server errors describe the submitted input, so they only fill gaps. A single merged map means the UI does not care where an error came from.',
  }),
  drill({
    slug: 'conflict-merge', title: 'Three-way merge after a 409',
    prompt: [
      'The server answered 409: someone saved the record while you were editing. Export `threeWayMerge(base, mine, theirs)` over flat objects with the same keys. For each key, in `base` key order:',
      '- only `theirs` changed it: take theirs. Only `mine` changed it: keep mine. Both changed it to the same value: take it.',
      '- both changed it to different values: keep mine in `merged` and add the key to `conflicts`.',
      'Return `{ merged, conflicts }`.',
    ].join('\n'),
    fn: 'threeWayMerge', params: 'base, mine, theirs',
    sol: code`
      export function threeWayMerge(base, mine, theirs) {
        const merged = {};
        const conflicts = [];
        for (const k of Object.keys(base)) {
          const m = mine[k] !== base[k];
          const t = theirs[k] !== base[k];
          if (m && t && mine[k] !== theirs[k]) { merged[k] = mine[k]; conflicts.push(k); }
          else if (t) merged[k] = theirs[k];
          else merged[k] = mine[k];
        }
        return { merged, conflicts };
      }`,
    cases: [
      [[{ title: 'A', body: 'x' }, { title: 'B', body: 'x' }, { title: 'A', body: 'y' }], { merged: { title: 'B', body: 'y' }, conflicts: [] }],
      [[{ title: 'A' }, { title: 'B' }, { title: 'C' }], { merged: { title: 'B' }, conflicts: ['title'] }],
      [[{ title: 'A' }, { title: 'B' }, { title: 'B' }], { merged: { title: 'B' }, conflicts: [] }],
      [[{ a: 1, b: 2 }, { a: 1, b: 2 }, { a: 1, b: 2 }], { merged: { a: 1, b: 2 }, conflicts: [] }],
    ],
    hints: ['For each key, ask two questions: did I change it, and did they?', "Changed means different from `base`. Only they changed it: take theirs. Only I did: keep mine. Both changed it to different values: that key is a conflict."],
    why: 'Most concurrent edits touch different fields, and a three-way merge against the common base applies both sides automatically. Only true conflicts need the user, which turns a scary "someone else saved" into a short review of the fields that actually clash.',
    skills: ['consistency'],
  }),
  tested({
    slug: 'submit-form', title: 'A submit function that handles every outcome',
    prompt: [
      'Export `async function submitForm(values, { validate, send })`. `validate(values)` returns client errors; `send(values)` resolves to `{ status, body }` or rejects on network failure. Resolve to:',
      '- client errors present: `{ ok: false, sent: false, fieldErrors: errors, formErrors: [] }` without calling `send`.',
      '- 200/201: `{ ok: true, data: body }`.',
      '- 422: `{ ok: false, sent: true, fieldErrors, formErrors }` where each `body.errors` entry `{ pointer, detail }` maps `"/a/b"` to `"a.b"` if that path is a key of `values`, else goes to `formErrors`.',
      '- any other status: `{ ok: false, sent: true, fieldErrors: {}, formErrors: ["Something went wrong. Please try again."] }`.',
      '- network failure: `{ ok: false, sent: false, fieldErrors: {}, formErrors: ["Check your connection and try again."] }`.',
    ].join('\n'),
    fn: 'submitForm', params: 'values, { validate, send }',
    starter: 'export async function submitForm(values, { validate, send }) {\n  // your code here\n}\n',
    sol: code`
      export async function submitForm(values, { validate, send }) {
        const errors = validate(values);
        if (Object.keys(errors).length) return { ok: false, sent: false, fieldErrors: errors, formErrors: [] };
        let res;
        try {
          res = await send(values);
        } catch {
          return { ok: false, sent: false, fieldErrors: {}, formErrors: ['Check your connection and try again.'] };
        }
        if (res.status === 200 || res.status === 201) return { ok: true, data: res.body };
        if (res.status === 422) {
          const fieldErrors = {};
          const formErrors = [];
          for (const { pointer, detail } of res.body.errors ?? []) {
            const path = pointer.slice(1).split('/').join('.');
            if (path in values && !(path in fieldErrors)) fieldErrors[path] = detail;
            else if (!(path in values)) formErrors.push(detail);
          }
          return { ok: false, sent: true, fieldErrors, formErrors };
        }
        return { ok: false, sent: true, fieldErrors: {}, formErrors: ['Something went wrong. Please try again.'] };
      }`,
    pre: `const noErrors = () => ({}); let sent = 0; const reply = (status, body) => async () => { sent++; return { status, body }; };`,
    tests: [
      ['client errors stop the send', `const r = await mod.submitForm({ email: '' }, { validate: () => ({ email: 'Required' }), send: reply(201, {}) });
assert.deepStrictEqual(r, { ok: false, sent: false, fieldErrors: { email: 'Required' }, formErrors: [] }); assert.equal(sent, 0);`],
      ['success', `assert.deepStrictEqual(await mod.submitForm({ email: 'a@x.io' }, { validate: noErrors, send: reply(201, { id: 1 }) }), { ok: true, data: { id: 1 } });`],
      ['422 mapped to fields and form', `const r = await mod.submitForm({ email: 'a@x.io', name: 'Ada' }, { validate: noErrors, send: reply(422, { errors: [{ pointer: '/email', detail: 'Taken' }, { pointer: '/plan', detail: 'Plan retired' }] }) });
assert.deepStrictEqual(r, { ok: false, sent: true, fieldErrors: { email: 'Taken' }, formErrors: ['Plan retired'] });`],
      ['server error', `assert.deepStrictEqual(await mod.submitForm({ a: 1 }, { validate: noErrors, send: reply(500, {}) }), { ok: false, sent: true, fieldErrors: {}, formErrors: ['Something went wrong. Please try again.'] });`],
      ['network failure', `const r = await mod.submitForm({ a: 1 }, { validate: noErrors, send: async () => { throw new TypeError('fetch failed'); } });
assert.deepStrictEqual(r, { ok: false, sent: false, fieldErrors: {}, formErrors: ['Check your connection and try again.'] });`],
    ],
    hints: ['Wrap only the `send` call in `try/catch`, so bugs in your own mapping are not reported as network errors.', "Return early with the client errors when `validate` finds any, so nothing is sent. After a successful `send`, map the status to the outcome outside the `try`."],
    why: 'One function turns every outcome into the same result shape, so the UI only has to render field errors and form errors. Note `sent`: after a network failure you cannot be sure the server did not receive the request, which matters for the double-submit protection in the next module.',
    skills: ['error-handling', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-pointer', title: 'Convert a JSON Pointer',
    prompt: 'Arrange the lines into `pointerToPath(pointer)`.',
    lines: [
      'function pointerToPath(pointer) {',
      "  if (pointer === '') return '';",
      "  const tokens = pointer.slice(1).split('/');",
      "  const clean = tokens.map((t) => t.replace(/~1/g, '/').replace(/~0/g, '~'));",
      "  return clean.join('.');",
      '}',
    ],
    distractors: ["  const tokens = pointer.split('/');"],
    hints: ['A pointer starts with `/`. What does splitting `"/email"` on `/` give?'],
    explanation: 'The leading slash must be removed before splitting, otherwise the first token is an empty string and the path starts with a dot. Unescaping happens per token, `~1` before `~0`, and the tokens are joined with dots.',
    skills: ['error-contracts'],
  }),
  spotEx({
    slug: 'spot-reset-on-error', title: 'The form empties itself',
    prompt: 'When the server says "This email is already registered", the error appears, but every field in the form is suddenly empty. Click the buggy line.',
    code: code`
      async function onSubmit(state, dispatch, send) {
        dispatch({ type: 'submitStart' });
        const res = await send(state.values);
        if (res.status === 201) {
          dispatch({ type: 'submitSuccess', data: res.body });
          return;
        }
        dispatch({ type: 'reset' });
        dispatch({ type: 'setErrors', errors: res.fieldErrors });
      }`,
    bugLines: [8],
    hints: ['Which dispatch throws the user\'s values away?'],
    explanation: 'Line 8 resets the form on any failure, wiping the values the user needs to correct and resubmit. Only the errors should change; dispatch a `submitFailed` action that keeps values and sets errors.',
    skills: ['debugging', 'forms'],
  }),
  fillEx({
    slug: 'fill-status-codes', title: 'Status codes for form submissions',
    prompt: 'Fill in the HTTP status code for each situation.',
    template: '// created a new record\nif (status === ___) showSuccess();\n// field validation failed\nif (status === ___) showFieldErrors(body.errors);\n// someone else saved first\nif (status === ___) offerConflictReview();\n// too many attempts; read Retry-After\nif (status === ___) waitAndRetry();',
    blanks: [['201'], ['422', '400'], ['409'], ['429']],
    hints: ['Created, Unprocessable Content, Conflict, Too Many Requests.'],
    explanation: '201 Created confirms a new record. 422 Unprocessable Content (or 400 in some APIs) carries field errors. 409 Conflict signals a concurrent change, and 429 Too Many Requests comes with a Retry-After header.',
    skills: ['http-semantics'],
  }),
  drill({
    slug: 'normalize-server-errors', title: 'Challenge: one shape for three error formats', difficulty: 3,
    prompt: [
      'Different backends report validation errors differently. Export `normalizeServerErrors(body)` returning `{ fields, form }`, where `fields` maps dotted paths to the first message and `form` lists form-level messages. Support:',
      '1. `{ errors: { field: [messages] } }` (Rails style). The key `base` is form-level. Keys may use brackets: `items[0].qty` and `items[0][qty]` both become `items.0.qty`.',
      '2. `{ errors: [{ pointer, detail }] }` (JSON Pointer). An empty pointer is form-level.',
      '3. `{ "invalid-params": [{ name, reason }] }`, with bracket names as in format 1.',
      'If no field or form messages were found, use `body.detail ?? body.message` as the only form message when present.',
    ].join('\n'),
    fn: 'normalizeServerErrors', params: 'body',
    sol: code`
      const fromBrackets = (name) => name.replace(/\\[(\\w+)\\]/g, '.$1').replace(/^\\./, '');
      const fromPointer = (p) => (p === '' ? '' : p.slice(1).split('/').map((t) => t.replace(/~1/g, '/').replace(/~0/g, '~')).join('.'));
      export function normalizeServerErrors(body) {
        const fields = {};
        const form = [];
        const add = (path, msg) => {
          if (path === '' || path === 'base') form.push(msg);
          else if (!(path in fields)) fields[path] = msg;
        };
        if (Array.isArray(body.errors)) {
          for (const e of body.errors) add(fromPointer(e.pointer ?? ''), e.detail);
        } else if (body.errors && typeof body.errors === 'object') {
          for (const [key, msgs] of Object.entries(body.errors)) {
            const list = Array.isArray(msgs) ? msgs : [msgs];
            if (key === 'base') list.forEach((m) => form.push(m));
            else if (list.length) add(fromBrackets(key), list[0]);
          }
        }
        for (const p of body['invalid-params'] ?? []) add(fromBrackets(p.name), p.reason);
        if (!form.length && !Object.keys(fields).length) {
          const fallback = body.detail ?? body.message;
          if (fallback) form.push(fallback);
        }
        return { fields, form };
      }`,
    cases: [
      [[{ errors: { email: ['has already been taken', 'is too long'], base: ['Account is locked'] } }],
        { fields: { email: 'has already been taken' }, form: ['Account is locked'] }],
      [[{ errors: { 'items[0][qty]': ['must be positive'], 'items[1].qty': ['too many'] } }],
        { fields: { 'items.0.qty': 'must be positive', 'items.1.qty': 'too many' }, form: [] }],
      [[{ errors: [{ pointer: '/address/zip', detail: 'Unknown postcode' }, { pointer: '', detail: 'Basket changed' }] }],
        { fields: { 'address.zip': 'Unknown postcode' }, form: ['Basket changed'] }],
      [[{ type: 'about:blank', title: 'Invalid', 'invalid-params': [{ name: 'items[2].sku', reason: 'Discontinued' }] }],
        { fields: { 'items.2.sku': 'Discontinued' }, form: [] }],
      [[{ message: 'Request could not be processed' }], { fields: {}, form: ['Request could not be processed'] }],
      [[{ errors: { name: [] }, detail: 'Validation failed' }], { fields: {}, form: ['Validation failed'] }],
    ],
    hints: ['Write one `add(path, message)` helper that handles form-level paths and first-message-wins.', 'A regex replaces `[x]` with `.x`; then strip a leading dot.', 'Check `Array.isArray(body.errors)` before treating it as an object.'],
    why: 'An adapter that turns every backend\'s format into one shape lets the rest of the form code stay ignorant of the API. The pieces are the same as before: path conversion, a form-level bucket, and first-message-wins, applied per format.',
    skills: ['error-contracts', 'data-transformation'],
  }),
  drill({
    slug: 'bracket-paths', title: 'Bracket names to dotted paths',
    prompt: 'Many servers and HTML forms name nested fields with brackets. Export `bracketToPath(name)`: `"items[0][qty]"` and `"items[0].qty"` become `"items.0.qty"`, `"user[address][city]"` becomes `"user.address.city"`, and a name without brackets is unchanged. Also accept a trailing `[]` by dropping it (`"tags[]"` becomes `"tags"`).',
    fn: 'bracketToPath', params: 'name',
    sol: code`
      export function bracketToPath(name) {
        return name.replace(/\\[\\]$/, '').replace(/\\[(\\w+)\\]/g, '.$1').replace(/^\\./, '');
      }`,
    cases: [
      [['items[0][qty]'], 'items.0.qty'],
      [['items[0].qty'], 'items.0.qty'],
      [['user[address][city]'], 'user.address.city'],
      [['email'], 'email'],
      [['tags[]'], 'tags'],
    ],
    hints: ['Handle the trailing `[]` first, then replace each `[word]` with `.word`.', "After the trailing `[]` is handled, `name.replace(/\\[([^\\]]*)\\]/g, '.$1')` turns every bracket segment into a dotted one, and dots that were already there stay."],
    why: 'Bracket notation comes from classic HTML form encoding (PHP and Rails parse it into nested objects). Normalizing it to the dotted paths your form uses means one error lookup works for every backend.',
    skills: ['regex-basics'],
    reviewOf: `${C}/server-errors/normalize-server-errors`,
  }),
]);

export default module_('async-validation', 'Async & Server Validation', [asyncChecks, serverErrors]);
