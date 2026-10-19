import { code } from '../_lib.mjs';
import { suiteEx } from './_suite.mjs';

// Write-the-test drills appended to the defensive-coding lesson. The learner
// writes the suite; implementations are the test data.

const parsePortSuite = suiteEx({
  slug: 'tw-parse-port-suite',
  title: 'Challenge: write the parsePort suite',
  difficulty: 3,
  skills: ['testing', 'crud-validation'],
  contract: code`
    Candidate signature: \`parsePort(value)\` where \`value\` is always a string (for example from an environment variable).
    - Valid input is one or more ASCII digits and nothing else: no sign, spaces, decimal point, exponent, or hex prefix. Leading zeros are allowed (\`'080'\` → \`80\`).
    - A valid port is in the range 1–65535 inclusive. Return it as a NUMBER.
    - Anything else throws an \`Error\` whose message starts with \`'invalid port'\`. It never returns \`null\`, \`NaN\`, or a default.
  `,
  solution: code`
    import assert from 'node:assert/strict';

    export function verify(parsePort) {
      // valid values come back as numbers, including both range ends
      assert.equal(parsePort('8080'), 8080);
      assert.equal(parsePort('1'), 1);
      assert.equal(parsePort('65535'), 65535);
      assert.equal(parsePort('080'), 80);

      // out of range
      assert.throws(() => parsePort('0'), { message: /^invalid port/ });
      assert.throws(() => parsePort('65536'), { message: /^invalid port/ });

      // not purely digits: each one fools a different lenient parser
      for (const bad of ['', '80abc', '8.5', ' 80', '1e3', '0x50', '-1']) {
        assert.throws(() => parsePort(bad), { message: /^invalid port/ }, 'should reject ' + JSON.stringify(bad));
      }
    }
  `,
  candidates: [
    [
      'accepts the regex + range implementation',
      `(value) => { if (!/^\\d+$/.test(value)) throw new Error('invalid port: ' + value); const n = Number(value); if (n < 1 || n > 65535) throw new Error('invalid port: ' + value); return n; }`,
      true,
    ],
    [
      'accepts the character-loop implementation',
      `(value) => { if (value.length === 0) throw new Error('invalid port (empty)'); let n = 0; for (const ch of value) { if (ch < '0' || ch > '9') throw new Error('invalid port: bad character'); n = n * 10 + (ch.charCodeAt(0) - 48); } if (n < 1 || n > 65535) throw new Error('invalid port: out of range'); return n; }`,
      true,
    ],
    [
      'detects lenient parseInt (accepts "80abc" and "8.5")',
      `(value) => { const n = Number.parseInt(value, 10); if (!(n >= 1 && n <= 65535)) throw new Error('invalid port: ' + value); return n; }`,
      false,
    ],
    [
      'detects lenient Number() (accepts " 80", "1e3", "0x50")',
      `(value) => { const n = Number(value); if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error('invalid port: ' + value); return n; }`,
      false,
    ],
    [
      'detects an off-by-one upper bound (rejects 65535)',
      `(value) => { if (!/^\\d+$/.test(value)) throw new Error('invalid port: ' + value); const n = Number(value); if (n < 1 || n >= 65535) throw new Error('invalid port: ' + value); return n; }`,
      false,
    ],
    [
      'detects returning the validated STRING instead of a number',
      `(value) => { if (!/^\\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535) throw new Error('invalid port: ' + value); return value; }`,
      false,
    ],
    [
      'detects returning null instead of throwing',
      `(value) => { if (!/^\\d+$/.test(value)) return null; const n = Number(value); if (n < 1 || n > 65535) return null; return n; }`,
      false,
    ],
  ],
  hints: [
    "Check both range ends with values that must PASS ('1', '65535') and values that must FAIL ('0', '65536').",
    "Each lenient parser has its own blind spot: parseInt stops at the first non-digit ('80abc'), while Number() trims spaces and understands '1e3' and '0x50'. Include inputs for both.",
    "Use assert.equal with a NUMBER expected value: strict equality tells 8080 apart from '8080'. Use assert.throws for every invalid input, since a candidate that returns null must fail.",
  ],
  explanation:
    "A defensive parser is defined as much by what it rejects as by what it accepts, so the suite has to probe both. Boundary values catch the off-by-one bound. Strict number equality catches the string-returning candidate. `assert.throws` on invalid input catches the candidate that returns null. Malformed strings such as '80abc', '1e3', ' 80' and '0x50' are aimed at the two lenient built-in parsers, which accept input the contract forbids.",
});

const toResultSuite = suiteEx({
  slug: 'tw-to-result-suite',
  title: 'Write the toResult suite',
  difficulty: 2,
  skills: ['testing', 'error-handling'],
  reviewOf: 'errors-modules/errors/defensive-coding/tw-parse-port-suite',
  contract: code`
    Candidate signature: \`toResult(fn)\` where \`fn\` takes no arguments.
    - Call \`fn\` exactly ONCE.
    - If it returns, give back \`{ ok: true, value }\` with the returned value (even when it is falsy, such as \`0\` or \`undefined\`).
    - If it throws an \`Error\`, give back \`{ ok: false, error: err.message }\`, where the message is a string and not the Error object.
    - If it throws something that is not an Error (a string, a number), give back \`{ ok: false, error: String(thrown) }\`.
    - \`toResult\` itself never throws.
  `,
  solution: code`
    import assert from 'node:assert/strict';

    export function verify(toResult) {
      let calls = 0;
      assert.deepStrictEqual(toResult(() => { calls++; return 42; }), { ok: true, value: 42 });
      assert.equal(calls, 1);

      assert.deepStrictEqual(toResult(() => 0), { ok: true, value: 0 });

      assert.deepStrictEqual(toResult(() => { throw new Error('disk full'); }), { ok: false, error: 'disk full' });
      assert.deepStrictEqual(toResult(() => { throw 'plain string'; }), { ok: false, error: 'plain string' });
      assert.deepStrictEqual(toResult(() => { throw 404; }), { ok: false, error: '404' });
    }
  `,
  candidates: [
    [
      'accepts the try/catch + instanceof implementation',
      `(fn) => { try { return { ok: true, value: fn() }; } catch (err) { return { ok: false, error: err instanceof Error ? err.message : String(err) }; } }`,
      true,
    ],
    [
      'accepts the two-step implementation',
      `(fn) => { let value; try { value = fn(); } catch (thrown) { const error = typeof thrown === 'object' && thrown !== null && 'message' in thrown ? String(thrown.message) : String(thrown); return { ok: false, error }; } return { ok: true, value }; }`,
      true,
    ],
    [
      'detects returning the Error object instead of its message',
      `(fn) => { try { return { ok: true, value: fn() }; } catch (err) { return { ok: false, error: err }; } }`,
      false,
    ],
    [
      'detects reading .message from non-Error throws (gives undefined)',
      `(fn) => { try { return { ok: true, value: fn() }; } catch (err) { return { ok: false, error: err.message }; } }`,
      false,
    ],
    [
      'detects calling fn twice (once to test, once for the value)',
      `(fn) => { try { fn(); } catch (err) { return { ok: false, error: err instanceof Error ? err.message : String(err) }; } return { ok: true, value: fn() }; }`,
      false,
    ],
    [
      'detects treating falsy return values as failures',
      `(fn) => { try { const value = fn(); return value ? { ok: true, value } : { ok: false, error: 'no value' }; } catch (err) { return { ok: false, error: err instanceof Error ? err.message : String(err) }; } }`,
      false,
    ],
  ],
  hints: [
    'Use deepStrictEqual on the WHOLE result object, so the type of `error` (string or Error object) is checked too.',
    'Count how many times your fake fn runs.',
    "Throw a non-Error value such as a string or number at least once, and return a falsy value such as 0 at least once.",
  ],
  explanation:
    "The contract has four separate promises: call once, keep falsy values, convert Errors to messages, and handle non-Error throws. Each defective candidate breaks exactly one of them, so the suite needs at least one assertion per promise. A call counter, `0`, `new Error(...)`, and a thrown string together cover all four. deepStrictEqual on the whole object means an Error object in `error` cannot pass for a string.",
});

export default [parsePortSuite, toResultSuite];
