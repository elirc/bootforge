// Wave 16 key-idea carriers: reading-tests. The test files shown in prompts are the graded tests
// (one source of truth), so the prompt and the grader can never disagree.
import { codeEx, fillEx, code } from '../_lib.mjs';
import { t, S, fence } from './_cr.mjs';

const indent = (s, n) => s.split('\n').map((l) => (l ? ' '.repeat(n) + l : l)).join('\n');
/** Render [name, body] tests as a node:test-style file, and as graded tests that call `mod`. */
function testFile(header, tests) {
  return header + '\n\n' + tests.map(([name, body]) => `test('${name}', () => {\n${indent(body, 2)}\n});`).join('\n\n');
}
const graded = (fn, setup, tests) => tests.map(([name, body]) => t(name, `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\nconst { ${fn} } = mod;\n${setup}${body}`));

// ---------------------------------------------------------------- tests-and-features/reading-tests
const LRU_TESTS = [
  ['get returns what set stored, and undefined for a missing key', `const c = createLruCache(2);
c.set('a', 1);
assert.equal(c.get('a'), 1);
assert.equal(c.get('b'), undefined);`],
  ['when full, set evicts the least recently used key', `const c = createLruCache(2);
c.set('a', 1);
c.set('b', 2);
c.set('c', 3);
assert.equal(c.has('a'), false);
assert.deepEqual(c.keys(), ['b', 'c']);`],
  ['get counts as a use', `const c = createLruCache(2);
c.set('a', 1);
c.set('b', 2);
c.get('a');
c.set('c', 3);
assert.deepEqual(c.keys(), ['a', 'c']);`],
  ['has and a missed get do not count as a use', `const c = createLruCache(2);
c.set('a', 1);
c.set('b', 2);
c.has('a');
c.get('zzz');
c.set('c', 3);
assert.deepEqual(c.keys(), ['b', 'c']);`],
  ['setting an existing key updates and refreshes it without evicting', `const c = createLruCache(3);
c.set('a', 1);
c.set('b', 2);
c.set('c', 3);
c.set('b', 20);
assert.equal(c.size, 3);
assert.deepEqual(c.keys(), ['a', 'c', 'b']);
c.set('d', 4);
assert.deepEqual(c.keys(), ['c', 'b', 'd']);
assert.equal(c.get('b'), 20);`],
  ['the limit must be a positive integer', `assert.throws(() => createLruCache(0), RangeError);
assert.throws(() => createLruCache(1.5), RangeError);`],
];

const SHIPPING_TESTS = code`
  1  test('free shipping from 50.00', () => assert.equal(shippingCents({ subtotal: 5000, country: 'US' }), 0));
  2  test('standard shipping below 50.00', () => assert.equal(shippingCents({ subtotal: 4999, country: 'US' }), 499));
  3  test('international is always 15.00', () => assert.equal(shippingCents({ subtotal: 9000, country: 'FR' }), 1500));
  4  test('an empty cart ships free', () => assert.equal(shippingCents({ subtotal: 0, country: 'US' }), 0));
`;
const SHIPPING_IMPL = code`
  function shippingCents({ subtotal, country }) {
    if (subtotal > 5000) return 0;
    if (country !== 'US') return 1500;
    return subtotal === 0 ? 0 : 499;
  }
`;

export const readingTestsExtras = [
  codeEx({
    slug: 'from-tests-lru-cache',
    title: 'Implement an LRU cache from its tests',
    skills: ['reading-tests', 'caching'],
    prompt:
      'Only the test file of `createLruCache` survived. It is the whole specification: read every test name and assertion (which methods exist, what counts as "using" a key, what order `keys()` reports, whether `size` is a method or a property) and export a `createLruCache(limit)` that passes all of them.\n\n' +
      fence(testFile("import assert from 'node:assert/strict';\nimport { createLruCache } from './lru.js';", LRU_TESTS)),
    starter: S('createLruCache(limit)'),
    solution: code`
      export function createLruCache(limit) {
        if (!Number.isInteger(limit) || limit < 1) throw new RangeError('limit must be a positive integer');
        const map = new Map();
        return {
          get(key) {
            if (!map.has(key)) return undefined;
            const value = map.get(key);
            map.delete(key);
            map.set(key, value);
            return value;
          },
          set(key, value) {
            if (map.has(key)) map.delete(key);
            else if (map.size >= limit) map.delete(map.keys().next().value);
            map.set(key, value);
          },
          has: (key) => map.has(key),
          keys: () => [...map.keys()],
          get size() {
            return map.size;
          },
        };
      }
    `,
    tests: graded('createLruCache', '', LRU_TESTS),
    hints: [
      'Make a list from the tests: methods `get`, `set`, `has`, `keys()`, a `size` property, and a RangeError for a bad limit. `keys()` lists the least recently used key first.',
      'A `Map` keeps insertion order: deleting and re-inserting a key moves it to the end, and `map.keys().next().value` is the oldest. Check the "existing key" test before evicting.',
    ],
    explanation:
      'The test names list the behaviours and the assertions settle what prose would leave vague: `has` and a missed `get` are not uses, updating an existing key must not evict anything, `keys()` runs from least to most recently used, and `size` is a property. Writing the cache from the tests means each of those is a deliberate decision rather than a guess. The same habit applies before changing an existing module: its tests tell you which behaviours are pinned on purpose.',
  }),
  fillEx({
    slug: 'fill-which-tests-fail',
    title: 'Which tests fail, and with what?',
    skills: ['reading-tests', 'code-reading'],
    mode: 'text',
    difficulty: 2,
    prompt:
      'Read the four tests first (they are the contract), then the implementation, and predict the run without executing it.\n\n' +
      fence(SHIPPING_TESTS) + '\n\n' + fence(SHIPPING_IMPL),
    template:
      'The first failing test is test number ___, and its assertion got ___ instead of 0. The second failing test is number ___, which got ___ instead of 1500, because the free-shipping check runs before the country check. The fix for the first failure is to change > to ___.',
    blanks: [['1', 'test 1'], ['499'], ['3', 'test 3'], ['0'], ['>=']],
    hints: [
      'Run each test\'s input through the three lines of the function in order.',
      'Test 1 sits exactly on the 5000 boundary; test 3 is international but above 5000.',
    ],
    explanation:
      'Test 1 pins the boundary "from 50.00": 5000 is not greater than 5000, so the function falls through to 499. Test 3 pins that international shipping always costs 1500, but a large international order hits the free-shipping line first and gets 0. Tests 2 and 4 pass. Predicting the failures from the tests tells you which rules the implementation breaks before you read it line by line.',
  }),
  fillEx({
    slug: 'fill-pin-the-rule',
    title: 'Write the assertions that pin a rule',
    skills: ['reading-tests', 'edge-cases'],
    mode: 'code',
    difficulty: 2,
    prompt:
      'The product rule for `isCouponValid(coupon, today)` (dates are `YYYY-MM-DD` strings): **a coupon is valid through the end of its expiry date**, so on `2026-03-31` a coupon that expires `2026-03-31` still applies and on `2026-04-01` it does not. An `expires` value that is not a date throws a `TypeError`.\n\nComplete the tests so they pin exactly that rule, including its boundary.',
    template:
      "test('still valid on its expiry date', () => {\n  assert.equal(isCouponValid({ expires: '2026-03-31' }, '___'), ___);\n});\n\ntest('expired the day after', () => {\n  assert.equal(isCouponValid({ expires: '2026-03-31' }, '___'), ___);\n});\n\ntest('a malformed expiry date is a programming error', () => {\n  assert.___(() => isCouponValid({ expires: 'soon' }, '2026-03-01'), ___);\n});",
    blanks: [['2026-03-31'], ['true'], ['2026-04-01'], ['false'], ['throws'], ['TypeError']],
    hints: [
      'A rule with a boundary needs one test on each side of it: the last valid day and the first invalid day.',
      'The third test asserts that a call throws a specific error class.',
    ],
    explanation:
      'The two date tests stand on either side of the boundary, which is what tells a later reader (and a later refactor) that "through the end of the day" was intended: an implementation using `<` instead of `<=` fails the first test. `assert.throws` with `TypeError` pins the error contract for bad input. Tests written this way are the documentation the next person reads before touching the function.',
  }),
];

// ---------------------------------------------------------------- tests-and-features/extending-modules
const SORT_TESTS = [
  ['one ascending field', `assert.deepEqual(parseSort('name'), [{ field: 'name', dir: 'asc' }]);`],
  ['a leading minus sorts descending', `assert.deepEqual(parseSort('-createdAt'), [{ field: 'createdAt', dir: 'desc' }]);`],
  ['several fields, in priority order', `assert.deepEqual(parseSort('-priority,name'), [
  { field: 'priority', dir: 'desc' },
  { field: 'name', dir: 'asc' },
]);`],
  ['an empty or missing parameter means newest first', `assert.deepEqual(parseSort(''), [{ field: 'createdAt', dir: 'desc' }]);
assert.deepEqual(parseSort(undefined), [{ field: 'createdAt', dir: 'desc' }]);`],
  ['unknown fields are rejected, and every one is named', `assert.throws(() => parseSort('name,password,-ssn'), {
  name: 'RangeError',
  message: 'unknown sort fields: password, ssn',
});`],
  ['spaces are ignored and a repeated field keeps its first direction', `assert.deepEqual(parseSort(' name , -name,priority '), [
  { field: 'name', dir: 'asc' },
  { field: 'priority', dir: 'asc' },
]);`],
];
const SORT_STARTER = code`
  // Today parseSort handles one field. The team wrote the tests for the new behaviour first:
  // complete the function so every test in the file passes.
  const SORTABLE = ['name', 'createdAt', 'priority'];

  export function parseSort(param) {
    const desc = param.startsWith('-');
    const field = desc ? param.slice(1) : param;
    if (!SORTABLE.includes(field)) throw new RangeError('unknown sort field: ' + field);
    return [{ field, dir: desc ? 'desc' : 'asc' }];
  }
`;

export const extendingExtras = [
  codeEx({
    slug: 'complete-from-tests-sort',
    title: 'Complete parseSort from the new tests',
    skills: ['reading-tests', 'sort-filter-allowlist'],
    prompt:
      '`parseSort(param)` turns the `?sort=` query parameter into an allowlisted list of sort keys for the list endpoint. The starter is the current one-field version. Before changing it, the team wrote the tests for the new behaviour; they are the only specification of what to add (several fields, the default, the error message, spaces and repeats). Read them, then complete the function.\n\n' +
      fence(testFile("import assert from 'node:assert/strict';\nimport { parseSort } from './parse-sort.js';", SORT_TESTS)),
    starter: SORT_STARTER,
    solution: code`
      const SORTABLE = ['name', 'createdAt', 'priority'];

      export function parseSort(param) {
        if (param === undefined || param.trim() === '') return [{ field: 'createdAt', dir: 'desc' }];
        const keys = [];
        const unknown = [];
        for (const raw of param.split(',')) {
          const part = raw.trim();
          const desc = part.startsWith('-');
          const field = desc ? part.slice(1) : part;
          if (!SORTABLE.includes(field)) unknown.push(field);
          else if (!keys.some((k) => k.field === field)) keys.push({ field, dir: desc ? 'desc' : 'asc' });
        }
        if (unknown.length) throw new RangeError('unknown sort fields: ' + unknown.join(', '));
        return keys;
      }
    `,
    tests: graded('parseSort', '', SORT_TESTS),
    hints: [
      'Go test by test and write down what each adds: split on commas, a default for empty or missing, collect every unknown field before throwing, trim, and skip a field you already have.',
      'The error test pins the exact message: plural "fields", the names without their minus signs, joined with ", ".',
    ],
    explanation:
      'The tests describe the new behaviour precisely enough to implement it without asking: priority order follows the parameter, unknown names are collected so the client sees all of them at once, the default is newest first, and a repeated field keeps its first direction. Reading them before the code also shows what must not change: the allowlist still decides which columns can ever reach the query. A test file written first is a design document that runs.',
  }),
];
