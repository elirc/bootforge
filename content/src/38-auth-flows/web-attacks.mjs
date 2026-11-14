// Merged from security-auth (archived in wave 15): classic-vulns (SQL injection, CSRF, redirects, rate limits),
// plus CORS and SSRF (B-12). Passwords here use scrypt + timingSafeEqual like the rest of the course.
import { lesson, module_, codeEx, fnEx, quiz, outputEx, spotEx, variants, code } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';
import { createHmac, scryptSync } from 'node:crypto';
import { explainBack } from './_auth.mjs';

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

const ACCOUNTS_SALT_A = '0a1b2c3d4e5f60718293a4b5c6d7e8f9';
const ACCOUNTS_SALT_B = 'f9e8d7c6b5a4938271605f4e3d2c1b0a';
const scryptHex = (pw, saltHex) => scryptSync(pw, Buffer.from(saltHex, 'hex'), 32, { N: 1024, r: 8, p: 1 }).toString('hex');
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
  'SQL Injection: Identifiers and Second-Order',
  `
> **Retrieve first (course 11).** A \`?\` placeholder keeps a value out of the SQL text, and identifiers such as a sort column come from an allowlist: that rule is owned by [SQL & Data: building queries in JS](/lesson/sql-data/mutations-and-modeling/query-building-js), and the first two items check it. This lesson covers the two cases that survive in code bases that "use parameterized queries everywhere".

## 1. Identifiers come from a menu, with direction

\`?sort=-joined,name\` is input, and no placeholder can carry \`created_at DESC\`. Map each public name to a column literal you wrote, and decide the direction yourself:

\`\`\`js
const COLUMNS = { name: 'name', age: 'age', joined: 'created_at' };
const key = part.startsWith('-') ? part.slice(1) : part;        // 1. strip the direction marker
if (!Object.hasOwn(COLUMNS, key)) continue;                     // 2. unknown names are skipped, never echoed
terms.push(COLUMNS[key] + (part.startsWith('-') ? ' DESC' : ' ASC')); // 3. only your literals reach the SQL
\`\`\`

Line 2 uses \`Object.hasOwn\`, so \`constructor\` or \`toString\` do not count as columns. Line 3 is why the interpolation that follows is safe: the request chose among strings you wrote. End with \`id\` as a tie-breaker so pages do not shuffle.

## 2. Second-order injection: your own tables are input too

A parameterized INSERT stores \`x' OR '1'='1\` **exactly as typed**; the placeholder protected that one statement, not the value. If a later job reads the name back and concatenates it into another query, the stored quote ends the literal and the attack runs months after signup:

\`\`\`js
const user = db.prepare('SELECT name FROM users WHERE id = ?').get(id);           // parameterized
db.prepare("SELECT * FROM orders WHERE customer = '" + user.name + "'").all();   // injected, second order
\`\`\`

The fix is the same placeholder, applied at **every** query: \`.prepare('… WHERE customer = ?').all(user.name)\`.

### Common mistakes

- Treating "it came from our database" or "it passed validation at signup" as safe for string-built SQL.
- Interpolating \`req.query.sort\` or \`req.query.dir\` after a blocklist check (\`!sort.includes(';')\`).
- Forgetting the tie-breaker, so equal sort keys come back in a different order on every page.
`,
  [
    quiz({
      slug: 'quiz-injection-root-cause',
      title: 'Why does injection work?',
      prompt: "A login check runs `\"SELECT * FROM users WHERE name = '\" + name + \"'\"` and an attacker submits `x' OR '1'='1`. What is the ROOT cause being exploited?",
      options: [
        'The database lacks a password',
        "Concatenation lets the attacker's quote end the string literal, so the rest runs as SQL",
        'SQLite checks string literals less strictly than other databases do, which is why the stray quote was accepted',
        'The attacker guessed a username that exists, and the query returns the row for any name it is able to match',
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
        'Escaping is slower than parameterizing, because every value is scanned twice before sending',
        "Escaping must foresee every quoting form and encoding; a bound value is never SQL",
        'Doubling quotes corrupts the stored data, because the database keeps both quote characters in the saved value',
        "Escaping only works for SELECT statements",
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
      reviewOf: 'auth-flows/web-attacks/sql-injection/login-lookup',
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
      skills: ['injection-defense', 'authentication'],
      prompt: `Export \`login(db, username, password)\` — the classic target, done right:\n\n- Look up the account with a PARAMETERIZED query: \`SELECT id, salt, password_hash FROM accounts WHERE username = ?\`. No row → \`null\`.\n- Derive \`scryptSync(password, Buffer.from(salt, 'hex'), 32, { N: 1024, r: 8, p: 1 })\` in JavaScript and compare it with the stored \`password_hash\` (hex) using \`timingSafeEqual\`. Match → return the account \`id\`; mismatch → \`null\`.\n- The password must NEVER appear in any SQL string: it is derived and compared in JS.\n\nTable \`accounts\`: \`id, username, salt, password_hash\`, where \`salt\` is 16 bytes of hex and \`password_hash\` is the 32-byte scrypt key (N = 1024, r = 8, p = 1) in hex, as in the password-storage module. Seeded users: \`ada\` (password \`hunter2\`) and \`o'hara\` (password \`tr0ub4dor\`).${SQL_CONV}`,
      starter: code`
        import { scryptSync, timingSafeEqual } from 'node:crypto';

        export function login(db, username, password) {
          // 1. parameterized SELECT by username
          // 2. derive the attempt with the row's salt, compare in constant time
        }
      `,
      solution: code`
        import { scryptSync, timingSafeEqual } from 'node:crypto';

        export function login(db, username, password) {
          const row = db.prepare('SELECT id, salt, password_hash FROM accounts WHERE username = ?').get(username);
          if (!row) return null;
          const expected = Buffer.from(row.password_hash, 'hex');
          const actual = scryptSync(password, Buffer.from(row.salt, 'hex'), expected.length, { N: 1024, r: 8, p: 1 });
          return timingSafeEqual(actual, expected) ? row.id : null;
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
            assert.equal(mod.login(db, "o'hara", 'wrong'), null);
          `,
        },
      ],
      hints: [
        'Two phases: a parameterized fetch by username only, then scrypt and timingSafeEqual in JavaScript.',
        "The historic bypass was `username = \"admin' --\"` turning the query into SELECT ... WHERE username = 'admin' -- ... — with a parameter it is a username nobody has.",
        'This is verifyPassword from the password-storage module, with the salt and hash coming from the row.',
      ],
      explanation:
        "The famous `' OR '1'='1` login bypass worked because the password comparison happened INSIDE concatenated SQL, where the attacker could rewrite it into a tautology. This design removes that surface twice over: the username is a bound parameter (so the comment trick dies), and the password never enters SQL at all — it is derived with scrypt and compared in constant time in JavaScript, as in the password-storage module. One function, two modules' defenses, zero query surface for the attacker.",
    }),
    explainBack({
      slug: 'explain-parameters',
      title: 'Explain it: injection after "we use placeholders"',
      prompt: 'explain how SQL injection can still happen in a code base whose request handlers all use placeholders, and the rule that closes both gaps.',
      points: [
        ['second-order', 'A value read back from your own tables (a name stored at signup) is still attacker data; concatenating it into a later query is second-order injection.'],
        ['identifiers', 'Sort columns and ASC/DESC cannot be bound; map the public name through an allowlist to a column literal you wrote.'],
        ['why-every-query', 'Injection is code and data sharing one channel, so the rule applies at every query, not only at the request boundary.'],
      ],
      answer: 'Values stored through a parameterized INSERT come back byte for byte, so a later query that concatenates them is injected (second order). Identifiers like a sort column cannot be bound at all. The rule: bind every value at every query, wherever it came from, and map identifiers through an allowlist of your own literals.',
      explanation: 'Placeholders protect a statement, not a value. Parameters split code and data for values; allowlists do it for structure.',
      skills: ['injection-defense'],
    }),
  ]
);

// ---------- Lesson: csrf-cors ----------

const CSRF_KEY = 'csrf-key-1';
const csrfTag = (sid) => hmacHex('csrf:' + sid, CSRF_KEY);

const CORS_POLICY = { origins: ['https://app.test', 'https://admin.app.test'], methods: ['GET', 'POST', 'PATCH'], headers: ['content-type', 'x-request-id'], credentials: true, maxAge: 600 };

const csrfLesson = lesson(
  'csrf-cors',
  'CSRF and CORS',
  `
## Attacks that never touch your parser

Not every attack sends hostile bytes to be misinterpreted. **CSRF** (cross-site request forgery) abuses the browser's own politeness: cookies are attached to requests automatically, so a form on \`evil.example\` can auto-submit \`POST /transfer\` to your bank and arrive carrying the victim's real, valid session cookie. The server sees an authenticated request; the user saw a meme page. The defenses are a **CSRF token** (a value tied to the session that your pages include in forms and the attacker's page cannot know), \`SameSite=Lax\` cookies as a second layer, and refusing state changes on \`GET\`.

### Worked example: token verification

\`\`\`js
const expected = Buffer.from(createHmac('sha256', key)
  .update('csrf:' + sessionId)          // 1. derive the session's token
  .digest('hex'));
if (typeof submitted !== 'string' || submitted.length === 0) return false;  // 2. absent is not equal
const given = Buffer.from(submitted);
return given.length === expected.length && timingSafeEqual(given, expected); // 3. constant-time compare
\`\`\`

Line 1 derives the token from the session with a server-side key, so no storage is needed and no other session's token matches. Line 2 is easy to forget: an attacker who omits the field must not sail past a sloppy \`undefined === undefined\` comparison. Line 3 compares in constant time, like every secret comparison in this course.

## CORS is about reading, not sending

The same-origin policy lets a page *send* requests anywhere but not *read* the responses from another origin. **CORS** is how your API relaxes that for origins you trust: the browser asks (with an \`Origin\` header, and a **preflight** \`OPTIONS\` request before non-simple requests such as \`PATCH\` or a JSON \`Content-Type\`), and your server answers with \`Access-Control-Allow-*\` headers.

Two consequences matter for security:

- **CORS is not a CSRF defense.** A cross-site form POST is a "simple" request: the browser sends it, cookies and all, without asking. CORS only decides whether the attacker's page may read the reply.
- **A permissive CORS policy is a data leak.** Reflecting any \`Origin\` together with \`Access-Control-Allow-Credentials: true\` lets every website read your users' private API responses with their cookies. Allow an exact list of origins, add \`Vary: Origin\`, and never allow-list \`null\`.

### Common mistakes

- Putting the CSRF check only on "important" routes: every state-changing route needs it.
- Matching allowed origins with \`endsWith('app.test')\`, which also matches \`evilapp.test\`.
- Answering the preflight correctly but forgetting the CORS headers on the real response (or the reverse).
`,
  [
    quiz({
      slug: 'quiz-csrf-mechanism',
      title: 'Why does CSRF work at all?',
      prompt: "A user is logged into bank.example in one tab and visits evil.example in another. evil.example auto-submits a hidden form to `bank.example/transfer`, and the bank processes it as the user. What made this possible?",
      options: [
        "A script on evil.example read the bank's session cookie and sent it along with the form",
        "The browser attaches bank.example's cookies to requests to it, whoever starts them",
        'The bank served its pages over plain HTTP, so the form could read the cookie',
        'The user had ticked "remember me" when they logged in',
      ],
      answer: 1,
      skills: ['tokens', 'injection-defense'],
      explanation:
        "No theft occurs, and that is what makes CSRF slippery. The cookie never leaves the browser; the attacker only causes the browser to USE it, so the forged request arrives authenticated. The same-origin policy stops evil.example from reading the response, but the transfer has already happened. The server must demand proof that the request came from its own pages (a CSRF token the foreign page cannot read), and SameSite cookies stop browsers volunteering the cookie cross-site.",
    }),
    quiz({
      slug: 'quiz-samesite',
      title: 'What SameSite=Lax does',
      prompt: 'A session cookie is marked `SameSite=Lax`. Which attacker capability does this remove?',
      options: [
        'Reading the cookie from JavaScript running on the page',
        'Sending the cookie over plain HTTP when the user follows an old http:// link',
        "Having it attached to evil.example's auto-submitted cross-site POST",
        'Guessing the session id by brute force, because browsers rate-limit Lax cookies',
      ],
      answer: 2,
      skills: ['tokens'],
      explanation:
        "SameSite tells the browser when a cookie may accompany a cross-site request: Lax withholds it from cross-site subrequests and form POSTs (the CSRF vector) while still sending it when the user genuinely clicks a link to your site. Reading from JS is HttpOnly's job and plain HTTP is Secure's; the three flags cover three different routes.",
    }),
    quiz({
      slug: 'quiz-cors-not-csrf',
      title: 'No CORS headers: is the API safe from CSRF?',
      prompt: 'Your API sends no CORS headers at all and uses cookie sessions. evil.example auto-submits a form `POST /api/transfer` (form-encoded). What happens?',
      options: [
        'The POST is sent with cookies and runs; evil.example just cannot read the reply',
        'The browser blocks the request before sending it, because the API sent no CORS headers',
        'The browser sends it without cookies, because CORS strips them by default',
        'The request fails its preflight, so the server never sees it',
      ],
      answer: 0,
      skills: ['tokens', 'http-semantics'],
      hints: ['Does a plain form POST trigger a preflight?'],
      explanation: 'A form POST is a simple request: no preflight, cookies attached, the handler runs. CORS only controls whether the calling page may read the response, so it never protects state changes. That is still the CSRF token\'s (and SameSite\'s) job.',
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
          hints: ["The message is 'csrf:' + sessionId; the prefix keeps this HMAC distinct from any other HMAC of the session id."],
          why: "Binding the token to the SESSION is the core of the defense: evil.example would need this user's token, but it cannot read your pages (same-origin policy) and cannot compute the HMAC without the server key. The 'csrf:' prefix is domain separation: the same key signing different kinds of messages must never produce interchangeable tags.",
        },
        {
          slug: 'verify-csrf',
          fn: 'verifyCsrf',
          tier: 'core',
          desc: "verifies a submitted CSRF token: recompute the expected token for `sessionId` under `key` (HMAC-SHA256 hex of `'csrf:' + sessionId`) and return `true` only when `submitted` is a nonempty string equal to it. Compare with `timingSafeEqual` on Buffers after checking the lengths match. Missing, empty, or non-string submissions are `false`: absence must fail closed",
          cases: [
            { args: ['sess-1', CSRF_KEY, csrfTag('sess-1')], expect: true },
            { args: ['sess-1', CSRF_KEY, csrfTag('sess-2')], expect: false },
            { args: ['sess-1', CSRF_KEY, csrfTag('sess-1').slice(0, 20)], expect: false },
            { args: ['sess-1', CSRF_KEY, ''], expect: false },
            { args: ['sess-1', CSRF_KEY, null], expect: false },
            { args: ['sess-1', CSRF_KEY, ['x']], expect: false },
          ],
          starter: "import { createHmac, timingSafeEqual } from 'node:crypto';\n\nexport function verifyCsrf(sessionId, key, submitted) {\n  // recompute, guard the submitted value, then compare in constant time\n}\n",
          sol: code`
            import { createHmac, timingSafeEqual } from 'node:crypto';

            export function verifyCsrf(sessionId, key, submitted) {
              if (typeof submitted !== 'string' || submitted.length === 0) return false;
              const expected = Buffer.from(createHmac('sha256', key).update('csrf:' + sessionId).digest('hex'));
              const given = Buffer.from(submitted);
              return given.length === expected.length && timingSafeEqual(given, expected);
            }
          `,
          hints: ['Guard first: non-string and empty submissions return false before any comparison.', '`timingSafeEqual` throws on different lengths, so compare lengths first (the truncated case).'],
          why: "The second case is the subtle one: the attacker DID obtain a real token (their own, from their own account) and replayed it against the victim's session. Deriving tokens per session makes that worthless. The guards close the other classic hole, a tokenless forgery compared against an undefined lookup, and the constant-time compare keeps response timing from revealing how many characters matched.",
        },
      ],
      (p) =>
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
          skills: ['tokens', 'injection-defense'],
          tier: p.tier,
        })
    ),
    fnEx({
      slug: 'cors-headers',
      title: 'Answer CORS requests from an allowlist',
      difficulty: 2,
      tier: 'core',
      skills: ['http-semantics', 'injection-defense'],
      prompt: code`
        Export \`corsHeaders(req, policy)\` returning the CORS response headers (a plain object) for one request.
        \`req\` is \`{ method, origin, requestMethod, requestHeaders }\` (the last two come from a preflight's
        \`Access-Control-Request-*\` headers and may be missing); \`policy\` is \`{ origins, methods, headers, credentials, maxAge }\`.

        - No \`origin\`, or an origin not **exactly** in \`policy.origins\`: return \`{}\` (the browser then refuses to share the response).
        - Allowed origin: \`'Access-Control-Allow-Origin'\` is that origin (never \`*\` with credentials), \`'Vary': 'Origin'\`, and \`'Access-Control-Allow-Credentials': 'true'\` when \`policy.credentials\` is true.
        - A **preflight** is \`method === 'OPTIONS'\` with a \`requestMethod\`. If \`requestMethod\` is not in \`policy.methods\`, or any requested header (comma-separated, trimmed, case-insensitive) is not in \`policy.headers\` (lower-case), return \`{}\`. Otherwise also set \`'Access-Control-Allow-Methods'\` (methods joined with \`', '\`), \`'Access-Control-Allow-Headers'\` (headers joined with \`', '\`) and \`'Access-Control-Max-Age'\` (\`String(maxAge)\`).
      `,
      fn: 'corsHeaders',
      cases: [
        { args: [{ method: 'GET', origin: 'https://app.test' }, CORS_POLICY], expect: { 'Access-Control-Allow-Origin': 'https://app.test', Vary: 'Origin', 'Access-Control-Allow-Credentials': 'true' } },
        { args: [{ method: 'GET', origin: 'https://evilapp.test' }, CORS_POLICY], expect: {} },
        { args: [{ method: 'GET', origin: 'https://app.test.evil.example' }, CORS_POLICY], expect: {} },
        { args: [{ method: 'GET', origin: 'null' }, CORS_POLICY], expect: {} },
        { args: [{ method: 'GET' }, CORS_POLICY], expect: {} },
        { args: [{ method: 'OPTIONS', origin: 'https://admin.app.test', requestMethod: 'PATCH', requestHeaders: 'Content-Type, X-Request-Id' }, CORS_POLICY],
          expect: { 'Access-Control-Allow-Origin': 'https://admin.app.test', Vary: 'Origin', 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'GET, POST, PATCH', 'Access-Control-Allow-Headers': 'content-type, x-request-id', 'Access-Control-Max-Age': '600' } },
        { args: [{ method: 'OPTIONS', origin: 'https://app.test', requestMethod: 'DELETE' }, CORS_POLICY], expect: {} },
        { args: [{ method: 'OPTIONS', origin: 'https://app.test', requestMethod: 'POST', requestHeaders: 'content-type, authorization' }, CORS_POLICY], expect: {} },
        { args: [{ method: 'GET', origin: 'https://app.test' }, { ...CORS_POLICY, credentials: false }], expect: { 'Access-Control-Allow-Origin': 'https://app.test', Vary: 'Origin' } },
        { args: [{ method: 'OPTIONS', origin: 'https://app.test', requestMethod: 'GET' }, { ...CORS_POLICY, credentials: false, maxAge: 60 }],
          expect: { 'Access-Control-Allow-Origin': 'https://app.test', Vary: 'Origin', 'Access-Control-Allow-Methods': 'GET, POST, PATCH', 'Access-Control-Allow-Headers': 'content-type, x-request-id', 'Access-Control-Max-Age': '60' } },
      ],
      starter: code`
        export function corsHeaders(req, policy) {
          // 1. exact origin allowlist  2. base headers  3. preflight checks and extra headers
        }
      `,
      solution: code`
        export function corsHeaders(req, policy) {
          if (!req.origin || !policy.origins.includes(req.origin)) return {};
          const out = { 'Access-Control-Allow-Origin': req.origin, Vary: 'Origin' };
          if (policy.credentials) out['Access-Control-Allow-Credentials'] = 'true';
          if (req.method === 'OPTIONS' && req.requestMethod) {
            if (!policy.methods.includes(req.requestMethod)) return {};
            const asked = String(req.requestHeaders ?? '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
            if (!asked.every((h) => policy.headers.includes(h))) return {};
            out['Access-Control-Allow-Methods'] = policy.methods.join(', ');
            out['Access-Control-Allow-Headers'] = policy.headers.join(', ');
            out['Access-Control-Max-Age'] = String(policy.maxAge);
          }
          return out;
        }
      `,
      hints: [
        '`policy.origins.includes(req.origin)` is an exact match; `endsWith` would let evilapp.test in.',
        'Echo the one allowed origin and add `Vary: Origin`, so caches keep one copy per origin.',
        'Split the requested headers on commas, trim and lower-case them, then require every one to be allowed.',
      ],
      explanation:
        'Exact matching is the whole security property: the look-alike origins and the literal `null` origin (sent by sandboxed iframes and file pages) get nothing. Credentials plus an echoed origin is safe only because the origin passed the allowlist. Rejecting a preflight for an unlisted method or header stops the browser before the real request is sent.',
    }),
    spotEx({
      slug: 'spot-cors-reflect',
      title: 'Any site can read /api/me',
      prompt: 'A scanner reports that a page on **any** website can `fetch("https://api.app.test/api/me", { credentials: "include" })` and read the logged-in user\'s profile. Click the line that has to change.',
      code: code`
        function cors(req, res, next) {
          const origin = req.headers.origin;
          if (origin) {
            res.setHeader('Access-Control-Allow-Origin', origin);
            res.setHeader('Access-Control-Allow-Credentials', 'true');
            res.setHeader('Vary', 'Origin');
          }
          next();
        }`,
      bugLines: [3],
      hints: ['Which origins get the headers?'],
      explanation: 'Line 3 trusts every origin, and line 4 then echoes it back with credentials allowed, which is the same as a wildcard that also works with cookies. The condition must be an exact allowlist: `if (ALLOWED_ORIGINS.has(origin))`. Lines 4–6 are fine once only trusted origins reach them.',
      skills: ['debugging', 'http-semantics'],
    }),
    explainBack({
      slug: 'explain-csrf-cors',
      title: 'Explain it: CSRF tokens versus CORS',
      prompt: 'explain why a CSRF token stops a forged cross-site form POST, and why CORS headers do not.',
      points: [
        ['token-unknowable', 'The token is tied to the session and embedded in your own pages, which the attacker\'s page cannot read, so a forged form cannot include it.'],
        ['cors-reads', 'CORS only decides whether a page may read a response; a simple form POST is sent with cookies regardless.'],
      ],
      answer: 'The browser attaches cookies to the forged POST, but not the CSRF token: it is derived from the session and only appears in pages from your origin, which evil.example cannot read, so the check fails. CORS does not help, because a simple form POST is sent and runs without any preflight; CORS only controls who may read the reply.',
      explanation: 'CSRF is about unwanted sends; CORS is about permitted reads. Mixing them up leads to APIs that think "no CORS headers" means "safe".',
      skills: ['tokens', 'http-semantics'],
    }),
  ]
);

// ---------- Lesson: redirects-rate-limits ----------

const SAFE_REDIRECT = code`
  export function safeRedirect(target) {
    if (typeof target !== 'string' || !target.startsWith('/')) return '/';
    if (target.startsWith('//') || target.includes('\\\\')) return '/';
    if (/[\\x00-\\x1f\\x7f]/.test(target)) return '/';
    return target;
  }
`;

const redirectLesson = lesson(
  'redirects-rate-limits',
  'Open Redirects and Rate Limits',
  `
## Validate where you send people

\`/login?next=/settings\` is convenient, and \`/login?next=https://evil.example\` turns your trusted domain into a phishing launcher: the victim checks the link, sees your host, logs in, and lands on the attacker's look-alike page. An **open redirect** is fixed like any other input problem: allowlist the shape. Accept only a site-relative path that starts with exactly one \`/\`.

Browsers add two traps. They treat a backslash like a slash (\`/\\evil.example\` acts like \`//evil.example\`, a protocol-relative URL), and they **delete tab, newline and carriage-return characters** from URLs before parsing, so \`/<tab>/evil.example\` (sent as \`%09\` in \`?next=\`) also becomes \`//evil.example\`. The rule below rejects both. An equally good design resolves the target with \`new URL(target, ourOrigin)\` and requires the result's origin to equal ours.

### Worked example

\`\`\`js
export function safeRedirect(target) {
  if (typeof target !== 'string' || !target.startsWith('/')) return '/';
  if (target.startsWith('//') || target.includes('\\\\')) return '/';
  if (/[\\x00-\\x1f\\x7f]/.test(target)) return '/';   // control characters
  return target;
}
\`\`\`

## Brute force is answered by counting

Perfect password storage does not stop **online** guessing: the attacker asks your login endpoint, which checks each guess for free. Rate limits turn millions of free guesses into a few expensive ones. A **fixed window** keeps two integers per client (window start, count). A **sliding window** keeps the timestamps of allowed requests and judges each new one against the last \`windowMs\`. A **lockout** blocks an account for a cooldown after repeated failures. All of them are pure functions over an injected clock here, so tests are exact.

### Common mistakes

- Validating redirect targets with a blocklist of known-bad hosts instead of requiring a same-site relative path.
- Normalizing a suspicious target into something "safe" instead of rejecting it.
- Rate limiting per IP only (attackers have many) or per account only (anyone can lock a victim out); combine both.
`,
  [
    quiz({
      slug: 'quiz-rate-limit-why',
      title: 'What rate limiting actually defends',
      prompt: 'A login endpoint has no rate limiting. Password hashing is perfect, injection is impossible. What attack remains cheap and effective?',
      options: [
        'SQL injection through the username field, because unlimited attempts let an attacker try every payload',
        'Online password guessing: brute force, or replaying leaked email and password pairs',
        'Cross-site scripting in the login form',
        'Session fixation, because without a limit an attacker can plant a login cookie in many browsers',
      ],
      answer: 1,
      skills: ['rate-limiting', 'authentication'],
      explanation:
        'Perfect storage does not stop ONLINE guessing: the attacker simply asks your login endpoint, which checks each guess for free. Credential stuffing is the volume version: leaked pairs from other sites, replayed everywhere, succeed because people reuse passwords. Rate limits, lockouts with cooldowns, and per-account counters turn millions of free guesses into a few expensive ones.',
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
      skills: ['rate-limiting'],
      hints: ['Track which timestamps survive the filter at each call; blocked attempts are never recorded.'],
      explanation:
        'The first three attempts fill the window; attempt four at t=300 still sees all three inside the last 1000 ms and is blocked, and blocked attempts are not recorded, so hammering cannot keep the window full. By t=1150 only the stamp at 200 remains (0 and 100 have aged out), so the request is allowed again. The window slides; it never resets all at once.',
    }),
    fnEx({
      slug: 'safe-redirect',
      title: 'safeRedirect',
      difficulty: 2,
      tier: 'core',
      skills: ['crud-validation', 'injection-defense'],
      prompt: "Export a function `safeRedirect(target)` that validates a post-login redirect target (the `?next=` parameter): return `target` only when it is a string that starts with a single `/` (so `//evil.example` is out), and contains no backslash and no control character (codes 0–31 and 127). Browsers silently strip tab and newline from URLs, so `/\\t/evil.example` would become `//evil.example`. Everything else (absolute URLs, protocol-relative URLs, `javascript:` URIs, non-strings) returns the safe fallback `'/'`.",
      fn: 'safeRedirect',
      cases: [
        { args: ['/dashboard'], expect: '/dashboard' },
        { args: ['/account/settings?tab=2'], expect: '/account/settings?tab=2' },
        { args: ['//evil.example/phish'], expect: '/' },
        { args: ['https://evil.example/'], expect: '/' },
        { args: ['/\\evil.example'], expect: '/' },
        { args: ['/\t/evil.example'], expect: '/' },
        { args: ['/\n/evil.example'], expect: '/' },
        { args: ['/\r/evil.example'], expect: '/' },
        { args: ['javascript:alert(1)'], expect: '/' },
        { args: [''], expect: '/' },
        { args: [['/admin']], expect: '/' },
      ],
      starter: "export function safeRedirect(target) {\n  // allowlist a shape: one leading slash, no second slash, no backslash, no control characters\n}\n",
      solution: SAFE_REDIRECT,
      hints: [
        'Requiring a leading "/" already kills absolute and javascript: URLs.',
        'Two more holes to plug: "//host" is protocol-relative (a real URL!), and browsers treat "/\\host" like "//host".',
        'Browsers delete tab and newline characters from a URL before parsing it. What does "/<tab>/evil.example" become?',
      ],
      explanation:
        'The shape allowlist (one leading slash, then anything local) is the whole fix. The backslash and control-character rules cover genuine browser quirks: "/\\evil.example" is normalized like a protocol-relative URL, and tab or newline characters are stripped, so "/\\t/evil.example" (sent as `%09` in `?next=`) also becomes "//evil.example". URL parsing has corners, which is why rejecting beats normalizing.',
    }),
    testEx({
      slug: 'test-safe-redirect',
      title: 'Write the tests that catch redirect bypasses',
      tier: 'core',
      format: 'test-writing',
      skills: ['testing', 'injection-defense'],
      subject: 'redirect.js',
      implementation: SAFE_REDIRECT,
      bugs: [
        { name: 'allows protocol-relative //host', replace: ["target.startsWith('//') || ", ''] },
        { name: 'allows a backslash', replace: [" || target.includes('\\\\')", ''] },
        { name: 'allows tab and newline', replace: ['[\\x00-\\x1f\\x7f]', '[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f]'] },
        { name: 'returns null instead of the safe fallback', replace: ["!target.startsWith('/')) return '/';", "!target.startsWith('/')) return null;"] },
      ],
      prompt: 'Four versions of `safeRedirect` shipped over the years, each with one regression. Write `node:test` tests against `./redirect.js` that pass on the correct module and fail on every buggy one. Think like an attacker filling in `?next=`.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { safeRedirect } from './redirect.js';

        test('keeps local paths', () => {
          assert.equal(safeRedirect('/dashboard?tab=2'), '/dashboard?tab=2');
        });
        test('rejects absolute and protocol-relative URLs', () => {
          assert.equal(safeRedirect('https://evil.example/'), '/');
          assert.equal(safeRedirect('//evil.example'), '/');
        });
        test('rejects backslash and control-character tricks', () => {
          assert.equal(safeRedirect('/\\\\evil.example'), '/');
          assert.equal(safeRedirect('/\\t/evil.example'), '/');
          assert.equal(safeRedirect('/\\n/evil.example'), '/');
        });
      `,
      hints: ['One assertion per bypass: protocol-relative, backslash, tab, newline.', 'Also pin the fallback value for an absolute URL, not just "not equal to the input".'],
      explanation: 'Each regression removes one rule, so each needs an input only that rule rejects: `//host`, `/\\host`, `/<tab>/host`. Asserting the exact fallback `\'/\'` (not just "something else") catches the null regression, which would crash a `res.redirect(null)` later. These are the tests reviewer B found missing from the original guard.',
    }),
    ...variants(
      [
        {
          slug: 'fixed-window', reviewOf: 'auth-flows/web-attacks/redirects-rate-limits/login-lockout',
          fn: 'fixedWindow',
          desc: "advances a fixed-window rate limiter one step. State is `{ windowStart, count }` or `null` before the first request. Compute `windowStart = now - (now % windowMs)`. A request in a NEW window (no state, or a different windowStart) starts `{ windowStart, count: 1 }` and is allowed; in the current window it is allowed only while `count < limit` (increment it); otherwise blocked, state unchanged. Return `{ allowed, state }`",
          cases: [
            { args: [null, 100, 2, 1000], expect: { allowed: true, state: { windowStart: 0, count: 1 } } },
            { args: [{ windowStart: 0, count: 1 }, 500, 2, 1000], expect: { allowed: true, state: { windowStart: 0, count: 2 } } },
            { args: [{ windowStart: 0, count: 2 }, 900, 2, 1000], expect: { allowed: false, state: { windowStart: 0, count: 2 } } },
            { args: [{ windowStart: 0, count: 2 }, 1200, 2, 1000], expect: { allowed: true, state: { windowStart: 1000, count: 1 } } },
            { args: [{ windowStart: 0, count: 2 }, 1000, 2, 1000], expect: { allowed: true, state: { windowStart: 1000, count: 1 } } },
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
          why: "Fixed windows are the limiter you can store in two integers per client, which is why they guard most real APIs. Time arrives as a parameter, so every branch is a plain assertion rather than a flaky sleep-based test. Known weakness: a burst at 999 and another at 1001 straddles the boundary and gets twice the limit through; the sliding window fixes exactly that.",
        },
        {
          slug: 'sliding-window',
          fn: 'slidingLimit',
          desc: "advances a sliding-window limiter: given the array of previously ALLOWED request timestamps, keep only those with `t > now - windowMs`; if fewer than `limit` remain, the request is allowed and `now` is appended. Return `{ allowed, timestamps }` (the pruned, and possibly extended, array). Blocked requests are NOT recorded",
          cases: [
            { args: [[], 1000, 3, 1000], expect: { allowed: true, timestamps: [1000] } },
            { args: [[0, 100, 200], 300, 3, 1000], expect: { allowed: false, timestamps: [0, 100, 200] } },
            { args: [[0, 100, 200], 1150, 3, 1000], expect: { allowed: true, timestamps: [200, 1150] } },
            { args: [[900, 950], 1000, 3, 1000], expect: { allowed: true, timestamps: [900, 950, 1000] } },
            { args: [[0, 100, 200], 1000, 3, 1000], expect: { allowed: true, timestamps: [100, 200, 1000] } },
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
          hints: ['Prune FIRST: old stamps must not count against the client.', 'Append now only on the allowed branch; denied attempts must not extend the block.'],
          why: "The sliding window judges every request against the actual last windowMs instead of calendar-aligned buckets, closing the fixed window's boundary-burst hole at the cost of storing a timestamp per allowed request. Not recording blocked attempts is a deliberate anti-lockout choice: otherwise an attacker hammering a victim's IP could keep the window permanently full.",
        },
      ],
      (p) =>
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
          skills: ['rate-limiting'],
          reviewOf: p.reviewOf,
        })
    ),
    fnEx({
      slug: 'login-lockout',
      title: 'Challenge: lockout state machine',
      difficulty: 3,
      skills: ['rate-limiting', 'authentication'],
      prompt: code`
        Export \`loginStep(state, ok, now)\`: one step of a brute-force lockout, as a pure
        state machine. State is \`{ fails, blockedUntil }\` (a fresh account starts at
        \`{ fails: 0, blockedUntil: 0 }\`); \`ok\` says whether the password was correct;
        \`now\` is the injected clock. Rules, in order:

        - If \`now < blockedUntil\`: return \`{ state, status: 'blocked' }\` with the state
          UNCHANGED. While blocked, even a correct password is rejected and nothing is counted.
        - If \`ok\`: success resets everything: \`{ state: { fails: 0, blockedUntil: 0 }, status: 'ok' }\`.
        - Otherwise it is a failure: \`fails\` becomes \`state.fails + 1\`; when the new count
          reaches 3 or more, \`blockedUntil\` becomes \`now + 60000\` (a 60 s cooldown), else \`0\`.
          Return \`{ state: { fails, blockedUntil }, status: 'fail' }\`.
      `,
      fn: 'loginStep',
      cases: [
        { args: [{ fails: 0, blockedUntil: 0 }, true, 1000], expect: { state: { fails: 0, blockedUntil: 0 }, status: 'ok' } },
        { args: [{ fails: 0, blockedUntil: 0 }, false, 1000], expect: { state: { fails: 1, blockedUntil: 0 }, status: 'fail' } },
        { args: [{ fails: 1, blockedUntil: 0 }, false, 2000], expect: { state: { fails: 2, blockedUntil: 0 }, status: 'fail' } },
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
        'Three ordered rules: check blocked BEFORE looking at ok.',
        'A correct password during the cooldown is still "blocked".',
        'Past the threshold, every further failure re-arms the full cooldown.',
      ],
      explanation:
        'Rejecting correct passwords during the cooldown looks harsh but is the point: if a correct guess ended the block early, the attacker could keep guessing at full speed and simply win the moment they hit it. Because the machine is pure (state in, state out, clock injected), these cases pin down its whole behavior, including the exact moment the block ends.',
    }),
    explainBack({
      slug: 'explain-redirect-rules',
      title: 'Explain it: a redirect guard that holds',
      prompt: 'explain why a `?next=` redirect guard must reject `//host`, `/\\host` and targets containing tab or newline characters, even though they all start with `/`.',
      points: [
        ['protocol-relative', '`//host` is a protocol-relative URL, and browsers treat `/\\host` the same way, so both leave your site.'],
        ['stripped-controls', 'Browsers delete tab and newline before parsing, so `/<tab>/host` becomes `//host`; reject control characters instead of normalizing.'],
      ],
      answer: 'A leading slash is not enough: //evil.example is a protocol-relative URL to another host, browsers read /\\evil.example the same way, and they silently delete tab and newline, so /<tab>/evil.example becomes //evil.example after the check passed. Reject all three shapes, or resolve the URL and require our own origin.',
      explanation: 'The validator and the browser must agree on what the string means. Rejecting anything ambiguous is safer than predicting every parser quirk.',
      skills: ['crud-validation', 'injection-defense'],
    }),
  ]
);

// ---------- Lesson: ssrf ----------

const DNS = {
  'hooks.customer.example': ['93.184.216.34'],
  'multi.customer.example': ['93.184.216.34', '151.101.1.69'],
  'rebind.example': ['93.184.216.34', '127.0.0.1'],
  'internal.example': ['10.0.0.5'],
  'localhost': ['127.0.0.1'],
};

const IS_BLOCKED = code`
  function isBlockedIPv4(ip) {
    const parts = String(ip).split('.');
    if (parts.length !== 4 || !parts.every((p) => /^(0|[1-9]\\d{0,2})$/.test(p) && Number(p) <= 255)) return true;
    const [a, b] = parts.map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
`;

const ssrfLesson = lesson(
  'ssrf',
  'SSRF: Webhooks and URL Imports',
  `
## When your server fetches a URL the user chose

Webhooks, "import from URL", avatar URLs, link previews and PDF renderers all make your **server** send a request to an address a user supplied. **Server-side request forgery (SSRF)** is pointing that request at something only the server can reach:

- \`http://169.254.169.254/latest/meta-data/\`: the cloud metadata service, which hands out the machine's credentials;
- \`http://localhost:6379\` or \`http://10.0.0.5/admin\`: internal services that trust anything on the private network.

The response may come straight back to the attacker (a preview, an import error message) or the request alone may do damage. Uploads add a cousin: an "image" fetched from a URL, or an uploaded SVG/HTML file served from your own origin, becomes stored XSS. Serve user files from a separate domain with \`Content-Disposition: attachment\` and \`X-Content-Type-Options: nosniff\`, and check magic bytes rather than the extension.

### The defense is a pipeline

1. Parse with \`new URL()\`. Allow only \`https:\`, no username or password, default port only.
2. Resolve the hostname and check **every** address it resolves to. Block loopback, private, link-local, carrier-grade NAT and multicast ranges. The WHATWG parser normalizes \`https://0x7f000001/\` and \`https://2130706433/\` to \`127.0.0.1\`, so check the parsed hostname, not the raw text.
3. Connect to the address you checked (pin it), so a DNS answer that changes between check and connect (DNS rebinding) cannot slip in.
4. Do not follow redirects, or re-run the whole check on every hop. Set a timeout and a response-size cap.

### Worked example: the address check

\`\`\`js
function isBlockedIPv4(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^(0|[1-9]\\d{0,2})$/.test(p) && Number(p) <= 255)) return true; // fail closed
  const [a, b] = parts.map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}
\`\`\`

Anything that is not a plain dotted quad is blocked, including leading zeros (some parsers read \`010\` as octal 8). Then each blocked range is one comparison on the first two octets.

### Common mistakes

- Checking the hostname string (\`startsWith('10.')\`, \`!== 'localhost'\`) instead of the resolved addresses.
- Checking the first DNS answer only, when the name also resolves to \`127.0.0.1\`.
- Letting the HTTP client follow a \`302\` to the metadata address after the URL passed every check.
`,
  [
    quiz({
      slug: 'quiz-ssrf-target',
      title: 'The classic SSRF target',
      prompt: 'Customers can register a webhook URL that your server POSTs order events to. Your app runs on a cloud VM. Which registered URL is the classic SSRF attack?',
      options: [
        'http://169.254.169.254/latest/meta-data/',
        'https://hooks.customer.example/v1/orders/notify',
        'https://evil.example/collect?all=orders&from=you',
        'ftp://files.example/upload',
      ],
      answer: 0,
      skills: ['injection-defense', 'http-semantics'],
      hints: ['Which address can only your server reach?'],
      explanation: 'The link-local metadata address answers only from inside the VM and returns credentials for the machine\'s cloud role. Sending events to an attacker\'s own URL is what a webhook does by design (scope the payload instead), and an ftp: URL should simply fail the scheme check.',
    }),
    fnEx({
      slug: 'is-blocked-ipv4',
      title: 'Block internal IPv4 addresses',
      difficulty: 2,
      skills: ['injection-defense', 'crud-validation'],
      prompt: 'Export `isBlockedIPv4(ip)` returning `true` when an outbound request to this address must be refused: anything that is not exactly four dot-separated decimal octets 0–255 without leading zeros (fail closed), or an address in `0.0.0.0/8`, `10.0.0.0/8`, `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.168.0.0/16`, `100.64.0.0/10`, or `224.0.0.0` and above. Public addresses return `false`.',
      fn: 'isBlockedIPv4',
      cases: [
        { args: ['93.184.216.34'], expect: false },
        { args: ['8.8.8.8'], expect: false },
        { args: ['10.1.2.3'], expect: true },
        { args: ['127.0.0.1'], expect: true },
        { args: ['169.254.169.254'], expect: true },
        { args: ['172.16.0.1'], expect: true },
        { args: ['172.31.255.255'], expect: true },
        { args: ['172.32.0.1'], expect: false },
        { args: ['172.15.0.1'], expect: false },
        { args: ['192.168.1.1'], expect: true },
        { args: ['100.64.0.1'], expect: true },
        { args: ['100.127.255.255'], expect: true },
        { args: ['100.128.0.1'], expect: false },
        { args: ['100.63.0.1'], expect: false },
        { args: ['0.0.0.0'], expect: true },
        { args: ['224.0.0.1'], expect: true },
        { args: ['223.255.255.255'], expect: false },
        { args: ['256.1.1.1'], expect: true },
        { args: ['010.0.0.1'], expect: true },
        { args: ['1.2.3'], expect: true },
      ],
      starter: 'export function isBlockedIPv4(ip) {\n  // validate the shape first (fail closed), then check the ranges\n}\n',
      solution: IS_BLOCKED + '\nexport { isBlockedIPv4 };\n',
      hints: ['Validate each octet with `/^(0|[1-9]\\d{0,2})$/` and `<= 255`; return true when that fails.', '172.16.0.0/12 means the second octet is 16 to 31; 100.64.0.0/10 means 64 to 127.'],
      explanation: 'Range checks on the first two octets cover every block that matters for SSRF. Failing closed on anything unusual (leading zeros, missing octets, out-of-range numbers) means a parser disagreement can only make the check stricter, never looser.',
    }),
    fnEx({
      slug: 'check-webhook-url',
      title: 'Vet a webhook URL',
      difficulty: 2,
      skills: ['injection-defense', 'http-semantics'],
      prompt: code`
        Export \`checkWebhookUrl(raw, dns)\`. \`dns\` maps a hostname to the array of IPv4 addresses it resolves to (an injected
        resolver; an unknown name resolves to \`[]\`). Return \`{ ok: true, url, address }\` (\`url\` is the parsed \`href\`,
        \`address\` the first resolved address, to pin the connection) or \`{ ok: false, reason }\`, checking in this order:

        1. \`'invalid-url'\`: \`new URL(raw)\` throws;
        2. \`'scheme'\`: the protocol is not \`https:\`;
        3. \`'credentials'\`: the URL has a username or password;
        4. \`'port'\`: the port is set and is not \`443\` (\`url.port\` is \`''\` for the default);
        5. \`'blocked-address'\`: the hostname is an IPv6 literal (starts with \`[\`), or is an IPv4 literal that is blocked, or **any** resolved address is blocked;
        6. \`'unresolved'\`: a hostname that is not an IPv4 literal resolves to no addresses.

        An IPv4 literal (four dot-separated numbers after parsing) "resolves" to itself. Use the blocked ranges from the previous exercise.
      `,
      fn: 'checkWebhookUrl',
      cases: [
        { args: ['https://hooks.customer.example/v1/orders', DNS], expect: { ok: true, url: 'https://hooks.customer.example/v1/orders', address: '93.184.216.34' } },
        { args: ['https://multi.customer.example', DNS], expect: { ok: true, url: 'https://multi.customer.example/', address: '93.184.216.34' } },
        { args: ['http://hooks.customer.example/', DNS], expect: { ok: false, reason: 'scheme' } },
        { args: ['https://user:pw@hooks.customer.example/', DNS], expect: { ok: false, reason: 'credentials' } },
        { args: ['https://hooks.customer.example:8443/', DNS], expect: { ok: false, reason: 'port' } },
        { args: ['https://hooks.customer.example:443/', DNS], expect: { ok: true, url: 'https://hooks.customer.example/', address: '93.184.216.34' } },
        { args: ['https://169.254.169.254/latest/meta-data/', DNS], expect: { ok: false, reason: 'blocked-address' } },
        { args: ['https://0x7f000001/', DNS], expect: { ok: false, reason: 'blocked-address' } },
        { args: ['https://2130706433/', DNS], expect: { ok: false, reason: 'blocked-address' } },
        { args: ['https://[::1]/', DNS], expect: { ok: false, reason: 'blocked-address' } },
        { args: ['https://rebind.example/', DNS], expect: { ok: false, reason: 'blocked-address' } },
        { args: ['https://internal.example/', DNS], expect: { ok: false, reason: 'blocked-address' } },
        { args: ['https://localhost/', DNS], expect: { ok: false, reason: 'blocked-address' } },
        { args: ['https://nowhere.example/', DNS], expect: { ok: false, reason: 'unresolved' } },
        { args: ['https://93.184.216.34/hook', DNS], expect: { ok: true, url: 'https://93.184.216.34/hook', address: '93.184.216.34' } },
        { args: ['not a url', DNS], expect: { ok: false, reason: 'invalid-url' } },
        { args: ['http://user@169.254.169.254:8080/', DNS], expect: { ok: false, reason: 'scheme' } },
      ],
      starter: 'export function checkWebhookUrl(raw, dns) {\n  // parse, then scheme, credentials, port, addresses\n}\n',
      solution: IS_BLOCKED + '\n\n' + code`
        export function checkWebhookUrl(raw, dns) {
          let url;
          try { url = new URL(raw); } catch { return { ok: false, reason: 'invalid-url' }; }
          if (url.protocol !== 'https:') return { ok: false, reason: 'scheme' };
          if (url.username || url.password) return { ok: false, reason: 'credentials' };
          if (url.port !== '' && url.port !== '443') return { ok: false, reason: 'port' };
          const host = url.hostname;
          if (host.startsWith('[')) return { ok: false, reason: 'blocked-address' };
          const literal = /^\\d+\\.\\d+\\.\\d+\\.\\d+$/.test(host);
          const addresses = literal ? [host] : (dns[host] ?? []);
          if (addresses.some(isBlockedIPv4)) return { ok: false, reason: 'blocked-address' };
          if (addresses.length === 0) return { ok: false, reason: 'unresolved' };
          return { ok: true, url: url.href, address: addresses[0] };
        }
      `,
      hints: [
        'Work on the parsed `url.hostname`: the parser has already turned `0x7f000001` into `127.0.0.1`.',
        'Use `some` over all resolved addresses: one internal answer is enough to refuse.',
        '`new URL("https://h:443/").port` is `""`, because 443 is the default for https.',
      ],
      explanation:
        'Each step closes one trick: scheme and port allowlists keep the request to plain HTTPS, credentials in the URL are refused, and checking every resolved address defeats a name that also points at 127.0.0.1. Returning the vetted address lets the caller pin the connection to it, so a DNS answer that changes between this check and the request cannot redirect it.',
    }),
    spotEx({
      slug: 'spot-ssrf-redirect',
      title: 'The webhook that reached the metadata service',
      prompt: 'A customer\'s webhook URL `https://hooks.customer.example/x` passes every check in `checkWebhookUrl`. Yet the egress logs show your server fetching `http://169.254.169.254/latest/meta-data/iam/` right after it: the customer\'s server answered `302` with that `Location`. Click the line that has to change.',
      code: code`
        async function deliverWebhook(rawUrl, payload, fetchImpl, dns) {
          const check = checkWebhookUrl(rawUrl, dns);
          if (!check.ok) throw new Error('webhook blocked: ' + check.reason);
          const res = await fetchImpl(check.url, { method: 'POST', body: JSON.stringify(payload), redirect: 'follow', signal: AbortSignal.timeout(5000) });
          return res.status;
        }`,
      bugLines: [4],
      hints: ['What does the HTTP client do with a 302 before your code sees the response?'],
      explanation: 'Line 4 lets the client follow redirects, so the first hop is vetted and the second is not. Use `redirect: "manual"` (and treat 3xx as a failed delivery), or re-run the whole check on each `Location`. The timeout on the same line is right; keep it.',
      skills: ['debugging', 'injection-defense'],
    }),
    explainBack({
      slug: 'explain-ssrf',
      title: 'Explain it: defending a URL fetch',
      prompt: 'explain why checking that a webhook URL "is not an internal hostname" is not enough to stop SSRF, and what a sound check does instead.',
      points: [
        ['resolved-addresses', 'Check every resolved address of the parsed host (names, hex or decimal IPs, rebinding), not the hostname text.'],
        ['pin-no-redirects', 'Connect to the vetted address and do not follow redirects (or re-check each hop); allow only https on the default port.'],
      ],
      answer: 'Names hide addresses: a public-looking host can resolve to 127.0.0.1, 0x7f000001 parses to 127.0.0.1, and a 302 can bounce the request to the metadata service. A sound check parses the URL, allows only https on 443, checks every resolved address, pins the connection to it and refuses redirects.',
      explanation: 'SSRF defense is about where the packets go, so it has to reason about addresses and every hop, not about strings.',
      skills: ['injection-defense', 'http-semantics'],
    }),
  ]
);

export default module_('web-attacks', 'Injection, CSRF, CORS, Redirects and SSRF', [injectionLesson, csrfLesson, redirectLesson, ssrfLesson]);
