import { code } from '../_lib.mjs';
import { suiteEx } from './_suite.mjs';

// Write-the-test drills appended to the async-utilities lesson. The learner
// writes an (async) suite; implementations are the test data. All candidates
// are deterministic: no timers, only microtask-based fake async functions.

const retrySuite = suiteEx({
  slug: 'tw-retry-suite',
  title: 'Challenge: write the retry suite',
  difficulty: 3,
  skills: ['testing', 'async-control-flow'],
  contract: code`
    Candidate signature: \`retry(fn, attempts)\` where \`fn\` is an async function taking no arguments and \`attempts >= 1\`.
    - Call \`fn\` up to \`attempts\` times, one call at a time.
    - As soon as a call fulfills, resolve with its value and make NO further calls.
    - If every call rejects, reject with the error from the LAST attempt (exactly \`attempts\` calls in total).

    Build your own fake \`fn\` that fails a chosen number of times and counts its calls — for example one that rejects with \`new Error('fail ' + callNumber)\` for its first N calls, then resolves. Do not use timers.
  `,
  solution: code`
    import assert from 'node:assert/strict';

    function flaky(failures, value) {
      let calls = 0;
      return {
        fn: async () => {
          calls += 1;
          if (calls <= failures) throw new Error('fail ' + calls);
          return value;
        },
        calls: () => calls,
      };
    }

    export async function verify(retry) {
      // first try succeeds: exactly one call
      let f = flaky(0, 'ok');
      assert.equal(await retry(f.fn, 3), 'ok');
      assert.equal(f.calls(), 1);

      // succeeds on the last allowed attempt
      f = flaky(2, 'third time');
      assert.equal(await retry(f.fn, 3), 'third time');
      assert.equal(f.calls(), 3);

      // every attempt fails: last error, exactly attempts calls
      f = flaky(10, 'never');
      await assert.rejects(retry(f.fn, 3), { message: 'fail 3' });
      assert.equal(f.calls(), 3);

      // a single attempt means no retry at all
      f = flaky(1, 'late');
      await assert.rejects(retry(f.fn, 1), { message: 'fail 1' });
      assert.equal(f.calls(), 1);
    }
  `,
  candidates: [
    [
      'accepts the loop + try/await implementation',
      `async (fn, attempts) => { let last; for (let i = 0; i < attempts; i++) { try { return await fn(); } catch (err) { last = err; } } throw last; }`,
      true,
    ],
    [
      'accepts the recursive .catch implementation',
      `function retry(fn, attempts) { return fn().catch((err) => (attempts <= 1 ? Promise.reject(err) : retry(fn, attempts - 1))); }`,
      true,
    ],
    [
      'detects rejecting with the FIRST error instead of the last',
      `async (fn, attempts) => { let first; for (let i = 0; i < attempts; i++) { try { return await fn(); } catch (err) { if (!first) first = err; } } throw first; }`,
      false,
    ],
    [
      'detects one attempt too many (i <= attempts)',
      `async (fn, attempts) => { let last; for (let i = 0; i <= attempts; i++) { try { return await fn(); } catch (err) { last = err; } } throw last; }`,
      false,
    ],
    [
      'detects calling fn again after it already succeeded',
      `async (fn, attempts) => { let last, value, ok = false; for (let i = 0; i < attempts; i++) { try { value = await fn(); ok = true; } catch (err) { last = err; } } if (ok) return value; throw last; }`,
      false,
    ],
    [
      'detects the missing-await bug (rejection escapes the try, no retry happens)',
      `async (fn, attempts) => { let last; for (let i = 0; i < attempts; i++) { try { return fn(); } catch (err) { last = err; } } throw last; }`,
      false,
    ],
  ],
  hints: [
    'Write a small factory that returns a fake async fn plus a way to read its call count; parameterize how many times it fails.',
    'Assert the CALL COUNT as well as the result — two defective candidates return the right value but call fn the wrong number of times.',
    "Make each failure's message unique (e.g. 'fail 1', 'fail 2', 'fail 3') so `assert.rejects(p, { message: 'fail 3' })` tells first-error from last-error.",
  ],
  explanation:
    "Every assertion in the model suite is aimed at one plausible bug. Unique failure messages tell the first error from the last; call counts expose both the off-by-one loop and the loop that keeps calling after success; and the 'succeeds on attempt 3' case catches the missing-await bug, because `return fn()` inside `try` lets the rejection skip the catch block. The fakes resolve through microtasks only, so the suite is fast and deterministic.",
});

const mapSeriesSuite = suiteEx({
  slug: 'tw-map-series-suite',
  title: 'Write the mapSeries suite',
  difficulty: 2,
  skills: ['testing', 'async-control-flow'],
  reviewOf: 'async-js/patterns/async-utilities/tw-retry-suite',
  contract: code`
    Candidate signature: \`mapSeries(items, fn)\` where \`fn(item)\` returns a promise.
    - Call \`fn\` for each item IN INPUT ORDER, starting the next call only after the previous promise has settled (never two calls in flight).
    - Resolve with the array of results in input order. An empty \`items\` resolves to \`[]\` without calling \`fn\`.

    Your fake \`fn\` can record the order it is called in and track how many calls are in flight: increment a counter when a call starts, \`await Promise.resolve()\` to yield, then decrement before returning.
  `,
  solution: code`
    import assert from 'node:assert/strict';

    export async function verify(mapSeries) {
      const started = [];
      let inFlight = 0;
      let maxInFlight = 0;
      const fn = async (x) => {
        started.push(x);
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await Promise.resolve();
        await Promise.resolve();
        inFlight -= 1;
        return x * 10;
      };

      const result = await mapSeries([3, 1, 2], fn);
      assert.deepStrictEqual(result, [30, 10, 20]); // values, in input order
      assert.deepStrictEqual(started, [3, 1, 2]);   // calls made in input order
      assert.equal(maxInFlight, 1);                 // never overlapping

      let calls = 0;
      assert.deepStrictEqual(await mapSeries([], async () => calls++), []);
      assert.equal(calls, 0);
    }
  `,
  candidates: [
    [
      'accepts the for...of + await implementation',
      `async (items, fn) => { const out = []; for (const item of items) out.push(await fn(item)); return out; }`,
      true,
    ],
    [
      'accepts the promise-chain (reduce) implementation',
      `(items, fn) => items.reduce((chain, item) => chain.then((out) => fn(item).then((v) => [...out, v])), Promise.resolve([]))`,
      true,
    ],
    [
      'detects running every call in parallel with Promise.all',
      `(items, fn) => Promise.all(items.map(fn))`,
      false,
    ],
    [
      'detects processing the items from last to first',
      `async (items, fn) => { const out = []; for (let i = items.length - 1; i >= 0; i--) out.unshift(await fn(items[i])); return out; }`,
      false,
    ],
    [
      'detects the forEach(async ...) bug that returns before the work finishes',
      `async (items, fn) => { const out = []; items.forEach(async (item) => { out.push(await fn(item)); }); return out; }`,
      false,
    ],
  ],
  hints: [
    'Use an input that is NOT sorted, such as [3, 1, 2], so ordering mistakes cannot hide.',
    'Record when each call STARTS, not only the final results: one defective candidate returns the right array but calls fn in the wrong order.',
    'Track the maximum number of calls in flight; a parallel implementation pushes it above 1.',
  ],
  explanation:
    'mapSeries has three observable properties: result order, call order, and no overlap. Each defective candidate breaks exactly one of them. Promise.all keeps the result order but overlaps calls, the reversed loop keeps the result order but calls in the wrong order, and the forEach version resolves with an empty array because nothing awaits the callbacks. Recording starts and the in-flight peak makes all three visible.',
});

export default [retrySuite, mapSeriesSuite];
