import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { createHmac, scryptSync } from 'node:crypto';
import systemsLesson from './systems-view.mjs';
import { timingSafeSpy, withTests } from '../_timing.mjs';

const scryptHex = (password, salt) => scryptSync(password, salt, 64).toString('hex');
const hmacHex = (msg, key) => createHmac('sha256', key).update(msg).digest('hex');

// ---------- Lesson: sql-injection ----------
// These exercises run REAL SQL against an in-memory node:sqlite database —
// this is not a simulation. Seeds are fixed literals.

const USERS_SEED = `
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, age INTEGER NOT NULL);
INSERT INTO users (id, name, age) VALUES
  (1, 'Ada', 36),
  (2, 'O''Brien', 41),
  (3, 'grace', 29);
`.trim();

const USERS_MD = `
Table \`users\` (seeded with exactly these rows — note the apostrophe in row 2):

| id | name | age |
|----|------|-----|
| 1 | Ada | 36 |
| 2 | O'Brien | 41 |
| 3 | grace | 29 |
`.trim();

const POSTS_SEED = `
CREATE TABLE posts (id INTEGER PRIMARY KEY, title TEXT NOT NULL);
INSERT INTO posts (id, title) VALUES
  (1, 'Intro to SQL'),
  (2, 'SQL injection explained'),
  (3, 'Cooking with Node'),
  (4, 'Advanced SQL tricks');
`.trim();

const POSTS_MD = `
Table \`posts\` (seeded with exactly these rows):

| id | title |
|----|-------|
| 1 | Intro to SQL |
| 2 | SQL injection explained |
| 3 | Cooking with Node |
| 4 | Advanced SQL tricks |
`.trim();

const COMMENTS_SEED = `
CREATE TABLE comments (id INTEGER PRIMARY KEY, author TEXT NOT NULL, body TEXT NOT NULL);
INSERT INTO comments (id, author, body) VALUES
  (1, 'ada', 'First!'),
  (2, 'grace', 'Nice post');
`.trim();

const COMMENTS_MD = `
Table \`comments\` — \`id INTEGER PRIMARY KEY, author TEXT NOT NULL, body TEXT NOT NULL\` (seeded with exactly these rows):

| id | author | body |
|----|--------|------|
| 1 | ada | First! |
| 2 | grace | Nice post |
`.trim();

// Per-user random salts (fixed here so the seed reproduces) and scrypt keys, as auth code stores them.
const ACCOUNTS_SALT_A = '3c9a7e1f0b5d2c8e6a4f9b1d7e3c0a52';
const ACCOUNTS_SALT_B = 'b81f4e6a2d9c0e7b5a3f8d1c6e4b2a97';
const ADA_HASH = scryptHex('hunter2', ACCOUNTS_SALT_A);
const OHARA_HASH = scryptHex('tr0ub4dor', ACCOUNTS_SALT_B);
const ACCOUNTS_SEED = `
CREATE TABLE accounts (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, password_hash TEXT NOT NULL);
INSERT INTO accounts (id, username, salt, password_hash) VALUES
  (1, 'ada', '${ACCOUNTS_SALT_A}', '${ADA_HASH}'),
  (2, 'o''hara', '${ACCOUNTS_SALT_B}', '${OHARA_HASH}');
`.trim();

const DB_SETUP = (seed) => `
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(${JSON.stringify(seed)});
`;

const SQL_CONV =
  '\n\n*(These exercises execute REAL SQL: your function receives an open `node:sqlite` `DatabaseSync` handle on an in-memory database seeded as shown. Use `db.prepare(sql)` with `?` placeholders, then `.get(...)`, `.all(...)`, or `.run(...)`.)*';

const injectionLesson = lesson(
  'sql-injection',
  'SQL Injection and Parameterized Queries',
  `
## Data must never become code

SQL injection happens when untrusted text is **concatenated into a query string**, letting data rewrite the query itself:

\`\`\`js
// VULNERABLE — never do this
const row = db.prepare("SELECT * FROM users WHERE name = '" + name + "'").get();
\`\`\`

Send \`name = "x' OR '1'='1"\` and the executed SQL becomes \`WHERE name = 'x' OR '1'='1'\` — true for every row. The quote the attacker typed ended the string literal, and everything after it ran as SQL. This one bug class has emptied more databases than any other.

### Worked example: the fix

\`\`\`js
export function getUserByName(db, name) {
  const row = db.prepare('SELECT id, name, age FROM users WHERE name = ?').get(name);
  return row ? { ...row } : null;
}
\`\`\`

The \`?\` is a **parameter placeholder**: the SQL text — structure, operators, everything — is compiled first, by itself, and the value is bound afterwards into the already-compiled statement. Whatever the value contains — quotes, \`OR\`, semicolons — it can only ever be *compared*, never *executed*. \`"x' OR '1'='1"\` simply matches no user with that literal name. (The \`{ ...row }\` copy is a quirk of \`node:sqlite\`: rows have a null prototype, so copy them into plain objects.)

### Common mistakes

- "Escaping quotes" by hand instead of parameterizing — escaping rules differ per database and miss encodings; parameters are structural, not textual.
- Parameterizing values but interpolating **identifiers** (column/table names). Placeholders cannot stand for identifiers — those need an allowlist.
- Trusting input because it already passed frontend validation — the attacker uses curl, not your form.
`,
  [
    quiz({
      slug: 'quiz-injection-root-cause',
      title: 'Why does injection work?',
      prompt: "A login check runs `\"SELECT * FROM users WHERE name = '\" + name + \"'\"` and an attacker submits `x' OR '1'='1`. What is the ROOT cause being exploited?",
      options: [
        'The database lacks a password',
        "Concatenation mixes query structure with user data, so a quote escapes the literal",
        'SQLite is less secure than client-server databases, which check every query for attacks',
        'The attacker guessed a valid username',
      ],
      answer: 1,
      skills: ['injection-defense'],
      explanation:
        'Injection is a confusion of channels: one string carries both the trusted program (the SQL) and the untrusted data, and nothing marks where one ends. Every injection family — SQL, XSS, command injection — is this same failure in a different interpreter. The cure is also always the same: keep code and data in separate channels, which for SQL means parameterized statements.',
    }),
    quiz({
      slug: 'quiz-params-vs-escaping',
      title: 'Parameters beat escaping',
      prompt: 'A teammate proposes fixing injection by replacing every `\'` in user input with `\'\'` before concatenating. Why are parameterized queries still the required fix?',
      options: [
        'Escaping is slower than parameterizing',
        "Escaping must foresee every quoting form; a bound parameter can never run as SQL",
        'Escaped quotes corrupt the stored data',
        "Escaping only works for SELECT statements, so INSERT and UPDATE stay exposed to attack",
      ],
      answer: 1,
      skills: ['injection-defense', 'crud-validation'],
      explanation:
        'Escaping is the blocklist mindset from module one applied to SQL — enumerate the bad characters and hope. History is littered with bypasses: multibyte encodings that eat the escape, numeric contexts where no quote is needed, second-order injection from already-stored data. Parameterization removes the possibility class instead of patching instances, which is why every serious data-access layer is built on it.',
    }),
    outputEx({
      slug: 'output-injection-compose',
      title: 'Watch the query change shape',
      code: code`
        const name = "x' OR '1'='1";
        const naive = "SELECT * FROM users WHERE name = '" + name + "'";
        console.log(naive);
        const sql = 'SELECT * FROM users WHERE name = ?';
        console.log(sql);
        console.log('bound value:', name);
      `,
      skills: ['injection-defense'],
      hints: ['Write out exactly what the concatenation produces, quote by quote.'],
      explanation:
        "The concatenated string now contains THREE quoted regions and a live OR — the attacker redesigned the WHERE clause without touching your code. The parameterized version's SQL text never changes shape: the hostile value stays in a separate channel, printed here as the bound value it would remain at execution time.",
    }),
    codeEx({
      slug: 'get-user-by-name',
      title: 'Parameterized lookup',
      difficulty: 2,
      skills: ['injection-defense'],
      reviewOf: 'security-auth/classic-vulns/sql-injection/login-lookup',
      prompt: `Export \`getUserByName(db, name)\` — look up one user by EXACT name with a parameterized query: \`SELECT id, name, age FROM users WHERE name = ?\`. Return a plain object copy of the row (\`{ ...row }\`), or \`null\` when no user matches.\n\n${USERS_MD}${SQL_CONV}`,
      starter: code`
        export function getUserByName(db, name) {
          // prepare with a ? placeholder, .get(name), copy or null
        }
      `,
      solution: code`
        export function getUserByName(db, name) {
          const row = db.prepare('SELECT id, name, age FROM users WHERE name = ?').get(name);
          return row ? { ...row } : null;
        }
      `,
      tests: [
        {
          name: 'finds a user by exact name',
          code: `
            assert.equal(typeof mod.getUserByName, 'function', 'export a function named getUserByName');
            ${DB_SETUP(USERS_SEED)}
            assert.deepStrictEqual(mod.getUserByName(db, 'Ada'), { id: 1, name: 'Ada', age: 36 });
          `,
        },
        {
          name: "a name containing a quote works — O'Brien is a real user, not a syntax error",
          code: `
            assert.equal(typeof mod.getUserByName, 'function', 'export a function named getUserByName');
            ${DB_SETUP(USERS_SEED)}
            assert.deepStrictEqual(mod.getUserByName(db, "O'Brien"), { id: 2, name: "O'Brien", age: 41 });
          `,
        },
        {
          name: "the classic payload x' OR '1'='1 matches NOTHING",
          code: `
            assert.equal(typeof mod.getUserByName, 'function', 'export a function named getUserByName');
            ${DB_SETUP(USERS_SEED)}
            assert.equal(mod.getUserByName(db, "x' OR '1'='1"), null, 'a parameterized query treats the payload as a literal name');
          `,
        },
        {
          name: 'an unknown name returns null',
          code: `
            assert.equal(typeof mod.getUserByName, 'function', 'export a function named getUserByName');
            ${DB_SETUP(USERS_SEED)}
            assert.equal(mod.getUserByName(db, 'nobody'), null);
          `,
        },
      ],
      hints: [
        "db.prepare('... WHERE name = ?').get(name) — the value goes to get(), never into the SQL string.",
        'The two interesting tests are the quote tests: a legitimate apostrophe must WORK, and the attack string must match nothing.',
      ],
      explanation:
        "The O'Brien test is the tell that you parameterized: concatenation would die on the apostrophe with a syntax error (the bug that plagued every early web forum), while the bound parameter compares the name as data and finds the row. The attack payload then fails for the same reason the apostrophe succeeded — the value can only ever be a name, never SQL.",
    }),
    codeEx({
      slug: 'search-titles',
      title: 'Parameterized LIKE search',
      difficulty: 2,
      skills: ['injection-defense'],
      prompt: `Export \`searchTitles(db, term)\` — a substring search over post titles. Use a parameterized LIKE: \`SELECT title FROM posts WHERE title LIKE '%' || ? || '%' ORDER BY id\` (the wildcards live in the SQL; the term is bound). Return an array of title strings.\n\n${POSTS_MD}${SQL_CONV}`,
      starter: code`
        export function searchTitles(db, term) {
          // the %...% wrapping happens in SQL with ||, the term stays a parameter
        }
      `,
      solution: code`
        export function searchTitles(db, term) {
          return db
            .prepare("SELECT title FROM posts WHERE title LIKE '%' || ? || '%' ORDER BY id")
            .all(term)
            .map((r) => r.title);
        }
      `,
      tests: [
        {
          name: "searching 'SQL' finds the three SQL posts in id order",
          code: `
            assert.equal(typeof mod.searchTitles, 'function', 'export a function named searchTitles');
            ${DB_SETUP(POSTS_SEED)}
            assert.deepStrictEqual(mod.searchTitles(db, 'SQL'), ['Intro to SQL', 'SQL injection explained', 'Advanced SQL tricks']);
          `,
        },
        {
          name: "searching 'Node' finds one post",
          code: `
            assert.equal(typeof mod.searchTitles, 'function', 'export a function named searchTitles');
            ${DB_SETUP(POSTS_SEED)}
            assert.deepStrictEqual(mod.searchTitles(db, 'Node'), ['Cooking with Node']);
          `,
        },
        {
          name: "an injection payload finds nothing — it is just an odd search term",
          code: `
            assert.equal(typeof mod.searchTitles, 'function', 'export a function named searchTitles');
            ${DB_SETUP(POSTS_SEED)}
            assert.deepStrictEqual(mod.searchTitles(db, "' OR 1=1 --"), []);
          `,
        },
        {
          name: 'the empty term matches every post (a substring of everything)',
          code: `
            assert.equal(typeof mod.searchTitles, 'function', 'export a function named searchTitles');
            ${DB_SETUP(POSTS_SEED)}
            assert.deepStrictEqual(mod.searchTitles(db, ''), ['Intro to SQL', 'SQL injection explained', 'Cooking with Node', 'Advanced SQL tricks']);
          `,
        },
      ],
      hints: [
        "Concatenate the wildcards in SQL: '%' || ? || '%' — then .all(term).",
        'ORDER BY id makes the result deterministic; .map extracts the plain strings.',
      ],
      explanation:
        "Search boxes are the most injected inputs on the web, and LIKE queries tempt people into JS-side concatenation to add the wildcards. Building the pattern in SQL with || keeps the term a pure parameter: the attack string finds nothing because no title contains it, which is the correct, boring answer. (The empty-term case is a reminder that parameterization handles injection — business rules like minimum search length are still module one's job.)",
    }),
    codeEx({
      slug: 'insert-comment',
      title: 'Parameterized INSERT',
      difficulty: 2,
      skills: ['injection-defense', 'data-integrity'],
      prompt: `Export \`insertComment(db, author, body)\` — insert a comment with a parameterized statement: \`INSERT INTO comments (author, body) VALUES (?, ?)\`. Hostile text must be STORED VERBATIM as data, never executed.\n\n${COMMENTS_MD}${SQL_CONV}`,
      starter: code`
        export function insertComment(db, author, body) {
          // one prepared INSERT, two placeholders, .run(author, body)
        }
      `,
      solution: code`
        export function insertComment(db, author, body) {
          db.prepare('INSERT INTO comments (author, body) VALUES (?, ?)').run(author, body);
        }
      `,
      tests: [
        {
          name: 'inserts an ordinary comment',
          code: `
            assert.equal(typeof mod.insertComment, 'function', 'export a function named insertComment');
            ${DB_SETUP(COMMENTS_SEED)}
            mod.insertComment(db, 'linus', 'Interesting take');
            const rows = db.prepare('SELECT author, body FROM comments ORDER BY id').all().map((r) => ({ ...r }));
            assert.deepStrictEqual(rows, [
              { author: 'ada', body: 'First!' },
              { author: 'grace', body: 'Nice post' },
              { author: 'linus', body: 'Interesting take' },
            ]);
          `,
        },
        {
          name: 'a drop-table payload is stored as harmless text and the table survives',
          code: `
            assert.equal(typeof mod.insertComment, 'function', 'export a function named insertComment');
            ${DB_SETUP(COMMENTS_SEED)}
            const payload = "'); DROP TABLE comments; --";
            mod.insertComment(db, 'mallory', payload);
            const rows = db.prepare('SELECT author, body FROM comments ORDER BY id').all().map((r) => ({ ...r }));
            assert.equal(rows.length, 3, 'the comments table must still exist with 3 rows');
            assert.deepStrictEqual(rows[2], { author: 'mallory', body: payload }, 'the payload must be stored VERBATIM as data');
          `,
        },
        {
          name: 'quotes in ordinary text are preserved exactly',
          code: `
            assert.equal(typeof mod.insertComment, 'function', 'export a function named insertComment');
            ${DB_SETUP(COMMENTS_SEED)}
            mod.insertComment(db, "o'hara", "it's great");
            const row = db.prepare('SELECT author, body FROM comments WHERE id = 3').get();
            assert.deepStrictEqual({ ...row }, { author: "o'hara", body: "it's great" });
          `,
        },
      ],
      hints: [
        'Two placeholders, two arguments to .run — order matters.',
        'If the Bobby Tables payload dropped your table, you concatenated somewhere.',
      ],
      explanation:
        "This is xkcd's little Bobby Tables, settled properly: the drop-table payload goes into the database as an inert string, retrievable and displayable (escaped for HTML by module one!) but never executed. Writes are where injection does irreversible damage, so parameterizing INSERT/UPDATE/DELETE matters even more than SELECT — and as a bonus, honest apostrophes in names and comments just work.",
    }),
    codeEx({
      slug: 'sort-users-allowlist',
      title: 'Identifiers need an allowlist',
      difficulty: 2,
      skills: ['injection-defense', 'crud-validation'],
      prompt: `Placeholders can carry VALUES, but not identifiers — \`ORDER BY ?\` cannot name a column. Export \`sortUsers(db, column)\`:\n\n- If \`column\` is exactly \`'name'\` or \`'age'\`, sort by it; ANY other value falls back to \`'name'\`.\n- Run \`SELECT id, name, age FROM users ORDER BY <column>, id\` (the validated column may be interpolated — it now comes from your two-entry menu, not from the caller).\n- Return the rows as plain object copies.\n\n${USERS_MD}${SQL_CONV}`,
      starter: code`
        export function sortUsers(db, column) {
          // allowlist FIRST; only the menu winner may enter the SQL string
        }
      `,
      solution: code`
        export function sortUsers(db, column) {
          const col = ['name', 'age'].includes(column) ? column : 'name';
          return db
            .prepare('SELECT id, name, age FROM users ORDER BY ' + col + ', id')
            .all()
            .map((r) => ({ ...r }));
        }
      `,
      tests: [
        {
          name: 'sorts by age when asked',
          code: `
            assert.equal(typeof mod.sortUsers, 'function', 'export a function named sortUsers');
            ${DB_SETUP(USERS_SEED)}
            assert.deepStrictEqual(mod.sortUsers(db, 'age').map((r) => r.name), ['grace', 'Ada', "O'Brien"]);
          `,
        },
        {
          name: 'sorts by name when asked',
          code: `
            assert.equal(typeof mod.sortUsers, 'function', 'export a function named sortUsers');
            ${DB_SETUP(USERS_SEED)}
            assert.deepStrictEqual(mod.sortUsers(db, 'name').map((r) => r.id), [1, 2, 3]);
          `,
        },
        {
          name: 'a hostile column string falls back to name order and the table survives',
          code: `
            assert.equal(typeof mod.sortUsers, 'function', 'export a function named sortUsers');
            ${DB_SETUP(USERS_SEED)}
            const rows = mod.sortUsers(db, 'name; DROP TABLE users --');
            assert.deepStrictEqual(rows.map((r) => r.id), [1, 2, 3], 'unknown columns must fall back to name order');
            assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 3, 'the users table must be intact');
          `,
        },
      ],
      hints: [
        "This is oneOf from module one, applied to SQL: ['name', 'age'].includes(column).",
        'After the allowlist, interpolating is safe BECAUSE the value can only be one of your two literals.',
      ],
      explanation:
        'Sort columns, table names, and ASC/DESC are structure, and no placeholder can carry structure — so the defense changes from parameterization to the allowlist you built in module one. The interpolation that looks scary is safe precisely because the attacker no longer chooses the string; they choose between your two strings. Every ?sort= query parameter in every API needs exactly this gate.',
    }),
    codeEx({
      slug: 'login-lookup',
      title: 'Challenge: injection-proof login',
      difficulty: 3,
      skills: ['injection-defense', 'password-storage'],
      prompt: `Export \`login(db, username, password)\` — the classic target, done right:\n\n- Look up the account with a PARAMETERIZED query: \`SELECT id, salt, password_hash FROM accounts WHERE username = ?\`. No row → \`null\`.\n- Recompute \`scryptSync(password, row.salt, 64)\` in JavaScript (the salt string from the row) and compare it with the stored key bytes \`Buffer.from(row.password_hash, 'hex')\` in constant time: lengths differ → no match, otherwise \`timingSafeEqual\`. Match → return the account \`id\`; mismatch → \`null\`.\n- The password must NEVER appear in any SQL string — it is hashed and compared in JS.\n\nTable \`accounts\` — \`id, username, salt, password_hash\` where \`salt\` is a random per-user hex string and \`password_hash = scryptSync(password, salt, 64).toString('hex')\`. Seeded users: \`ada\` (password \`hunter2\`) and \`o'hara\` (password \`tr0ub4dor\`).${SQL_CONV}`,
      starter: code`
        import { scryptSync, timingSafeEqual } from 'node:crypto';

        export function login(db, username, password) {
          // 1. parameterized SELECT by username
          // 2. scrypt the attempt with the row's salt, compare the bytes in constant time
        }
      `,
      solution: code`
        import { scryptSync, timingSafeEqual } from 'node:crypto';

        export function login(db, username, password) {
          const row = db.prepare('SELECT id, salt, password_hash FROM accounts WHERE username = ?').get(username);
          if (!row) return null;
          const expected = Buffer.from(row.password_hash, 'hex');
          if (expected.length !== 64) return null;
          return timingSafeEqual(scryptSync(password, row.salt, 64), expected) ? row.id : null;
        }
      `,
      tests: [
        {
          name: 'correct credentials return the account id',
          code: `
            assert.equal(typeof mod.login, 'function', 'export a function named login');
            ${DB_SETUP(ACCOUNTS_SEED)}
            assert.equal(mod.login(db, 'ada', 'hunter2'), 1);
          `,
        },
        {
          name: 'a wrong password returns null',
          code: `
            assert.equal(typeof mod.login, 'function', 'export a function named login');
            ${DB_SETUP(ACCOUNTS_SEED)}
            assert.equal(mod.login(db, 'ada', 'hunter3'), null);
          `,
        },
        {
          name: "the \"admin' --\" bypass attempt is just an unknown username",
          code: `
            assert.equal(typeof mod.login, 'function', 'export a function named login');
            ${DB_SETUP(ACCOUNTS_SEED)}
            assert.equal(mod.login(db, "ada' --", 'anything'), null);
            assert.equal(mod.login(db, "' OR '1'='1", "' OR '1'='1"), null);
          `,
        },
        {
          name: 'usernames with quotes log in fine',
          code: `
            assert.equal(typeof mod.login, 'function', 'export a function named login');
            ${DB_SETUP(ACCOUNTS_SEED)}
            assert.equal(mod.login(db, "o'hara", 'tr0ub4dor'), 2);
          `,
        },
        {
          name: 'compares the derived key with crypto.timingSafeEqual',
          code: `
            assert.equal(typeof mod.login, 'function', 'export a function named login');
            ${DB_SETUP(ACCOUNTS_SEED)}
            ${timingSafeSpy("mod.login(db, 'ada', 'hunter2')", '1', 'the key comparison')}
          `,
        },
        {
          name: 'edge: a damaged (too short) stored hash is a failed login, not an exception',
          code: `
            assert.equal(typeof mod.login, 'function', 'export a function named login');
            ${DB_SETUP(ACCOUNTS_SEED)}
            db.prepare("INSERT INTO accounts (id, username, salt, password_hash) VALUES (3, 'bob', '0a1b2c3d4e5f60718293a4b5c6d7e8f9', 'abcd')").run();
            assert.equal(mod.login(db, 'bob', 'anything'), null, 'compare lengths before timingSafeEqual, which throws on Buffers of different lengths');
          `,
        },
      ],
      hints: [
        'Two phases: a parameterized fetch by username only, then the scrypt recomputation and constant-time comparison in JavaScript.',
        "The historic bypass was `username = \"admin' --\"` turning the query into SELECT ... WHERE username = 'admin' -- ... — with a parameter it is a username nobody has.",
        'Reuse the verifyPassword logic from the hashing module, with the salt coming from the row.',
      ],
      explanation:
        "The famous `' OR '1'='1` login bypass worked because the password comparison happened INSIDE concatenated SQL, where the attacker could rewrite it into a tautology. This design removes that surface twice over: the username is a bound parameter (so the comment trick dies), and the password never enters SQL at all — it is derived with scrypt and compared in JavaScript with timingSafeEqual, exactly as the hashing module taught. scrypt keeps a stolen accounts table expensive to guess, and the constant-time comparison keeps response times from leaking how close a guess was.",
    }),
  ]
);

// ---------- Lesson: csrf-redirects-ratelimit ----------

const CSRF_KEY = 'csrf-key-1';
const csrfTag = (sid) => hmacHex('csrf:' + sid, CSRF_KEY);

const abuseLesson = lesson(
  'csrf-redirects-ratelimit',
  'CSRF, Redirects, and Rate Limits',
  `
## Attacks that never touch your parser

Not every attack sends hostile bytes to be misinterpreted. **CSRF** (cross-site request forgery) abuses the browser's own politeness: cookies are attached to requests automatically, so a form on \`evil.example\` can auto-submit \`POST /transfer\` to your bank and arrive carrying the victim's real, valid session cookie. The server sees an authenticated request; the user saw a meme page. The classic defense is a **CSRF token** — a value tied to the session that pages include in forms and the attacker's page cannot know — plus \`SameSite\` cookies as a second layer.

### Worked example: token verification

\`\`\`js
const expected = Buffer.from(createHmac('sha256', key)
  .update('csrf:' + sessionId)      // 1. derive the session's token
  .digest('hex'));
if (typeof submitted !== 'string' || submitted.length === 0) return false;  // 2. absent is not equal
const given = Buffer.from(submitted);
return given.length === expected.length
  && timingSafeEqual(given, expected);  // 3. compare in constant time
\`\`\`

Line 1 derives the token from the session with a server-side key, so no storage is needed and no other session's token matches. Line 2 is easy to forget: an attacker who omits the field must not sail past a sloppy \`undefined === undefined\` comparison somewhere. Line 3 uses \`crypto.timingSafeEqual\` instead of \`===\`, which stops at the first differing character and so leaks, through timing, how much of a guess was right; \`timingSafeEqual\` throws on unequal lengths, hence the length check first. The same *derive-and-compare* shape you used for cookies and tokens appears once more.

Two cousins round out the module: **open redirects** (\`/login?next=https://evil.example\` — validate the target like any input, and remember that the browser's URL parser has quirks: it treats \`\\\` like \`/\` and deletes tabs and newlines) and **brute force**, where the defense is counting: rate limits and lockouts, built here as pure functions over injected timestamps.

### Common mistakes

- Putting the CSRF check only on "important" routes — every state-changing route needs it.
- Validating redirect targets with a blocklist of known-bad hosts instead of requiring same-site relative paths.
- Rate limiting per-endpoint but not per-account, letting attackers rotate targets.
`,
  [
    quiz({
      slug: 'quiz-csrf-mechanism',
      title: 'Why does CSRF work at all?',
      prompt: "A user is logged into bank.example in one tab and visits evil.example in another. evil.example auto-submits a hidden form to `bank.example/transfer` — and the bank processes it as the user. What made this possible?",
      options: [
        'evil.example read the session cookie with JavaScript and replayed it to the bank',
        "The browser attaches bank.example's cookies to requests from any site",
        'The bank used HTTP instead of HTTPS',
        'The user clicked "remember me"',
      ],
      answer: 1,
      skills: ['tokens', 'injection-defense'],
      explanation:
        "No theft occurs — that is what makes CSRF slippery. The cookie never leaves the browser; the attacker merely causes the browser to USE it. The defense therefore cannot be 'protect the cookie': the server must demand proof that the request originated from its own pages — a CSRF token the foreign page cannot read — and mark cookies SameSite so browsers stop volunteering them cross-site.",
    }),
    quiz({
      slug: 'quiz-samesite',
      title: 'What SameSite=Lax does',
      prompt: 'A session cookie is marked `SameSite=Lax`. Which attacker capability does this remove?',
      options: [
        'Reading the cookie from JavaScript',
        'Sending the cookie over plain HTTP',
        "Attaching the cookie to cross-site POSTs, such as evil.example's auto-submitted form",
        'Guessing the session id by brute force, trying many ids against the login endpoint',
      ],
      answer: 2,
      skills: ['tokens'],
      explanation:
        'SameSite tells the browser when a cookie may accompany a cross-site request: Lax withholds it from cross-site subrequests and form POSTs — precisely the CSRF vector — while still sending it when the user genuinely clicks a link to your site. Reading-from-JS is HttpOnly\'s job and plain-HTTP is Secure\'s; the three flags cover three different theft routes, which is why session cookies ship with all three.',
    }),
    quiz({
      slug: 'quiz-rate-limit-why',
      title: 'What rate limiting actually defends',
      prompt: 'A login endpoint has no rate limiting. Password hashing is perfect, injection is impossible. What attack remains cheap and effective?',
      options: [
        'SQL injection through the username field, sent many times with different payloads',
        'Brute-forcing one password, or credential stuffing with leaked email/password pairs',
        'Cross-site scripting in the login form',
        'Session fixation on the login cookie',
      ],
      answer: 1,
      skills: ['authorization'],
      explanation:
        'Perfect storage does not stop ONLINE guessing — the attacker simply asks your login endpoint, which checks each guess for free. Stuffing is the volume version: leaked pairs from other sites, replayed everywhere, succeed because people reuse passwords. Rate limits, lockouts with cooldowns, and per-account counters turn millions of free guesses into a few expensive ones.',
    }),
    outputEx({
      slug: 'output-sliding-trace',
      title: 'A sliding window in action',
      code: code`
        const limit = 3, windowMs = 1000;
        let stamps = [];
        const tryAt = (now) => {
          stamps = stamps.filter((t) => t > now - windowMs);
          const allowed = stamps.length < limit;
          if (allowed) stamps.push(now);
          console.log(now + ': ' + (allowed ? 'allowed' : 'BLOCKED'));
        };
        [0, 100, 200, 300, 1150].forEach(tryAt);
      `,
      skills: ['authorization'],
      hints: ['Track which timestamps survive the filter at each call — blocked attempts are never recorded.'],
      explanation:
        'The first three attempts fill the window; attempt four at t=300 still sees all three inside the last 1000ms and is blocked — and crucially, blocked attempts are not recorded, so attackers cannot keep the window full by hammering. By t=1150 only the stamp at 200 remains in the window (0 and 100 have aged out), so the request is allowed again. The window slides; it never resets all at once.',
    }),
    ...variants(
      [
        {
          slug: 'csrf-token-for',
          fn: 'csrfTokenFor',
          desc: "derives a session's CSRF token: the HMAC-SHA256 hex of `'csrf:' + sessionId` under `key`. Deriving (rather than storing) means any server instance can mint and verify tokens with no shared token table",
          cases: [
            { args: ['sess-1', CSRF_KEY], expect: csrfTag('sess-1') },
            { args: ['sess-2', CSRF_KEY], expect: csrfTag('sess-2') },
            { args: ['sess-1', 'other-key'], expect: hmacHex('csrf:sess-1', 'other-key') },
          ],
          starter: "import { createHmac } from 'node:crypto';\n\nexport function csrfTokenFor(sessionId, key) {\n  // hmac over 'csrf:' + sessionId\n}\n",
          sol: code`
            import { createHmac } from 'node:crypto';

            export function csrfTokenFor(sessionId, key) {
              return createHmac('sha256', key).update('csrf:' + sessionId).digest('hex');
            }
          `,
          hints: ["The message is 'csrf:' + sessionId — the prefix keeps this HMAC distinct from any other HMAC of the session id.", "createHmac('sha256', key).update('csrf:' + sessionId).digest('hex')"],
          why: "Binding the token to the SESSION is the core of the defense: evil.example would need this user's token, but it cannot read your pages (same-origin policy) and cannot compute the HMAC without the server key. The 'csrf:' prefix is domain separation — the same key signing different kinds of messages must never produce interchangeable tags.",
        },
        {
          slug: 'verify-csrf',
          fn: 'verifyCsrf',
          desc: "verifies a submitted CSRF token: recompute the expected token for `sessionId` under `key` and return `true` only when `submitted` is a nonempty string equal to it. Compare in constant time: convert both to Buffers, return `false` when their lengths differ, and otherwise use `timingSafeEqual` from `node:crypto`. Missing, empty, wrong-length or non-string submissions are `false` (never an exception): absence must fail closed",
          cases: [
            { args: ['sess-1', CSRF_KEY, csrfTag('sess-1')], expect: true },
            { args: ['sess-1', CSRF_KEY, csrfTag('sess-2')], expect: false },
            { args: ['sess-1', CSRF_KEY, ''], expect: false },
            { args: ['sess-1', CSRF_KEY, null], expect: false },
            { args: ['sess-1', CSRF_KEY, csrfTag('sess-1').slice(0, 10)], expect: false },
          ],
          extraTests: [{ name: 'compares with crypto.timingSafeEqual', code: timingSafeSpy(`mod.verifyCsrf('sess-1', ${JSON.stringify(CSRF_KEY)}, ${JSON.stringify(csrfTag('sess-1'))})`, 'true', 'the token comparison') }],
          starter: "import { createHmac, timingSafeEqual } from 'node:crypto';\n\nexport function verifyCsrf(sessionId, key, submitted) {\n  // recompute, then guard the submitted value before comparing\n}\n",
          sol: code`
            import { createHmac, timingSafeEqual } from 'node:crypto';

            export function verifyCsrf(sessionId, key, submitted) {
              if (typeof submitted !== 'string' || submitted.length === 0) return false;
              const expected = Buffer.from(createHmac('sha256', key).update('csrf:' + sessionId).digest('hex'));
              const given = Buffer.from(submitted);
              return given.length === expected.length && timingSafeEqual(given, expected);
            }
          `,
          hints: ['Guard first: non-string and empty submissions return false before any comparison.', 'The second case is another session\'s token — valid-looking, wrong session.', 'timingSafeEqual throws on Buffers of different lengths, so compare the lengths first.'],
          why: "The second test case is the subtle one: the attacker DID obtain a real token — their own, from their own account — and replayed it against the victim's session. Deriving tokens per-session makes that worthless. The null/empty guards close the other classic hole: frameworks that compare request.body.token to a lookup that ALSO came back undefined would otherwise approve a tokenless forgery. timingSafeEqual reads every byte wherever the first difference is, so response times do not reveal how much of a guessed token was right, and the length check turns a short token into a clean false instead of a thrown RangeError.",
        },
        {
          slug: 'safe-redirect',
          fn: 'safeRedirect',
          desc: "validates a post-login redirect target (the `?next=` parameter): return `target` only when it is a string that starts with a single `/` (so `//evil.example` is out), contains no backslash, and contains no ASCII control character (codes 0-31 and 127; the browser's URL parser deletes tab, CR and LF, so `/<tab>/evil.example` becomes `//evil.example`). Everything else — absolute URLs, protocol-relative URLs, `javascript:` URIs, non-strings — returns the safe fallback `'/'`",
          cases: [
            { args: ['/dashboard'], expect: '/dashboard' },
            { args: ['/account/settings?tab=2'], expect: '/account/settings?tab=2' },
            { args: ['//evil.example/phish'], expect: '/' },
            { args: ['https://evil.example/'], expect: '/' },
            { args: ['/\\evil.example'], expect: '/' },
            { args: ['javascript:alert(1)'], expect: '/' },
            { args: [''], expect: '/' },
            { args: ['/\t/evil.example'], expect: '/' },
            { args: ['/\n/evil.example'], expect: '/' },
            { args: ['/\r\n/evil.example'], expect: '/' },
            { args: ['/search?q=a%20b#top'], expect: '/search?q=a%20b#top' },
          ],
          starter: "export function safeRedirect(target) {\n  // allowlist a shape: one leading slash, no second slash, no backslash, no control characters\n}\n",
          sol: code`
            export function safeRedirect(target) {
              if (typeof target !== 'string' || !target.startsWith('/')) return '/';
              if (target.startsWith('//') || target.includes('\\\\')) return '/';
              if (/[\\x00-\\x1f\\x7f]/.test(target)) return '/';
              return target;
            }
          `,
          hints: [
            'Requiring a leading "/" already kills absolute and javascript: URLs.',
            'More holes to plug: "//host" is protocol-relative (a real URL!), and browsers treat "/\\host" like "//host".',
            'The URL parser silently deletes tab, CR and LF, so "/" + tab + "/host" turns into "//host". Reject every control character.',
          ],
          why: 'An open redirect turns YOUR domain into a phishing launcher: the victim checks the link, sees your trusted host, and lands on the attacker\'s clone after "login". The shape allowlist (one leading slash, then anything local) is the core of the fix, but it only holds if the browser reads the string the way you checked it. Two genuine parser quirks show the gap: "/\\evil.example" is treated like "//evil.example", and the URL parser deletes tab, CR and LF anywhere in the string, so "/" + tab + "/evil.example" also becomes "//evil.example". Rejecting control characters closes that. An alternative that avoids guessing at quirks is to let the real parser decide: resolve with new URL(target, "https://app.example"), require the same origin, and redirect to its pathname + search + hash.',
        },
        {
          slug: 'fixed-window', reviewOf: 'security-auth/classic-vulns/csrf-redirects-ratelimit/login-lockout',
          fn: 'fixedWindow',
          desc: "advances a fixed-window rate limiter one step. State is `{ windowStart, count }` or `null` before the first request. Compute `windowStart = now - (now % windowMs)`. A request in a NEW window (no state, or a different windowStart) starts `{ windowStart, count: 1 }` and is allowed; in the current window it is allowed only while `count < limit` (increment it); otherwise blocked, state unchanged. Return `{ allowed, state }`",
          cases: [
            { args: [null, 100, 2, 1000], expect: { allowed: true, state: { windowStart: 0, count: 1 } } },
            { args: [{ windowStart: 0, count: 1 }, 500, 2, 1000], expect: { allowed: true, state: { windowStart: 0, count: 2 } } },
            { args: [{ windowStart: 0, count: 2 }, 900, 2, 1000], expect: { allowed: false, state: { windowStart: 0, count: 2 } } },
            { args: [{ windowStart: 0, count: 2 }, 1200, 2, 1000], expect: { allowed: true, state: { windowStart: 1000, count: 1 } } },
          ],
          starter: 'export function fixedWindow(state, now, limit, windowMs) {\n  // window boundary from now % windowMs; three outcomes\n}\n',
          sol: code`
            export function fixedWindow(state, now, limit, windowMs) {
              const windowStart = now - (now % windowMs);
              if (!state || state.windowStart !== windowStart) {
                return { allowed: true, state: { windowStart, count: 1 } };
              }
              if (state.count < limit) {
                return { allowed: true, state: { windowStart, count: state.count + 1 } };
              }
              return { allowed: false, state };
            }
          `,
          hints: ['now - (now % windowMs) snaps any timestamp to its window boundary.', 'Three branches: new window, room in current window, window full.'],
          why: "Fixed windows are the limiter you can store in two integers per client — that is why they guard most real APIs. Time arrives as a parameter, so every branch is a plain assertion rather than a flaky sleep-based test; this is the injected-clock discipline applied to operations code. Known weakness: a burst at 999 and another at 1001 straddles the boundary and gets 2× the limit through — the sliding window next door fixes exactly that.",
        },
        {
          slug: 'sliding-window',
          fn: 'slidingLimit',
          desc: "advances a sliding-window limiter: given the array of previously ALLOWED request timestamps, keep only those with `t > now - windowMs`; if fewer than `limit` remain, the request is allowed and `now` is appended. Return `{ allowed, timestamps }` (the pruned — and possibly extended — array). Blocked requests are NOT recorded",
          cases: [
            { args: [[], 1000, 3, 1000], expect: { allowed: true, timestamps: [1000] } },
            { args: [[0, 100, 200], 300, 3, 1000], expect: { allowed: false, timestamps: [0, 100, 200] } },
            { args: [[0, 100, 200], 1150, 3, 1000], expect: { allowed: true, timestamps: [200, 1150] } },
            { args: [[900, 950], 1000, 3, 1000], expect: { allowed: true, timestamps: [900, 950, 1000] } },
          ],
          starter: 'export function slidingLimit(timestamps, now, limit, windowMs) {\n  // prune, count, maybe append now\n}\n',
          sol: code`
            export function slidingLimit(timestamps, now, limit, windowMs) {
              const live = timestamps.filter((t) => t > now - windowMs);
              if (live.length < limit) {
                return { allowed: true, timestamps: [...live, now] };
              }
              return { allowed: false, timestamps: live };
            }
          `,
          hints: ['Prune FIRST — old stamps must not count against the client.', 'Append now only on the allowed branch; denied attempts must not extend the block.'],
          why: 'The sliding window judges every request against the actual last windowMs instead of calendar-aligned buckets, closing the fixed window\'s boundary-burst hole at the cost of storing a timestamp per allowed request. Not recording blocked attempts is a deliberate anti-lockout choice here: otherwise an attacker hammering a victim\'s IP could keep the window permanently full and deny service to the legitimate user.',
        },
      ],
      (p) => withTests(
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          hints: p.hints,
          explanation: p.why,
          skills: [...(p.slug.startsWith('csrf') || p.slug === 'verify-csrf' ? ['tokens', 'injection-defense'] : p.slug === 'safe-redirect' ? ['crud-validation', 'injection-defense'] : ['authorization']), ...(p.vocab || [])],
          reviewOf: p.reviewOf,
        }),
        p.extraTests || [],
      )
    ),
    fnEx({
      slug: 'login-lockout',
      title: 'Challenge: lockout state machine',
      difficulty: 3,
      skills: ['authorization', 'data-integrity'],
      prompt: code`
        Export \`loginStep(state, ok, now)\` — one step of a brute-force lockout, as a pure
        state machine. State is \`{ fails, blockedUntil }\` (a fresh account starts at
        \`{ fails: 0, blockedUntil: 0 }\`); \`ok\` says whether the password was correct;
        \`now\` is the injected clock. Rules, in order:

        - If \`now < blockedUntil\`: return \`{ state, status: 'blocked' }\` with the state
          UNCHANGED — while blocked, even a correct password is rejected and nothing is counted.
        - If \`ok\`: success resets everything → \`{ state: { fails: 0, blockedUntil: 0 }, status: 'ok' }\`.
        - Otherwise it is a failure: \`fails\` becomes \`state.fails + 1\`; when the new count
          reaches 3 or more, \`blockedUntil\` becomes \`now + 60000\` (a 60s cooldown), else \`0\`.
          Return \`{ state: { fails, blockedUntil }, status: 'fail' }\`.
      `,
      fn: 'loginStep',
      cases: [
        { args: [{ fails: 0, blockedUntil: 0 }, true, 1000], expect: { state: { fails: 0, blockedUntil: 0 }, status: 'ok' } },
        { args: [{ fails: 0, blockedUntil: 0 }, false, 1000], expect: { state: { fails: 1, blockedUntil: 0 }, status: 'fail' } },
        { args: [{ fails: 2, blockedUntil: 0 }, false, 5000], expect: { state: { fails: 3, blockedUntil: 65000 }, status: 'fail' } },
        { args: [{ fails: 3, blockedUntil: 65000 }, true, 10000], expect: { state: { fails: 3, blockedUntil: 65000 }, status: 'blocked' } },
        { args: [{ fails: 3, blockedUntil: 65000 }, true, 65000], expect: { state: { fails: 0, blockedUntil: 0 }, status: 'ok' } },
        { args: [{ fails: 3, blockedUntil: 65000 }, false, 70000], expect: { state: { fails: 4, blockedUntil: 130000 }, status: 'fail' } },
      ],
      starter: code`
        export function loginStep(state, ok, now) {
          // order matters: blocked check, then success, then failure counting
        }
      `,
      solution: code`
        export function loginStep(state, ok, now) {
          if (now < state.blockedUntil) {
            return { state, status: 'blocked' };
          }
          if (ok) {
            return { state: { fails: 0, blockedUntil: 0 }, status: 'ok' };
          }
          const fails = state.fails + 1;
          const blockedUntil = fails >= 3 ? now + 60000 : 0;
          return { state: { fails, blockedUntil }, status: 'fail' };
        }
      `,
      hints: [
        'Three ordered rules — check blocked BEFORE looking at ok.',
        'Case four is the design decision: a correct password during the cooldown is still "blocked".',
        'Case six shows repeat offenders: past the threshold, every further failure re-arms the full cooldown.',
      ],
      explanation:
        'Rejecting correct passwords during the cooldown looks harsh but is the point: if a correct guess ended the block early, the attacker could keep guessing at full speed and simply win the moment they hit it — the lockout would only slow down WRONG guesses. Because the machine is pure (state in, state out, clock injected), these six cases pin down its whole behavior — the same testability dividend every injected-clock function in this course has paid.',
    }),
  ]
);

export default module_('classic-vulns', 'Classic Vulnerabilities, Defended', [injectionLesson, abuseLesson, systemsLesson]);
