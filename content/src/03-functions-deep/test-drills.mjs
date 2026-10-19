import { code } from '../_lib.mjs';
import { suiteEx } from './_suite.mjs';

// Write-the-test drills appended to the closures and composition lessons.

export const onceSuite = suiteEx({
  slug: 'test-once',
  title: 'Write the once() tests',
  skills: ['testing', 'closures'],
  contract: code`
    Candidate signature: \`once(fn)\` returns a wrapper function.
    - The FIRST call to the wrapper calls \`fn\` with all the arguments it received and returns \`fn\`'s result.
    - Every later call returns that same first result WITHOUT calling \`fn\` again, even if the first result was \`undefined\`.
    - Each wrapper created by \`once\` has its own independent state.
  `,
  solution: code`
    import assert from 'node:assert/strict';

    export function verify(candidate) {
      let calls = 0;
      const add = candidate((a, b) => {
        calls++;
        return a + b;
      });
      assert.equal(add(2, 3), 5);
      assert.equal(add(10, 10), 5);
      assert.equal(calls, 1);

      let otherCalls = 0;
      const other = candidate(() => {
        otherCalls++;
        return 'x';
      });
      assert.equal(other(), 'x');
      assert.equal(otherCalls, 1);

      let quietCalls = 0;
      const quiet = candidate(() => {
        quietCalls++;
      });
      quiet();
      quiet();
      assert.equal(quietCalls, 1);
    }
  `,
  candidates: [
    ['accepts a flag-based once', '(fn) => { let called = false, result; return (...args) => { if (!called) { called = true; result = fn(...args); } return result; }; }', true],
    ['accepts a boxed-result once', '(fn) => { let box = null; return function (...args) { if (box === null) box = { v: fn.apply(this, args) }; return box.v; }; }', true],
    ['detects a wrapper that calls fn every time', '(fn) => (...args) => fn(...args)', false],
    ['detects later calls returning undefined', '(fn) => { let called = false; return (...args) => { if (called) return undefined; called = true; return fn(...args); }; }', false],
    ['detects forwarding only the first argument', '(fn) => { let called = false, result; return (a) => { if (!called) { called = true; result = fn(a); } return result; }; }', false],
    ['detects state shared between all wrappers', '(() => { let called = false, result; return (fn) => (...args) => { if (!called) { called = true; result = fn(...args); } return result; }; })()', false],
    ['detects using undefined as the "not called yet" marker', '(fn) => { let result; return (...args) => { if (result === undefined) result = fn(...args); return result; }; }', false],
  ],
  hints: [
    'Wrap a function that counts its own calls, so you can assert how many times the candidate actually ran it.',
    'Call the wrapper a second time with DIFFERENT arguments, and use a two-argument fn so a dropped argument changes the result.',
    'Create a second wrapper to check independence, and wrap a function that returns undefined to catch an undefined "not called" marker.',
  ],
  explanation:
    'The counter inside the wrapped function makes "was fn called again?" observable without looking at the implementation. Calling with different arguments the second time catches re-invocation, and the two-argument fn catches lost arguments. A second wrapper exposes shared module-level state, and a function returning undefined exposes implementations that use `undefined` to mean "not called yet". Each assertion exists because some plausible closure bug would pass without it.',
});

export const pipeSuite = suiteEx({
  slug: 'test-pipe',
  title: 'Write the pipe() tests',
  skills: ['testing', 'higher-order-functions'],
  contract: code`
    Candidate signature: \`pipe(...fns)\` returns a function of one value.
    - Calling the returned function passes the value through every \`fn\` from LEFT to RIGHT, feeding each result into the next.
    - \`pipe()\` with no functions returns an identity function.
    - The returned function can be called any number of times, and each call works only on its own input.
  `,
  solution: code`
    import assert from 'node:assert/strict';

    export function verify(candidate) {
      const inc = (n) => n + 1;
      const dbl = (n) => n * 2;
      const neg = (n) => -n;

      assert.equal(candidate(inc, dbl)(3), 8);
      assert.equal(candidate(dbl, inc)(3), 7);

      const three = candidate(inc, dbl, neg);
      assert.equal(three(1), -4);
      assert.equal(three(5), -12);

      assert.equal(candidate()(42), 42);
      assert.equal(candidate(inc)(0), 1);
    }
  `,
  candidates: [
    ['accepts the reduce implementation', '(...fns) => (x) => fns.reduce((acc, f) => f(acc), x)', true],
    ['accepts the loop implementation', '(...fns) => (x) => { let v = x; for (const f of fns) v = f(v); return v; }', true],
    ['detects right-to-left application (compose)', '(...fns) => (x) => fns.reduceRight((acc, f) => f(acc), x)', false],
    ['detects an empty pipe that returns undefined', '(...fns) => (x) => (fns.length ? fns.reduce((acc, f) => f(acc), x) : undefined)', false],
    ['detects applying only the first two functions', '(...fns) => (x) => fns.slice(0, 2).reduce((acc, f) => f(acc), x)', false],
    ['detects a pipeline that remembers its first input', '(...fns) => { let v; return (x) => { v = v === undefined ? x : v; return fns.reduce((acc, f) => f(acc), v); }; }', false],
  ],
  hints: [
    'Use steps whose order matters: "add 1 then double" and "double then add 1" give different answers.',
    'Pipe at least three functions so an implementation that stops early gets caught.',
    'Call one piped function twice with different inputs, and check what pipe() with no arguments does.',
  ],
  explanation:
    'Order-sensitive steps (`inc` and `dbl` do not commute) make left-to-right vs right-to-left observable. Three functions catch truncation, and reusing the same piped function on a second input catches hidden state. The empty-pipe assertion pins down the identity case, which reduce gets right for free when it is given `x` as its starting value.',
});
