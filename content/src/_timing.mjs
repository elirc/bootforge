// Test-code helpers for exercises that must compare secrets in constant time.
// Timing cannot be measured reliably in a grader, so these tests check the mechanism instead.

/**
 * Test body that wraps node:crypto's timingSafeEqual with a counting spy (synced into the
 * ESM named exports, so `import { timingSafeEqual }` sees it too), runs `callExpr`, restores
 * the original, then asserts the result equals `expectExpr` and that the spy was called.
 * Use it on a case where the comparison must happen (a genuine, correctly sized value).
 */
export const timingSafeSpy = (callExpr, expectExpr, what = 'the comparison') => `
  const { default: nodeCrypto } = await import('node:crypto');
  const { syncBuiltinESMExports } = await import('node:module');
  const realTimingSafeEqual = nodeCrypto.timingSafeEqual;
  let timingSafeCalls = 0;
  nodeCrypto.timingSafeEqual = (x, y) => { timingSafeCalls++; return realTimingSafeEqual(x, y); };
  syncBuiltinESMExports();
  let got;
  try {
    got = await (${callExpr});
  } finally {
    nodeCrypto.timingSafeEqual = realTimingSafeEqual;
    syncBuiltinESMExports();
  }
  assert.deepStrictEqual(got, ${expectExpr});
  assert.ok(timingSafeCalls > 0, 'use crypto.timingSafeEqual for ${what} (after a length check): === stops at the first differing byte, so its run time leaks how much of a guess was right');
`;

/**
 * Test body for a hand-written constant-time string compare `fn(a, b)`. It passes String
 * wrapper objects (via Proxy) that count character reads, then checks that a mismatch at
 * position 0, a mismatch at the end, and a full match all read the same number of characters.
 * `a === b` on two wrappers compares identity (false), and converting a wrapper to a primitive
 * throws with an explanation, so the plain-=== shortcut fails too.
 */
export const noEarlyExitTest = (fn) => `
  assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');
  const makeCounted = (s, tally) => new Proxy(new String(s), {
    get(target, prop) {
      if (prop === 'length') return s.length;
      if (typeof prop === 'string' && /^[0-9]+$/.test(prop)) { tally.reads++; return s[prop]; }
      if (prop === 'charCodeAt' || prop === 'codePointAt' || prop === 'charAt' || prop === 'at') return (i) => { tally.reads++; return s[prop](i); };
      if (prop === Symbol.iterator) return function* () { for (const ch of s) { tally.reads++; yield ch; } };
      if (prop === Symbol.toPrimitive || prop === 'valueOf' || prop === 'toString') return () => {
        throw new TypeError('this test passes string wrappers that count character reads: read characters one at a time with charCodeAt(i) or a[i]. Turning a whole string back into one value (String(a), a template literal, a + "") is not allowed here');
      };
      const v = s[prop];
      return typeof v === 'function' ? (...args) => { tally.reads += s.length; return v.apply(s, args); } : v;
    },
  });
  const run = (a, b) => { const tally = { reads: 0 }; const result = mod.${fn}(makeCounted(a, tally), makeCounted(b, tally)); return { result, reads: tally.reads }; };
  const same = run('deadbeef', 'deadbeef');
  const first = run('xeadbeef', 'deadbeef');
  const last = run('deadbeex', 'deadbeef');
  assert.equal(same.result, true, 'two equal wrapped strings must compare true. These are String wrapper objects, so a === b compares object identity, not contents: compare character codes instead');
  assert.equal(first.result, false, 'a mismatch at position 0 must compare false');
  assert.equal(last.result, false, 'a mismatch at the last position must compare false');
  assert.equal(first.reads, same.reads, 'a mismatch at position 0 read ' + first.reads + ' characters but a full match read ' + same.reads + ': an early exit makes the run time reveal where the first difference is');
  assert.equal(last.reads, same.reads, 'a mismatch at the end read ' + last.reads + ' characters but a full match read ' + same.reads);
`;

/** Append extra tests to an exercise built by fnEx/codeEx. */
export const withTests = (ex, extra) => ({ ...ex, tests: [...ex.tests, ...extra] });
