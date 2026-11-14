import { lesson, codeEx, quiz, outputEx, spotEx, branchEx, traceStateEx, code } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';

// ---------- Lesson: await-pitfalls (wave 15, A-18 salvage written fresh) ----------
// Three bugs that pass code review: the floating promise, forEach with an async callback, and sequential
// awaits for independent work. Plus the async predicate that keeps everything.

const QUIET = "process.on('unhandledRejection', () => {});";

const traceItem = await traceStateEx({
  slug: 'trace-peak-in-flight',
  title: 'Trace the in-flight counter',
  skills: ['async-control-flow'],
  code: code`
    let active = 0;
    let peak = 0;
    async function lookup(id) {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 10));
      active -= 1;
      return id;
    }
    async function main() {
      for (const id of [1, 2, 3]) await lookup(id);
      console.log('sequential peak', peak);
      peak = 0;
      await Promise.all([1, 2, 3].map(lookup));
      console.log('parallel peak', peak);
    }
    main();
  `,
  probes: { 6: ['id', 'active', 'peak'] },
  ask: [{ line: 6, visit: 2, vars: ['active', 'peak'] }, { line: 6, visit: 5, vars: ['active', 'peak'] }, { line: 6, visit: 6, vars: ['active', 'peak'] }],
  hints: ['Line 6 is the moment a lookup starts waiting. In the loop, how many lookups are waiting at once?', 'Visits 4 to 6 come from the Promise.all, which starts all three lookups in the same tick.'],
  explanation:
    'In the loop, each lookup finishes (active back to 0) before the next one starts, so the counter never passes 1. `Promise.all([1, 2, 3].map(lookup))` calls `lookup` three times before anything is awaited, so the second and third lookups start while the earlier ones are still waiting. An in-flight counter like this is how the tests in this lesson tell a sequential loop from a parallel one without measuring time.',
});

export default lesson(
  'await-pitfalls',
  'Await Pitfalls',
  `
## Three bugs that pass code review

\`await\` makes async code read like synchronous code. That is exactly why these bugs survive review: each one runs, and usually works in a demo.

### 1. The floating promise

\`\`\`js
async function updateTask(db, audit, task) {
  await db.save(task);
  audit.record('task.updated', task.id);   // no await, no .catch
  return { ok: true };
}
\`\`\`

\`audit.record\` returns a promise that nobody holds. If it rejects, the caller has already been told \`{ ok: true }\`, and since Node 15 an unhandled rejection **crashes the process** by default. Decide which of two things you mean:

- the call is part of the operation: \`await\` it, so its failure is the operation's failure;
- it is genuinely fire-and-forget (analytics, a welcome email): detach it **on purpose**, with a handler: \`audit.record(...).catch((err) => log.warn(err.message))\`.

### 2. \`forEach\` with an async callback

\`\`\`js
async function importRows(rows, save) {
  rows.forEach(async (row) => {
    await save(row);
  });
  return 'done';   // runs before a single save has finished
}
\`\`\`

Line by line: \`forEach\` calls the callback for each row. Each call runs until its \`await\`, returns a pending promise, and \`forEach\` throws that promise away. So the loop ends at once, \`'done'\` is returned while every save is still in flight, and a failed save becomes an unhandled rejection. The fix depends on what you need:

\`\`\`js
for (const row of rows) await save(row);        // one at a time, in order
await Promise.all(rows.map((row) => save(row))); // all at once
\`\`\`

The same trap hides in \`filter\`, \`some\` and \`find\`: an async predicate returns a promise, and a promise is always truthy.

### 3. Sequential awaits for independent work

\`\`\`js
for (const id of ids) {
  users.push(await fetchUser(id));   // 10 ids × 100 ms ≈ 1 s
}
\`\`\`

This is correct, just slow: each request waits for the previous one even though none of them needs the others' results. \`await Promise.all(ids.map(fetchUser))\` takes about as long as the slowest request (≈ 100 ms). When the server cannot take them all at once, cap the concurrency (the \`mapLimit\` pool you build in **Async Utilities**, two lessons on) instead of falling back to one at a time.

### Common mistakes

- "Fixing" the forEach bug with \`await rows.forEach(...)\`: \`forEach\` returns \`undefined\`, so the \`await\` waits for nothing.
- Wrapping the floating call in \`try/catch\` without \`await\`: the rejection happens after the try block has ended.
- Writing \`void audit.record(...)\` to silence a linter: it documents the intent but still crashes on rejection. Add the \`.catch\`.
`,
  [
    quiz({
      slug: 'quiz-await-foreach',
      skills: ['async-control-flow'],
      prompt: 'An async function runs `await rows.forEach(async (row) => { await save(row); })`. What does that `await` wait for?',
      options: [
        'Nothing: `forEach` returns `undefined`, so it resolves at once',
        'Every save: await collects the callbacks\' promises',
        'Only the first save; the rest run later',
        'Each save in turn, one row at a time',
      ],
      answer: 0,
      hints: ['What does `forEach` itself return?'],
      explanation:
        '`forEach` always returns `undefined` and ignores whatever its callback returns. Awaiting `undefined` just yields one microtask, so the function carries on while every save is still pending. Use `for...of` with `await`, or `await Promise.all(rows.map(...))`.',
    }),
    quiz({
      slug: 'quiz-floating-rejection',
      skills: ['async-control-flow', 'error-handling'],
      prompt: 'In Node 22, a request handler calls `audit.record(event)` without `await` or `.catch`, and that promise rejects. What happens?',
      options: [
        'The rejection is unhandled, and by default Node ends the process',
        'Nothing visible: the rejected promise is garbage-collected along with its error',
        'The handler\'s next `await` throws it',
        'Node logs a warning and carries on',
      ],
      answer: 0,
      hints: ['What has been the default for `--unhandled-rejections` since Node 15?'],
      explanation:
        'Since Node 15 the default mode is `throw`: an unhandled rejection is raised as an uncaught exception and the process exits. That turns a failed audit write into an outage. Either `await` the call so its failure is the request\'s failure, or detach it deliberately with `.catch(...)`.',
    }),
    quiz({
      slug: 'quiz-filter-async',
      skills: ['async-control-flow'],
      prompt: '`const active = users.filter(async (u) => await isActive(u));` Which users end up in `active`?',
      options: [
        'Only the active users, once their promises resolve inside `filter`',
        'All of them: each callback returns a promise, and a promise is truthy',
        'None of them: `filter` treats each pending promise as the value `false`',
        'The active users, but in completion order instead of input order',
      ],
      answer: 1,
      hints: ['What does an async function return, and is that value truthy?'],
      explanation:
        '`filter` is synchronous: it tests the callback\'s return value immediately, and an async callback returns a promise object every time. Objects are truthy, so every user is kept. Resolve the checks first (`await Promise.all(users.map(isActive))`), then filter with the plain booleans.',
    }),
    quiz({
      slug: 'quiz-sequential-cost',
      skills: ['async-control-flow'],
      prompt: 'A handler awaits ten independent 100 ms lookups one by one in a `for...of` loop. Roughly how long does it take, and what is the usual fix?',
      options: [
        'About 100 ms; it is already parallel because each lookup is async',
        'About 1 s; start every lookup first, then `await Promise.all(...)`',
        'About 1 s; replace the loop with `forEach`, which runs callbacks in parallel',
        'About 100 ms; but it rejects early, so wrap each lookup in a try/catch',
      ],
      answer: 1,
      hints: ['Does the second lookup start before the first one has finished?'],
      explanation:
        'Each `await` suspends the loop until that lookup finishes, so the total is the sum: 10 × 100 ms. Independent lookups should all start before anything is awaited, which costs only the slowest one. `forEach` would also start them together, but nothing would wait for them.',
    }),
    outputEx({
      slug: 'output-foreach-returns-early',
      skills: ['async-control-flow'],
      difficulty: 2,
      code: code`
        const log = [];
        const save = async (row) => {
          await new Promise((resolve) => setTimeout(resolve, 1));
          log.push('saved ' + row);
        };
        async function importRows(rows) {
          rows.forEach(async (row) => {
            await save(row);
          });
          log.push('returned');
        }
        async function main() {
          await importRows(['a', 'b']);
          console.log(log.join(', '));
          await new Promise((resolve) => setTimeout(resolve, 20));
          console.log(log.join(', '));
        }
        main();
      `,
      hints: ['When `importRows` finishes, has any timer inside `save` fired yet?'],
      explanation:
        'Awaiting `importRows` waits only for its own body, and the body does not wait for the saves: `forEach` discarded their promises. So the first line is just "returned". The saves finish later, and only the second print, after an explicit 20 ms wait, shows them. In production that second line never comes: the caller already reported success.',
    }),
    traceItem,
    codeEx({
      slug: 'fix-foreach-import',
      skills: ['async-control-flow', 'error-handling'],
      title: 'Fix: the import that finishes too early',
      tier: 'core',
      format: 'debugging',
      prompt: code`
        \`importRows(rows, save)\` should save every row and resolve with the number of rows saved. It resolves before the saves finish, and a failed save crashes the process instead of rejecting \`importRows\`.

        Fix it so that:
        - it resolves only after every \`save(row)\` has finished, with \`rows.length\`;
        - if any save rejects, \`importRows\` rejects with that error.

        One at a time or all at once are both fine.
      `,
      starter: code`
        export async function importRows(rows, save) {
          rows.forEach(async (row) => {
            await save(row);
          });
          return rows.length;
        }
      `,
      solution: code`
        export async function importRows(rows, save) {
          for (const row of rows) {
            await save(row);
          }
          return rows.length;
        }
      `,
      tests: [
        { name: 'waits for every save', code: `${QUIET} assert.equal(typeof mod.importRows, 'function', 'export importRows'); const saved = []; const save = (row) => new Promise((resolve) => setTimeout(() => { saved.push(row); resolve(); }, 5)); const n = await mod.importRows(['a', 'b', 'c'], save); assert.equal(n, 3); assert.deepStrictEqual([...saved].sort(), ['a', 'b', 'c'], 'every save must have finished before importRows resolves');` },
        { name: 'a failed save rejects importRows', code: `${QUIET} const save = async (row) => { await new Promise((resolve) => setTimeout(resolve, 2)); if (row === 'b') throw new Error('row b failed'); }; await assert.rejects(mod.importRows(['a', 'b', 'c'], save), /row b failed/);` },
        { name: 'empty input resolves with 0', code: `${QUIET} assert.equal(await mod.importRows([], async () => { throw new Error('should not be called'); }), 0);` },
      ],
      hints: [
        'What does `forEach` do with the promise each async callback returns?',
        'Replace the `forEach` with a loop that can `await`, or collect the promises and await them together.',
        '`for (const row of rows) await save(row);` waits for each save and lets a rejection propagate.',
      ],
      explanation:
        '`for...of` with `await` suspends `importRows` until each save settles, so the function resolves only when the work is done, and a rejection propagates out of the loop as the function\'s own rejection. `await Promise.all(rows.map((row) => save(row)))` is the parallel alternative and passes too. `await rows.forEach(...)` does not: it awaits `undefined`.',
    }),
    codeEx({
      slug: 'parallel-lookups',
      skills: ['async-control-flow'],
      title: 'Fix: ten lookups, one at a time',
      tier: 'core',
      format: 'debugging',
      prompt: code`
        \`loadNames(ids, fetchUser)\` is correct but slow: it awaits each lookup before starting the next, although the lookups do not depend on each other.

        Make the lookups run in parallel. Keep the names in the order of \`ids\`, and reject if any lookup rejects. The tests count how many lookups are in flight at once.
      `,
      starter: code`
        export async function loadNames(ids, fetchUser) {
          const names = [];
          for (const id of ids) {
            const user = await fetchUser(id);
            names.push(user.name);
          }
          return names;
        }
      `,
      solution: code`
        export async function loadNames(ids, fetchUser) {
          const users = await Promise.all(ids.map((id) => fetchUser(id)));
          return users.map((user) => user.name);
        }
      `,
      tests: [
        { name: 'all lookups are in flight together', code: "assert.equal(typeof mod.loadNames, 'function', 'export loadNames'); let active = 0; let peak = 0; const fetchUser = async (id) => { active += 1; peak = Math.max(peak, active); await new Promise((resolve) => setTimeout(resolve, 5)); active -= 1; return { id, name: 'user' + id }; }; await mod.loadNames([1, 2, 3, 4], fetchUser); assert.equal(peak, 4, 'expected all 4 lookups in flight at once, saw at most ' + peak);" },
        { name: 'names follow the order of ids, not completion order', code: "const fetchUser = (id) => new Promise((resolve) => setTimeout(() => resolve({ id, name: 'user' + id }), 20 - id * 5)); assert.deepStrictEqual(await mod.loadNames([1, 2, 3], fetchUser), ['user1', 'user2', 'user3']);" },
        { name: 'a failed lookup rejects', code: "const fetchUser = async (id) => { if (id === 2) throw new Error('user 2 unavailable'); return { id, name: 'user' + id }; }; await assert.rejects(mod.loadNames([1, 2, 3], fetchUser), /user 2 unavailable/);" },
        { name: 'no ids, no lookups', code: "let calls = 0; assert.deepStrictEqual(await mod.loadNames([], async () => { calls += 1; }), []); assert.equal(calls, 0);" },
      ],
      hints: [
        'Start every lookup before you await any of them.',
        '`ids.map((id) => fetchUser(id))` gives an array of promises; one `await Promise.all(...)` collects them in input order.',
      ],
      explanation:
        '`ids.map` calls `fetchUser` for every id in the same tick, so all four lookups are in flight before the single `await`. `Promise.all` returns results by input position, whatever order they finished in, and rejects as soon as one lookup fails. The in-flight counter proves the parallelism without timing anything.',
    }),
    codeEx({
      slug: 'detach-on-purpose',
      skills: ['async-control-flow', 'error-handling'],
      title: 'Await one call, detach the other',
      prompt: code`
        Export async \`signUp(user, deps)\` where \`deps\` is \`{ save, sendWelcome, log }\`:
        - \`await deps.save(user)\`: the response depends on it, so a failed save must reject \`signUp\`;
        - start \`deps.sendWelcome(user)\` but do **not** wait for it (email can be slow);
        - if the email rejects, call \`deps.log('welcome email failed: ' + err.message)\` instead of crashing;
        - resolve with \`{ id: user.id }\`.
      `,
      starter: 'export async function signUp(user, deps) {\n  // your code here\n}\n',
      solution: code`
        export async function signUp(user, deps) {
          await deps.save(user);
          deps.sendWelcome(user).catch((err) => {
            deps.log('welcome email failed: ' + err.message);
          });
          return { id: user.id };
        }
      `,
      tests: [
        { name: 'does not wait for the email', code: "assert.equal(typeof mod.signUp, 'function', 'export signUp'); const out = await mod.signUp({ id: 7 }, { save: async () => {}, sendWelcome: () => new Promise(() => {}), log: () => {} }); assert.deepStrictEqual(out, { id: 7 });" },
        { name: 'a failed email is logged, not unhandled', code: "let unhandled = 0; const onUnhandled = () => { unhandled += 1; }; process.on('unhandledRejection', onUnhandled); const logs = []; try { await mod.signUp({ id: 1 }, { save: async () => {}, sendWelcome: async () => { throw new Error('smtp down'); }, log: (m) => logs.push(m) }); await new Promise((resolve) => setTimeout(resolve, 10)); } finally { process.off('unhandledRejection', onUnhandled); } assert.deepStrictEqual(logs, ['welcome email failed: smtp down']); assert.equal(unhandled, 0, 'the email rejection was not handled');" },
        { name: 'a failed save rejects signUp and sends no email', code: "let sent = 0; await assert.rejects(mod.signUp({ id: 2 }, { save: async () => { throw new Error('db down'); }, sendWelcome: async () => { sent += 1; }, log: () => {} }), /db down/); assert.equal(sent, 0, 'do not email a user who was not saved');" },
        { name: 'saves before emailing', code: "const order = []; await mod.signUp({ id: 3 }, { save: async () => { await new Promise((resolve) => setTimeout(resolve, 5)); order.push('save'); }, sendWelcome: async () => { order.push('email'); }, log: () => {} }); assert.deepStrictEqual(order, ['save', 'email']);" },
      ],
      hints: [
        'Two calls, two policies: one is awaited, the other is started and given its own error handler.',
        '`deps.sendWelcome(user).catch(...)` attaches a handler without waiting for the email.',
      ],
      explanation:
        'Awaiting `save` makes its failure the request\'s failure, which is right: there is no account without it. The email is detached deliberately: the handler starts it, attaches a `.catch` so a rejection is logged instead of crashing the process, and returns without waiting. A bare `deps.sendWelcome(user)` would pass the first test and fail the second; `await deps.sendWelcome(user)` would hang on the first.',
    }),
    codeEx({
      slug: 'async-filter',
      skills: ['async-control-flow', 'data-transformation'],
      title: 'Fix: the filter that keeps everyone',
      format: 'debugging',
      prompt: code`
        \`activeUsers(users, isActive)\` should return only the users for whom the async check \`isActive(user)\` resolves to \`true\`, in input order. It returns every user. Fix it.
      `,
      starter: code`
        export async function activeUsers(users, isActive) {
          return users.filter(async (user) => await isActive(user));
        }
      `,
      solution: code`
        export async function activeUsers(users, isActive) {
          const flags = await Promise.all(users.map((user) => isActive(user)));
          return users.filter((user, i) => flags[i]);
        }
      `,
      tests: [
        { name: 'keeps only active users', code: "assert.equal(typeof mod.activeUsers, 'function', 'export activeUsers'); const users = [{ id: 1, on: true }, { id: 2, on: false }, { id: 3, on: true }]; const out = await mod.activeUsers(users, async (u) => u.on); assert.deepStrictEqual(out.map((u) => u.id), [1, 3]);" },
        { name: 'input order, even when checks finish out of order', code: "const users = [{ id: 1 }, { id: 2 }, { id: 3 }]; const isActive = (u) => new Promise((resolve) => setTimeout(() => resolve(u.id !== 2), 15 - u.id * 4)); const out = await mod.activeUsers(users, isActive); assert.deepStrictEqual(out.map((u) => u.id), [1, 3]);" },
        { name: 'nobody active', code: "assert.deepStrictEqual(await mod.activeUsers([{ id: 1 }], async () => false), []);" },
      ],
      hints: [
        'What does the async predicate return to `filter`?',
        'Resolve every check first, then filter with the plain booleans by index.',
      ],
      explanation:
        '`filter` tests whatever the callback returns right away, and an async callback returns a promise, which is truthy. Resolving the checks first with `Promise.all` gives an array of booleans in input order; filtering by index then keeps exactly the active users. A `for...of` loop that awaits each check and pushes the active ones also passes.',
    }),
    spotEx({
      slug: 'spot-unawaited-permission',
      skills: ['async-control-flow', 'authorization'],
      title: 'Anyone can delete',
      prompt: '`canEdit(user, task)` is async and correctly resolves `false` for users who do not own the task. Yet any logged-in user can delete any task. Click the line that causes it.',
      code: code`
        async function deleteTask(db, user, id) {
          const task = await db.findTask(id);
          if (!task) throw new NotFoundError('task ' + id);
          const allowed = canEdit(user, task);
          if (!allowed) throw new ForbiddenError('not your task');
          await db.removeTask(id);
        }
      `,
      bugLines: [4],
      hints: ['What is the value of `allowed` before anything has been awaited?'],
      explanation:
        'Without `await`, `allowed` is a pending promise, and a promise is truthy, so `!allowed` is always `false` and the guard never fires. The fix is `const allowed = await canEdit(user, task);`. TypeScript\'s `no-misused-promises` and `no-floating-promises` lint rules catch exactly this.',
    }),
    branchEx({
      slug: 'debug-import-job',
      skills: ['async-control-flow', 'debugging'],
      title: 'The nightly import that lies',
      prompt: 'The nightly import job logs **"imported 500 rows"** in about 40 ms. The next morning the table holds anywhere from 0 to 120 new rows, and the job process sometimes exits with an error a few seconds after that log line.',
      steps: [
        {
          text: 'Nothing else changed recently. The import takes far less time than 500 inserts should.',
          question: 'What do you look at first?',
          options: [
            { text: 'The output that follows the "imported" line, including any crash', correct: true, result: 'After the log line Node printed an unhandled rejection: `SQLITE_BUSY: database is locked`, then exited.' },
            { text: 'Add a retry around the whole job and run it again', result: 'The rerun logs "imported 500 rows" in 40 ms again and inserts 90 rows. Retrying a job that does not wait for its own work changes nothing.' },
            { text: 'Raise the database connection pool from 5 to 50', result: 'More rows get in before the crash, and the database now reports lock contention. The log still appears after 40 ms.' },
          ],
        },
        {
          text: 'The insert loop is:\n\n```js\nrows.forEach(async (row) => {\n  await insert(row);\n});\nlog(`imported ${rows.length} rows`);\n```',
          question: 'What is the fix?',
          options: [
            { text: 'Put `await` in front of `rows.forEach(...)`', result: 'Still 40 ms: `forEach` returns `undefined`, so the `await` waits for nothing.' },
            { text: 'Wrap the `forEach` in try/catch to stop the crash', result: 'The crash continues: the inserts reject after the try block has ended, so nothing catches them.' },
            { text: 'Replace `forEach` with `for...of` and `await insert(row)`', correct: true, result: 'The job now takes 50 s, inserts all 500 rows, and a failed insert fails the job with a clear error.' },
          ],
        },
        {
          text: 'Correct, but 50 s is too slow for the night window, and the database accepts about 10 concurrent writers.',
          question: 'How do you speed it up?',
          options: [
            { text: '`await Promise.all(rows.map(insert))` for all 500 rows at once', result: 'Most inserts fail with `SQLITE_BUSY`: 500 concurrent writers against a database that handles about 10.' },
            { text: 'Run the inserts through a pool of 10 (`mapLimit(rows, 10, insert)`)', correct: true, result: 'About 5 s, no lock errors, and failures still reject the job.' },
            { text: 'Keep the loop and move the job to an earlier start time', result: 'It fits for now, but the job still takes 50 s and will outgrow the window as the data grows.' },
          ],
        },
      ],
      resolution: 'The job now waits for its own work, fails loudly when an insert fails, and runs ten inserts at a time. A regression test asserts that the row count equals the input after the import resolves.',
      explanation: 'The symptoms (a success log that arrives too fast, missing rows, a crash after the log) all point at work nobody waited for. Once the work is awaited, speed is a separate decision: bounded concurrency, not "all at once".',
    }),
    testEx({
      slug: 'test-load-names',
      title: 'Write the tests: parallel lookups',
      subject: 'load-names.js',
      skills: ['testing', 'async-control-flow'],
      prompt: code`
        \`loadNames(ids, fetchUser)\` must look up every id **in parallel**, return the names **in the order of \`ids\`**, and **reject** if any lookup fails. Three broken versions shipped in the past. Write \`node:test\` tests that pass against the correct module and catch each broken version.

        Your tests choose \`fetchUser\`, so you control timing: a fake that waits \`setTimeout\` for a different number of milliseconds per id, and counts how many calls are in flight, is all you need.
      `,
      implementation: code`
        export async function loadNames(ids, fetchUser) {
          const users = await Promise.all(ids.map((id) => fetchUser(id)));
          return users.map((user) => user.name);
        }
      `,
      bugs: [
        {
          name: 'awaits one lookup at a time',
          source: code`
            export async function loadNames(ids, fetchUser) {
              const names = [];
              for (const id of ids) names.push((await fetchUser(id)).name);
              return names;
            }
          `,
        },
        {
          name: 'returns names in completion order',
          source: code`
            export async function loadNames(ids, fetchUser) {
              const names = [];
              await Promise.all(ids.map((id) => fetchUser(id).then((user) => { names.push(user.name); })));
              return names;
            }
          `,
        },
        {
          name: 'hides a failed lookup',
          source: code`
            export async function loadNames(ids, fetchUser) {
              const results = await Promise.allSettled(ids.map((id) => fetchUser(id)));
              return results.filter((r) => r.status === 'fulfilled').map((r) => r.value.name);
            }
          `,
        },
      ],
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { loadNames } from './load-names.js';

        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

        test('runs the lookups in parallel', async () => {
          let active = 0;
          let peak = 0;
          const fetchUser = async (id) => {
            active += 1;
            peak = Math.max(peak, active);
            await wait(5);
            active -= 1;
            return { name: 'u' + id };
          };
          await loadNames([1, 2, 3], fetchUser);
          assert.equal(peak, 3);
        });

        test('keeps the order of ids when lookups finish out of order', async () => {
          const fetchUser = async (id) => {
            await wait(30 - id * 10);
            return { name: 'u' + id };
          };
          assert.deepEqual(await loadNames([1, 2], fetchUser), ['u1', 'u2']);
        });

        test('rejects when one lookup fails', async () => {
          const fetchUser = async (id) => {
            if (id === 2) throw new Error('lookup failed');
            return { name: 'u' + id };
          };
          await assert.rejects(loadNames([1, 2], fetchUser), /lookup failed/);
        });
      `,
      hints: [
        'One test per promise in the contract: parallel, input order, rejection.',
        'For order, make the first id the slowest. For parallelism, count calls in flight.',
      ],
      explanation:
        'Each broken version breaks exactly one promise of the contract, so each needs its own test. Timing tests stay deterministic when the fake decides the delays: the slow-first fake exposes completion-order results, the in-flight counter exposes the sequential loop, and a fake that throws for one id exposes `allSettled` hiding the failure.',
    }),
  ]
);
