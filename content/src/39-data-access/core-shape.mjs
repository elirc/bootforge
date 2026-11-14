import { codeEx, quiz, outputEx, writtenEx, reviewEx, traceStateEx, retrieve, code } from '../_lib.mjs';
import { t, has, DB, SPY } from './_da.mjs';

// Wave 15 core shape for Data Access Layers (c12, round 2): one explain-back per core lesson (each states one key
// idea and puts its "why" in the rubric), one core new-format item per module, the retrieval items that open a
// lesson whose idea an earlier course owns, items absorbed from design-patterns (course 26, archived), and
// stronger tests for the mutation survivors. The two new lessons (orm-reading.mjs) carry their items inline.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

export const EXPLAIN_BACKS = {
  'repositories/repository-basics': explain({
    slug: 'explain-repository-owns-sql',
    title: 'Explain: what the repository owns',
    prompt: 'In 2–3 sentences, explain what a repository over SQLite owns that its callers never see, and why its tests run against a real database rather than a mocked driver.',
    solution:
      'The repository owns the SQL text with ? placeholders, the mapping from rows to domain objects, and the translation of driver errors such as a UNIQUE failure into domain errors; callers see only methods, shapes and null for not found. Its tests use real SQLite because a mocked driver passes even when the SQL is wrong.',
    rubric: [
      { id: 'owns', label: 'Names the parameterized SQL, the row mapping and the error translation as the repository\'s job.' },
      { id: 'contract', label: 'Says callers see only the contract: arguments, return shape and the not-found value.' },
      { id: 'why-real-db', label: 'Says tests run on a real (in-memory) database because mocks cannot catch wrong SQL.' },
    ],
    hints: ['What would a handler have to change if the table were renamed?'],
    explanation: 'Keeping SQL, mapping and error translation behind one interface gives one place to review queries and one seam for tests. Testing that seam against real SQLite is what makes the tests prove the SQL, not just the JavaScript around it.',
    skills: ['design-patterns', 'testing'],
  }),
  'repositories/data-mappers': explain({
    slug: 'explain-one-mapper',
    title: 'Explain: one mapper per entity',
    prompt: 'In 2–3 sentences, explain what a data mapper converts in each direction for a SQLite table, and why each entity has exactly one mapper.',
    solution:
      'fromRow turns a row into the domain object: snake_case columns to camelCase, 0/1 to booleans, JSON text to arrays. toRow or toRowPatch does the reverse through an allowlist of columns. With one mapper per entity a renamed column changes one function, and the API never mixes created_at with createdAt.',
    rubric: [
      { id: 'read', label: 'Describes the read direction: names, 0/1 flags, JSON text and NULL to domain values.' },
      { id: 'write', label: 'Describes the write direction through an allowlist of known columns.' },
      { id: 'why-one-place', label: 'Says one mapper keeps shapes consistent (no mixed created_at/createdAt) and makes schema changes local.' },
    ],
    hints: ['What breaks first when two handlers map the same row differently?'],
    explanation: 'Storage conventions (integers for booleans, text for JSON) are details of SQLite, not of your domain. One mapper per entity is the single place where they are applied, in both directions.',
    skills: ['data-transformation'],
  }),
  'query-builders/builder-core': explain({
    slug: 'explain-immutable-builder',
    title: 'Explain: a builder you can share',
    prompt: 'In 2–3 sentences, explain why every query-builder method returns a new builder, and how a builder keeps values and identifiers safe.',
    solution:
      'Each method copies the state and returns a new builder, so a shared base query can be branched without one branch\'s filters leaking into another or into the next request. Values go into params behind ? placeholders, while column names, operators and directions are checked against allowlists, because a placeholder cannot hold an identifier.',
    rubric: [
      { id: 'copy', label: 'Says each method copies the state and returns a new builder.' },
      { id: 'why-branch', label: 'Says this keeps a shared base query from leaking filters between branches or requests.' },
      { id: 'safety', label: 'Binds values as parameters and checks identifiers against an allowlist.' },
    ],
    hints: ['What happens to `base` when two handlers each add a different `where`?'],
    explanation: 'Immutability and allowlists solve two different leaks: one between callers that share a query, the other between user input and SQL text. A safe builder needs both.',
    skills: ['immutability', 'injection-defense'],
  }),
  'query-builders/builder-advanced': explain({
    slug: 'explain-condition-tree',
    title: 'Explain: conditions as a tree',
    prompt: 'In 2–3 sentences, explain why a query builder represents WHERE conditions as a tree instead of joining strings, and what it still checks itself.',
    solution:
      'A tree of and/or/not nodes compiles recursively, and the compiler adds parentheses around nested groups, so AND-before-OR precedence can never regroup a condition and leak rows; params are collected in placeholder order. Table and column names still come only from a schema allowlist, since only values can be bound.',
    rubric: [
      { id: 'tree', label: 'Describes compiling an and/or/not tree recursively with parentheses around nested groups.' },
      { id: 'why-precedence', label: 'Says string joining lets AND-before-OR regroup conditions (for example a tenant filter).' },
      { id: 'allowlist', label: 'Says identifiers are still checked against a schema allowlist while values are parameters.' },
    ],
    hints: ['Write out `a OR b AND org_id = ?` and apply SQL precedence.'],
    explanation: 'The tenant-leak spot in this lesson is the whole argument: a security condition appended to an unparenthesized OR stops protecting anything. A tree compiler makes that bug impossible to write.',
    skills: ['injection-defense', 'authorization'],
  }),
  'orm-concepts/identity-map': explain({
    slug: 'explain-identity-map',
    title: 'Explain: one row, one object',
    prompt: 'In 2–3 sentences, explain what an identity map does inside one session, what it is keyed by, and why it must not outlive the request.',
    solution:
      'Within one session the identity map keys loaded objects by table plus normalized id, so every load of a row returns the same object and two copies cannot overwrite each other\'s changes; repeat loads also skip the query. It lives for one request: a process-wide map would serve stale rows and mix users\' data.',
    rubric: [
      { id: 'same-object', label: 'Says each load of a row in the session returns the same object (and skips the query).' },
      { id: 'key', label: 'Keys by table plus a normalized id.' },
      { id: 'why-scope', label: 'Says a longer-lived map serves stale rows or leaks data between users.' },
    ],
    hints: ['What goes wrong when two copies of user 1 are saved one after the other?'],
    explanation: 'The identity map is what makes ORM behaviour predictable within a request, and what makes it surprising across requests. Its scope is the design decision.',
    skills: ['caching'],
  }),
  'orm-concepts/unit-of-work': explain({
    slug: 'explain-unit-of-work',
    title: 'Explain: flushing a unit of work',
    prompt: 'In 2–3 sentences, explain how a unit of work decides what to write at commit, in what order, and why it writes everything in one transaction.',
    solution:
      'It snapshots each entity when it loads and tracks new, dirty and removed objects; at commit it writes inserts, then only the changed columns of dirty entities, then deletes. Everything runs inside one transaction, so if any statement fails the whole commit rolls back and a request never leaves half its changes saved.',
    rubric: [
      { id: 'tracking', label: 'Describes snapshots and the new/dirty/removed lists.' },
      { id: 'order', label: 'Writes inserts, changed columns only, then deletes (parents before children).' },
      { id: 'why-atomic', label: 'Says one transaction means a failure rolls back everything, so no half-saved request.' },
    ],
    hints: ['What does commit compare each entity with?'],
    explanation: 'This is how ORM sessions write. Knowing it explains real bugs: an edit that never saves (an aliased snapshot), an UPDATE that clobbers a column you never touched (no dirty tracking), a half-saved request (no transaction).',
    skills: ['sql-transactions', 'design-patterns'],
  }),
  'orm-concepts/lazy-loading': explain({
    slug: 'explain-lazy-relation',
    title: 'Explain: lazy relations and their cost',
    prompt: 'In 2–3 sentences, explain what a lazy relation does, when it is the right choice, and why list pages should not rely on it.',
    solution:
      'A lazy relation is a memoized getter that runs its query on first access, which suits data a page rarely needs. Read inside a loop it sends one query per row, so list pages load relations eagerly with one IN query or a join; the getter stays non-enumerable so serializing an object never triggers a query.',
    rubric: [
      { id: 'what', label: 'Describes a memoized getter that queries on first access.' },
      { id: 'why-lists', label: 'Says reading it in a loop is N+1, so lists load eagerly (IN query or join).' },
      { id: 'serialization', label: 'Mentions keeping it non-enumerable (or otherwise safe) so serialization does not query.' },
    ],
    hints: ['Count the queries for 50 posts that each read `post.author`.'],
    explanation: 'Lazy loading trades visibility for convenience. That trade is fine for a detail page and expensive for a list, which is why ORMs offer both and why the next module exists.',
    skills: ['n-plus-one'],
  }),
  'n-plus-one/detecting-n-plus-one': explain({
    slug: 'explain-query-budget',
    title: 'Explain: catching N+1 before production',
    prompt: 'In 2–3 sentences, explain how N+1 shows up in a query log and how you keep a fix from regressing.',
    solution:
      'N+1 shows as one query shape repeated once per parent row, so the total grows with page size. I find it by normalizing and counting the query log, and lock the fix in with a test that seeds many rows, counts statement executions, and asserts a fixed budget, because with two rows the bug looks harmless.',
    rubric: [
      { id: 'fingerprint', label: 'Says a repeated shape whose count tracks the number of rows is the fingerprint.' },
      { id: 'budget-test', label: 'Describes a test that counts executions and asserts a budget.' },
      { id: 'why-many-rows', label: 'Says the test seeds many rows because small data hides N+1.' },
    ],
    hints: ['What does the log look like for 5 rows and for 50?'],
    explanation: 'Detection has to be automatic: N+1 rarely looks slow on a developer laptop with ten rows. A budget test turns it into a failing build instead of a slow-page incident.',
    skills: ['n-plus-one', 'observability'],
  }),
  'n-plus-one/batching-eager-loading': explain({
    slug: 'explain-preload',
    title: 'Explain: the preload recipe',
    prompt: 'In 2–3 sentences, describe how you preload a relation for a list in one extra query, and why each step of the recipe matters.',
    solution:
      'Collect the distinct foreign keys, return early when there are none, run one IN query, index the rows in a Map and stitch them back by foreign key. The cost is one query per relation for any page size, and the Map keeps the caller\'s order and gives missing parents null or [] instead of dropping rows.',
    rubric: [
      { id: 'steps', label: 'Lists distinct keys, empty guard, one IN query, a Map, stitching by foreign key.' },
      { id: 'constant', label: 'Says the query count no longer depends on the number of rows.' },
      { id: 'why-map', label: 'Says the Map keeps order and handles missing relations (null or []) correctly.' },
    ],
    hints: ['Which step prevents `IN ()`? Which one prevents the wrong author?'],
    explanation: 'The preload is routine, which is exactly why its small bugs (lost order, wrong key, `IN ()`) ship. Knowing why each step exists makes those bugs easy to spot in review.',
    skills: ['n-plus-one', 'data-transformation'],
  }),
  'transactions-lifecycle/cross-repo-transactions': explain({
    slug: 'explain-tx-owner',
    title: 'Explain: who owns the transaction',
    prompt: 'In 2–3 sentences, explain where BEGIN and COMMIT belong when one use case calls several repositories, and why.',
    solution:
      'The use case opens the transaction and passes the shared connection to every repository it calls; repositories only run statements. If each repository committed on its own, a failure in a later step would leave earlier steps saved, and nested BEGINs would throw, so only the service decides when to commit or roll back.',
    rubric: [
      { id: 'owner', label: 'Puts BEGIN/COMMIT in the use case (service), around all repository calls.' },
      { id: 'repos', label: 'Says repositories run statements on the shared connection and never commit.' },
      { id: 'why-half-done', label: 'Says per-repository commits leave half-done operations (or fail on nested BEGIN).' },
    ],
    hints: ['What is saved when the third of three steps fails?'],
    explanation: 'A transaction should match one business operation. Putting the boundary in the service keeps repositories composable; savepoints cover the rare step that may fail on its own.',
    skills: ['sql-transactions', 'design-patterns'],
  }),
  'transactions-lifecycle/migrations-seeding': explain({
    slug: 'explain-migration-runner',
    title: 'Explain: what the migration runner guarantees',
    prompt: 'In 2–3 sentences, explain how a migration runner applies pending migrations and what its checksums protect against.',
    solution:
      'The runner first compares the checksums of applied migrations with the shipped files, then applies each pending migration together with its ledger row in one transaction. A failed DDL rolls both back, so the ledger always matches the schema, and an edited applied migration stops the run instead of letting environments drift apart.',
    rubric: [
      { id: 'atomic', label: 'Applies each migration and its ledger row in one transaction.' },
      { id: 'checksum', label: 'Checks checksums of applied migrations before applying anything.' },
      { id: 'why-truthful', label: 'Says this keeps the ledger true to the schema and stops silent drift between environments.' },
    ],
    hints: ['What does the ledger say after a migration fails halfway?'],
    explanation: 'The "never edit an applied migration" rule from Full-Stack CRUD becomes enforceable here: the checksum turns it into a hard stop, and transactional DDL keeps the ledger honest.',
    skills: ['schema-design', 'sql-transactions'],
  }),
  'transactions-lifecycle/soft-deletes-scopes': explain({
    slug: 'explain-default-scope',
    title: 'Explain: soft deletes need scopes',
    prompt: 'In 2–3 sentences, explain what soft deletes require from every read and from the schema, and why.',
    solution:
      'A soft delete sets deleted_at instead of removing the row, so every read must exclude it: the repository adds deleted_at IS NULL as a default scope that only withTrashed() turns off. Uniqueness moves to a partial unique index on live rows; otherwise deleted rows reappear in lists or block re-registration.',
    rubric: [
      { id: 'scope', label: 'Describes a default scope (deleted_at IS NULL) on every query with an explicit opt-out.' },
      { id: 'index', label: 'Replaces UNIQUE with a partial unique index on live rows.' },
      { id: 'why-bugs', label: 'Names the bugs it prevents: deleted rows reappearing (or logging in) and blocked re-creation.' },
    ],
    hints: ['Which query in an app is most often hand-written and forgotten?'],
    explanation: 'Soft deletes move a rule from the database (the row is gone) into every query. A default scope and a partial index put the rule back in one place each.',
    skills: ['schema-design'],
  }),
};

/** Lesson core code picks (marked core next to a core new-format item; the quiz and the explain-back complete the set). */
export const CORE_CODE = {
  'repositories/repository-basics': ['find-user-by-id', 'tag-repository'],
  'orm-concepts/identity-map': ['identity-map-class', 'deduping-loader'],
  'transactions-lifecycle/cross-repo-transactions': ['nested-tx-runner', 'kv-transaction'],
};

// ---------- Retrieval openers (owner ideas from earlier courses) ----------

const quizSqliteGivesCopies = retrieve('fullstack-crud/data-layer/repository-boundary', quiz({
  slug: 'quiz-sqlite-gives-copies',
  title: 'Copies over SQLite',
  prompt: 'In Full-Stack CRUD your array-backed repository returned `{ ...row }` copies so callers could not edit the store. Over SQLite, `stmt.get(id)` builds a fresh object on every call. What does the repository still have to do with that object?',
  options: [
    'Map it to the domain shape (camelCase keys, real booleans) before returning it',
    'Copy it with `{ ...row }` so callers cannot edit the table',
    'Nothing: return the row exactly as the driver gives it',
    'Freeze it so a later UPDATE cannot change the caller\'s copy',
  ],
  answer: 0,
  hints: ['Which part of the repository boundary does a fresh driver object not give you?'],
  explanation: 'The copy rule exists so callers can never reach stored state, and a database already guarantees that: each read builds new objects. The other half of the boundary is still the repository\'s job: callers must not see the storage shape (`display_name`, `is_admin: 1`, a null prototype), so the row is mapped.',
  skills: ['design-patterns'],
}));

const outputRowToResponse = retrieve('arrays-objects/data-shaping/rows-to-dto', outputEx({
  slug: 'output-row-to-response',
  title: 'Spread or map?',
  prompt: 'The row below is shaped like what `node:sqlite` returns. Predict exactly what this prints.',
  code: code`
    const row = Object.assign(Object.create(null), { id: 1, email: 'ada@example.com', display_name: 'Ada', password_hash: 'x9$k', is_admin: 1 });
    const spread = { ...row };
    const mapped = { id: row.id, displayName: row.display_name, isAdmin: row.is_admin === 1 };
    console.log(Object.keys(spread).length, 'password_hash' in spread);
    console.log(JSON.stringify(mapped));
    console.log(Object.keys(mapped).join(','));
  `,
  hints: ['Spreading copies every own column, wanted or not.'],
  explanation: 'Spreading the row copies all five columns, including `password_hash`, into whatever you return. The explicit object literal picks, renames and converts fields, so a column added later stays private until someone maps it. That is the rows-to-DTO rule from Arrays & Objects, applied at the repository boundary.',
  skills: ['data-transformation'],
}));

const quizSpreadCopies = retrieve('arrays-objects/data-shaping/immutable-update-recipes', quiz({
  slug: 'quiz-spread-copies',
  title: 'What a spread copies',
  prompt: 'A builder method returns `make({ ...state, wheres: [...state.wheres, w] })`. Which parts does the new state share with the old one?',
  options: [
    'Only the condition objects inside `wheres`',
    'Nothing at all: spread makes a deep copy',
    'The `wheres` array, so a push on one shows in both',
    'Every property, because spread copies the reference to `state`',
  ],
  answer: 0,
  hints: ['Spread copies one level. Which level was spread twice?'],
  explanation: 'The outer object and the `wheres` array are both new, so adding to one builder never changes another. The individual condition objects are shared, which is safe because no builder method mutates them: copy every level you change, share the levels you do not.',
  skills: ['immutability'],
}));

const quizUowRollback = retrieve('fullstack-crud/data-layer/transactions-and-versions', quiz({
  slug: 'quiz-uow-rollback',
  title: 'All or nothing',
  prompt: 'Inside one transaction, the second of three INSERTs violates a constraint, and the helper rolls back and rethrows. What does the database contain afterwards?',
  options: [
    'None of the three rows: the ROLLBACK undoes the first insert too',
    'Only the first row, which ran before the failure',
    'The first and third rows; only the bad one is skipped',
    'All three, with the second stored as NULL values',
  ],
  answer: 0,
  hints: ['A transaction is all or nothing.'],
  explanation: 'The ROLLBACK discards the first insert, and the third never runs because the error propagates. That atomicity is what this lesson relies on: the question here is only which code opens the transaction when the writes live in different repositories.',
  skills: ['sql-transactions'],
}));

const quizEditApplied = retrieve('fullstack-crud/data-layer/versioned-migrations', quiz({
  slug: 'quiz-edit-applied-migration',
  title: 'A mistake in an applied migration',
  prompt: 'Migration `003_add_views` ran in production last week. You notice its new column should have had `DEFAULT 0`. What do you ship?',
  options: [
    'A new migration 004 that changes the column default',
    'An edited 003, since the ledger shows it already ran',
    'An edited 003 plus a note to rerun it everywhere',
    'A manual ALTER run in production, outside the migrations',
  ],
  answer: 0,
  hints: ['Which environments have already executed 003?'],
  explanation: 'Applied migrations are history: production, staging and every teammate already ran the old 003, so editing it makes fresh databases differ from old ones. A new migration moves every environment forward the same way. The runner you build here enforces this with checksums.',
  skills: ['schema-design'],
}));

/** Existing items that become retrievals (wrapped and moved to the top of their lesson). */
export const RETRIEVE = {
  'repositories/data-mappers': { 'memory-user-repo': 'fullstack-crud/data-layer/repository-boundary' },
  'n-plus-one/detecting-n-plus-one': { 'output-query-log': 'performance-caching/measuring-cost/n-plus-one' },
  'n-plus-one/batching-eager-loading': { 'posts-with-authors-preload': 'performance-caching/measuring-cost/n-plus-one' },
  'n-plus-one/orm-n-plus-one': { 'estimate-resolver-queries': 'performance-caching/measuring-cost/n-plus-one' },
};

const quizShortTransaction = retrieve('sql-advanced/transactions-upserts/short-atomic-transactions', quiz({
  slug: 'quiz-network-inside-transaction',
  title: 'A slow call inside the transaction',
  prompt: 'A checkout service runs `BEGIN`, updates the order and the stock rows, then awaits the payment provider (about 2 seconds) before `COMMIT`. What goes wrong under load?',
  options: [
    'Other writers wait on its locks for the whole provider call',
    'The provider call is rolled back with the rows if COMMIT fails',
    'SQLite commits automatically after one second of inactivity',
    'Nothing, as long as the provider call itself succeeds',
  ],
  answer: 0,
  hints: ['What does the transaction hold while it waits?'],
  explanation: 'A transaction holds its locks (in SQLite, the single write lock) until COMMIT, so every other writer waits for the slow network call, and a database cannot undo a charge at the provider. Keep transactions short: call the provider before or after, and record the outcome in its own short transaction.',
  skills: ['sql-transactions', 'reliability'],
}));

// ---------- Items absorbed from design-patterns (26) data-access ----------

const outputSqliteRunInfo = outputEx({
  slug: 'output-sqlite-run-info',
  title: 'What node:sqlite hands back',
  prompt: 'The values below are shaped like what `node:sqlite` returns from `run()` and `get()`. Predict exactly what the mapping code prints.',
  code: code`
    const info = { changes: 1, lastInsertRowid: 7 };
    const row = Object.assign(Object.create(null), { id: 7, title: 'write tests', done: 0 });
    console.log(info.changes === 1, row.done, typeof row.done);
    console.log(Object.getPrototypeOf(row), 'toString' in row);
    const task = { id: row.id, title: row.title, done: row.done === 1 };
    console.log(JSON.stringify(task), Object.getPrototypeOf(task) === Object.prototype);
  `,
  hints: ['SQLite has no boolean type.', '`Object.create(null)` makes an object without a prototype.'],
  explanation: '`run()` reports `changes` and `lastInsertRowid` (numbers by default; a statement set to read BigInts returns `bigint`, so `Number(...)` is a cheap guard). Rows have a null prototype and store booleans as 0/1, which is why the repository maps every row into a plain object with a real boolean before anyone else sees it.',
  skills: ['data-transformation'],
});

const reviewRepositoryPr = reviewEx({
  slug: 'review-repository-pr',
  title: 'Review: three new repository methods',
  prompt: 'This PR adds `findByEmail`, `create` and `rename` to the user repository. Flag every problem and tag it.',
  before: code`
    export function createUserRepo(db) {
      const byId = db.prepare('SELECT * FROM users WHERE id = ?');
      return {
        findById(id) {
          const row = byId.get(id);
          return row === undefined ? null : toUser(row);
        },
      };
    }
  `,
  after: code`
    export function createUserRepo(db) {
      const byId = db.prepare('SELECT * FROM users WHERE id = ?');
      return {
        findById(id) {
          const row = byId.get(id);
          return row === undefined ? null : toUser(row);
        },
        findByEmail(email) {
          const row = db.prepare(\`SELECT * FROM users WHERE email = '\${email}'\`).get();
          return row;
        },
        create(input, now) {
          const cols = Object.keys(input).join(', ');
          const marks = Object.keys(input).map(() => '?').join(', ');
          const info = db.prepare('INSERT INTO users (' + cols + ', created_at) VALUES (' + marks + ', ?)').run(...Object.values(input), now);
          return toUser(byId.get(info.lastInsertRowid));
        },
        rename(id, name) {
          db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(name, id);
          return true;
        },
      };
    }
  `,
  issues: [
    { match: "WHERE email = '${email}'", category: 'security', note: 'The email is pasted into the SQL text: injection, and an apostrophe crashes the query. Use `WHERE email = ?` and pass the value.' },
    { match: 'return row;', category: 'bug', note: 'The raw row leaks `display_name`, `is_admin: 1` and `undefined` for a missing user. Map it with `toUser` and return `null` when it is missing.' },
    { match: 'const cols = Object.keys(input)', category: 'security', note: 'Column names come from the request body: `{ is_admin: 1 }` makes an admin (mass assignment), and a crafted key is SQL text. List the insertable columns in code.' },
    { match: 'return true;', category: 'bug', note: '`rename` reports success for an id that does not exist. Return `run(...).changes === 1`.' },
  ],
  tier: 'core',
  skills: ['injection-defense', 'design-patterns'],
  hints: ['For each new method, ask what the caller receives and what the request controls.', 'There are four problems.'],
  explanation: 'Each method breaks one of the repository\'s jobs: parameterized SQL, mapped results with one not-found value, columns chosen by code, and honest results from `changes`.',
});

const NOTES_DDL = 'CREATE TABLE notes (id INTEGER PRIMARY KEY, title TEXT NOT NULL); CREATE TABLE note_tags (note_id INTEGER NOT NULL REFERENCES notes(id), tag TEXT NOT NULL CHECK (length(tag) > 0), PRIMARY KEY (note_id, tag));';
const NOTES = `const { DatabaseSync } = await import('node:sqlite');\nconst db = new DatabaseSync(':memory:');\ndb.exec(${JSON.stringify(NOTES_DDL)});\n`;

const noteRepoAggregate = codeEx({
  slug: 'note-repo-aggregate',
  title: 'A repository over two tables',
  prompt: 'The tests create these tables in a real SQLite database: `' + NOTES_DDL + '`. A note\'s domain shape is `{ id, title, tags: string[] }` with tags sorted and unique; callers never see `note_tags`.\n\nExport `createNoteRepo(db)` returning:\n\n' +
    '- `create({ title, tags = [] })`: insert the note and one `note_tags` row per distinct tag **inside one transaction** (`BEGIN`/`COMMIT`; on error `ROLLBACK` and rethrow), so a failing tag (an empty tag violates the CHECK) leaves no note behind. Return the note.\n' +
    '- `findById(id)`: the note with its tags, or `null`.\n' +
    '- `findByTag(tag)`: notes that have the tag, ordered by id, each with **all** its tags.',
  starter: 'export function createNoteRepo(db) {\n  // your code here\n}\n',
  solution: code`
    export function createNoteRepo(db) {
      const tagsFor = db.prepare('SELECT tag FROM note_tags WHERE note_id = ? ORDER BY tag');
      const byId = db.prepare('SELECT id, title FROM notes WHERE id = ?');
      const toNote = (r) => (r ? { id: r.id, title: r.title, tags: tagsFor.all(r.id).map((t) => t.tag) } : null);
      return {
        create({ title, tags = [] }) {
          db.exec('BEGIN');
          try {
            const id = Number(db.prepare('INSERT INTO notes (title) VALUES (?)').run(title).lastInsertRowid);
            const addTag = db.prepare('INSERT INTO note_tags (note_id, tag) VALUES (?, ?)');
            for (const tag of new Set(tags)) addTag.run(id, tag);
            db.exec('COMMIT');
            return toNote(byId.get(id));
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        },
        findById: (id) => toNote(byId.get(id)),
        findByTag: (tag) =>
          db.prepare('SELECT n.id, n.title FROM notes n JOIN note_tags t ON t.note_id = n.id WHERE t.tag = ? ORDER BY n.id').all(tag).map(toNote),
      };
    }
  `,
  tests: [
    t('create with sorted, distinct tags', `${has('createNoteRepo')}${NOTES}
      const r = mod.createNoteRepo(db);
      assert.deepStrictEqual(r.create({ title: 'Patterns', tags: ['js', 'design', 'js'] }), { id: 1, title: 'Patterns', tags: ['design', 'js'] });
      assert.deepStrictEqual(r.findById(1), { id: 1, title: 'Patterns', tags: ['design', 'js'] });
      assert.strictEqual(r.findById(2), null);`),
    t('a failing tag rolls back the note', `${has('createNoteRepo')}${NOTES}
      const r = mod.createNoteRepo(db);
      assert.throws(() => r.create({ title: 'Broken', tags: ['ok', ''] }));
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n, 0);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM note_tags').get().n, 0);
      assert.deepStrictEqual(r.create({ title: 'Next' }), { id: 1, title: 'Next', tags: [] }, 'the connection is usable after the rollback');`),
    t('findByTag returns every tag of each note', `${has('createNoteRepo')}${NOTES}
      const r = mod.createNoteRepo(db);
      r.create({ title: 'a', tags: ['x', 'y'] }); r.create({ title: 'b', tags: ['y'] }); r.create({ title: 'c', tags: ['z'] });
      assert.deepStrictEqual(r.findByTag('y'), [{ id: 1, title: 'a', tags: ['x', 'y'] }, { id: 2, title: 'b', tags: ['y'] }]);
      assert.deepStrictEqual(r.findByTag('none'), []);`),
    t('tags and notes are ordered by ORDER BY, not by the scan', `${has('createNoteRepo')}${NOTES}
      const r = mod.createNoteRepo(db);
      r.create({ title: 'a', tags: ['b', 'a', 'c'] }); r.create({ title: 'b', tags: ['a'] });
      db.exec('PRAGMA reverse_unordered_selects = ON');
      assert.deepStrictEqual(r.findById(1).tags, ['a', 'b', 'c']);
      assert.deepStrictEqual(r.findByTag('a').map((n) => n.id), [1, 2]);`),
  ],
  hints: ['Wrap the inserts in BEGIN ... COMMIT with ROLLBACK in a catch block.', 'Deduplicate tags with a Set; read them back with ORDER BY tag.'],
  explanation: 'The mapper here assembles an aggregate from two tables: callers see `tags: string[]` and never the join table. The transaction keeps the aggregate consistent, so a note never exists with half its tags. (Absorbed from the archived Design Patterns course.)',
  skills: ['data-transformation', 'sql-transactions'],
});

const PRODUCTS_DDL = 'CREATE TABLE products (id INTEGER PRIMARY KEY, sku TEXT NOT NULL UNIQUE, name TEXT NOT NULL, price_cents INTEGER NOT NULL CHECK (price_cents > 0)); CREATE TABLE import_log (id INTEGER PRIMARY KEY, count INTEGER NOT NULL);';
const PRODUCTS = `const { DatabaseSync } = await import('node:sqlite');\nconst db = new DatabaseSync(':memory:');\ndb.exec(${JSON.stringify(PRODUCTS_DDL)});\n`;

const importProducts = codeEx({
  slug: 'import-products',
  title: 'An all-or-nothing CSV import',
  prompt: 'Tables: `' + PRODUCTS_DDL + '`. Export `importProducts(db, dtos)` where each DTO is `{ sku, name, price }` from a CSV upload (price is a decimal **string** like `"4.50"`).\n\n' +
    '- Map each DTO to a row: sku trimmed and uppercased, name trimmed, `price_cents = Math.round(Number(price) * 100)`.\n' +
    '- Validate **before writing anything**: sku and name must be non-empty and the price a finite number above 0; otherwise return `{ ok: false, index, error: "invalid row" }` for the first bad DTO and write nothing.\n' +
    '- Then insert every row plus one `import_log (count)` row in a single transaction. If the database rejects an insert (for example a duplicate sku), roll everything back and return `{ ok: false, index, error: "conflict" }` with the failing DTO\'s index.\n' +
    '- On success return `{ ok: true, count }`.',
  starter: 'export function importProducts(db, dtos) {\n  // your code here\n}\n',
  solution: code`
    export function importProducts(db, dtos) {
      const rows = [];
      for (let i = 0; i < dtos.length; i++) {
        const d = dtos[i];
        const sku = String(d.sku ?? '').trim().toUpperCase();
        const name = String(d.name ?? '').trim();
        const price = Number(d.price);
        if (!sku || !name || !Number.isFinite(price) || price <= 0) return { ok: false, index: i, error: 'invalid row' };
        rows.push({ sku, name, price_cents: Math.round(price * 100) });
      }
      const insert = db.prepare('INSERT INTO products (sku, name, price_cents) VALUES (?, ?, ?)');
      db.exec('BEGIN');
      let i = 0;
      try {
        for (; i < rows.length; i++) insert.run(rows[i].sku, rows[i].name, rows[i].price_cents);
        db.prepare('INSERT INTO import_log (count) VALUES (?)').run(rows.length);
        db.exec('COMMIT');
        return { ok: true, count: rows.length };
      } catch {
        db.exec('ROLLBACK');
        return { ok: false, index: i, error: 'conflict' };
      }
    }
  `,
  tests: [
    t('imports and logs', `${has('importProducts')}${PRODUCTS}
      assert.deepStrictEqual(mod.importProducts(db, [{ sku: ' tea-1 ', name: ' Green Tea ', price: '4.50' }, { sku: 'mug-2', name: 'Mug', price: '19.99' }]), { ok: true, count: 2 });
      assert.deepStrictEqual(db.prepare('SELECT sku, name, price_cents FROM products ORDER BY id').all().map((r) => ({ ...r })), [{ sku: 'TEA-1', name: 'Green Tea', price_cents: 450 }, { sku: 'MUG-2', name: 'Mug', price_cents: 1999 }]);
      assert.equal(db.prepare('SELECT count FROM import_log').get().count, 2);`),
    t('an invalid DTO writes nothing', `${has('importProducts')}${PRODUCTS}
      assert.deepStrictEqual(mod.importProducts(db, [{ sku: 'a', name: 'A', price: '1' }, { sku: 'b', name: 'B', price: 'abc' }, { sku: '', name: 'C', price: '1' }]), { ok: false, index: 1, error: 'invalid row' });
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM products').get().n, 0);
      assert.deepStrictEqual(mod.importProducts(db, [{ sku: 'z', name: 'Z', price: '0' }]), { ok: false, index: 0, error: 'invalid row' });
      assert.deepStrictEqual(mod.importProducts(db, [{ sku: 'y', name: 'Y', price: '0.01' }]), { ok: true, count: 1 }, 'one cent is a valid price');`),
    t('a duplicate sku rolls back the whole import', `${has('importProducts')}${PRODUCTS}
      db.exec("INSERT INTO products (sku, name, price_cents) VALUES ('OLD', 'Old', 100)");
      assert.deepStrictEqual(mod.importProducts(db, [{ sku: 'new', name: 'New', price: '2' }, { sku: 'old', name: 'Clash', price: '3' }]), { ok: false, index: 1, error: 'conflict' });
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM products').get().n, 1);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM import_log').get().n, 0);
      assert.deepStrictEqual(mod.importProducts(db, [{ sku: 'new', name: 'New', price: '2' }]), { ok: true, count: 1 });`),
  ],
  hints: ['Two phases: map and validate everything, then write everything in one transaction.', 'Keep the loop index outside the `try` so the `catch` can report which DTO failed.'],
  explanation: 'A bulk import is a unit of work: cheap validation first, then every write plus the audit row as one transaction. A half-imported catalog is worse than a rejected file, because the user cannot simply fix the CSV and retry. (Absorbed from the archived Design Patterns course.)',
  skills: ['sql-transactions', 'crud-validation'],
});

// ---------- Core new-format items ----------

const traceIdentitySession = await traceStateEx({
  slug: 'trace-identity-session',
  title: 'Trace a session\'s identity map',
  prompt: 'Work out the values at each checkpoint. Type them as JavaScript literals: `2`, `"users:1"`, `null`, `true`.',
  code: code`
    let queries = 0;
    const rows = { 1: { id: 1, name: 'Ada' }, 2: { id: 2, name: 'Grace' } };
    const load = (id) => { queries++; return rows[id] ? { ...rows[id] } : null; };
    function createSession() {
      const map = new Map();
      return {
        find(id) {
          const key = 'users:' + String(id);
          if (map.has(key)) return map.get(key);
          const user = load(id);
          if (user) map.set(key, user);
          return user;
        },
      };
    }
    const session = createSession();
    const a = session.find(1);
    const b = session.find('1');
    const missing = session.find(3);
    const again = session.find(3);
    a.name = 'Countess';
    console.log(b.name, a === b, queries, again);
  `,
  probes: { 9: ['key', 'map.size'], 19: ['queries', 'a === b'], 21: ['queries', 'missing'], 22: ['b.name'] },
  ask: [{ line: 9, visit: 2 }, { line: 19 }, { line: 21 }, { line: 22 }],
  explanation: 'The string key makes `find(1)` and `find("1")` the same entry, so the second call is a hit: one query, one shared object, and the rename is visible through `b`. A missing row is not stored, so each lookup of id 3 queries again; that is deliberate, because the row could be inserted later in the request.',
  tier: 'core',
  skills: ['caching', 'code-reading'],
});

const reviewCloseAccount = reviewEx({
  slug: 'review-close-account',
  title: 'Review: closing an account',
  prompt: 'This module closes an account across three repositories, and a second function also emails the user. Flag every problem and tag it.',
  code: code`
    export function closeAccount(db, repos, userId, now) {
      return withTransaction(db, () => {
        repos.comments.anonymize(userId);
        repos.posts.unpublish(userId);
        repos.users.softDelete(userId, now);
      });
    }

    export const usersRepo = (db) => ({
      softDelete(userId, now) {
        db.exec('BEGIN');
        db.prepare('UPDATE users SET deleted_at = ? WHERE id = ?').run(now, userId);
        db.exec('COMMIT');
      },
    });

    export function withTransaction(db, work) {
      db.exec('BEGIN');
      try {
        const result = work();
        db.exec('COMMIT');
        return result;
      } catch (err) {
        db.exec('ROLLBACK');
        return null;
      }
    }

    export async function closeAndNotify(db, repos, mailer, userId, now) {
      return withTransaction(db, async () => {
        repos.users.softDelete(userId, now);
        await mailer.sendGoodbye(userId);
      });
    }
  `,
  issues: [
    { lines: [11, 13], category: 'bug', note: 'The repository opens and commits its own transaction. Inside `closeAccount` that is a nested BEGIN (SQLite throws), and on its own it commits independently of the other steps. Repositories run statements; the use case owns the transaction.' },
    { match: 'return null;', category: 'bug', note: 'The error is swallowed after the rollback, so the caller believes the account was closed. Rethrow it.' },
    { match: 'async () =>', category: 'bug', note: 'An async callback returns a promise at its first `await`, so the synchronous helper commits immediately and a failure in `sendGoodbye` rolls nothing back. Commit first, then send the email (or queue it).' },
  ],
  tier: 'core',
  skills: ['sql-transactions', 'code-reading'],
  hints: ['Who runs BEGIN, and how many times, when `closeAccount` runs?', 'What does the caller see when step three fails?'],
  explanation: 'Each problem breaks the same rule from a different side: one business operation, one transaction, opened by the use case, with errors that reach the caller and no slow side effects inside it.',
});

const ADDED_FRONT = {
  'repositories/repository-basics': [quizSqliteGivesCopies],
  'repositories/data-mappers': [outputRowToResponse],
  'query-builders/builder-core': [quizSpreadCopies],
  'transactions-lifecycle/cross-repo-transactions': [quizUowRollback, quizShortTransaction],
  'transactions-lifecycle/migrations-seeding': [quizEditApplied],
};

const ADDED = {
  'repositories/repository-basics': [outputSqliteRunInfo, reviewRepositoryPr],
  'repositories/data-mappers': [noteRepoAggregate],
  'orm-concepts/identity-map': [traceIdentitySession],
  'orm-concepts/unit-of-work': [importProducts],
  'transactions-lifecycle/cross-repo-transactions': [reviewCloseAccount],
};

// ---------- Stronger tests (mutation survivors) ----------

/** Rows without ORDER BY come back in scan order; PRAGMA reverse_unordered_selects reverses it, so a missing ORDER BY shows. */
const orderTest = (fn, call) => t('the order comes from ORDER BY, not from the table scan', `${has(fn)}${DB}
  const run = (reverse) => { const d = fresh(); if (reverse) d.exec('PRAGMA reverse_unordered_selects = ON'); return JSON.stringify(${call}); };
  assert.equal(run(true), run(false), 'without ORDER BY, SQLite may return rows in any order (PRAGMA reverse_unordered_selects = ON shows it)');`);

export const EXTRA_TESTS = {
  'n-plus-one/batching-eager-loading/batch-loader-challenge': [t('a full last chunk sends no extra empty batch', `${has('createBatchLoader')}
    const calls = [];
    const l = mod.createBatchLoader(async (keys) => { calls.push(keys); return keys.map((k) => k + 1); }, { maxBatchSize: 2 });
    assert.deepStrictEqual(await Promise.all([l.load(1), l.load(2), l.load(3), l.load(4)]), [2, 3, 4, 5]);
    assert.deepStrictEqual(calls, [[1, 2], [3, 4]]);`)],
  'n-plus-one/batching-eager-loading/posts-with-authors-preload': [
    t('a single live post still gets its author', `${has('listPostsWithAuthors')}${DB}${SPY}
      db.exec("UPDATE posts SET deleted_at = '2026-07-01T00:00:00Z' WHERE id <> 2");
      assert.deepStrictEqual(mod.listPostsWithAuthors(spy(db)), [{ id: 2, title: 'Compilers for Everyone', author: { id: 2, displayName: 'Grace Hopper' } }]);`),
    orderTest('listPostsWithAuthors', 'mod.listPostsWithAuthors(d)'),
  ],
  'n-plus-one/batching-eager-loading/stitch-has-many': [t('frozen inputs stay untouched; parents are new objects', `${has('stitchHasMany')}
    const parents = Object.freeze([Object.freeze({ id: 1 }), Object.freeze({ id: 2 })]);
    const kids = Object.freeze([Object.freeze({ id: 9, pid: 2 })]);
    const out = mod.stitchHasMany(parents, kids, 'pid', 'items');
    assert.deepStrictEqual(out, [{ id: 1, items: [] }, { id: 2, items: [{ id: 9, pid: 2 }] }]);
    assert.notStrictEqual(out[0], parents[0], 'return new parent objects');`)],
  'orm-concepts/identity-map/session-identity-challenge': [t('findAll leaves a frozen id list untouched', `${has('createSession')}${DB}
    const session = mod.createSession(db, { tables: ['users'] });
    const got = session.findAll('users', Object.freeze([2, '2', 1]));
    assert.deepStrictEqual(got.map((u) => u.id), [2, 1]);`)],
  'orm-concepts/lazy-loading/eager-or-lazy': [orderTest('listPosts', "mod.listPosts(d, { include: ['author'] })")],
  'orm-concepts/lazy-loading/lazy-relations-challenge': [orderTest('createPostRepo', 'mod.createPostRepo(d).findPost(1).comments')],
  'orm-concepts/unit-of-work/change-tracker': [t('one changed field makes an entity dirty', `${has('createChangeTracker')}
    const tr = mod.createChangeTracker();
    const u = { id: 1, name: 'A', email: 'a@x.io' };
    tr.track(u);
    u.name = 'B';
    assert.equal(tr.isDirty(u), true);`)],
  'orm-concepts/unit-of-work/session-flush-challenge': [t('an explicit id is inserted as given', `${has('createSession')}${DB}
    const session = mod.createSession(db);
    const c = { id: 50, post_id: 1, author_id: 2, body: 'pinned', deleted_at: null };
    session.add('comments', c);
    assert.deepStrictEqual(session.flush(), { inserted: 1, updated: 0, deleted: 0 });
    assert.equal(db.prepare('SELECT body FROM comments WHERE id = 50').get()?.body, 'pinned');
    assert.equal(c.id, 50);`)],
  'query-builders/builder-advanced/compile-query-spec': [t('one-child groups, malformed groups, limit 1', `${has('compileQuery')}
    const schema = { posts: ['id', 'status', 'views'] };
    assert.throws(() => mod.compileQuery({ table: 'posts', where: { and: {} } }, schema), undefined, 'a group must hold an array');
    assert.deepStrictEqual(mod.compileQuery({ table: 'posts', select: ['id'], where: { and: [{ or: [['status', '=', 'draft']] }, ['views', '>', 1]] }, limit: 1 }, schema),
      { sql: 'SELECT id FROM posts WHERE status = ? AND views > ? LIMIT ?', params: ['draft', 1, 1] });`)],
  'query-builders/builder-advanced/search-posts-json': [orderTest('searchPosts', "mod.searchPosts(d, { tag: 'history' })")],
  'query-builders/builder-core/find-posts': [orderTest('findPosts', 'mod.findPosts(d)')],
  'query-builders/builder-core/query-builder-allowlist': [t('limit 1 and offset 0 are valid; where() leaves its builder alone', `${has('createQuery')}
    const posts = mod.createQuery('posts', { columns: ['id', 'title'] });
    assert.deepStrictEqual(posts.limit(1).offset(0).toSQL(), { sql: 'SELECT id, title FROM posts LIMIT ? OFFSET ?', params: [1, 0] });
    assert.throws(() => posts.limit(0));
    assert.throws(() => posts.offset(-1));
    const base = posts.where('id', '>', 1);
    base.where('title', '=', 'x');
    assert.deepStrictEqual(base.toSQL(), { sql: 'SELECT id, title FROM posts WHERE id > ?', params: [1] });
    const frozen = mod.createQuery('posts', Object.freeze({ columns: Object.freeze(['id', 'title']) }));
    assert.deepStrictEqual(frozen.select('title').orderBy('id', 'desc').toSQL(), { sql: 'SELECT title FROM posts ORDER BY id DESC', params: [] }, 'a frozen allowlist works: the builder never writes to it');`)],
  'repositories/data-mappers/to-row-patch': [t('frozen inputs stay untouched; the result is a new object', `${has('toRowPatch')}
    const patch = Object.freeze({ displayName: 'Ada', tags: Object.freeze(['x']) });
    const cols = Object.freeze({ displayName: 'display_name', tags: 'tags' });
    const got = mod.toRowPatch(patch, cols);
    assert.deepStrictEqual(got, { display_name: 'Ada', tags: '["x"]' });
    assert.notStrictEqual(got, patch);`)],
  'query-builders/builder-core/select-builder': [t('limit 1 is valid; columns and orders are copied', `${has('select')}
    assert.deepStrictEqual(mod.select('posts').limit(1).toSQL(), { sql: 'SELECT * FROM posts LIMIT ?', params: [1] });
    const cols = ['id'];
    const b = mod.select('posts', cols);
    cols.push('title');
    assert.equal(b.toSQL().sql, 'SELECT id FROM posts', 'copy the columns array you were given');
    const base = mod.select('posts').orderBy('id');
    base.orderBy('views', 'desc');
    assert.equal(base.toSQL().sql, 'SELECT * FROM posts ORDER BY id ASC', 'orderBy() must not change the builder it was called on');`)],
  'query-builders/builder-core/update-builder': [t('set() and toSQL() never change an existing builder', `${has('updateQuery')}
    const posts = mod.updateQuery('posts', { columns: ['id', 'status'] });
    const a = posts.set('status', 'a').where('id', 1);
    a.set('status', 'b');
    const expected = { sql: 'UPDATE posts SET status = ? WHERE id = ?', params: ['a', 1] };
    assert.deepStrictEqual(a.toSQL(), expected);
    assert.deepStrictEqual(a.toSQL(), expected, 'calling toSQL() twice gives the same result');`)],
  'repositories/data-mappers/update-user-patch': [t('an unknown key throws even when its value is undefined', `${has('updateUser')}${DB}
    assert.throws(() => mod.updateUser(db, 1, { createdAt: undefined }));`)],
  'transactions-lifecycle/cross-repo-transactions/merge-accounts': [t('a failure after the first writes rolls them back', `${has('mergeAccounts')}${DB}
    db.exec("CREATE TRIGGER keep_grace BEFORE DELETE ON users WHEN old.id = 2 BEGIN SELECT RAISE(ABORT, 'user 2 is locked'); END;");
    assert.throws(() => mod.mergeAccounts(db, 1, 2), /locked/);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM posts WHERE author_id = 2').get().n, 2, 'the moved posts roll back');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments WHERE author_id = 2').get().n, 2, 'the moved comments roll back');`)],
  'transactions-lifecycle/soft-deletes-scopes/list-posts-trashed': [orderTest('listPostIds', "mod.listPostIds(d, { trashed: 'with' })")],
  'transactions-lifecycle/soft-deletes-scopes/scoped-repo-challenge': [t('orderBy() leaves its query alone; the purge cutoff is exclusive', `${has('createScopedRepo')}${DB}
    const repo = mod.createScopedRepo(db, { table: 'posts', columns: ['id', 'views'], scopes: {} });
    const base = repo.query();
    const sorted = base.orderBy('views', 'desc');
    assert.deepStrictEqual(sorted.all().map((r) => r.id), [2, 4, 1, 6, 3]);
    assert.deepStrictEqual(base.orderBy('id').all().map((r) => r.id), [1, 2, 3, 4, 6], 'the views order must not leak into the base query');
    assert.equal(base.count(), 5);
    assert.equal(repo.purge('2026-06-01T00:00:00Z'), 0, 'a row deleted exactly at the cutoff stays');
    assert.equal(repo.purge('2026-06-01T00:00:01Z'), 1);
    const frozen = mod.createScopedRepo(db, Object.freeze({ table: 'posts', columns: Object.freeze(['id']), scopes: Object.freeze({ mine: () => ({ sql: 'author_id = ?', params: [1] }) }) }));
    assert.deepStrictEqual(frozen.query().scope('mine').orderBy('id').all(), [{ id: 1 }, { id: 3 }], 'frozen options work: the repository never writes to them');`)],
  'transactions-lifecycle/soft-deletes-scopes/soft-delete-repo': [
    t('onlyTrashed is ascending; the purge cutoff is exclusive', `${has('createSoftDeleteRepo')}${DB}
      const posts = mod.createSoftDeleteRepo(db, 'posts');
      posts.remove(1, '2026-07-01T00:00:00Z');
      db.exec('PRAGMA reverse_unordered_selects = ON');
      assert.deepStrictEqual(posts.onlyTrashed().map((p) => p.id), [1, 5]);
      const comments = mod.createSoftDeleteRepo(db, 'comments');
      assert.equal(comments.purge('2026-06-02T00:00:00Z'), 0, 'a row deleted exactly at the cutoff stays');
      assert.equal(comments.purge('2026-06-02T00:00:01Z'), 1);`),
  ],
  'transactions-lifecycle/soft-deletes-scopes/undo-trash': [t('exactly ttlMs after removal the item is not purged yet', `${has('createTrash')}
    const trash = mod.createTrash([{ id: 'a' }, { id: 'b' }], { ttlMs: 100 });
    trash.remove('a', 0);
    assert.deepStrictEqual(trash.purge(100), []);
    assert.deepStrictEqual(trash.purge(101), ['a']);`)],
};

/** Adds the explain-backs and new items, marks the core picks, wraps the retrievals and adds tests (mutates and returns the course). */
export function applyCoreShape(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    if (ADDED_FRONT[key]) l.exercises = [...ADDED_FRONT[key], ...l.exercises];
    if (ADDED[key]) l.exercises = [...l.exercises, ...ADDED[key]];
    if (EXPLAIN_BACKS[key]) l.exercises = [...l.exercises, EXPLAIN_BACKS[key]];
    for (const slug of CORE_CODE[key] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`data-access: no exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`${key}/${ex.id}`); }
    }
    const wraps = RETRIEVE[key];
    if (wraps) l.exercises = l.exercises.map((e) => (wraps[e.id] ? retrieve(wraps[e.id], e) : e));
    if (l.exercises.some((e) => e.retrieves)) l.exercises = [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)];
    const seen = new Set();
    for (const e of l.exercises) {
      if (seen.has(e.id)) throw new Error(`data-access: duplicate slug ${key}/${e.id}`);
      seen.add(e.id);
    }
  }
  const unused = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (unused.length) throw new Error(`data-access: EXTRA_TESTS for unknown exercises: ${unused.join(', ')}`);
  return course;
}
