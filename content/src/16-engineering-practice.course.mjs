import { lesson, module_, codeEx, writtenEx, code } from './_lib.mjs';
import { ref, rubric, database, testAuthoring } from './16-engineering-practice/_shared.mjs';
import * as moreDebugging from './16-engineering-practice/debugging.mjs';
import * as moreTesting from './16-engineering-practice/testing.mjs';
import * as moreMigrations from './16-engineering-practice/migrations.mjs';
import * as moreReviews from './16-engineering-practice/reviews.mjs';
import * as moreIncidents from './16-engineering-practice/incidents.mjs';
import * as moreProjects from './16-engineering-practice/projects.mjs';
import systemsView from './16-engineering-practice/systems-view.mjs';
import codeDesign from './16-engineering-practice/code-design.mjs';
import { withCore } from './16-engineering-practice/core.mjs';
import { withReinforce } from './16-engineering-practice/reinforce.mjs';
import delivery from './16-engineering-practice/delivery.mjs';
import practiceLab from './16-engineering-practice/practice-lab.mjs';

const debugging = lesson('debugging', 'Debugging tickets: preserve the contract', `
## Reproduce, explain, then repair

> **Pairs with:** Building APIs (Express Patterns), course 10. Take this lesson after you have written handlers, validation, and error contracts there.

A bug report rarely names the broken expression. It describes a user action and an unexpected result. First turn that story into a small reproduction: record the initial data, the request, the observed result, and the result the contract requires. Then identify the smallest change that explains both the failure and the cases that already work. A passing happy path is not enough evidence for closing the ticket.

For example, a task editor submits { done: false } to reopen an issue. The handler uses this update:

~~~js
const next = { ...task, done: patch.done || task.done };
~~~

Read it from left to right. The spread copies the original task. The logical OR then treats false as missing and keeps the old value. The user supplied a valid value, but the handler confused presence with truthiness. Check whether the field was supplied, validate its type, and preserve its actual value. Testing only completion, where done is true, cannot reveal this failure.

The tickets below also protect immutable inputs and tenant boundaries. These are parts of the contract, not optional refactoring preferences. An authorization failure must leave data unchanged. Common mistakes include trusting ownership from the body, treating zero as absent, and repairing one branch while silently changing unrelated fields. Explain your suspected cause before running; use the results to revise that explanation.

${moreDebugging.scenarios}
`, [
  moreDebugging.warmup,
  codeEx({
    slug: 'reopen-task', title: 'Ticket: reopening a task silently fails', format: 'debugging', skills: ['crud-validation', 'data-integrity'],
    prompt: code`
      Ticket #184: a completed task stays completed after PATCH { done: false }. A second report says callers can overwrite id.
      Repair exported applyPatch(task, patch). Return a NEW task; leave both inputs untouched.
      Only title and done may change; ignore unknown fields, including id and ownerId.
      A supplied title must be a string that is nonblank after trimming; save the trimmed value.
      A supplied done must be boolean (false is valid). Invalid supplied fields throw Error.
      Missing fields preserve their old values. All valid fields must be applied together.
    `,
    starter: code`
      export function applyPatch(task, patch) {
        return { ...task, ...patch, done: patch.done || task.done };
      }
    `,
    solution: code`
      export function applyPatch(task, patch) {
        const next = { ...task };
        if (Object.hasOwn(patch, 'title')) {
          if (typeof patch.title !== 'string' || !patch.title.trim()) throw new Error('invalid title');
          next.title = patch.title.trim();
        }
        if (Object.hasOwn(patch, 'done')) {
          if (typeof patch.done !== 'boolean') throw new Error('invalid done');
          next.done = patch.done;
        }
        return next;
      }
    `,
    tests: [
      { name: 'reopening preserves protected fields and inputs', input: {"task":{"id":4,"ownerId":7,"title":"Before","done":true},"patch":{"done":false,"id":99,"ownerId":99}}, code: `assert.equal(typeof mod.applyPatch, 'function', 'export applyPatch'); const task = { id: 4, ownerId: 7, title: 'Before', done: true }; const patch = { done: false, id: 99, ownerId: 99 }; const before = structuredClone([task, patch]); const result = mod.applyPatch(task, patch); assert.deepStrictEqual(result, { id: 4, ownerId: 7, title: 'Before', done: false }); assert.notStrictEqual(result, task); assert.deepStrictEqual([task, patch], before);` },
      { name: 'trim titles, preserve missing fields, combine updates', input: {"task":{"id":1,"title":"Old","done":true},"patches":[{},{"title":" New ","done":false}]}, code: `const task = { id: 1, title: 'Old', done: true }; assert.deepStrictEqual(mod.applyPatch(task, {}), task); assert.deepStrictEqual(mod.applyPatch(task, { title: ' New ', done: false }), { id: 1, title: 'New', done: false });` },
      { name: 'invalid supplied values fail without mutation', input: {"task":{"title":"Safe","done":true},"patchDescriptions":["title: empty string","title: whitespace","title: 5","title: null","done: 0","done: string false","done: undefined"]}, code: `for (const patch of [{title:''}, {title:'   '}, {title:5}, {title:null}, {done:0}, {done:'false'}, {done:undefined}]) { const task = {title:'Safe', done:true}; assert.throws(() => mod.applyPatch(task, patch), Error); assert.deepStrictEqual(task, {title:'Safe', done:true}); }` },
    ],
    hints: ['Separate field presence from field truthiness.', 'Build an allowlisted new object; validate a supplied boolean with typeof.'],
    explanation: 'Presence checks preserve false while an allowlist protects identity fields. Constructing a new object prevents a failed or successful patch from mutating the caller’s cached value. The negative tests cover the request contract, not just the reported symptom.',
  }),
  codeEx({
    slug: 'zero-stock', title: 'Ticket: zero stock is ignored by the inventory editor', format: 'debugging', skills: ['crud-validation', 'data-integrity'], reviewOf: ref('debugging', 'reopen-task'),
    prompt: code`
      Ticket #207: entering stock=0 leaves the old stock in place. Empty labels are also reaching the catalog.
      Repair updateInventory(item, patch). Return a NEW object, never mutate either input.
      Only label and stock are writable; ignore every other key, including sku.
      If supplied, label must be a nonblank string and is trimmed. stock must be a nonnegative safe integer; zero is valid.
      Invalid supplied values throw Error. Missing fields retain their previous values. A patch may contain both fields.
    `,
    starter: code`
      export function updateInventory(item, patch) {
        Object.assign(item, patch);
        return { ...item, stock: patch.stock || item.stock };
      }
    `,
    solution: code`
      export function updateInventory(item, patch) {
        const next = { ...item };
        if (Object.hasOwn(patch, 'label')) {
          if (typeof patch.label !== 'string' || !patch.label.trim()) throw new Error('invalid label');
          next.label = patch.label.trim();
        }
        if (Object.hasOwn(patch, 'stock')) {
          if (!Number.isSafeInteger(patch.stock) || patch.stock < 0) throw new Error('invalid stock');
          next.stock = patch.stock;
        }
        return next;
      }
    `,
    tests: [
      { name: 'zero is valid; sku is protected; both inputs survive', input: {"item":{"sku":"A","label":"Pen","stock":7},"patch":{"sku":"B","stock":0,"label":" New pen "}}, code: `assert.equal(typeof mod.updateInventory, 'function', 'export updateInventory'); const item = {sku:'A', label:'Pen', stock:7}; const patch = {sku:'B', stock:0, label:' New pen '}; const before = structuredClone([item,patch]); const result=mod.updateInventory(item,patch); assert.deepStrictEqual(result,{sku:'A',label:'New pen',stock:0}); assert.notStrictEqual(result,item); assert.deepStrictEqual([item,patch],before);` },
      { name: 'invalid stock and blank labels fail', input: {"item":{"sku":"A","label":"Pen","stock":7},"patchDescriptions":["stock: -1","stock: 1.5","stock: string 0","stock: NaN","stock: Infinity","stock: MAX_SAFE_INTEGER + 1","stock: undefined","label: whitespace","label: null"]}, code: `for (const patch of [{stock:-1}, {stock:1.5}, {stock:'0'}, {stock:NaN}, {stock:Infinity}, {stock:Number.MAX_SAFE_INTEGER+1}, {stock:undefined}, {label:' '}, {label:null}]) {const item={sku:'A',label:'Pen',stock:7}; assert.throws(()=>mod.updateInventory(item,patch), Error); assert.equal(item.stock,7); assert.equal(item.label,'Pen');}` },
      { name: 'omitted fields and ordinary updates work', input: {"item":{"sku":"Z","label":"Book","stock":5},"patches":[{},{"stock":12},{"label":" Journal "}]}, code: `const item={sku:'Z',label:'Book',stock:5}; assert.deepStrictEqual(mod.updateInventory(item,{}),item); assert.deepStrictEqual(mod.updateInventory(item,{stock:12}),{sku:'Z',label:'Book',stock:12}); assert.deepStrictEqual(mod.updateInventory(item,{label:' Journal '}),{sku:'Z',label:'Journal',stock:5});` },
    ],
    hints: ['Mutation and truthiness are separate defects; fix both.', 'Number.isSafeInteger rejects strings, fractions, NaN, infinity, and unsafe integers.'],
    explanation: 'The alternate ticket tests the same presence and integrity skills in a numeric domain. A valid zero is data, and a stock quantity is stricter than any JavaScript number. Reproductions that also assert unchanged inputs catch regressions hidden by output-only checks.',
  }),
  ...moreDebugging.exercises,
]);

const testing = lesson('testing', 'Write tests that detect meaningful defects', `
## The tests are the deliverable

> **Pairs with:** Building APIs (Express Patterns), course 10. Take this lesson once you can write handlers and want to prove they behave.

An assertion is useful when a plausible defect makes it fail. Code coverage alone tells you which lines ran, not whether an incorrect outcome would be noticed. In these exercises you write a test suite and hand it a candidate implementation. The grader checks that your suite accepts correct implementations and rejects deliberately defective ones. This gives immediate feedback about the strength of your examples.

For example, imagine a function that clamps a page size between one and one hundred. An assertion for input twenty accepts both the real function and a broken identity function:

~~~js
assert.equal(clamp(20), 20);
assert.equal(clamp(0), 1);
assert.equal(clamp(101), 100);
~~~

The first line protects ordinary behavior. The second separates the lower boundary from the identity implementation. The third protects the independent upper boundary. These tests describe a public contract and remain valid after a refactor. A check of the function's name, source text, or choice of loop would instead test an implementation accident.

Use small fixtures whose differences matter. Include empty collections, a boundary value, more than one valid match, and values that should be excluded. Save input snapshots before calling code when immutability is required. Common mistakes are catching your own assertion failures, asserting only array length, and writing a suite that always throws. The latter rejects bugs but rejects working software too, which is why both positive and negative candidates are necessary.

${moreTesting.scenarios}
`, [
  moreTesting.warmup,
  testAuthoring({
    slug: 'test-pagination', title: 'Write the pagination contract tests',
    prompt: 'Candidate signature: paginate(rows, page, limit). page and limit are positive integers supplied by trusted validation. Return rows for that 1-based page in original order, or [] beyond the end. Return a new array and never mutate rows. Elements themselves may be shared. Write tests that distinguish the correct behavior from zero-based paging, lost last items, and input mutation.',
    solution: code`
      import assert from 'node:assert/strict';
      export function verify(candidate) {
        const rows = ['d','a','c','b','e'];
        const before = [...rows];
        const first = candidate(rows, 1, 2);
        assert.deepStrictEqual(first, ['d','a']);
        assert.notStrictEqual(first, rows);
        assert.deepStrictEqual(rows, before);
        assert.deepStrictEqual(candidate(rows, 2, 2), ['c','b']);
        assert.deepStrictEqual(candidate(rows, 3, 2), ['e']);
        assert.deepStrictEqual(candidate(rows, 4, 2), []);
        assert.deepStrictEqual(candidate([], 1, 2), []);
        assert.deepStrictEqual(candidate(rows, 1, 10), before);
        assert.deepStrictEqual(rows, before);
      }
    `,
    candidates: [
      ['accepts correct slice-based paging', '(rows,page,limit)=>rows.slice((page-1)*limit,page*limit)', true],
      ['accepts a correct filter-based implementation', '(rows,page,limit)=>rows.filter((_,i)=>i>=(page-1)*limit && i<page*limit)', true],
      ['detects the zero-based offset defect', '(rows,page,limit)=>rows.slice(page*limit,(page+1)*limit)', false],
      ['detects an exclusive-end off-by-one defect', '(rows,page,limit)=>rows.slice((page-1)*limit,page*limit-1)', false],
      ['detects destructive paging', '(rows,page,limit)=>rows.splice((page-1)*limit,limit)', false],
      ['detects a lost partial final page', '(rows,page,limit)=>page*limit>rows.length?[]:rows.slice((page-1)*limit,page*limit)', false],
    ],
  }),
  testAuthoring({
    slug: 'test-tenant-list', title: 'Write tenant-scoped list regression tests', reviewOf: ref('testing', 'test-pagination'),
    prompt: 'Candidate signature: visible(rows, orgId). Each row has id, orgId, and optional deletedAt. Return all rows whose orgId strictly equals the requested orgId AND whose deletedAt is null or undefined. Preserve input order and never mutate rows. A deletion timestamp of 0 still means deleted. Unknown organizations return []. Write assertions for isolation, deleted records, order, and multiple matches.',
    solution: code`
      import assert from 'node:assert/strict';
      export function verify(candidate) {
        const rows = [
          {id:3,orgId:'a',deletedAt:null},
          {id:2,orgId:'b',deletedAt:null},
          {id:4,orgId:'a',deletedAt:0},
          {id:1,orgId:'a'},
          {id:5,orgId:'a',deletedAt:100},
        ];
        const before = structuredClone(rows);
        assert.deepStrictEqual(candidate(rows,'a'), [before[0],before[3]]);
        assert.deepStrictEqual(rows,before);
        assert.deepStrictEqual(candidate(rows,'b'), [before[1]]);
        assert.deepStrictEqual(candidate(rows,'missing'), []);
        assert.deepStrictEqual(candidate([],'a'), []);
        assert.deepStrictEqual(rows,before);
      }
    `,
    candidates: [
      ['accepts correct filtering', '(rows,orgId)=>rows.filter(r=>r.orgId===orgId && r.deletedAt==null)', true],
      ['accepts correct iteration', "(rows,orgId)=>{const out=[];for(const r of rows)if(r.orgId===orgId && (r.deletedAt===null || r.deletedAt===undefined))out.push(r);return out;}", true],
      ['detects records leaking across organizations', '(rows,orgId)=>rows.filter(r=>r.deletedAt==null)', false],
      ['detects falsy deletion timestamps treated as active', '(rows,orgId)=>rows.filter(r=>r.orgId===orgId && !r.deletedAt)', false],
      ['detects returning only the first visible record', '(rows,orgId)=>rows.filter(r=>r.orgId===orgId && r.deletedAt==null).slice(0,1)', false],
      ['detects sorting and mutating the input', '(rows,orgId)=>rows.sort((a,b)=>a.id-b.id).filter(r=>r.orgId===orgId && r.deletedAt==null)', false],
    ],
  }),
  ...moreTesting.exercises,
]);

const migrations = lesson('migrations', 'Migrations: failures must leave a recoverable database', `
## Data and migration history form one outcome

> **Pairs with:** SQL & Data Modeling (course 11) and the data layer of Full-Stack CRUD Patterns (course 15). Every migration here runs against real in-memory SQLite.

A migration runner changes two things: the application's schema or rows, and the ledger describing which changes have completed. If those writes are not atomic, a crash can leave the database changed but the ledger unchanged. The next startup then tries to repeat a migration that partially happened. A happy-path rerun test will not reveal this failure; an injected failure after the first statement will.

Consider a SQLite migration that creates a table and then inserts seed data:

~~~js
db.exec('BEGIN');
try {
  db.exec(migration.sql);
  record.run(migration.id);
  db.exec('COMMIT');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
}
~~~

The first line establishes the transaction boundary. The SQL and ledger insertion are both inside it. Commit makes them visible together. If either operation fails, rollback restores the earlier state before the error reaches the caller. This example relies on SQLite's transactional DDL; do not assume every database supports every schema operation inside a transaction.

The second exercise adds a backfill with a precondition. Existing ambiguous data must be identified before enforcing a uniqueness constraint. Do not silently delete records to make the migration pass. Preserve the data, report the conflict, and let a deliberate cleanup process resolve it. Common mistakes include recording a migration before its SQL, swallowing the original exception, and leaving an open transaction that breaks the next request on the same connection.

${moreMigrations.scenarios}
`, [
  moreMigrations.warmup,
  codeEx({
    slug: 'atomic-runner', title: 'Apply a migration and its ledger atomically', format: 'schema-migration', skills: ['data-integrity', 'schema-migrations'],
    prompt: 'Export migrate(db, migration), where migration is { id, sql } and the existing table is _migrations(id TEXT PRIMARY KEY). If id is already recorded, return false without executing SQL. Otherwise execute migration.sql and insert its id in ONE SQLite transaction; commit and return true. On any SQL/ledger error roll back and rethrow. The database has no open transaction when called. Do not close db. A failed migration must leave neither partial schema/data changes nor a ledger entry.',
    starter: code`
      export function migrate(db, migration) {
        db.exec(migration.sql);
        db.prepare('INSERT INTO _migrations (id) VALUES (?)').run(migration.id);
        return true;
      }
    `,
    solution: code`
      export function migrate(db, migration) {
        if (db.prepare('SELECT id FROM _migrations WHERE id = ?').get(migration.id)) return false;
        db.exec('BEGIN');
        try {
          db.exec(migration.sql);
          db.prepare('INSERT INTO _migrations (id) VALUES (?)').run(migration.id);
          db.exec('COMMIT');
          return true;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      }
    `,
    tests: [
      { name: 'apply once and preserve the ledger', input: {"initialSchema":"_migrations(id TEXT PRIMARY KEY)","migration":{"id":"001","sql":"CREATE TABLE notes(id INTEGER PRIMARY KEY, title TEXT);"},"calls":"Run the same migration twice."}, code: `${database} assert.equal(typeof mod.migrate,'function','export migrate'); db.exec('CREATE TABLE _migrations(id TEXT PRIMARY KEY)'); const m={id:'001',sql:'CREATE TABLE notes(id INTEGER PRIMARY KEY, title TEXT);'}; assert.equal(mod.migrate(db,m),true); assert.equal(mod.migrate(db,m),false); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM _migrations').get().n,1); db.prepare('INSERT INTO notes(title) VALUES (?)').run('works'); db.close();` },
      { name: 'mid-migration failure leaves no partial schema and can retry', input: {"initialSchema":"_migrations(id TEXT PRIMARY KEY)","failedMigration":{"id":"001","sql":"CREATE TABLE notes(id INTEGER); INSERT INTO missing_table VALUES(1);"},"retryMigration":{"id":"001","sql":"CREATE TABLE notes(id INTEGER)"}}, code: `${database} db.exec('CREATE TABLE _migrations(id TEXT PRIMARY KEY)'); assert.throws(()=>mod.migrate(db,{id:'001',sql:'CREATE TABLE notes(id INTEGER); INSERT INTO missing_table VALUES(1);'})); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='notes'").get().n,0); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM _migrations').get().n,0); assert.equal(mod.migrate(db,{id:'001',sql:'CREATE TABLE notes(id INTEGER)'}),true); db.close();` },
      { name: 'ledger failure also rolls back application writes', input: {"ledgerConstraint":"CHECK(id <> 'blocked')","initialCounter":0,"migration":{"id":"blocked","sql":"UPDATE counter SET n=1"}}, code: `${database} db.exec("CREATE TABLE _migrations(id TEXT PRIMARY KEY CHECK(id <> 'blocked')); CREATE TABLE counter(n INTEGER); INSERT INTO counter VALUES(0)"); assert.throws(()=>mod.migrate(db,{id:'blocked',sql:'UPDATE counter SET n=1'})); assert.equal(db.prepare('SELECT n FROM counter').get().n,0); db.exec('BEGIN'); db.exec('ROLLBACK'); db.close();` },
    ],
    hints: ['Both SQL and recording belong between BEGIN and COMMIT.', 'The ledger insertion can fail too; include it in the try block.'],
    explanation: 'The failure tests protect the exact state that ordinary apply-twice tests miss. A retry works because rollback removes the partial schema change. Testing a ledger constraint failure also proves that the transaction boundary includes recording, not only migration SQL.',
  }),
  codeEx({
    slug: 'normalized-email', title: 'Backfill normalized emails without losing customer data', format: 'schema-migration', skills: ['data-integrity', 'schema-migrations'], reviewOf: ref('migrations', 'atomic-runner'),
    prompt: code`
      Existing schema: users(id INTEGER PRIMARY KEY, email TEXT NOT NULL), _migrations(id TEXT PRIMARY KEY).
      Export migrateEmails(db). Migration id is '002-normalized-email'. Already recorded -> false.
      Inside ONE transaction: reject duplicate lower(trim(email)) values with Error; add email_normalized TEXT;
      backfill every row with lower(trim(email)); create UNIQUE INDEX users_email_normalized_unique ON users(email_normalized);
      record the migration, commit, return true. On failure roll back and rethrow. Do not delete/merge rows or change email.
      Inputs use ASCII emails. No open transaction exists when called. This backfill does not implement future application dual-writes;
      those require a separate rollout step. The uniqueness index allows NULL, so application writes must supply normalized values.
    `,
    starter: 'export function migrateEmails(db) {\n  // Inspect current data, then make the schema and ledger change atomic.\n}\n',
    solution: code`
      export function migrateEmails(db) {
        const id = '002-normalized-email';
        if (db.prepare('SELECT id FROM _migrations WHERE id = ?').get(id)) return false;
        db.exec('BEGIN');
        try {
          const duplicate = db.prepare('SELECT lower(trim(email)) AS normalized FROM users GROUP BY lower(trim(email)) HAVING COUNT(*) > 1 LIMIT 1').get();
          if (duplicate) throw new Error('duplicate normalized email');
          db.exec('ALTER TABLE users ADD COLUMN email_normalized TEXT');
          db.exec('UPDATE users SET email_normalized = lower(trim(email))');
          db.exec('CREATE UNIQUE INDEX users_email_normalized_unique ON users(email_normalized)');
          db.prepare('INSERT INTO _migrations(id) VALUES (?)').run(id);
          db.exec('COMMIT');
          return true;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      }
    `,
    tests: [
      { name: 'backfill, uniqueness, original values, and safe rerun', input: {"users":[{"id":1,"email":" Ada@Example.com "},{"id":2,"email":"grace@example.com"}],"calls":"Migrate twice, then try inserting duplicate email_normalized=ada@example.com."}, code: `${database} assert.equal(typeof mod.migrateEmails,'function','export migrateEmails'); db.exec("CREATE TABLE _migrations(id TEXT PRIMARY KEY); CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT NOT NULL); INSERT INTO users VALUES(1,' Ada@Example.com '),(2,'grace@example.com')"); assert.equal(mod.migrateEmails(db),true); assert.equal(mod.migrateEmails(db),false); assert.deepStrictEqual(db.prepare('SELECT email,email_normalized FROM users ORDER BY id').all().map(r=>({...r})),[{email:' Ada@Example.com ',email_normalized:'ada@example.com'},{email:'grace@example.com',email_normalized:'grace@example.com'}]); assert.throws(()=>db.prepare('INSERT INTO users(email,email_normalized) VALUES(?,?)').run('another','ada@example.com')); db.close();` },
      { name: 'ambiguous existing customers abort without changes', input: {"users":[{"id":1,"email":"Ada@x.test"},{"id":2,"email":" ada@x.test "}],"appliedMigrations":[]}, code: `${database} db.exec("CREATE TABLE _migrations(id TEXT PRIMARY KEY); CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT NOT NULL); INSERT INTO users VALUES(1,'Ada@x.test'),(2,' ada@x.test ')"); assert.throws(()=>mod.migrateEmails(db)); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n,2); assert.equal(db.prepare('PRAGMA table_info(users)').all().some(r=>r.name==='email_normalized'),false); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM _migrations').get().n,0); db.exec('BEGIN'); db.exec('ROLLBACK'); db.close();` },
      { name: 'late ledger failure rolls back schema, index, and backfill', input: {"users":[{"id":1,"email":"A@x.test"}],"ledgerConstraint":"CHECK(id <> '002-normalized-email')"}, code: `${database} db.exec("CREATE TABLE _migrations(id TEXT PRIMARY KEY CHECK(id <> '002-normalized-email')); CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT NOT NULL); INSERT INTO users VALUES(1,'A@x.test')"); assert.throws(()=>mod.migrateEmails(db)); assert.equal(db.prepare('PRAGMA table_info(users)').all().some(r=>r.name==='email_normalized'),false); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='users_email_normalized_unique'").get().n,0); db.close();` },
    ],
    hints: ['Find collisions with GROUP BY lower(trim(email)) HAVING COUNT(*) > 1.', 'The precondition, schema change, data change, index, and ledger belong in one transaction.'],
    explanation: 'Normalization can merge distinct representations into one identity, so the migration must inspect existing data before enforcing uniqueness. This exercise preserves original values and aborts on ambiguity. A real rollout must also deploy compatible writes and later enforce non-null normalized values; successful backfill alone does not finish that rollout.',
  }),
  ...moreMigrations.exercises,
]);

const reviewLesson = lesson('reviews', 'PR reviews: evidence, severity, and a concrete fix', `
## Review the behavior the change introduces

> **Pairs with:** SQL & Data Modeling, course 11. The diffs assume you can read parameterized queries, joins, and constraints.

A useful review comment identifies a concrete failing scenario, points to the relevant code, explains the impact, and proposes a testable correction. It does not merely request a preferred style. Begin with the contract and the trust boundaries. Which values come from a caller? Which records may that caller act on? Which invariants must survive concurrent requests and failures?

For example, a handler loads an invoice with an id supplied in the URL:

~~~js
const invoice = await repo.findById(req.params.id);
return res.json(invoice);
~~~

The lookup establishes existence, not permission. If invoices belong to organizations, the review should name a cross-organization request, require a lookup scoped to the authenticated organization, and request a regression test proving that another organization's invoice is not returned. Authentication middleware elsewhere is not evidence that this particular object is authorized.

Classify findings by their user impact. A security or data-loss defect can block merging; an optional readability improvement should not obscure it. Check failure paths and races as carefully as the happy path. For concurrency, describe two interleaved requests rather than using the word race without an example. End with an explicit merge recommendation and the evidence needed to change it.

These responses are self-assessed against a checklist after you write them. The model answer is a comparison aid, not an automatically verified grade. Mark an item only when your own response contains the evidence it asks for; keep any disagreement in your notes.

${moreReviews.scenarios}
`, [
  moreReviews.warmup,
  writtenEx({
    slug: 'review-task-patch', title: 'Review a cross-organization task update', format: 'pr-review', skills: ['authorization', 'data-integrity'],
    prompt: code`
      You review PR #42. Auth middleware verifies a session and sets req.user={id,orgId}. A task belongs to exactly one org.
      Product contract: members may edit title/done of tasks in their own org; callers cannot reassign ownership or identity.
      Missing and inaccessible tasks both return 404. The repository supports findOne(where), updateOne(where,patch),
      and returns null when no row matches. updateOne is an atomic scoped update.

      Proposed handler (line numbers are part of the review):
      1 app.patch('/tasks/:id', requireSession, async (req,res) => {
      2   const task = await repo.findOne({id:req.params.id});
      3   if (!task) return res.status(404).json({error:'not found'});
      4   const updated = await repo.updateOne({id:task.id}, req.body);
      5   return res.json(updated);
      6 });

      PR test: member in org A edits the title of a task in org A and gets 200.
      Write a review with blocking findings, one concrete exploit scenario, corrected query/update boundaries,
      a validation strategy, and at least four regression tests. State a merge recommendation.
    `,
    starter: 'Recommendation:\n\nBlocking findings and evidence:\n\nProposed correction:\n\nRegression tests:\n',
    solution: 'Request changes. At lines 2 and 4, identity-only predicates let an authenticated org A member patch an org B task by guessing its id. Scope BOTH lookup and update to {id, orgId:req.user.orgId}; use the server-established organization, never a body field. Line 4 also mass-assigns untrusted fields: build a validated title/done allowlist, trim a nonblank title, accept only boolean done, and reject invalid values before writing. Ignore or reject protected id/orgId/ownerId fields consistently. Handle a null scoped update as 404 as well, since deletion may occur after the read. Tests: cross-org request returns 404 with no write; missing id returns the same response; body orgId/id cannot change ownership/identity; false reopens a task; blank title/wrong boolean gets 400 without mutation; same-org valid edit succeeds. The existing happy-path test does not cover either trust boundary.',
    rubric: rubric([['scope','Identifies the cross-org exploit at the unscoped lookup AND update and uses authenticated orgId in both predicates.'],['allowlist','Explains mass assignment and proposes a validated title/done allowlist with false preserved.'],['tests','Includes cross-org, protected-field, invalid-input, and valid-update tests with unchanged data on rejection.'],['decision','Requests changes for concrete security/data-integrity reasons and handles missing/inaccessible results consistently.']]),
    hints: ['Authentication answers who; object authorization answers which records.', 'Look at both the WHERE boundary and the fields allowed in SET.'],
    explanation: 'A review must protect both row selection and writable fields. A scoped read alone is weaker than a scoped atomic update, and a verified session does not make an arbitrary request body trusted. The checklist evaluates the reasoning you explicitly wrote, not whether you happened to choose the same words as the model answer.',
  }),
  writtenEx({
    slug: 'review-order-create', title: 'Review an order endpoint under concurrent requests', format: 'pr-review', skills: ['authorization', 'data-integrity'], reviewOf: ref('reviews', 'review-task-patch'),
    prompt: code`
      Product contract: products are organization-owned; a member can order only from their org. Stock may never go below zero.
      Creating the order and decrementing stock must succeed or fail together. req.user.orgId comes from a verified session.
      Assume an async SQL client that supports db.transaction(async tx => ...), row counts, and parameterized SQL.

      Proposed change:
      1 const product = await db.one('SELECT * FROM products WHERE id = ?', [req.body.productId]);
      2 if (product.stock < req.body.qty) return res.status(409).json({error:'out of stock'});
      3 await db.run('UPDATE products SET stock = ? WHERE id = ?', [product.stock - req.body.qty, product.id]);
      4 const order = await db.insert('orders', {org_id:req.body.orgId, product_id:product.id, qty:req.body.qty});
      5 res.status(201).json(order);

      Evidence: stock starts at 1. Requests A and B both read 1 before either line 3 runs; both request qty=1.
      Another run crashes between lines 3 and 4. Tests cover one successful order only.
      Write a prioritized review with the interleaving's concrete outcome, ownership corrections, an atomic stock strategy,
      failure handling, quantity validation, and tests. Do not prescribe a particular ORM.
    `,
    starter: 'Recommendation:\n\nObserved failure scenarios:\n\nCorrected transaction and authorization:\n\nTests:\n',
    solution: 'Request changes. Both requests can write stock=0 and create two orders from one unit: a lost update hides the oversell. A crash after line 3 consumes stock without an order. Use one transaction with a guarded decrement UPDATE products SET stock=stock-? WHERE id=? AND org_id=? AND stock>=?, check that exactly one row changed, then insert the order in the same transaction. Roll back all work on insert failure. Require a positive safe integer quantity before the transaction. Scope product access using req.user.orgId and assign order.org_id from that verified value; body orgId is not authority. Missing/inaccessible products should follow the chosen non-leaking contract; insufficient stock is a domain conflict. Tests: two concurrent orders for the last unit yield one success; injected insert failure restores stock; foreign-org product is denied without changes; spoofed body orgId cannot reassign the order; zero/negative/fractional/string quantities fail; normal order records the authenticated org. The guarded statement and transaction have separate jobs: enforce the stock precondition atomically and couple the two writes.',
    rubric: rubric([['scope','Derives order ownership from authenticated orgId and scopes product access to that org.'],['interleaving','Explains that two orders can be created while stock ends at zero, and separately explains the crash-between-writes loss.'],['atomic','Uses a guarded stock decrement and checks affected rows inside the same transaction as order creation.'],['tests','Includes concurrent last-unit, injected failure, cross-org, and invalid-quantity regression tests.']]),
    hints: ['The final stock can look valid while two orders have consumed the same unit.', 'A transaction and a conditional UPDATE solve different parts of this problem.'],
    explanation: 'Concurrency defects require reasoning about more than one execution. The corrected design must preserve organization boundaries, stock invariants, and all-or-nothing writes together. Merely wrapping the existing read/absolute-write sequence in a transaction may still depend on isolation behavior, so state the atomic precondition explicitly.',
  }),
  ...moreReviews.exercises,
]);

const incidents = lesson('incidents', 'Incident investigations: separate evidence from hypotheses', `
## Restore service and learn what failed

> **Pairs with:** Full-Stack CRUD Patterns, course 15. Investigations span UI, API, database, and background workers.

During an incident, a convincing story is not the same as evidence. Build a timeline from observations, identify affected users and operations, and distinguish confirmed facts from hypotheses that require another query or experiment. Choose a mitigation that reduces immediate harm while preserving the information needed to investigate. A mitigation can be appropriate even before the complete root cause is known.

Suppose a release begins at 10:00, request errors rise at 10:02, and a database log says that an expected column does not exist. The temporal sequence suggests a deployment/schema mismatch, but it does not prove which instances or migrations are responsible. Compare running application versions with the migration ledger and actual schema before choosing the recovery path.

~~~text
10:00 release v8 begins
10:02 GET /orders -> 500: no such column delivery_note
10:03 old release v7 instance -> 200
~~~

The first line marks a possible trigger. The second supplies a specific failing dependency. The third is a useful comparison, not proof that a blind rollback is always safe. Verify that the old version can still read current data before reverting.

Your response should cover impact, evidence, immediate mitigation, investigation, data repair if needed, and prevention. Include measurable recovery criteria such as error rate, queue age, or a successful consistency check. Avoid promising zero data loss without checking. The exercises below are written investigations; self-assessment records practice and reflection, not an automatic certification of operational skill.

${moreIncidents.scenarios}
`, [
  moreIncidents.warmup,
  writtenEx({
    slug: 'investigate-partial-migration', title: 'Investigate a migration that fails differently on retry', format: 'incident', skills: ['operations', 'data-integrity'],
    prompt: code`
      At 09:00 release v12 starts; it expects invoices.paid_at. The runner executes each file with db.exec(sql), then records its id.
      Migration 012 SQL: ALTER TABLE invoices ADD COLUMN paid_at TEXT; UPDATE invoices SET paid_at = settled_at;
      The old schema has settled_on, not settled_at. SQLite supports transactional DDL; the runner has no transaction.

      Timeline/logs:
      09:00:02 migration 012: no such column settled_at
      09:00:05 process restarts automatically
      09:00:06 migration 012: duplicate column name paid_at
      09:01:00 GET /invoices 500 rate: 38%; other endpoints normal
      Ledger: latest applied id=011. PRAGMA table_info(invoices): paid_at EXISTS, settled_on EXISTS.
      Read-only sample: old paid invoices have settled_on populated and paid_at NULL. No rows have been deleted.

      Write a concise incident report: confirmed mechanism, remaining uncertainties, safe immediate mitigation,
      a reviewed recovery plan preserving invoice data, verification queries/checks, and prevention.
      Do not propose deleting production data, blindly replaying the file, or simply marking the broken migration complete.
    `,
    starter: 'Impact and timeline:\n\nConfirmed facts vs hypotheses:\n\nMitigation:\n\nRecovery and verification:\n\nPrevention:\n',
    solution: 'The first ALTER committed independently, the UPDATE failed on the wrong source column, and no ledger entry was written. Restart replay then failed because paid_at already existed. The evidence proves partial schema application; it does not prove all invoices are intact or which instances serve v12. Pause the restart/migration loop and stop the v12 rollout; route to a verified compatible version or temporarily disable the affected endpoint. Before recovery, capture a backup/snapshot and inspect schema, ledger, row counts, and paid/unpaid samples. Prepare and review an explicit repair for the actual schema: backfill paid_at from settled_on under the agreed business meaning, preserve existing non-null values as appropriate, validate counts and samples, then record completion only when the intended migration outcome is verified. Perform repair and ledger recording atomically where supported. Do not rerun ALTER blindly. Check paid invoices, null semantics, total counts, ledger/schema agreement, error rate, and restart behavior. Prevent with transactional apply+ledger, migration-failure injection tests, real old-schema fixtures, and a deployment gate checking migration success before new traffic.',
    rubric: rubric([['cause','Explains partial DDL commit, failed backfill, absent ledger, and why retry gets a different error.'],['mitigation','Stops the failing rollout/retry loop and checks compatibility before rollback or rerouting.'],['repair','Proposes backup/inspection plus a reviewed data-preserving repair; records completion only after validating the intended outcome.'],['verification','Names data consistency, schema/ledger, restart, and endpoint-error checks and adds failure-injection prevention.']]),
    hints: ['Compare the ledger with the actual schema; neither alone describes the full state.', 'Separate stabilizing traffic from repairing the database.'],
    explanation: 'The mismatched ledger and schema explain both errors without requiring a second independent defect. Recovery must converge the actual database to the intended state while preserving business data. A useful report states what remains unverified rather than treating a small sample as proof of complete integrity.',
  }),
  writtenEx({
    slug: 'investigate-duplicate-import', title: 'Investigate duplicate customers after an import retry', format: 'incident', skills: ['operations', 'data-integrity'], reviewOf: ref('incidents', 'investigate-partial-migration'),
    prompt: code`
      A queue delivers import jobs at least once. Job 781 imports 500 CSV rows for org A.
      Worker code inserts each customer, then sends an acknowledgement after all rows. There is no import-row unique key.
      Retrying a job starts from row 1. Ordinary customer names/emails are NOT unique business identifiers.

      Logs:
      14:00:00 worker W1 receives job 781 attempt 1
      14:00:12 W1 commits source rows 1..300; network connection is lost before acknowledgement
      14:01:00 worker W2 receives job 781 attempt 2
      14:01:20 W2 commits source rows 1..500; acknowledgement succeeds
      Metrics: job status=completed; inserted rows with import_id=781: 800; CSV source rows: 500.
      Existing records store import_id and source_row_number, but no constraint prevents duplicates.
      Support reports duplicate contacts; some contacts already have notes referencing their customer ids.

      Write an investigation with the confirmed duplication mechanism, immediate containment, queries to scope impact,
      a safe repair proposal preserving notes, a durable prevention design, and recovery criteria.
      Explain why in-memory deduplication or making email unique does not meet the contract.
    `,
    starter: 'Impact and evidence:\n\nContainment:\n\nRepair plan:\n\nDurable prevention:\n\nVerification:\n',
    solution: 'At-least-once redelivery replayed 300 already-committed rows. Completed job status does not imply exactly-once row effects. Pause affected imports/retries if duplication continues, preserve the CSV and attempt logs, and query GROUP BY org_id,import_id,source_row_number HAVING COUNT(*)>1 to enumerate affected identities. Check other jobs and references before claiming the scope is only 781. Take a snapshot and prepare a reviewed mapping from duplicate ids to a retained record per import-row identity; reassign dependent notes with business approval and verify no conflicting edits before removing or archiving duplicates. Do not delete by email or name. Prevent with a durable unique key on (org_id,import_id,source_row_number) and an insert/upsert policy that makes redelivery harmless; persist the row effect and its idempotency identity atomically. Acknowledge only after durable completion; retries may still happen and must be safe. Memory disappears on restart and is not shared across workers. Email is not unique under the product contract. Verify one retained effect for each of 500 source rows, intact note relationships, no new duplicate-key groups, and safe replay/concurrent-worker tests.',
    rubric: rubric([['cause','Connects 300 committed rows plus a 500-row replay to 800 effects under at-least-once delivery.'],['scope','Scopes duplicates by org/import/source-row identity and checks other jobs and dependent notes.'],['repair','Uses a reviewed retained-id mapping and preserves references before deleting or archiving duplicates.'],['prevention','Proposes a durable unique import-row identity with atomic effects, safe retries, and measurable integrity/replay checks.']]),
    hints: ['The acknowledgement and row commits are separate failure boundaries.', 'Use the identity of the import action, not an attribute the business allows to repeat.'],
    explanation: 'Reliable jobs are designed for redelivery, not for an assumption that acknowledgements never get lost. Repair is harder once other records refer to duplicates, so an id mapping and reference verification are part of the operation. The checklist separates identifying the cause from demonstrating a safe recovery.',
  }),
  ...moreIncidents.exercises,
]);

const projects = lesson('projects', 'Real projects, checked by bf', `
## Build it for real, in your own repository

> **Pairs with:** the end of each lane. Each project unlocks on the Projects page when you finish the courses it builds on.

Exercises check one function at a time. A project checks that the pieces work together in a codebase you own, which is what a job asks for. BootForge ships four projects. You build each one in your own editor, and the \`bf\` tool runs its checks against your code:

| Project | What you build | Opens after |
|---|---|---|
| [task-api](/projects/task-api) | An Express and SQLite REST API: validation, PATCH with versions, soft delete, cursor lists, sessions, your own tests, then [projects with ordered tasks](/projects/task-api?step=projects-ordering) on a live schema | Express APIs, SQL & Data |
| [task-web](/projects/task-web) | A React client for your own task-api: fetch client, accessible forms, optimistic updates, 409 handling, URL filters | React State, Full-Stack CRUD |
| [inventory-api](/projects/inventory-api) | A stock ledger with expiring reservations, atomic transfers, CSV import with idempotency keys, [low-stock alerts through an outbox and a worker](/projects/inventory-api?step=alerts-outbox) and [signed supplier webhooks](/projects/inventory-api?step=supplier-webhooks) | Full-Stack CRUD |
| [ship-it](/projects/ship-it) | Real git work, config that fails fast, logs and graceful shutdown, a Dockerfile, CI, a tagged release and a [zero-downtime column rename](/projects/ship-it?step=zero-downtime-migration) | this course |

### Worked example: one step with \`bf\`

~~~text
npm run bf -- init task-api            copies the starter files into workspace/task-api, a folder you own
npm run bf -- next                     prints the instructions of the next step
npm run bf -- check                    runs that step's checks, and every earlier step's, against your code
  ✓ Every earlier step still passes (steps 1-4)
  ✗ Step 5: PATCH with a stale version answers 409 (expected 409, got 200)
~~~

Read it from the top. \`init\` copies the starter once; from then on every line is yours, in your own git history. \`next\` shows the step's goal and the lessons that teach it. \`check\` sends real requests to your app, so a pass means the behaviour exists, not that you believe it does. It also re-runs the earlier steps, because a change for step 5 can break step 3. A step is recorded on the Projects page, with its skills as evidence, only when it and every step before it pass. \`npm run bf -- log\` prints your build log for a portfolio or a review.

### Common mistakes

- Building every endpoint first and running \`bf check\` at the end. Work one step at a time; each step is small, and a failing check is a bug report with a free reproduction.
- Changing the checks instead of the code. The checks are the spec.
- Stopping at green checks. The later steps ask for your own tests, graded against hidden bugs, and a README another developer can follow.

### Going further: self-assessed briefs

The written briefs below describe bigger products to build after the four projects. The app cannot run them, so for these the evidence journal is self-assessed: link commits, record the commands and their actual output, and leave unfinished criteria unchecked.

${moreProjects.scenarios}
`, [
  moreProjects.warmup,
  writtenEx({
    slug: 'project-issue-tracker', title: 'Build a multi-organization issue tracker', format: 'project', skills: ['crud-validation', 'authorization', 'data-integrity', 'testing', 'operations'],
    prompt: code`
      Build in your own repository using React + TypeScript, a real HTTP API, and a relational database.
      Scope: organizations, members, projects, issues, and comments. Roles: viewer reads; editor creates/edits; admin manages membership.
      All records are organization-scoped. Issue title is required; status is todo/doing/done. Comments belong to an existing issue.
      Implement list/search/status filter with filter state in the URL, create/edit forms with labelled fields, keyboard use,
      loading/empty/error states, and a conflict response when editing a stale issue version.

      Milestone 1: schema, migrations, seed two organizations, and one UI-to-DB create/list flow.
      Milestone 2: verified sessions, server-side role/object authorization, comments, validated edits, and stale-version protection.
      Milestone 3: real API+database tests, at least one browser create/edit journey, and a regression proving org B cannot access org A.
      Milestone 4: documented local start, configuration, health endpoint, request logging without secrets, and a backup/restore drill.
      Keep deployment local if you have no hosting account; document the exact environment you actually verified.

      Submit an evidence journal here with repository/commit references, schema decisions, commands and actual results,
      one failed-path demonstration per boundary, and a short explanation of your tradeoffs and remaining gaps.
      This is a self-assessed project: checking the rubric does not mean the app has verified your repository.
    `,
    starter: 'Repository and commit:\n\nMilestone 1 evidence:\n\nMilestone 2 evidence:\n\nMilestone 3 commands/results:\n\nMilestone 4 recovery evidence:\n\nTradeoffs and remaining gaps:\n',
    solution: 'A complete evidence journal points to the actual repository and commit, identifies migration files and org-scoped foreign keys/queries, and records the commands used to start the app and run its tests. It demonstrates creation and editing in the real browser, documents field-error and loading/empty/error states, and records an HTTP integration test rejecting a second organization without data changes. It shows viewer/editor/admin permission cases and a stale-version edit returning a conflict while preserving the newer value. It links the browser journey and reports actual pass/fail results rather than a proposed test list. Operational evidence includes configuration names without secret values, a health check, a redacted request log, a database backup, and a successful restore whose record counts or samples were verified. The decision note explains why the chosen state, schema, and authorization boundaries fit this app, and openly names incomplete milestones. There is no single source-code answer: completion requires working artifacts and reproducible evidence for the rubric.',
    rubric: rubric([['flow','Provides repository/commit and evidence of real browser-to-HTTP-to-database create/list/edit flows with accessible forms and error states.'],['boundaries','Demonstrates server-side org/role authorization, validation, foreign-key integrity, and stale-version conflict behavior.'],['verification','Records actual API+database and browser test commands/results, including a cross-org negative test.'],['operations','Documents reproducible startup, safe logs/health checks, and an actually executed backup/restore verification.'],['judgment','Explains at least one tradeoff and accurately distinguishes finished milestones from remaining gaps.']]),
    hints: ['Start with one organization-scoped vertical slice before adding every screen.', 'Keep a running evidence journal; do not reconstruct test claims from memory at the end.'],
    explanation: 'This milestone combines skills that isolated exercises cannot verify together. The evidence journal supports self-review without pretending that a checklist replaces running tests or external code review. Revisit unfinished criteria as you complete the real project.',
  }),
  writtenEx({
    slug: 'project-order-console', title: 'Build an inventory and order console that survives retries', format: 'project', skills: ['crud-validation', 'authorization', 'data-integrity', 'testing', 'operations'], reviewOf: ref('projects', 'project-issue-tracker'),
    prompt: code`
      Build a second vertical project in a local repository, or extend an existing app with these genuinely new requirements.
      Scope: organization-owned products, stock, orders, order lines, and an audit trail. A member orders; an admin adjusts stock.
      Quantities are positive integers; prices use integer minor units. An order and all stock deductions are one transaction.
      Repeating the same authenticated organization's idempotency key with the same payload must replay the original result;
      reusing that key with a different payload must conflict. The key and outcome must survive a server restart.

      Milestone 1: real React/TypeScript form + HTTP endpoints + database migrations, product list, order details, validation and loading/error states.
      Milestone 2: role/org authorization, atomic guarded stock deductions, audit records, and durable idempotency.
      Milestone 3: concurrent last-unit tests, mid-order failure rollback, retry after restart, and a browser order journey.
      Milestone 4: seed enough orders to inspect a slow list query; capture the query plan before/after an appropriate index,
      write a small incident/recovery runbook, and verify a backup can be restored.

      Submit an evidence journal with repo/commit references, schema and transaction boundaries, real commands/results,
      before/after query-plan evidence, and an honest limitation/tradeoff note. The app does not run or inspect your local project.
    `,
    starter: 'Repository and commit:\n\nWorking UI/API/data flow:\n\nTransaction, authorization, and retry evidence:\n\nTests and actual results:\n\nQuery-plan and recovery evidence:\n\nTradeoffs and gaps:\n',
    solution: 'A convincing submission identifies the repository/commit and migrations, demonstrates the real create/list/detail flows and accessible validation UI, and supplies a transaction design that atomically couples guarded stock decrements, order lines, and the required audit write. It derives organization and permissions from a verified server session. Durable idempotency is scoped to the authenticated organization, stores a payload fingerprint and original outcome, and handles concurrent duplicate requests as well as restart/replay. Test evidence includes two requests competing for one item with exactly one successful order, a forced later-line failure restoring earlier deductions, cross-org denial without writes, a mismatched idempotency payload returning conflict, and one real browser journey. The performance note gives dataset size, actual query plans, the index change, and its write/storage tradeoff. The operational evidence includes a tested restore and a runbook with detection, containment, integrity checks, and recovery criteria. Unimplemented criteria remain unchecked; a written design alone is not a finished project.',
    rubric: rubric([['flow','Shows real accessible UI/API/database product and order flows with validation and loading/error states.'],['boundaries','Demonstrates org/role authorization, atomic stock/order changes, and durable payload-bound idempotency.'],['verification','Records actual concurrency, rollback, restart/replay, cross-org, and browser test results.'],['operations','Includes real before/after query plans, a tested backup/restore, and actionable incident recovery criteria.'],['judgment','Explains design tradeoffs and names remaining work without treating plans as completed evidence.']]),
    hints: ['Scope idempotency by organization and operation; a request key alone is not an authorization boundary.', 'Failure injection and concurrent requests provide different evidence; include both.'],
    explanation: 'The second project transfers the same broad CRUD competencies into a domain with stronger consistency and retry requirements. Successful self-assessment requires evidence from the actual app, including adverse cases. The added query-plan and recovery work connects feature delivery to ongoing ownership.',
  }),
  ...moreProjects.exercises,
]);

export default {
  id: 'engineering-practice', order: 16, title: 'Engineering Practice: Build, Review & Operate',
  description: 'Debug real defects, write regression tests, run atomic migrations, review diffs, work incidents, split tickets into vertical slices and author pull requests, structure code with injection, adapters, strategies and state machines, and build the real bf projects.',
  modules: [
    withReinforce(withCore(module_('practice', 'Engineering Workflows', [debugging, testing, migrations, reviewLesson, incidents, projects, systemsView]))),
    delivery,
    withReinforce(withCore(codeDesign)),
    practiceLab,
  ],
};
