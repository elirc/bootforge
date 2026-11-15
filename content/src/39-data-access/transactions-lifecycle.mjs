import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, DB, SPY, SEED_MD, q, J } from './_da.mjs';
import { createHash } from 'node:crypto';

const M = 'transactions-lifecycle';
const sha = (s) => createHash('sha256').update(s.replace(/\r\n/g, '\n').trim()).digest('hex');
const MEM = "const { DatabaseSync } = await import('node:sqlite');\nconst mem = () => new DatabaseSync(':memory:');\n";

// ---------- Lesson 1: transactions across repositories ----------

const crossRepo = lesson('cross-repo-transactions', 'Transactions across repositories', `
## Who owns the transaction?

Say \`users.merge()\` and \`posts.reassign()\` each wrap their own work in \`BEGIN\`/\`COMMIT\`. A service calls both. If the second fails, the first has already committed, and the data is half-merged. Worse, if one repository's method calls another's, SQLite throws \`cannot start a transaction within a transaction\`.

The rule: **repositories do not start transactions; the use case (service) does.** All repositories share one connection, and the service wraps the whole use case:

\`\`\`js
function mergeAccounts(db, keepId, dropId) {
  return withTransaction(db, () => {
    posts.reassign(db, dropId, keepId);
    comments.reassign(db, dropId, keepId);
    users.remove(db, dropId);
  });
}
\`\`\`

## Nesting with savepoints

Sometimes a step should be allowed to fail on its own ("try to award a badge; if that fails, carry on"). SQLite supports **savepoints**: named checkpoints inside a transaction.

### Worked example: a depth-aware transaction runner

\`\`\`js
function createTx(db) {
  let depth = 0;
  return {
    run(fn) {
      const name = 'sp_' + depth;
      db.exec(depth === 0 ? 'BEGIN' : 'SAVEPOINT ' + name);
      depth++;
      try {
        const result = fn();
        depth--;
        db.exec(depth === 0 ? 'COMMIT' : 'RELEASE ' + name);
        return result;
      } catch (err) {
        depth--;
        db.exec(depth === 0 ? 'ROLLBACK' : 'ROLLBACK TO ' + name);
        if (depth > 0) db.exec('RELEASE ' + name);
        throw err;
      }
    },
  };
}
\`\`\`

The outermost call uses \`BEGIN\`; inner calls create a savepoint named after their depth. On success an inner call \`RELEASE\`s its savepoint (merging its work into the outer transaction). On failure it rolls back **to** its savepoint, undoing only its own work, then releases it and rethrows. The outer caller can catch that error and continue, or let it propagate and roll back everything.

### Common mistakes

- Starting transactions inside repository methods, so they cannot be composed.
- Passing an \`async\` function to a synchronous helper. The helper commits as soon as the first \`await\` is reached, and later failures are not rolled back.
- Interleaving two async transactions on one connection: SQLite has one transaction per connection, so concurrent callers must take turns.
- Forgetting \`RELEASE\` after \`ROLLBACK TO\`. The savepoint stays on the stack.
`, [
  quiz({
    slug: 'quiz-repo-transactions',
    prompt: '`postsRepo.reassign()` and `usersRepo.remove()` each run `BEGIN ... COMMIT` internally. A merge service calls `reassign` and then `remove`, and `remove` fails. What state is the database in?',
    options: [
      'Posts are reassigned but the user still exists: a half-finished merge',
      'Nothing changed, because both calls were in one request',
      'The user is removed but the posts are not',
      'Everything is rolled back automatically by SQLite when the second call throws',
    ],
    answer: 0,
    hints: ['Each repository committed its own transaction independently.'],
    explanation: 'Each repository committed on its own, so the first step is permanent before the second fails. Moving the transaction boundary up to the service makes the whole merge one atomic unit.',
  }),
  flashcard({
    slug: 'card-nested-begin',
    front: 'What happens if you run `BEGIN` in SQLite while a transaction is already open, and what do you use instead?',
    back: 'SQLite throws `cannot start a transaction within a transaction`. Use `SAVEPOINT name` for a nested checkpoint, then `RELEASE name` on success or `ROLLBACK TO name` (followed by `RELEASE name`) on failure.',
    explanation: 'Savepoints give partial rollback inside one transaction, which is how ORMs implement nested transaction blocks.',
  }),
  stepsEx({
    slug: 'worked-transaction-boundary',
    title: 'Moving the transaction boundary',
    prompt: 'A "close account" use case anonymizes the user\'s comments, unpublishes their posts, and soft-deletes the user. Each step lives in a different repository.',
    steps: [
      { text: 'Today each repository method wraps itself in a transaction. A failure in the third step leaves comments anonymized and posts unpublished for an account that is still active.',
        question: 'Where should `BEGIN` and `COMMIT` live?', options: ['In the closeAccount service, around all three calls', 'In each repository method, as now, so each call stays atomic', 'In the HTTP router'], answer: 0 },
      { text: 'The service owns the boundary: `withTransaction(db, () => { comments.anonymize(...); posts.unpublish(...); users.softDelete(...); })`. Repository methods just run statements on the shared connection.',
        question: 'A later feature makes `users.softDelete` call `sessions.revokeAll` inside its own `withTransaction`. What happens with a plain BEGIN-based helper?', options: ['It throws: cannot start a transaction within a transaction', 'It silently commits the outer transaction and starts a new one', 'It works'], answer: 0 },
      { text: 'Nested BEGIN fails. Make the helper depth-aware: the outermost call uses BEGIN/COMMIT, inner calls use SAVEPOINT/RELEASE.',
        question: 'Revoking sessions fails inside its savepoint and the caller catches the error. What is undone?', options: ['Only the session revocation', 'The whole close-account transaction', 'Nothing'], answer: 0 },
      { text: '`ROLLBACK TO` the savepoint undoes only the inner work; the outer transaction continues and can still commit. If the error is not caught, it propagates to the outermost level, which rolls back everything.' },
    ],
    hints: ['A transaction should match one business operation.'],
    explanation: 'Transactions belong to use cases. Repositories stay composable because they never decide when to commit, and savepoints allow a step to fail in isolation when the business rules say it may.',
  }),
  codeEx({
    slug: 'nested-tx-runner',
    title: 'A transaction runner with savepoints',
    prompt: 'Export `createTx(db)` returning `{ run(fn), depth() }`. `run(fn)` calls `fn()` and returns its result. The outermost `run` uses `BEGIN`/`COMMIT`/`ROLLBACK`; a nested `run` (called from inside another `fn`) uses `SAVEPOINT sp_<n>` / `RELEASE sp_<n>`, and on error `ROLLBACK TO sp_<n>` followed by `RELEASE sp_<n>`. Errors are always rethrown. `depth()` returns the current nesting level (0 when idle, also after errors).',
    starter: S('createTx(db)'),
    solution: code`
      export function createTx(db) {
        let level = 0;
        return {
          depth: () => level,
          run(fn) {
            const name = 'sp_' + level;
            db.exec(level === 0 ? 'BEGIN' : 'SAVEPOINT ' + name);
            level++;
            try {
              const result = fn();
              level--;
              db.exec(level === 0 ? 'COMMIT' : 'RELEASE ' + name);
              return result;
            } catch (err) {
              level--;
              if (level === 0) db.exec('ROLLBACK');
              else {
                db.exec('ROLLBACK TO ' + name);
                db.exec('RELEASE ' + name);
              }
              throw err;
            }
          },
        };
      }
    `,
    tests: [
      t('inner failure undoes only the inner work', `${has('createTx')}${DB}
        const tx = mod.createTx(db);
        const count = () => db.prepare('SELECT COUNT(*) AS n FROM comments').get().n;
        const result = tx.run(() => {
          db.prepare("INSERT INTO comments (post_id, author_id, body) VALUES (1, 1, 'outer')").run();
          assert.equal(tx.depth(), 1);
          try {
            tx.run(() => {
              assert.equal(tx.depth(), 2);
              db.prepare("INSERT INTO comments (post_id, author_id, body) VALUES (1, 1, 'inner')").run();
              throw new Error('badge service down');
            });
          } catch (e) { assert.equal(e.message, 'badge service down'); }
          return 'done';
        });
        assert.equal(result, 'done');
        assert.equal(tx.depth(), 0);
        assert.equal(count(), 7);
        assert.deepStrictEqual(db.prepare('SELECT body FROM comments WHERE id > 6').all().map((r) => r.body), ['outer']);`),
      t('outer failure undoes everything; runner stays usable', `${has('createTx')}${DB}
        const tx = mod.createTx(db);
        assert.throws(() => tx.run(() => {
          db.prepare("UPDATE users SET display_name = 'X' WHERE id = 1").run();
          tx.run(() => db.prepare("UPDATE users SET display_name = 'Y' WHERE id = 2").run());
          throw new Error('boom');
        }), /boom/);
        assert.equal(tx.depth(), 0);
        assert.deepStrictEqual(db.prepare('SELECT display_name FROM users WHERE id IN (1, 2) ORDER BY id').all().map((r) => r.display_name), ['Ada Lovelace', 'Grace Hopper']);
        tx.run(() => tx.run(() => db.prepare("UPDATE users SET display_name = 'Z' WHERE id = 4").run()));
        assert.equal(db.prepare('SELECT display_name FROM users WHERE id = 4').get().display_name, 'Z');`),
      t('a failure two levels down undoes both inner levels only', `${has('createTx')}${DB}
        const tx = mod.createTx(db);
        const add = (body) => db.prepare('INSERT INTO comments (post_id, author_id, body) VALUES (1, 1, ?)').run(body);
        tx.run(() => {
          add('L1');
          try { tx.run(() => { add('L2'); tx.run(() => { add('L3'); }); throw new Error('L2 fails'); }); } catch (e) { assert.equal(e.message, 'L2 fails'); }
          assert.equal(tx.depth(), 1);
        });
        assert.equal(tx.depth(), 0);
        assert.deepStrictEqual(db.prepare('SELECT body FROM comments WHERE id > 6').all().map((r) => r.body), ['L1']);
        assert.equal(tx.run(() => tx.run(() => 'nested value')), 'nested value');`),
    ],
    hints: ['Track the depth in the closure; choose the statement based on it.', 'Decrement the depth before choosing COMMIT/RELEASE or ROLLBACK, in both paths.', 'After `ROLLBACK TO name`, still `RELEASE name`.'],
    explanation: 'One counter decides between a real transaction and a savepoint. Releasing an inner savepoint merges its work into the outer transaction; rolling back to it discards only that work. Keeping the depth correct on the error path is what keeps the runner usable after failures.',
    skills: ['sql-transactions', 'closures'],
  }),
  codeEx({
    slug: 'merge-accounts',
    title: 'Merge two accounts atomically',
    prompt: SEED_MD + '\n\nExport `mergeAccounts(db, keepId, dropId)`. In **one transaction**: move every post and every comment authored by `dropId` to `keepId`, then hard-delete user `dropId`. Return `{ posts, comments }` with the number of rows moved. Throw if `keepId === dropId`. If any step fails (for example `keepId` does not exist, which violates the foreign key), roll back so nothing changes, and rethrow.',
    starter: S('mergeAccounts(db, keepId, dropId)'),
    solution: code`
      export function mergeAccounts(db, keepId, dropId) {
        if (keepId === dropId) throw new Error('cannot merge an account into itself');
        db.exec('BEGIN');
        try {
          const posts = db.prepare('UPDATE posts SET author_id = ? WHERE author_id = ?').run(keepId, dropId).changes;
          const comments = db.prepare('UPDATE comments SET author_id = ? WHERE author_id = ?').run(keepId, dropId).changes;
          db.prepare('DELETE FROM users WHERE id = ?').run(dropId);
          db.exec('COMMIT');
          return { posts, comments };
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      }
    `,
    tests: [
      t('moves posts and comments, deletes the user', `${has('mergeAccounts')}${DB}
        assert.deepStrictEqual(mod.mergeAccounts(db, 1, 4), { posts: 1, comments: 2 });
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users WHERE id = 4').get().n, 0);
        assert.equal(db.prepare('SELECT author_id FROM posts WHERE id = 4').get().author_id, 1);
        assert.deepStrictEqual(db.prepare('SELECT author_id FROM comments WHERE id IN (2, 6)').all().map((r) => r.author_id), [1, 1]);`),
      t('a failure leaves everything unchanged', `${has('mergeAccounts')}${DB}
        const before = JSON.stringify([db.prepare('SELECT * FROM posts ORDER BY id').all(), db.prepare('SELECT * FROM comments ORDER BY id').all(), db.prepare('SELECT * FROM users ORDER BY id').all()]);
        assert.throws(() => mod.mergeAccounts(db, 99, 2), /FOREIGN KEY/);
        const after = JSON.stringify([db.prepare('SELECT * FROM posts ORDER BY id').all(), db.prepare('SELECT * FROM comments ORDER BY id').all(), db.prepare('SELECT * FROM users ORDER BY id').all()]);
        assert.equal(after, before);
        assert.throws(() => mod.mergeAccounts(db, 2, 2));
        assert.deepStrictEqual(mod.mergeAccounts(db, 2, 3), { posts: 1, comments: 0 }, 'connection still usable');`),
      t('a user with no content still goes; others are untouched', `${has('mergeAccounts')}${DB}
        db.prepare("INSERT INTO users (id, email, display_name, created_at) VALUES (5, 'e@x.io', 'E', 't')").run();
        assert.deepStrictEqual(mod.mergeAccounts(db, 1, 5), { posts: 0, comments: 0 });
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users WHERE id = 5').get().n, 0);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM posts WHERE author_id = 2').get().n, 2);
        assert.deepStrictEqual(mod.mergeAccounts(db, 1, 77), { posts: 0, comments: 0 }, 'an unknown dropId moves nothing');`),
    ],
    hints: ['Run the three statements between BEGIN and COMMIT.', 'Use `changes` from each UPDATE for the counts.', 'The FOREIGN KEY error comes from SQLite itself because the test enables `PRAGMA foreign_keys`.'],
    explanation: 'Three statements across three tables form one business operation, so they share one transaction. The database\'s own foreign key check catches the bad target user, and the rollback guarantees no posts are moved to a user that does not exist.',
    skills: ['sql-transactions', 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-savepoint',
    title: 'Assemble a savepoint block',
    prompt: 'Arrange the lines into `nested(db, name, fn)`, which runs `fn` inside a savepoint and undoes only its work on failure.',
    lines: [
      'function nested(db, name, fn) {',
      "  db.exec('SAVEPOINT ' + name);",
      '  try {',
      '    const result = fn();',
      "    db.exec('RELEASE ' + name);",
      '    return result;',
      '  } catch (err) {',
      "    db.exec('ROLLBACK TO ' + name);",
      "    db.exec('RELEASE ' + name);",
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ["    db.exec('ROLLBACK');"],
    hints: ['On failure: undo to the savepoint first, then remove it from the stack.'],
    explanation: '`ROLLBACK TO` undoes the work since the savepoint but keeps the savepoint open, so `RELEASE` must follow it. A plain `ROLLBACK` would abort the entire outer transaction, not just this step.',
    skills: ['sql-transactions', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-async-transaction',
    title: 'The rollback that never happens',
    prompt: 'This helper is used as `await withTransaction(db, async () => { insertOrder(); await chargeCard(); insertPayment(); })`. When `chargeCard()` rejects, the order row **stays** in the database. Click the buggy line.',
    code: code`
      async function withTransaction(db, fn) {
        db.exec('BEGIN');
        try {
          const result = fn();
          db.exec('COMMIT');
          return result;
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      }`,
    bugLines: [4],
    hints: ['What does calling an async function return immediately?'],
    explanation: 'Line 4 calls `fn()` without `await`. An async function returns a pending promise right away, so COMMIT runs before `chargeCard` settles, and its rejection never reaches the catch block. Use `const result = await fn();`.',
    skills: ['debugging', 'async-control-flow'],
  }),
  fillEx({
    slug: 'fill-savepoint-sql',
    title: 'Savepoint statements',
    prompt: 'Fill in the SQLite statements for a nested step.',
    template: "db.exec('___ step1');        // open a nested checkpoint\n// ... on success:\ndb.exec('___ step1');        // merge it into the outer transaction\n// ... on failure:\ndb.exec('___ step1');        // undo only this step\ndb.exec('RELEASE step1');",
    blanks: [['SAVEPOINT'], ['RELEASE'], ['ROLLBACK TO', 'ROLLBACK TO SAVEPOINT']],
    hints: ['The failure path is a two-word statement.'],
    explanation: '`SAVEPOINT` marks a point, `RELEASE` keeps the work and drops the marker, and `ROLLBACK TO` discards work since the marker. The trailing `RELEASE` removes the marker after a rollback.',
    skills: ['sql-transactions'],
  }),
  codeEx({
    slug: 'transactional-decorator',
    title: 'A reentrant transactional wrapper',
    prompt: 'Export `transactional(db)` returning `wrap(fn)`. `wrap(fn)` returns a new function that, when called, runs `fn` with the same arguments inside a transaction and returns its result. It is **reentrant**: if a wrapped function is called while another function wrapped by the same `transactional(db)` is already running, it simply runs inside the existing transaction (no new BEGIN). Any error rolls back the outermost transaction and is rethrown.',
    starter: S('transactional(db)'),
    solution: code`
      export function transactional(db) {
        let active = false;
        return function wrap(fn) {
          return (...args) => {
            if (active) return fn(...args);
            active = true;
            db.exec('BEGIN');
            try {
              const result = fn(...args);
              db.exec('COMMIT');
              return result;
            } catch (err) {
              db.exec('ROLLBACK');
              throw err;
            } finally {
              active = false;
            }
          };
        };
      }
    `,
    tests: [
      t('wrapped functions compose into one transaction', `${has('transactional')}${DB}
        const wrap = mod.transactional(db);
        const rename = wrap((id, name) => db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(name, id).changes);
        const renameBoth = wrap((a, b) => rename(1, a) + rename(2, b));
        assert.equal(renameBoth('A', 'G'), 2);
        assert.deepStrictEqual(db.prepare('SELECT display_name FROM users WHERE id IN (1, 2) ORDER BY id').all().map((r) => r.display_name), ['A', 'G']);
        assert.equal(rename(4, 'M'), 1, 'works standalone too');`),
      t('an inner failure rolls back the whole outer call', `${has('transactional')}${DB}
        const wrap = mod.transactional(db);
        const rename = wrap((id, name) => { if (!name) throw new Error('name required'); return db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(name, id).changes; });
        const renameBoth = wrap((a, b) => rename(1, a) + rename(2, b));
        assert.throws(() => renameBoth('Changed', ''), /name required/);
        assert.equal(db.prepare('SELECT display_name FROM users WHERE id = 1').get().display_name, 'Ada Lovelace');
        assert.equal(renameBoth('A2', 'G2'), 2, 'usable after an error');`),
      t('the runner resets after an error, so a later failure still rolls back', `${has('transactional')}${DB}
        const wrap = mod.transactional(db);
        const insert = wrap((body) => Number(db.prepare('INSERT INTO comments (post_id, author_id, body) VALUES (1, 1, ?)').run(body).lastInsertRowid));
        assert.equal(insert('one'), 7);
        assert.throws(() => wrap(() => { insert('two'); throw new Error('stop'); })(), /stop/);
        assert.throws(() => wrap(() => { insert('three'); throw new Error('again'); })(), /again/);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments').get().n, 7);
        db.exec('BEGIN'); db.exec('ROLLBACK');`),
    ],
    hints: ['A boolean in the `transactional` closure records whether a transaction is open.', 'Reset the flag in `finally`, so an error never leaves it stuck at true.'],
    explanation: 'Reentrancy lets you mark individual operations as transactional and still compose them: the outermost call owns the transaction and inner calls join it. This is what decorators like Spring\'s `@Transactional` do with their default propagation setting.',
    skills: ['sql-transactions', 'higher-order-functions'],
  }),
  codeEx({
    slug: 'async-tx-queue',
    title: 'Challenge: serialized async transactions',
    difficulty: 3,
    prompt: 'One SQLite connection has one transaction at a time, but async code can start several at once. Export `createAsyncTx(db)` returning `{ run(fn) }`:\n\n' +
      '- `run(fn)` returns a Promise. It waits until every earlier `run` has finished, then runs `BEGIN`, `await fn()`, and `COMMIT`, resolving with `fn`\'s result.\n' +
      '- If `fn` throws or rejects, run `ROLLBACK` and reject with that error. A failed transaction must not block or affect later ones.\n' +
      '- Transactions never interleave, even when `fn` awaits in the middle.',
    starter: S('createAsyncTx(db)'),
    solution: code`
      export function createAsyncTx(db) {
        let tail = Promise.resolve();
        return {
          run(fn) {
            const job = tail.then(async () => {
              db.exec('BEGIN');
              try {
                const result = await fn();
                db.exec('COMMIT');
                return result;
              } catch (err) {
                db.exec('ROLLBACK');
                throw err;
              }
            });
            tail = job.catch(() => {});
            return job;
          },
        };
      }
    `,
    tests: [
      t('concurrent runs take turns', `${has('createAsyncTx')}${DB}
        const tx = mod.createAsyncTx(db);
        const tick = () => new Promise((r) => setTimeout(r, 1));
        const order = [];
        const a = tx.run(async () => { order.push('a1'); db.prepare("UPDATE users SET display_name = 'A' WHERE id = 1").run(); await tick(); order.push('a2'); return 'A'; });
        const b = tx.run(async () => { order.push('b1'); db.prepare("UPDATE users SET display_name = 'G' WHERE id = 2").run(); await tick(); order.push('b2'); return 'B'; });
        assert.deepStrictEqual(await Promise.all([a, b]), ['A', 'B']);
        assert.deepStrictEqual(order, ['a1', 'a2', 'b1', 'b2']);
        assert.deepStrictEqual(db.prepare('SELECT display_name FROM users WHERE id IN (1, 2) ORDER BY id').all().map((r) => r.display_name), ['A', 'G']);`),
      t('a failure rolls back only its own work', `${has('createAsyncTx')}${DB}
        const tx = mod.createAsyncTx(db);
        const tick = () => new Promise((r) => setTimeout(r, 1));
        const bad = tx.run(async () => { db.prepare("INSERT INTO comments (post_id, author_id, body) VALUES (1, 1, 'lost')").run(); await tick(); throw new Error('card declined'); });
        const good = tx.run(async () => { db.prepare("INSERT INTO comments (post_id, author_id, body) VALUES (2, 2, 'kept')").run(); return 'ok'; });
        await assert.rejects(bad, /card declined/);
        assert.equal(await good, 'ok');
        assert.deepStrictEqual(db.prepare('SELECT body FROM comments WHERE id > 6').all().map((r) => r.body), ['kept']);
        await assert.rejects(tx.run(() => { throw new Error('sync throw'); }), /sync throw/);
        assert.equal(await tx.run(async () => 42), 42);`),
      t('a failure in the middle does not stop the queue', `${has('createAsyncTx')}${DB}
        const tx = mod.createAsyncTx(db);
        const results = await Promise.allSettled([tx.run(() => 1), tx.run(async () => { throw new Error('mid'); }), tx.run(async () => { db.prepare("UPDATE users SET display_name = 'Q' WHERE id = 4").run(); return 3; })]);
        assert.deepStrictEqual(results.map((r) => r.status), ['fulfilled', 'rejected', 'fulfilled']);
        assert.deepStrictEqual([results[0].value, results[2].value], [1, 3]);
        assert.equal(db.prepare('SELECT display_name FROM users WHERE id = 4').get().display_name, 'Q');
        db.exec('BEGIN'); db.exec('ROLLBACK');`),
    ],
    hints: ['Keep a promise chain (`tail`) and attach each job to the end of it.', 'The chain must continue after a failure: store `job.catch(() => {})` as the new tail, but return the original `job` to the caller.', 'Calling `fn` inside an async function turns a synchronous throw into a rejection you can catch.'],
    explanation: 'A promise chain acts as a mutex: each job starts only after the previous one settles. Storing a caught copy as the tail keeps one failure from poisoning the queue, while callers still see their own rejection. Without this, the second BEGIN would throw or, worse, its statements would run inside the first transaction.',
    skills: ['sql-transactions', 'async-control-flow'],
  }),
  codeEx({
    slug: 'kv-transaction',
    title: 'Transactions for an in-memory store',
    reviewOf: ref(M, 'cross-repo-transactions', 'async-tx-queue'),
    prompt: 'Export `createKvStore()` returning `{ get(key), set(key, value), delete(key), transaction(fn) }`. `transaction(fn)` calls `fn(tx)` where `tx` has its own `get`, `set`, and `delete` that see the transaction\'s own changes. If `fn` returns normally, apply all changes at once and return `fn`\'s result; if it throws, discard them and rethrow. Code outside the transaction must not see changes before commit. Calling `transaction` while one is running throws an `Error`.',
    starter: S('createKvStore()'),
    solution: code`
      export function createKvStore() {
        const data = new Map();
        let busy = false;
        return {
          get: (key) => data.get(key),
          set: (key, value) => { data.set(key, value); },
          delete: (key) => { data.delete(key); },
          transaction(fn) {
            if (busy) throw new Error('transaction already in progress');
            busy = true;
            const writes = new Map();
            const DELETED = Symbol('deleted');
            const tx = {
              get: (key) => (writes.has(key) ? (writes.get(key) === DELETED ? undefined : writes.get(key)) : data.get(key)),
              set: (key, value) => { writes.set(key, value); },
              delete: (key) => { writes.set(key, DELETED); },
            };
            try {
              const result = fn(tx);
              for (const [key, value] of writes) {
                if (value === DELETED) data.delete(key);
                else data.set(key, value);
              }
              return result;
            } finally {
              busy = false;
            }
          },
        };
      }
    `,
    tests: [
      t('commit applies all changes at once', `${has('createKvStore')}
        const kv = mod.createKvStore();
        kv.set('a:balance', 100); kv.set('b:balance', 0); kv.set('tmp', 1);
        const r = kv.transaction((tx) => {
          tx.set('a:balance', tx.get('a:balance') - 30);
          tx.set('b:balance', tx.get('b:balance') + 30);
          tx.delete('tmp');
          assert.equal(tx.get('tmp'), undefined, 'tx sees its own delete');
          assert.equal(kv.get('a:balance'), 100, 'outside sees nothing yet');
          return 'moved';
        });
        assert.equal(r, 'moved');
        assert.deepStrictEqual([kv.get('a:balance'), kv.get('b:balance'), kv.get('tmp')], [70, 30, undefined]);`),
      t('a throw discards everything', `${has('createKvStore')}
        const kv = mod.createKvStore();
        kv.set('x', 1);
        assert.throws(() => kv.transaction((tx) => { tx.set('x', 2); tx.set('y', 3); throw new Error('nope'); }), /nope/);
        assert.equal(kv.get('x'), 1);
        assert.equal(kv.get('y'), undefined);
        assert.throws(() => kv.transaction(() => kv.transaction(() => 1)), /in progress/);
        assert.equal(kv.transaction((tx) => tx.get('x')), 1, 'usable after errors');`),
      t('the last write to a key inside the transaction wins', `${has('createKvStore')}
        const kv = mod.createKvStore();
        kv.set('k', 1); kv.set('keep', 'yes');
        assert.equal(kv.transaction((tx) => { tx.delete('k'); tx.set('k', 5); tx.set('gone', 1); tx.delete('gone'); return tx.get('keep'); }), 'yes');
        assert.equal(kv.get('k'), 5);
        assert.equal(kv.get('gone'), undefined);
        assert.equal(kv.get('keep'), 'yes');`),
    ],
    hints: ['Buffer writes in a Map; a special marker can represent deletes.', 'Reads inside the transaction check the buffer first.', 'Apply the buffer only after `fn` returns, and reset the busy flag in `finally`.'],
    explanation: 'This is a transaction without a database: buffered writes, read-your-own-writes inside, all-or-nothing on exit, and one transaction at a time. It reviews the same atomicity and isolation ideas as the SQLite challenge in a setting you implement end to end.',
    skills: ['sql-transactions', 'closures'],
  }),
]);

// ---------- Lesson 2: migrations and seeding ----------

const MIG = [
  { id: '001_users', up: 'CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE);', down: 'DROP TABLE users;' },
  { id: '002_posts', up: 'CREATE TABLE posts (id INTEGER PRIMARY KEY, author_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL);', down: 'DROP TABLE posts;' },
  { id: '003_post_views', up: 'ALTER TABLE posts ADD COLUMN views INTEGER NOT NULL DEFAULT 0;', down: 'ALTER TABLE posts DROP COLUMN views;' },
];

const migrations = lesson('migrations-seeding', 'Migrations and seeding', `
## Migrations as code

In **Full-Stack CRUD** you planned which migrations still needed to run. Here you build the runner over real SQLite, with two production features: a **checksum** for each applied migration and **down** scripts for rollback.

A migration is \`{ id, up, down }\`. The runner keeps a ledger table:

\`\`\`sql
CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, checksum TEXT NOT NULL);
\`\`\`

SQLite DDL is **transactional**: \`CREATE TABLE\` and \`ALTER TABLE\` inside \`BEGIN\` are undone by \`ROLLBACK\`. So each migration and its ledger row commit together, or not at all.

### Worked example: applying one migration

\`\`\`js
function applyOne(db, m) {
  db.exec('BEGIN');
  try {
    db.exec(m.up);
    db.prepare('INSERT INTO schema_migrations (id, checksum) VALUES (?, ?)').run(m.id, checksum(m.up));
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
\`\`\`

The DDL and the ledger insert run in one transaction. If the DDL fails halfway (say the second of two statements), the first statement is rolled back too, and no ledger row claims the migration ran. Rerunning starts from a clean state.

## Why checksums

Once a migration has run anywhere, its text must never change: production already executed the old version. The runner stores a hash (\`sha256\`) of the \`up\` text and refuses to continue if an applied migration's text no longer matches. Normalize line endings first, so a Windows checkout does not look like an edit.

## Seeding

Seeds load data for development and tests. Two rules: insert tables in **foreign-key order** (users before posts before comments), and generate data with **factories** that use a sequence number, so every run produces the same rows.

### Common mistakes

- Running the DDL and the ledger insert in separate transactions, so a crash between them leaves the ledger wrong.
- Editing an applied migration instead of adding a new one.
- Catching a failed migration and committing anyway.
- Seeding with \`Math.random()\`, so tests are not reproducible.
`, [
  flashcard({
    slug: 'card-migration-checksum',
    front: 'Why does a migration runner store a checksum of each applied migration?',
    back: 'To detect an applied migration whose text was edited afterward. Environments that already ran the old text would silently differ from new ones, so the runner refuses to continue until someone writes a new migration instead.',
    explanation: 'Applied migrations are history. The checksum makes "never edit history" an enforced rule rather than a convention.',
  }),
  quiz({
    slug: 'quiz-transactional-ddl',
    prompt: 'A migration runs `CREATE TABLE tags (...); CREATE INDEX bad_syntax ON;` inside `BEGIN`, and the second statement fails. After `ROLLBACK`, does the `tags` table exist in SQLite?',
    options: [
      'No, SQLite DDL is transactional, so the CREATE TABLE is undone too',
      'Yes, DDL always auto-commits',
      'Yes, but it is empty',
      'Only until the connection closes, then SQLite drops the table on its own',
    ],
    answer: 0,
    hints: ['SQLite treats schema changes like any other write.'],
    explanation: 'SQLite (like PostgreSQL) supports transactional DDL, so a failed migration rolls back completely. MySQL auto-commits most DDL, which is one reason migration tools behave differently across databases.',
  }),
  fnEx({
    slug: 'migration-checksum',
    title: 'Checksum a migration',
    prompt: 'Export `checksum(sql)` returning the lowercase hex SHA-256 of the migration text after converting `\\r\\n` to `\\n` and trimming surrounding whitespace. Use `createHash` from `node:crypto`.',
    fn: 'checksum',
    cases: [
      { args: ['CREATE TABLE a (id INTEGER);'], expect: sha('CREATE TABLE a (id INTEGER);') },
      { args: ['CREATE TABLE a (id INTEGER);\r\nCREATE TABLE b (id INTEGER);\r\n'], expect: sha('CREATE TABLE a (id INTEGER);\nCREATE TABLE b (id INTEGER);') },
      { args: ['  \nCREATE TABLE a (id INTEGER);\n\n'], expect: sha('CREATE TABLE a (id INTEGER);') },
      { args: ['CREATE TABLE a (id TEXT);'], expect: sha('CREATE TABLE a (id TEXT);') },
    ],
    starter: S('checksum(sql)', "import { createHash } from 'node:crypto';"),
    solution: code`
      import { createHash } from 'node:crypto';

      export function checksum(sql) {
        const normalized = sql.replace(/\\r\\n/g, '\\n').trim();
        return createHash('sha256').update(normalized).digest('hex');
      }
    `,
    hints: ["`createHash('sha256').update(text).digest('hex')`.", 'Normalize before hashing.'],
    explanation: 'Normalizing line endings and outer whitespace means the same migration hashes identically on Windows and Linux checkouts, while any real change to the SQL (even `INTEGER` to `TEXT`) changes the hash.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'plan-rollback',
    title: 'Plan a rollback',
    prompt: 'Export `planRollback(applied, target, reversible)`. `applied` lists applied migration ids, oldest first. Return the ids to revert, **newest first**, stopping just after `target` (so `target` itself stays applied). `target === null` reverts everything. Throw if `target` is not in `applied`, or if any migration in the plan is not in the `reversible` list (it has no down script). Throwing must happen before returning any plan.',
    starter: S('planRollback(applied, target, reversible)'),
    solution: code`
      export function planRollback(applied, target, reversible) {
        let start = 0;
        if (target !== null) {
          const i = applied.indexOf(target);
          if (i < 0) throw new Error('target not applied: ' + target);
          start = i + 1;
        }
        const plan = applied.slice(start).reverse();
        const ok = new Set(reversible);
        const stuck = plan.find((id) => !ok.has(id));
        if (stuck) throw new Error('irreversible migration: ' + stuck);
        return plan;
      }
    `,
    tests: [
      t('plans newest first down to the target', `${has('planRollback')}
        const applied = ['001', '002', '003', '004'];
        const all = ['001', '002', '003', '004'];
        assert.deepStrictEqual(mod.planRollback(applied, '002', all), ['004', '003']);
        assert.deepStrictEqual(mod.planRollback(applied, '004', all), []);
        assert.deepStrictEqual(mod.planRollback(applied, null, all), ['004', '003', '002', '001']);`),
      t('refuses unknown targets and irreversible steps', `${has('planRollback')}
        const applied = ['001', '002', '003'];
        assert.throws(() => mod.planRollback(applied, '009', applied), /not applied/);
        assert.throws(() => mod.planRollback(applied, '001', ['001', '003']), /irreversible migration: 002/);
        assert.deepStrictEqual(mod.planRollback(applied, '002', ['003']), ['003'], 'only the plan needs down scripts');`),
      t('the target stays; null with an irreversible step throws; empty is fine', `${has('planRollback')}
        assert.deepStrictEqual(mod.planRollback(['a', 'b', 'c'], 'a', ['b', 'c']), ['c', 'b']);
        assert.throws(() => mod.planRollback(['a'], null, []), /irreversible migration: a/);
        assert.deepStrictEqual(mod.planRollback([], null, []), []);`),
    ],
    hints: ['Slice everything after the target, then reverse.', 'Check reversibility only for ids in the plan.'],
    explanation: 'Rollbacks undo history in reverse order, because later migrations depend on earlier ones. Checking the whole plan before doing anything avoids stopping halfway with a schema that matches no version.',
    skills: ['schema-design'],
  }),
  stepsEx({
    slug: 'worked-migration-run',
    title: 'One run of the migrator',
    prompt: 'The ledger contains `001_users` and `002_posts`. The code ships `001`, `002`, and a new `003_post_views`.',
    steps: [
      { text: 'The runner ensures `schema_migrations` exists, reads it, and computes checksums of the shipped `up` texts.',
        question: 'Someone fixed a typo in a comment inside `001_users` after it was deployed. What should the runner do?', options: ['Stop with a checksum mismatch before applying anything', 'Re-run 001', 'Ignore it, because comment changes do not affect the schema'], answer: 0 },
      { text: 'Any change to applied text is a mismatch, comment or not; the runner cannot tell harmless edits from real ones. Suppose the checksums match. Pending is `[003_post_views]`.',
        question: 'What runs inside the transaction for 003?', options: ['The ALTER TABLE and the ledger INSERT', 'Only the ALTER TABLE', 'Every migration again, from 001 onward'], answer: 0 },
      { text: '`BEGIN; ALTER TABLE posts ADD COLUMN views ...; INSERT INTO schema_migrations ...; COMMIT;`.',
        question: 'The ALTER fails because the column already exists (someone added it by hand). What does the ledger show afterward?', options: ['Still only 001 and 002', '001, 002, and 003', 'Empty'], answer: 0 },
      { text: 'The rollback removes the ledger insert along with the failed DDL, so the ledger stays truthful. The runner rethrows; an operator fixes the drift and reruns.' },
    ],
    hints: ['The ledger must always describe the real schema.'],
    explanation: 'A safe runner verifies history first, then applies each pending migration atomically with its ledger row. That keeps the ledger an exact record of what the schema contains.',
  }),
  codeEx({
    slug: 'migrate-runner',
    title: 'A migration runner with checksums',
    format: 'schema-migration',
    prompt: 'Export `migrate(db, migrations)`. `migrations` is an array of `{ id, up }` in order. The runner must:\n\n' +
      '1. `CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, checksum TEXT NOT NULL)`.\n' +
      '2. Before applying anything, compare every **already applied** migration\'s stored checksum with the checksum of its current `up` (sha256 hex of the text with `\\r\\n` → `\\n`, trimmed). On a mismatch throw `Error("checksum mismatch: <id>")`.\n' +
      '3. Apply each pending migration in order, each in its own transaction together with its ledger row. On failure `ROLLBACK` and rethrow (earlier migrations from this run stay applied).\n' +
      '4. Return the ids applied by this call.',
    starter: S('migrate(db, migrations)', "import { createHash } from 'node:crypto';"),
    solution: code`
      import { createHash } from 'node:crypto';

      const checksum = (sql) => createHash('sha256').update(sql.replace(/\\r\\n/g, '\\n').trim()).digest('hex');

      export function migrate(db, migrations) {
        db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, checksum TEXT NOT NULL)');
        const applied = new Map(db.prepare('SELECT id, checksum FROM schema_migrations').all().map((r) => [r.id, r.checksum]));
        for (const m of migrations) {
          if (applied.has(m.id) && applied.get(m.id) !== checksum(m.up)) throw new Error('checksum mismatch: ' + m.id);
        }
        const done = [];
        for (const m of migrations) {
          if (applied.has(m.id)) continue;
          db.exec('BEGIN');
          try {
            db.exec(m.up);
            db.prepare('INSERT INTO schema_migrations (id, checksum) VALUES (?, ?)').run(m.id, checksum(m.up));
            db.exec('COMMIT');
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
          done.push(m.id);
        }
        return done;
      }
    `,
    tests: [
      t('applies pending migrations once', `${has('migrate')}${MEM}
        const db = mem();
        const migs = ${J(MIG)};
        assert.deepStrictEqual(mod.migrate(db, migs.slice(0, 2)), ['001_users', '002_posts']);
        assert.deepStrictEqual(mod.migrate(db, migs), ['003_post_views']);
        assert.deepStrictEqual(mod.migrate(db, migs), []);
        db.prepare("INSERT INTO users (email) VALUES ('a@x.io')").run();
        db.prepare("INSERT INTO posts (author_id, title) VALUES (1, 'Hi')").run();
        assert.equal(db.prepare('SELECT views FROM posts').get().views, 0);
        assert.deepStrictEqual(db.prepare('SELECT id FROM schema_migrations ORDER BY id').all().map((r) => r.id), ['001_users', '002_posts', '003_post_views']);
        assert.equal(db.prepare("SELECT checksum FROM schema_migrations WHERE id = '001_users'").get().checksum, ${J(sha(MIG[0].up))});`),
      t('a failing migration rolls back with its ledger row', `${has('migrate')}${MEM}
        const db = mem();
        const migs = [${J(MIG[0])}, { id: '002_broken', up: 'CREATE TABLE tags (id INTEGER PRIMARY KEY); CREATE INDEX oops ON nope(id);' }];
        assert.throws(() => mod.migrate(db, migs), /nope/);
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'tags'").get().n, 0, 'partial DDL rolled back');
        assert.deepStrictEqual(db.prepare('SELECT id FROM schema_migrations').all().map((r) => r.id), ['001_users']);
        migs[1].up = 'CREATE TABLE tags (id INTEGER PRIMARY KEY);';
        assert.deepStrictEqual(mod.migrate(db, migs), ['002_broken'], 'retry works after fixing');`),
      t('edited history is refused before anything runs', `${has('migrate')}${MEM}
        const db = mem();
        mod.migrate(db, [${J(MIG[0])}]);
        const edited = [{ ...${J(MIG[0])}, up: ${J(MIG[0].up.replace('UNIQUE', 'UNIQUE COLLATE NOCASE'))} }, ${J(MIG[1])}];
        assert.throws(() => mod.migrate(db, edited), /checksum mismatch: 001_users/);
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'posts'").get().n, 0, '002 must not run');
        const crlf = [{ ...${J(MIG[0])}, up: ${J(MIG[0].up)} + '\\r\\n' }];
        assert.deepStrictEqual(mod.migrate(db, crlf), [], 'line endings and trailing whitespace are not edits');`),
    ],
    hints: ['Verify all checksums in a first loop; apply in a second loop.', 'Inside each transaction: `db.exec(m.up)`, then the ledger INSERT, then COMMIT.', '`db.exec` can run several statements separated by semicolons.'],
    explanation: 'The two-phase structure (verify everything, then apply) means a tampered history stops the run before it touches the schema. Pairing each migration with its ledger row in one transaction, on a database with transactional DDL, means the ledger can never claim a migration that did not fully apply.',
    skills: ['schema-design', 'sql-transactions'],
  }),
  parsonsEx({
    slug: 'parsons-apply-migration',
    title: 'Assemble applyOne',
    prompt: 'Arrange the lines so the migration and its ledger row commit together.',
    lines: [
      'function applyOne(db, m) {',
      "  db.exec('BEGIN');",
      '  try {',
      '    db.exec(m.up);',
      "    db.prepare('INSERT INTO schema_migrations (id, checksum) VALUES (?, ?)').run(m.id, checksum(m.up));",
      "    db.exec('COMMIT');",
      '  } catch (err) {',
      "    db.exec('ROLLBACK');",
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ['  } finally {'],
    hints: ['Record the migration only after its SQL succeeded, but before COMMIT.'],
    explanation: 'Running `up` first and recording it second means a failed migration never gets a ledger row. Both sit before COMMIT, so they become permanent together.',
    skills: ['sql-transactions'],
  }),
  spotEx({
    slug: 'spot-commit-on-error',
    title: 'The half-applied migration',
    prompt: 'A migration with two `CREATE TABLE` statements fails on the second one. Afterward the first table exists, and rerunning the migrator fails with `table audit already exists`. Click the buggy line.',
    code: code`
      function applyOne(db, m) {
        db.exec('BEGIN');
        try {
          db.exec(m.up);
          db.prepare('INSERT INTO schema_migrations (id, checksum) VALUES (?, ?)').run(m.id, checksum(m.up));
          db.exec('COMMIT');
        } catch (err) {
          db.exec('COMMIT');
          throw err;
        }
      }`,
    bugLines: [8],
    hints: ['What should happen to partial work when a migration fails?'],
    explanation: 'Line 8 commits in the error path, making the first CREATE TABLE permanent while the ledger has no row for the migration. The rerun then tries to create the table again. It must be `ROLLBACK`.',
    skills: ['debugging', 'sql-transactions'],
  }),
  codeEx({
    slug: 'seed-order',
    title: 'Seed tables in foreign-key order',
    prompt: 'Export `seedOrder(deps)`. `deps` maps each table to the tables it references, e.g. `{ comments: ["posts", "users"], posts: ["users"], users: [] }`. Return an array of all tables where every table comes after the tables it depends on. When several tables are ready at once, take them alphabetically. A self-reference (a table pointing at itself) is allowed and ignored. Throw an `Error` whose message contains `cycle` if no valid order exists. References to tables missing from `deps` also throw.',
    starter: S('seedOrder(deps)'),
    solution: code`
      export function seedOrder(deps) {
        const tables = Object.keys(deps);
        const remaining = new Map();
        for (const t of tables) {
          const refs = new Set(deps[t].filter((r) => r !== t));
          for (const r of refs) if (!Object.hasOwn(deps, r)) throw new Error('unknown table: ' + r);
          remaining.set(t, refs);
        }
        const order = [];
        while (remaining.size) {
          const ready = [...remaining].filter(([, refs]) => refs.size === 0).map(([t]) => t).sort();
          if (!ready.length) throw new Error('cycle between: ' + [...remaining.keys()].sort().join(', '));
          const next = ready[0];
          order.push(next);
          remaining.delete(next);
          for (const refs of remaining.values()) refs.delete(next);
        }
        return order;
      }
    `,
    tests: [
      t('orders by dependencies, ties alphabetical', `${has('seedOrder')}
        assert.deepStrictEqual(mod.seedOrder({ comments: ['posts', 'users'], posts: ['users'], users: [] }), ['users', 'posts', 'comments']);
        assert.deepStrictEqual(mod.seedOrder({ tags: [], post_tags: ['posts', 'tags'], posts: ['users'], users: [], audit: [] }), ['audit', 'tags', 'users', 'posts', 'post_tags']);
        assert.deepStrictEqual(mod.seedOrder({ employees: ['employees', 'teams'], teams: [] }), ['teams', 'employees']);`),
      t('cycles and unknown tables throw', `${has('seedOrder')}
        assert.throws(() => mod.seedOrder({ a: ['b'], b: ['a'], c: [] }), /cycle/);
        assert.throws(() => mod.seedOrder({ posts: ['users'] }));`),
      t('repeated references and an empty map', `${has('seedOrder')}
        assert.deepStrictEqual(mod.seedOrder({}), []);
        assert.deepStrictEqual(mod.seedOrder({ posts: ['users', 'users'], users: [] }), ['users', 'posts']);
        assert.throws(() => mod.seedOrder({ x: [], a: ['b'], b: ['c'], c: ['a'] }), /cycle/);`),
    ],
    hints: ['Repeatedly pick a table with no unresolved references (Kahn\'s algorithm).', 'Sort the ready list and take the first, so ties are alphabetical.'],
    explanation: 'Foreign keys form a dependency graph, and a topological sort gives a valid insert order (reverse it for deletes). Taking ready tables alphabetically makes the order deterministic, and a moment with nothing ready means the graph has a cycle that needs a deferred constraint or a nullable column to break.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'seed-factory',
    title: 'Deterministic seed factories',
    prompt: 'Export `createFactory(defaults)` returning `{ build(overrides = {}), buildList(count, overrides = {}) }`. Each `build` advances a per-factory sequence `n` starting at 1. For each key in `defaults` and then in `overrides` (overrides win), a function value is called with `n`; any other value is deep-copied (`structuredClone`) so builds never share arrays or objects. `buildList` returns `count` builds.',
    starter: S('createFactory(defaults)'),
    solution: code`
      export function createFactory(defaults) {
        let n = 0;
        const build = (overrides = {}) => {
          n++;
          const out = {};
          for (const [key, value] of Object.entries({ ...defaults, ...overrides })) {
            out[key] = typeof value === 'function' ? value(n) : structuredClone(value);
          }
          return out;
        };
        return {
          build,
          buildList: (count, overrides = {}) => Array.from({ length: count }, () => build(overrides)),
        };
      }
    `,
    tests: [
      t('sequences and overrides', `${has('createFactory')}
        const users = mod.createFactory({ email: (n) => 'user' + n + '@test.io', display_name: (n) => 'User ' + n, is_admin: 0 });
        assert.deepStrictEqual(users.build(), { email: 'user1@test.io', display_name: 'User 1', is_admin: 0 });
        assert.deepStrictEqual(users.build({ is_admin: 1, display_name: (n) => 'Admin ' + n }), { email: 'user2@test.io', display_name: 'Admin 2', is_admin: 1 });
        assert.deepStrictEqual(users.buildList(2).map((u) => u.email), ['user3@test.io', 'user4@test.io']);
        const posts = mod.createFactory({ title: (n) => 'Post ' + n });
        assert.equal(posts.build().title, 'Post 1', 'each factory has its own sequence');`),
      t('builds never share nested values; rows insert into SQLite', `${has('createFactory')}${DB}
        const f = mod.createFactory({ tags: ['seed'], meta: { v: 1 } });
        const a = f.build();
        a.tags.push('changed');
        a.meta.v = 2;
        assert.deepStrictEqual(f.build(), { tags: ['seed'], meta: { v: 1 } });
        const posts = mod.createFactory({ author_id: 1, title: (n) => 'Seed post ' + n, created_at: '2026-01-01T00:00:00Z' });
        const ins = db.prepare('INSERT INTO posts (author_id, title, created_at) VALUES (?, ?, ?)');
        for (const p of posts.buildList(3, { author_id: 2 })) ins.run(p.author_id, p.title, p.created_at);
        assert.deepStrictEqual(db.prepare('SELECT title FROM posts WHERE id > 6 AND author_id = 2 ORDER BY id').all().map((r) => r.title), ['Seed post 1', 'Seed post 2', 'Seed post 3']);`),
      t('overrides apply to one build only; buildList(0) does not advance', `${has('createFactory')}
        const f = mod.createFactory({ role: 'user', n: (n) => n });
        assert.deepStrictEqual(f.build({ role: 'admin' }), { role: 'admin', n: 1 });
        assert.deepStrictEqual(f.build(), { role: 'user', n: 2 });
        assert.deepStrictEqual(f.buildList(0), []);
        assert.deepStrictEqual(f.build({ extra: (n) => n * 10 }), { role: 'user', n: 3, extra: 30 });`),
    ],
    hints: ['Merge `{ ...defaults, ...overrides }` and then resolve each value.', 'Keep `n` in the factory closure, not in a module variable.'],
    explanation: 'A sequence number makes every generated row unique (emails stay UNIQUE) and every run identical, which random data cannot promise. Deep-copying static values prevents one test from mutating the defaults that the next test relies on.',
    skills: ['closures', 'testing'],
  }),
  codeEx({
    slug: 'migrator-challenge',
    title: 'Challenge: a reversible migrator',
    difficulty: 3,
    format: 'schema-migration',
    prompt: 'Export `createMigrator(db, migrations)`. `migrations` is an ordered array of `{ id, up, down? }`. Use the ledger `schema_migrations (id TEXT PRIMARY KEY, checksum TEXT NOT NULL)` (create it if missing) and the checksum rule from this lesson (sha256 hex of the text with `\\r\\n` → `\\n`, trimmed). Return:\n\n' +
      '- `status()`: `[{ id, applied, checksumOk }]` for each migration in order; `checksumOk` is `null` when not applied.\n' +
      '- `up()`: first verify history: throw `Error("checksum mismatch: <id>")` for a drifted migration, and `Error("unknown applied migration: <id>")` if the ledger has an id not in `migrations`. Then apply pending migrations in order, each atomically with its ledger row. Return the applied ids.\n' +
      '- `down(target)`: revert applied migrations newer than `target` (or all when `target` is `null`), newest first, each atomically: run `down` and delete its ledger row. Before reverting anything, throw if `target` is not applied or if any migration in the plan lacks `down`. Return the reverted ids.',
    starter: S('createMigrator(db, migrations)', "import { createHash } from 'node:crypto';"),
    solution: code`
      import { createHash } from 'node:crypto';

      const checksum = (sql) => createHash('sha256').update(sql.replace(/\\r\\n/g, '\\n').trim()).digest('hex');

      export function createMigrator(db, migrations) {
        db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, checksum TEXT NOT NULL)');
        const ledger = () => new Map(db.prepare('SELECT id, checksum FROM schema_migrations').all().map((r) => [r.id, r.checksum]));
        const byId = new Map(migrations.map((m) => [m.id, m]));
        const atomically = (fn) => {
          db.exec('BEGIN');
          try {
            fn();
            db.exec('COMMIT');
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        };
        return {
          status() {
            const done = ledger();
            return migrations.map((m) => ({ id: m.id, applied: done.has(m.id), checksumOk: done.has(m.id) ? done.get(m.id) === checksum(m.up) : null }));
          },
          up() {
            const done = ledger();
            for (const id of done.keys()) if (!byId.has(id)) throw new Error('unknown applied migration: ' + id);
            for (const m of migrations) if (done.has(m.id) && done.get(m.id) !== checksum(m.up)) throw new Error('checksum mismatch: ' + m.id);
            const applied = [];
            for (const m of migrations) {
              if (done.has(m.id)) continue;
              atomically(() => {
                db.exec(m.up);
                db.prepare('INSERT INTO schema_migrations (id, checksum) VALUES (?, ?)').run(m.id, checksum(m.up));
              });
              applied.push(m.id);
            }
            return applied;
          },
          down(target) {
            const done = ledger();
            const appliedIds = migrations.map((m) => m.id).filter((id) => done.has(id));
            let start = 0;
            if (target !== null) {
              const i = appliedIds.indexOf(target);
              if (i < 0) throw new Error('target not applied: ' + target);
              start = i + 1;
            }
            const plan = appliedIds.slice(start).reverse();
            for (const id of plan) if (!byId.get(id).down) throw new Error('irreversible migration: ' + id);
            for (const id of plan) {
              atomically(() => {
                db.exec(byId.get(id).down);
                db.prepare('DELETE FROM schema_migrations WHERE id = ?').run(id);
              });
            }
            return plan;
          },
        };
      }
    `,
    tests: [
      t('up, status, down round trip', `${has('createMigrator')}${MEM}
        const db = mem();
        const m = mod.createMigrator(db, ${J(MIG)});
        assert.deepStrictEqual(m.status().map((s) => s.applied), [false, false, false]);
        assert.deepStrictEqual(m.up(), ['001_users', '002_posts', '003_post_views']);
        assert.deepStrictEqual(m.status(), [{ id: '001_users', applied: true, checksumOk: true }, { id: '002_posts', applied: true, checksumOk: true }, { id: '003_post_views', applied: true, checksumOk: true }]);
        assert.deepStrictEqual(m.down('001_users'), ['003_post_views', '002_posts']);
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'posts'").get().n, 0);
        assert.deepStrictEqual(m.up(), ['002_posts', '003_post_views']);
        assert.deepStrictEqual(m.down(null), ['003_post_views', '002_posts', '001_users']);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get().n, 0);`),
      t('refuses drift, unknown history, and irreversible plans', `${has('createMigrator')}${MEM}
        const db = mem();
        const migs = ${J(MIG)};
        mod.createMigrator(db, migs.slice(0, 2)).up();
        const drifted = mod.createMigrator(db, [{ ...migs[0], up: migs[0].up + ' -- edited' }, migs[1], migs[2]]);
        assert.equal(drifted.status()[0].checksumOk, false);
        assert.equal(drifted.status()[2].checksumOk, null);
        assert.throws(() => drifted.up(), /checksum mismatch: 001_users/);
        assert.throws(() => mod.createMigrator(db, [migs[0]]).up(), /unknown applied migration: 002_posts/);
        const noDown = mod.createMigrator(db, [migs[0], { id: migs[1].id, up: migs[1].up }]);
        assert.throws(() => noDown.down(null), /irreversible/);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get().n, 2, 'nothing reverted');
        assert.throws(() => noDown.down('009'));`),
      t('a failing step rolls back just that step', `${has('createMigrator')}${MEM}
        const db = mem();
        const migs = [${J(MIG[0])}, { id: '002_bad', up: 'CREATE TABLE x (id INTEGER); CREATE TABLE users (id INTEGER);', down: 'DROP TABLE x;' }];
        const m = mod.createMigrator(db, migs);
        assert.throws(() => m.up(), /already exists/);
        assert.deepStrictEqual(m.status().map((s) => s.applied), [true, false]);
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'x'").get().n, 0);`),
    ],
    hints: ['Write one `atomically(fn)` helper and use it for every up and down step.', 'For `down`, compute the applied ids in migration order, slice after the target, and reverse.', 'Validate the entire plan (target, down scripts) before executing any step.'],
    explanation: 'The migrator combines everything in this lesson: a ledger as the source of truth, checksums to protect history, atomic steps on transactional DDL, and plans validated before execution. Validating first is what keeps a rollback from stopping halfway at a schema version that never existed.',
    skills: ['schema-design', 'sql-transactions'],
  }),
  codeEx({
    slug: 'upgrade-documents',
    title: 'Migrating stored documents',
    format: 'schema-migration',
    reviewOf: ref(M, 'migrations-seeding', 'migrator-challenge'),
    prompt: 'JSON documents (in a TEXT column or a document store) need migrations too. Export `upgradeDocument(doc, steps)`. `steps[i]` is a function that takes a version `i + 1` document and returns a version `i + 2` document. A document without a `version` field is version 1. Return a **new** document at the latest version (`steps.length + 1`) with `version` set to that number. Never mutate the input (deep-copy it first). A document newer than the latest version throws an `Error`.',
    starter: S('upgradeDocument(doc, steps)'),
    solution: code`
      export function upgradeDocument(doc, steps) {
        const latest = steps.length + 1;
        const from = doc.version ?? 1;
        if (from > latest) throw new Error('document version ' + from + ' is newer than ' + latest);
        let current = structuredClone(doc);
        for (let v = from; v < latest; v++) current = steps[v - 1](current);
        return { ...current, version: latest };
      }
    `,
    tests: [
      t('upgrades from any older version', `${has('upgradeDocument')}
        const steps = [
          (d) => { const { name, ...rest } = d; const [first, last = ''] = name.split(' '); return { ...rest, firstName: first, lastName: last }; },
          (d) => ({ ...d, tags: d.tags ?? [] }),
          (d) => { d.tags = d.tags.map((t) => t.toLowerCase()); return d; },
        ];
        const v1 = { name: 'Ada Lovelace', tags: ['Math'] };
        assert.deepStrictEqual(mod.upgradeDocument(v1, steps), { firstName: 'Ada', lastName: 'Lovelace', tags: ['math'], version: 4 });
        assert.deepStrictEqual(v1, { name: 'Ada Lovelace', tags: ['Math'] }, 'input untouched');
        assert.deepStrictEqual(mod.upgradeDocument({ version: 3, firstName: 'G', lastName: 'H', tags: ['NAVY'] }, steps), { version: 4, firstName: 'G', lastName: 'H', tags: ['navy'] });
        assert.deepStrictEqual(mod.upgradeDocument({ version: 4, x: 1 }, steps), { version: 4, x: 1 });
        assert.throws(() => mod.upgradeDocument({ version: 5 }, steps));`),
      t('only the steps after the current version run, once each', `${has('upgradeDocument')}
        assert.deepStrictEqual(mod.upgradeDocument({ a: 1 }, []), { a: 1, version: 1 });
        const calls = [];
        const steps = [(d) => { calls.push(1); return { ...d, s1: true }; }, (d) => { calls.push(2); return { ...d, s2: true }; }];
        assert.deepStrictEqual(mod.upgradeDocument({ version: 1, x: 0 }, steps), { version: 3, x: 0, s1: true, s2: true });
        assert.deepStrictEqual(calls, [1, 2]);
        assert.deepStrictEqual(mod.upgradeDocument({ version: 2 }, steps), { version: 3, s2: true });
        assert.deepStrictEqual(calls, [1, 2, 2]);`),
      t('nested values are copied before steps mutate them; newer documents throw before any step', `${has('upgradeDocument')}
        const input = { meta: { n: 1 } };
        const out = mod.upgradeDocument(input, [(d) => { d.meta.n += 1; return d; }]);
        assert.deepStrictEqual(out, { meta: { n: 2 }, version: 2 });
        assert.equal(input.meta.n, 1, 'deep-copy the input');
        let ran = false;
        assert.throws(() => mod.upgradeDocument({ version: 3 }, [() => { ran = true; return {}; }]));
        assert.equal(ran, false);`),
    ],
    hints: ['Find the starting version, then apply `steps[v - 1]` for each version below the latest.', '`structuredClone` the input so a step that mutates (like the third one here) cannot touch the caller\'s object.'],
    explanation: 'Document migrations follow the same rules as schema migrations: ordered, version-stamped steps applied from wherever the data currently is. Upgrading lazily on read, plus refusing documents from a newer version of the app, keeps old and new data readable during a rollout.',
    skills: ['schema-design', 'immutability'],
  }),
]);

// ---------- Lesson 3: soft deletes and scopes ----------

const softDeletes = lesson('soft-deletes-scopes', 'Soft deletes and query scopes', `
## Deleting without losing data

A **soft delete** sets \`deleted_at\` instead of removing the row. You get undo, audit history, and safe foreign keys (comments still point at a real post). **System Design: CRUD** discussed when that trade-off is worth it; this lesson implements it in the data layer.

The cost: **every** query must now exclude deleted rows. Forget once and deleted users can log in. The fix is a **default scope**: the repository adds \`deleted_at IS NULL\` to every query unless the caller explicitly asks for \`withTrashed()\` or \`onlyTrashed()\`.

## Scopes

A **scope** is a named, reusable condition: \`published\`, \`byAuthor(id)\`, \`popular(minViews)\`. Each returns \`{ sql, params }\`, and the repository ANDs them together, wrapping each in parentheses so an OR inside a scope cannot escape.

### Worked example: composing scopes

\`\`\`js
const scopes = {
  published: () => ({ sql: 'status = ?', params: ['published'] }),
  byAuthor: (id) => ({ sql: 'author_id = ?', params: [id] }),
};

function where(names, { withTrashed = false } = {}) {
  const parts = withTrashed ? [] : [{ sql: 'deleted_at IS NULL', params: [] }];
  for (const [name, ...args] of names) parts.push(scopes[name](...args));
  return {
    sql: parts.length ? 'WHERE ' + parts.map((p) => '(' + p.sql + ')').join(' AND ') : '',
    params: parts.flatMap((p) => p.params),
  };
}
\`\`\`

The default scope comes first unless the caller opts out. Each named scope is looked up and called with its arguments. Every part is parenthesized and joined with AND, and params are concatenated in the same order.

## Unique constraints

\`email UNIQUE\` breaks re-registration: the soft-deleted row still holds the email. Use a **partial unique index** that only covers live rows:

\`\`\`sql
CREATE UNIQUE INDEX users_email_live ON users (email) WHERE deleted_at IS NULL;
\`\`\`

### Common mistakes

- One hand-written query without \`deleted_at IS NULL\` (often a login or an export).
- Soft-deleting a parent but leaving its children visible.
- Restoring every child of a post, including ones deleted separately and earlier.
- Keeping trashed rows forever. Purge them after a retention period, especially personal data.
`, [
  quiz({
    slug: 'quiz-partial-unique',
    prompt: 'Users have `email TEXT UNIQUE` and soft deletes. A user deletes their account, then signs up again with the same email. What happens, and what fixes it?',
    options: [
      'The insert fails on the UNIQUE constraint; replace it with a unique index `WHERE deleted_at IS NULL`',
      'It works, because a UNIQUE constraint in SQLite already skips every row whose deleted_at column is set',
      'It fails; the only fix is to hard-delete accounts',
      'It works but creates two live accounts',
    ],
    answer: 0,
    hints: ['The deleted row is still in the table.'],
    explanation: 'A plain UNIQUE constraint covers every row, deleted or not. A partial unique index enforces uniqueness only among live rows, so deleted rows keep their history and the email can be reused.',
  }),
  outputEx({
    slug: 'output-default-scope',
    title: 'Scopes on a list',
    prompt: 'An array stands in for the table here. Predict exactly what this prints.',
    code: code`
      const posts = [
        { id: 1, status: 'published', deletedAt: null },
        { id: 2, status: 'draft', deletedAt: null },
        { id: 3, status: 'published', deletedAt: '2026-06-01' },
      ];
      const live = (p) => p.deletedAt === null;
      const published = (p) => p.status === 'published';
      const query = (filters, { withTrashed = false } = {}) =>
        posts.filter((p) => (withTrashed || live(p)) && filters.every((f) => f(p))).map((p) => p.id);
      console.log(query([]));
      console.log(query([published]));
      console.log(query([published], { withTrashed: true }));
    `,
    hints: ['The default scope applies unless `withTrashed` is true.'],
    explanation: 'The default scope hides post 3 in the first two queries. Only the explicit `withTrashed` opt-out shows it. Putting the default in one place is what makes forgetting it impossible.',
  }),
  stepsEx({
    slug: 'worked-soft-delete-repo',
    title: 'Adding soft deletes to a repository',
    prompt: 'Convert a posts repository from hard deletes to soft deletes.',
    steps: [
      { text: '`remove(id)` changes from `DELETE FROM posts WHERE id = ?` to `UPDATE posts SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL`.',
        question: 'Why add `AND deleted_at IS NULL` to the UPDATE?', options: ['So deleting twice keeps the original deletion time and reports no change', 'Because SQLite requires it', 'To make the query faster'], answer: 0 },
      { text: 'Without the guard, a second delete would overwrite `deleted_at` and lose the original time. With it, `changes === 0` tells you the post was already gone.',
        question: '`findById`, `list`, and `search` all need the filter. How do you avoid forgetting one?', options: ['Build every query through one function that adds the default scope', 'Add a code comment', 'Filter out deleted rows in every route handler right after each query'], answer: 0 },
      { text: 'A single query-building path adds `deleted_at IS NULL` by default, and admin screens opt out with `withTrashed()`.',
        question: 'A post is soft-deleted. What about its comments?', options: ['Soft-delete them with the same timestamp, in the same transaction', 'Leave them visible', 'Hard-delete them'], answer: 0 },
      { text: 'Cascading the soft delete with the **same** timestamp lets `restore` bring back exactly the comments that were deleted with the post, not ones removed earlier for other reasons.' },
    ],
    hints: ['Think about idempotency, consistency, and restore.'],
    explanation: 'Soft deletes are a data-layer feature: a guarded UPDATE instead of DELETE, a default scope on every read, and cascades that record enough (the shared timestamp) to undo them precisely.',
  }),
  codeEx({
    slug: 'soft-delete-repo',
    title: 'A soft-delete repository',
    prompt: SEED_MD + '\n\nExport `createSoftDeleteRepo(db, table)` for `table` in `users`, `posts`, `comments` (throw for others). Rows are returned as plain objects with all columns.\n\n' +
      '- `find(id)`: the row if it exists and is not deleted, else `null`.\n' +
      '- `findWithTrashed(id)`: the row even if deleted, else `null`.\n' +
      '- `remove(id, now)`: set `deleted_at = now` only if not already deleted; return `true` if a row changed.\n' +
      '- `restore(id)`: clear `deleted_at` only if deleted; return `true` if a row changed.\n' +
      '- `onlyTrashed()`: deleted rows ordered by id.\n' +
      '- `purge(before)`: hard-delete trashed rows with `deleted_at < before`; return the count.',
    starter: S('createSoftDeleteRepo(db, table)'),
    solution: code`
      const TABLES = new Set(['users', 'posts', 'comments']);

      export function createSoftDeleteRepo(db, table) {
        if (!TABLES.has(table)) throw new Error('unknown table: ' + table);
        const one = (row) => (row ? { ...row } : null);
        return {
          find: (id) => one(db.prepare('SELECT * FROM ' + table + ' WHERE id = ? AND deleted_at IS NULL').get(id)),
          findWithTrashed: (id) => one(db.prepare('SELECT * FROM ' + table + ' WHERE id = ?').get(id)),
          remove: (id, now) => db.prepare('UPDATE ' + table + ' SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL').run(now, id).changes === 1,
          restore: (id) => db.prepare('UPDATE ' + table + ' SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL').run(id).changes === 1,
          onlyTrashed: () => db.prepare('SELECT * FROM ' + table + ' WHERE deleted_at IS NOT NULL ORDER BY id').all().map(one),
          purge: (before) => db.prepare('DELETE FROM ' + table + ' WHERE deleted_at IS NOT NULL AND deleted_at < ?').run(before).changes,
        };
      }
    `,
    tests: [
      t('default scope and trashed access', `${has('createSoftDeleteRepo')}${DB}
        const posts = mod.createSoftDeleteRepo(db, 'posts');
        assert.strictEqual(posts.find(5), null);
        assert.equal(posts.findWithTrashed(5).title, 'Old Kernel Post');
        assert.equal(posts.find(1).title, 'Notes on the Engine');
        assert.deepStrictEqual(posts.onlyTrashed().map((p) => p.id), [5]);
        assert.throws(() => mod.createSoftDeleteRepo(db, 'sqlite_master'));`),
      t('remove and restore are guarded', `${has('createSoftDeleteRepo')}${DB}
        const posts = mod.createSoftDeleteRepo(db, 'posts');
        assert.equal(posts.remove(2, '2026-07-01T00:00:00Z'), true);
        assert.equal(posts.remove(2, '2026-08-01T00:00:00Z'), false, 'already deleted');
        assert.equal(posts.findWithTrashed(2).deleted_at, '2026-07-01T00:00:00Z', 'original time kept');
        assert.strictEqual(posts.find(2), null);
        assert.equal(posts.restore(2), true);
        assert.equal(posts.restore(2), false);
        assert.equal(posts.find(2).deleted_at, null);
        assert.equal(posts.remove(99, 'x'), false);`),
      t('purge removes only old trash', `${has('createSoftDeleteRepo')}${DB}
        const comments = mod.createSoftDeleteRepo(db, 'comments');
        comments.remove(1, '2026-09-01T00:00:00Z');
        assert.equal(comments.purge('2026-07-01T00:00:00Z'), 1, 'only comment 5 (deleted 2026-06-02) is old enough');
        assert.strictEqual(comments.findWithTrashed(5), null);
        assert.equal(comments.findWithTrashed(1).id, 1);`),
    ],
    hints: ['Guard each UPDATE with the current state: `AND deleted_at IS NULL` for remove, `IS NOT NULL` for restore.', 'ISO 8601 strings compare correctly as text, so `deleted_at < ?` works for purge.'],
    explanation: 'Guarded updates make remove and restore idempotent and report whether anything happened. The table name is safe to concatenate only because it passed an allowlist. Purge is the retention policy: soft deletes are a grace period, not permanent storage.',
    skills: ['schema-design', 'idempotency'],
  }),
  codeEx({
    slug: 'compose-scopes',
    title: 'Compose named scopes',
    prompt: 'Export `composeScopes(names, registry, { trashed = "without" } = {})` returning `{ sql, params }`.\n\n' +
      '- `registry` maps scope names to functions returning `{ sql, params }`.\n' +
      '- `names` lists scopes to apply; each entry is a name or `[name, ...args]`.\n' +
      '- `trashed` is `"without"` (default: add `deleted_at IS NULL` first), `"only"` (add `deleted_at IS NOT NULL` first), or `"with"` (no default condition).\n' +
      '- Wrap every part in parentheses, join with ` AND `, prefix `WHERE `. No parts gives `sql: ""`.\n' +
      '- Unknown scope names (including inherited names like `toString`) and unknown `trashed` values throw.',
    starter: S('composeScopes(names, registry, { trashed = "without" } = {})'),
    solution: code`
      export function composeScopes(names, registry, { trashed = 'without' } = {}) {
        const defaults = { without: 'deleted_at IS NULL', only: 'deleted_at IS NOT NULL', with: null };
        if (!Object.hasOwn(defaults, trashed)) throw new Error('bad trashed option: ' + trashed);
        const parts = defaults[trashed] ? [{ sql: defaults[trashed], params: [] }] : [];
        for (const entry of names) {
          const [name, ...args] = Array.isArray(entry) ? entry : [entry];
          if (!Object.hasOwn(registry, name)) throw new Error('unknown scope: ' + name);
          parts.push(registry[name](...args));
        }
        return {
          sql: parts.length ? 'WHERE ' + parts.map((p) => '(' + p.sql + ')').join(' AND ') : '',
          params: parts.flatMap((p) => p.params),
        };
      }
    `,
    tests: [
      t('composes and runs against SQLite', `${has('composeScopes')}${DB}
        const registry = {
          published: () => ({ sql: 'status = ?', params: ['published'] }),
          byAuthor: (id) => ({ sql: 'author_id = ?', params: [id] }),
          popular: (min = 100) => ({ sql: 'views >= ?', params: [min] }),
          tagged: (a, b) => ({ sql: 'tags LIKE ? OR tags LIKE ?', params: ['%"' + a + '"%', '%"' + b + '"%'] }),
        };
        const w = mod.composeScopes(['published', ['byAuthor', 1]], registry);
        assert.deepStrictEqual(w, { sql: 'WHERE (deleted_at IS NULL) AND (status = ?) AND (author_id = ?)', params: ['published', 1] });
        const ids = (x) => db.prepare('SELECT id FROM posts ' + x.sql + ' ORDER BY id').all(...x.params).map((r) => r.id);
        assert.deepStrictEqual(ids(w), [1]);
        assert.deepStrictEqual(ids(mod.composeScopes(['popular'], registry)), ${J(q('SELECT id FROM posts WHERE deleted_at IS NULL AND views >= 100 ORDER BY id').map((r) => r.id))});
        assert.deepStrictEqual(ids(mod.composeScopes([['tagged', 'space', 'kernels']], registry)), [4], 'OR stays inside its parentheses');
        assert.deepStrictEqual(ids(mod.composeScopes([['tagged', 'space', 'kernels']], registry, { trashed: 'with' })), [4, 5]);
        assert.deepStrictEqual(ids(mod.composeScopes([], registry, { trashed: 'only' })), [5]);
        assert.deepStrictEqual(mod.composeScopes([], registry, { trashed: 'with' }), { sql: '', params: [] });`),
      t('unknown scopes and options throw', `${has('composeScopes')}
        const registry = { published: () => ({ sql: 'status = ?', params: ['published'] }) };
        assert.throws(() => mod.composeScopes(['drafts'], registry));
        assert.throws(() => mod.composeScopes(['toString'], registry));
        assert.throws(() => mod.composeScopes([], registry, { trashed: 'all' }));`),
      t('names and [name, ...args] mix; only-trashed comes first', `${has('composeScopes')}${DB}
        const registry = { published: () => ({ sql: 'status = ?', params: ['published'] }), byAuthor: (id) => ({ sql: 'author_id = ?', params: [id] }) };
        const w = mod.composeScopes([['byAuthor', 3], 'published'], registry, { trashed: 'only' });
        assert.deepStrictEqual(w, { sql: 'WHERE (deleted_at IS NOT NULL) AND (author_id = ?) AND (status = ?)', params: [3, 'published'] });
        assert.deepStrictEqual(db.prepare('SELECT id FROM posts ' + w.sql).all(...w.params).map((r) => r.id), [5]);`),
    ],
    hints: ['Normalize each entry: `Array.isArray(entry) ? entry : [entry]`.', 'Start the parts list with the default condition chosen by `trashed`.'],
    explanation: 'Scopes give conditions names and a single composition rule. Parenthesizing each scope is what keeps `tagged`\'s OR from leaking soft-deleted post 5 into the default-scoped query, the same precedence bug you met with query builders.',
    skills: ['injection-defense', 'higher-order-functions'],
  }),
  parsonsEx({
    slug: 'parsons-restore-post',
    title: 'Assemble restorePost',
    prompt: 'Arrange the lines into `restorePost(db, postId)`: restore the post and only the comments that were deleted **at the same moment** as the post.',
    lines: [
      'function restorePost(db, postId) {',
      "  const post = db.prepare('SELECT deleted_at FROM posts WHERE id = ?').get(postId);",
      '  if (!post || post.deleted_at === null) return false;',
      "  db.prepare('UPDATE comments SET deleted_at = NULL WHERE post_id = ? AND deleted_at = (SELECT deleted_at FROM posts WHERE id = ?)').run(postId, postId);",
      "  db.prepare('UPDATE posts SET deleted_at = NULL WHERE id = ?').run(postId);",
      '  return true;',
      '}',
    ],
    distractors: ["  db.prepare('UPDATE comments SET deleted_at = NULL WHERE post_id = ?').run(postId);"],
    hints: ['The comments query reads the post\'s `deleted_at`, so it must run before that value is cleared.'],
    explanation: 'The comment update matches on the post\'s deletion time through a subquery, so it must run while the post still has that time. The distractor would also restore comments that a moderator removed earlier, for unrelated reasons.',
    skills: ['schema-design'],
  }),
  spotEx({
    slug: 'spot-deleted-login',
    title: 'Deleted users can still log in',
    prompt: 'A user who deleted their account last week can still sign in. Signup correctly treats their email as free. Click the buggy line.',
    code: code`
      function createAuthRepo(db) {
        return {
          emailTaken(email) {
            return db.prepare('SELECT 1 FROM users WHERE email = ? AND deleted_at IS NULL').get(email) !== undefined;
          },
          findForLogin(email) {
            const row = db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get(email);
            return row ? { id: row.id, passwordHash: row.password_hash } : null;
          },
        };
      }`,
    bugLines: [7],
    hints: ['Compare the two queries.'],
    explanation: 'Line 7 omits `AND deleted_at IS NULL`, so the login lookup still finds soft-deleted accounts. Hand-written queries like this are exactly why a default scope belongs in one shared query path rather than in each method.',
    skills: ['debugging', 'authorization'],
  }),
  codeEx({
    slug: 'partial-unique-ddl',
    title: 'Schema: unique among live rows',
    format: 'schema-migration',
    prompt: 'Export a string `ddl` that creates `users (id INTEGER PRIMARY KEY, email TEXT NOT NULL, display_name TEXT NOT NULL, deleted_at TEXT)` plus whatever index you need so that **live** users (`deleted_at IS NULL`) have unique emails, compared case-insensitively, while soft-deleted rows may repeat an email, including one used by a live user. The tests run your DDL on a real SQLite database.',
    starter: 'export const ddl = `\n  -- your CREATE TABLE and CREATE INDEX statements here\n`;\n',
    solution: 'export const ddl = `\nCREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL, display_name TEXT NOT NULL, deleted_at TEXT);\nCREATE UNIQUE INDEX users_email_live ON users (lower(email)) WHERE deleted_at IS NULL;\n`;\n',
    tests: [
      t('live emails are unique, case-insensitively', `assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
        ${MEM}const db = mem();
        db.exec(mod.ddl);
        const ins = db.prepare('INSERT INTO users (email, display_name, deleted_at) VALUES (?, ?, ?)');
        ins.run('ada@example.com', 'Ada', null);
        assert.throws(() => ins.run('ada@example.com', 'Ada 2', null), /UNIQUE/);
        assert.throws(() => ins.run('ADA@example.com', 'Ada 3', null), /UNIQUE/);`),
      t('soft-deleted rows free the email', `assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
        ${MEM}const db = mem();
        db.exec(mod.ddl);
        const ins = db.prepare('INSERT INTO users (email, display_name, deleted_at) VALUES (?, ?, ?)');
        ins.run('grace@example.com', 'Grace', null);
        db.prepare("UPDATE users SET deleted_at = '2026-06-01' WHERE email = 'grace@example.com'").run();
        ins.run('grace@example.com', 'Grace again', null);
        ins.run('grace@example.com', 'Old copy', '2026-01-01');
        ins.run('Grace@Example.com', 'Older copy', '2025-01-01');
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 4);
        assert.throws(() => db.prepare("UPDATE users SET deleted_at = NULL WHERE display_name = 'Old copy'").run(), /UNIQUE/, 'restoring would create a duplicate');`),
      t('a trashed row can come back when no live duplicate exists; required columns', `assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
        ${MEM}const db = mem();
        db.exec(mod.ddl);
        const ins = db.prepare('INSERT INTO users (email, display_name, deleted_at) VALUES (?, ?, ?)');
        ins.run('a@x.io', 'A', null);
        ins.run('b@x.io', 'B', null);
        ins.run('c@x.io', 'C', '2026-01-01');
        db.prepare("UPDATE users SET deleted_at = NULL WHERE email = 'c@x.io'").run();
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users WHERE deleted_at IS NULL').get().n, 3);
        assert.throws(() => ins.run('d@x.io', null, null), /NOT NULL/);
        assert.throws(() => ins.run(null, 'D', null), /NOT NULL/);`),
    ],
    hints: ['A unique index can have a `WHERE` clause (a partial index).', 'Index an expression such as `lower(email)` for case-insensitive uniqueness.'],
    explanation: 'A partial unique index on `lower(email) WHERE deleted_at IS NULL` enforces the rule in the database, where no code path can bypass it. The last assertion shows a bonus: restoring a row whose email has since been reused fails loudly instead of silently creating a duplicate.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'list-posts-trashed',
    title: 'Trashed filters on a list',
    prompt: SEED_MD + '\n\nExport `listPostIds(db, { status, trashed = "without" } = {})` returning post ids in ascending order. `trashed` is `"without"` (exclude deleted), `"with"` (include them), or `"only"` (only deleted); throw for anything else. `status`, when given, filters exactly. Values must be parameters.',
    starter: S('listPostIds(db, { status, trashed = "without" } = {})'),
    solution: code`
      export function listPostIds(db, { status, trashed = 'without' } = {}) {
        const where = [];
        const params = [];
        if (trashed === 'without') where.push('deleted_at IS NULL');
        else if (trashed === 'only') where.push('deleted_at IS NOT NULL');
        else if (trashed !== 'with') throw new Error('bad trashed option: ' + trashed);
        if (status !== undefined) { where.push('status = ?'); params.push(status); }
        const sql = 'SELECT id FROM posts' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY id';
        return db.prepare(sql).all(...params).map((r) => r.id);
      }
    `,
    tests: [
      t('three trashed modes', `${has('listPostIds')}${DB}
        assert.deepStrictEqual(mod.listPostIds(db), [1, 2, 3, 4, 6]);
        assert.deepStrictEqual(mod.listPostIds(db, { trashed: 'with' }), [1, 2, 3, 4, 5, 6]);
        assert.deepStrictEqual(mod.listPostIds(db, { trashed: 'only' }), [5]);
        assert.deepStrictEqual(mod.listPostIds(db, { status: 'published' }), [1, 2, 4]);
        assert.deepStrictEqual(mod.listPostIds(db, { status: 'published', trashed: 'only' }), [5]);
        assert.deepStrictEqual(mod.listPostIds(db, { status: "draft' OR 1=1 --" }), []);
        assert.throws(() => mod.listPostIds(db, { trashed: 'yes' }));`),
      t('status combines with every trashed mode', `${has('listPostIds')}${DB}
        assert.deepStrictEqual(mod.listPostIds(db, { status: 'draft' }), [3, 6]);
        assert.deepStrictEqual(mod.listPostIds(db, { status: 'published', trashed: 'with' }), [1, 2, 4, 5]);
        db.prepare("UPDATE posts SET deleted_at = 't' WHERE id = 3").run();
        assert.deepStrictEqual(mod.listPostIds(db, { status: 'draft' }), [6]);
        assert.deepStrictEqual(mod.listPostIds(db, { trashed: 'only' }), [3, 5]);`),
      t('an empty status filters exactly; odd trashed values throw', `${has('listPostIds')}${DB}
        assert.deepStrictEqual(mod.listPostIds(db, { status: '' }), []);
        assert.throws(() => mod.listPostIds(db, { trashed: 'With' }));
        assert.throws(() => mod.listPostIds(db, { trashed: null }));`),
    ],
    hints: ['Choose the default condition from `trashed`, then add the status filter.', "Treat `status` as a filter whenever it is not `undefined`, even an empty string, and pass it as a `?` parameter."],
    explanation: 'Making "without trashed" the default and the other modes explicit opt-ins means the safe behavior is what you get by doing nothing. Rejecting unknown modes stops a typo like `"yes"` from silently meaning "with".',
    skills: ['crud-validation'],
  }),
  matchEx({
    slug: 'match-soft-delete-terms',
    title: 'Soft delete vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [
      ['default scope', 'deleted_at IS NULL added to every query automatically'],
      ['withTrashed()', 'include soft-deleted rows in this query'],
      ['onlyTrashed()', 'return soft-deleted rows only'],
      ['restore', 'clear deleted_at so the row is live again'],
      ['purge', 'hard-delete trashed rows past the retention period'],
      ['partial unique index', 'uniqueness enforced among live rows only'],
    ],
    hints: ['Several of these are opt-outs from the default.'],
    explanation: 'These are the building blocks of soft deletes in frameworks such as Laravel (Eloquent) and Rails (paranoia/discard): a default scope, explicit opt-outs, restore, purge, and a schema that respects them.',
  }),
  codeEx({
    slug: 'scoped-repo-challenge',
    title: 'Challenge: a scoped repository',
    difficulty: 3,
    prompt: SEED_MD + '\n\nExport `createScopedRepo(db, { table, columns, scopes })`. `table` must match `/^[A-Za-z_][A-Za-z0-9_]*$/`; `columns` is the allowlist of selectable and sortable columns (it never includes `deleted_at` handling, which the repo owns); `scopes` maps names to functions returning `{ sql, params }`. Return:\n\n' +
      '- `query()`: an **immutable** query with `scope(name, ...args)`, `withTrashed()`, `onlyTrashed()`, `orderBy(col, dir = "ASC")`, `all()` (rows as plain objects with only the allowlisted columns), and `count()`. The default scope `deleted_at IS NULL` applies unless `withTrashed()`/`onlyTrashed()` is used. Each scope is parenthesized and ANDed. Unknown scopes or columns throw.\n' +
      '- `remove(id, now)` and `restore(id)`: guarded updates returning booleans.\n' +
      '- `purge(before)`: hard-delete trashed rows with `deleted_at < before`, return the count.',
    starter: S('createScopedRepo(db, { table, columns, scopes })'),
    solution: code`
      const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

      export function createScopedRepo(db, { table, columns, scopes }) {
        if (!IDENT.test(table)) throw new Error('bad table: ' + table);
        const allowed = new Set(columns);
        const make = (s) => {
          const where = () => {
            const parts = [];
            if (s.trashed === 'without') parts.push({ sql: 'deleted_at IS NULL', params: [] });
            if (s.trashed === 'only') parts.push({ sql: 'deleted_at IS NOT NULL', params: [] });
            parts.push(...s.scopes);
            return {
              sql: parts.length ? ' WHERE ' + parts.map((p) => '(' + p.sql + ')').join(' AND ') : '',
              params: parts.flatMap((p) => p.params),
            };
          };
          return {
            scope(name, ...args) {
              if (!Object.hasOwn(scopes, name)) throw new Error('unknown scope: ' + name);
              return make({ ...s, scopes: [...s.scopes, scopes[name](...args)] });
            },
            withTrashed: () => make({ ...s, trashed: 'with' }),
            onlyTrashed: () => make({ ...s, trashed: 'only' }),
            orderBy(col, dir = 'ASC') {
              if (!allowed.has(col)) throw new Error('unknown column: ' + col);
              const d = String(dir).toUpperCase();
              if (d !== 'ASC' && d !== 'DESC') throw new Error('bad direction: ' + dir);
              return make({ ...s, orders: [...s.orders, col + ' ' + d] });
            },
            all() {
              const w = where();
              const order = s.orders.length ? ' ORDER BY ' + s.orders.join(', ') : '';
              return db.prepare('SELECT ' + columns.join(', ') + ' FROM ' + table + w.sql + order).all(...w.params).map((r) => ({ ...r }));
            },
            count() {
              const w = where();
              return db.prepare('SELECT COUNT(*) AS n FROM ' + table + w.sql).get(...w.params).n;
            },
          };
        };
        return {
          query: () => make({ trashed: 'without', scopes: [], orders: [] }),
          remove: (id, now) => db.prepare('UPDATE ' + table + ' SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL').run(now, id).changes === 1,
          restore: (id) => db.prepare('UPDATE ' + table + ' SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL').run(id).changes === 1,
          purge: (before) => db.prepare('DELETE FROM ' + table + ' WHERE deleted_at IS NOT NULL AND deleted_at < ?').run(before).changes,
        };
      }
    `,
    tests: [
      t('scopes compose on an immutable query', `${has('createScopedRepo')}${DB}
        const repo = mod.createScopedRepo(db, { table: 'posts', columns: ['id', 'title', 'views'],
          scopes: { published: () => ({ sql: "status = 'published'", params: [] }), byAuthor: (id) => ({ sql: 'author_id = ?', params: [id] }), tagged: (a, b) => ({ sql: 'tags LIKE ? OR tags LIKE ?', params: ['%"' + a + '"%', '%"' + b + '"%'] }) } });
        const published = repo.query().scope('published');
        const top = published.orderBy('views', 'desc');
        assert.deepStrictEqual(top.all(), ${J(q("SELECT id, title, views FROM posts WHERE deleted_at IS NULL AND status = 'published' ORDER BY views DESC"))});
        assert.equal(published.count(), 3);
        assert.equal(published.withTrashed().count(), 4);
        assert.deepStrictEqual(published.onlyTrashed().all().map((r) => r.id), [5]);
        assert.equal(repo.query().scope('byAuthor', 1).count(), 2);
        assert.equal(repo.query().scope('tagged', 'space', 'kernels').count(), 1, 'scope OR must stay parenthesized');
        assert.deepStrictEqual(Object.keys(top.all()[0]), ['id', 'title', 'views'], 'only allowlisted columns');
        assert.throws(() => repo.query().scope('drafts'));
        assert.throws(() => repo.query().scope('constructor'));
        assert.throws(() => repo.query().orderBy('deleted_at'));
        assert.throws(() => repo.query().orderBy('views', 'sideways'));
        assert.throws(() => mod.createScopedRepo(db, { table: 'posts p', columns: ['id'], scopes: {} }));`),
      t('remove, restore, purge', `${has('createScopedRepo')}${DB}
        const repo = mod.createScopedRepo(db, { table: 'comments', columns: ['id', 'body'], scopes: {} });
        assert.equal(repo.remove(3, '2026-07-01T00:00:00Z'), true);
        assert.equal(repo.remove(3, '2026-07-02T00:00:00Z'), false);
        assert.equal(repo.query().count(), 4);
        assert.equal(repo.restore(3), true);
        assert.equal(repo.restore(3), false);
        repo.remove(6, '2026-09-01T00:00:00Z');
        assert.equal(repo.purge('2026-08-01T00:00:00Z'), 1);
        assert.deepStrictEqual(repo.query().onlyTrashed().all(), [{ id: 6, body: 'Bookmarked' }]);`),
      t('queries never leak state; several orderBy columns; purge leaves live rows', `${has('createScopedRepo')}${DB}
        const repo = mod.createScopedRepo(db, { table: 'posts', columns: ['id', 'status', 'views'], scopes: {} });
        const base = repo.query();
        const sorted = base.orderBy('status').orderBy('id', 'DESC');
        assert.deepStrictEqual(sorted.all().map((r) => r.id), ${J(q('SELECT id FROM posts WHERE deleted_at IS NULL ORDER BY status ASC, id DESC').map((r) => r.id))});
        base.withTrashed();
        assert.equal(base.count(), 5, 'withTrashed() returns a new query');
        assert.equal(repo.restore(1), false);
        assert.equal(repo.remove(99, 't'), false);
        assert.equal(repo.purge('9999'), 1);
        assert.equal(repo.query().withTrashed().count(), 5);`),
    ],
    hints: ['Reuse the immutable `make(state)` builder from the query-builder module, with `trashed` in the state.', 'Compute the WHERE clause in one helper used by both `all()` and `count()`.', 'Each scope stays `{ sql, params }` until compile time, so params line up with placeholders.'],
    explanation: 'This brings the course together: an immutable builder, allowlisted identifiers, parameterized values, parenthesized composition, and a default scope that only an explicit call can turn off. Putting soft-delete logic inside the repository means no caller can forget it.',
    skills: ['injection-defense', 'immutability'],
  }),
  codeEx({
    slug: 'undo-trash',
    title: 'An undo window for deletes',
    reviewOf: ref(M, 'soft-deletes-scopes', 'scoped-repo-challenge'),
    prompt: 'Soft deletes power "Undo" buttons. Export `createTrash(items, { ttlMs })`. `items` is an array of objects with unique `id`s. Return:\n\n' +
      '- `remove(id, now)`: hide the item (record `now`); `true` if it was visible.\n' +
      '- `undo(id, now)`: un-hide it if it was removed at most `ttlMs` ago; return `true` on success.\n' +
      '- `visible()`: visible items in their original order.\n' +
      '- `purge(now)`: permanently drop removed items whose window has expired (`now - removedAt > ttlMs`); return their ids in removal order. Purged items can never be undone.\n\n' +
      'Do not mutate the input array.',
    starter: S('createTrash(items, { ttlMs })'),
    solution: code`
      export function createTrash(items, { ttlMs }) {
        let all = [...items];
        const removedAt = new Map();
        return {
          remove(id, now) {
            if (removedAt.has(id) || !all.some((it) => it.id === id)) return false;
            removedAt.set(id, now);
            return true;
          },
          undo(id, now) {
            if (!removedAt.has(id) || now - removedAt.get(id) > ttlMs) return false;
            removedAt.delete(id);
            return true;
          },
          visible: () => all.filter((it) => !removedAt.has(it.id)),
          purge(now) {
            const expired = [...removedAt].filter(([, at]) => now - at > ttlMs).map(([id]) => id);
            for (const id of expired) removedAt.delete(id);
            const gone = new Set(expired);
            all = all.filter((it) => !gone.has(it.id));
            return expired;
          },
        };
      }
    `,
    tests: [
      t('remove, undo within the window, purge', `${has('createTrash')}
        const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
        const trash = mod.createTrash(items, { ttlMs: 5000 });
        assert.equal(trash.remove('b', 1000), true);
        assert.equal(trash.remove('b', 1500), false);
        assert.equal(trash.remove('zz', 1500), false);
        assert.deepStrictEqual(trash.visible().map((i) => i.id), ['a', 'c']);
        assert.equal(trash.undo('b', 6000), true, 'exactly at the limit is allowed');
        assert.deepStrictEqual(trash.visible().map((i) => i.id), ['a', 'b', 'c']);
        trash.remove('c', 7000);
        trash.remove('a', 8000);
        assert.deepStrictEqual(trash.purge(12500), ['c']);
        assert.equal(trash.undo('c', 12500), false, 'purged items cannot be undone');
        assert.equal(trash.undo('a', 13000), true);
        assert.deepStrictEqual(trash.visible().map((i) => i.id), ['a', 'b']);
        assert.equal(items.length, 3, 'input untouched');`),
      t('purge returns ids in removal order and keeps items still in the window', `${has('createTrash')}
        const trash = mod.createTrash([{ id: 'x' }, { id: 'y' }, { id: 'z' }], { ttlMs: 100 });
        trash.remove('z', 0);
        trash.remove('x', 10);
        assert.deepStrictEqual(trash.purge(105), ['z']);
        assert.deepStrictEqual(trash.visible().map((i) => i.id), ['y']);
        trash.remove('y', 20);
        assert.deepStrictEqual(trash.purge(200), ['x', 'y']);
        assert.equal(trash.remove('z', 300), false, 'purged items are gone');`),
      t('a late undo fails, the item can still be purged, and the input array never changes', `${has('createTrash')}
        const items = [{ id: 'a' }, { id: 'b' }];
        const trash = mod.createTrash(items, { ttlMs: 100 });
        trash.remove('a', 0);
        assert.equal(trash.undo('a', 101), false);
        assert.deepStrictEqual(trash.visible().map((i) => i.id), ['b']);
        assert.deepStrictEqual(trash.purge(101), ['a']);
        assert.deepStrictEqual(items.map((i) => i.id), ['a', 'b']);`),
    ],
    hints: ['Track removal times in a Map keyed by id; a Map keeps insertion order for purge.', 'Visible means "in the list and not in the removal map".'],
    explanation: 'The same lifecycle as the scoped repository (remove, restore, purge after retention) in an in-memory setting. The undo window is the user-facing reason soft deletes exist, and purging is what keeps "deleted" from meaning "kept forever".',
    skills: ['data-transformation'],
  }),
]);

export default module_(M, 'Transactions, Migrations & Scopes', [crossRepo, migrations, softDeletes]);
