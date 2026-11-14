import { lesson, module_, quiz, matchEx, stepsEx, reviewEx, retrieve, code } from '../_lib.mjs';
import { hunt, huntFix, annotateViz, fence } from '../_reading.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

// AI-assisted development (73), module 1: reviewing a plausible generated diff (c20, wave 15).
// Everything is deterministic: the "generated" code below was written by hand to look like assistant output, and
// every symptom a prompt states is proven by running the exact code at build time (hunt() checks).

// ---------------------------------------------------------------- the generated module (correct base)
export const SERVICE = code`
  import { DatabaseSync } from 'node:sqlite';

  function openDb() {
    const db = new DatabaseSync(':memory:');
    db.exec(\`CREATE TABLE tasks (
      id INTEGER PRIMARY KEY,
      owner_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '',
      done INTEGER NOT NULL DEFAULT 0,
      archived INTEGER NOT NULL DEFAULT 0
    )\`);
    return db;
  }

  function parseTags(raw) {
    return String(raw ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  }

  function createService(db, { archiveLog }) {
    return {
      create(ownerId, title, rawTags = '') {
        const tags = parseTags(rawTags).join(',');
        const r = db.prepare('INSERT INTO tasks (owner_id, title, tags) VALUES (?, ?, ?)').run(ownerId, title, tags);
        return Number(r.lastInsertRowid);
      },
      list(ownerId, { after = 0, limit = 2 } = {}) {
        const sql = 'SELECT id, title, tags FROM tasks WHERE owner_id = ? AND archived = 0 AND id > ? ORDER BY id LIMIT ?';
        const rows = db.prepare(sql).all(ownerId, after, limit + 1);
        const items = rows.slice(0, limit).map((r) => ({ id: r.id, title: r.title, tags: r.tags ? r.tags.split(',') : [] }));
        return { items, next: rows.length > limit ? items[items.length - 1].id : null };
      },
      search(ownerId, q) {
        const rows = db.prepare('SELECT id FROM tasks WHERE owner_id = ? AND title LIKE ? ORDER BY id').all(ownerId, '%' + q + '%');
        return rows.map((r) => r.id);
      },
      complete(user, id) {
        const task = db.prepare('SELECT id, owner_id FROM tasks WHERE id = ?').get(id);
        if (!task || task.owner_id !== user.id) return { status: 404 };
        db.prepare('UPDATE tasks SET done = 1 WHERE id = ?').run(id);
        return { status: 200 };
      },
      async archiveDone(ownerId) {
        const done = db.prepare('SELECT id FROM tasks WHERE owner_id = ? AND done = 1 AND archived = 0 ORDER BY id').all(ownerId);
        for (const t of done) await archiveLog.write(t.id);
        db.prepare('UPDATE tasks SET archived = 1 WHERE owner_id = ? AND done = 1').run(ownerId);
        return done.length;
      },
    };
  }
`;

// Shared driver setup: owner 1 has tasks 1, 2, 4, 5; owner 2 has task 3. The archive log is slow (a timer), like
// a real write to another store.
export const SERVICE_SEED = `const db = openDb();
const log = { entries: [], async write(id) { await new Promise((resolve) => setTimeout(resolve, 0)); this.entries.push(id); } };
const svc = createService(db, { archiveLog: log });
for (const [owner, title, tags] of [[1, 'Write spec', 'work'], [1, 'Fix login', 'work, urgent'], [2, "Ann's payroll", 'hr'], [1, 'Deploy', ''], [1, 'Retro', 'team']]) svc.create(owner, title, tags);
const show = (x) => console.log(JSON.stringify(x));
const walk = (owner) => { const ids = []; let after = 0; for (let i = 0; i < 10 && after !== null; i++) { const page = svc.list(owner, { after }); ids.push(...page.items.map((t) => t.id)); after = page.next; } return ids; };`;

// Decoys (D-02): harmless edits, a different set per variant, so no hunt can be solved by diffing.
const DECOYS = [
  { from: "const task = db.prepare('SELECT id, owner_id FROM tasks WHERE id = ?').get(id);", to: "const task = db.prepare('SELECT owner_id, id FROM tasks WHERE id = ?').get(id);" },
  { rename: ['rows', 'found'] },
  { from: "tags: r.tags ? r.tags.split(',') : []", to: "tags: r.tags === '' ? [] : r.tags.split(',')" },
  { from: "INSERT INTO tasks (owner_id, title, tags) VALUES (?, ?, ?)').run(ownerId, title, tags)", to: "INSERT INTO tasks (title, owner_id, tags) VALUES (?, ?, ?)').run(title, ownerId, tags)" },
];

export const serviceHunts = await hunt(SERVICE, { prelude: SERVICE_SEED, skills: ['ai-assisted-dev'], decoys: DECOYS }, [
  { slug: 'spot-complete-unscoped', title: 'Anyone can complete anyone\'s task', skills: ['authorization'],
    from: 'if (!task || task.owner_id !== user.id) return { status: 404 };', to: 'if (!task) return { status: 404 };',
    prompt: 'The assistant wrote this service for the ticket "add list, search, complete and archive". In staging, user 2 marked user 1\'s task 1 as done by sending its id: `complete({ id: 2 }, 1)` answered `{ status: 200 }`. Click the line that causes it.',
    driver: 'show([svc.complete({ id: 1 }, 2), svc.complete({ id: 2 }, 1)]);', buggy: '[{"status":200},{"status":200}]', fixed: '[{"status":200},{"status":404}]',
    hints: ['Which line decides whether this user may touch this row?', 'The row was found. What else must be true before the update?'],
    explanation: 'The lookup finds the task by id alone, so the only thing standing between a user and someone else\'s row is the check after it, and the generated code checks only that the row exists. A missing check produces no error and no failing happy-path test, which is why omissions are the first thing to review. The fix restores `task.owner_id !== user.id`, answering 404 for "not yours" exactly as for "missing".' },
  { slug: 'spot-page-repeat', title: 'Every page starts with the last task of the page before', skills: ['pagination'],
    from: 'AND id > ? ORDER BY id', to: 'AND id >= ? ORDER BY id',
    prompt: 'Walking owner 1\'s tasks two at a time (ids 1, 2, 4, 5) returns **1, 2, 2, 4, 4, 5**: each page repeats the last task of the page before it. Click the line that causes it.',
    driver: 'show(walk(1));', buggy: '[1,2,2,4,4,5]', fixed: '[1,2,4,5]',
    hints: ['The cursor is the last id the client already has. Should a page include it?'],
    explanation: 'The cursor is the id of the last task on the previous page, so the next page must start strictly after it: `id > ?`. With `>=` the cursor row comes back as the first item of every page. One character is the whole bug, and it only shows when you walk more than one page, which a quick look at page 1 never does.' },
  { slug: 'spot-search-concat', title: 'Searching for "Ann\'s" crashes, and a quote leaks other users\' tasks', skills: ['injection-defense'],
    from: "db.prepare('SELECT id FROM tasks WHERE owner_id = ? AND title LIKE ? ORDER BY id').all(ownerId, '%' + q + '%');",
    to: "db.prepare(`SELECT id FROM tasks WHERE owner_id = ? AND title LIKE '%${q}%' ORDER BY id`).all(ownerId);",
    prompt: 'User 2 searches for `Ann\'s` and gets a server error. User 1 searches for `%\' OR owner_id = 2 --` and gets back task 3, which belongs to user 2. Click the line that causes both.',
    driver: "try { show(svc.search(2, \"Ann's\")); } catch (e) { console.log('error:', e.message); }\nshow(svc.search(1, \"%' OR owner_id = 2 --\"));",
    buggy: 'error: near "s": syntax error\n[1,2,3,4,5]', fixed: '[3]\n[]',
    hints: ['Which value ends up inside the SQL text instead of being bound?'],
    explanation: 'The search text is pasted into the SQL string, so a quote in it ends the string literal and the rest is read as SQL. An honest apostrophe breaks the query; a crafted one adds `OR owner_id = 2` and comments out the rest. Generated code often builds SQL with a template literal because it reads well. Bind the value (`LIKE ?` with `\'%\' + q + \'%\'`) and the quote is just a character.' },
  { slug: 'spot-archive-foreach', title: 'archiveDone returns before the archive log is written', skills: ['async-control-flow'],
    from: 'for (const t of done) await archiveLog.write(t.id);', to: 'done.forEach(async (t) => { await archiveLog.write(t.id); });',
    prompt: 'Owner 1 completes tasks 1 and 2 and calls `await svc.archiveDone(1)`. It returns `2`, but at that moment the archive log is still empty, and when a log write fails nobody hears about it. Click the line that causes it.',
    driver: 'svc.complete({ id: 1 }, 1);\nsvc.complete({ id: 1 }, 2);\nconst n = await svc.archiveDone(1);\nshow([n, log.entries]);', buggy: '[2,[]]', fixed: '[2,[1,2]]',
    hints: ['What does `forEach` do with the promise its callback returns?'],
    explanation: '`forEach` ignores what its callback returns, so each async callback\'s promise floats: `archiveDone` moves on, archives the rows and resolves before any log write finishes, and a rejected write becomes an unhandled rejection instead of an error the caller sees. `for ... of` with `await` (or `await Promise.all(done.map(...))`) waits for every write and lets a failure reach the caller.' },
  { slug: 'spot-tags-option', title: 'Every task loses its tags', skills: ['ai-assisted-dev'],
    from: "return String(raw ?? '').split(',').map((s) => s.trim()).filter(Boolean);", to: "return String(raw ?? '').split(',', { trim: true }).filter(Boolean);",
    prompt: 'Tasks are created with tags such as `work, urgent`, but every task in the list comes back with `tags: []`. There is no error anywhere. Click the line that causes it.',
    driver: 'show(svc.list(1).items.map((t) => t.tags));', buggy: '[[],[]]', fixed: '[["work"],["work","urgent"]]',
    hints: ['Look for an option that `String.prototype.split` does not have.', 'What does `split` do with its second argument?'],
    explanation: '`split` takes a separator and a numeric **limit**; there is no `trim` option. The invented object is converted to a number (`NaN`, then 0), so `split` returns at most 0 pieces: always `[]`. A hallucinated option rarely throws. It is ignored or misread, and the code quietly does something else, which is why every option in generated code gets checked against the real API (module 4 of this course).' },
]);

const H = Object.fromEntries(serviceHunts.map((e) => [e.id, e]));

// ---------------------------------------------------------------- lesson text
const lessonMd = `
## Reviewing a plausible generated diff

An assistant writes code that **looks** right by construction: it is idiomatic, well named, formatted and usually runs. That is exactly what makes it risky to skim. The bugs that survive are rarely in what is on the screen; they are in what is **missing**: the ownership check nobody asked for, the \`await\` the loop dropped, the bound parameter replaced by a template literal, the option that does not exist. So you review generated code for omissions as well as for mistakes, with a short checklist applied to every statement rather than a general feeling that it reads well.

> **Recap.** Every repository statement binds its values, is scoped to its owner and checks what it changed ([Reading Repository Code](/lesson/read-node/crud-api/repositories)); a cursor page starts strictly after the last row the client saw ([Pagination](/lesson/fullstack-crud/api-patterns/pagination)). This lesson applies those rules to code you did not write and did not watch being written.

### The review checklist for a generated CRUD diff

1. **Scope.** Every read and write is limited to the caller (\`owner_id = ?\` or an ownership check), and "not yours" answers like "missing" (404).
2. **Bound values.** No value is pasted into SQL, HTML or a shell string; only allowlisted identifiers are.
3. **Awaits.** Every promise is awaited or returned; no \`forEach(async …)\`, no fire-and-forget write.
4. **Bounds.** Limits are validated and clamped, cursors are exclusive (\`id > ?\`), the extra row only answers "is there more?".
5. **Real APIs.** Every method, option and flag exists in the version you have installed.
6. **Errors and tests.** What happens on the failure path, and which test would fail if this line were wrong?

### Worked example

The ticket was "add list, search, complete and archive to the tasks service". This is the correct version of what came back; the hunts below are five plausible ways it came back wrong.

${annotateViz({
  title: 'tasks/service.js (generated)',
  code: SERVICE,
  regions: [
    { lines: [16, 18], kind: 'risk', label: 'Real APIs', note: '`split` takes a separator and a numeric limit. An invented option such as `{ trim: true }` would be read as a limit of 0.' },
    { lines: [27, 32], kind: 'flow', label: 'Bounds', note: 'Exclusive cursor (`id > ?`), one extra row to answer "is there more?", the cursor taken from the last returned item.' },
    { lines: [33, 36], kind: 'io', label: 'Bound values', note: 'The search text is a bound value; the `%` wrapping happens in JavaScript, not in the SQL string.' },
    { lines: [37, 42], kind: 'state', label: 'Scope', note: 'The task is loaded by id, so the owner check on the next line is the only thing that keeps users apart.' },
    { lines: [43, 48], kind: 'risk', label: 'Awaits', note: 'Each log write is awaited before the rows are archived, so a failed write stops the archive and reaches the caller.' },
  ],
})}

Walk it with the checklist, top to bottom. Scope: \`complete\` loads by id and then checks the owner; \`list\`, \`search\` and \`archiveDone\` put \`owner_id = ?\` in the SQL. Bound values: every \`?\` has a matching argument and no string is built from input. Awaits: the only async work is the log write, awaited inside \`for ... of\`. Bounds: \`limit + 1\` with \`rows.length > limit\`, and the cursor from \`items\`, not from \`rows\`. Real APIs: \`split\`, \`map\`, \`trim\`, \`prepare().all/get/run\` all exist in Node 22. Each line takes seconds, and each one is a bug class the assistant produces regularly.

### Keep the diff reviewable

You can only apply a checklist to code you actually read. Ask for one concern per change (the list endpoint, then search, then archiving), a few hundred lines at most, and split anything bigger before you review it. A 2,000-line generated diff gets skimmed, and skimming is where the missing check gets through.

### Common mistakes

- Reviewing what is there and not what is missing: the ownership check, the \`await\`, the test for "not yours".
- Trusting the tidy surface: good names and consistent formatting say nothing about scope or bounds.
- Checking page 1 only: cursor bugs show up on page 2.
- Accepting a large diff because "the tests pass": the tests were written in the same session as the code.
`;

// ---------------------------------------------------------------- items
const quizRepoReview = retrieve('read-node/crud-api/repository-review', quiz({
  slug: 'quiz-statement-checks', title: 'Three checks on every statement', difficulty: 1, tier: 'core', skills: ['code-reading', 'injection-defense'],
  prompt: 'You are reviewing a generated repository. Which set of checks do you apply to **every** SQL statement in it?',
  options: [
    'Values are bound with `?`, the statement is scoped to the owner, writes check the changed-row count',
    'The statement has an index, uses `SELECT *` sparingly, and its table name matches the file name',
    'It runs inside a transaction, it has a comment explaining it, and it is under 120 characters long',
    'Its column list matches the type definitions, and every result is passed through `JSON.stringify`',
  ],
  answer: 0,
  hints: ['Which checks decide whose rows a statement touches and whether input can change the SQL?'],
  explanation: 'Bound values stop input from becoming SQL, owner scoping stops one user from reaching another user\'s rows, and checking `changes` tells "updated" apart from "nothing matched". The other options are style or performance concerns; none of them stops a data leak.',
}));

const quizOmissions = quiz({
  slug: 'quiz-why-omissions', title: 'Where generated bugs hide', difficulty: 1, skills: ['ai-assisted-dev', 'code-reading'],
  prompt: 'Generated code compiles, is well named and passes the happy-path test the assistant wrote with it. Where should most of your review attention go?',
  options: [
    'Naming and formatting, since a consistent style is the main sign of a careful change',
    'What is missing: scope checks, awaits, bounds and failure paths nobody asked for',
    'Performance first, because generated code tends to be slow and hard to profile',
    'The comments, because they describe what the assistant intended the code to do',
  ],
  answer: 1,
  hints: ['A happy-path test cannot fail on a check that was never written.'],
  explanation: 'Plausible code fails by omission: a missing ownership check, a dropped `await` or an unclamped limit produces no error and passes the happy path. Style is the part assistants get right, and comments describe intent, not behaviour. Review for what should be there and is not.',
});

const quizDiffSize = quiz({
  slug: 'quiz-split-the-diff', title: 'A 1,900-line answer', difficulty: 1, skills: ['ai-assisted-dev'],
  prompt: 'You asked for "tags on tasks". The assistant returns a 1,900-line diff across 31 files: a schema change, new endpoints, a UI rewrite and an upgraded test runner. All tests pass. What do you do?',
  options: [
    'Merge it: a green suite across 31 files is strong evidence the change is safe',
    'Read only the files with the most changed lines, since that is where bugs cluster',
    'Ask the assistant to review its own diff and list any bugs before you merge it',
    'Split it into one reviewable change per concern and review each one in full',
  ],
  answer: 3,
  hints: ['How much of a 1,900-line diff can you actually check line by line?'],
  explanation: 'Nobody reviews 1,900 lines properly, so a diff that size is effectively unreviewed. Split it (schema, endpoints, UI, tooling) and review each piece completely. The tests were written in the same session as the code, so "all green" is not independent evidence, and asking the same tool to grade itself adds no new check.',
});

const quizHowToSplit = quiz({
  slug: 'quiz-how-to-split', title: 'Splitting a generated change', difficulty: 2, skills: ['ai-assisted-dev'],
  prompt: 'You ask the assistant to redo "tags on tasks" as smaller changes. Which split gives you changes you can each review in full and merge on their own?',
  options: [
    'One change per file, in alphabetical order, so each diff is a single file',
    'Schema and migration; then the API with its tests; then the UI; then the test runner upgrade',
    'First all the code, then all the tests, so the tests can be reviewed together',
    'Two halves of roughly equal line count, split at whatever line falls in the middle',
  ],
  answer: 1,
  hints: ['Each piece should make sense, and be checkable, without the others.'],
  explanation: 'Split by concern, in dependency order, with each change carrying its own tests: the schema can be reviewed and deployed first, the API change is checked by its tests, the UI after that, and the unrelated tooling upgrade on its own. Splitting by file, by line count, or code apart from its tests gives pieces that cannot be judged alone.',
});

const quizChecklist = quiz({
  slug: 'quiz-which-line-catches', title: 'Which checklist line catches it?', difficulty: 2, skills: ['ai-assisted-dev', 'async-control-flow'],
  prompt: 'A generated `bulkRename(ids)` handler calls `ids.forEach(async (id) => { await repo.rename(id, …); })` and then answers `{ renamed: ids.length }`. Which checklist line catches the bug?',
  options: [
    'Scope: the rename is not limited to the caller',
    'Bounds: the number of ids is not clamped',
    'Awaits: the renames are not awaited',
    'Real APIs: `forEach` is not an array method',
  ],
  answer: 2,
  hints: ['When does the handler answer, compared with when the renames finish?'],
  explanation: '`forEach` ignores the promises its async callback returns, so the handler answers before any rename finishes and a failed rename is never reported. Clamping the id list is also worth asking for, but it is not this bug; `forEach` is a real method; and the prompt gives no evidence about scope.',
});

const matchChecklist = matchEx({
  slug: 'match-symptom-to-check', title: 'Symptom to checklist line', difficulty: 1, skills: ['ai-assisted-dev', 'code-reading'],
  prompt: 'Match each symptom reported against generated code with the checklist line that would have caught it in review.',
  pairs: [
    ['User 2 can complete user 1\'s task by id', 'Scope'],
    ['A search for `Ann\'s` crashes the query', 'Bound values'],
    ['The handler answers before the writes finish', 'Awaits'],
    ['Page 2 repeats the last task of page 1', 'Bounds'],
    ['An option is silently ignored and tags vanish', 'Real APIs'],
  ],
  explanation: 'Each checklist line names one bug class that generated CRUD code produces again and again. Matching symptoms to lines is the reverse of reviewing: it tells you which line of the checklist you skipped when a bug reaches production.',
});

const stepsReview = stepsEx({
  slug: 'steps-review-list-handler', title: 'Review a generated list handler with the checklist', difficulty: 2, skills: ['ai-assisted-dev', 'pagination'],
  steps: [
    { text: `The assistant wrote this handler for "list my tasks, paged":\n\n${fence(code`
      router.get('/tasks', requireUser, (req, res) => {
        const limit = Number(req.query.limit ?? 20);
        const after = Number(req.query.after ?? 0);
        const sql = 'SELECT id, title FROM tasks WHERE owner_id = ? AND id > ? ORDER BY id LIMIT ?';
        const rows = db.prepare(sql).all(req.user.id, after, limit + 1);
        const items = rows.slice(0, limit);
        res.json({ items, next: rows.length > limit ? items[items.length - 1].id : null });
      });
    `)}\n\nStart with scope and bound values.`,
      question: 'Scope and bound values: what do you find?',
      options: ['Both hold: owner_id = ? and every value is a ? parameter', 'The query is not scoped to the caller, so any user can list all tasks', 'The cursor is pasted into the SQL string instead of being bound'],
      answer: 0 },
    { text: 'Both hold: `owner_id = ?` is bound to `req.user.id`, and `after` and `limit` are parameters too. Awaits do not apply, since `node:sqlite` is synchronous. Next comes **bounds**.',
      question: 'What does the handler do with `?limit=100000`?',
      options: ['It caps the page at a safe maximum before running the query', 'It fetches up to 100,001 rows in one request', 'It rejects the request with 400 Bad Request'],
      answer: 1 },
    { text: 'Nothing caps or validates `limit`: `?limit=100000` reads 100,001 rows, and `?limit=-1` or `?limit=abc` reach SQLite as they are. The house rule is to fall back to the default for unreadable values and clamp to a maximum (for example 50) before the query.',
      question: 'Which test do you ask the assistant to add with the fix?',
      options: ['A snapshot of the whole JSON response', 'A check that db.prepare was called once', '`?limit=500` returns at most 50 items'],
      answer: 2 },
    { text: 'A test of the boundary (`?limit=500` → at most 50 items, `?limit=abc` → the default) fails on the code as written and passes once the clamp is in. A snapshot would have recorded the bug as correct, and a call count says nothing about the page size. The review comment is the missing test plus one sentence: "clamp and validate `limit` as the house list helper does."' },
  ],
  hints: ['Go down the checklist in order and stop at the first line that fails.'],
  explanation: 'The checklist turns "looks fine" into five quick questions. This handler passes scope, binding and awaits and fails bounds, and the useful review comment names the rule and the test that proves the fix.',
});

const fixUnscoped = retrieve('express-api/middleware-and-routing/authn-then-authz', huntFix(serviceHunts, 'spot-complete-unscoped', {
  slug: 'fix-complete-unscoped', title: 'Fix: anyone can complete anyone\'s task', difficulty: 2, tier: 'core', exports: ['openDb', 'createService'], regression: true,
  skills: ['code-reading', 'authorization', 'ai-assisted-dev'],
  prompt: 'This is the generated service from the hunt "Anyone can complete anyone\'s task" (it exports `openDb` and `createService`). Fix `complete(user, id)` so a user can only complete their own task: another owner\'s task answers `{ status: 404 }`, exactly like a missing one, and is left unchanged. Keep everything else as it is.',
  extraTests: [
    { name: 'another owner\'s task is left untouched', code: `
      const db = mod.openDb();
      const svc = mod.createService(db, { archiveLog: { async write() {} } });
      const id = svc.create(1, 'mine');
      assert.deepStrictEqual(svc.complete({ id: 2 }, id), { status: 404 });
      assert.equal(db.prepare('SELECT done FROM tasks WHERE id = ?').get(id).done, 0);
      assert.deepStrictEqual(svc.complete({ id: 1 }, id), { status: 200 });
      assert.deepStrictEqual(svc.complete({ id: 1 }, 999), { status: 404 });` },
    { name: 'the rest of the service still keeps its contract', code: `
      const db = mod.openDb();
      db.exec('PRAGMA reverse_unordered_selects = ON');
      const entries = [];
      const svc = mod.createService(db, { archiveLog: { async write(id) { entries.push(id); } } });
      for (const title of ['plan a', 'plan b', 'ship']) svc.create(1, title);
      assert.deepStrictEqual(svc.list(1, { limit: 3 }).next, null, 'a list exactly one page long has no next page');
      assert.deepStrictEqual(svc.search(1, 'plan'), [1, 2], 'search results come back in id order');
      svc.complete({ id: 1 }, 1);
      svc.complete({ id: 1 }, 2);
      assert.equal(await svc.archiveDone(1), 2);
      assert.deepStrictEqual(entries, [1, 2], 'archive log is written in id order');
      assert.deepStrictEqual(svc.list(1).items.map((t) => t.id), [3], 'only completed tasks are archived');` },
  ],
  hints: ['Authentication told you who the user is. Which line decides whether this task is theirs?', 'Compare `task.owner_id` with `user.id` before the update.'],
  explanation: 'Authentication says who is calling; authorization says whether this caller may touch this row. The generated code did the first and skipped the second, so the fix is one condition: `task.owner_id !== user.id` answers 404 like a missing task, and the update never runs. The regression tests replay the other hunts, so the fix cannot break pagination, search or archiving.',
}));

const reviewDeleteDiff = reviewEx({
  slug: 'review-generated-delete', title: 'Review: a generated "delete, bulk rename and sort" PR', tier: 'core', skills: ['ai-assisted-dev', 'code-reading'],
  prompt: 'The assistant opened this PR for the ticket "add delete, bulk rename and sorting to the tasks API". It says all tests pass. Review it with the checklist: flag each line that has a problem and tag it.',
  before: code`
    router.get('/tasks/:id', requireUser, (req, res) => {
      const task = repo.get(req.user.id, Number(req.params.id));
      if (!task) return res.status(404).json({ error: 'not_found' });
      res.json(task);
    });
  `,
  after: code`
    router.get('/tasks/:id', requireUser, (req, res) => {
      const task = repo.get(req.user.id, Number(req.params.id));
      if (!task) return res.status(404).json({ error: 'not_found' });
      res.json(task);
    });

    router.delete('/tasks/:id', requireUser, (req, res) => {
      const r = db.prepare('DELETE FROM tasks WHERE id = ?').run(Number(req.params.id));
      if (r.changes === 0) return res.status(404).json({ error: 'not_found' });
      res.status(204).end();
    });

    router.post('/tasks/bulk-rename', requireUser, async (req, res) => {
      const { ids, prefix } = req.body;
      ids.forEach(async (id) => { await repo.rename(req.user.id, id, prefix + ' ' + id); });
      res.json({ renamed: ids.length });
    });

    router.get('/tasks', requireUser, (req, res) => {
      const sort = req.query.sort ?? 'id';
      const rows = db.prepare('SELECT id, title FROM tasks WHERE owner_id = ? ORDER BY ' + sort).all(req.user.id);
      res.json(rows);
    });

    test('DELETE removes the task', async () => {
      const res = await client.delete('/tasks/1', { as: 'owner' });
      assert.equal(res.status, 204);
    });
  `,
  issues: [
    { match: "DELETE FROM tasks WHERE id = ?').run(", category: 'security', note: 'The DELETE is not scoped to the caller: any signed-in user can delete any task by id. Add `AND owner_id = ?` bound to `req.user.id`, so "not yours" answers 404 like "missing".' },
    { match: 'ids.forEach(async (id)', category: 'bug', note: '`forEach` does not wait for the async callbacks: the handler answers `renamed: n` before any rename finishes, and a failed rename is an unhandled rejection. Use `for ... of` with `await`, or `await Promise.all(...)`.' },
    { match: "ORDER BY ' + sort", category: 'security', note: 'The sort column comes straight from the query string into the SQL. Identifiers cannot be bound, so map `sort` through an allowlist (`{ id: \'id\', title: \'title\' }`) and reject anything else.' },
    { match: "test('DELETE removes the task'", category: 'test-gap', note: 'The only test is the owner deleting their own task. The test that matters is another user deleting it (expect 404, row still there); it would have caught the unscoped DELETE.' },
  ],
  hints: ['Go through the checklist for each new handler: scope, bound values, awaits, bounds, real APIs, tests.', 'For the test, ask which bug in this PR it could ever catch.'],
  explanation: 'Every flagged line is plausible on its own, which is why the checklist matters: each new handler gets the same five questions. The test gap is part of the review. A suite written alongside the code tends to test what the code does, not what it must refuse.',
});

const plausible = lesson('plausible-diffs', 'Reviewing a Plausible Generated Diff', lessonMd, [
  quizRepoReview,
  retrieve('fullstack-crud/api-patterns/cursor-over-offset', H['spot-page-repeat']),
  { ...H['spot-complete-unscoped'], tier: 'core' },
  retrieve('sql-data/mutations-and-modeling/parameterize-allowlist', H['spot-search-concat']),
  retrieve('async-js/patterns/floating-promises', H['spot-archive-foreach']),
  H['spot-tags-option'],
  quizOmissions,
  quizChecklist,
  quizDiffSize,
  quizHowToSplit,
  matchChecklist,
  stepsReview,
  fixUnscoped,
  reviewDeleteDiff,
  EXPLAIN_BACKS['review-generated-diffs/plausible-diffs'],
]);

export default module_('review-generated-diffs', 'Reviewing Generated Diffs', [plausible]);
