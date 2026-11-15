import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, ASYNC_KIT } from './_kit.mjs';

const C = 'forms-ux/submission-wizards';

// ---------------------------------------------------------------- Lesson 1

const submission = lesson('submission-states', 'Submission States and Double-Submit Prevention', `
## Submitting is a little state machine

A form submission moves through a few clear states:

\`\`\`text
idle --submit--> submitting --ok--> success
                     |
                     +--fail--> error --submit--> submitting
\`\`\`

Model it as **one status field**, not a pile of booleans like \`isLoading\`, \`isError\`, and \`isDone\`, which can contradict each other (loading *and* done?). The UI is derived from the status: the button label ("Save" / "Saving…" / "Saved" / "Try again"), whether it is disabled, a spinner, and \`aria-busy\` on the form.

### Double submits

Users double-click. Networks are slow. The Enter key submits even when the button looks disabled. A disabled button **reduces** double submits but does not prevent them: two clicks can land before the re-render, and Enter in a text field submits the form directly. Two layers of defence work together:

1. **An in-flight guard in the handler.** While a submission is pending, further calls are ignored (or get the same promise back).
2. **An idempotency key.** The client generates a unique key per logical submission and sends it as a header. The server remembers keys it has processed and replays the stored response for a repeat instead of creating a second order. Retrying after a network error reuses the **same** key; a new submission (after success, or after the user changes the data) gets a **new** one.

### Worked example: a guarded handler

\`\`\`js
let inFlight = false;
async function onSubmit(values) {
  if (inFlight) return;          // second click: ignore
  inFlight = true;
  try {
    await send(values);
  } finally {
    inFlight = false;            // always release, even on error
  }
}
\`\`\`

1. The flag is checked and set **synchronously**, before any \`await\`, so a second click in the same tick sees \`true\`.
2. \`finally\` releases the guard whether \`send\` resolves or throws. Without it, one failure would block the form forever.

### Common mistakes

- Relying only on \`disabled\`, so a fast double-click or Enter still sends twice.
- Releasing the guard only on success.
- Generating a new idempotency key for a retry, which defeats the point.
- Clearing the form on error, or keeping it filled after success with no confirmation.
`, [
  quiz({
    slug: 'quiz-disabled-not-enough',
    prompt: 'The Pay button gets `disabled` while the payment request is pending. Why can a customer still be charged twice?',
    options: [
      'Two clicks can land before the re-render, Enter can submit the form, and a retried request can arrive twice',
      'Disabled buttons still fire click events in every browser',
      'Because `disabled` only works on links',
      'It cannot happen once the button is disabled',
    ],
    answer: 0,
    hints: ['Think about timing and about other ways to submit.'],
    explanation: 'Disabling happens after a render, so a fast double-click can slip through, and pressing Enter in a field submits without the button. Network retries can also deliver one request twice. An in-flight guard plus a server-side idempotency key closes all of these gaps.',
    skills: ['idempotency'],
  }),
  flashcard({
    slug: 'card-idempotency-key',
    front: 'What is an idempotency key, and when should a form reuse it?',
    back: 'A unique id sent with a submission so the server can recognize repeats and return the original result instead of acting twice. Reuse it when retrying the same submission (after a timeout or network error); create a new one for a new submission.',
    explanation: 'The key identifies the user\'s intent, not the HTTP request, so retries of one intent share it.',
    skills: ['idempotency'],
  }),
  stepsEx({
    slug: 'worked-double-click',
    title: 'A double-click, millisecond by millisecond',
    prompt: 'A "Place order" handler has no guard. The user double-clicks: click A at 0 ms, click B at 80 ms. The request takes 600 ms and the button only re-renders as disabled at 120 ms.',
    steps: [
      { text: 'At 0 ms, click A calls `send(order)`. The status becomes `"submitting"`, but React (or any renderer) has not repainted yet.',
        question: 'At 80 ms, click B arrives. What happens?', options: ['A second `send(order)` runs', 'The browser ignores it because the status changed', 'It waits for A to finish'], answer: 0 },
      { text: 'The button is still enabled on screen at 80 ms, so click B sends a second order. The server creates two orders.',
        question: 'Which change stops click B from calling `send` at all?', options: ['A synchronous in-flight flag checked at the top of the handler', 'A CSS `pointer-events: none` added after the response comes back', 'A longer request timeout'], answer: 0 },
      { text: 'With `if (inFlight) return; inFlight = true;` at the top, click B returns immediately: the flag was set synchronously during click A.',
        question: 'Click A\'s request times out and the app retries automatically. How does the server avoid a duplicate if the first request actually succeeded?', options: ['The retry carries the same idempotency key, so the server replays the stored response', 'The server checks the order total and rejects any second order with the same amount', 'It cannot be avoided'], answer: 0 },
      { text: 'The idempotency key covers the case the client cannot see: a request that succeeded on the server but whose response was lost. Guard on the client, deduplicate on the server.' },
    ],
    hints: ['Renders are not instant; handlers are.'],
    explanation: 'The client guard stops duplicate calls that the UI is too slow to prevent, and the server-side key handles duplicates caused by retries after an unknown outcome. Each covers a gap the other cannot.',
    skills: ['idempotency', 'async-control-flow'],
  }),
  drill({
    slug: 'submit-reducer', title: 'The submission state machine',
    prompt: [
      'Export `submitReducer(state, event)`. `state` is `{ status, error, attempts }` with status `"idle"`, `"submitting"`, `"success"`, or `"error"`. Events:',
      '- `{ type: "SUBMIT" }`: from any status except `"submitting"`, go to `"submitting"`, clear `error`, and add one to `attempts`. While submitting, return the same state.',
      '- `{ type: "RESOLVE" }`: only from `"submitting"`: `"success"`.',
      '- `{ type: "REJECT", message }`: only from `"submitting"`: `"error"` with `error: message`.',
      '- `{ type: "RESET" }`: `{ status: "idle", error: null, attempts: 0 }`.',
      'Any other event, or one that does not apply to the current status, returns the same state object.',
    ].join('\n'),
    fn: 'submitReducer', params: 'state, event',
    sol: code`
      export function submitReducer(state, event) {
        switch (event.type) {
          case 'SUBMIT':
            if (state.status === 'submitting') return state;
            return { status: 'submitting', error: null, attempts: state.attempts + 1 };
          case 'RESOLVE':
            return state.status === 'submitting' ? { ...state, status: 'success' } : state;
          case 'REJECT':
            return state.status === 'submitting' ? { ...state, status: 'error', error: event.message } : state;
          case 'RESET':
            return { status: 'idle', error: null, attempts: 0 };
          default:
            return state;
        }
      }`,
    cases: [
      [[{ status: 'idle', error: null, attempts: 0 }, { type: 'SUBMIT' }], { status: 'submitting', error: null, attempts: 1 }],
      [[{ status: 'submitting', error: null, attempts: 1 }, { type: 'SUBMIT' }], { status: 'submitting', error: null, attempts: 1 }],
      [[{ status: 'submitting', error: null, attempts: 1 }, { type: 'REJECT', message: 'Network error' }], { status: 'error', error: 'Network error', attempts: 1 }],
      [[{ status: 'error', error: 'Network error', attempts: 1 }, { type: 'SUBMIT' }], { status: 'submitting', error: null, attempts: 2 }],
      [[{ status: 'submitting', error: null, attempts: 2 }, { type: 'RESOLVE' }], { status: 'success', error: null, attempts: 2 }],
      [[{ status: 'idle', error: null, attempts: 0 }, { type: 'RESOLVE' }], { status: 'idle', error: null, attempts: 0 }],
      [[{ status: 'success', error: null, attempts: 2 }, { type: 'RESET' }], { status: 'idle', error: null, attempts: 0 }],
    ],
    hints: ['Guard each transition with the status it is allowed from.', "An event that is not allowed from the current status returns the same `state` unchanged; only `SUBMIT` increments `attempts`."],
    why: 'One status field with guarded transitions makes impossible states unrepresentable: you cannot be "success" and "submitting" at once, and a late RESOLVE after a RESET is ignored. Ignoring SUBMIT while submitting is the reducer-level half of double-submit protection.',
    skills: ['reducers', 'discriminated-unions'],
  }),
  drill({
    slug: 'button-props', title: 'Derive the submit button', difficulty: 1,
    prompt: 'Export `buttonProps(status, labels)`. `labels` maps statuses to button text and always has `idle`. Return `{ disabled, label, ariaBusy }`: disabled and busy only while `"submitting"`; the label is `labels[status]`, falling back to `labels.idle`.',
    fn: 'buttonProps', params: 'status, labels',
    sol: code`
      export function buttonProps(status, labels) {
        const busy = status === 'submitting';
        return { disabled: busy, label: labels[status] ?? labels.idle, ariaBusy: busy };
      }`,
    cases: [
      [['idle', { idle: 'Save', submitting: 'Saving…' }], { disabled: false, label: 'Save', ariaBusy: false }],
      [['submitting', { idle: 'Save', submitting: 'Saving…' }], { disabled: true, label: 'Saving…', ariaBusy: true }],
      [['error', { idle: 'Save', error: 'Try again' }], { disabled: false, label: 'Try again', ariaBusy: false }],
      [['success', { idle: 'Save' }], { disabled: false, label: 'Save', ariaBusy: false }],
    ],
    hints: ['`??` handles the missing-label fallback.'],
    why: 'Deriving every button property from the single status keeps them in sync. A label that changes to "Saving…" tells sighted users what is happening, and `aria-busy` does the same for assistive technology.',
  }),
  tested({
    slug: 'guard-submit', title: 'An in-flight guard',
    prompt: 'Export `guardSubmit(handler)`. Return a function that calls the async `handler(...args)` and returns its promise. While that promise is pending, further calls must not call `handler` again; they return the **same** promise. Once it settles (resolve or reject), the next call runs `handler` again.',
    fn: 'guardSubmit', params: 'handler',
    sol: code`
      export function guardSubmit(handler) {
        let inFlight = null;
        return (...args) => {
          if (inFlight) return inFlight;
          inFlight = Promise.resolve()
            .then(() => handler(...args))
            .finally(() => { inFlight = null; });
          return inFlight;
        };
      }`,
    pre: ASYNC_KIT,
    tests: [
      ['second call while pending reuses the promise', `const d = deferred(); let calls = 0; const g = mod.guardSubmit(() => { calls++; return d.promise; });
const a = g({ id: 1 }); const b = g({ id: 1 }); assert.equal(a, b, 'return the same promise'); d.resolve('ok');
assert.equal(await a, 'ok'); await tick(); assert.equal(calls, 1);`],
      ['runs again after it settles', `let calls = 0; const g = mod.guardSubmit(async (x) => { calls++; return x; });
assert.equal(await g(1), 1); assert.equal(await g(2), 2); assert.equal(calls, 2);`],
      ['a rejection releases the guard', `let calls = 0; const g = mod.guardSubmit(async () => { calls++; if (calls === 1) throw new Error('fail'); return 'second'; });
await assert.rejects(g(), /fail/); assert.equal(await g(), 'second');`],
    ],
    hints: ['Store the pending promise in the closure.', '`.finally` clears it whether the handler resolves or rejects.'],
    why: 'Returning the same promise means a second click gets the outcome of the first submission instead of being silently dropped, which helps callers that show a result. `finally` is the critical part: without it, one failure would lock the form permanently.',
    skills: ['async-control-flow', 'closures'],
  }),
  tested({
    slug: 'idempotent-submitter', title: 'Reuse the key on retry, renew it on change',
    prompt: [
      'Export `createSubmitter(send, makeKey)`. Return `{ submit(values) }`, an async function that calls `send(values, key)` and returns (or rethrows) its result.',
      '- Use a new key from `makeKey()` for the first submission, after a success, or when `values` differ from the last attempt (compare with `JSON.stringify`).',
      '- After a failure, a retry with the same values reuses the same key.',
    ].join('\n'),
    fn: 'createSubmitter', params: 'send, makeKey',
    sol: code`
      export function createSubmitter(send, makeKey) {
        let key = null;
        let last = null;
        return {
          async submit(values) {
            const json = JSON.stringify(values);
            if (key === null || json !== last) {
              key = makeKey();
              last = json;
            }
            const result = await send(values, key);
            key = null;
            last = null;
            return result;
          },
        };
      }`,
    pre: `let n = 0; const makeKey = () => 'k' + (++n); const log = [];
const flaky = (failures) => async (values, key) => { log.push(key); if (failures-- > 0) throw new Error('timeout'); return { ok: true, key }; };`,
    tests: [
      ['retry after failure reuses the key', `const s = mod.createSubmitter(flaky(1), makeKey);
await assert.rejects(s.submit({ total: 10 }), /timeout/); assert.deepStrictEqual(await s.submit({ total: 10 }), { ok: true, key: 'k1' });
assert.deepStrictEqual(log, ['k1', 'k1']);`],
      ['a new submission after success gets a new key', `const s = mod.createSubmitter(flaky(0), makeKey);
await s.submit({ total: 10 }); await s.submit({ total: 10 }); assert.deepStrictEqual(log, ['k1', 'k2']);`],
      ['changed values get a new key', `const s = mod.createSubmitter(flaky(1), makeKey);
await assert.rejects(s.submit({ total: 10 })); await s.submit({ total: 12 }); assert.deepStrictEqual(log, ['k1', 'k2']);`],
    ],
    hints: ['Remember the key and a JSON snapshot of the values it was made for.', 'Clear both after a success; keep both after a failure.'],
    why: 'The key represents one intent: "place this order". A retry of the same intent must carry the same key so the server can tell it is a repeat. Changing the order is a new intent, so it gets a new key, and so does a deliberate second submission after success.',
    skills: ['idempotency', 'closures'],
  }),
  drill({
    slug: 'can-leave', title: 'Warn before losing work', difficulty: 1,
    prompt: 'Export `leaveGuard({ dirty, status })`. Return `{ block: true, message: "Your changes are still being saved. Leave anyway?" }` while `"submitting"`; `{ block: true, message: "You have unsaved changes. Leave anyway?" }` when `dirty` and the status is not `"success"`; otherwise `{ block: false, message: null }`.',
    fn: 'leaveGuard', params: '{ dirty, status }',
    sol: code`
      export function leaveGuard({ dirty, status }) {
        if (status === 'submitting') return { block: true, message: 'Your changes are still being saved. Leave anyway?' };
        if (dirty && status !== 'success') return { block: true, message: 'You have unsaved changes. Leave anyway?' };
        return { block: false, message: null };
      }`,
    cases: [
      [[{ dirty: true, status: 'idle' }], { block: true, message: 'You have unsaved changes. Leave anyway?' }],
      [[{ dirty: false, status: 'submitting' }], { block: true, message: 'Your changes are still being saved. Leave anyway?' }],
      [[{ dirty: true, status: 'success' }], { block: false, message: null }],
      [[{ dirty: false, status: 'error' }], { block: false, message: null }],
      [[{ dirty: true, status: 'error' }], { block: true, message: 'You have unsaved changes. Leave anyway?' }],
    ],
    hints: ['Check the submitting case first.'],
    why: 'A browser `beforeunload` handler or a router guard uses exactly this decision. Leaving mid-save is risky even when nothing is dirty, and a failed save means the edits are still unsaved, so the guard must stay on after an error.',
  }),
  drill({
    slug: 'server-dedupe', title: 'The server side of idempotency',
    prompt: [
      'Export `processRequests(requests)`. Each request is `{ key, body }` (`key` may be `null`). Simulate a server creating orders with ids starting at 1, and return one response per request:',
      '- no key: create an order: `{ status: 201, id }`.',
      '- a new key: create an order, store its response for the key, return `{ status: 201, id }`.',
      '- a known key with the same body (compare `JSON.stringify`): replay the stored response with `replayed: true` added. No new order.',
      '- a known key with a different body: `{ status: 422, error: "Idempotency key reused with a different body" }`.',
    ].join('\n'),
    fn: 'processRequests', params: 'requests',
    sol: code`
      export function processRequests(requests) {
        const seen = new Map();
        let nextId = 1;
        return requests.map(({ key, body }) => {
          const json = JSON.stringify(body);
          if (key !== null && seen.has(key)) {
            const prev = seen.get(key);
            if (prev.json !== json) return { status: 422, error: 'Idempotency key reused with a different body' };
            return { ...prev.response, replayed: true };
          }
          const response = { status: 201, id: nextId++ };
          if (key !== null) seen.set(key, { json, response });
          return response;
        });
      }`,
    cases: [
      [[[{ key: 'k1', body: { sku: 'A' } }, { key: 'k1', body: { sku: 'A' } }]], [{ status: 201, id: 1 }, { status: 201, id: 1, replayed: true }]],
      [[[{ key: null, body: { sku: 'A' } }, { key: null, body: { sku: 'A' } }]], [{ status: 201, id: 1 }, { status: 201, id: 2 }]],
      [[[{ key: 'k1', body: { sku: 'A' } }, { key: 'k1', body: { sku: 'B' } }]], [{ status: 201, id: 1 }, { status: 422, error: 'Idempotency key reused with a different body' }]],
      [[[{ key: 'a', body: {} }, { key: 'b', body: {} }, { key: 'a', body: {} }]], [{ status: 201, id: 1 }, { status: 201, id: 2 }, { status: 201, id: 1, replayed: true }]],
    ],
    hints: ['A `Map` from key to `{ json, response }` is all the server needs.', "Requests without a key always create a new order. A repeated key with the same body replays the stored response; the same key with a different body is the conflict the prompt describes."],
    why: 'Replaying the stored response makes retries safe: the client gets the same order id it would have seen the first time. Rejecting a reused key with a different body catches client bugs that would otherwise turn a new order into a silent replay of an old one.',
    skills: ['idempotency'],
  }),
  parsonsEx({
    slug: 'parsons-guard', title: 'A guarded submit handler',
    prompt: 'Arrange the lines into a submit handler that ignores clicks while a request is in flight and always releases the guard.',
    lines: [
      'async function onSubmit(values) {',
      '  if (inFlight) return;',
      '  inFlight = true;',
      '  try {',
      '    await send(values);',
      '  } finally {',
      '    inFlight = false;',
      '  }',
      '}',
    ],
    distractors: ['  await Promise.resolve();'],
    hints: ['The flag must be set before the first `await`.'],
    explanation: 'The check and the assignment happen synchronously at the top, so a second click in the same tick is rejected. The `finally` block releases the guard on success and failure. Adding an `await` before setting the flag (the distractor) would open a window where two calls both pass the check.',
    skills: ['async-control-flow'],
  }),
  spotEx({
    slug: 'spot-guard-never-released', title: 'Submit stops working after one failure',
    prompt: 'After a single network error, clicking Submit does nothing at all, even when the network is back. Click the buggy line.',
    code: code`
      let inFlight = false;
      async function onSubmit(values, send, show) {
        if (inFlight) return;
        inFlight = true;
        const res = await send(values);
        inFlight = false;
        show(res);
      }`,
    bugLines: [5],
    hints: ['What happens to the rest of the function when `send` rejects?'],
    explanation: 'When `send` rejects, line 5 throws and line 6 never runs, so `inFlight` stays `true` forever. Wrap the call in `try { ... } finally { inFlight = false; }` so the guard is released on every path.',
    skills: ['debugging', 'error-handling'],
  }),
  matchEx({
    slug: 'match-status-ui', title: 'Status to UI',
    prompt: 'Match each submission status with the UI it should produce.',
    pairs: [
      ['idle', 'Enabled button with the normal label'],
      ['submitting', 'Disabled button, spinner, aria-busy'],
      ['success', 'Confirmation message or redirect'],
      ['error', 'Kept values, an error message, and a retry'],
    ],
    hints: ['Only one status disables the button.'],
    explanation: 'Each status maps to one clear UI. Submitting blocks further input to the button, success confirms or moves on, and error keeps everything the user typed while explaining what went wrong.',
  }),
  tested({
    slug: 'submission-controller', title: 'Challenge: a submission controller', difficulty: 3,
    prompt: [
      'Export `createSubmission({ send, makeKey, timers, successMs })`. Return `{ getState(), submit(values), reset() }`. State is `{ status, error, attempts }`, starting `idle`, `null`, `0`.',
      '- `submit(values)`: while `"submitting"`, return `null` synchronously (not a promise) and do nothing. Otherwise choose the key (reuse it only when retrying the same values, by `JSON.stringify`, after a failure; else `makeKey()`), set `"submitting"`, clear `error`, add one to `attempts`, and `await send(values, key)`.',
      '- On success: status `"success"`, forget the key, and resolve `{ ok: true, result }`. Then, after `successMs` ms, go back to `"idle"` (unless another submit or a reset happened first).',
      '- On failure: status `"error"`, `error` = the error\'s `message`, keep the key, resolve `{ ok: false, error: message }`.',
      '- `reset()`: back to the initial state, forget the key, and cancel a pending success timer.',
    ].join('\n'),
    fn: 'createSubmission', params: '{ send, makeKey, timers, successMs }',
    sol: code`
      export function createSubmission({ send, makeKey, timers, successMs }) {
        let state = { status: 'idle', error: null, attempts: 0 };
        let key = null;
        let last = null;
        let timer = null;
        const cancelTimer = () => { if (timer !== null) { timers.clearTimeout(timer); timer = null; } };
        return {
          getState: () => state,
          reset() {
            cancelTimer();
            key = null;
            last = null;
            state = { status: 'idle', error: null, attempts: 0 };
          },
          submit(values) {
            if (state.status === 'submitting') return null;
            return run(values);
          },
        };
        async function run(values) {
            cancelTimer();
            const json = JSON.stringify(values);
            if (key === null || json !== last) { key = makeKey(); last = json; }
            state = { status: 'submitting', error: null, attempts: state.attempts + 1 };
            try {
              const result = await send(values, key);
              key = null;
              last = null;
              state = { ...state, status: 'success' };
              timer = timers.setTimeout(() => { timer = null; state = { ...state, status: 'idle' }; }, successMs);
              return { ok: true, result };
            } catch (err) {
              state = { ...state, status: 'error', error: err.message };
              return { ok: false, error: err.message };
            }
        }
      }`,
    pre: ASYNC_KIT + `const t = fakeTimers(); let n = 0; const makeKey = () => 'k' + (++n); const sent = [];
const queue = []; const send = (values, key) => { sent.push(key); const d = deferred(); queue.push(d); return d.promise; };
const make = () => mod.createSubmission({ send, makeKey, timers: t, successMs: 2000 });`,
    tests: [
      ['double submit is ignored', `const s = make(); const a = s.submit({ x: 1 }); const b = s.submit({ x: 1 });
assert.equal(b, null, 'second submit while submitting returns null'); assert.equal(s.getState().status, 'submitting'); await tick();
assert.deepStrictEqual(sent, ['k1']); queue[0].resolve({ id: 9 });
assert.deepStrictEqual(await a, { ok: true, result: { id: 9 } }); assert.deepStrictEqual(s.getState(), { status: 'success', error: null, attempts: 1 });`],
      ['failure keeps the key for a retry', `const s = make(); const a = s.submit({ x: 1 }); await tick(); queue[0].reject(new Error('Network error'));
assert.deepStrictEqual(await a, { ok: false, error: 'Network error' }); assert.deepStrictEqual(s.getState(), { status: 'error', error: 'Network error', attempts: 1 });
const b = s.submit({ x: 1 }); assert.equal(s.getState().error, null); await tick(); queue[1].resolve('ok'); await b;
assert.deepStrictEqual(sent, ['k1', 'k1']); assert.equal(s.getState().attempts, 2);`],
      ['changed values after failure get a new key', `const s = make(); const a = s.submit({ x: 1 }); await tick(); queue[0].reject(new Error('e')); await a;
const b = s.submit({ x: 2 }); await tick(); queue[1].resolve('ok'); await b; assert.deepStrictEqual(sent, ['k1', 'k2']);`],
      ['success returns to idle after a delay', `const s = make(); const a = s.submit({}); await tick(); queue[0].resolve('ok'); await a;
t.advance(1999); assert.equal(s.getState().status, 'success'); t.advance(1); assert.equal(s.getState().status, 'idle');`],
      ['reset cancels the success timer', `const s = make(); const a = s.submit({}); await tick(); queue[0].resolve('ok'); await a;
s.reset(); assert.deepStrictEqual(s.getState(), { status: 'idle', error: null, attempts: 0 }); assert.equal(t.pending(), 0);`],
      ['a new submission after success uses a new key', `const s = make(); const a = s.submit({ x: 1 }); await tick(); queue[0].resolve('ok'); await a;
const b = s.submit({ x: 1 }); await tick(); queue[1].resolve('ok'); await b; assert.deepStrictEqual(sent, ['k1', 'k2']);`],
    ],
    hints: ['Check for `"submitting"` and set it synchronously, before any `await`.', 'Keep `key` and a JSON snapshot together; clear them only on success or reset.', 'Store the success timer id so `reset` and the next submit can cancel it.'],
    why: 'This combines the lesson in one object: a status machine, a synchronous in-flight guard, intent-based idempotency keys, and a timed return to idle. Each piece prevents a specific real failure, from duplicate orders to a "Saved" message that never goes away.',
    skills: ['idempotency', 'async-control-flow'],
  }),
  drill({
    slug: 'replay-submission', title: 'Replay clicks and responses',
    prompt: [
      'Export `replaySubmission(events)`. Events are `{ type: "click", values }`, `{ type: "resolve" }`, or `{ type: "reject", message }`. Simulate a guarded, idempotent submit button. Keys are `"k1"`, `"k2"`, … in creation order.',
      '- click while a request is in flight: ignored.',
      '- otherwise: send `{ key, values }`. Reuse the previous key only if the last request failed and the values are the same (`JSON.stringify`).',
      '- resolve/reject: settle the in-flight request (ignore if none). Status becomes `"success"` or `"error"` (with `error: message`).',
      'Return `{ sent, status, error }`, starting from status `"idle"` and `error: null` (a new click clears `error`).',
    ].join('\n'),
    fn: 'replaySubmission', params: 'events',
    sol: code`
      export function replaySubmission(events) {
        const sent = [];
        let status = 'idle';
        let error = null;
        let n = 0;
        let lastKey = null;
        let lastJson = null;
        let lastFailed = false;
        for (const e of events) {
          if (e.type === 'click') {
            if (status === 'submitting') continue;
            const json = JSON.stringify(e.values);
            const key = lastFailed && json === lastJson ? lastKey : 'k' + (++n);
            sent.push({ key, values: e.values });
            lastKey = key;
            lastJson = json;
            status = 'submitting';
            error = null;
          } else if (status === 'submitting') {
            if (e.type === 'resolve') { status = 'success'; lastFailed = false; }
            else { status = 'error'; error = e.message; lastFailed = true; }
          }
        }
        return { sent, status, error };
      }`,
    cases: [
      [[[{ type: 'click', values: { a: 1 } }, { type: 'click', values: { a: 1 } }, { type: 'resolve' }]],
        { sent: [{ key: 'k1', values: { a: 1 } }], status: 'success', error: null }],
      [[[{ type: 'click', values: { a: 1 } }, { type: 'reject', message: 'Timeout' }, { type: 'click', values: { a: 1 } }]],
        { sent: [{ key: 'k1', values: { a: 1 } }, { key: 'k1', values: { a: 1 } }], status: 'submitting', error: null }],
      [[[{ type: 'click', values: { a: 1 } }, { type: 'reject', message: 'Timeout' }, { type: 'click', values: { a: 2 } }, { type: 'reject', message: 'Timeout' }]],
        { sent: [{ key: 'k1', values: { a: 1 } }, { key: 'k2', values: { a: 2 } }], status: 'error', error: 'Timeout' }],
      [[[{ type: 'resolve' }, { type: 'click', values: {} }, { type: 'resolve' }, { type: 'click', values: {} }]],
        { sent: [{ key: 'k1', values: {} }, { key: 'k2', values: {} }], status: 'submitting', error: null }],
    ],
    hints: ['Track whether the last request failed, plus its key and values.', "Clicks while a request is in flight are ignored. A retry after a failure with the same values reuses the failed key; new values, or a click after a success, take the next key."],
    why: 'Writing the rules as a replay over events makes them easy to check against tricky timelines: a double-click, a retry, and a changed retry. Only one combination reuses a key, which is exactly the "same intent, unknown outcome" case.',
    skills: ['idempotency'],
    reviewOf: `${C}/submission-states/submission-controller`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const wizards = lesson('wizards', 'Multi-step Wizards', `
## Splitting a long form into steps

A wizard breaks a long form (checkout, onboarding, an insurance quote) into steps. Done well, each step feels small and the user always knows where they are. Done badly, data disappears, validation blocks the Back button, and the progress bar lies.

The core rules:

- **One values object for the whole wizard.** Steps are views over it, not separate forms. Going back never loses data.
- **Next validates only the current step.** Back never validates.
- **Visited steps can be revisited**; jumping ahead is allowed only when every step before the target is visited and valid.
- **Conditional steps** appear based on answers ("Company details" only for business accounts). Progress ("Step 2 of 4") counts only the **visible** steps.
- **Hidden steps do not submit.** If the user switches from business to personal, the company fields must not be sent.
- **Final submit validates everything** and sends the user to the first step with a problem.
- **Drafts** can be saved so a refresh does not lose work. Never store secrets such as passwords in them.

### Worked example: visible steps and progress

\`\`\`js
const steps = [
  { id: 'account' },
  { id: 'company', when: { field: 'type', equals: 'business' } },
  { id: 'billing' },
  { id: 'review' },
];
const visible = (values) => steps.filter((s) => !s.when || values[s.when.field] === s.when.equals);
const ids = visible({ type: 'personal' }).map((s) => s.id); // ['account', 'billing', 'review']
const label = \`Step \${ids.indexOf('billing') + 1} of \${ids.length}\`; // 'Step 2 of 3'
\`\`\`

1. A step without \`when\` is always shown.
2. \`company\` is shown only when \`type\` equals \`"business"\`, so for a personal account it disappears.
3. Progress is computed from the visible list, so billing is step 2 of 3. Counting all steps would say "Step 3 of 4" and the bar would never reach the end correctly.

### Common mistakes

- Validating on Back, trapping users on a broken step.
- Keeping each step's data in its own component state, which is lost when the step unmounts.
- Progress computed from all steps, including hidden ones.
- Submitting answers from steps the user can no longer see.
`, [
  quiz({
    slug: 'quiz-back-validation',
    prompt: 'A user is on step 3 of a wizard with an invalid phone number and wants to go back to step 2 to check something. What should happen?',
    options: [
      'Go back without validating, keeping the phone value as typed',
      'Block until the phone number is valid, so no invalid step is ever left behind',
      'Go back and clear the phone number',
      'Show an alert and stay on step 3',
    ],
    answer: 0,
    hints: ['Does going back risk any bad data being saved?'],
    explanation: 'Back submits nothing, so there is no reason to validate. Keeping the value as typed lets the user fix it later. Validation belongs on Next (for the current step) and on the final submit (for everything).',
  }),
  outputEx({
    slug: 'output-progress',
    prompt: 'Predict the output of this progress calculation for two different answers.',
    code: code`
      const steps = [
        { id: 'account' },
        { id: 'company', when: { field: 'type', equals: 'business' } },
        { id: 'billing' },
        { id: 'review' },
      ];
      const visible = (values) => steps.filter((s) => !s.when || values[s.when.field] === s.when.equals).map((s) => s.id);
      for (const type of ['personal', 'business']) {
        const ids = visible({ type });
        const i = ids.indexOf('billing') + 1;
        console.log(type, ids.length, 'Step ' + i + ' of ' + ids.length, Math.round((i / ids.length) * 100) + '%');
      }`,
    hints: ['The company step only exists for business accounts.'],
    explanation: 'For a personal account, three steps are visible and billing is the second (67%). For a business account, the company step is inserted, so billing becomes step 3 of 4 (75%). Progress must be recomputed whenever an answer changes the visible steps.',
  }),
  stepsEx({
    slug: 'worked-conditional-step',
    title: 'Switching account type mid-wizard',
    prompt: 'Steps: `account`, `company` (only when `type` is `"business"`), `billing`, `review`. The user chose business, filled in the company step (`companyName: "Acme"`), and is now on billing.',
    steps: [
      { text: 'The user goes Back twice to `account` and switches `type` to `"personal"`. The visible steps are recomputed.',
        question: 'What are the visible steps now?', options: ['account, billing, review', 'account, company, billing, review', 'account, review'], answer: 0 },
      { text: 'The company step disappears from navigation and progress. The user presses Next on account.',
        question: 'Where does Next take them?', options: ['billing, because company is hidden', 'company, because it was visited earlier', 'review'], answer: 0 },
      { text: 'Next moves to the next **visible** step, billing. The user reaches review and submits.',
        question: 'Should `companyName: "Acme"` be sent?', options: ['No; fields of hidden steps are pruned from the payload', 'Yes; it was typed by the user, so it must always be sent to the server', 'Only if it passed validation'], answer: 0 },
      { text: 'Hidden steps do not submit, so `companyName` is pruned. Keeping it in the in-memory values is fine (switching back to business restores it), but the payload must only contain what the user can see and confirm on the review step.' },
    ],
    hints: ['Visibility is recomputed from the current values every time.'],
    explanation: 'Conditional steps are a function of the answers, so navigation, progress, validation, and the submitted payload must all use the current visible list. Keeping hidden answers in memory but pruning them on submit gives both convenience and correctness.',
  }),
  drill({
    slug: 'visible-steps', title: 'Which steps are visible?', difficulty: 1,
    prompt: 'Export `visibleSteps(steps, values)`. Each step is `{ id, when? }` where `when` is `{ field, equals }` or `{ field, in: [...] }`. A step without `when` is always visible. Return the ids of visible steps in order.',
    fn: 'visibleSteps', params: 'steps, values',
    sol: code`
      export function visibleSteps(steps, values) {
        return steps
          .filter((s) => {
            if (!s.when) return true;
            const v = values[s.when.field];
            return s.when.in ? s.when.in.includes(v) : v === s.when.equals;
          })
          .map((s) => s.id);
      }`,
    cases: [
      [[[{ id: 'a' }, { id: 'b', when: { field: 'type', equals: 'business' } }, { id: 'c' }], { type: 'personal' }], ['a', 'c']],
      [[[{ id: 'a' }, { id: 'b', when: { field: 'type', equals: 'business' } }, { id: 'c' }], { type: 'business' }], ['a', 'b', 'c']],
      [[[{ id: 'ship', when: { field: 'delivery', in: ['post', 'courier'] } }, { id: 'pay' }], { delivery: 'pickup' }], ['pay']],
      [[[{ id: 'ship', when: { field: 'delivery', in: ['post', 'courier'] } }, { id: 'pay' }], { delivery: 'courier' }], ['ship', 'pay']],
    ],
    hints: ['Filter, then map to ids.'],
    why: 'Visibility is a pure function of the current values, so it can be recomputed on every change with no extra state to keep in sync. Everything else in the wizard builds on this list.',
    skills: ['forms', 'data-transformation'],
  }),
  drill({
    slug: 'wizard-progress', title: 'Honest progress',
    prompt: 'Export `wizardProgress(steps, values, currentId)` using the same step rules (`when` with `equals` only). Return `{ index, total, label, percent }` where `index` is 1-based among visible steps, `label` is `"Step i of n"`, and `percent` is `Math.round(index / total * 100)`. Return `null` if `currentId` is not visible.',
    fn: 'wizardProgress', params: 'steps, values, currentId',
    sol: code`
      export function wizardProgress(steps, values, currentId) {
        const ids = steps.filter((s) => !s.when || values[s.when.field] === s.when.equals).map((s) => s.id);
        const i = ids.indexOf(currentId);
        if (i === -1) return null;
        const index = i + 1;
        return { index, total: ids.length, label: 'Step ' + index + ' of ' + ids.length, percent: Math.round((index / ids.length) * 100) };
      }`,
    cases: [
      [[[{ id: 'a' }, { id: 'b', when: { field: 't', equals: 'x' } }, { id: 'c' }], { t: 'y' }, 'c'], { index: 2, total: 2, label: 'Step 2 of 2', percent: 100 }],
      [[[{ id: 'a' }, { id: 'b', when: { field: 't', equals: 'x' } }, { id: 'c' }], { t: 'x' }, 'b'], { index: 2, total: 3, label: 'Step 2 of 3', percent: 67 }],
      [[[{ id: 'a' }, { id: 'b', when: { field: 't', equals: 'x' } }], { t: 'y' }, 'b'], null],
    ],
    hints: ['Compute the visible ids first, then find the current one.', "A step is visible when it has no `when`, or when `values[when.field] === when.equals`. `index` is the 1-based position of `currentId` among those, `percent` is `Math.round(index / total * 100)`, and a current step that is not visible returns `null`."],
    why: 'Counting only visible steps keeps the label and the bar truthful. Returning `null` for a hidden current step flags a state the wizard must fix, for example by moving the user to the nearest visible step.',
  }),
  drill({
    slug: 'go-next', title: 'Next: validate this step, then move',
    prompt: [
      'Export `goNext(state, stepIds, stepErrors)`. `state` is `{ current, visited }`; `stepIds` are the visible step ids; `stepErrors[id]` is an errors object for that step. Always return `{ current, visited, blocked, done }`:',
      '- if the current step has any errors: stay, `blocked: true`, `done: false`.',
      '- if it is the last step: stay, `blocked: false`, `done: true`.',
      '- otherwise move to the next id, add it to `visited` if missing (new array), `blocked: false`, `done: false`.',
    ].join('\n'),
    fn: 'goNext', params: 'state, stepIds, stepErrors',
    sol: code`
      export function goNext({ current, visited }, stepIds, stepErrors) {
        if (Object.keys(stepErrors[current] ?? {}).length) return { current, visited, blocked: true, done: false };
        const i = stepIds.indexOf(current);
        if (i === stepIds.length - 1) return { current, visited, blocked: false, done: true };
        const next = stepIds[i + 1];
        return { current: next, visited: visited.includes(next) ? visited : [...visited, next], blocked: false, done: false };
      }`,
    cases: [
      [[{ current: 'a', visited: ['a'] }, ['a', 'b', 'c'], { a: { email: 'Required' } }], { current: 'a', visited: ['a'], blocked: true, done: false }],
      [[{ current: 'a', visited: ['a'] }, ['a', 'b', 'c'], {}], { current: 'b', visited: ['a', 'b'], blocked: false, done: false }],
      [[{ current: 'a', visited: ['a', 'b', 'c'] }, ['a', 'b', 'c'], { a: {} }], { current: 'b', visited: ['a', 'b', 'c'], blocked: false, done: false }],
      [[{ current: 'c', visited: ['a', 'b', 'c'] }, ['a', 'b', 'c'], { b: { x: 'bad' } }], { current: 'c', visited: ['a', 'b', 'c'], blocked: false, done: true }],
    ],
    hints: ['Only the current step\'s errors matter for Next.', "Errors on the current step: stay, with `blocked: true`. No errors on the last step: stay, with `done: true`. Otherwise move to the next id and add it to a new `visited` array if it is missing."],
    why: 'Next is a gate on the current step only; errors on other steps are dealt with when the user gets there or at final submit. The `visited` list records which steps may be revisited freely.',
    skills: ['forms', 'reducers'],
  }),
  drill({
    slug: 'can-jump', title: 'Clickable step headers',
    prompt: 'Step headers can be clicked. Export `canJumpTo(target, stepIds, visited, stepErrors)`. Return `false` if `target` is not in `stepIds`. Return `true` if `target` was visited. Otherwise return `true` only if every step before it is visited and has no errors.',
    fn: 'canJumpTo', params: 'target, stepIds, visited, stepErrors',
    sol: code`
      export function canJumpTo(target, stepIds, visited, stepErrors) {
        const t = stepIds.indexOf(target);
        if (t === -1) return false;
        if (visited.includes(target)) return true;
        return stepIds.slice(0, t).every((id) => visited.includes(id) && Object.keys(stepErrors[id] ?? {}).length === 0);
      }`,
    cases: [
      [['a', ['a', 'b', 'c'], ['a', 'b'], { a: { x: 'bad' } }], true],
      [['c', ['a', 'b', 'c'], ['a', 'b'], {}], true],
      [['c', ['a', 'b', 'c'], ['a', 'b'], { b: { x: 'bad' } }], false],
      [['c', ['a', 'b', 'c'], ['a'], {}], false],
      [['z', ['a', 'b'], ['a', 'b'], {}], false],
    ],
    hints: ['`every` over the steps before the target.', "`stepIds.slice(0, stepIds.indexOf(target)).every((id) => Object.keys(stepErrors[id] ?? {}).length === 0)` decides an unvisited target."],
    why: 'Going back is always safe, so visited steps are always reachable. Jumping forward must not skip a step the user never saw or one that still has errors, otherwise the review step would show unvalidated data.',
  }),
  drill({
    slug: 'prune-hidden', title: 'Hidden steps do not submit',
    prompt: 'Export `buildPayload(values, steps)`. Each step is `{ id, fields, when? }` (`when` uses `equals`). Return a copy of `values` without the fields that belong to hidden steps. Fields not owned by any step are kept.',
    fn: 'buildPayload', params: 'values, steps',
    sol: code`
      export function buildPayload(values, steps) {
        const out = { ...values };
        for (const s of steps) {
          const visible = !s.when || values[s.when.field] === s.when.equals;
          if (!visible) for (const f of s.fields) delete out[f];
        }
        return out;
      }`,
    cases: [
      [[{ type: 'personal', name: 'Ada', companyName: 'Acme', vat: 'GB1' }, [{ id: 'account', fields: ['type', 'name'] }, { id: 'company', fields: ['companyName', 'vat'], when: { field: 'type', equals: 'business' } }]],
        { type: 'personal', name: 'Ada' }],
      [[{ type: 'business', name: 'Ada', companyName: 'Acme', vat: 'GB1' }, [{ id: 'account', fields: ['type', 'name'] }, { id: 'company', fields: ['companyName', 'vat'], when: { field: 'type', equals: 'business' } }]],
        { type: 'business', name: 'Ada', companyName: 'Acme', vat: 'GB1' }],
      [[{ delivery: 'pickup', address: '1 Main St', ref: 'X' }, [{ id: 'ship', fields: ['address'], when: { field: 'delivery', equals: 'post' } }]],
        { delivery: 'pickup', ref: 'X' }],
    ],
    hints: ['Copy first, then delete the hidden steps\' fields from the copy.', "A step is hidden when it has `when` and `values[when.field] !== when.equals`. Fields of visible steps, and fields no step owns, stay in the payload."],
    why: 'The review step shows only visible steps, so the payload must match what the user confirmed. Leftover answers from a hidden branch can trigger server rules (such as VAT validation) the user cannot see or fix.',
    skills: ['forms', 'data-transformation'],
  }),
  tested({
    slug: 'drafts', title: 'Save and restore a draft safely',
    prompt: [
      'Export `saveDraft(storage, key, data, { version, now, omit = [] })` and `loadDraft(storage, key, { version, now, maxAgeMs })`. `storage` has `getItem`, `setItem`, and `removeItem` (like `localStorage`).',
      '- `saveDraft` writes `JSON.stringify({ v: version, savedAt: now, data })`, with the `omit` fields (such as passwords) removed from `data`.',
      '- `loadDraft` returns the saved `data`, or `null` when nothing is stored. When the JSON is corrupt, the version differs, or `now - savedAt > maxAgeMs`, it removes the key and returns `null`.',
    ].join('\n'),
    fn: 'loadDraft', params: 'storage, key, { version, now, maxAgeMs }',
    starter: 'export function saveDraft(storage, key, data, { version, now, omit = [] }) {\n  // your code here\n}\n\nexport function loadDraft(storage, key, { version, now, maxAgeMs }) {\n  // your code here\n}\n',
    sol: code`
      export function saveDraft(storage, key, data, { version, now, omit = [] }) {
        const clean = { ...data };
        for (const f of omit) delete clean[f];
        storage.setItem(key, JSON.stringify({ v: version, savedAt: now, data: clean }));
      }
      export function loadDraft(storage, key, { version, now, maxAgeMs }) {
        const raw = storage.getItem(key);
        if (raw === null) return null;
        let parsed;
        try {
          parsed = JSON.parse(raw);
        } catch {
          storage.removeItem(key);
          return null;
        }
        if (!parsed || parsed.v !== version || now - parsed.savedAt > maxAgeMs) {
          storage.removeItem(key);
          return null;
        }
        return parsed.data;
      }`,
    pre: `const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), has: (k) => m.has(k) }; };
const DAY = 86400000;`,
    tests: [
      ['round trip without secrets', `assert.equal(typeof mod.saveDraft, 'function', 'export saveDraft');
const s = mem(); mod.saveDraft(s, 'signup', { email: 'a@x.io', password: 'hunter2', step: 'billing' }, { version: 2, now: 1000, omit: ['password'] });
assert.ok(!s.getItem('signup').includes('hunter2'), 'passwords must never be stored');
assert.deepStrictEqual(mod.loadDraft(s, 'signup', { version: 2, now: 2000, maxAgeMs: DAY }), { email: 'a@x.io', step: 'billing' });`],
      ['nothing stored', `assert.equal(mod.loadDraft(mem(), 'x', { version: 1, now: 0, maxAgeMs: DAY }), null);`],
      ['corrupt JSON is removed', `const s = mem(); s.setItem('d', '{not json'); assert.equal(mod.loadDraft(s, 'd', { version: 1, now: 0, maxAgeMs: DAY }), null); assert.equal(s.has('d'), false);`],
      ['old versions and stale drafts are removed', `const s = mem(); s.setItem('d', JSON.stringify({ v: 1, savedAt: 0, data: { a: 1 } }));
assert.equal(mod.loadDraft(s, 'd', { version: 2, now: 0, maxAgeMs: DAY }), null); assert.equal(s.has('d'), false);
s.setItem('e', JSON.stringify({ v: 2, savedAt: 0, data: { a: 1 } }));
assert.deepStrictEqual(mod.loadDraft(s, 'e', { version: 2, now: DAY, maxAgeMs: DAY }), { a: 1 });
assert.equal(mod.loadDraft(s, 'e', { version: 2, now: DAY + 1, maxAgeMs: DAY }), null); assert.equal(s.has('e'), false);`],
    ],
    hints: ['Wrap only `JSON.parse` in `try/catch`.', 'A version number lets you drop drafts saved by an older form shape.'],
    why: 'Drafts protect users from refreshes and crashes, but stored data outlives the code that wrote it. Versioning, expiry, and defensive parsing keep an old or corrupted draft from breaking the form, and omitting secrets keeps passwords out of storage that any script on the page can read.',
    skills: ['forms', 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-back', title: 'The Back button',
    prompt: 'Arrange the lines into `goBack(state, stepIds)`, which moves to the previous visible step without validating and clears the displayed errors.',
    lines: [
      'function goBack(state, stepIds) {',
      '  const i = stepIds.indexOf(state.current);',
      '  if (i <= 0) return state;',
      '  return { ...state, current: stepIds[i - 1], errors: {} };',
      '}',
    ],
    distractors: ['  if (Object.keys(state.errors).length) return state;'],
    hints: ['Should errors on the current step stop the user from going back?'],
    explanation: 'Back finds the current position, does nothing on the first step, and otherwise moves one visible step back with errors cleared. The distractor would block Back while errors are showing, which traps users on a broken step.',
  }),
  spotEx({
    slug: 'spot-progress-hidden', title: 'The progress bar never fills',
    prompt: 'For personal accounts the review page says "Step 3 of 4" and the bar stops at 75%, even though review is the last step the user sees. Click the buggy line.',
    code: code`
      function progressLabel(steps, values, currentId) {
        const visible = steps.filter((s) => !s.when || values[s.when.field] === s.when.equals);
        const index = visible.findIndex((s) => s.id === currentId) + 1;
        const total = steps.length;
        return { label: 'Step ' + index + ' of ' + total, percent: Math.round((index / total) * 100) };
      }`,
    bugLines: [4],
    hints: ['Which list should the total come from?'],
    explanation: 'Line 4 counts every step, including the hidden company step, while the index is computed among visible steps. Use `visible.length` for the total so both numbers come from the same list.',
    skills: ['debugging', 'forms'],
  }),
  fillEx({
    slug: 'fill-wizard-nav', title: 'Wizard navigation',
    prompt: 'Complete the navigation helpers.',
    template: "const ids = steps.filter((s) => !s.when || values[s.when.field] ___ s.when.equals).map((s) => s.id);\nconst i = ids.___(current);\nconst next = ids[i ___ 1];\nconst isLast = i === ids.length ___ 1;",
    blanks: [['==='], ['indexOf'], ['+'], ['-']],
    hints: ['Visible steps first, then the position of the current one.'],
    explanation: 'Visible steps are filtered with a strict equality check on the condition. `indexOf` finds the current position, the next step is one index later, and the current step is last when its index is `length - 1`.',
  }),
  tested({
    slug: 'wizard', title: 'Challenge: a wizard controller', difficulty: 3,
    prompt: [
      'Export `createWizard({ steps, validateStep, initialValues })`. `steps` are `{ id, fields, when? }` (`when` uses `equals`); `validateStep(id, values)` returns an errors object. Visible steps are recomputed from the current values every time. Return:',
      '- `getState()`: `{ current, values, visited, errors }`, starting on the first visible step with `visited: [thatId]` and `errors: {}`.',
      '- `change(name, value)`: update values and delete `errors[name]`.',
      '- `next()`: validate the current step. With errors: store them and return `false`. Otherwise clear errors, move to the next visible step (add it to `visited`), and return `true`. On the last visible step, stay and return `true`.',
      '- `back()`: move to the previous visible step (no validation), clear errors.',
      '- `goTo(id)`: if `id` is visible and visited, move there, clear errors, return `true`; else `false`.',
      '- `submit()`: validate each visible step in order. At the first with errors, move there, store them, and return `{ ok: false, step: id }`. Otherwise return `{ ok: true, data }` where `data` omits fields of hidden steps.',
    ].join('\n'),
    fn: 'createWizard', params: '{ steps, validateStep, initialValues }',
    sol: code`
      export function createWizard({ steps, validateStep, initialValues }) {
        const visibleIds = (values) => steps.filter((s) => !s.when || values[s.when.field] === s.when.equals).map((s) => s.id);
        const first = visibleIds(initialValues)[0];
        let state = { current: first, values: initialValues, visited: [first], errors: {} };
        const has = (e) => Object.keys(e).length > 0;
        const moveTo = (id) => {
          state = { ...state, current: id, errors: {}, visited: state.visited.includes(id) ? state.visited : [...state.visited, id] };
        };
        return {
          getState: () => state,
          change(name, value) {
            const errors = { ...state.errors };
            delete errors[name];
            state = { ...state, values: { ...state.values, [name]: value }, errors };
          },
          next() {
            const errors = validateStep(state.current, state.values);
            if (has(errors)) { state = { ...state, errors }; return false; }
            const ids = visibleIds(state.values);
            const i = ids.indexOf(state.current);
            if (i < ids.length - 1) moveTo(ids[i + 1]);
            else state = { ...state, errors: {} };
            return true;
          },
          back() {
            const ids = visibleIds(state.values);
            const i = ids.indexOf(state.current);
            if (i > 0) state = { ...state, current: ids[i - 1], errors: {} };
          },
          goTo(id) {
            if (!visibleIds(state.values).includes(id) || !state.visited.includes(id)) return false;
            state = { ...state, current: id, errors: {} };
            return true;
          },
          submit() {
            const ids = visibleIds(state.values);
            for (const id of ids) {
              const errors = validateStep(id, state.values);
              if (has(errors)) { state = { ...state, current: id, errors }; return { ok: false, step: id }; }
            }
            const data = { ...state.values };
            for (const s of steps) if (!ids.includes(s.id)) for (const f of s.fields) delete data[f];
            return { ok: true, data };
          },
        };
      }`,
    pre: `const steps = [
  { id: 'account', fields: ['type', 'email'] },
  { id: 'company', fields: ['companyName'], when: { field: 'type', equals: 'business' } },
  { id: 'billing', fields: ['card'] },
];
const validateStep = (id, v) => {
  const e = {};
  if (id === 'account' && !v.email) e.email = 'Required';
  if (id === 'company' && !v.companyName) e.companyName = 'Required';
  if (id === 'billing' && !v.card) e.card = 'Required';
  return e;
};
const make = (init) => mod.createWizard({ steps, validateStep, initialValues: { type: 'business', email: '', companyName: '', card: '', ...init } });`,
    tests: [
      ['starts on the first step', `const w = make(); assert.deepStrictEqual(w.getState(), { current: 'account', values: { type: 'business', email: '', companyName: '', card: '' }, visited: ['account'], errors: {} });`],
      ['next validates only the current step', `const w = make(); assert.equal(w.next(), false); assert.deepStrictEqual(w.getState().errors, { email: 'Required' });
w.change('email', 'a@x.io'); assert.deepStrictEqual(w.getState().errors, {}); assert.equal(w.next(), true);
assert.equal(w.getState().current, 'company'); assert.deepStrictEqual(w.getState().visited, ['account', 'company']);`],
      ['back never validates and keeps values', `const w = make({ email: 'a@x.io' }); w.next(); w.next(); assert.equal(w.getState().current, 'company');
w.back(); assert.equal(w.getState().current, 'account'); assert.equal(w.getState().values.email, 'a@x.io'); assert.deepStrictEqual(w.getState().errors, {});`],
      ['conditional steps are skipped', `const w = make({ email: 'a@x.io' }); w.change('type', 'personal'); w.next(); assert.equal(w.getState().current, 'billing');`],
      ['goTo only visible and visited steps', `const w = make({ email: 'a@x.io' }); assert.equal(w.goTo('billing'), false); w.next(); w.back();
assert.equal(w.goTo('company'), true); assert.equal(w.getState().current, 'company'); w.change('type', 'personal'); assert.equal(w.goTo('company'), false);`],
      ['submit finds the first invalid step and prunes hidden fields', `const w = make({ email: 'a@x.io', companyName: 'Acme' });
assert.deepStrictEqual(w.submit(), { ok: false, step: 'billing' }); assert.equal(w.getState().current, 'billing'); assert.deepStrictEqual(w.getState().errors, { card: 'Required' });
w.change('card', '4242'); w.change('type', 'personal');
assert.deepStrictEqual(w.submit(), { ok: true, data: { type: 'personal', email: 'a@x.io', card: '4242' } });`],
      ['the last step stays put', `const w = make({ email: 'a@x.io', type: 'personal', card: '1' }); w.next(); assert.equal(w.getState().current, 'billing'); assert.equal(w.next(), true); assert.equal(w.getState().current, 'billing');`],
    ],
    hints: ['Write `visibleIds(values)` once and call it in every method.', 'Keep all values in one object; steps only decide which fields to validate and submit.', 'In `submit`, validate the visible steps in order and stop at the first failure.'],
    why: 'The wizard is a thin layer over one form state: visibility is derived, navigation rules decide which step is current, and validation is scoped per step until the final submit checks everything. Pruning hidden fields at submit time lets users switch branches freely without leaking stale answers.',
    skills: ['forms', 'closures'],
  }),
  drill({
    slug: 'first-invalid-step', title: 'Where should submit send the user?',
    prompt: 'Export `firstInvalidStep(steps, values, required)`. `steps` are `{ id, fields, when? }` (`when` uses `equals`); `required` lists field names that must be non-empty (not `undefined`, `null`, or whitespace-only). Return the id of the first **visible** step owning a required field that is empty, or `null`.',
    fn: 'firstInvalidStep', params: 'steps, values, required',
    sol: code`
      const empty = (v) => v === undefined || v === null || String(v).trim() === '';
      export function firstInvalidStep(steps, values, required) {
        for (const s of steps) {
          if (s.when && values[s.when.field] !== s.when.equals) continue;
          if (s.fields.some((f) => required.includes(f) && empty(values[f]))) return s.id;
        }
        return null;
      }`,
    cases: [
      [[[{ id: 'a', fields: ['email'] }, { id: 'b', fields: ['card'] }], { email: 'x', card: '' }, ['email', 'card']], 'b'],
      [[[{ id: 'a', fields: ['email'] }, { id: 'b', fields: ['vat'], when: { field: 'type', equals: 'business' } }, { id: 'c', fields: ['card'] }], { email: 'x', type: 'personal', card: '1' }, ['email', 'vat', 'card']], null],
      [[[{ id: 'a', fields: ['email'] }, { id: 'b', fields: ['vat'], when: { field: 'type', equals: 'business' } }], { email: '  ', type: 'business' }, ['email', 'vat']], 'a'],
      [[[{ id: 'a', fields: ['nick'] }], { nick: '' }, []], null],
    ],
    hints: ['Skip hidden steps before checking their fields.', "A required field is empty when it is `undefined`, `null`, or a string that trims to `''`. Return the id of the first visible step with an empty required field, or `null`."],
    why: 'Final submit must check every visible step, because users can jump around and edits on one step can invalidate another. Sending them to the first failing step in order, not the last one they visited, makes the fix path predictable.',
    reviewOf: `${C}/wizards/wizard`,
  }),
]);

export default module_('submission-wizards', 'Submission & Multi-step Flows', [submission, wizards]);
