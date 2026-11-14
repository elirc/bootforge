import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { queryEx, mutationEx, TODOS_SEED, TODOS_MD, SETTINGS_SEED, SETTINGS_MD } from './_fx.mjs';

// ---------- Lesson: repositories ----------

const REPO_SEED = [
  { id: 1, title: 'Write spec', done: true },
  { id: 2, title: 'Build API', done: false },
  { id: 3, title: 'Add tests', done: false },
];

const repositoriesLesson = lesson(
  'repositories',
  'The Repository Pattern',
  `
## One door to the data

A **repository** wraps all access to a collection behind a small API — \`find\`, \`findById\`, \`insert\`, \`update\`, \`remove\` — so the rest of the app never touches the underlying storage directly. Swap the array for SQLite later and nothing above the repository changes.

### Worked example: a factory with a private store

\`\`\`js
function makeRepo(seedRows) {
  const rows = seedRows.map((r) => ({ ...r }));  // private copy of the seed
  return {
    findAll() {
      return rows.map((r) => ({ ...r }));        // copies OUT, too
    },
    findById(id) {
      const row = rows.find((r) => r.id === id);
      return row ? { ...row } : null;
    },
  };
}
\`\`\`

Two copy points, both load-bearing. Copying the seed **in** means the caller can keep mutating their original array without corrupting the repo. Copying rows **out** means a caller who does \`todo.title = 'hacked'\` on a returned object changes only their copy — the store is reachable exclusively through \`insert\`/\`update\`/\`remove\`, where validation and bookkeeping live.

Hand a caller a direct reference into your store and every function in the codebase becomes a potential writer. That is how "who changed this row?!" bugs are born.

### Common mistakes

- Returning \`rows.find(...)\` directly — that *is* the stored object; any mutation bypasses the repository.
- Forgetting that \`{ ...r }\` is a **shallow** copy: nested arrays/objects are still shared. Our rows stay flat for exactly this reason.
- Letting \`update\` change \`id\` — merge the patch, then force the id back.
`,
  [
    quiz({
      slug: 'quiz-copies-out',
      prompt:
        'A repository `findById` returns the stored object itself (not a copy). A handler then does `row.title = ""` for display purposes. What happens?',
      options: [
        'The stored row itself now has an empty title for every reader',
        'Nothing: JavaScript freezes an object when a function returns it to a caller',
        'An error, because repositories lock their rows',
        'Only that handler sees the change; objects are copied on assignment',
      ],
      answer: 0,
      explanation:
        'JavaScript objects are passed by reference; returning the stored object hands out write access to your database. The mutation bypasses every validation and audit line in the repository. Returning `{ ...row }` makes the caller free to scribble on their copy while the store stays pristine.',
    }),
    quiz({
      slug: 'quiz-soft-delete',
      prompt: 'Why do many production systems *soft-delete* (set a `deletedAt` timestamp) instead of actually removing rows?',
      options: [
        'It keeps the row for undo, history, and foreign keys',
        'DELETE statements are slower than UPDATE statements',
        'A DELETE cannot be undone even inside an open transaction',
        'Soft-deleted rows use less disk space',
      ],
      answer: 0,
      explanation:
        '"Deleted" in product terms usually means "hidden": users expect undo, auditors expect history, and foreign keys expect the row to exist. A `deletedAt` column gives all three — at the price of every normal read needing a `deletedAt IS NULL` filter, which is why the *repository* (one place) applies it rather than every caller.',
    }),
    quiz({
      slug: 'quiz-null-vs-throw',
      prompt: 'Why does `findById` return `null` for a missing row instead of throwing?',
      options: [
        'A missing row is an expected outcome, not an exceptional one',
        'Throwing is forbidden inside factory functions',
        'Creating an Error captures a stack trace, which is too slow for every lookup',
        'So that findById can be used in template literals',
      ],
      answer: 0,
      explanation:
        'A GET for a deleted id happens every day; it is a 404, not a crash. Returning null makes the absence visible in the data flow (`if (!row) ...`) and keeps exceptions for the genuinely exceptional — the same reasoning that later shapes the service layer’s Result type.',
    }),
    ...variants(
      [
        {
          slug: 'next-id',
          title: 'Next id',
          fn: 'nextId',
          desc: 'returns the next id for an insert: the maximum `id` in `rows` plus one, or `1` for an empty array',
          cases: [
            { args: [REPO_SEED], expect: 4 },
            { args: [[{ id: 7 }, { id: 2 }]], expect: 8 },
            { args: [[]], expect: 1 },
          ],
          sol: code`
            export function nextId(rows) {
              if (rows.length === 0) return 1;
              return Math.max(...rows.map((r) => r.id)) + 1;
            }
          `,
          hint: 'Math.max over the mapped ids, plus one; guard the empty case.',
          why: 'Max-plus-one is the in-memory stand-in for an AUTOINCREMENT column. The empty guard matters because `Math.max()` of nothing is `-Infinity`. Note this also stays correct after deletes: ids are never reused, which keeps old references unambiguous.',
        },
        {
          slug: 'find-index-by-id',
          title: 'Locate a row',
          fn: 'findIndexById',
          desc: 'returns the index of the row with the given `id`, or `-1` when absent (args: rows, id)',
          cases: [
            { args: [REPO_SEED, 2], expect: 1 },
            { args: [REPO_SEED, 99], expect: -1 },
            { args: [[], 1], expect: -1 },
          ],
          sol: 'export function findIndexById(rows, id) {\n  return rows.findIndex((r) => r.id === id);\n}',
          hint: 'findIndex with a strict-equality predicate.',
          why: 'Every update/remove starts by locating the row, and `-1` is the "not found" sentinel the caller branches on to produce a 404. Strict equality means the string "2" never matches the number 2 — id types are part of your contract.',
        },
        {
          slug: 'replace-by-id',
          title: 'Immutable replace',
          fn: 'replaceById',
          desc: 'returns a **new** array where the row whose `id` matches `row.id` is replaced by `row`; if no row matches, returns a new array with the same rows (args: rows, row)',
          cases: [
            {
              args: [REPO_SEED, { id: 2, title: 'Build API v2', done: true }],
              expect: [
                { id: 1, title: 'Write spec', done: true },
                { id: 2, title: 'Build API v2', done: true },
                { id: 3, title: 'Add tests', done: false },
              ],
            },
            { args: [REPO_SEED, { id: 99, title: 'ghost' }], expect: REPO_SEED },
          ],
          sol: 'export function replaceById(rows, row) {\n  return rows.map((r) => (r.id === row.id ? row : r));\n}',
          hint: 'map, swapping in the new row where the id matches.',
          why: '`map` always builds a new array, so the input is untouched — the immutable-update idiom that React state and Redux reducers are built on. The no-match case degrades gracefully into a copy.',
        },
        {
          slug: 'remove-by-id',
          title: 'Immutable remove',
          fn: 'removeById',
          desc: 'returns a **new** array without the row of the given `id` (args: rows, id); an absent id returns an equal array',
          cases: [
            {
              args: [REPO_SEED, 2],
              expect: [
                { id: 1, title: 'Write spec', done: true },
                { id: 3, title: 'Add tests', done: false },
              ],
            },
            { args: [REPO_SEED, 99], expect: REPO_SEED },
          ],
          sol: 'export function removeById(rows, id) {\n  return rows.filter((r) => r.id !== id);\n}',
          hint: 'filter keeps everything that is NOT the target.',
          why: 'Deletion as filtration: keep everything else. Like map, filter returns a fresh array, so callers holding the old one see history, not surprises.',
        },
      ],
      (p) =>
        pureFnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'apply-patch',
      title: 'Merge a patch (id is immune)',
      prompt: code`
        Export \`applyPatch(row, patch)\` that returns a **new** object with the patch's properties merged over the row's — except \`id\`, which always keeps the row's original value even if the patch tries to change it.
      `,
      fn: 'applyPatch',
      cases: [
        {
          args: [{ id: 1, title: 'a', done: false }, { done: true }],
          expect: { id: 1, title: 'a', done: true },
        },
        {
          args: [{ id: 1, title: 'a', done: false }, { id: 999, title: 'b' }],
          expect: { id: 1, title: 'b', done: false },
        },
        { args: [{ id: 3, title: 'x' }, {}], expect: { id: 3, title: 'x' } },
      ],
      difficulty: 2,
      starter: 'export function applyPatch(row, patch) {\n  // your code here\n}\n',
      solution: code`
        export function applyPatch(row, patch) {
          return { ...row, ...patch, id: row.id };
        }
      `,
      hints: [
        'Spread order: row first, patch second, then pin the id back.',
        'The last property assignment in an object literal wins.',
      ],
      explanation:
        'Three spreads tell the whole story of a PATCH endpoint: start from the current row, let the client\'s fields win, then re-assert the fields the client is *not allowed* to win — here just `id`, in real apps also `createdAt`, `ownerId`, and friends. "Last write wins inside an object literal" makes the override ordering readable at a glance.',
    }),
    codeEx({
      slug: 'repo-read',
      title: 'Read-only repository (isolation!)',
      prompt: code`
        Export \`makeReadRepo(seedRows)\` (rows are flat objects with an \`id\`). It must:
        - copy the seed on creation (later mutation of the caller's array must not affect the repo),
        - \`findAll()\` → a new array of **copied** rows,
        - \`findById(id)\` → a copy of the row, or \`null\`.
        No mutation of any input, ever.
      `,
      difficulty: 2,
      starter: code`
        export function makeReadRepo(seedRows) {
          // your code here
        }
      `,
      solution: code`
        export function makeReadRepo(seedRows) {
          const rows = seedRows.map((r) => ({ ...r }));
          return {
            findAll() {
              return rows.map((r) => ({ ...r }));
            },
            findById(id) {
              const row = rows.find((r) => r.id === id);
              return row ? { ...row } : null;
            },
          };
        }
      `,
      tests: [
        {
          name: 'finds all and by id',
          code:
            "assert.equal(typeof mod.makeReadRepo, 'function', 'export makeReadRepo');\n" +
            "const repo = mod.makeReadRepo([{ id: 1, title: 'a' }, { id: 2, title: 'b' }]);\n" +
            "assert.deepStrictEqual(repo.findAll(), [{ id: 1, title: 'a' }, { id: 2, title: 'b' }]);\n" +
            "assert.deepStrictEqual(repo.findById(2), { id: 2, title: 'b' });\n" +
            'assert.equal(repo.findById(99), null);',
        },
        {
          name: 'mutating a returned row does not touch the store',
          code:
            "const repo = mod.makeReadRepo([{ id: 1, title: 'a' }]);\n" +
            'const row = repo.findById(1);\n' +
            "row.title = 'hacked';\n" +
            "assert.deepStrictEqual(repo.findById(1), { id: 1, title: 'a' }, 'store must be isolated from returned copies');",
        },
        {
          name: 'mutating the seed array after creation does not touch the store',
          code:
            "const seed = [{ id: 1, title: 'a' }];\n" +
            'const repo = mod.makeReadRepo(seed);\n' +
            "seed[0].title = 'changed';\n" +
            'seed.push({ id: 2 });\n' +
            "assert.deepStrictEqual(repo.findAll(), [{ id: 1, title: 'a' }], 'repo must have copied the seed');",
        },
        {
          name: 'findAll returns a fresh array each call',
          code:
            'const repo = mod.makeReadRepo([{ id: 1 }]);\n' +
            'const a = repo.findAll();\n' +
            'a.push({ id: 999 });\n' +
            'assert.equal(repo.findAll().length, 1);',
        },
        {
          name: 'rows returned by findAll are copies as well',
          code:
            "const repo = mod.makeReadRepo([{ id: 1, title: 'a' }]);\n" +
            "repo.findAll()[0].title = 'hacked';\n" +
            "assert.deepStrictEqual(repo.findById(1), { id: 1, title: 'a' }, 'findAll must copy each row out');",
        },
      ],
      hints: [
        'Copy at BOTH boundaries: seed in (map + spread), rows out (spread each).',
        'findById: find, then conditionally spread — null for a miss.',
      ],
      explanation:
        'The tests here are the specification: seed isolation, read isolation, fresh arrays. Each one fails if a single `{ ...r }` is omitted, which is exactly why repositories are tested with mutation probes rather than just value checks. This copy discipline is what later lets you swap the array for a database — SQLite rows were never shared references to begin with.',
    }),
    codeEx({
      slug: 'repo-crud',
      title: 'Full CRUD repository',
      prompt: code`
        Export \`makeRepo(seedRows)\` extending the read repo with writes (same copy discipline everywhere):
        - \`findAll()\`, \`findById(id)\` — as before (copies; \`null\` for a miss).
        - \`insert(data)\` — new row \`{ ...data, id }\` with id = max existing id + 1 (1 when empty); store a copy; **return a copy**.
        - \`update(id, patch)\` — merge patch over the stored row, id immune to the patch; return a copy of the updated row, or \`null\` if absent.
        - \`remove(id)\` — delete the row; return \`true\` if something was removed, else \`false\`.
      `,
      difficulty: 2,
      starter: code`
        export function makeRepo(seedRows) {
          // your code here
        }
      `,
      solution: code`
        export function makeRepo(seedRows) {
          const rows = seedRows.map((r) => ({ ...r }));
          const nextId = () => (rows.length === 0 ? 1 : Math.max(...rows.map((r) => r.id)) + 1);
          return {
            findAll() {
              return rows.map((r) => ({ ...r }));
            },
            findById(id) {
              const row = rows.find((r) => r.id === id);
              return row ? { ...row } : null;
            },
            insert(data) {
              const row = { ...data, id: nextId() };
              rows.push(row);
              return { ...row };
            },
            update(id, patch) {
              const index = rows.findIndex((r) => r.id === id);
              if (index === -1) return null;
              rows[index] = { ...rows[index], ...patch, id };
              return { ...rows[index] };
            },
            remove(id) {
              const index = rows.findIndex((r) => r.id === id);
              if (index === -1) return false;
              rows.splice(index, 1);
              return true;
            },
          };
        }
      `,
      tests: [
        {
          name: 'insert assigns sequential ids and returns the row',
          code:
            "assert.equal(typeof mod.makeRepo, 'function', 'export makeRepo');\n" +
            "const repo = mod.makeRepo([{ id: 4, title: 'seed' }]);\n" +
            "const created = repo.insert({ title: 'new' });\n" +
            "assert.deepStrictEqual(created, { title: 'new', id: 5 });\n" +
            "assert.deepStrictEqual(repo.insert({ title: 'next' }).id, 6);\n" +
            'assert.equal(repo.findAll().length, 3);',
        },
        {
          name: 'insert on an empty repo starts at 1',
          code:
            'const repo = mod.makeRepo([]);\n' +
            "assert.equal(repo.insert({ title: 'first' }).id, 1);",
        },
        {
          name: 'update merges, protects id, returns copy; missing id gives null',
          code:
            "const repo = mod.makeRepo([{ id: 1, title: 'a', done: false }]);\n" +
            'const updated = repo.update(1, { done: true, id: 999 });\n' +
            "assert.deepStrictEqual(updated, { id: 1, title: 'a', done: true });\n" +
            "updated.title = 'scribble';\n" +
            "assert.deepStrictEqual(repo.findById(1), { id: 1, title: 'a', done: true }, 'update must return a copy');\n" +
            'assert.equal(repo.update(99, { done: true }), null);',
        },
        {
          name: 'remove reports whether anything was removed',
          code:
            'const repo = mod.makeRepo([{ id: 1 }, { id: 2 }]);\n' +
            'assert.equal(repo.remove(1), true);\n' +
            'assert.equal(repo.remove(1), false);\n' +
            'assert.deepStrictEqual(repo.findAll(), [{ id: 2 }]);',
        },
        {
          name: 'mutating an inserted-return does not touch the store',
          code:
            'const repo = mod.makeRepo([]);\n' +
            "const row = repo.insert({ title: 'a' });\n" +
            "row.title = 'hacked';\n" +
            "assert.deepStrictEqual(repo.findById(1), { title: 'a', id: 1 });",
        },
      ],
      hints: [
        'insert: spread data, force the id LAST so callers cannot pick their own.',
        'update: findIndex, bail with null, then the three-spread merge with id pinned.',
        'Every return crosses the boundary — every return is a copy.',
      ],
      explanation:
        'This is the complete contract your SQL-backed repository will re-implement next lesson, which is the point: handlers written against `makeRepo` cannot tell the difference. The subtle choices — id forced on insert, id immune on update, booleans (not thrown errors) for remove — are API design decisions, and encoding them in tests is what makes them survive a storage swap.',
    }),
    codeEx({
      slug: 'repo-soft-delete',
      title: 'Soft-delete repository',
      prompt: code`
        Export \`makeSoftRepo(seedRows, now)\` — \`now\` is an injected clock function; do not call \`Date.now()\`. Rows gain a \`deletedAt\` field (\`null\` when alive).
        - Seed rows are copied in with \`deletedAt: null\` added (unless the seed row already has one).
        - \`findAll()\` → copies of rows where \`deletedAt === null\`.
        - \`findById(id)\` → a copy even if soft-deleted, or \`null\` when the id never existed.
        - \`remove(id)\` → sets \`deletedAt: now()\` and returns \`true\`; \`false\` if absent or **already deleted**.
        - \`restore(id)\` → sets \`deletedAt\` back to \`null\`, returns \`true\`; \`false\` if absent or not deleted.
      `,
      difficulty: 3,
      starter: code`
        export function makeSoftRepo(seedRows, now) {
          // your code here
        }
      `,
      solution: code`
        export function makeSoftRepo(seedRows, now) {
          const rows = seedRows.map((r) => ({ deletedAt: null, ...r }));
          const locate = (id) => rows.find((r) => r.id === id);
          return {
            findAll() {
              return rows.filter((r) => r.deletedAt === null).map((r) => ({ ...r }));
            },
            findById(id) {
              const row = locate(id);
              return row ? { ...row } : null;
            },
            remove(id) {
              const row = locate(id);
              if (!row || row.deletedAt !== null) return false;
              row.deletedAt = now();
              return true;
            },
            restore(id) {
              const row = locate(id);
              if (!row || row.deletedAt === null) return false;
              row.deletedAt = null;
              return true;
            },
          };
        }
      `,
      tests: [
        {
          name: 'remove hides from findAll but findById still sees the row',
          code:
            "assert.equal(typeof mod.makeSoftRepo, 'function', 'export makeSoftRepo');\n" +
            'let t = 500;\n' +
            "const repo = mod.makeSoftRepo([{ id: 1, title: 'a' }, { id: 2, title: 'b' }], () => t);\n" +
            'assert.equal(repo.remove(1), true);\n' +
            "assert.deepStrictEqual(repo.findAll(), [{ id: 2, title: 'b', deletedAt: null }]);\n" +
            "assert.deepStrictEqual(repo.findById(1), { id: 1, title: 'a', deletedAt: 500 });",
        },
        {
          name: 'double remove fails; restore brings the row back',
          code:
            'let t = 100;\n' +
            "const repo = mod.makeSoftRepo([{ id: 1, title: 'a' }], () => t);\n" +
            'assert.equal(repo.remove(1), true);\n' +
            "assert.equal(repo.remove(1), false, 'already-deleted rows cannot be removed again');\n" +
            'assert.equal(repo.restore(1), true);\n' +
            'assert.equal(repo.findAll().length, 1);\n' +
            "assert.equal(repo.restore(1), false, 'restoring a live row is a no-op failure');",
        },
        {
          name: 'the deletion timestamp comes from the injected clock',
          code:
            'let t = 0;\n' +
            'const repo = mod.makeSoftRepo([{ id: 1 }, { id: 2 }], () => t);\n' +
            't = 111; repo.remove(1);\n' +
            't = 222; repo.remove(2);\n' +
            'assert.equal(repo.findById(1).deletedAt, 111);\n' +
            'assert.equal(repo.findById(2).deletedAt, 222);',
        },
        {
          name: 'unknown ids: remove and restore return false',
          code:
            'const repo = mod.makeSoftRepo([], () => 0);\n' +
            'assert.equal(repo.remove(9), false);\n' +
            'assert.equal(repo.restore(9), false);',
        },
      ],
      hints: [
        'Soft delete is an UPDATE in disguise — remove() writes deletedAt, nothing leaves the array.',
        'findAll filters deletedAt === null; findById deliberately does not (admin screens need the corpse).',
        'The spread trick `{ deletedAt: null, ...r }` lets an explicit seed value win over the default.',
      ],
      explanation:
        'The split personality is the design: `findAll` is the user-facing view (deleted rows do not exist), `findById` is the forensic view (they absolutely do). Guarding double-remove and double-restore makes the state machine explicit — alive and deleted are the only two states and each transition is one-way at a time. The injected clock turns "when was it deleted" into a testable fact instead of a flaky one.',
    }),
    ...variants(
      [
        {
          slug: 'find-all-by',
          title: 'Query helper: findAllBy',
          fn: 'findAllBy',
          desc: 'returns copies of the rows where `row[field] === value`, in order (args: rows, field, value)',
          cases: [
            {
              args: [REPO_SEED, 'done', false],
              expect: [
                { id: 2, title: 'Build API', done: false },
                { id: 3, title: 'Add tests', done: false },
              ],
            },
            { args: [REPO_SEED, 'title', 'nope'], expect: [] },
          ],
          sol: code`
            export function findAllBy(rows, field, value) {
              return rows.filter((r) => r[field] === value).map((r) => ({ ...r }));
            }
          `,
          hint: 'filter, then map-to-copies — the repository copy rule applies to bulk reads too.',
          why: 'Field-based finders (findAllBy("done", false)) are the next thing every repository grows after findById. The map-to-copies step is easy to forget on bulk reads, and forgetting it hands out references to the whole matching subset at once.',
        },
        {
          slug: 'exists-by-id',
          title: 'Query helper: existsById',
          fn: 'existsById',
          desc: 'returns `true` when a row with the given id exists (args: rows, id) — without copying anything, since no data leaves',
          cases: [
            { args: [REPO_SEED, 2], expect: true },
            { args: [REPO_SEED, 99], expect: false },
            { args: [[], 1], expect: false },
          ],
          sol: 'export function existsById(rows, id) {\n  return rows.some((r) => r.id === id);\n}',
          hint: 'Array.prototype.some.',
          why: 'Existence checks deserve their own method because callers that only need a boolean should not pay for (or receive) the row — `some` short-circuits on the first hit and leaks nothing. SQL spells this SELECT EXISTS.',
        },
        {
          slug: 'pluck-field',
          title: 'Query helper: pluck',
          fn: 'pluck',
          desc: 'returns the array of `row[field]` values in row order (args: rows, field)',
          cases: [
            { args: [REPO_SEED, 'title'], expect: ['Write spec', 'Build API', 'Add tests'] },
            { args: [REPO_SEED, 'id'], expect: [1, 2, 3] },
            { args: [[], 'id'], expect: [] },
          ],
          sol: 'export function pluck(rows, field) {\n  return rows.map((r) => r[field]);\n}',
          hint: 'One map.',
          why: 'Plucking ids or titles out of result sets happens constantly — building IN clauses, dropdowns, dedupe sets. Primitives need no copying, so a bare map is already safe; the repository discipline is about references, not values.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'repo-audited-challenge',
      title: 'Challenge: audited repository',
      prompt: code`
        Export \`makeAuditedRepo({ seedRows, now })\` (\`now\` is an injected clock function). Behaves like the full CRUD repo (insert id = max+1 or 1; update merges with id immune; remove returns boolean; all returns are copies) and additionally records every **successful** write in an audit log:
        - \`insert\` → \`{ action: 'insert', id, at: now() }\`
        - \`update\` → \`{ action: 'update', id, at: now() }\` (failed updates — missing id — record nothing)
        - \`remove\` → \`{ action: 'remove', id, at: now() }\` (failed removes record nothing)
        - \`history()\` → a copied array of the audit entries, in order.
      `,
      difficulty: 3,
      starter: code`
        export function makeAuditedRepo({ seedRows, now }) {
          // your code here
        }
      `,
      solution: code`
        export function makeAuditedRepo({ seedRows, now }) {
          const rows = seedRows.map((r) => ({ ...r }));
          const log = [];
          const record = (action, id) => log.push({ action, id, at: now() });
          return {
            findAll() {
              return rows.map((r) => ({ ...r }));
            },
            findById(id) {
              const row = rows.find((r) => r.id === id);
              return row ? { ...row } : null;
            },
            insert(data) {
              const id = rows.length === 0 ? 1 : Math.max(...rows.map((r) => r.id)) + 1;
              const row = { ...data, id };
              rows.push(row);
              record('insert', id);
              return { ...row };
            },
            update(id, patch) {
              const index = rows.findIndex((r) => r.id === id);
              if (index === -1) return null;
              rows[index] = { ...rows[index], ...patch, id };
              record('update', id);
              return { ...rows[index] };
            },
            remove(id) {
              const index = rows.findIndex((r) => r.id === id);
              if (index === -1) return false;
              rows.splice(index, 1);
              record('remove', id);
              return true;
            },
            history() {
              return log.map((e) => ({ ...e }));
            },
          };
        }
      `,
      tests: [
        {
          name: 'successful writes are recorded in order with the injected clock',
          code:
            "assert.equal(typeof mod.makeAuditedRepo, 'function', 'export makeAuditedRepo');\n" +
            'let t = 0;\n' +
            'const repo = mod.makeAuditedRepo({ seedRows: [], now: () => t });\n' +
            "t = 10; repo.insert({ title: 'a' });\n" +
            't = 20; repo.update(1, { done: true });\n' +
            't = 30; repo.remove(1);\n' +
            'assert.deepStrictEqual(repo.history(), [\n' +
            "  { action: 'insert', id: 1, at: 10 },\n" +
            "  { action: 'update', id: 1, at: 20 },\n" +
            "  { action: 'remove', id: 1, at: 30 },\n" +
            ']);',
        },
        {
          name: 'failed writes record nothing',
          code:
            'const repo = mod.makeAuditedRepo({ seedRows: [], now: () => 1 });\n' +
            'assert.equal(repo.update(99, { x: 1 }), null);\n' +
            'assert.equal(repo.remove(99), false);\n' +
            'assert.deepStrictEqual(repo.history(), []);',
        },
        {
          name: 'reads are not audited',
          code:
            'const repo = mod.makeAuditedRepo({ seedRows: [{ id: 1 }], now: () => 1 });\n' +
            'repo.findAll(); repo.findById(1); repo.findById(99);\n' +
            'assert.deepStrictEqual(repo.history(), []);',
        },
        {
          name: 'history() returns copies — the log cannot be edited from outside',
          code:
            'let t = 5;\n' +
            'const repo = mod.makeAuditedRepo({ seedRows: [], now: () => t });\n' +
            "repo.insert({ title: 'a' });\n" +
            'const h = repo.history();\n' +
            "h[0].action = 'tampered';\n" +
            "h.push({ action: 'fake', id: 9, at: 0 });\n" +
            "assert.deepStrictEqual(repo.history(), [{ action: 'insert', id: 1, at: 5 }], 'the internal log must be unaffected by edits to the returned array');",
        },
        {
          name: 'CRUD behavior still holds (id immune, copies out)',
          code:
            "const repo = mod.makeAuditedRepo({ seedRows: [{ id: 3, title: 'a' }], now: () => 0 });\n" +
            "const updated = repo.update(3, { id: 999, title: 'b' });\n" +
            "assert.deepStrictEqual(updated, { id: 3, title: 'b' });\n" +
            "const inserted = repo.insert({ title: 'c' });\n" +
            'assert.equal(inserted.id, 4);\n' +
            "inserted.title = 'scribble';\n" +
            "assert.deepStrictEqual(repo.findById(4), { title: 'c', id: 4 });",
        },
        {
          name: 'remove takes the row out of the store',
          code:
            "const repo = mod.makeAuditedRepo({ seedRows: [{ id: 1, title: 'a' }, { id: 2, title: 'b' }], now: () => 0 });\n" +
            'assert.equal(repo.remove(1), true);\n' +
            'assert.equal(repo.findById(1), null);\n' +
            "assert.deepStrictEqual(repo.findAll(), [{ id: 2, title: 'b' }]);\n" +
            'assert.equal(repo.remove(1), false);',
        },
      ],
      hints: [
        'Wrap the three write paths of your CRUD repo with one record(action, id) helper.',
        'Record only AFTER the operation is known to have succeeded — the early-return failure paths skip it.',
        'history() returns copies of the entries, same discipline as rows.',
      ],
      explanation:
        'Auditing belongs in the repository because the repository is the single door — record at the door and nothing slips by unlogged. The failed-write rule (no entry) keeps the log a history of *what happened*, not of what was attempted; attempted-but-denied belongs in request logs, a different concern. Copying log entries out closes the last loophole: an audit trail you can edit from outside is not an audit trail.',
    }),
  ]
);

// ---------- Lesson: sql-crud-integration ----------

const sqlLesson = lesson(
  'sql-crud-integration',
  'SQL for CRUD Endpoints',
  `
## The repository's SQL twin

Every in-memory pattern from the last lesson has a one-statement SQL equivalent, and this lesson writes them against a real SQLite database (the grader runs \`node:sqlite\` in memory). You export the SQL text; the tests prepare it, bind the \`?\` parameters, and compare rows.

${TODOS_MD}

### Worked example: a page of rows

\`\`\`sql
SELECT id, title, done FROM todos ORDER BY id LIMIT ? OFFSET ?
\`\`\`

\`LIMIT ?\` is the page size, \`OFFSET ?\` the rows to skip — \`(page - 1) * limit\`, computed in JavaScript and passed as a parameter. The \`ORDER BY\` is **not optional**: without it SQL guarantees no row order at all, and your pages can overlap or skip between requests.

The \`?\` placeholders are how values travel safely. The SQL text never contains user data; the driver binds values out-of-band, which is why injection is impossible through a bound parameter.

### Upserts

\`\`\`sql
INSERT INTO settings (key, value) VALUES (?, ?)
ON CONFLICT(key) DO UPDATE SET value = excluded.value
\`\`\`

One statement, two outcomes: insert when the key is new, update when it exists. \`excluded\` is the row that *would have been* inserted.

### Common mistakes

- Pagination without ORDER BY — nondeterministic pages.
- Building LIKE patterns in SQL with string concatenation of user input; instead bind the pattern: \`LIKE '%' || ? || '%'\`.
- Forgetting that \`node:sqlite\` stores booleans as 0/1 integers.
`,
  [
    quiz({
      slug: 'quiz-params-not-concat',
      prompt: 'Why `WHERE title LIKE \'%\' || ? || \'%\'` with a bound parameter, instead of building `\'%\' + search + \'%\'` into the SQL string in JavaScript?',
      options: [
        'A bound value stays data and can never change the SQL statement',
        'String concatenation in JavaScript is slower than SQL concatenation',
        'SQLite does not allow % characters in SQL text',
        'Both are equally safe; it is a style preference',
      ],
      answer: 0,
      explanation:
        'Injection happens when data gets to *be* code. Parameters are shipped to the engine separately from the SQL text, so no value can ever terminate the string and start a new statement. The `||` concatenation happens inside SQL *after* binding — the user input stays data the whole way down.',
    }),
    quiz({
      slug: 'quiz-offset-formula',
      prompt: 'Page 4 at 25 rows per page. Which LIMIT/OFFSET pair fetches it?',
      options: ['`LIMIT 25 OFFSET 75`', '`LIMIT 25 OFFSET 100`', '`LIMIT 75 OFFSET 25`', '`LIMIT 4 OFFSET 25`'],
      answer: 0,
      explanation:
        'OFFSET skips the rows of the previous pages: (page − 1) × limit = 3 × 25 = 75. LIMIT is always the page size. Mixing the two up is the classic first-page-works-rest-are-wrong bug, because page 1 has OFFSET 0 either way.',
    }),
    queryEx({
      slug: 'sql-list-page',
      title: 'List with pagination',
      prompt: `Export \`query\`: select \`id, title, done\` from \`todos\`, ordered by \`id\`, with \`LIMIT ?\` then \`OFFSET ?\` as the two parameters (in that order). Tests run it with [3, 0], [3, 3], and [3, 6].\n\n${TODOS_MD}`,
      seed: TODOS_SEED,
      sql: 'SELECT id, title, done FROM todos ORDER BY id LIMIT ? OFFSET ?',
      paramSets: [
        [3, 0],
        [3, 3],
        [3, 6],
      ],
      hints: [
        'ORDER BY id first, then LIMIT ? OFFSET ? — the parameter order is limit, offset.',
        'The third page [3, 6] has only one row — that is fine.',
      ],
      explanation:
        'The deterministic ORDER BY is what makes the three parameter sets tile the table perfectly: rows 1-3, 4-6, then the lone row 7. Note the last page is short, not padded — clients detect the end by `data.length < limit` or from meta.totalPages.',
    }),
    queryEx({
      slug: 'sql-count-for-meta',
      title: 'Count for meta.total',
      prompt: `Export \`query\`: count the todos of one user — \`SELECT COUNT(*) AS total ...\` with \`user_id = ?\`. The alias must be exactly \`total\`. Tests run it with [1] and [2].\n\n${TODOS_MD}`,
      seed: TODOS_SEED,
      sql: 'SELECT COUNT(*) AS total FROM todos WHERE user_id = ?',
      paramSets: [[1], [2]],
      hints: ['COUNT(*) AS total — the alias becomes the JavaScript property name.'],
      explanation:
        'This is the second query every paginated endpoint runs: the page itself plus the total for `meta`. The AS alias is load-bearing — without it the property would be the unwieldy `COUNT(*)`, and your meta-building code reads `row.total`.',
    }),
    queryEx({
      slug: 'sql-search-like',
      title: 'Search with LIKE',
      prompt: `Export \`query\`: select \`id, title\` of todos whose title contains the search term, ordered by \`id\`. Bind the term with \`LIKE '%' || ? || '%'\` (LIKE is case-insensitive for ASCII in SQLite). Tests run it with ['Write'], ['bug'], and ['zzz'].\n\n${TODOS_MD}`,
      seed: TODOS_SEED,
      sql: "SELECT id, title FROM todos WHERE title LIKE '%' || ? || '%' ORDER BY id",
      paramSets: [['Write'], ['bug'], ['zzz']],
      hints: [
        "The %s live in the SQL, concatenated around the bound ? with ||.",
        "'zzz' matches nothing — an empty result, not an error.",
      ],
      explanation:
        "Binding the bare term and concatenating the wildcards inside SQL keeps user input pure data while still forming the pattern. 'Write' matches both 'Write spec' and 'Write tests' because ASCII LIKE ignores case; the empty third result shows searches that miss are ordinary, not exceptional.",
    }),
    queryEx({
      slug: 'sql-filter-sort',
      title: 'Filter + sort + limit',
      prompt: `Export \`query\`: select \`id, title, created_at\` of todos where \`done = ?\`, newest first (\`created_at\` descending), limited to \`?\` rows. Tests run it with [0, 2] and [1, 5].\n\n${TODOS_MD}`,
      seed: TODOS_SEED,
      sql: 'SELECT id, title, created_at FROM todos WHERE done = ? ORDER BY created_at DESC LIMIT ?',
      paramSets: [
        [0, 2],
        [1, 5],
      ],
      hints: ['WHERE, then ORDER BY ... DESC, then LIMIT — SQL clause order is fixed.'],
      explanation:
        'The filter-sort-paginate pipeline from the api-patterns module, compressed into one statement the database can optimize. `done = ?` binds 0/1 because SQLite has no boolean type — the JavaScript layer translates. Newest-first with a LIMIT is the "recent items" query every dashboard runs.',
    }),
    queryEx({
      slug: 'sql-join-owner',
      title: 'JOIN in the owner',
      prompt: `Export \`query\`: every todo with its owner's name — columns \`id\`, \`title\`, and \`owner\` (alias of \`users.name\`), ordered by todo \`id\`. Join \`todos.user_id\` to \`users.id\`.\n\n${TODOS_MD}`,
      seed: TODOS_SEED,
      sql: 'SELECT t.id, t.title, u.name AS owner FROM todos t JOIN users u ON u.id = t.user_id ORDER BY t.id',
      hints: [
        'Alias the tables (todos t, users u) and the name column (AS owner).',
        'The ON clause is the foreign key relationship: u.id = t.user_id.',
      ],
      explanation:
        'The API returns `owner: "Ada"`, not `user_id: 1` — resolving foreign keys into human-readable fields at query time is what JOINs are for, and aliasing (`AS owner`) shapes the SQL output to match the JSON contract directly, no post-processing.',
    }),
    queryEx({
      slug: 'sql-open-per-user',
      title: 'Aggregate per owner',
      prompt: `Export \`query\`: for each user, their name and how many **open** (\`done = 0\`) todos they have, as columns \`name\` and \`open_count\`. Include users with zero open todos (LEFT JOIN with the condition in the ON clause), ordered by \`name\`. Hint row: Linus has 1, Ada 2, Grace 1.\n\n${TODOS_MD}`,
      seed: TODOS_SEED,
      sql:
        'SELECT u.name, COUNT(t.id) AS open_count\nFROM users u\nLEFT JOIN todos t ON t.user_id = u.id AND t.done = 0\nGROUP BY u.id\nORDER BY u.name',
      difficulty: 3,
      hints: [
        'LEFT JOIN keeps every user; putting done = 0 in the ON clause (not WHERE) keeps zero-count users alive.',
        'COUNT(t.id) counts matched rows only — NULLs from the LEFT JOIN do not count.',
        'GROUP BY u.id, then ORDER BY u.name.',
      ],
      explanation:
        'The classic trap this avoids: filtering `done = 0` in WHERE would evict users whose join produced only NULLs, silently dropping zero-count users from the report. In the ON clause the condition shapes what *joins*, not which users *exist*. COUNT(t.id) vs COUNT(*) is the second half — COUNT(*) would count the NULL row as 1.',
    }),
    mutationEx({
      slug: 'sql-insert-todo',
      title: 'INSERT a todo',
      prompt: `Export \`query\`: insert a todo with \`user_id\`, \`title\`, and \`created_at\` as three \`?\` parameters in that order (\`done\` takes its default 0; \`id\` auto-assigns). Tests run it with [3, 'New task', '2024-02-01'].\n\n${TODOS_MD}`,
      seed: TODOS_SEED,
      sql: 'INSERT INTO todos (user_id, title, created_at) VALUES (?, ?, ?)',
      paramSets: [[3, 'New task', '2024-02-01']],
      verify: 'SELECT id, user_id, title, done, created_at FROM todos ORDER BY id',
      hints: ['Name only the columns you provide; done and id take care of themselves.'],
      explanation:
        'Letting the DEFAULT fill `done` and the INTEGER PRIMARY KEY assign `id` keeps the statement minimal and the defaults in one place — the schema. The verify-SELECT shows row 8 arriving with done = 0 without the INSERT ever mentioning it.',
    }),
    mutationEx({
      slug: 'sql-toggle-done',
      title: 'UPDATE done by id',
      prompt: `Export \`query\`: set a todo's \`done\` to the first \`?\` for the todo with id = second \`?\`. Tests run it with [1, 2] (mark todo 2 done) and [0, 1] (reopen todo 1).\n\n${TODOS_MD}`,
      seed: TODOS_SEED,
      sql: 'UPDATE todos SET done = ? WHERE id = ?',
      paramSets: [
        [1, 2],
        [0, 1],
      ],
      verify: 'SELECT id, done FROM todos ORDER BY id',
      hints: ['SET first, WHERE second — and so bind the value before the id.'],
      explanation:
        'The one-row UPDATE keyed on the primary key is the workhorse of every PATCH endpoint. Parameter order follows text order: the SET value binds first, the WHERE id second — swapping them "works" (no error) and corrupts data, which is why the tests pin both directions.',
    }),
    mutationEx({
      slug: 'sql-upsert-setting',
      title: 'UPSERT a setting',
      prompt: `Export \`query\`: insert a settings row with \`key\` and \`value\` as two \`?\` parameters — but when the key already exists, update its value instead, using \`ON CONFLICT(key) DO UPDATE SET value = excluded.value\`. Tests run it with ['theme', 'light'] (existing key) and ['tz', 'UTC'] (new key).\n\n${SETTINGS_MD}`,
      seed: SETTINGS_SEED,
      sql:
        "INSERT INTO settings (key, value) VALUES (?, ?)\nON CONFLICT(key) DO UPDATE SET value = excluded.value",
      paramSets: [
        ['theme', 'light'],
        ['tz', 'UTC'],
      ],
      verify: 'SELECT key, value FROM settings ORDER BY key',
      hints: [
        'ON CONFLICT names the unique column; excluded.value is the value you tried to insert.',
      ],
      explanation:
        'The upsert removes a read-check-write round trip *and* its race condition: two concurrent "save setting" requests cannot both decide to INSERT and have one explode. `excluded` is SQLite\'s name for the phantom row that lost the conflict — exactly the new value you want to keep.',
    }),
    mutationEx({
      slug: 'sql-delete-done',
      title: 'DELETE completed todos of one user',
      prompt: `Export \`query\`: delete all todos of user \`?\` that are done (\`done = 1\`). Tests run it with [2] — Grace has two completed todos.\n\n${TODOS_MD}`,
      seed: TODOS_SEED,
      sql: 'DELETE FROM todos WHERE user_id = ? AND done = 1',
      paramSets: [[2]],
      verify: 'SELECT id, user_id, title, done FROM todos ORDER BY id',
      hints: ['Two conditions ANDed in the WHERE — the blast radius is exactly their intersection.'],
      explanation:
        'A compound WHERE is the difference between "clear Grace\'s completed todos" and a support incident. Both completed Grace rows (4 and 7) go; her open one survives, as does everyone else\'s data — the verify-SELECT is effectively the blast-radius audit.',
    }),
    queryEx({
      slug: 'sql-by-user-newest',
      title: 'One user, newest first',
      prompt: `Export \`query\`: select \`id, title\` of one user's todos (\`user_id = ?\`), newest first (\`created_at\` descending). Tests run it with [1] and [3].\n\n${TODOS_MD}`,
      seed: TODOS_SEED,
      sql: 'SELECT id, title FROM todos WHERE user_id = ? ORDER BY created_at DESC',
      paramSets: [[1], [3]],
      hints: ['WHERE on the foreign key, ORDER BY the timestamp DESC.'],
      explanation:
        'The "my items" query of every multi-user CRUD app: scope by the owner, order by recency. Scoping in SQL (not filtering in JavaScript after fetching everyone’s rows) matters for both performance and privacy — rows that never leave the database can never leak.',
    }),
    queryEx({
      slug: 'sql-group-by-done',
      title: 'Counts per status',
      prompt: `Export \`query\`: for each value of \`done\`, the number of todos — columns \`done\` and \`n\` (alias of COUNT(*)), grouped by \`done\`, ordered by \`done\`.\n\n${TODOS_MD}`,
      seed: TODOS_SEED,
      sql: 'SELECT done, COUNT(*) AS n FROM todos GROUP BY done ORDER BY done',
      hints: ['GROUP BY done collapses the rows; COUNT(*) sizes each group.'],
      explanation:
        'GROUP BY is countBy from the filtering lesson pushed into the database: 4 open, 3 done, computed where the rows live. Dashboards and badge counts ("3 open") are exactly this query, and the explicit ORDER BY keeps the result shape deterministic.',
    }),
    mutationEx({
      slug: 'sql-retitle',
      title: 'Rename a todo',
      prompt: `Export \`query\`: set a todo's \`title\` (first \`?\`) by \`id\` (second \`?\`). Tests run it with ['Build API v2', 2].\n\n${TODOS_MD}`,
      seed: TODOS_SEED,
      sql: 'UPDATE todos SET title = ? WHERE id = ?',
      paramSets: [['Build API v2', 2]],
      verify: 'SELECT id, title FROM todos ORDER BY id',
      hints: ['Identical shape to the done-toggle: SET one column, WHERE the primary key.'],
      explanation:
        'Single-column, single-row UPDATEs keyed on the primary key are what a PATCH endpoint compiles down to, one per changed field — or one multi-SET statement when several change. The verify-SELECT confirms the blast radius stayed at exactly row 2.',
    }),
    queryEx({
      slug: 'sql-users-with-done',
      title: 'Subquery: who has shipped?',
      prompt: `Export \`query\`: the \`name\` of every user who has at least one completed todo (\`done = 1\`), ordered by name. Use \`IN\` with a subquery over \`todos\`.\n\n${TODOS_MD}`,
      seed: TODOS_SEED,
      sql: 'SELECT name FROM users WHERE id IN (SELECT DISTINCT user_id FROM todos WHERE done = 1) ORDER BY name',
      hints: [
        'The inner SELECT produces the qualifying user_ids; the outer IN filters users by them.',
        'Linus has no done todos — he must be absent.',
      ],
      explanation:
        '"Users who have at least one X" is the membership-test query, and IN-with-subquery states it almost in English. DISTINCT in the inner query is optional for correctness with IN, but it documents the intent (a set of ids, not a list of rows) — Ada and Grace qualify, Linus does not.',
    }),
    queryEx({
      slug: 'sql-keyset-page-challenge',
      title: 'Challenge: keyset page with owner',
      prompt: `Export \`query\`: a cursor/keyset page of **open** todos (\`done = 0\`) with their owner's name — columns \`id\`, \`title\`, \`owner\` — where \`id\` is greater than the first \`?\` (the cursor), ordered by \`id\`, limited to the second \`?\` rows. Tests run it with [0, 2], [3, 2], and [6, 2].\n\n${TODOS_MD}`,
      seed: TODOS_SEED,
      sql:
        "SELECT t.id, t.title, u.name AS owner\nFROM todos t\nJOIN users u ON u.id = t.user_id\nWHERE t.id > ? AND t.done = 0\nORDER BY t.id\nLIMIT ?",
      paramSets: [
        [0, 2],
        [3, 2],
        [6, 2],
      ],
      difficulty: 3,
      hints: [
        'This is cursorPage from the API module as one statement: WHERE id > cursor ORDER BY id LIMIT n.',
        'Combine the cursor predicate with done = 0, and join users for the owner column.',
        'Cursor 0 means "from the beginning" — every id qualifies.',
      ],
      explanation:
        'The SQL form of keyset pagination: `id > ?` instead of OFFSET means the database seeks directly to the cursor row via the primary key index — constant-time page starts no matter how deep, where OFFSET must count and discard every skipped row. The JS cursorPage you wrote earlier and this statement are the same algorithm on either side of the wire.',
    }),
  ]
);

// ---------- Lesson: transactions-and-consistency ----------

const ACCOUNTS_SETUP =
  "const { DatabaseSync } = await import('node:sqlite');\n" +
  "const db = new DatabaseSync(':memory:');\n" +
  "db.exec(\"CREATE TABLE accounts (id TEXT PRIMARY KEY, balance_cents INTEGER NOT NULL);\\n\" +\n" +
  "  \"INSERT INTO accounts (id, balance_cents) VALUES ('alice', 10000), ('bob', 2500), ('carol', 0);\");\n";

const DOCS_SETUP =
  "const { DatabaseSync } = await import('node:sqlite');\n" +
  "const db = new DatabaseSync(':memory:');\n" +
  "db.exec(\"CREATE TABLE docs (id INTEGER PRIMARY KEY, title TEXT NOT NULL, version INTEGER NOT NULL);\\n\" +\n" +
  "  \"INSERT INTO docs (id, title, version) VALUES (1, 'Spec', 3), (2, 'Plan', 1);\");\n";

const STOCK_SETUP =
  "const { DatabaseSync } = await import('node:sqlite');\n" +
  "const db = new DatabaseSync(':memory:');\n" +
  "db.exec(\"CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, price_cents INTEGER NOT NULL, stock INTEGER NOT NULL);\\n\" +\n" +
  "  \"INSERT INTO products (id, name, price_cents, stock) VALUES (1, 'Keyboard', 4999, 5), (2, 'Mouse', 1999, 2), (3, 'Desk', 12999, 0);\");\n";

const transactionsLesson = lesson(
  'transactions-and-consistency',
  'Transactions & Optimistic Concurrency',
  `
## All or nothing

A money transfer is two UPDATEs. If the process dies between them, money vanishes. A **transaction** makes the pair atomic:

\`\`\`js
export function transfer(db, from, to, cents) {
  db.exec('BEGIN');
  try {
    const row = db.prepare('SELECT balance_cents FROM accounts WHERE id = ?').get(from);
    if (!row || row.balance_cents < cents) {
      db.exec('ROLLBACK');
      return { ok: false, error: 'insufficient funds' };
    }
    db.prepare('UPDATE accounts SET balance_cents = balance_cents - ? WHERE id = ?').run(cents, from);
    db.prepare('UPDATE accounts SET balance_cents = balance_cents + ? WHERE id = ?').run(cents, to);
    db.exec('COMMIT');
    return { ok: true };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
\`\`\`

Walk it: \`BEGIN\` opens the transaction; the balance check happens **inside** it (checking before BEGIN leaves a gap for another writer); a business-rule failure rolls back and returns a value; an unexpected exception rolls back and rethrows. Either everything committed or nothing did — there is no state where only one UPDATE survived.

### Optimistic concurrency

Two users edit the same document. Instead of locking, each row carries a \`version\`; the UPDATE demands the version it read:

\`\`\`sql
UPDATE docs SET title = ?, version = version + 1 WHERE id = ? AND version = ?
\`\`\`

\`changes === 1\` → you won. \`changes === 0\` → someone updated first; tell the client 409 and let them re-fetch. No locks held, conflicts detected exactly when they matter.

### Common mistakes

- Checking a precondition *before* BEGIN — the gap between check and write is where double-spends live.
- Catching an error, returning failure, and forgetting the ROLLBACK — the transaction dangles open.
- Optimistic updates that bump \`version\` but forget it in the WHERE — the whole point is the WHERE.
`,
  [
    quiz({
      slug: 'quiz-rollback',
      prompt: 'Inside a transaction you ran one UPDATE, then discovered the business rule fails. What does `ROLLBACK` do?',
      options: [
        'Undoes every change made since BEGIN and ends the transaction',
        'Undoes only the most recent statement and keeps the transaction open',
        'Marks the transaction failed but keeps the changes for inspection',
        'Retries the transaction from the top',
      ],
      answer: 0,
      explanation:
        'ROLLBACK discards the entire transaction — every write since BEGIN evaporates atomically. That is what makes "check, write, write" safe to abandon midway: there is no cleanup code to write because the database does the cleanup wholesale.',
    }),
    quiz({
      slug: 'quiz-optimistic-409',
      prompt:
        'An optimistic-concurrency UPDATE (`... WHERE id = ? AND version = ?`) reports `changes: 0` while the row definitely exists. What happened, and what should the API return?',
      options: [
        'Another writer bumped the version; return 409 Conflict',
        'The database is busy — return 503 and retry automatically',
        'Nothing changed because the new values equal the old ones — return 200',
        'The row is locked — wait and run the UPDATE again unchanged',
      ],
      answer: 0,
      explanation:
        'changes: 0 with an existing row means the version predicate failed: the client was editing a stale copy. Blindly retrying the same UPDATE would overwrite the other writer\'s work — the lost-update bug optimistic concurrency exists to prevent. 409 + re-fetch pushes the merge decision to where the context is: the client.',
    }),
    outputEx({
      slug: 'output-atomic-sim',
      code: code`
        let balances = { alice: 100, bob: 0 };
        function transfer(state, from, to, amount) {
          const next = { ...state };
          next[from] -= amount;
          if (next[from] < 0) {
            return { ok: false, state };   // "rollback": hand back the ORIGINAL
          }
          next[to] += amount;
          return { ok: true, state: next };
        }
        const r1 = transfer(balances, 'alice', 'bob', 60);
        balances = r1.state;
        console.log(r1.ok, balances.alice, balances.bob);
        const r2 = transfer(balances, 'alice', 'bob', 60);
        balances = r2.state;
        console.log(r2.ok, balances.alice, balances.bob);
      `,
      difficulty: 2,
      hints: ['The failing call returns the untouched original state — that is the rollback.'],
      explanation:
        'A transaction in miniature: work on a tentative copy (`next`), and on failure return the original untouched state. The second transfer debits alice to -20 on the copy, detects it, and discards the copy — alice still has 40, bob still has 60. BEGIN/ROLLBACK gives you this exact discard semantics over real tables.',
    }),
    pureFnEx({
      slug: 'plan-transfer-pure',
      title: 'Pure transfer (warm-up for the real one)',
      prompt: code`
        Export \`planTransfer(balances, from, to, cents)\` over a plain object like \`{ alice: 10000, bob: 2500 }\`:
        - If \`balances[from]\` is missing or less than \`cents\` → \`{ ok: false, error: 'insufficient funds' }\`.
        - Otherwise → \`{ ok: true, balances }\` with a **new** object where \`from\` is debited and \`to\` credited (a missing \`to\` starts from 0). Never mutate the input.
      `,
      fn: 'planTransfer',
      cases: [
        {
          args: [{ alice: 10000, bob: 2500 }, 'alice', 'bob', 4000],
          expect: { ok: true, balances: { alice: 6000, bob: 6500 } },
        },
        {
          args: [{ alice: 100 }, 'alice', 'bob', 4000],
          expect: { ok: false, error: 'insufficient funds' },
        },
        {
          args: [{ alice: 100 }, 'ghost', 'alice', 50],
          expect: { ok: false, error: 'insufficient funds' },
        },
        {
          args: [{ alice: 100 }, 'alice', 'new', 100],
          expect: { ok: true, balances: { alice: 0, new: 100 } },
        },
      ],
      difficulty: 2,
      starter: 'export function planTransfer(balances, from, to, cents) {\n  // your code here\n}\n',
      solution: code`
        export function planTransfer(balances, from, to, cents) {
          const available = balances[from];
          if (available === undefined || available < cents) {
            return { ok: false, error: 'insufficient funds' };
          }
          return {
            ok: true,
            balances: {
              ...balances,
              [from]: available - cents,
              [to]: (balances[to] ?? 0) + cents,
            },
          };
        }
      `,
      hints: [
        'Guard first (missing account counts as insufficient), then build the new object with computed keys.',
        '?? 0 lets a brand-new destination account start from zero.',
      ],
      explanation:
        'The same check-then-apply shape as the SQL transfer, minus the database: guard inside, new state out, old state untouched on failure. A missing source account and an underfunded one share an error on purpose — the API should not leak which account names exist. Next exercise, the same logic grows BEGIN/COMMIT around it.',
    }),
    codeEx({
      slug: 'transfer-tx',
      title: 'The real transfer',
      prompt: code`
        Export \`transfer(db, from, to, cents)\` over table \`accounts (id TEXT PRIMARY KEY, balance_cents INTEGER NOT NULL)\`.
        Inside a transaction (\`db.exec('BEGIN')\` ... \`'COMMIT'\`/\`'ROLLBACK'\`):
        1. Read the sender's balance. If the row is missing or the balance is below \`cents\`: ROLLBACK and return \`{ ok: false, error: 'insufficient funds' }\`.
        2. Otherwise debit the sender, credit the receiver, COMMIT, return \`{ ok: true }\`.
        Use \`db.prepare(...).get(...)\`/\`.run(...)\` with \`?\` parameters.
      `,
      difficulty: 2,
      starter: code`
        export function transfer(db, from, to, cents) {
          // your code here
        }
      `,
      solution: code`
        export function transfer(db, from, to, cents) {
          db.exec('BEGIN');
          try {
            const row = db.prepare('SELECT balance_cents FROM accounts WHERE id = ?').get(from);
            if (!row || row.balance_cents < cents) {
              db.exec('ROLLBACK');
              return { ok: false, error: 'insufficient funds' };
            }
            db.prepare('UPDATE accounts SET balance_cents = balance_cents - ? WHERE id = ?').run(cents, from);
            db.prepare('UPDATE accounts SET balance_cents = balance_cents + ? WHERE id = ?').run(cents, to);
            db.exec('COMMIT');
            return { ok: true };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        {
          name: 'successful transfer moves the money',
          code:
            "assert.equal(typeof mod.transfer, 'function', 'export transfer');\n" +
            ACCOUNTS_SETUP +
            "const result = mod.transfer(db, 'alice', 'bob', 4000);\n" +
            'assert.deepStrictEqual(result, { ok: true });\n' +
            "const rows = db.prepare('SELECT id, balance_cents FROM accounts ORDER BY id').all().map((r) => ({ ...r }));\n" +
            "assert.deepStrictEqual(rows, [\n" +
            "  { id: 'alice', balance_cents: 6000 },\n" +
            "  { id: 'bob', balance_cents: 6500 },\n" +
            "  { id: 'carol', balance_cents: 0 },\n" +
            ']);',
        },
        {
          name: 'insufficient funds: both balances unchanged',
          code:
            ACCOUNTS_SETUP +
            "const result = mod.transfer(db, 'bob', 'alice', 99999);\n" +
            "assert.deepStrictEqual(result, { ok: false, error: 'insufficient funds' });\n" +
            "const rows = db.prepare('SELECT id, balance_cents FROM accounts ORDER BY id').all().map((r) => ({ ...r }));\n" +
            "assert.deepStrictEqual(rows, [\n" +
            "  { id: 'alice', balance_cents: 10000 },\n" +
            "  { id: 'bob', balance_cents: 2500 },\n" +
            "  { id: 'carol', balance_cents: 0 },\n" +
            ']);',
        },
        {
          name: 'unknown sender counts as insufficient funds',
          code:
            ACCOUNTS_SETUP +
            "assert.deepStrictEqual(mod.transfer(db, 'ghost', 'alice', 1), { ok: false, error: 'insufficient funds' });",
        },
        {
          name: 'transaction is closed afterwards (a new BEGIN works)',
          code:
            ACCOUNTS_SETUP +
            "mod.transfer(db, 'alice', 'bob', 100);\n" +
            "mod.transfer(db, 'bob', 'alice', 99999999);\n" +
            "db.exec('BEGIN'); db.exec('COMMIT');",
        },
        {
          name: 'sending exactly the whole balance is allowed',
          code:
            ACCOUNTS_SETUP +
            "assert.deepStrictEqual(mod.transfer(db, 'bob', 'carol', 2500), { ok: true });\n" +
            "assert.deepStrictEqual(db.prepare('SELECT balance_cents AS b FROM accounts WHERE id IN (?, ?) ORDER BY id').all('bob', 'carol').map((r) => r.b), [0, 2500]);",
        },
        {
          name: 'a failing credit rolls back the debit and rethrows',
          code:
            ACCOUNTS_SETUP +
            "db.exec(\"CREATE TRIGGER no_credit BEFORE UPDATE ON accounts WHEN NEW.id = 'carol' BEGIN SELECT RAISE(ABORT, 'credit failed'); END\");\n" +
            "assert.throws(() => mod.transfer(db, 'alice', 'carol', 100), /credit failed/);\n" +
            "assert.equal(db.prepare(\"SELECT balance_cents AS b FROM accounts WHERE id = 'alice'\").get().b, 10000, 'the debit must be rolled back');\n" +
            "db.exec('BEGIN'); db.exec('COMMIT');",
        },
      ],
      hints: [
        'BEGIN before the read — the balance check must happen inside the transaction.',
        'Two exits, both explicit: ROLLBACK + return on the business failure, COMMIT + return on success.',
        'The last test fails if you leave a transaction dangling — every path must COMMIT or ROLLBACK.',
      ],
      explanation:
        'The dangling-transaction test is the sleeper: if any path returns without closing the transaction, the next BEGIN in the process throws "cannot start a transaction within a transaction" — in production this shows up as every subsequent request on that connection failing. The check-inside-the-transaction rule closes the read-to-write gap where a concurrent writer could drain the account after your check.',
    }),
    codeEx({
      slug: 'with-transaction',
      title: 'withTransaction helper',
      prompt: code`
        Export \`withTransaction(db, fn)\`:
        - \`db.exec('BEGIN')\`, call \`fn()\`.
        - If it returns normally: COMMIT and return \`{ ok: true, value }\` (value = fn's return).
        - If it throws: ROLLBACK and return \`{ ok: false, error }\` where error is the thrown error's \`.message\`.
      `,
      difficulty: 2,
      starter: code`
        export function withTransaction(db, fn) {
          // your code here
        }
      `,
      solution: code`
        export function withTransaction(db, fn) {
          db.exec('BEGIN');
          try {
            const value = fn();
            db.exec('COMMIT');
            return { ok: true, value };
          } catch (err) {
            db.exec('ROLLBACK');
            return { ok: false, error: err.message };
          }
        }
      `,
      tests: [
        {
          name: 'commits on success and returns the value',
          code:
            "assert.equal(typeof mod.withTransaction, 'function', 'export withTransaction');\n" +
            ACCOUNTS_SETUP +
            "const result = mod.withTransaction(db, () => {\n" +
            "  db.prepare('UPDATE accounts SET balance_cents = balance_cents + 1 WHERE id = ?').run('carol');\n" +
            "  return 'done';\n" +
            '});\n' +
            "assert.deepStrictEqual(result, { ok: true, value: 'done' });\n" +
            "assert.equal(db.prepare('SELECT balance_cents FROM accounts WHERE id = ?').get('carol').balance_cents, 1);",
        },
        {
          name: 'rolls back every write when fn throws',
          code:
            ACCOUNTS_SETUP +
            'const result = mod.withTransaction(db, () => {\n' +
            "  db.prepare('UPDATE accounts SET balance_cents = 0 WHERE id = ?').run('alice');\n" +
            "  db.prepare('UPDATE accounts SET balance_cents = 0 WHERE id = ?').run('bob');\n" +
            "  throw new Error('business rule violated');\n" +
            '});\n' +
            "assert.deepStrictEqual(result, { ok: false, error: 'business rule violated' });\n" +
            "const rows = db.prepare('SELECT id, balance_cents FROM accounts ORDER BY id').all().map((r) => ({ ...r }));\n" +
            "assert.deepStrictEqual(rows, [\n" +
            "  { id: 'alice', balance_cents: 10000 },\n" +
            "  { id: 'bob', balance_cents: 2500 },\n" +
            "  { id: 'carol', balance_cents: 0 },\n" +
            "]);",
        },
        {
          name: 'the connection is usable after a rollback',
          code:
            ACCOUNTS_SETUP +
            "mod.withTransaction(db, () => { throw new Error('x'); });\n" +
            "const second = mod.withTransaction(db, () => 42);\n" +
            'assert.deepStrictEqual(second, { ok: true, value: 42 });',
        },
      ],
      hints: [
        'try/catch around fn(); COMMIT lives inside the try, ROLLBACK inside the catch.',
        'Return err.message, not the Error object.',
      ],
      explanation:
        'Extracting the BEGIN/COMMIT/ROLLBACK ceremony into one helper means business code can never forget the cleanup — the pattern every ORM calls `db.transaction(fn)`. Converting the exception into a `{ ok: false, error }` value at this boundary is a choice: above this line, failures are data to branch on, not control flow to catch.',
    }),
    codeEx({
      slug: 'update-if-version',
      title: 'Optimistic concurrency',
      prompt: code`
        Table: \`docs (id INTEGER PRIMARY KEY, title TEXT NOT NULL, version INTEGER NOT NULL)\`.
        Export \`updateIfVersion(db, id, title, expectedVersion)\`: run one UPDATE that sets \`title\` and bumps \`version\` by 1, but **only** where both the id and the expected version match. Return the statement's \`changes\` count (0 or 1).
      `,
      difficulty: 2,
      starter: code`
        export function updateIfVersion(db, id, title, expectedVersion) {
          // your code here
        }
      `,
      solution: code`
        export function updateIfVersion(db, id, title, expectedVersion) {
          const info = db
            .prepare('UPDATE docs SET title = ?, version = version + 1 WHERE id = ? AND version = ?')
            .run(title, id, expectedVersion);
          return info.changes;
        }
      `,
      tests: [
        {
          name: 'matching version: 1 change, title and version updated',
          code:
            "assert.equal(typeof mod.updateIfVersion, 'function', 'export updateIfVersion');\n" +
            DOCS_SETUP +
            "assert.equal(mod.updateIfVersion(db, 1, 'Spec v2', 3), 1);\n" +
            "const row = db.prepare('SELECT title, version FROM docs WHERE id = 1').get();\n" +
            "assert.deepStrictEqual({ ...row }, { title: 'Spec v2', version: 4 });",
        },
        {
          name: 'stale version: 0 changes, row untouched',
          code:
            DOCS_SETUP +
            "assert.equal(mod.updateIfVersion(db, 1, 'Spec hijack', 2), 0);\n" +
            "const row = db.prepare('SELECT title, version FROM docs WHERE id = 1').get();\n" +
            "assert.deepStrictEqual({ ...row }, { title: 'Spec', version: 3 });",
        },
        {
          name: 'two writers, one winner',
          code:
            DOCS_SETUP +
            "const a = mod.updateIfVersion(db, 2, 'Plan by A', 1);\n" +
            "const b = mod.updateIfVersion(db, 2, 'Plan by B', 1);\n" +
            'assert.equal(a, 1);\n' +
            "assert.equal(b, 0, 'the second writer with the same expected version must lose');\n" +
            "assert.equal(db.prepare('SELECT title FROM docs WHERE id = 2').get().title, 'Plan by A');",
        },
      ],
      hints: [
        'One statement: SET title = ?, version = version + 1 WHERE id = ? AND version = ?.',
        'The caller turns 0 into a 409; your job is just to report changes honestly.',
      ],
      explanation:
        'The two-writers test is the whole feature in three lines: both clients read version 1, both try to write, the WHERE lets exactly one through and the version bump makes the second predicate fail. No locks, no waiting — conflicts cost one failed UPDATE, and only when they actually happen. This is how Google Docs-less apps avoid silently eating edits.',
    }),
    codeEx({
      slug: 'deduct-stock',
      title: 'Guarded decrement',
      prompt: code`
        Table: \`products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, price_cents INTEGER NOT NULL, stock INTEGER NOT NULL)\`.
        Export \`deductStock(db, productId, qty)\`: a single UPDATE that subtracts \`qty\` from \`stock\` only where the id matches **and** \`stock >= qty\`. Return \`true\` when \`changes === 1\`, else \`false\`. No SELECT-then-UPDATE — the guard lives in the WHERE.
      `,
      difficulty: 2,
      starter: code`
        export function deductStock(db, productId, qty) {
          // your code here
        }
      `,
      solution: code`
        export function deductStock(db, productId, qty) {
          const info = db
            .prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?')
            .run(qty, productId, qty);
          return info.changes === 1;
        }
      `,
      tests: [
        {
          name: 'deducts when enough stock',
          code:
            "assert.equal(typeof mod.deductStock, 'function', 'export deductStock');\n" +
            STOCK_SETUP +
            'assert.equal(mod.deductStock(db, 1, 3), true);\n' +
            "assert.equal(db.prepare('SELECT stock FROM products WHERE id = 1').get().stock, 2);",
        },
        {
          name: 'refuses to go negative',
          code:
            STOCK_SETUP +
            'assert.equal(mod.deductStock(db, 2, 5), false);\n' +
            "assert.equal(db.prepare('SELECT stock FROM products WHERE id = 2').get().stock, 2, 'stock must be unchanged');",
        },
        {
          name: 'exact stock drains to zero; next deduction fails',
          code:
            STOCK_SETUP +
            'assert.equal(mod.deductStock(db, 2, 2), true);\n' +
            'assert.equal(mod.deductStock(db, 2, 1), false);\n' +
            "assert.equal(db.prepare('SELECT stock FROM products WHERE id = 2').get().stock, 0);",
        },
        {
          name: 'unknown product: false',
          code: STOCK_SETUP + 'assert.equal(mod.deductStock(db, 99, 1), false);',
        },
      ],
      hints: [
        'stock = stock - ? WHERE id = ? AND stock >= ? — three ?s: qty, id, qty again.',
        'The read (is there enough?) and the write (take it) are the same atomic statement.',
      ],
      explanation:
        'SELECT-then-UPDATE has a gap: two buyers both see stock 1, both deduct, stock hits -1. Putting the precondition in the WHERE makes read-and-write one atomic statement — the database serializes the two UPDATEs and exactly one finds `stock >= qty` still true. This single-statement guard is the lightest-weight concurrency control there is.',
    }),
    quiz({
      slug: 'quiz-nested-begin',
      prompt: "A request handler starts failing with `cannot start a transaction within a transaction` on every call. What is the most likely bug?",
      options: [
        'A previous request left its transaction open without COMMIT or ROLLBACK',
        'The database file was corrupted by a crash, so SQLite refuses every new BEGIN',
        'Two different tables were written in one transaction, which is not allowed',
        'BEGIN was spelled in uppercase',
      ],
      answer: 0,
      explanation:
        'SQLite allows one open transaction per connection, so the error means somebody is still inside one — almost always a forgotten ROLLBACK on an early-return or exception path from a *previous* request. This is why every transfer/withTransaction exercise here tests "the connection is usable afterwards": the dangling transaction is the bug you find in production, not in the happy-path test.',
    }),
    fnEx({
      slug: 'split-amount',
      title: 'Split cents without losing any',
      prompt: code`
        Export \`splitAmount(cents, parts)\` dividing an integer amount into \`parts\` integer shares that sum exactly to \`cents\`: every share is \`Math.floor(cents / parts)\`, and the first \`cents % parts\` shares get one extra cent.
      `,
      fn: 'splitAmount',
      cases: [
        { args: [100, 3], expect: [34, 33, 33] },
        { args: [10, 2], expect: [5, 5] },
        { args: [7, 4], expect: [2, 2, 2, 1] },
        { args: [0, 3], expect: [0, 0, 0] },
      ],
      difficulty: 2,
      starter: 'export function splitAmount(cents, parts) {\n  // your code here\n}\n',
      solution: code`
        export function splitAmount(cents, parts) {
          const base = Math.floor(cents / parts);
          const extra = cents % parts;
          return Array.from({ length: parts }, (_, i) => (i < extra ? base + 1 : base));
        }
      `,
      hints: [
        'floor for the base share, remainder tells how many shares get +1.',
        'Dividing 100 by 3 and rounding each share would give 33+33+33 = 99 — a lost cent.',
      ],
      explanation:
        'Splitting a bill, allocating a refund across line items, prorating a subscription — all hit the same invariant: the shares must sum EXACTLY to the original, and per-share rounding silently violates it. Floor-plus-distribute-remainder is the standard largest-remainder fix, and it stays in integers the whole way, continuing the integer-cents discipline.',
    }),
    pureFnEx({
      slug: 'apply-ledger',
      title: 'Replay a ledger',
      prompt: code`
        Export \`applyLedger(balances, entries)\` — \`balances\` is an object like \`{ alice: 100 }\`, \`entries\` an array of \`{ from, to, cents }\` processed **in order**. An entry succeeds when \`balances[from]\` exists and is at least \`cents\` (debit it, credit \`to\`, which starts at 0 if absent); otherwise it is skipped and its index recorded. Pure function: return \`{ balances, failedIndices }\` without mutating the inputs.
      `,
      fn: 'applyLedger',
      cases: [
        {
          args: [
            { alice: 100, bob: 0 },
            [
              { from: 'alice', to: 'bob', cents: 60 },
              { from: 'alice', to: 'bob', cents: 60 },
              { from: 'bob', to: 'carol', cents: 10 },
            ],
          ],
          expect: { balances: { alice: 40, bob: 50, carol: 10 }, failedIndices: [1] },
        },
        {
          args: [{ a: 5 }, [{ from: 'ghost', to: 'a', cents: 1 }]],
          expect: { balances: { a: 5 }, failedIndices: [0] },
        },
        { args: [{ a: 5 }, []], expect: { balances: { a: 5 }, failedIndices: [] } },
        { args: [{ a: 5 }, [{ from: 'a', to: 'b', cents: 5 }]], expect: { balances: { a: 0, b: 5 }, failedIndices: [] } },
      ],
      difficulty: 3,
      starter: 'export function applyLedger(balances, entries) {\n  // your code here\n}\n',
      solution: code`
        export function applyLedger(balances, entries) {
          const next = { ...balances };
          const failedIndices = [];
          entries.forEach(({ from, to, cents }, index) => {
            if (next[from] === undefined || next[from] < cents) {
              failedIndices.push(index);
              return;
            }
            next[from] -= cents;
            next[to] = (next[to] ?? 0) + cents;
          });
          return { balances: next, failedIndices };
        }
      `,
      hints: [
        'Copy the balances once up front; later entries must see the effects of earlier ones.',
        'Order matters: entry 2 can spend money entry 0 just delivered.',
        'Skip-and-record, never throw — the ledger keeps going past a bad entry.',
      ],
      explanation:
        'The crucial semantics are sequential: entry 1 fails because entry 0 already drained alice to 40, and entry 2 succeeds because entry 0 funded bob — each entry runs against the running state, exactly like statements inside one transaction. Skip-and-record (rather than abort-everything) is the other common failure policy besides rollback-all; real systems pick per use case, and payouts batches usually pick this one.',
    }),
    codeEx({
      slug: 'place-order-challenge',
      title: 'Challenge: placeOrder',
      prompt: code`
        Tables:
        \`\`\`sql
        CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, price_cents INTEGER NOT NULL, stock INTEGER NOT NULL);
        CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT NOT NULL, total_cents INTEGER NOT NULL);
        CREATE TABLE order_items (order_id INTEGER NOT NULL, product_id INTEGER NOT NULL, qty INTEGER NOT NULL);
        \`\`\`
        Export \`placeOrder(db, customer, items)\` where \`items\` is \`[{ productId, qty }, ...]\`. Inside ONE transaction:
        1. For each item, deduct stock with the guarded UPDATE (\`stock = stock - ? WHERE id = ? AND stock >= ?\`). If any deduction reports 0 changes: ROLLBACK and return \`{ ok: false, error: 'out of stock: ' + productId }\` (the first failing product).
        2. Compute \`totalCents\` as the sum of each product's \`price_cents * qty\` (read prices with SELECT).
        3. Insert the order, then one order_items row per item (use \`lastInsertRowid\`; convert with \`Number(...)\`).
        4. COMMIT and return \`{ ok: true, orderId, totalCents }\`.
      `,
      difficulty: 3,
      starter: code`
        export function placeOrder(db, customer, items) {
          // your code here
        }
      `,
      solution: code`
        export function placeOrder(db, customer, items) {
          db.exec('BEGIN');
          try {
            const deduct = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?');
            const priceOf = db.prepare('SELECT price_cents FROM products WHERE id = ?');
            let totalCents = 0;
            for (const { productId, qty } of items) {
              const info = deduct.run(qty, productId, qty);
              if (info.changes !== 1) {
                db.exec('ROLLBACK');
                return { ok: false, error: 'out of stock: ' + productId };
              }
              totalCents += priceOf.get(productId).price_cents * qty;
            }
            const orderInfo = db
              .prepare('INSERT INTO orders (customer, total_cents) VALUES (?, ?)')
              .run(customer, totalCents);
            const orderId = Number(orderInfo.lastInsertRowid);
            const insertItem = db.prepare(
              'INSERT INTO order_items (order_id, product_id, qty) VALUES (?, ?, ?)'
            );
            for (const { productId, qty } of items) {
              insertItem.run(orderId, productId, qty);
            }
            db.exec('COMMIT');
            return { ok: true, orderId, totalCents };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        {
          name: 'successful order: stock down, order + items written, total correct',
          code:
            "assert.equal(typeof mod.placeOrder, 'function', 'export placeOrder');\n" +
            STOCK_SETUP +
            "db.exec('CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT NOT NULL, total_cents INTEGER NOT NULL);');\n" +
            "db.exec('CREATE TABLE order_items (order_id INTEGER NOT NULL, product_id INTEGER NOT NULL, qty INTEGER NOT NULL);');\n" +
            "const result = mod.placeOrder(db, 'ada', [{ productId: 1, qty: 2 }, { productId: 2, qty: 1 }]);\n" +
            'assert.deepStrictEqual(result, { ok: true, orderId: 1, totalCents: 2 * 4999 + 1999 });\n' +
            "assert.equal(db.prepare('SELECT stock FROM products WHERE id = 1').get().stock, 3);\n" +
            "assert.equal(db.prepare('SELECT stock FROM products WHERE id = 2').get().stock, 1);\n" +
            "const items = db.prepare('SELECT order_id, product_id, qty FROM order_items ORDER BY product_id').all().map((r) => ({ ...r }));\n" +
            'assert.deepStrictEqual(items, [\n' +
            '  { order_id: 1, product_id: 1, qty: 2 },\n' +
            '  { order_id: 1, product_id: 2, qty: 1 },\n' +
            ']);',
        },
        {
          name: 'mid-list failure rolls back EVERYTHING (first item already deducted)',
          code:
            STOCK_SETUP +
            "db.exec('CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT NOT NULL, total_cents INTEGER NOT NULL);');\n" +
            "db.exec('CREATE TABLE order_items (order_id INTEGER NOT NULL, product_id INTEGER NOT NULL, qty INTEGER NOT NULL);');\n" +
            "const result = mod.placeOrder(db, 'ada', [{ productId: 1, qty: 2 }, { productId: 3, qty: 1 }]);\n" +
            "assert.deepStrictEqual(result, { ok: false, error: 'out of stock: 3' });\n" +
            "assert.equal(db.prepare('SELECT stock FROM products WHERE id = 1').get().stock, 5, 'the first deduction must be rolled back');\n" +
            "assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 0);\n" +
            "assert.equal(db.prepare('SELECT COUNT(*) AS n FROM order_items').get().n, 0);",
        },
        {
          name: 'connection stays usable after a rolled-back order',
          code:
            STOCK_SETUP +
            "db.exec('CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT NOT NULL, total_cents INTEGER NOT NULL);');\n" +
            "db.exec('CREATE TABLE order_items (order_id INTEGER NOT NULL, product_id INTEGER NOT NULL, qty INTEGER NOT NULL);');\n" +
            "mod.placeOrder(db, 'ada', [{ productId: 3, qty: 1 }]);\n" +
            "const second = mod.placeOrder(db, 'bob', [{ productId: 2, qty: 1 }]);\n" +
            'assert.equal(second.ok, true);',
        },
        {
          name: 'ordering exactly the remaining stock succeeds and leaves 0',
          code:
            STOCK_SETUP +
            "db.exec('CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT NOT NULL, total_cents INTEGER NOT NULL);');\n" +
            "db.exec('CREATE TABLE order_items (order_id INTEGER NOT NULL, product_id INTEGER NOT NULL, qty INTEGER NOT NULL);');\n" +
            "assert.deepStrictEqual(mod.placeOrder(db, 'ada', [{ productId: 2, qty: 2 }]), { ok: true, orderId: 1, totalCents: 2 * 1999 });\n" +
            "assert.equal(db.prepare('SELECT stock FROM products WHERE id = 2').get().stock, 0);",
        },
      ],
      hints: [
        'Structure: BEGIN → loop of guarded deducts (bail to ROLLBACK on the first 0-changes) → price sum → INSERT order → INSERT items → COMMIT.',
        'lastInsertRowid is a BigInt in node:sqlite — wrap it in Number() before returning or binding.',
        'The rollback test deducts product 1 successfully FIRST, then fails on product 3 — your ROLLBACK must undo the earlier deduction.',
      ],
      explanation:
        'This is the transaction pattern at production scale: N guarded writes, any of which can veto the whole operation, followed by dependent inserts that need the generated order id. The mid-list rollback test is the one that catches real bugs — a naive implementation leaves product 1\'s stock deducted after product 3 vetoes, and only the transaction makes "undo the first deduction" free. The BigInt conversion is a genuine node:sqlite sharp edge.',
    }),
  ]
);

// ---------- Lesson: migrations-thinking ----------

const MIGS = [
  { id: '0001-create-todos', sql: 'CREATE TABLE todos (id INTEGER PRIMARY KEY, title TEXT NOT NULL);' },
  { id: '0002-add-done', sql: "ALTER TABLE todos ADD COLUMN done INTEGER NOT NULL DEFAULT 0;" },
  { id: '0003-create-tags', sql: 'CREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT NOT NULL);' },
];

const MIGRATIONS_SETUP =
  "const { DatabaseSync } = await import('node:sqlite');\n" +
  "const db = new DatabaseSync(':memory:');\n" +
  "db.exec('CREATE TABLE _migrations (id TEXT PRIMARY KEY);');\n" +
  'const MIGS = ' +
  JSON.stringify(MIGS) +
  ';\n';

const migrationsLesson = lesson(
  'migrations-thinking',
  'Migrations & Repeatable Setup',
  `
## The schema is code now

A **migration** is a one-way, ordered, applied-exactly-once change to the schema: \`0001-create-todos\`, \`0002-add-done\`, ... The database remembers which have run (a \`_migrations\` table of applied ids), and the runner applies only the new ones, in order. That is the entire trick — and it is how every team's databases, from laptops to production, converge on the same schema.

### Worked example: the runner's core loop

\`\`\`js
function runMigrations(db, migrations) {
  const applied = new Set(
    db.prepare('SELECT id FROM _migrations').all().map((r) => r.id)
  );
  const newlyApplied = [];
  for (const m of migrations) {
    if (applied.has(m.id)) continue;
    db.exec(m.sql);
    db.prepare('INSERT INTO _migrations (id) VALUES (?)').run(m.id);
    newlyApplied.push(m.id);
  }
  return newlyApplied;
}
\`\`\`

Read the ledger, skip what is done, apply and **record** the rest in order. Applying and recording travel together — a migration that ran but was not recorded will run again next time and (usually) explode.

### Safe vs scary changes

Additive changes — new table, new nullable-or-defaulted column — are safe while old code still runs. Destructive ones — dropping or renaming a column the live app still reads — break the old code instantly. The production discipline: **expand** (add the new thing), migrate the data and the code, **contract** (remove the old thing) only after nothing references it.

### Common mistakes

- Editing an already-applied migration file. It will not re-run — databases that applied the old text now disagree with the file. Always add a new migration.
- Seeds that are not idempotent: \`INSERT OR IGNORE\` makes re-running setup harmless.
`,
  [
    quiz({
      slug: 'quiz-why-ordered',
      prompt: 'Why must migrations run in a fixed order, with the applied ones recorded?',
      options: [
        'Later migrations build on earlier ones; the record makes re-runs a no-op',
        'Databases require alphabetical DDL',
        'Order lets migrations run in parallel; the record is a log of who ran them',
        'Recording is just for debugging; the runner would work without it',
      ],
      answer: 0,
      explanation:
        '`ALTER TABLE todos` has no meaning before `CREATE TABLE todos` — dependencies force order. The ledger is what turns "run all migrations" into an idempotent operation: every environment, however stale, applies exactly the missing suffix and ends at the same schema.',
    }),
    quiz({
      slug: 'quiz-expand-contract',
      prompt:
        'You need to rename the `title` column to `name` on a live system with old app servers still running. What is the safe sequence?',
      options: [
        'Add `name`, copy data, switch code to `name`, then drop `title` later',
        'One RENAME COLUMN migration — databases handle live renames transparently',
        'Drop `title` first so nothing writes to it, then add `name`',
        'Renames are impossible on live systems',
      ],
      answer: 0,
      explanation:
        'The instant a RENAME lands, every still-running old server throws "no such column: title" on every query. Expand/contract keeps both names alive during the transition so old and new code overlap safely; the destructive step runs last, when nothing can notice. Rollout order is part of schema design.',
    }),
    quiz({
      slug: 'quiz-edit-applied',
      prompt: 'A reviewer asks you to change a column type in migration 0002 — which already ran in production. What do you do?',
      options: [
        'Write a NEW migration 0005 that alters the type',
        'Edit 0002 — the runner will notice the change and re-run it',
        'Edit 0002 and delete its row from _migrations in production',
        'Edit 0002 but keep the same id so the history stays clean',
      ],
      answer: 0,
      explanation:
        'The ledger stores ids, not contents: an edited 0002 silently never re-runs, so production keeps the old type while fresh databases get the new one — the worst kind of drift, invisible until a query behaves differently per environment. Applied migrations are immutable history; corrections are new migrations.',
    }),
    ...variants(
      [
        {
          slug: 'pending-migrations',
          title: 'What still needs to run?',
          fn: 'pendingMigrations',
          desc: 'takes `migrations` (array of `{ id, sql }`) and `appliedIds` (array of id strings) and returns the ids of migrations not yet applied, preserving migration order',
          cases: [
            { args: [MIGS, ['0001-create-todos']], expect: ['0002-add-done', '0003-create-tags'] },
            { args: [MIGS, []], expect: ['0001-create-todos', '0002-add-done', '0003-create-tags'] },
            { args: [MIGS, ['0001-create-todos', '0002-add-done', '0003-create-tags']], expect: [] },
          ],
          sol: code`
            export function pendingMigrations(migrations, appliedIds) {
              return migrations.filter((m) => !appliedIds.includes(m.id)).map((m) => m.id);
            }
          `,
          hint: 'filter out the applied ones, map to ids.',
          why: 'The pending set is always computed from the migration LIST order, never from the applied order — the list is the source of truth for sequencing. filter-then-map keeps it a one-liner.',
        },
        {
          slug: 'check-history',
          title: 'Detect history drift',
          fn: 'checkHistory',
          desc: "takes `migrations` and `appliedIds` and verifies the applied ids are exactly the first N migration ids in order (a clean prefix). Return `{ ok: true }`, or `{ ok: false, error: 'history mismatch' }` on any deviation (wrong order, unknown id, or a gap)",
          cases: [
            { args: [MIGS, ['0001-create-todos', '0002-add-done']], expect: { ok: true } },
            { args: [MIGS, []], expect: { ok: true } },
            { args: [MIGS, ['0002-add-done']], expect: { ok: false, error: 'history mismatch' } },
            {
              args: [MIGS, ['0001-create-todos', '9999-mystery']],
              expect: { ok: false, error: 'history mismatch' },
            },
          ],
          sol: code`
            export function checkHistory(migrations, appliedIds) {
              for (let i = 0; i < appliedIds.length; i++) {
                if (!migrations[i] || migrations[i].id !== appliedIds[i]) {
                  return { ok: false, error: 'history mismatch' };
                }
              }
              return { ok: true };
            }
          `,
          hint: 'Position i of appliedIds must equal position i of migrations — a prefix check.',
          why: 'A database whose ledger is not a prefix of your migration list was migrated by a different version of the code (or by hand). Refusing to continue is the safe move: applying more migrations on top of unknown history produces unknowable schemas.',
        },
        {
          slug: 'validate-migration-ids',
          title: 'Lint the migration list',
          fn: 'validateMigrationIds',
          desc: "takes `migrations` and returns `{ ok: true }` when all ids are unique AND in ascending string order; otherwise `{ ok: false, errors }` collecting `'duplicate id: X'` for each repeated id (reported once per extra occurrence, in list order) and `'out of order: X'` for each id that is <= its predecessor (skip this check for ids already flagged as duplicates)",
          cases: [
            { args: [MIGS], expect: { ok: true } },
            {
              args: [[{ id: '0002-b', sql: '' }, { id: '0001-a', sql: '' }]],
              expect: { ok: false, errors: ['out of order: 0001-a'] },
            },
            {
              args: [[{ id: '0001-a', sql: '' }, { id: '0001-a', sql: '' }]],
              expect: { ok: false, errors: ['duplicate id: 0001-a'] },
            },
          ],
          sol: code`
            export function validateMigrationIds(migrations) {
              const errors = [];
              const seen = new Set();
              let prev = null;
              for (const { id } of migrations) {
                if (seen.has(id)) {
                  errors.push('duplicate id: ' + id);
                  continue;
                }
                seen.add(id);
                if (prev !== null && id <= prev) {
                  errors.push('out of order: ' + id);
                }
                prev = id;
              }
              if (errors.length === 0) return { ok: true };
              return { ok: false, errors };
            }
          `,
          hint: 'A Set for duplicates, a prev variable for ordering; collect every problem.',
          why: 'Zero-padded ids like 0001/0002 make lexicographic order equal numeric order — which is why the convention exists. Linting the list at startup catches the classic merge accident: two branches both adding migration 0007.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'run-migrations',
      title: 'The migration runner',
      prompt: code`
        Export \`runMigrations(db, migrations)\` (\`migrations\`: array of \`{ id, sql }\`). The ledger table \`_migrations (id TEXT PRIMARY KEY)\` already exists.
        - Read the applied ids from \`_migrations\`.
        - For each migration not yet applied, **in list order**: \`db.exec(m.sql)\`, then record its id in \`_migrations\`.
        - Return the array of ids applied by THIS run (possibly empty).
      `,
      difficulty: 2,
      starter: code`
        export function runMigrations(db, migrations) {
          // your code here
        }
      `,
      solution: code`
        export function runMigrations(db, migrations) {
          const applied = new Set(db.prepare('SELECT id FROM _migrations').all().map((r) => r.id));
          const record = db.prepare('INSERT INTO _migrations (id) VALUES (?)');
          const newlyApplied = [];
          for (const m of migrations) {
            if (applied.has(m.id)) continue;
            db.exec(m.sql);
            record.run(m.id);
            newlyApplied.push(m.id);
          }
          return newlyApplied;
        }
      `,
      tests: [
        {
          name: 'fresh database: applies all three and the schema works',
          code:
            "assert.equal(typeof mod.runMigrations, 'function', 'export runMigrations');\n" +
            MIGRATIONS_SETUP +
            'const applied = mod.runMigrations(db, MIGS);\n' +
            "assert.deepStrictEqual(applied, ['0001-create-todos', '0002-add-done', '0003-create-tags']);\n" +
            "db.prepare('INSERT INTO todos (title) VALUES (?)').run('works');\n" +
            "assert.equal(db.prepare('SELECT done FROM todos WHERE id = 1').get().done, 0, 'the 0002 column with its default must exist');",
        },
        {
          name: 'second run is a no-op',
          code:
            MIGRATIONS_SETUP +
            'mod.runMigrations(db, MIGS);\n' +
            'assert.deepStrictEqual(mod.runMigrations(db, MIGS), []);\n' +
            "assert.equal(db.prepare('SELECT COUNT(*) AS n FROM _migrations').get().n, 3);",
        },
        {
          name: 'partially migrated database applies only the missing suffix',
          code:
            MIGRATIONS_SETUP +
            'mod.runMigrations(db, MIGS.slice(0, 1));\n' +
            'const applied = mod.runMigrations(db, MIGS);\n' +
            "assert.deepStrictEqual(applied, ['0002-add-done', '0003-create-tags']);",
        },
        {
          name: 'ledger contents match the applied list',
          code:
            MIGRATIONS_SETUP +
            'mod.runMigrations(db, MIGS);\n' +
            "const ids = db.prepare('SELECT id FROM _migrations ORDER BY id').all().map((r) => r.id);\n" +
            "assert.deepStrictEqual(ids, ['0001-create-todos', '0002-add-done', '0003-create-tags']);",
        },
      ],
      hints: [
        'Load applied ids into a Set first — one query, O(1) lookups.',
        'Apply then record, per migration, inside the same loop iteration.',
        'Return ids applied by THIS run — a fully migrated database returns [].',
      ],
      explanation:
        'The idempotence tests are the specification: run it twice, nothing happens twice. The partially-migrated case is the one that matters in real life — a database restored from an old backup gets exactly the missing suffix, in order, and converges on the same schema as everyone else. Apply-and-record as adjacent steps is the invariant everything hangs on.',
    }),
    codeEx({
      slug: 'idempotent-seed',
      title: 'Idempotent seeds',
      prompt: code`
        Export \`query\`: a single INSERT seeding roles \`(1, 'admin')\` and \`(2, 'editor')\` into \`roles (id INTEGER PRIMARY KEY, name TEXT NOT NULL)\` — written so that running it **twice** leaves exactly those two rows and the second run changes 0 rows. Use \`INSERT OR IGNORE\`.
      `,
      difficulty: 2,
      starter: 'export const query = `\n  -- your SQL here\n`;\n',
      solution: "export const query = `\nINSERT OR IGNORE INTO roles (id, name) VALUES (1, 'admin'), (2, 'editor')\n`;\n",
      tests: [
        {
          name: 'first run inserts both rows',
          code:
            "assert.equal(typeof mod.query, 'string', 'export a SQL string named query');\n" +
            "const { DatabaseSync } = await import('node:sqlite');\n" +
            "const db = new DatabaseSync(':memory:');\n" +
            "db.exec('CREATE TABLE roles (id INTEGER PRIMARY KEY, name TEXT NOT NULL);');\n" +
            'const info = db.prepare(mod.query).run();\n' +
            'assert.equal(info.changes, 2);\n' +
            "const rows = db.prepare('SELECT id, name FROM roles ORDER BY id').all().map((r) => ({ ...r }));\n" +
            "assert.deepStrictEqual(rows, [{ id: 1, name: 'admin' }, { id: 2, name: 'editor' }]);",
        },
        {
          name: 'second run changes nothing',
          code:
            "const { DatabaseSync } = await import('node:sqlite');\n" +
            "const db = new DatabaseSync(':memory:');\n" +
            "db.exec('CREATE TABLE roles (id INTEGER PRIMARY KEY, name TEXT NOT NULL);');\n" +
            'db.prepare(mod.query).run();\n' +
            'const second = db.prepare(mod.query).run();\n' +
            "assert.equal(second.changes, 0, 'the seed must be idempotent');\n" +
            "assert.equal(db.prepare('SELECT COUNT(*) AS n FROM roles').get().n, 2);",
        },
        {
          name: 'a renamed existing role is NOT overwritten (ignore, not upsert)',
          code:
            "const { DatabaseSync } = await import('node:sqlite');\n" +
            "const db = new DatabaseSync(':memory:');\n" +
            "db.exec('CREATE TABLE roles (id INTEGER PRIMARY KEY, name TEXT NOT NULL);');\n" +
            'db.prepare(mod.query).run();\n' +
            "db.prepare('UPDATE roles SET name = ? WHERE id = 1').run('superadmin');\n" +
            'db.prepare(mod.query).run();\n' +
            "assert.equal(db.prepare('SELECT name FROM roles WHERE id = 1').get().name, 'superadmin', 'OR IGNORE must not clobber local changes');",
        },
      ],
      hints: [
        'INSERT OR IGNORE INTO roles (id, name) VALUES (...), (...).',
        'OR IGNORE skips conflicting rows silently — contrast with ON CONFLICT DO UPDATE, which would overwrite.',
      ],
      explanation:
        'Setup scripts get run on every deploy, every test suite, every new laptop — idempotence is not optional. The third test pins the semantic difference between OR IGNORE (seed once, then hands off) and an upsert (seed keeps re-asserting itself): reference data someone customized should survive a re-seed, and OR IGNORE is the variant that guarantees it.',
    }),
    ...variants(
      [
        {
          slug: 'next-migration-id',
          title: 'Name the next migration',
          fn: 'nextMigrationId',
          desc: "takes the existing migration ids (like `'0003-create-tags'`) and a kebab-case name, and returns the next id: the last id's numeric prefix + 1, zero-padded to 4 digits, then `'-' + name`; an empty list starts at `'0001-' + name`",
          cases: [
            {
              args: [['0001-create-todos', '0002-add-done', '0003-create-tags'], 'add-owner'],
              expect: '0004-add-owner',
            },
            { args: [[], 'init'], expect: '0001-init' },
            { args: [['0009-x'], 'y'], expect: '0010-y' },
            { args: [['1203-x'], 'y'], expect: '1204-y' },
          ],
          sol: code`
            export function nextMigrationId(ids, name) {
              const last = ids.length === 0 ? 0 : Number.parseInt(ids[ids.length - 1].slice(0, 4), 10);
              return String(last + 1).padStart(4, '0') + '-' + name;
            }
          `,
          hint: 'parseInt the first 4 chars of the last id, +1, padStart(4, "0").',
          why: "padStart keeps lexicographic order equal to numeric order through 9999 migrations — the invariant the whole ordered-ids convention rests on. Generating the name mechanically (most tools ship this as `migrate create <name>`) prevents hand-numbering collisions.",
        },
        {
          slug: 'migrations-up-to',
          title: 'Plan a partial migration',
          fn: 'migrationIdsUpTo',
          desc: 'takes `migrations` (array of `{ id, sql }`) and a target id, and returns the ids from the start up to AND including the target; an unknown target returns `[]`',
          cases: [
            { args: [MIGS, '0002-add-done'], expect: ['0001-create-todos', '0002-add-done'] },
            { args: [MIGS, '0001-create-todos'], expect: ['0001-create-todos'] },
            { args: [MIGS, '9999-nope'], expect: [] },
          ],
          sol: code`
            export function migrationIdsUpTo(migrations, targetId) {
              const index = migrations.findIndex((m) => m.id === targetId);
              if (index === -1) return [];
              return migrations.slice(0, index + 1).map((m) => m.id);
            }
          `,
          hint: 'findIndex, then slice(0, index + 1); -1 means an empty plan.',
          why: 'This is the planning half of upTo from the migrator challenge, extracted pure: find the cut point, take the prefix. Unknown target → empty plan (not "everything") is the same fail-safe choice the migrator makes.',
        },
        {
          slug: 'is-destructive',
          title: 'Flag destructive DDL',
          fn: 'isDestructive',
          desc: "returns `true` when the SQL contains `DROP TABLE` or `DROP COLUMN` (case-insensitive, any amount of whitespace between the words); additive DDL returns `false`",
          cases: [
            { args: ['DROP TABLE users;'], expect: true },
            { args: ['ALTER TABLE t ADD COLUMN x INTEGER;'], expect: false },
            { args: ['alter table t drop   column x'], expect: true },
            { args: ['CREATE TABLE drops (id INTEGER);'], expect: false },
          ],
          sol: code`
            export function isDestructive(sql) {
              return /drop\\s+(table|column)/i.test(sql);
            }
          `,
          hint: 'One regex: /drop\\s+(table|column)/i.',
          why: "CI pipelines run exactly this kind of lint to force a second approval on destructive migrations — the expand/contract discipline, automated. The \\s+ handles formatting variance, and the last case shows why the regex anchors on the keyword pair, not the word 'drop' alone.",
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'make-migrator-challenge',
      title: 'Challenge: the migrator object',
      prompt: code`
        Export \`makeMigrator(db, migrations)\` (ledger table \`_migrations (id TEXT PRIMARY KEY)\` already exists) returning:
        - \`status()\` → \`{ applied, pending }\` — ids already in the ledger (in migration-list order) and ids not yet applied (in order).
        - \`up()\` → applies every pending migration in order (exec sql, record id) and returns the ids it applied.
        - \`upTo(id)\` → like \`up()\` but stops after applying (or reaching) the given id; returns the ids it applied. Unknown ids apply nothing and return \`[]\`.
      `,
      difficulty: 3,
      starter: code`
        export function makeMigrator(db, migrations) {
          // your code here
        }
      `,
      solution: code`
        export function makeMigrator(db, migrations) {
          const appliedSet = () =>
            new Set(db.prepare('SELECT id FROM _migrations').all().map((r) => r.id));
          const record = () => db.prepare('INSERT INTO _migrations (id) VALUES (?)');

          function applyUntil(stopId) {
            if (stopId !== null && !migrations.some((m) => m.id === stopId)) return [];
            const applied = appliedSet();
            const insert = record();
            const done = [];
            for (const m of migrations) {
              if (!applied.has(m.id)) {
                db.exec(m.sql);
                insert.run(m.id);
                done.push(m.id);
              }
              if (stopId !== null && m.id === stopId) break;
            }
            return done;
          }

          return {
            status() {
              const applied = appliedSet();
              return {
                applied: migrations.filter((m) => applied.has(m.id)).map((m) => m.id),
                pending: migrations.filter((m) => !applied.has(m.id)).map((m) => m.id),
              };
            },
            up() {
              return applyUntil(null);
            },
            upTo(id) {
              return applyUntil(id);
            },
          };
        }
      `,
      tests: [
        {
          name: 'status reflects the ledger before and after up()',
          code:
            "assert.equal(typeof mod.makeMigrator, 'function', 'export makeMigrator');\n" +
            MIGRATIONS_SETUP +
            'const migrator = mod.makeMigrator(db, MIGS);\n' +
            'assert.deepStrictEqual(migrator.status(), {\n' +
            '  applied: [],\n' +
            "  pending: ['0001-create-todos', '0002-add-done', '0003-create-tags'],\n" +
            '});\n' +
            "assert.deepStrictEqual(migrator.up(), ['0001-create-todos', '0002-add-done', '0003-create-tags']);\n" +
            'assert.deepStrictEqual(migrator.status(), {\n' +
            "  applied: ['0001-create-todos', '0002-add-done', '0003-create-tags'],\n" +
            '  pending: [],\n' +
            '});',
        },
        {
          name: 'upTo stops at the given id',
          code:
            MIGRATIONS_SETUP +
            'const migrator = mod.makeMigrator(db, MIGS);\n' +
            "assert.deepStrictEqual(migrator.upTo('0002-add-done'), ['0001-create-todos', '0002-add-done']);\n" +
            "assert.deepStrictEqual(migrator.status().pending, ['0003-create-tags']);\n" +
            "db.prepare('INSERT INTO todos (title) VALUES (?)').run('ok');",
        },
        {
          name: 'up() after upTo applies only the remainder',
          code:
            MIGRATIONS_SETUP +
            'const migrator = mod.makeMigrator(db, MIGS);\n' +
            "migrator.upTo('0001-create-todos');\n" +
            "assert.deepStrictEqual(migrator.up(), ['0002-add-done', '0003-create-tags']);\n" +
            'assert.deepStrictEqual(migrator.up(), []);',
        },
        {
          name: 'upTo with an unknown id applies nothing',
          code:
            MIGRATIONS_SETUP +
            'const migrator = mod.makeMigrator(db, MIGS);\n' +
            "assert.deepStrictEqual(migrator.upTo('9999-nope'), []);\n" +
            'assert.deepStrictEqual(migrator.status().applied, []);',
        },
      ],
      hints: [
        'status() re-reads the ledger every call — the db is the source of truth, not a cached copy.',
        'up() and upTo() share one loop; up is upTo with no stopping id.',
        'Validate the stop id BEFORE applying anything — an unknown target must be a clean no-op.',
      ],
      explanation:
        'This is the CLI every migration tool exposes (`migrate status`, `migrate up`) built on last exercise\'s loop. Re-reading the ledger per call instead of caching is a deliberate choice: another process may have migrated between your calls, and the database — not your object\'s memory — is the truth. The unknown-id guard on upTo prevents the worst CLI typo outcome: "I meant 0002 but migrated everything".',
    }),
  ]
);

export default module_('data-layer', 'Data Layer', [
  repositoriesLesson,
  sqlLesson,
  transactionsLesson,
  migrationsLesson,
]);
