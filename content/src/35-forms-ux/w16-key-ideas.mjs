// Wave 16 key-idea carriers (effect-cleanup) for the async-checks lesson.
import { outputEx, code } from '../_lib.mjs';
import { tested, ASYNC_KIT } from './_kit.mjs';

const ABORT_KIT = `
const abortable = () => {
  const calls = [];
  const check = (value, { signal } = {}) => {
    const d = deferred();
    calls.push({ value, signal, resolve: d.resolve, reject: d.reject });
    signal?.addEventListener('abort', () => d.reject(new DOMException('The operation was aborted.', 'AbortError')));
    return d.promise;
  };
  return { calls, check };
};`;

export const asyncChecksExtras = [
  tested({
    slug: 'debounced-abortable-check',
    title: 'Debounce the check and cancel the one in flight',
    skills: ['effect-cleanup', 'async-control-flow'],
    prompt: [
      'Export `createUsernameCheck({ check, delay, timers, show })` for a username field that is checked on the server. Return `{ input(value), dispose() }`.',
      '- `input(value)`: clear any pending debounce timer (`timers.clearTimeout`) **and abort the request still in flight** for an older value. Then schedule, with `timers.setTimeout(..., delay)`, a check of `value`.',
      '- When the timer fires: create a new `AbortController`, call `show("checking")`, and call `check(value, { signal })`. It resolves to `true` (taken) or `false`. Show `"taken"` or `"available"`.',
      '- If the check rejects with an error named `"AbortError"`, show nothing (you cancelled it). Any other rejection shows `"unknown"`.',
      '- `dispose()` is the unmount cleanup: clear the pending timer and abort the request in flight, so nothing is shown afterwards.',
    ].join('\n'),
    fn: 'createUsernameCheck', params: '{ check, delay, timers, show }',
    sol: code`
      export function createUsernameCheck({ check, delay, timers, show }) {
        let timer = null;
        let controller = null;
        const cancel = () => {
          if (timer !== null) { timers.clearTimeout(timer); timer = null; }
          if (controller) { controller.abort(); controller = null; }
        };
        return {
          input(value) {
            cancel();
            timer = timers.setTimeout(() => {
              timer = null;
              const mine = new AbortController();
              controller = mine;
              show('checking');
              check(value, { signal: mine.signal }).then(
                (taken) => show(taken ? 'taken' : 'available'),
                (error) => { if (error.name !== 'AbortError') show('unknown'); },
              );
            }, delay);
          },
          dispose: cancel,
        };
      }`,
    pre: ASYNC_KIT + ABORT_KIT + `
const t = fakeTimers(); const shown = []; const api = abortable();
const make = () => mod.createUsernameCheck({ check: api.check, delay: 300, timers: t, show: (s) => shown.push(s) });`,
    tests: [
      ['a typing burst sends one check, for the last value', `const f = make();
f.input('a'); t.advance(100); f.input('ad'); t.advance(100); f.input('ada');
t.advance(300); await tick();
assert.deepStrictEqual(api.calls.map((c) => c.value), ['ada']);
api.calls[0].resolve(false); await tick();
assert.deepStrictEqual(shown, ['checking', 'available']);`],
      ['edge: typing again aborts the request in flight', `const f = make();
f.input('ada'); t.advance(300); await tick();
f.input('adam');
assert.ok(api.calls[0].signal, 'pass { signal } to check');
assert.equal(api.calls[0].signal.aborted, true, 'the check for "ada" must be aborted when the value changes');
t.advance(300); await tick();
api.calls[1].resolve(true); await tick(); await tick();
assert.deepStrictEqual(shown, ['checking', 'checking', 'taken'], 'an aborted check shows nothing (not "unknown")');`],
      ['edge: dispose clears the timer and aborts the check', `const f = make();
f.input('bob'); t.advance(300); await tick();
f.input('bobby'); f.dispose();
assert.equal(t.pending(), 0, 'dispose must clear the pending debounce timer');
t.advance(1000); await tick();
assert.equal(api.calls.length, 1, 'no check may start after dispose');
assert.equal(api.calls[0].signal.aborted, true);
await tick();
assert.deepStrictEqual(shown, ['checking']);`],
      ['a real failure shows unknown', `const f = make();
f.input('eve'); t.advance(300); await tick();
api.calls[0].reject(new Error('503')); await tick(); await tick();
assert.deepStrictEqual(shown, ['checking', 'unknown']);`],
    ],
    hints: [
      'Keep two handles in the closure: the timer id and the current AbortController. One `cancel()` helper clears both.',
      'Call `cancel()` at the start of `input` and use it as `dispose`; in the rejection handler, return early when `error.name === "AbortError"`.',
    ],
    why: 'Debouncing and cancelling are both cleanup: each new keystroke tears down the previous attempt, whether it is still waiting on a timer or already on the network. Aborting the old request saves bandwidth and guarantees its answer can never be shown for the newer value. The same `cancel` is the unmount cleanup, which is what stops a timer from firing a check, and a state update, after the field is gone.',
  }),
  tested({
    slug: 'draft-autosave-effect',
    title: 'Autosave a draft, and clear the timer',
    skills: ['effect-cleanup', 'forms'],
    prompt: [
      'Model the body of `useEffect(() => { ... }, [draft])` for a form that autosaves one second after the user stops typing.',
      'Export `autosaveEffect(draft, save, timers)`: if `draft.dirty` is false, do nothing and return `undefined`. Otherwise schedule `save(draft.values)` with `timers.setTimeout(..., 1000)` and return a cleanup that clears that timer with `timers.clearTimeout`.',
      'The tests play React\'s part: on every change of `draft` they run the previous cleanup and then call your function again, and on unmount they run the last cleanup.',
    ].join('\n'),
    fn: 'autosaveEffect', params: 'draft, save, timers',
    sol: code`
      export function autosaveEffect(draft, save, timers) {
        if (!draft.dirty) return undefined;
        const id = timers.setTimeout(() => save(draft.values), 1000);
        return () => timers.clearTimeout(id);
      }`,
    pre: ASYNC_KIT + `
const t = fakeTimers(); const saved = [];
const save = (values) => saved.push(values.title);
const lifecycle = () => {
  let cleanup;
  return {
    render(draft) { if (typeof cleanup === 'function') cleanup(); cleanup = mod.autosaveEffect(draft, save, t); },
    unmount() { if (typeof cleanup === 'function') cleanup(); cleanup = undefined; },
  };
};
const d = (title, dirty = true) => ({ dirty, values: { title } });`,
    tests: [
      ['saves once after a pause', `const c = lifecycle();
c.render(d('He')); t.advance(400); c.render(d('Hello')); t.advance(999);
assert.deepStrictEqual(saved, []);
t.advance(1);
assert.deepStrictEqual(saved, ['Hello'], 'only the draft that survived a full second is saved');`],
      ['edge: unmount before the second clears the timer', `const c = lifecycle();
c.render(d('Unsent')); t.advance(500); c.unmount();
assert.equal(t.pending(), 0, 'the cleanup must clear the timer');
t.advance(5000);
assert.deepStrictEqual(saved, [], 'nothing may be saved after unmount');`],
      ['edge: a clean draft schedules nothing', `const c = lifecycle();
c.render(d('Saved already', false)); t.advance(2000);
assert.deepStrictEqual(saved, []); assert.equal(t.pending(), 0);
c.render(d('Edited')); c.render(d('Edited', false)); t.advance(2000);
assert.deepStrictEqual(saved, [], 'becoming clean must cancel the pending save');`],
    ],
    hints: [
      'Keep the id that `timers.setTimeout` returns; the cleanup needs it.',
      'Return `() => timers.clearTimeout(id)`, not the result of calling it.',
    ],
    why: 'Each change of the draft runs the previous cleanup first, so clearing the timer there is what turns "save every keystroke a second later" into "save once after a pause". The same cleanup on unmount stops a save from firing for a form that is no longer on screen. Without it every intermediate draft is saved, and the last one can overwrite a newer save made elsewhere.',
  }),
  outputEx({
    slug: 'output-toast-after-unmount',
    title: 'Predict the output: the timer outlives the component',
    skills: ['effect-cleanup'],
    difficulty: 2,
    code: code`
      let mounted = true;
      const dismiss = (id) => console.log((mounted ? 'dismiss ' : 'update after unmount: ') + id);

      function toastEffect(id, ms, withCleanup) {
        const timer = setTimeout(() => dismiss(id), ms);
        return withCleanup ? () => clearTimeout(timer) : () => {};
      }

      const cleanups = [
        toastEffect('saved', 10, true),
        toastEffect('deleted', 200, false),
        toastEffect('copied', 300, true),
      ];
      setTimeout(() => {
        mounted = false;
        for (const c of cleanups) c();
        console.log('unmounted');
      }, 100);
    `,
    hints: [
      'Order the timers by delay: 10, 100, 200, 300.',
      'Only the toasts whose cleanup clears the timer are stopped by the unmount.',
    ],
    explanation:
      'The 10 ms toast fires while the form is mounted. At 100 ms the unmount runs every cleanup, but the "deleted" effect returned an empty cleanup, so its timer still fires at 200 ms and tries to update a component that is gone. The "copied" timer was cleared, so it never prints. A cleanup that does not undo the setup is no cleanup at all.',
  }),
];
