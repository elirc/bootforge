import { lesson, module_, codeEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { ref, t, has, S, testEx, DB, SQL_NOTE } from './_local.mjs';
import { misleadingExtras } from './w16-key-ideas.mjs';

const M = 'test-doubles';

// ---------------------------------------------------------------- Lesson 1
const handRolled = lesson('hand-rolled-doubles', 'Stubs, Spies, Fakes and Mocks by Hand', `
## Standing in for a collaborator

*Testing & Code Quality* taught you to inject a clock or a logger so a test controls it, and *Project: Task Tracker API* used a fake repo in every handler exercise. This lesson names the kinds of stand-in precisely, because each kind answers a different question and fails in a different way. Together they are called **test doubles**.

| Double | What it does | The question it answers |
|---|---|---|
| **Stub** | returns canned answers | "what does my code do when the collaborator says X?" |
| **Spy** | records how it was called | "did my code send the right message?" |
| **Fake** | a small working implementation (a Map instead of a database) | "does a whole flow work against something that behaves like the real thing?" |
| **Mock** | is told the expected calls up front and fails by itself when they do not happen | "did exactly this conversation take place?" |

A **dummy** is a fifth, trivial kind: a value passed only to fill a parameter and never used.

### Worked example: a stub and a spy, by hand

~~~js
function createSpy(impl = () => undefined) {
  const spy = (...args) => {
    spy.calls.push(args);
    return impl(...args);
  };
  spy.calls = [];
  return spy;
}

const rateFor = () => 0.2;                 // stub: one canned answer
const sendEmail = createSpy();             // spy: remembers its calls

quote({ net: 100, country: 'DE' }, { rateFor, sendEmail });

assert.deepEqual(sendEmail.calls, [['billing@example.test', 'Quote: 120.00']]);
~~~

Line by line: \`createSpy\` returns a function that pushes its argument list onto \`spy.calls\` **before** running the implementation, so a call is recorded even when the implementation throws. \`rateFor\` is a stub: it ignores its input and says 0.2, which lets the test pick the tax rate. The assertion reads the spy afterwards and compares the whole call list, so it checks the count and the arguments in one line.

> **The real thing this maps to.** In Vitest and Jest, \`vi.fn()\` / \`jest.fn()\` create a spy whose calls are on \`.mock.calls\`; \`mockReturnValue(x)\` turns it into a stub as well. Those libraries call everything a "mock", which is why the precise words above are worth keeping in your head.

### Common mistakes

- Calling every double a mock, then being unable to say what a test actually verifies.
- A spy that records after calling the implementation: a throwing call disappears from the record.
- A fake that hands out its internal objects. The test mutates one and silently changes the "database".
- Building a mock with expectations when a three-line stub would answer the question.
`, [
  quiz({
    slug: 'quiz-which-double-canned',
    title: 'Name the double',
    prompt: 'A test passes `() => ({ status: "declined" })` as the payment gateway to see how checkout reacts to a declined card. Which kind of double is that function?',
    options: ['A stub', 'A spy', 'A fake that models the whole gateway', 'A mock'],
    answer: 0,
    hints: ['Does it record anything, or does it only answer?'],
    explanation: 'It returns a canned answer and records nothing, so it is a stub. Its job is to steer the code under test down the "declined" branch. Nothing in it could verify how it was called.',
    skills: ['testing'],
  }),
  matchEx({
    slug: 'match-double-kinds',
    title: 'Five doubles',
    prompt: '*Testing & Code Quality* matched doubles with their definitions. Here, recognise them in code: match each hand-rolled double with its kind.',
    pairs: [
      ['`const rateFor = () => 0.2;`', 'Stub'],
      ['`const send = (...args) => { sent.push(args); };`', 'Spy'],
      ['`{ insert(u) { rows.set(u.email, u); }, find: (e) => rows.get(e) ?? null }`', 'Fake'],
      ['`gateway.expect(["charge", 699]); run(); gateway.verify();`', 'Mock'],
      ['`render(Page, { logger: null })`, for a page that never logs', 'Dummy'],
    ],
    hints: ['Does it answer, record, really work, or check itself?'],
    explanation: 'Stubs and fakes feed the code under test (indirect inputs); spies and mocks observe what it sends out (indirect outputs). A fake differs from a stub by having real behaviour: insert something and you can read it back.',
    skills: ['testing'],
  }),
  outputEx({
    slug: 'output-spy-records',
    title: 'What the spy saw',
    prompt: 'This spy wraps a real implementation. Predict the output.',
    code: code`
      function createSpy(impl = () => undefined) {
        const spy = (...args) => {
          spy.calls.push(args);
          return impl(...args);
        };
        spy.calls = [];
        return spy;
      }
      const add = createSpy((a, b) => a + b);
      console.log(add(2, 3));
      console.log(add(10, 1));
      console.log(add.calls.length);
      console.log(JSON.stringify(add.calls[1]));
    `,
    hints: ['Each call pushes its whole argument list as one array.'],
    explanation: 'A spy that wraps an implementation still returns the real result, so the first two lines are the sums. `calls` holds one array of arguments per call, so its length is 2 and the second entry is `[10,1]`.',
  }),
  codeEx({
    slug: 'create-stub-sequence',
    title: 'A stub with a script',
    difficulty: 1,
    prompt: 'Export `stubSequence(...values)`. It returns a function that ignores its arguments and returns the values one per call, in order; once the script runs out it keeps returning the **last** value. With no values it always returns `undefined`.\n\nThis is how you test "first call fails, second succeeds" retry logic.',
    starter: S('stubSequence(...values)'),
    solution: code`
      export function stubSequence(...values) {
        let i = 0;
        return () => {
          const value = values[Math.min(i, values.length - 1)];
          i++;
          return value;
        };
      }
    `,
    tests: [
      t('returns the values in order', has('stubSequence') + "const next = mod.stubSequence('a', 'b', 'c'); assert.deepEqual([next(), next(), next()], ['a', 'b', 'c']);"),
      t('repeats the last value', "const next = mod.stubSequence(1, 2); next(); next(); assert.equal(next(), 2); assert.equal(next(), 2);"),
      t('ignores arguments', "const next = mod.stubSequence('x'); assert.equal(next('anything', 42), 'x');"),
      t('each stub has its own position', "const a = mod.stubSequence(1, 2); const b = mod.stubSequence(1, 2); a(); assert.equal(b(), 1); assert.equal(a(), 2);"),
      t('no values means undefined', "const next = mod.stubSequence(); assert.equal(next(), undefined); assert.equal(next(), undefined);"),
    ],
    hints: ['Keep a call counter in a closure.', 'Clamp the index to the last position.'],
    explanation: 'The counter lives in the closure, so every stub has its own script position. Clamping the index gives the "repeat the last value" rule and also covers the empty script, where index -1 reads `undefined`.',
    skills: ['closures', 'testing'],
  }),
  codeEx({
    slug: 'create-spy',
    title: 'Build a spy',
    prompt: 'Export `createSpy(impl)`. It returns a function `spy` that:\n\n- records each call\'s arguments as an array in `spy.calls` (in call order);\n- calls `impl` with the same arguments and returns its result (`impl` defaults to a function returning `undefined`);\n- records the call **even when `impl` throws**, and lets the error propagate;\n- has a `spy.reset()` method that empties the record **in place** (an existing reference to `spy.calls` sees it empty).',
    starter: S('createSpy(impl)'),
    solution: code`
      export function createSpy(impl = () => undefined) {
        const spy = (...args) => {
          spy.calls.push(args);
          return impl(...args);
        };
        spy.calls = [];
        spy.reset = () => {
          spy.calls.length = 0;
        };
        return spy;
      }
    `,
    tests: [
      t('records arguments per call', has('createSpy') + "const spy = mod.createSpy(); spy('a', 1); spy(); spy({ x: 1 }); assert.deepEqual(spy.calls, [['a', 1], [], [{ x: 1 }]]);"),
      t('returns undefined without an implementation', "assert.equal(mod.createSpy()(1), undefined);"),
      t('passes arguments through and returns the result', "const spy = mod.createSpy((a, b) => a * b); assert.equal(spy(6, 7), 42); assert.deepEqual(spy.calls, [[6, 7]]);"),
      t('records a call whose implementation throws', "const spy = mod.createSpy(() => { throw new Error('boom'); }); assert.throws(() => spy('x'), /boom/); assert.deepEqual(spy.calls, [['x']]);"),
      t('reset empties the same array', "const spy = mod.createSpy(); const seen = spy.calls; spy(1); spy.reset(); assert.equal(seen.length, 0); assert.equal(spy.calls, seen); spy(2); assert.deepEqual(spy.calls, [[2]]);"),
      t('two spies do not share a record', "const a = mod.createSpy(); const b = mod.createSpy(); a(1); assert.deepEqual(b.calls, []);"),
    ],
    hints: ['A function is an object: you can attach `calls` to it.', 'Push the arguments before you call `impl`.', 'To empty an array in place, set its `length` to 0.'],
    explanation: 'Recording before delegating is what keeps a throwing call on the record. Attaching `calls` to the function itself gives the same shape as the spies in real test libraries. Resetting in place matters because tests often hold a reference to the array.',
    skills: ['closures', 'higher-order-functions'],
  }),
  fillEx({
    slug: 'fill-spy-assert',
    title: 'Assert on a spy',
    prompt: 'Complete the test so it checks that exactly one email was sent, to the right address.',
    template: code`
      const sendEmail = createSpy();
      remind({ email: 'kai@example.test', due: 3 }, { sendEmail });
      assert.equal(sendEmail.___.length, 1);
      assert.equal(sendEmail.calls[___][0], 'kai@example.test');
    `,
    blanks: ['calls', '0'],
    hints: ['The record is an array of argument arrays.'],
    explanation: '`calls` holds one entry per call, and each entry is that call\'s argument list. `calls[0][0]` is therefore the first argument of the first call. Checking the length as well rules out a second, unwanted email.',
  }),
  codeEx({
    slug: 'fake-user-repo',
    title: 'A fake repository',
    prompt: 'Export `createFakeUserRepo()`: an in-memory stand-in for a users table. It returns an object with:\n\n- `insert({ email, name })`: stores the user with the next id (1, 2, 3, ...) and returns the stored user `{ id, email, name }`. If the email is already stored, throw an `Error` whose message is `email taken` (and do not use up an id).\n- `findByEmail(email)`: the user, or `null`.\n- `count()`: how many users are stored.\n\nEvery object handed out must be a **copy**: changing a returned user must not change what the repo holds. Each repo has its own data.',
    starter: S('createFakeUserRepo()'),
    solution: code`
      export function createFakeUserRepo() {
        const byEmail = new Map();
        let nextId = 1;
        return {
          insert({ email, name }) {
            if (byEmail.has(email)) throw new Error('email taken');
            const user = { id: nextId++, email, name };
            byEmail.set(email, user);
            return { ...user };
          },
          findByEmail(email) {
            const user = byEmail.get(email);
            return user ? { ...user } : null;
          },
          count() {
            return byEmail.size;
          },
        };
      }
    `,
    tests: [
      t('insert assigns ids from 1', has('createFakeUserRepo') + "const repo = mod.createFakeUserRepo(); assert.deepEqual(repo.insert({ email: 'a@x.test', name: 'A' }), { id: 1, email: 'a@x.test', name: 'A' }); assert.equal(repo.insert({ email: 'b@x.test', name: 'B' }).id, 2); assert.equal(repo.count(), 2);"),
      t('findByEmail returns the user or null', "const repo = mod.createFakeUserRepo(); repo.insert({ email: 'a@x.test', name: 'A' }); assert.deepEqual(repo.findByEmail('a@x.test'), { id: 1, email: 'a@x.test', name: 'A' }); assert.equal(repo.findByEmail('nobody@x.test'), null);"),
      t('duplicate email throws and keeps the id', "const repo = mod.createFakeUserRepo(); repo.insert({ email: 'a@x.test', name: 'A' }); assert.throws(() => repo.insert({ email: 'a@x.test', name: 'Again' }), { message: 'email taken' }); assert.equal(repo.count(), 1); assert.equal(repo.findByEmail('a@x.test').name, 'A'); assert.equal(repo.insert({ email: 'b@x.test', name: 'B' }).id, 2);"),
      t('returned objects are copies', "const repo = mod.createFakeUserRepo(); const made = repo.insert({ email: 'a@x.test', name: 'A' }); made.name = 'changed'; const found = repo.findByEmail('a@x.test'); assert.equal(found.name, 'A'); found.name = 'changed again'; assert.equal(repo.findByEmail('a@x.test').name, 'A');"),
      t('the input object itself is not stored', "const repo = mod.createFakeUserRepo(); const input = { email: 'a@x.test', name: 'A' }; repo.insert(input); input.name = 'changed'; assert.equal(repo.findByEmail('a@x.test').name, 'A');"),
      t('repos are independent', "const a = mod.createFakeUserRepo(); const b = mod.createFakeUserRepo(); a.insert({ email: 'a@x.test', name: 'A' }); assert.equal(b.count(), 0); assert.equal(b.insert({ email: 'a@x.test', name: 'A' }).id, 1);"),
    ],
    hints: ['Keep a Map keyed by email and an id counter inside the factory.', 'Check for the duplicate before you take the next id.', 'Return `{ ...user }`, never the stored object.'],
    explanation: 'A fake earns its keep by behaving like the real thing in the ways tests rely on: unique emails, generated ids, and rows that are separate objects each time you read them. A real database hands back fresh rows, so a fake that leaks its internal objects lets tests pass that would fail in production.',
    skills: ['closures', 'immutability'],
  }),
  parsonsEx({
    slug: 'parsons-stub-and-spy-test',
    title: 'Arrange, act, assert with doubles',
    prompt: 'Order the lines into a test that proves a declined card sends no receipt.',
    lines: [
      "test('a declined card sends no receipt', () => {",
      '  const sendReceipt = createSpy();',
      "  const deps = { charge: () => ({ status: 'declined' }), sendReceipt };",
      '  const result = checkout(cart, deps);',
      "  assert.deepEqual([result.status, sendReceipt.calls], ['declined', []]);",
      '});',
    ],
    distractors: ["  const deps = { charge: () => ({ status: 'declined' }) };"],
    hints: ['The spy must exist before it is put into the dependencies.', 'The assertion needs the result of the act line.'],
    explanation: 'The stub steers checkout into the declined branch and the spy observes what was sent out. Comparing `calls` with an empty array is the precise way to say "never called". The distractor forgets to inject the spy, so the test could not observe anything.',
    skills: ['testing'],
  }),
  spotEx({
    slug: 'spot-spy-records-late',
    title: 'The call that vanished',
    prompt: 'A test passes a throwing implementation to this spy, calls it once inside `assert.throws`, then expects `spy.calls.length` to be 1. It gets 0. Two lines are in the wrong order: click both.',
    code: code`
      function createSpy(impl = () => undefined) {
        const spy = (...args) => {
          const result = impl(...args);
          spy.calls.push(args);
          return result;
        };
        spy.calls = [];
        return spy;
      }
    `,
    bugLines: [3, 4],
    hints: ['What runs, and what does not, when `impl` throws?'],
    explanation: 'Line 3 calls the implementation before anything is recorded, so a throw skips the push on line 4. Swapping the two (push first, then call) records every attempt. Tests about error handling are exactly where you need to know the call was made.',
    skills: ['debugging'],
  }),
  testEx({
    slug: 'test-register-user',
    title: 'Write the test: registerUser',
    prompt: 'Candidate signature: `registerUser(input, deps)` where `input` is `{ email, name }` and `deps` is `{ repo, sendEmail, now }`.\n\nContract:\n\n1. The email is trimmed and lowercased before anything else.\n2. If `repo.findByEmail(email)` returns a user, return `{ ok: false, error: "email taken" }`. Nothing is inserted and no email is sent.\n3. Otherwise call `repo.insert({ email, name, createdAt: now() })`, which returns the stored user with an `id`. Then call `sendEmail(email, "Welcome, " + name)` exactly once and return `{ ok: true, id }`.\n\nExport `verify(registerUser)`. Build your own doubles inside it: a fake repo (a Map or an array is enough), a spy for `sendEmail`, and a stub clock.',
    signature: 'verify(registerUser)',
    solution: code`
      import assert from 'node:assert/strict';

      function makeDeps() {
        const rows = [];
        const sent = [];
        return {
          rows,
          sent,
          repo: {
            findByEmail: (email) => rows.find((r) => r.email === email) ?? null,
            insert(user) {
              const row = { id: rows.length + 1, ...user };
              rows.push(row);
              return { ...row };
            },
          },
          sendEmail: (...args) => {
            sent.push(args);
          },
          now: () => 1000,
        };
      }

      export async function verify(registerUser) {
        const deps = makeDeps();
        const first = registerUser({ email: '  Kai@Example.Test ', name: 'Kai' }, deps);
        assert.deepEqual(first, { ok: true, id: 1 });
        assert.deepEqual(deps.rows, [{ id: 1, email: 'kai@example.test', name: 'Kai', createdAt: 1000 }]);
        assert.deepEqual(deps.sent, [['kai@example.test', 'Welcome, Kai']]);

        const again = registerUser({ email: 'KAI@example.test', name: 'Other' }, deps);
        assert.deepEqual(again, { ok: false, error: 'email taken' });
        assert.equal(deps.rows.length, 1);
        assert.equal(deps.sent.length, 1);
      }
    `,
    candidates: [
      ['accepts the straightforward implementation', "(input, { repo, sendEmail, now }) => { const email = input.email.trim().toLowerCase(); if (repo.findByEmail(email)) return { ok: false, error: 'email taken' }; const user = repo.insert({ email, name: input.name, createdAt: now() }); sendEmail(email, 'Welcome, ' + input.name); return { ok: true, id: user.id }; }", true],
      ['accepts an implementation that reads the clock first', "(input, deps) => { const createdAt = deps.now(); const email = input.email.toLowerCase().trim(); const existing = deps.repo.findByEmail(email); if (existing !== null && existing !== undefined) return { ok: false, error: 'email taken' }; const { id } = deps.repo.insert({ email, name: input.name, createdAt }); deps.sendEmail(email, 'Welcome, ' + input.name); return { ok: true, id }; }", true],
      ['detects an email that is not normalised', "(input, { repo, sendEmail, now }) => { const email = input.email; if (repo.findByEmail(email)) return { ok: false, error: 'email taken' }; const user = repo.insert({ email, name: input.name, createdAt: now() }); sendEmail(email, 'Welcome, ' + input.name); return { ok: true, id: user.id }; }", false],
      ['detects a welcome email sent for a duplicate', "(input, { repo, sendEmail, now }) => { const email = input.email.trim().toLowerCase(); sendEmail(email, 'Welcome, ' + input.name); if (repo.findByEmail(email)) return { ok: false, error: 'email taken' }; const user = repo.insert({ email, name: input.name, createdAt: now() }); return { ok: true, id: user.id }; }", false],
      ['detects the real clock used instead of now()', "(input, { repo, sendEmail }) => { const email = input.email.trim().toLowerCase(); if (repo.findByEmail(email)) return { ok: false, error: 'email taken' }; const user = repo.insert({ email, name: input.name, createdAt: Date.now() }); sendEmail(email, 'Welcome, ' + input.name); return { ok: true, id: user.id }; }", false],
      ['detects a user that is never saved', "(input, { repo, sendEmail, now }) => { const email = input.email.trim().toLowerCase(); if (repo.findByEmail(email)) return { ok: false, error: 'email taken' }; sendEmail(email, 'Welcome, ' + input.name); return { ok: true, id: 1 }; }", false],
      ['detects a duplicate that is inserted anyway', "(input, { repo, sendEmail, now }) => { const email = input.email.trim().toLowerCase(); const taken = repo.findByEmail(email); const user = repo.insert({ email, name: input.name, createdAt: now() }); if (taken) return { ok: false, error: 'email taken' }; sendEmail(email, 'Welcome, ' + input.name); return { ok: true, id: user.id }; }", false],
      ['detects two welcome emails', "(input, { repo, sendEmail, now }) => { const email = input.email.trim().toLowerCase(); if (repo.findByEmail(email)) return { ok: false, error: 'email taken' }; const user = repo.insert({ email, name: input.name, createdAt: now() }); sendEmail(email, 'Welcome, ' + input.name); sendEmail(email, 'Welcome, ' + input.name); return { ok: true, id: user.id }; }", false],
    ],
    hints: [
      'Give the fake repo a plain array you can read after the call: the stored rows are an outcome.',
      'Register with a padded, mixed-case email, then register the lowercase form again.',
      'After the duplicate attempt, assert the row count and the email count are both still 1.',
    ],
    explanation: 'Three doubles, three jobs: the fake repo holds state the test can read afterwards, the spy shows what was sent, and the stub clock makes `createdAt` predictable. Asserting the stored row catches the unsaved user and the real clock; asserting the full list of sent emails catches both the extra email and the one sent for a duplicate.',
    skills: ['testing', 'test-design'],
  }),
  quiz({
    slug: 'quiz-vi-fn-mapping',
    title: 'The real thing',
    prompt: 'In Vitest or Jest you write `const send = vi.fn()` (or `jest.fn()`), run the code, then read `send.mock.calls`. In this lesson\'s vocabulary, what did `vi.fn()` give you?',
    options: ['A spy', 'A fake', 'A dummy that must never be called', 'A contract test'],
    answer: 0,
    hints: ['It records calls. Does it have behaviour of its own?'],
    explanation: 'A bare `vi.fn()` records its calls and returns `undefined`, which is a spy. Give it `mockReturnValue` and it is also a stub. The libraries use the word "mock" for all of it, so translate back to stub, spy, fake or mock when you reason about what a test proves.',
  }),
  codeEx({
    slug: 'expect-calls',
    title: 'Check a spy against a script',
    reviewOf: ref(M, 'hand-rolled-doubles', 'create-mock'),
    prompt: 'A spy (as built above) has a `calls` array of argument arrays. Export `callProblems(spy, expected)` where `expected` is the array of argument arrays you wanted, in order. Return an array of problem strings (empty when everything matches):\n\n- for each position where both exist but differ (deep comparison): `call N: arguments differ`\n- for each expected call that never happened: `call N: missing`\n- for each extra call beyond the script: `call N: unexpected`\n\n`N` counts from 1. Report problems in position order.',
    starter: "import assert from 'node:assert/strict';\n\n" + S('callProblems(spy, expected)'),
    solution: code`
      import assert from 'node:assert/strict';

      export function callProblems(spy, expected) {
        const problems = [];
        const n = Math.max(spy.calls.length, expected.length);
        for (let i = 0; i < n; i++) {
          if (i >= spy.calls.length) problems.push('call ' + (i + 1) + ': missing');
          else if (i >= expected.length) problems.push('call ' + (i + 1) + ': unexpected');
          else if (!same(spy.calls[i], expected[i])) problems.push('call ' + (i + 1) + ': arguments differ');
        }
        return problems;
      }

      function same(a, b) {
        try {
          assert.deepStrictEqual(a, b);
          return true;
        } catch {
          return false;
        }
      }
    `,
    tests: [
      t('no problems when the calls match', has('callProblems') + "assert.deepEqual(mod.callProblems({ calls: [['a', 1], [{ id: 2 }]] }, [['a', 1], [{ id: 2 }]]), []);"),
      t('reports differing arguments by position', "assert.deepEqual(mod.callProblems({ calls: [['a'], ['b']] }, [['a'], ['c']]), ['call 2: arguments differ']);"),
      t('compares deeply, not by reference', "assert.deepEqual(mod.callProblems({ calls: [[{ to: 'x', tags: ['a'] }]] }, [[{ to: 'x', tags: ['b'] }]]), ['call 1: arguments differ']);"),
      t('reports missing calls', "assert.deepEqual(mod.callProblems({ calls: [['a']] }, [['a'], ['b'], ['c']]), ['call 2: missing', 'call 3: missing']);"),
      t('reports unexpected calls', "assert.deepEqual(mod.callProblems({ calls: [['a'], ['b']] }, [['a']]), ['call 2: unexpected']);"),
      t('a different argument count differs', "assert.deepEqual(mod.callProblems({ calls: [['a', undefined]] }, [['a']]), ['call 1: arguments differ']);"),
      t('key order inside an argument does not matter', "assert.deepEqual(mod.callProblems({ calls: [[{ to: 'x', cc: 'y' }]] }, [[{ cc: 'y', to: 'x' }]]), []);"),
      t('null and undefined arguments differ', "assert.deepEqual(mod.callProblems({ calls: [[undefined]] }, [[null]]), ['call 1: arguments differ']);"),
      t('problems come out in position order', "assert.deepEqual(mod.callProblems({ calls: [['a'], ['x']] }, [['a'], ['b'], ['c']]), ['call 2: arguments differ', 'call 3: missing']); assert.deepEqual(mod.callProblems({ calls: [['x'], ['b'], ['c']] }, [['a'], ['b']]), ['call 1: arguments differ', 'call 3: unexpected']);"),
      t('nothing expected, nothing called', "assert.deepEqual(mod.callProblems({ calls: [] }, []), []);"),
    ],
    hints: ['Walk positions up to the longer of the two lists.', 'Decide missing / unexpected by which list ran out.', '`assert.deepStrictEqual` in a try/catch is a ready-made deep comparison.'],
    explanation: 'This is the verification half of a mock, written as a pure function over a spy record. Reporting every problem with its position makes a failing test readable, which matters more than the check itself. The extra-call rule is what makes the check strict.',
    skills: ['testing', 'data-transformation'],
  }),
  codeEx({
    slug: 'create-mock',
    title: 'Challenge: a self-verifying mock',
    difficulty: 3,
    prompt: 'Export `createMock()`. It returns an object with three methods:\n\n- `expect(args, returns)`: queue an expected call. `args` is the exact argument array expected; `returns` is what that call will return. Returns the mock object so calls can be chained.\n- `fn(...args)`: the function you hand to the code under test. Each call must match the **next** queued expectation (deep-equal arguments) and returns its `returns` value. A call with no expectation left throws `Error("unexpected call #N")`; a call whose arguments differ throws `Error("call #N: wrong arguments")`. `N` counts every call to `fn` from 1, including calls that threw. A call that throws does not use up an expectation.\n- `verify()`: throws `Error("K expected call(s) not made")` when `K` queued expectations were never consumed; otherwise returns `true`.\n\n`fn` must work when detached: `const { fn } = mock`.',
    starter: "import assert from 'node:assert/strict';\n\n" + S('createMock()'),
    solution: code`
      import assert from 'node:assert/strict';

      export function createMock() {
        const queue = [];
        let made = 0;
        const mock = {
          expect(args, returns) {
            queue.push({ args, returns });
            return mock;
          },
          fn(...args) {
            made++;
            if (queue.length === 0) throw new Error('unexpected call #' + made);
            try {
              assert.deepStrictEqual(args, queue[0].args);
            } catch {
              throw new Error('call #' + made + ': wrong arguments');
            }
            return queue.shift().returns;
          },
          verify() {
            if (queue.length > 0) throw new Error(queue.length + ' expected call(s) not made');
            return true;
          },
        };
        return mock;
      }
    `,
    tests: [
      t('scripted calls return their values in order', has('createMock') + "const m = mod.createMock(); m.expect(['a'], 1).expect(['b', 2], 'two'); assert.equal(m.fn('a'), 1); assert.equal(m.fn('b', 2), 'two'); assert.equal(m.verify(), true);"),
      t('expect returns the mock for chaining', "const m = mod.createMock(); assert.equal(m.expect([], 0), m);"),
      t('an unexpected call throws with its number', "const m = mod.createMock(); m.expect(['a'], 1); m.fn('a'); assert.throws(() => m.fn('a'), { message: 'unexpected call #2' }); assert.throws(() => mod.createMock().fn(), { message: 'unexpected call #1' });"),
      t('wrong arguments throw', "const m = mod.createMock(); m.expect([{ id: 1 }], 'ok'); assert.throws(() => m.fn({ id: 2 }), { message: 'call #1: wrong arguments' });"),
      t('arguments are compared deeply', "const m = mod.createMock(); m.expect([{ id: 1, tags: ['x'] }], 'ok'); assert.equal(m.fn({ id: 1, tags: ['x'] }), 'ok');"),
      t('order matters', "const m = mod.createMock(); m.expect(['first'], 1).expect(['second'], 2); assert.throws(() => m.fn('second'), { message: 'call #1: wrong arguments' });"),
      t('verify reports unmade calls', "const m = mod.createMock(); m.expect(['a'], 1).expect(['b'], 2).expect(['c'], 3); m.fn('a'); assert.throws(() => m.verify(), { message: '2 expected call(s) not made' });"),
      t('a mismatch keeps the expectation and still counts as a call', "const m = mod.createMock(); m.expect(['a'], 1).expect(['b'], 2); assert.throws(() => m.fn('x'), { message: 'call #1: wrong arguments' }); assert.equal(m.fn('a'), 1); assert.throws(() => m.fn('zzz'), { message: 'call #3: wrong arguments' }); assert.equal(m.fn('b'), 2); assert.throws(() => m.fn('b'), { message: 'unexpected call #5' }); assert.equal(m.verify(), true);"),
      t('key order inside an argument does not matter; null is not undefined', "const m = mod.createMock(); m.expect([{ to: 'x', cc: 'y' }], 'ok').expect([null], 'n'); assert.equal(m.fn({ cc: 'y', to: 'x' }), 'ok'); assert.throws(() => m.fn(undefined), { message: 'call #2: wrong arguments' });"),
      t('fn works when detached', "const m = mod.createMock(); m.expect([1], 'one'); const { fn } = m; assert.equal(fn(1), 'one'); assert.equal(m.verify(), true);"),
      t('mocks are independent', "const a = mod.createMock(); const b = mod.createMock(); a.expect([1], 'a'); assert.throws(() => b.fn(1), { message: 'unexpected call #1' }); assert.equal(a.fn(1), 'a');"),
    ],
    hints: ['Keep a queue of expectations and a counter of calls made in the closure.', 'Do not use `this` inside `fn`; refer to the closed-over variables so it works detached.', 'Only remove an expectation from the queue once its arguments have matched.'],
    explanation: 'A mock is a spy plus a script plus a verdict: it fails the moment the conversation goes off script, and `verify` fails when the script was not finished. That strictness is the point and also the cost, because any change in how the code talks to its collaborator breaks the test, even when the final result is unchanged. The next lesson is about when that trade is worth it.',
    skills: ['closures', 'testing'],
  }),
  stepsEx({
    slug: 'steps-pick-a-double',
    title: 'Worked example: one double per collaborator',
    prompt: 'A password-reset function has three collaborators. Choose a double for each, one step at a time.',
    steps: [
      {
        text: '`requestReset(email, { users, tokens, mailer })` looks the user up, creates a token and emails a link. We want one test: "a known email gets a link that contains the token".\n\nFirst collaborator: `users.findByEmail`. The test only needs it to say "yes, this user exists".',
        question: 'Which double fits `users`?',
        options: ['A stub returning one user', 'A spy with no return value', 'A mock with three queued calls', 'The real database'],
        answer: 0,
      },
      {
        text: 'A **stub**: `{ findByEmail: () => ({ id: 7, email }) }`. We are not interested in how it was called, only in steering the code down the "user exists" path.\n\nSecond collaborator: `tokens.create(userId)` returns a random string in production. The test must know the token to check the link.',
        question: 'What should `tokens.create` be in the test?',
        options: ['The real random generator', 'A stub returning "tok-1"', 'A spy that returns undefined', 'A dummy'],
        answer: 1,
      },
      {
        text: 'Again a **stub**, `() => "tok-1"`. Randomness is an input the test has to control, exactly like the clock in *Testing & Code Quality*.\n\nThird collaborator: `mailer.send(to, body)`. Sending is the whole point of the function, and nothing is returned to the caller that proves it happened.',
        question: 'How does the test observe the email?',
        options: ['It cannot be observed', 'Read the return value', 'With a spy on send', 'With a stub returning true'],
        answer: 2,
      },
      {
        text: 'A **spy**: after the act, `assert.deepEqual(send.calls, [["kai@example.test", "https://app.test/reset?token=tok-1"]])`.\n\nThe finished test uses two stubs and one spy, and no mock: nothing here needs a scripted conversation. Reach for the simplest double that answers the question the test is asking.',
      },
    ],
    hints: ['Ask for each collaborator: does the test need to feed the code, or to observe it?'],
    explanation: 'Collaborators that supply values get stubs; collaborators that receive the result get spies. A fake would be the choice if several steps had to read back what earlier steps wrote. Naming the double tells the reader what the test relies on.',
    skills: ['test-design'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2
const REPO_CANDIDATES = (() => {
  const sql = "() => { const db = newDb('CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL)'); return { insert({ email, name }) { try { const r = db.prepare('INSERT INTO users (email, name) VALUES (?, ?)').run(email, name); return { id: Number(r.lastInsertRowid), email, name }; } catch (e) { if (/UNIQUE/.test(e.message)) throw new Error('email taken'); throw e; } }, findByEmail(email) { const row = db.prepare('SELECT id, email, name FROM users WHERE email = ?').get(email); return row ? { ...row } : null; } }; }";
  const fake = (o) => `() => { const rows = []; let nextId = 1; const key = (e) => ${o.caseSensitive ? 'e' : 'e.toLowerCase()'}; return { insert({ email, name }) { ${o.allowDupes ? '' : "if (rows.some((r) => key(r.email) === key(email))) throw new Error('email taken');"} const row = { id: nextId++, email, name }; rows.push(row); return ${o.leak ? 'row' : '{ ...row }'}; }, findByEmail(email) { const row = rows.find((r) => key(r.email) === key(email)); return row ? ${o.leak ? 'row' : '{ ...row }'} : ${o.missing ?? 'null'}; } }; }`;
  return [
    ['accepts the real SQLite repository', sql, true],
    ['accepts a faithful in-memory fake', fake({}), true],
    ['detects a fake that allows duplicate emails', fake({ allowDupes: true }), false],
    ['detects a fake whose lookup is case-sensitive', fake({ caseSensitive: true }), false],
    ['detects a fake that returns undefined for a missing user', fake({ missing: 'undefined' }), false],
    ['detects a fake that leaks its stored objects', fake({ leak: true }), false],
  ];
})();

const misleading = lesson('misleading-doubles', 'When Doubles Mislead', `
## A green test that proves nothing

Every double replaces something real with your **belief** about how it behaves. The test then proves your code works *if the belief is right*. Three habits turn that into false confidence.

**Over-mocking.** When every collaborator is a double, the test runs your function against a world you wrote yourself. A stubbed repo that returns whatever the test told it to cannot catch a wrong SQL query, a missing constraint or a renamed column.

**Asserting on calls instead of outcomes.** "save was called once" passes when the wrong data was saved. Prefer **state verification**: act, then look at what is now true (the returned value, the row in the fake, the response). Use **interaction verification** only when the call itself is the outcome: an email sent, a card charged, an event published.

**Fakes that drift.** A fake is a second implementation of the same contract. The day the real repo gains a unique constraint and the fake does not, tests keep passing against behaviour production no longer has.

### Worked example: a contract test

A **contract test** is one suite run against every implementation of an interface, real and fake alike.

~~~js
function userRepoContract(makeRepo) {
  const repo = makeRepo();                       // a fresh, empty repo
  const kai = repo.insert({ email: 'kai@example.test', name: 'Kai' });
  assert.deepEqual(repo.findByEmail('kai@example.test'), kai);
  assert.equal(repo.findByEmail('nobody@example.test'), null);
  assert.throws(() => repo.insert({ email: 'kai@example.test', name: 'Twin' }),
    { message: 'email taken' });
}

userRepoContract(makeSqliteRepo);   // slow path, run in the integration suite
userRepoContract(makeFakeRepo);     // fast path, used by unit tests
~~~

Line by line: \`makeRepo\` is a factory, so each run starts empty. The suite only uses the public interface, which is what lets it run against both implementations. The \`null\` assertion pins down the "missing" value, a classic place for a fake to answer \`undefined\`. The duplicate insert pins down the constraint. When someone changes the real repo, the contract fails for the fake until it is brought back in line.

> **The real thing this maps to.** In Vitest/Jest this is usually a shared \`describe.each([...implementations])\` block or an exported function that defines the tests. Module-level mocking (\`vi.mock\`, \`jest.mock\`) is the tool most often behind over-mocking, because it makes replacing everything effortless.

### Common mistakes

- Verifying \`callCount\` and never looking at the arguments or the resulting state.
- Asserting the exact sequence of internal calls, so a harmless refactor breaks the test.
- Trusting a fake nobody has compared with the real implementation since it was written.
- Mocking types you do not own in detail (an HTTP client, an ORM) instead of wrapping them in a small interface of your own and faking that.
`, [
  quiz({
    slug: 'quiz-over-mocked',
    title: 'What does this test prove?',
    prompt: 'A test stubs `repo.findOverdue` to return two invoices, calls `remindOverdue(deps)`, and asserts two reminders were sent. The real `findOverdue` SQL has an inverted date comparison. What happens?',
    options: [
      'The test passes; the SQL bug is invisible to it',
      'The test fails, because stubs execute the real query underneath',
      'The test fails only on CI',
      'The test is skipped',
    ],
    answer: 0,
    hints: ['Which code actually runs when the repo is a stub?'],
    explanation: 'The stub replaces the query entirely, so the test proves only that reminders are sent for whatever the repo returns. That is still worth testing, but the query needs its own test against a real database. Module 3 writes that kind of test.',
    skills: ['testing', 'test-design'],
  }),
  outputEx({
    slug: 'output-calls-vs-state',
    title: 'Two tests, one bug',
    prompt: '`archiveDone` has a bug: it archives every task. One check looks at the calls, the other at the resulting state. Predict the output.',
    code: code`
      function archiveDone(tasks, repo) {
        for (const task of tasks) repo.save({ ...task, archived: true }); // bug: no status check
      }

      const saved = [];
      const repo = { save: (task) => saved.push(task) };
      const tasks = [
        { id: 1, status: 'done' },
        { id: 2, status: 'open' },
      ];
      archiveDone(tasks, repo);

      console.log('save was called:', saved.length > 0);
      console.log('archived ids:', saved.filter((x) => x.archived).map((x) => x.id).join(','));
      console.log('open task untouched:', !saved.some((x) => x.id === 2));
    `,
    hints: ['The loop has no condition at all.'],
    explanation: '"save was called" is true for the buggy code, so an interaction check that weak passes. Looking at what was saved shows ids 1 and 2 were both archived, and the last line reports `false`. Assertions on resulting state catch the bug; an assertion that a call merely happened does not.',
    skills: ['testing'],
  }),
  quiz({
    slug: 'quiz-when-interaction',
    title: 'When the call is the outcome',
    prompt: 'For which behaviour is asserting on a spy\'s recorded call the right primary assertion?',
    options: [
      'A total is computed from line items',
      'A user row is stored with a normalised email',
      'A "password changed" email is sent',
      'A list is returned sorted by due date',
    ],
    answer: 2,
    hints: ['Which one leaves nothing behind in a return value or in stored state?'],
    explanation: 'Sending an email has no return value or stored state the test can read; the message to the mailer is the behaviour. The other three have a visible result, so read the result. A useful rule: verify state when there is state, verify the interaction when the interaction is the effect.',
    skills: ['test-design'],
  }),
  spotEx({
    slug: 'spot-sequence-assertion',
    title: 'The test that breaks on a refactor',
    prompt: 'Someone changes `importContacts` to save all rows with one `repo.saveMany(rows)` call. The imported data is identical, but this test goes red. Click the line that ties the test to the old implementation.',
    code: code`
      test('imports valid contacts', () => {
        const repo = createFakeContactRepo();
        const save = spyOn(repo, 'save');
        importContacts('a@x.test\\nbad\\nb@x.test', repo);
        assert.equal(save.calls.length, 2);
        assert.deepEqual(repo.all().map((c) => c.email), ['a@x.test', 'b@x.test']);
      });
    `,
    bugLines: [5],
    hints: ['One assertion is about what ends up stored. The other is about how it got there.'],
    explanation: 'Line 5 asserts how many times an internal method was called, which is an implementation detail: batching the writes changes it without changing behaviour. Line 6 already proves the outcome through the fake. Delete line 5 (and the spy) and the test survives the refactor while still catching real bugs.',
    skills: ['debugging', 'test-design'],
  }),
  flashcard({
    slug: 'card-contract-test',
    front: 'What is a contract test for a fake, and what problem does it solve?',
    back: 'One suite of behaviour tests, written against the interface, run against **both** the real implementation and the fake. It catches **drift**: the fake and the real thing disagreeing, so unit tests pass against behaviour production does not have.',
    explanation: 'A fake is only as trustworthy as the last time it was compared with the real implementation. Making the comparison a test turns that into a routine check.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-contract-loop',
    title: 'Run one contract twice',
    prompt: 'Complete the loop so the same contract runs against the real repo and the fake, each starting from a fresh instance.',
    template: code`
      const implementations = [
        ['sqlite', makeSqliteRepo],
        ['fake', makeFakeRepo],
      ];
      for (const [name, makeRepo] of ___) {
        test(name + ' repo honours the contract', () => userRepoContract(___));
      }
    `,
    blanks: ['implementations', 'makeRepo'],
    hints: ['Loop over the list of name and factory pairs.', 'The contract wants the factory itself, not an instance: do not call it.'],
    explanation: 'Passing the factory lets the contract create its own empty repo, so the two runs cannot affect each other. Naming each run after the implementation tells you at a glance which side broke the contract.',
  }),
  codeEx({
    slug: 'find-drift',
    title: 'Differential check: real vs fake',
    prompt: 'Export `findDisagreements(real, fake, inputs)`. Call both functions with each input (one argument) and return the array of inputs on which they **disagree**, in order.\n\nTwo outcomes agree when both returned deep-equal values, or both threw errors with the same `message`. A return never agrees with a throw.',
    starter: "import assert from 'node:assert/strict';\n\n" + S('findDisagreements(real, fake, inputs)'),
    solution: code`
      import assert from 'node:assert/strict';

      function outcome(fn, input) {
        try {
          return { ok: true, value: fn(input) };
        } catch (error) {
          return { ok: false, message: error.message };
        }
      }

      export function findDisagreements(real, fake, inputs) {
        return inputs.filter((input) => {
          try {
            assert.deepStrictEqual(outcome(fake, input), outcome(real, input));
            return false;
          } catch {
            return true;
          }
        });
      }
    `,
    tests: [
      t('no drift when both agree', has('findDisagreements') + "assert.deepEqual(mod.findDisagreements((s) => s.trim(), (s) => s.trim(), [' a ', 'b']), []);"),
      t('returns the inputs that disagree, in order', "const real = (s) => s.trim().toLowerCase(); const fake = (s) => s.toLowerCase(); assert.deepEqual(mod.findDisagreements(real, fake, ['A', ' B', 'c ', 'd']), [' B', 'c ']);"),
      t('compares returned values deeply', "const real = (n) => ({ n, tags: ['x'] }); const fake = (n) => ({ n, tags: n === 2 ? ['y'] : ['x'] }); assert.deepEqual(mod.findDisagreements(real, fake, [1, 2, 3]), [2]);"),
      t('null and undefined are different answers', "assert.deepEqual(mod.findDisagreements(() => null, () => undefined, ['k']), ['k']);"),
      t('key order in returned objects does not matter', "assert.deepEqual(mod.findDisagreements(() => ({ id: 1, name: 'A' }), () => ({ name: 'A', id: 1 }), ['k']), []);"),
      t('a throw against a return is drift', "const real = (n) => { if (n < 0) throw new Error('negative'); return n; }; assert.deepEqual(mod.findDisagreements(real, (n) => n, [1, -1]), [-1]);"),
      t('the same error message agrees', "const boom = () => { throw new Error('email taken'); }; const boom2 = () => { throw new Error('email taken'); }; assert.deepEqual(mod.findDisagreements(boom, boom2, ['a']), []);"),
      t('different error messages are drift', "const a = () => { throw new Error('email taken'); }; const b = () => { throw new Error('duplicate'); }; assert.deepEqual(mod.findDisagreements(a, b, ['x', 'y']), ['x', 'y']);"),
    ],
    hints: ['Turn "call it" into a value first: `{ ok: true, value }` or `{ ok: false, message }`.', 'Then drift is simply "the two outcome objects are not deep-equal".', '`assert.deepStrictEqual` in a try/catch gives you a deep comparison.'],
    explanation: 'Capturing a call as an outcome object makes returns and throws comparable with one deep-equality check. Feeding the same inputs to two implementations and diffing the outcomes is called differential testing; it is a quick way to find where a fake has drifted before you write the contract down as named tests.',
    skills: ['testing', 'error-handling'],
  }),
  testEx({
    slug: 'contract-counter-store',
    title: 'Write the contract: counter store',
    reviewOf: ref(M, 'misleading-doubles', 'contract-user-repo'),
    prompt: 'A rate limiter uses a counter store; production uses a shared cache, tests use an in-memory fake. Write the contract both must honour.\n\nCandidate: `makeStore()` returns a fresh store with:\n\n- `incr(key)`: adds 1 to the counter for `key` (starting from 0) and returns the **new** count.\n- `get(key)`: the current count, `0` for a key never incremented.\n- `reset(key)`: sets that key back to 0; other keys are untouched.\n\nCounters are per key, and two stores from two `makeStore()` calls share nothing. Export `verify(makeStore)`.',
    signature: 'verify(makeStore)',
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(makeStore) {
        const store = makeStore();
        assert.equal(store.get('a'), 0);
        assert.equal(store.incr('a'), 1);
        assert.equal(store.incr('a'), 2);
        assert.equal(store.get('a'), 2);
        assert.equal(store.get('b'), 0);
        assert.equal(store.incr('b'), 1);
        store.reset('a');
        assert.equal(store.get('a'), 0);
        assert.equal(store.get('b'), 1);
        assert.equal(store.incr('a'), 1);

        const other = makeStore();
        assert.equal(other.get('b'), 0);
      }
    `,
    candidates: [
      ['accepts a Map-based store', "() => { const m = new Map(); return { incr(k) { m.set(k, (m.get(k) ?? 0) + 1); return m.get(k); }, get: (k) => m.get(k) ?? 0, reset(k) { m.delete(k); } }; }", true],
      ['accepts an object-based store', "() => { const o = Object.create(null); return { incr: (k) => (o[k] = (o[k] || 0) + 1), get: (k) => o[k] || 0, reset: (k) => { o[k] = 0; } }; }", true],
      ['detects get returning undefined for a new key', "() => { const m = new Map(); return { incr(k) { m.set(k, (m.get(k) ?? 0) + 1); return m.get(k); }, get: (k) => m.get(k), reset(k) { m.delete(k); } }; }", false],
      ['detects incr returning the old count', "() => { const m = new Map(); return { incr(k) { const old = m.get(k) ?? 0; m.set(k, old + 1); return old; }, get: (k) => m.get(k) ?? 0, reset(k) { m.delete(k); } }; }", false],
      ['detects one counter shared by every key', "() => { let n = 0; return { incr() { return ++n; }, get: () => n, reset() { n = 0; } }; }", false],
      ['detects reset clearing every key', "() => { const m = new Map(); return { incr(k) { m.set(k, (m.get(k) ?? 0) + 1); return m.get(k); }, get: (k) => m.get(k) ?? 0, reset() { m.clear(); } }; }", false],
      ['detects stores that share state', "(() => { const m = new Map(); return () => ({ incr(k) { m.set(k, (m.get(k) ?? 0) + 1); return m.get(k); }, get: (k) => m.get(k) ?? 0, reset(k) { m.delete(k); } }); })()", false],
      ['detects reset that does nothing', "() => { const m = new Map(); return { incr(k) { m.set(k, (m.get(k) ?? 0) + 1); return m.get(k); }, get: (k) => m.get(k) ?? 0, reset() {} }; }", false],
    ],
    hints: [
      'Start with `get` on a key that was never touched: it pins down the "missing" value.',
      'Use two keys, so a store with one shared counter gives a wrong number.',
      'After `reset("a")`, check both that "a" is 0 and that "b" kept its count; then open a second store.',
    ],
    explanation: 'A contract lists what callers may rely on: the starting value, the return of `incr`, isolation between keys and between instances. Each broken candidate is a way fakes really drift: `undefined` for missing, old-versus-new return values, state shared through a module-level variable. Running this suite against the production store and the fake keeps them interchangeable.',
    skills: ['testing', 'test-design'],
  }),
  ...misleadingExtras,
  testEx({
    slug: 'contract-user-repo',
    title: 'Challenge: the user repository contract',
    difficulty: 3,
    prelude: DB,
    prompt: 'Write the contract test that keeps a fake user repository honest against the real one.\n\nCandidate: `makeRepo()` returns a fresh, empty repository with:\n\n- `insert({ email, name })`: stores the user and returns `{ id, email, name }`; ids are positive integers, different for each user. A second insert with an email that is already stored throws an `Error` with message `email taken`. Emails are unique **ignoring letter case**.\n- `findByEmail(email)`: the stored `{ id, email, name }` (lookup also ignores case; the email comes back as it was stored), or `null` when there is none.\n\nReturned objects are copies: mutating one must not change what the repository returns later.\n\nExport `verify(makeRepo)`. One of the correct candidates is a real SQLite repository; the broken ones are fakes that have drifted from it.\n\n' + SQL_NOTE,
    signature: 'verify(makeRepo)',
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(makeRepo) {
        const repo = makeRepo();
        assert.equal(repo.findByEmail('kai@example.test'), null);

        const kai = repo.insert({ email: 'Kai@Example.test', name: 'Kai' });
        assert.equal(kai.email, 'Kai@Example.test');
        assert.equal(kai.name, 'Kai');
        assert.ok(Number.isInteger(kai.id) && kai.id > 0);

        const ana = repo.insert({ email: 'ana@example.test', name: 'Ana' });
        assert.notEqual(ana.id, kai.id);

        assert.deepEqual(repo.findByEmail('kai@example.test'), { id: kai.id, email: 'Kai@Example.test', name: 'Kai' });
        assert.throws(() => repo.insert({ email: 'KAI@example.test', name: 'Twin' }), { message: 'email taken' });
        assert.equal(repo.findByEmail('KAI@EXAMPLE.TEST').name, 'Kai');

        const found = repo.findByEmail('ana@example.test');
        found.name = 'changed';
        ana.name = 'changed too';
        assert.equal(repo.findByEmail('ana@example.test').name, 'Ana');
      }
    `,
    candidates: REPO_CANDIDATES,
    hints: [
      'Look up an email before inserting anything and compare with `null` exactly (`assert.equal`, not a truthiness check).',
      'Insert a mixed-case email, then find it and try to insert it again using different letter case.',
      'Mutate both the object `insert` returned and one `findByEmail` returned, then read the user again.',
    ],
    explanation: 'Each assertion nails down something a fake gets wrong when it drifts: the missing value, the uniqueness rule, case-insensitive matching (the real table uses `COLLATE NOCASE`), and fresh objects per read. The suite passes against real SQLite, which proves the contract describes production and not just somebody\'s idea of it. Fakes that pass the same suite can be trusted in fast unit tests.',
    skills: ['testing', 'data-integrity'],
  }),
  matchEx({
    slug: 'match-double-smells',
    title: 'Smell and consequence',
    prompt: 'Match each habit with the trouble it causes.',
    pairs: [
      ['Every collaborator is stubbed', 'Integration bugs stay invisible'],
      ['Asserting internal call order', 'Refactors break green behaviour'],
      ['Fake never compared with real', 'Tests pass on stale behaviour'],
      ['Only checking a call count', 'Wrong arguments go unnoticed'],
    ],
    hints: ['Ask what each test can no longer see.'],
    explanation: 'Each habit removes something from the test\'s field of view: the real collaborator, the outcome, the current contract, or the data that was passed. The cure is the same in every case: move the assertion to observable behaviour and keep at least one test that runs the real thing.',
    skills: ['test-design'],
  }),
  testEx({
    slug: 'test-checkout-charge',
    title: 'Write the test: charge exactly once',
    prompt: 'Here the interaction **is** the outcome, so a spy is the right tool.\n\nCandidate: `checkout(cart, payments)`. `cart` is an array of `{ priceCents, qty }`; `payments.charge(amountCents)` returns `{ ok: true, ref }` or `{ ok: false }`.\n\nContract:\n\n1. An empty cart returns `{ status: "empty" }` and never calls `charge`.\n2. Otherwise `charge` is called exactly once with the total (`priceCents * qty` summed).\n3. If the charge succeeds return `{ status: "paid", ref, totalCents }`; if it does not, return `{ status: "declined" }`. A decline is **not** retried.\n\nExport `verify(checkout)`. Build a payments double that records the amounts it was asked to charge and returns what your test tells it to.',
    signature: 'verify(checkout)',
    solution: code`
      import assert from 'node:assert/strict';

      function makePayments(result) {
        const amounts = [];
        return {
          amounts,
          charge(amount) {
            amounts.push(amount);
            return result;
          },
        };
      }

      export async function verify(checkout) {
        const cart = [
          { priceCents: 250, qty: 2 },
          { priceCents: 199, qty: 1 },
        ];

        const paying = makePayments({ ok: true, ref: 'ch_1' });
        assert.deepEqual(checkout(cart, paying), { status: 'paid', ref: 'ch_1', totalCents: 699 });
        assert.deepEqual(paying.amounts, [699]);

        const declining = makePayments({ ok: false });
        assert.deepEqual(checkout(cart, declining), { status: 'declined' });
        assert.deepEqual(declining.amounts, [699]);

        const unused = makePayments({ ok: true, ref: 'ch_2' });
        assert.deepEqual(checkout([], unused), { status: 'empty' });
        assert.deepEqual(unused.amounts, []);
      }
    `,
    candidates: [
      ['accepts the reduce implementation', "(cart, payments) => { if (cart.length === 0) return { status: 'empty' }; const totalCents = cart.reduce((sum, i) => sum + i.priceCents * i.qty, 0); const r = payments.charge(totalCents); return r.ok ? { status: 'paid', ref: r.ref, totalCents } : { status: 'declined' }; }", true],
      ['accepts the loop implementation', "(cart, payments) => { let totalCents = 0; for (const item of cart) totalCents += item.qty * item.priceCents; if (!cart.length) return { status: 'empty' }; const result = payments.charge(totalCents); if (!result.ok) return { status: 'declined' }; return { status: 'paid', ref: result.ref, totalCents }; }", true],
      ['detects a total that ignores quantity', "(cart, payments) => { if (cart.length === 0) return { status: 'empty' }; const totalCents = cart.reduce((sum, i) => sum + i.priceCents, 0); const r = payments.charge(totalCents); return r.ok ? { status: 'paid', ref: r.ref, totalCents } : { status: 'declined' }; }", false],
      ['detects an empty cart that is charged zero', "(cart, payments) => { const totalCents = cart.reduce((sum, i) => sum + i.priceCents * i.qty, 0); const r = payments.charge(totalCents); if (cart.length === 0) return { status: 'empty' }; return r.ok ? { status: 'paid', ref: r.ref, totalCents } : { status: 'declined' }; }", false],
      ['detects a declined charge that is retried', "(cart, payments) => { if (cart.length === 0) return { status: 'empty' }; const totalCents = cart.reduce((sum, i) => sum + i.priceCents * i.qty, 0); let r = payments.charge(totalCents); if (!r.ok) r = payments.charge(totalCents); return r.ok ? { status: 'paid', ref: r.ref, totalCents } : { status: 'declined' }; }", false],
      ['detects a decline reported as paid', "(cart, payments) => { if (cart.length === 0) return { status: 'empty' }; const totalCents = cart.reduce((sum, i) => sum + i.priceCents * i.qty, 0); const r = payments.charge(totalCents); return { status: 'paid', ref: r.ref, totalCents }; }", false],
      ['detects a charge made twice on success', "(cart, payments) => { if (cart.length === 0) return { status: 'empty' }; const totalCents = cart.reduce((sum, i) => sum + i.priceCents * i.qty, 0); payments.charge(totalCents); const r = payments.charge(totalCents); return r.ok ? { status: 'paid', ref: r.ref, totalCents } : { status: 'declined' }; }", false],
      ['detects a receipt without the charge reference', "(cart, payments) => { if (cart.length === 0) return { status: 'empty' }; const totalCents = cart.reduce((sum, i) => sum + i.priceCents * i.qty, 0); const r = payments.charge(totalCents); return r.ok ? { status: 'paid', totalCents } : { status: 'declined' }; }", false],
    ],
    hints: [
      'Your double needs two things: an array of the amounts it received, and a result you choose per test.',
      'Compare the whole amounts array (`[699]`), which checks the count and the value together.',
      'Three scenarios: a successful charge, a decline, and an empty cart. Use an item with `qty` above 1.',
    ],
    explanation: 'Money leaving an account is an effect with no state for the test to read, so the recorded calls are the evidence. Comparing the whole list of amounts catches both the double charge and the retry, which a "was called" check would miss. The result object is still asserted too: outcome first, interaction where the interaction is the effect.',
    skills: ['testing', 'idempotency'],
  }),
  stepsEx({
    slug: 'steps-interaction-to-state',
    title: 'Worked example: from call checks to outcome checks',
    prompt: 'Rewrite a brittle interaction test as a state test, step by step.',
    steps: [
      {
        text: 'The test under review:\n\n~~~js\nconst repo = { find: spy(() => task), save: spy() };\ncompleteTask(7, repo);\nassert.equal(repo.find.calls.length, 1);\nassert.equal(repo.save.calls.length, 1);\n~~~\n\nIt asserts two call counts and nothing else.',
        question: 'Which bug would this test let through?',
        options: ['It saves the task unchanged', 'completeTask never calls save', 'completeTask throws a TypeError', 'completeTask calls save twice'],
        answer: 0,
      },
      {
        text: 'Saving the **unchanged** task still calls `find` once and `save` once, so the test stays green. The counts say a conversation happened, not what was said.\n\nFirst repair: swap the two spies for the in-memory **fake** repo, seeded with an open task.',
        question: 'With a fake, what can the test read after the act?',
        options: ['The number of SQL statements', 'The stored task', 'Nothing more than before', 'The order of internal calls'],
        answer: 1,
      },
      {
        text: 'The stored task:\n\n~~~js\nconst repo = createFakeTaskRepo([{ id: 7, status: "open" }]);\ncompleteTask(7, repo);\nassert.equal(repo.get(7).status, "done");\n~~~\n\nNow the bug from step 1 fails the test. One more decision: should the call-count assertions stay?',
        question: 'Keep `find` called once / `save` called once?',
        options: ['Keep both for safety', 'Keep only the save count', 'Remove both', 'Add a third for get'],
        answer: 2,
      },
      {
        text: 'Remove both. They add no protection the state assertion lacks, and they would fail if `completeTask` were changed to use a single `repo.update(id, patch)` call, a change with no effect on behaviour.\n\nThe finished test has one arrange line, one act line and one assertion about what is true afterwards.',
      },
    ],
    hints: ['For each assertion ask: which broken implementation makes this fail?'],
    explanation: 'An assertion is worth keeping when some plausible bug makes it fail and no harmless refactor does. Call counts on a repository usually fail the second test and often the first. A fake turns "what was called" into "what is stored", which is the thing users care about.',
    skills: ['test-design'],
  }),
  writtenEx({
    slug: 'review-over-mocked-test',
    title: 'Review: a fully mocked service test',
    difficulty: 2,
    format: 'pr-review',
    prompt: 'A pull request adds this test and nothing else for a new `transferSeat(orgId, fromUserId, toUserId, deps)` function, which moves a paid seat between two members inside a transaction:\n\n~~~js\ntest("transfers a seat", async () => {\n  const db = { transaction: vi.fn(async (fn) => fn(db)), query: vi.fn().mockResolvedValue({ rows: [{ seats: 1 }] }) };\n  const audit = { log: vi.fn() };\n  await transferSeat(1, 10, 20, { db, audit });\n  expect(db.transaction).toHaveBeenCalledTimes(1);\n  expect(db.query).toHaveBeenCalledTimes(3);\n  expect(audit.log).toHaveBeenCalled();\n});\n~~~\n\nWrite the review comment. Say what the test does and does not prove, name at least two concrete bugs it would let through, and propose what to test instead (and at which level).',
    starter: 'What it proves:\n\nBugs it lets through:\n\nWhat I would ask for instead:\n',
    solution: 'What it proves: only that transferSeat calls transaction once, query three times and audit.log at least once, given a db stub that answers every query with the same row. No SQL runs.\n\nBugs it lets through: (1) the wrong user loses or gains the seat (arguments to query are never checked, and no state exists to read); (2) the UPDATE statements have a typo or a wrong WHERE clause, since the stub accepts any SQL; (3) the second write fails and the first is not rolled back, because the stubbed transaction just calls the function; (4) the "from" member has no seat to give; (5) the audit entry has the wrong ids. It also breaks on harmless refactors: merging two queries into one changes the count from 3 to 2.\n\nInstead: an integration test against a real test database (in-memory SQLite here): seed an org with two members, one holding a seat; call transferSeat; assert the rows afterwards (from has 0, to has 1, the org total is unchanged). Add a failure-path test that forces the second write to fail and asserts nothing changed. Keep a spy only for audit.log, where the call is the outcome, and assert its arguments. Drop the query-count assertions.',
    rubric: [
      { id: 'proves-little', label: 'States that the test only proves calls were made against stubs, and that no real SQL or transaction behaviour runs.' },
      { id: 'two-bugs', label: 'Names at least two specific bugs the test would miss (e.g. wrong user updated, bad SQL, missing rollback, wrong audit data).' },
      { id: 'brittle', label: 'Points out that the query-count assertion fails on behaviour-preserving refactors.' },
      { id: 'state-test', label: 'Proposes a test against a real database that asserts the resulting rows, including a failure/rollback case.' },
      { id: 'spy-where-right', label: 'Keeps interaction verification only where the call is the outcome (the audit log) and asks for its arguments to be checked.' },
    ],
    hints: ['Ask what would still pass if the two user ids were swapped inside the function.', 'Which part of this feature only a real database can check?'],
    explanation: 'A good review of a test asks "which bugs make this fail?" and "which harmless changes make this fail?". Here the answers are "almost none" and "most refactors", the worst combination. Data-moving code is tested most cheaply against a real database with assertions on rows, which the next module practises.',
    skills: ['testing', 'sql-transactions'],
  }),
]);

export default module_(M, 'Test Doubles', [handRolled, misleading]);
