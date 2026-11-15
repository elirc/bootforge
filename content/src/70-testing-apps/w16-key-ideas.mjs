// Wave 16 key-idea carriers: reading-tests (the test file is the spec; predict which assertion fails;
// add the missing assertion that pins a stated rule).
import { codeEx, outputEx, code } from '../_lib.mjs';
import { t, testEx, APP, APP_NOTE } from './_local.mjs';

// ---------------------------------------------------------------- test-doubles/misleading-doubles
// One source of truth: the contract tests shown in the prompt are exactly the graded tests.
const CONTRACT = [
  ['a new session can be read back', `const store = makeStore({ now: 1000000 });
const token = store.create(7);
assert.equal(typeof token, 'string');
assert.deepEqual(store.get(token), { userId: 7 });`],
  ['tokens are unique', `const store = makeStore({ now: 0 });
assert.notEqual(store.create(1), store.create(1));`],
  ['an unknown token reads as null', `assert.equal(makeStore({ now: 0 }).get('no-such-token'), null);`],
  ['a session lasts 30 minutes and not a millisecond more', `const clock = { now: 5000 };
const store = makeStore(clock);
const token = store.create(7);
clock.now = 5000 + 30 * 60 * 1000 - 1;
assert.deepEqual(store.get(token), { userId: 7 });
clock.now = 5000 + 30 * 60 * 1000;
assert.equal(store.get(token), null);`],
  ['reading a session does not extend it', `const clock = { now: 0 };
const store = makeStore(clock);
const token = store.create(7);
clock.now = 29 * 60 * 1000;
store.get(token);
clock.now = 31 * 60 * 1000;
assert.equal(store.get(token), null);`],
  ['revokeAll ends every session of that user and no one else', `const store = makeStore({ now: 0 });
const a = store.create(7), b = store.create(7), c = store.create(8);
store.revokeAll(7);
assert.equal(store.get(a), null);
assert.equal(store.get(b), null);
assert.deepEqual(store.get(c), { userId: 8 });`],
  ['get returns a copy', `const store = makeStore({ now: 0 });
const token = store.create(7);
store.get(token).userId = 99;
assert.deepEqual(store.get(token), { userId: 7 });`],
];
const indent = (s, n) => s.split('\n').map((l) => ' '.repeat(n) + l).join('\n');
const CONTRACT_FILE =
  "// session-store.contract.test.js: run against the production store and against the fake\nimport assert from 'node:assert/strict';\n\nexport function sessionStoreContract(makeStore) {\n" +
  CONTRACT.map(([name, body]) => `  test('${name}', () => {\n${indent(body, 4)}\n  });`).join('\n\n') +
  '\n}';

export const misleadingExtras = [
  codeEx({
    slug: 'fake-from-contract',
    title: 'Build the fake the contract describes',
    skills: ['reading-tests', 'test-doubles'],
    prompt:
      'The login code depends on a session store. Production uses a shared cache; the unit tests need an in-memory fake. Nobody wrote the rules down in prose: the **contract test below is the only specification**, and it runs against both implementations.\n\n' +
      'Export `makeFakeSessionStore(clock)`, where `clock` is an object whose `now` property is the current time in milliseconds (the tests change it). It must pass every test in the contract, which the grader runs with `makeStore = makeFakeSessionStore`. Read each test name and its assertions: the names list the behaviours and the assertions pin the edge cases.\n\n' +
      '```js\n' + CONTRACT_FILE + '\n```',
    starter: "export function makeFakeSessionStore(clock) {\n  // read the contract first: which methods does it call, and what does each assertion require?\n}\n",
    solution: code`
      import { randomUUID } from 'node:crypto';

      const TTL_MS = 30 * 60 * 1000;

      export function makeFakeSessionStore(clock) {
        const sessions = new Map();
        return {
          create(userId) {
            const token = randomUUID();
            sessions.set(token, { userId, expiresAt: clock.now + TTL_MS });
            return token;
          },
          get(token) {
            const s = sessions.get(token);
            if (!s || clock.now >= s.expiresAt) return null;
            return { userId: s.userId };
          },
          revokeAll(userId) {
            for (const [token, s] of sessions) if (s.userId === userId) sessions.delete(token);
          },
        };
      }
    `,
    tests: CONTRACT.map(([name, body]) => t(name, `assert.equal(typeof mod.makeFakeSessionStore, 'function', 'export a function named makeFakeSessionStore');
const makeStore = mod.makeFakeSessionStore;
${body}`)),
    hints: [
      'List what the contract calls (`create`, `get`, `revokeAll`) and, for each, the values its assertions expect, including `null`, not `undefined`.',
      'The expiry test pins the boundary: valid at 30 minutes minus 1 ms, gone at exactly 30 minutes. The next test says a read must not move that deadline.',
    ],
    explanation:
      'The contract is executable documentation: its names list the behaviours, and its assertions settle the details prose often leaves vague, such as `null` for a missing session, expiry at exactly 30 minutes, no sliding expiration, revocation per user, and returning copies. A fake written from a guess usually misses one of these and then passes unit tests that production would fail. Reading the tests first, and making the fake pass the same suite as the real store, is what keeps the two interchangeable.',
  }),
];

// ---------------------------------------------------------------- test-strategy/flakes-and-signals
export const flakesExtras = [
  outputEx({
    slug: 'output-which-assertion-fails',
    title: 'Predict the output: which tests fail?',
    skills: ['reading-tests', 'debugging'],
    difficulty: 2,
    code: code`
      import assert from 'node:assert/strict';

      // implementation under test
      function nextInvoiceNumber(last, year) {
        const [y, n] = last.split('-');
        if (y === year) return y + '-' + String(Number(n) + 1).padStart(4, '0');
        return year + '-0001';
      }

      const tests = {
        'continues the sequence': () => assert.equal(nextInvoiceNumber('2026-0041', 2026), '2026-0042'),
        'starts a new year at 0001': () => assert.equal(nextInvoiceNumber('2025-0999', 2026), '2026-0001'),
        'pads to four digits': () => assert.equal(nextInvoiceNumber('2026-0009', 2026), '2026-0010'),
      };

      for (const [name, run] of Object.entries(tests)) {
        try {
          run();
          console.log('ok - ' + name);
        } catch (err) {
          console.log('not ok - ' + name + ': expected ' + err.expected + ', got ' + err.actual);
        }
      }
    `,
    hints: [
      '`last.split(\'-\')` gives strings. What is `\'2026\' === 2026`?',
      'Every call takes the same branch; check each expected value against what that branch returns.',
    ],
    explanation:
      '`y` is the string "2026" and `year` is the number 2026, so the strict comparison is always false and every call returns `year + \'-0001\'`. The new-year test passes by accident, because that is exactly the branch it expects, while the two same-year tests fail with "got 2026-0001". Reading which tests pass and which fail, and the expected and actual values, points at the shared branch before you open a debugger: the bug is in the year comparison, not in the padding.',
  }),
];

// ---------------------------------------------------------------- http-tests/handler-paths
const USERS = "const users = { 'tok-ana': { id: 1 }, 'tok-ben': { id: 2 } };";
const patchApp = (o = {}) => `() => { ${USERS}
    const notes = new Map([[1, { id: 1, userId: 1, text: 'Ana note' }], [2, { id: 2, userId: 2, text: 'Ben note' }]]);
    const app = createApp();
    const auth = (req, res, next) => { const h = req.headers.authorization || ''; const user = users[h.startsWith('Bearer ') ? h.slice(7) : '']; if (!user) return res.status(401).json({ error: 'unauthenticated' }); req.user = user; next(); };
    app.get('/notes/:id', auth, (req, res) => { const n = notes.get(Number(req.params.id)); if (!n || n.userId !== req.user.id) return res.status(404).json({ error: 'note not found' }); res.json(n); });
    app.patch('/notes/:id', ${o.noAuth ? '(req, res, next) => { req.user = users[\'tok-ana\']; next(); }' : 'auth'}, (req, res) => {
      const n = notes.get(Number(req.params.id));
      if (!n) return res.status(404).json({ error: 'note not found' });
      const text = req.body && req.body.text;
      if (typeof text !== 'string' || text.length < 1 || text.length > 500) return res.status(400).json({ error: 'text must be 1 to 500 characters' });
      ${o.writeFirst ? 'notes.set(n.id, { ...n, text });' : ''}
      ${o.noOwner ? '' : "if (n.userId !== req.user.id) return res.status(403).json({ error: 'forbidden' });"}
      const updated = { ...n, text${o.alt ? ', editedAt: 1' : ''} };
      ${o.noSave ? '' : 'notes.set(n.id, updated);'}
      res.json(updated);
    });
    return app; }`;

const EXISTING_SUITE = code`
  import assert from 'node:assert/strict';

  export async function verify(makeApp, inject) {
    const app = makeApp();
    const ana = { authorization: 'Bearer tok-ana' };
    const ben = { authorization: 'Bearer tok-ben' };

    // no token: 401
    const anon = await inject(app, { method: 'PATCH', url: '/notes/1', body: { text: 'x' } });
    assert.equal(anon.status, 401);

    // someone else's note: 403
    const other = await inject(app, { method: 'PATCH', url: '/notes/2', headers: ana, body: { text: 'Ana was here' } });
    assert.equal(other.status, 403);
    // TODO: the rule "a refused update leaves the note unchanged" has no assertion yet

    // the owner: 200 and the new text is stored
    const ok = await inject(app, { method: 'PATCH', url: '/notes/1', headers: ana, body: { text: 'Updated' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.text, 'Updated');
    const read = await inject(app, { url: '/notes/1', headers: ana });
    assert.equal(read.body.text, 'Updated');
  }
`;

const missing = testEx({
  slug: 'add-missing-assertion',
  title: 'Add the assertion the suite is missing',
  skills: ['reading-tests', 'authorization'],
  prelude: APP,
  signature: 'verify(makeApp, inject)',
  call: 'mod.verify(candidate, inject)',
  prompt:
    'The starter holds the team\'s existing suite for `PATCH /notes/:id`. Read it first: its comments and assertions are the contract it already pins (401 without a token, 403 on another user\'s note, 200 and a stored change for the owner). One rule the API promises is still unpinned: **a refused update leaves the note unchanged**. A version of the handler that writes the new text and only then answers 403 passes the suite today.\n\n' +
    'Keep the existing assertions and add what is needed (the line marked TODO) so the suite fails for that version. Ben\'s token is `tok-ben`; `GET /notes/:id` returns the owner\'s note.',
  note: APP_NOTE,
  solution: code`
    import assert from 'node:assert/strict';

    export async function verify(makeApp, inject) {
      const app = makeApp();
      const ana = { authorization: 'Bearer tok-ana' };
      const ben = { authorization: 'Bearer tok-ben' };

      const anon = await inject(app, { method: 'PATCH', url: '/notes/1', body: { text: 'x' } });
      assert.equal(anon.status, 401);

      const other = await inject(app, { method: 'PATCH', url: '/notes/2', headers: ana, body: { text: 'Ana was here' } });
      assert.equal(other.status, 403);
      const untouched = await inject(app, { url: '/notes/2', headers: ben });
      assert.equal(untouched.body.text, 'Ben note');

      const ok = await inject(app, { method: 'PATCH', url: '/notes/1', headers: ana, body: { text: 'Updated' } });
      assert.equal(ok.status, 200);
      assert.equal(ok.body.text, 'Updated');
      const read = await inject(app, { url: '/notes/1', headers: ana });
      assert.equal(read.body.text, 'Updated');
    }
  `,
  candidates: [
    ['accepts the correct handler', patchApp(), true],
    ['accepts a handler that adds an editedAt field', patchApp({ alt: true }), true],
    ['detects writing the change before refusing with 403', patchApp({ writeFirst: true }), false],
    ['detects a missing ownership check', patchApp({ noOwner: true }), false],
    ['detects a missing authentication check', patchApp({ noAuth: true }), false],
    ['detects a 200 that stores nothing', patchApp({ noSave: true }), false],
  ],
  hints: [
    'The suite already checks the status of the refused request. What does it never look at afterwards?',
    'After the 403, read note 2 back as its owner (`tok-ben`) and assert its text is still `\'Ben note\'`.',
  ],
  explanation:
    'Reading the existing suite first shows what is pinned and what is not: the 403 assertion checks the answer but not the data, so a handler that writes before it refuses passes. One read-back as the owner pins the rule, and it fails only for the version that breaks it, while the other assertions keep catching the other bugs. Adding to a suite you have read, instead of rewriting it, keeps every behaviour it already protects.',
});
export const handlerPathsExtras = [{ ...missing, starter: EXISTING_SUITE + '\n' }];
