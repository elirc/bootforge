import { lesson, quiz, codeEx, code } from '../_lib.mjs';
import {
  mutationEx,
  returningEx,
  SETTINGS_SEED,
  SETTINGS_MD,
  VISITS_SEED,
  VISITS_MD,
  SCORES_SEED,
  SCORES_MD,
  CONTACTS_SEED,
  CONTACTS_MD,
  STOCK_SEED,
  STOCK_MD,
} from './_sql.mjs';

export default lesson(
  'upserts',
  'UPSERT: ON CONFLICT Done Right',
  `
## "Insert, unless it exists — then update"

Settings, counters, sync jobs: half of real-world writes are "create or update, whichever applies". Doing it as SELECT-then-INSERT-or-UPDATE is two round trips and a race condition. SQL has a word for the whole thing — **UPSERT**:

\`\`\`sql
INSERT INTO settings (key, value) VALUES (?, ?)
ON CONFLICT (key) DO UPDATE SET value = excluded.value;
\`\`\`

Line by line: the INSERT runs normally when the key is new. When it collides with the UNIQUE/PRIMARY KEY named in \`ON CONFLICT (key)\`, instead of throwing, SQLite executes the DO UPDATE **on the existing row**. Inside it, \`excluded\` is a pseudo-table holding the row you *tried* to insert — \`excluded.value\` is the incoming value, plain \`value\` the stored one. That distinction powers patterns like counters (\`SET hits = hits + 1\`) and conditional updates (\`DO UPDATE ... WHERE excluded.high_score > high_score\`).

Know the alternatives to recognize them: \`ON CONFLICT DO NOTHING\` and the older \`INSERT OR IGNORE\` skip duplicates silently. **\`INSERT OR REPLACE\` is not an upsert** — it *deletes* the conflicting row and inserts a fresh one: a new \`id\`, every column not supplied reset, and \`ON DELETE CASCADE\` fired at the children. Upsert updates in place and keeps identity.

### Common mistakes

- Reaching for OR REPLACE because it is shorter — then foreign keys cascade-delete and the row's id silently changes.
- Writing \`SET value = value\` (the old value!) when \`excluded.value\` was meant.
- Forgetting ON CONFLICT targets a UNIQUE or PRIMARY KEY column set — without such a constraint there is no conflict to catch.
`,
  [
    quiz({
      slug: 'quiz-excluded',
      prompt: 'In `ON CONFLICT (key) DO UPDATE SET value = excluded.value`, what exactly is `excluded`?',
      options: [
        'A pseudo-table holding the row the INSERT attempted, so excluded.value is the incoming value and bare value the stored one',
        'The row that was deleted to make room',
        'A keyword meaning NULL',
        'The set of all the other rows in the same multi-row INSERT that did not hit any conflict, kept for the update arm to read from',
      ],
      answer: 0,
      skills: ['sql-transactions'],
      explanation:
        'Two rows are in play at conflict time: the stored one (addressed by plain column names, updatable) and the attempted one (addressed via excluded). DO UPDATE SET value = value would uselessly assign the old value to itself; excluded.value pulls in the new data. Mixing them deliberately — hits = hits + 1 ignores excluded entirely — is what makes upserts expressive.',
    }),
    quiz({
      slug: 'quiz-or-replace-danger',
      prompt: 'Why is `INSERT OR REPLACE` dangerous as an "upsert" on a row other tables reference?',
      options: [
        'It deletes the old row and inserts a new one — the rowid/id can change, unsupplied columns reset to defaults, and ON DELETE CASCADE wipes the children',
        'It is only dangerous for TEXT primary keys',
        'It locks the table for the duration of the statement',
        'Nothing — it is exactly equivalent to ON CONFLICT DO UPDATE',
      ],
      answer: 0,
      skills: ['sql-transactions', 'data-integrity'],
      explanation:
        'OR REPLACE resolves the conflict by DELETE + INSERT. The delete is real: cascades fire, the fresh row gets a fresh rowid, and any column your INSERT did not mention is not "kept" but re-defaulted. ON CONFLICT DO UPDATE touches only the columns you SET and the row keeps its identity — which is why it, not OR REPLACE, is the upsert.',
    }),
    quiz({
      slug: 'quiz-idempotency',
      prompt: 'A sync job may deliver the same "set theme=dark" message twice. Which write makes redelivery harmless (idempotent)?',
      options: [
        "A value-setting upsert like `ON CONFLICT (key) DO UPDATE SET value = excluded.value`: twice leaves the same state as once",
        'A counter-style upsert like `SET hits = hits + 1`, since each delivery lands on the same row instead of adding a brand new one',
        'A plain INSERT',
        'Any statement inside a transaction is automatically idempotent',
      ],
      answer: 0,
      skills: ['sql-transactions', 'idempotency'],
      explanation:
        'Idempotent means applying twice equals applying once. The value-setting upsert converges: the second delivery updates dark to dark. The counter upsert is the canonical counter-example — each delivery increments, so duplicates corrupt the count (real counters pair the increment with a deduplication key). Plain INSERT throws on the second attempt. Transactions give atomicity, not idempotency.',
    }),
    mutationEx({
      slug: 'settings-upsert',
      title: 'The canonical upsert',
      prompt: `Export \`query\` — an INSERT into \`settings (key, value)\` with two \`?\` placeholders that, on a key conflict, updates \`value\` to the incoming value (\`excluded.value\`). Tests run it with \`["theme", "dark"]\` (existing key) and \`["tz", "UTC"]\` (new key).\n\n${SETTINGS_MD}`,
      seed: SETTINGS_SEED,
      sql: 'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      paramSets: [
        ['theme', 'dark'],
        ['tz', 'UTC'],
      ],
      verify: 'SELECT key, value FROM settings ORDER BY key',
      difficulty: 2,
      extra: [
        { name: "run with params [\"lang\", \"fr\"] updates the other existing key", sql: "", params: ["lang","fr"] },
      ],
      hints: [
        'INSERT ... VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
        'excluded.value is the value you just tried to insert.',
      ],
      explanation:
        'One statement serves both paths: the theme row exists, so the conflict arm updates it to dark; tz is new, so the plain INSERT happens. No SELECT-first, no race between check and write — the constraint itself routes the operation.',
      skills: ['sql-transactions', 'idempotency', 'sql-data/mutations-and-modeling'],
    }),
    mutationEx({
      slug: 'visits-counter',
      title: 'An upsert counter',
      prompt: `Export \`query\` — an INSERT into \`visits (page, hits)\` with **one** \`?\` for the page and a literal \`1\` for hits that, on conflict, **increments** the stored count: \`SET hits = hits + 1\`. Tests run your statement **twice** with \`["/home"]\` (existing page: 5 → 7) and twice with \`["/pricing"]\` (new page: inserted at 1, then bumped to 2).\n\n${VISITS_MD}`,
      seed: VISITS_SEED,
      sql: 'INSERT INTO visits (page, hits) VALUES (?, 1) ON CONFLICT (page) DO UPDATE SET hits = hits + 1',
      paramSets: [['/home'], ['/pricing']],
      times: 2,
      verify: 'SELECT page, hits FROM visits ORDER BY page',
      difficulty: 2,
      extra: [
        { name: "run 2 times with params [\"/about\"] takes the other stored page from 2 to 4", sql: "", params: ["/about"] },
      ],
      hints: [
        'The conflict arm never looks at excluded — it increments what is already stored: hits = hits + 1.',
        'First run for a new page takes the INSERT path (hits = 1); every run after takes the UPDATE path.',
      ],
      explanation:
        'The counter pattern: the INSERT arm seeds a page at 1, the conflict arm increments in place, and the same statement is correct whichever arm fires — /home goes 5 → 6 → 7 while /pricing is born at 1 and bumped to 2. Note this is deliberately NOT idempotent; every execution counts, which is exactly what a hit counter wants.',
      skills: ['sql-transactions', 'sql-data/mutations-and-modeling'],
    }),
    mutationEx({
      slug: 'settings-do-nothing',
      title: 'First write wins',
      prompt: `Export \`query\` — an INSERT into \`settings (key, value)\` (two \`?\`s) using \`ON CONFLICT DO NOTHING\`: existing keys keep their stored value, new keys are created. Tests run it with \`["theme", "dark"]\` (must leave \`light\` untouched and report 0 changes) and \`["tz", "UTC"]\` (must insert).\n\n${SETTINGS_MD}`,
      seed: SETTINGS_SEED,
      sql: 'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT DO NOTHING',
      paramSets: [
        ['theme', 'dark'],
        ['tz', 'UTC'],
      ],
      verify: 'SELECT key, value FROM settings ORDER BY key',
      difficulty: 2,
      extra: [
        { name: "run with params [\"lang\", \"fr\"] leaves the other stored key alone", sql: "", params: ["lang","fr"] },
      ],
      hints: ["The statement is a plain INSERT plus a conflict clause that does nothing at all.", 'DO NOTHING is the whole conflict arm — no SET clause.'],
      explanation:
        'DO NOTHING inverts the settings-upsert policy: on conflict the statement silently stands down (info.changes reports 0, the stored light survives) while new keys insert normally. "First write wins" fits defaults and seed data — anywhere the existing value is the authoritative one.',
      skills: ['sql-transactions', 'idempotency', 'sql-data/mutations-and-modeling'],
    }),
    mutationEx({
      slug: 'or-ignore-legacy',
      title: 'INSERT OR IGNORE',
      prompt: `Export \`query\` — the pre-upsert spelling \`INSERT OR IGNORE INTO scores (player, high_score) VALUES (?, ?)\`. Tests run it with \`["ada", 50]\` (duplicate player — ignored, 900 survives) and \`["linus", 400]\` (inserted).\n\n${SCORES_MD}`,
      seed: SCORES_SEED,
      sql: 'INSERT OR IGNORE INTO scores (player, high_score) VALUES (?, ?)',
      paramSets: [
        ['ada', 50],
        ['linus', 400],
      ],
      verify: 'SELECT player, high_score FROM scores ORDER BY player',
      difficulty: 2,
      extra: [
        { name: "run with params [\"grace\", 5000] ignores even a higher score", sql: "", params: ["grace",5000] },
      ],
      hints: ["This is the older conflict syntax: the keyword sits in the INSERT itself, not in an ON CONFLICT clause.", 'OR IGNORE goes between INSERT and INTO.'],
      explanation:
        'OR IGNORE predates ON CONFLICT and behaves like DO NOTHING for this case — the colliding ada row is skipped (even though 50 would have *lowered* her score, nothing happens at all). You will meet it constantly in older codebases; prefer ON CONFLICT in new code because it says which constraint it expects to absorb and can carry a DO UPDATE arm.',
      skills: ['sql-transactions', 'sql-data/mutations-and-modeling'],
    }),
    mutationEx({
      slug: 'high-score-conditional',
      title: 'Only update if better',
      prompt: `Export \`query\` — an upsert into \`scores (player, high_score)\` (two \`?\`s) where the conflict arm **only raises** the score: \`DO UPDATE SET high_score = excluded.high_score WHERE excluded.high_score > high_score\`. Tests run it with \`["ada", 2000]\` (beats 900 → updates), \`["grace", 100]\` (loses to 1200 → no change, 0 rows changed), and \`["linus", 300]\` (new player → insert).\n\n${SCORES_MD}`,
      seed: SCORES_SEED,
      sql: 'INSERT INTO scores (player, high_score) VALUES (?, ?) ON CONFLICT (player) DO UPDATE SET high_score = excluded.high_score WHERE excluded.high_score > high_score',
      paramSets: [
        ['ada', 2000],
        ['grace', 100],
        ['linus', 300],
      ],
      verify: 'SELECT player, high_score FROM scores ORDER BY player',
      difficulty: 2,
      hints: [
        'The DO UPDATE arm takes its own WHERE — the update applies only when that condition holds.',
        'Compare the incoming excluded.high_score against the stored high_score.',
      ],
      explanation:
        'The WHERE on the DO UPDATE arm makes the upsert conditional: a worse score hits the conflict, fails the test, and changes nothing (info.changes 0 — grace keeps 1200), while a better one lands and a new player inserts. All three outcomes from one statement — "keep the maximum" encoded entirely in SQL, immune to the read-compare-write race.',
      skills: ['sql-transactions', 'sql-data/mutations-and-modeling'],
    }),
    mutationEx({
      slug: 'stock-composite-upsert',
      title: 'Upsert on a composite key',
      prompt: `Export \`query\` — an upsert into \`stock (warehouse, sku, qty)\` (three \`?\`s) targeting the **composite** unique key: \`ON CONFLICT (warehouse, sku) DO UPDATE SET qty = qty + excluded.qty\` (a delivery adds to existing stock). Tests run it with \`["BER", "KB-01", 5]\` (existing pair: 4 → 9) and \`["HAM", "KB-01", 3]\` (new warehouse row).\n\n${STOCK_MD}`,
      seed: STOCK_SEED,
      sql: 'INSERT INTO stock (warehouse, sku, qty) VALUES (?, ?, ?) ON CONFLICT (warehouse, sku) DO UPDATE SET qty = qty + excluded.qty',
      paramSets: [
        ['BER', 'KB-01', 5],
        ['HAM', 'KB-01', 3],
      ],
      verify: 'SELECT warehouse, sku, qty FROM stock ORDER BY warehouse, sku',
      difficulty: 2,
      extra: [
        { name: "run with params [\"MUC\", \"MS-02\", 2] inserts a new sku in an existing warehouse", sql: "", params: ["MUC","MS-02",2] },
      ],
      hints: [
        'ON CONFLICT lists both columns of the UNIQUE (warehouse, sku) constraint.',
        'The arm mixes both row versions: stored qty + excluded.qty.',
      ],
      explanation:
        "The conflict target must name a real unique column set, and (warehouse, sku) is one — the same SKU may exist in many warehouses, once each. The arm adds the incoming delivery to the stored quantity (BER's keyboards: 4 + 5), while an unseen warehouse simply inserts. Inventory receipts, vote tallies, and merge-sync jobs are all this composite-key shape.",
      skills: ['sql-transactions', 'sql-data/mutations-and-modeling'],
    }),
    returningEx({
      slug: 'contacts-upsert-returning',
      reviewOf: 'sql-advanced/transactions-upserts/upserts/record-visit-fn',
      title: 'Upsert + RETURNING keeps identity',
      prompt: `Export \`query\` — an upsert into \`contacts (email, name, updated_at)\` (three \`?\`s) that on an email conflict updates \`name\` and \`updated_at\` to the incoming values, ending with \`RETURNING id, email, name, updated_at\`. Tests run it with \`["ada@example.com", "Ada Lovelace", "2024-04-02"]\` (existing contact — watch the returned \`id\` stay \`1\`) and \`["linus@example.com", "Linus", "2024-04-03"]\` (new contact).\n\n${CONTACTS_MD}`,
      seed: CONTACTS_SEED,
      sql: 'INSERT INTO contacts (email, name, updated_at) VALUES (?, ?, ?) ON CONFLICT (email) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at RETURNING id, email, name, updated_at',
      paramSets: [
        ['ada@example.com', 'Ada Lovelace', '2024-04-02'],
        ['linus@example.com', 'Linus', '2024-04-03'],
      ],
      verify: 'SELECT id, email, name, updated_at FROM contacts ORDER BY id',
      difficulty: 2,
      extra: [
        { name: "statement returns rows via RETURNING (params [\"grace@example.com\", \"Grace Hopper\", \"2024-04-05\"]) keeps id 2", sql: "", params: ["grace@example.com","Grace Hopper","2024-04-05"] },
      ],
      hints: [
        'Several assignments in one arm: SET name = excluded.name, updated_at = excluded.updated_at.',
        'RETURNING hands back the row that actually resulted — updated or inserted.',
      ],
      explanation:
        "RETURNING turns the upsert into a one-round-trip 'write and show me the result': Ada's update comes back with id 1 — her identity preserved, exactly what OR REPLACE would have destroyed — and Linus arrives as a fresh id 3. APIs that respond with the created-or-updated resource are built on precisely this statement.",
      skills: ['sql-transactions', 'sql-data/mutations-and-modeling'],
    }),
    mutationEx({
      slug: 'or-replace-identity-loss',
      title: 'Watch OR REPLACE destroy a row',
      prompt: `See the danger firsthand. Export \`query\` — \`INSERT OR REPLACE INTO contacts (email, name, updated_at) VALUES (?, ?, ?)\`. The test runs it with \`["ada@example.com", "Ada 2.0", "2024-05-01"]\` and then inspects the table: Ada's row no longer has \`id\` 1 — the "replace" deleted her row and inserted a brand-new one with a fresh id.\n\n${CONTACTS_MD}`,
      seed: CONTACTS_SEED,
      sql: 'INSERT OR REPLACE INTO contacts (email, name, updated_at) VALUES (?, ?, ?)',
      paramSets: [['ada@example.com', 'Ada 2.0', '2024-05-01']],
      verify: 'SELECT id, email, name, updated_at FROM contacts ORDER BY id',
      difficulty: 2,
      extra: [
        { name: "run with params [\"grace@example.com\", \"Grace 2.0\", \"2024-05-02\"]: Grace loses id 2", sql: "", params: ["grace@example.com","Grace 2.0","2024-05-02"] },
        { name: "run with params [\"linus@example.com\", \"Linus\", \"2024-05-03\"]: no conflict, a plain insert", sql: "", params: ["linus@example.com","Linus","2024-05-03"] },
      ],
      hints: ["Copy the statement from the prompt as written; the lesson is in the table it leaves behind.", 'Write exactly what the prompt says — the point is to observe the resulting table state.'],
      explanation:
        "The verify query tells the story: Grace keeps id 2, but 'Ada 2.0' sits at id 3 — the original row 1 is gone, deleted by the REPLACE resolution, and anything referencing contact 1 now dangles (or was cascade-deleted). The statement 'worked', which is what makes it treacherous: the damage is in what else happened. Default to ON CONFLICT DO UPDATE; reach for OR REPLACE only when delete-and-recreate is genuinely the intent.",
      skills: ['sql-transactions', 'data-integrity'],
    }),
    codeEx({
      slug: 'record-visit-fn',
      title: 'Challenge: recordVisit()',
      prompt: code`
        Combine the lesson into one function. Write \`recordVisit(db, page)\` against the \`visits\` table (\`page TEXT PRIMARY KEY, hits INTEGER NOT NULL\`, seeded with \`/home\` at 5 and \`/about\` at 2):

        - One statement, no SELECT-first: upsert the page (new pages start at 1, existing pages increment) **and** return the row's new hit count using \`RETURNING hits\`.
        - Use \`db.prepare(...).get(page)\` to execute and read the returned row.
      `,
      starter: code`
        // recordVisit(db, page) -> the page's hit count AFTER this visit
        export function recordVisit(db, page) {
          // your code here (one upsert statement with RETURNING)
        }
      `,
      solution: code`
        export function recordVisit(db, page) {
          return db
            .prepare('INSERT INTO visits (page, hits) VALUES (?, 1) ON CONFLICT (page) DO UPDATE SET hits = hits + 1 RETURNING hits')
            .get(page).hits;
        }
      `,
      tests: [
        {
          name: 'existing and new pages both count correctly across repeated visits',
          code: `
assert.equal(typeof mod.recordVisit, 'function', 'export a function named recordVisit');
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec("CREATE TABLE visits (page TEXT PRIMARY KEY, hits INTEGER NOT NULL);");
db.exec("INSERT INTO visits (page, hits) VALUES ('/home', 5), ('/about', 2);");
assert.equal(mod.recordVisit(db, '/home'), 6, 'first recorded visit to /home must return 6');
assert.equal(mod.recordVisit(db, '/home'), 7);
assert.equal(mod.recordVisit(db, '/pricing'), 1, 'a brand-new page starts at 1');
assert.equal(mod.recordVisit(db, '/pricing'), 2);
const rows = db.prepare('SELECT page, hits FROM visits ORDER BY page').all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [
  { page: '/about', hits: 2 },
  { page: '/home', hits: 7 },
  { page: '/pricing', hits: 2 },
]);
`,
        },
        {
          name: 'the function works through a fresh connection and untouched pages stay untouched',
          code: `
assert.equal(typeof mod.recordVisit, 'function', 'export a function named recordVisit');
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec("CREATE TABLE visits (page TEXT PRIMARY KEY, hits INTEGER NOT NULL);");
db.exec("INSERT INTO visits (page, hits) VALUES ('/home', 5), ('/about', 2);");
assert.equal(mod.recordVisit(db, '/about'), 3);
assert.equal(db.prepare("SELECT hits FROM visits WHERE page = '/home'").get().hits, 5, 'other pages must not change');
`,
        },
        {
          name: 'each visit is one upsert statement that RETURNs the count (no SELECT first)',
          code: `
assert.equal(typeof mod.recordVisit, 'function', 'export a function named recordVisit');
const { DatabaseSync } = await import('node:sqlite');
const real = new DatabaseSync(':memory:');
real.exec("CREATE TABLE visits (page TEXT PRIMARY KEY, hits INTEGER NOT NULL);");
real.exec("INSERT INTO visits (page, hits) VALUES ('/home', 5), ('/about', 2);");
const sqls = [];
const db = { prepare: (s) => { sqls.push(s); return real.prepare(s); }, exec: (s) => { sqls.push(s); return real.exec(s); } };
assert.equal(mod.recordVisit(db, '/about'), 3);
assert.equal(mod.recordVisit(db, '/new'), 1);
assert.equal(sqls.length, 2, 'one statement per visit; got: ' + sqls.join(' | '));
for (const s of sqls) { assert.match(s, /ON\\s+CONFLICT/i, 'use an upsert'); assert.match(s, /RETURNING\\s+hits/i, 'read the new count with RETURNING hits'); }
`,
        },
      ],
      difficulty: 3,
      hints: [
        'The SQL is the visits-counter upsert from earlier with RETURNING hits appended.',
        '.get() on a RETURNING statement executes it and yields the returned row — read .hits off it.',
      ],
      explanation:
        'The whole lesson in four lines: the upsert arms handle new-vs-existing, RETURNING reports the post-write truth, and .get() executes and reads in one call. There is no window between writing and reading for another request to slip through — the statement is the synchronization. Compare with the SELECT-then-write version: three statements, a race, and more code.',
      skills: ['sql-transactions', 'sql-data/mutations-and-modeling'],
    }),
  ]
);
