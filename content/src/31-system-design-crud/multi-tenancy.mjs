import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref, S, DB, withSchema, USABLE, CLOCK } from './_crud.mjs';

const M = 'multi-tenancy';

const PROJ_SQL = 'CREATE TABLE projects(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL, name TEXT NOT NULL);';
const PROJ = `${withSchema(PROJ_SQL)} db.exec("INSERT INTO projects VALUES (1, 'acme', 'Website'), (2, 'acme', 'Mobile'), (3, 'globex', 'Secret plan')");`;

const TENANT_SQL =
  'CREATE TABLE projects(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL, slug TEXT NOT NULL, UNIQUE(tenant_id, slug), UNIQUE(tenant_id, id)); ' +
  'CREATE TABLE tasks(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL, project_id INTEGER NOT NULL, title TEXT NOT NULL, FOREIGN KEY(tenant_id, project_id) REFERENCES projects(tenant_id, id));';
const TENANT_DOC = code`
  \`\`\`sql
  CREATE TABLE projects(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL, slug TEXT NOT NULL,
    UNIQUE(tenant_id, slug),      -- slugs are unique per tenant, not globally
    UNIQUE(tenant_id, id));       -- lets tasks reference (tenant_id, id)
  CREATE TABLE tasks(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL,
    project_id INTEGER NOT NULL, title TEXT NOT NULL,
    FOREIGN KEY(tenant_id, project_id) REFERENCES projects(tenant_id, id));
  \`\`\`
`;
const TEN =
  `${withSchema(TENANT_SQL)} db.exec("INSERT INTO projects VALUES (1, 'acme', 'web'), (2, 'acme', 'app'), (3, 'globex', 'web'); ` +
  `INSERT INTO tasks VALUES (1, 'acme', 1, 'Fix header'), (2, 'acme', 1, 'Add footer'), (3, 'globex', 3, 'Launch'), (4, 'acme', 2, 'Login')");`;

// ---------- Lesson 1: tenant scoping ----------

const tenantScoping = lesson(
  'tenant-scoping',
  'Tenant scoping in the repository layer',
  `
## What you already know

- **Full-Stack CRUD Patterns**: a repository function per resource, so routes never write SQL directly.
- **Web Security & Auth Fundamentals**: IDOR (changing an id in the URL to read someone else's data) and taking identity from the session, never from the request body.
- **SQL & Data Modeling**: composite \`UNIQUE\` constraints and foreign keys.
- **System Design Fundamentals** (partitioning): splitting data by a key. A tenant id is a natural partition key later.

## One database, many customers

A **tenant** is a customer organization: a company with its own users, projects and invoices. There are three common layouts:

| Layout | Isolation | Cost and operations |
|---|---|---|
| Shared schema (\`tenant_id\` column on every table) | by code: every query must filter | cheapest; one migration; easy cross-tenant analytics; one bug leaks data |
| Schema (or database) per tenant | by the database | strong isolation, per-tenant backup/restore; migrations run N times; thousands of schemas are painful |
| Hybrid | shared for most, dedicated for big/regulated customers | flexible; two code paths to operate |

Most SaaS apps start with the **shared schema**. Its risk is concentrated in one place: a query that forgets \`WHERE tenant_id = ?\` shows one customer's data to another. The defense is structural:

1. Resolve the tenant **once**, from the authenticated session (never from \`req.body.tenantId\`).
2. Build a **tenant-scoped repository** per request: \`projectRepo(db, tenantId)\`. Every method adds the filter, so route code cannot forget it.
3. Push the rule into the schema where you can: unique per tenant (\`UNIQUE(tenant_id, slug)\`) and **composite foreign keys** so a task cannot point at another tenant's project.
4. Write **tests that try to leak**: create data in tenant A, then call every method as tenant B.

### Worked example: a scoped repository

\`\`\`js
function projectRepo(db, tenantId) {
  if (!tenantId) throw new Error('tenant required');
  return {
    get(id) {
      const r = db.prepare('SELECT id, name FROM projects WHERE tenant_id = ? AND id = ?').get(tenantId, id);
      return r ? { id: r.id, name: r.name } : null;
    },
    rename(id, name) {
      return db.prepare('UPDATE projects SET name = ? WHERE tenant_id = ? AND id = ?').run(name, tenantId, id).changes === 1;
    },
  };
}
\`\`\`

Line by line: the factory refuses to build an unscoped repository. \`get\` filters on both the tenant and the id, so asking for another tenant's id simply finds nothing (and the API returns 404, not 403, so it does not even confirm the id exists). \`rename\` uses the same predicate in its \`WHERE\`, so a cross-tenant update changes zero rows.

${TENANT_DOC}

### Common mistakes

- Reading the tenant from the body, a query string or a client-controlled header.
- Scoping \`SELECT\` but forgetting \`UPDATE\`/\`DELETE\` (\`UPDATE ... WHERE id = ?\` edits any tenant's row).
- Global unique constraints (\`UNIQUE(slug)\`) that make one tenant's choice block another's.
- Foreign keys on \`id\` alone, so a task can be attached to another tenant's project.
`,
  [
    quiz({
      slug: 'quiz-shared-schema',
      prompt: 'A startup with 2,000 small tenants chooses a shared schema with a tenant_id column. What is the main risk they accept, and the main thing they gain?',
      options: [
        'Risk: one missing tenant filter leaks data across tenants. Gain: one schema to migrate and cheap onboarding',
        'Risk: migrations must run 2,000 times. Gain: perfect isolation',
        'Risk: one shared database cannot hold the rows of 2,000 tenants. Gain: faster queries, because each table is smaller',
        'Risk: none. Gain: none; it is equivalent to schema-per-tenant',
      ],
      answer: 0,
      hints: ['Where is isolation enforced in a shared schema?'],
      skills: ['system-design'],
      explanation:
        'Shared schemas move isolation into application code, which is why the repository pattern and leak tests matter. In exchange you get one migration, one connection pool and trivial onboarding (insert a tenant row).',
    }),
    quiz({
      slug: 'quiz-schema-per-tenant',
      prompt: 'A healthcare customer demands that their data be restorable on its own and never share tables with other customers. The other 900 tenants are small. What design fits?',
      options: [
        'A hybrid: shared schema for small tenants, and a dedicated schema or database for this customer, routed in the data layer',
        'Move all 900 tenants to schema-per-tenant',
        'Tell the customer that a tenant_id column on every table already gives them the exact same isolation as a separate database',
        'Duplicate the whole application per customer by hand',
      ],
      answer: 0,
      hints: ['Isolation needs can differ per customer.'],
      skills: ['system-design', 'partitioning'],
      explanation:
        'Schema-per-tenant gives per-tenant restore and hard isolation but multiplies migration and connection costs. A hybrid confines that cost to the customers who need it. The repository layer already takes a tenant, so it can also pick the right connection.',
    }),
    quiz({
      slug: 'quiz-tenant-source',
      prompt: "POST /projects receives body { tenantId: 'globex', name: 'x' } from a user whose session belongs to tenant 'acme'. Which tenant should the project belong to?",
      options: [
        "'acme': the tenant comes from the authenticated session; the body field is ignored or rejected",
        "'globex': the client knows best which tenant it is working in, so the body field takes priority",
        'Whichever tenant has fewer projects',
        "Both: create one in each tenant",
      ],
      answer: 0,
      hints: ['Who controls the request body?'],
      skills: ['authorization'],
      explanation:
        'Anything in the request body is attacker-controlled. Taking the tenant from the session (or from a membership lookup when users belong to several tenants) is the same rule as taking the user id from the session in Web Security & Auth Fundamentals.',
    }),
    quiz({
      slug: 'quiz-404-cross-tenant',
      prompt: "A user of tenant 'acme' requests GET /projects/3, which belongs to 'globex'. What should the API return?",
      options: [
        '404 Not Found: the scoped lookup finds nothing, and the response does not reveal that id 3 exists',
        "403 Forbidden with { owner: 'globex' }",
        '200 with the project, since ids are not secret and the caller is already logged in to some tenant',
        '500, because this should never happen',
      ],
      answer: 0,
      hints: ['What does a 403 tell the caller about the id?'],
      skills: ['authorization', 'http-semantics'],
      explanation:
        'From inside tenant acme, project 3 does not exist. A 403 would confirm the id is real, which helps enumeration. Inside a tenant, 403 is right when the resource is visible but the role lacks permission (next lesson).',
    }),
    outputEx({
      slug: 'output-unscoped-leak',
      prompt: 'This snippet runs real SQLite in memory. Predict exactly what it prints.',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE invoices(id INTEGER PRIMARY KEY, tenant_id TEXT, total INTEGER)');
        db.exec("INSERT INTO invoices VALUES (1, 'acme', 100), (2, 'globex', 900), (3, 'acme', 50)");
        const tenant = 'acme';
        const unscoped = db.prepare('SELECT SUM(total) AS s FROM invoices WHERE id >= ?').get(1).s;
        const scoped = db.prepare('SELECT SUM(total) AS s FROM invoices WHERE tenant_id = ? AND id >= ?').get(tenant, 1).s;
        const edit = db.prepare('UPDATE invoices SET total = 0 WHERE tenant_id = ? AND id = ?').run(tenant, 2).changes;
        console.log(unscoped, scoped, edit);
      `,
      difficulty: 1,
      hints: ['Which rows does each query see?'],
      skills: ['authorization'],
      explanation:
        "The unscoped report adds globex's 900 to acme's dashboard: 1050 instead of 150. The scoped UPDATE against globex's invoice 2 changes 0 rows, which the repository reports as not found.",
    }),
    fnEx({
      slug: 'tenant-context',
      title: 'Resolve the tenant from the session',
      prompt: code`
        Export \`tenantContext(req, sessions)\`. \`req\` is \`{ headers, body }\`; \`sessions\` maps tokens to \`{ userId, tenantId, role }\`.
        - Read \`headers.authorization\` as \`'Bearer <token>'\`. If it is missing, malformed, or the token is not an **own** key of \`sessions\`, return \`{ error: 401 }\`.
        - If \`headers['x-tenant-id']\` is present and differs from the session's tenant, return \`{ error: 403 }\` (a user switching tenants must re-authenticate).
        - Otherwise return \`{ userId, tenantId, role }\` from the session. **Never** use \`body.tenantId\`.
      `,
      fn: 'tenantContext',
      cases: (() => {
        const sessions = { tok1: { userId: 'u1', tenantId: 'acme', role: 'editor' }, tok2: { userId: 'u2', tenantId: 'globex', role: 'admin' } };
        return [
          { args: [{ headers: { authorization: 'Bearer tok1' }, body: {} }, sessions], expect: { userId: 'u1', tenantId: 'acme', role: 'editor' } },
          { args: [{ headers: { authorization: 'Bearer tok1' }, body: { tenantId: 'globex' } }, sessions], expect: { userId: 'u1', tenantId: 'acme', role: 'editor' } },
          { args: [{ headers: { authorization: 'Bearer tok2', 'x-tenant-id': 'globex' }, body: {} }, sessions], expect: { userId: 'u2', tenantId: 'globex', role: 'admin' } },
          { args: [{ headers: { authorization: 'Bearer tok1', 'x-tenant-id': 'globex' }, body: {} }, sessions], expect: { error: 403 } },
          { args: [{ headers: {}, body: { tenantId: 'acme' } }, sessions], expect: { error: 401 } },
          { args: [{ headers: { authorization: 'tok1' }, body: {} }, sessions], expect: { error: 401 } },
          { args: [{ headers: { authorization: 'Bearer nope' }, body: {} }, sessions], expect: { error: 401 } },
          { args: [{ headers: { authorization: 'Bearer constructor' }, body: {} }, sessions], expect: { error: 401 } },
        ];
      })(),
      starter: S('tenantContext(req, sessions)'),
      solution: code`
        export function tenantContext(req, sessions) {
          const auth = (req.headers && req.headers.authorization) || '';
          if (!auth.startsWith('Bearer ')) return { error: 401 };
          const token = auth.slice(7);
          if (!Object.hasOwn(sessions, token)) return { error: 401 };
          const s = sessions[token];
          const asked = req.headers['x-tenant-id'];
          if (asked !== undefined && asked !== s.tenantId) return { error: 403 };
          return { userId: s.userId, tenantId: s.tenantId, role: s.role };
        }
      `,
      hints: ['Check the "Bearer " prefix, then look the token up with Object.hasOwn.', 'The body is never consulted.'],
      skills: ['authorization', 'tokens'],
      explanation:
        'Resolving the tenant once, from the session, and passing it into a scoped repository is the root of tenant isolation. Object.hasOwn avoids treating inherited keys like "constructor" as valid tokens.',
    }),
    codeEx({
      slug: 'project-repo',
      title: 'A tenant-scoped repository',
      reviewOf: ref(M, 'tenant-scoping', 'task-repo'),
      prompt:
        "The tests create `projects(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL, name TEXT NOT NULL)` with projects 1 and 2 in `acme` and 3 in `globex`.\n\n" +
        "Export `projectRepo(db, tenantId)` (throw `Error('tenant required')` if `tenantId` is falsy) returning:\n" +
        '- `list()` → `[{ id, name }]` of this tenant, by id;\n' +
        '- `get(id)` → `{ id, name }` or `null`;\n' +
        '- `create(name)` → the new id (a number), stored with this tenant;\n' +
        '- `rename(id, name)` and `remove(id)` → `true` if a row of this tenant changed, else `false`.\n' +
        'Every statement filters (or sets) `tenant_id`.',
      starter: S('projectRepo(db, tenantId)'),
      solution: code`
        export function projectRepo(db, tenantId) {
          if (!tenantId) throw new Error('tenant required');
          const shape = (r) => ({ id: r.id, name: r.name });
          return {
            list: () => db.prepare('SELECT id, name FROM projects WHERE tenant_id = ? ORDER BY id').all(tenantId).map(shape),
            get(id) {
              const r = db.prepare('SELECT id, name FROM projects WHERE tenant_id = ? AND id = ?').get(tenantId, id);
              return r ? shape(r) : null;
            },
            create: (name) => Number(db.prepare('INSERT INTO projects(tenant_id, name) VALUES (?, ?)').run(tenantId, name).lastInsertRowid),
            rename: (id, name) => db.prepare('UPDATE projects SET name = ? WHERE tenant_id = ? AND id = ?').run(name, tenantId, id).changes === 1,
            remove: (id) => db.prepare('DELETE FROM projects WHERE tenant_id = ? AND id = ?').run(tenantId, id).changes === 1,
          };
        }
      `,
      tests: [
        t('reads are scoped', `${PROJ} assert.equal(typeof mod.projectRepo, 'function', 'export projectRepo');
          const acme = mod.projectRepo(db, 'acme'); const globex = mod.projectRepo(db, 'globex');
          assert.deepStrictEqual(plain(acme.list()), [{ id: 1, name: 'Website' }, { id: 2, name: 'Mobile' }]);
          assert.deepStrictEqual(plain(globex.list()), [{ id: 3, name: 'Secret plan' }]);
          assert.equal(acme.get(3), null, 'cross-tenant get must return null');
          assert.deepStrictEqual(plain(globex.get(3)), { id: 3, name: 'Secret plan' });
          assert.equal(acme.get(99), null);`),
        t('writes are scoped', `${PROJ} const acme = mod.projectRepo(db, 'acme'); const globex = mod.projectRepo(db, 'globex');
          const id = acme.create('API');
          assert.equal(typeof id, 'number');
          assert.equal(db.prepare('SELECT tenant_id FROM projects WHERE id = ?').get(id).tenant_id, 'acme');
          assert.equal(acme.rename(3, 'pwned'), false);
          assert.equal(db.prepare('SELECT name FROM projects WHERE id = 3').get().name, 'Secret plan');
          assert.equal(acme.rename(1, 'Site'), true);
          assert.equal(acme.remove(3), false);
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM projects WHERE id = 3').get().n, 1);
          assert.equal(globex.remove(3), true);
          assert.deepStrictEqual(plain(globex.list()), []);
          assert.throws(() => mod.projectRepo(db, ''), /tenant required/);
          assert.throws(() => mod.projectRepo(db, undefined), /tenant required/);`),
        t("the tenant id is a bound parameter", `${PROJ} const evil = mod.projectRepo(db, "acme' OR '1'='1"); assert.deepStrictEqual(plain(evil.list()), []); assert.equal(evil.get(3), null); const g = mod.projectRepo(db, 'globex'); const id = g.create('New'); assert.deepStrictEqual(plain(g.list()).map((p) => p.id), [3, id]); assert.equal(mod.projectRepo(db, 'acme').get(id), null); assert.equal(mod.projectRepo(db, 'acme').list().length, 2);`),
      ],
      hints: ['Capture tenantId in the closure and put it in every WHERE clause.', 'For rename/remove, compare .changes to 1.'],
      skills: ['authorization', 'closures'],
      explanation:
        'Because the tenant is captured when the repository is built, route handlers literally cannot issue an unscoped query through it. The write tests matter as much as the reads: an unscoped UPDATE or DELETE is a worse leak than an unscoped SELECT.',
    }),
    fnEx({
      slug: 'find-unscoped',
      title: 'Lint SQL for missing tenant filters',
      prompt: code`
        A cheap CI check scans the repository's SQL strings. Export \`findUnscoped(sqls)\` returning the indexes (ascending) of statements that are not tenant-scoped:
        - a statement starting (after whitespace, case-insensitive) with \`SELECT\`, \`UPDATE\` or \`DELETE\` is scoped only if it contains \`tenant_id = ?\` as a whole word with a bound parameter (any spacing, any case);
        - an \`INSERT\` is scoped only if \`tenant_id\` appears as a whole word inside its first parenthesized column list;
        - any other statement (\`CREATE\`, \`PRAGMA\`...) is ignored.
      `,
      fn: 'findUnscoped',
      cases: [
        {
          args: [[
            'SELECT * FROM projects WHERE tenant_id = ? AND id = ?',
            'SELECT * FROM projects WHERE id = ?',
            'UPDATE projects SET name = ? WHERE id = ?',
            '  update projects set name = ? where TENANT_ID=? and id = ?',
            'INSERT INTO projects(tenant_id, name) VALUES (?, ?)',
            'INSERT INTO projects(name) VALUES (?)',
            'DELETE FROM tasks WHERE project_id = ?',
            'CREATE TABLE x(id)',
          ]],
          expect: [1, 2, 5, 6],
        },
        {
          args: [[
            "SELECT * FROM projects WHERE tenant_id = 'acme'",
            'SELECT * FROM projects WHERE other_tenant_id = ?',
            'DELETE FROM tasks WHERE tenant_id = ? AND id = ?',
            'INSERT INTO audit(actor, note) VALUES (?, ?) -- tenant_id later',
          ]],
          expect: [0, 1, 3],
        },
        { args: [[]], expect: [] },
      ],
      starter: S('findUnscoped(sqls)'),
      solution: code`
        export function findUnscoped(sqls) {
          const out = [];
          sqls.forEach((sql, i) => {
            const verb = sql.trim().split(/\\s+/)[0].toLowerCase();
            if (['select', 'update', 'delete'].includes(verb)) {
              if (!/\\btenant_id\\s*=\\s*\\?/i.test(sql)) out.push(i);
            } else if (verb === 'insert') {
              const cols = /\\(([^)]*)\\)/.exec(sql);
              if (!cols || !/\\btenant_id\\b/i.test(cols[1])) out.push(i);
            }
          });
          return out;
        }
      `,
      hints: ['Get the first word with trim().split(/\\s+/)[0].', 'A word boundary \\b stops other_tenant_id from matching.', 'For INSERT, capture the text inside the first ( ... ).'],
      skills: ['authorization', 'regex-basics'],
      explanation:
        'A lint like this is crude (it cannot understand joins or subqueries), but it catches the most common leak, a forgotten filter on a new query, before review. Requiring a bound parameter also flags hard-coded tenants left over from debugging.',
    }),
    codeEx({
      slug: 'leak-check',
      title: 'Write the test that catches a tenant leak',
      format: 'test-writing',
      prompt: code`
        Repositories in this app have the shape \`makeRepo(store, tenantId)\` where \`store\` is a shared in-memory \`{ rows: [], nextId: 1 }\` (a plain-JS stand-in for the database). A repository exposes \`create(name) → id\`, \`get(id) → { id, name } | null\`, \`list() → [{ id, name }]\`, \`rename(id, name) → boolean\` and \`remove(id) → boolean\`.

        Export \`leakCheck(makeRepo)\` returning the sorted names of methods that leak across tenants, from \`['get', 'list', 'remove', 'rename']\`. For each probe, build a **fresh** store, create a row as tenant A and a row as tenant B, then act as B against A's row:
        - \`get\` leaks if it returns anything other than \`null\`;
        - \`list\` leaks if it includes A's id;
        - \`rename\` leaks if it returns \`true\` **or** A's row name changed (as seen by A);
        - \`remove\` leaks if it returns \`true\` **or** A can no longer get its row.
        The grader runs your function against a correct repository and several leaky ones.
      `,
      starter: S('leakCheck(makeRepo)'),
      solution: code`
        export function leakCheck(makeRepo) {
          const setup = () => {
            const store = { rows: [], nextId: 1 };
            const a = makeRepo(store, 'tenant-a');
            const b = makeRepo(store, 'tenant-b');
            const idA = a.create('A secret');
            b.create('B row');
            return { a, b, idA };
          };
          const leaks = [];
          { const { b, idA } = setup(); if (b.get(idA) !== null) leaks.push('get'); }
          { const { b, idA } = setup(); if (b.list().some((r) => r.id === idA)) leaks.push('list'); }
          { const { a, b, idA } = setup(); const r = b.remove(idA); if (r === true || a.get(idA) === null) leaks.push('remove'); }
          { const { a, b, idA } = setup(); const r = b.rename(idA, 'pwned'); const row = a.get(idA); if (r === true || !row || row.name !== 'A secret') leaks.push('rename'); }
          return leaks.sort();
        }
      `,
      tests: (() => {
        const MAKE = `const make = (leaky) => (store, tenantId) => {
            const own = (r, m) => leaky.includes(m) || r.tenantId === tenantId;
            return {
              create(name) { const id = store.nextId++; store.rows.push({ id, tenantId, name }); return id; },
              get(id) { const r = store.rows.find((x) => x.id === id && own(x, 'get')); return r ? { id: r.id, name: r.name } : null; },
              list() { return store.rows.filter((x) => own(x, 'list')).map((r) => ({ id: r.id, name: r.name })); },
              rename(id, name) {
                const r = store.rows.find((x) => x.id === id && own(x, 'rename'));
                if (leaky.includes('rename-silent')) { const any = store.rows.find((x) => x.id === id); if (any) any.name = name; return false; }
                if (!r) return false; r.name = name; return true;
              },
              remove(id) { const i = store.rows.findIndex((x) => x.id === id && own(x, 'remove')); if (i < 0) return false; store.rows.splice(i, 1); return true; },
            };
          };`;
        return [
          t('a correct repository has no leaks', `${MAKE} assert.equal(typeof mod.leakCheck, 'function', 'export leakCheck'); assert.deepStrictEqual(mod.leakCheck(make([])), []);`),
          t('detects a leaky get', `${MAKE} assert.deepStrictEqual(mod.leakCheck(make(['get'])), ['get']);`),
          t('detects leaky list and remove', `${MAKE} assert.deepStrictEqual(mod.leakCheck(make(['remove', 'list'])), ['list', 'remove']);`),
          t('detects a silent cross-tenant rename', `${MAKE} assert.deepStrictEqual(mod.leakCheck(make(['rename-silent'])), ['rename']);`),
          t('detects everything', `${MAKE} assert.deepStrictEqual(mod.leakCheck(make(['get', 'list', 'rename', 'remove'])), ['get', 'list', 'remove', 'rename']);`),
        ];
      })(),
      hints: ['Write a setup() that returns { a, b, idA } on a fresh store each time.', 'Check the return value AND the effect seen by tenant A.'],
      skills: ['testing', 'authorization'],
      explanation:
        'A tenant-isolation test suite is the safety net under the repository pattern: every new method gets probed as the wrong tenant. Checking effects, not just return values, catches the nastiest bug, a write that silently succeeds while reporting failure.',
    }),
    codeEx({
      slug: 'tenant-schema',
      title: 'Per-tenant uniqueness and composite foreign keys',
      prompt:
        'Export `createTenantSchema(db)` that creates this schema (foreign keys are on):\n\n' +
        TENANT_DOC +
        "\n\nThe tests check behavior: the same slug in two tenants is fine, a duplicate within one tenant is rejected, and a task cannot reference another tenant's project.",
      starter: S('createTenantSchema(db)'),
      solution: code`
        export function createTenantSchema(db) {
          db.exec(
            'CREATE TABLE projects(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL, slug TEXT NOT NULL, UNIQUE(tenant_id, slug), UNIQUE(tenant_id, id)); ' +
            'CREATE TABLE tasks(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL, project_id INTEGER NOT NULL, title TEXT NOT NULL, ' +
            'FOREIGN KEY(tenant_id, project_id) REFERENCES projects(tenant_id, id));'
          );
        }
      `,
      tests: [
        t('unique per tenant', `${DB} assert.equal(typeof mod.createTenantSchema, 'function', 'export createTenantSchema'); mod.createTenantSchema(db);
          db.exec("INSERT INTO projects VALUES (1, 'acme', 'web'), (2, 'globex', 'web')");
          assert.throws(() => db.exec("INSERT INTO projects VALUES (3, 'acme', 'web')"), /UNIQUE/);
          assert.throws(() => db.exec("INSERT INTO projects(id, tenant_id) VALUES (4, 'acme')"), /NOT NULL/);`),
        t('tasks stay inside their tenant', `${DB} mod.createTenantSchema(db);
          db.exec("INSERT INTO projects VALUES (1, 'acme', 'web'), (2, 'globex', 'web')");
          db.exec("INSERT INTO tasks VALUES (1, 'acme', 1, 'ok')");
          assert.throws(() => db.exec("INSERT INTO tasks VALUES (2, 'acme', 2, 'cross-tenant')"), /FOREIGN KEY/);
          assert.throws(() => db.exec("INSERT INTO tasks VALUES (3, 'globex', 1, 'cross-tenant')"), /FOREIGN KEY/);
          assert.throws(() => db.exec("UPDATE tasks SET project_id = 2 WHERE id = 1"), /FOREIGN KEY/);
          assert.throws(() => db.exec("INSERT INTO tasks VALUES (4, 'acme', 1, NULL)"), /NOT NULL/);`),
        t("missing projects, missing tenants and renamed slugs", `${DB} mod.createTenantSchema(db); db.exec("INSERT INTO projects VALUES (1, 'acme', 'web'), (2, 'acme', 'app')"); db.exec("INSERT INTO tasks VALUES (1, 'acme', 1, 'a'), (2, 'acme', 2, 'b')"); assert.throws(() => db.exec("INSERT INTO tasks VALUES (3, 'acme', 7, 'no such project')"), /FOREIGN KEY/); assert.throws(() => db.exec("INSERT INTO tasks(id, project_id, title) VALUES (4, 1, 'no tenant')"), /NOT NULL/); assert.throws(() => db.exec("UPDATE projects SET slug = 'web' WHERE id = 2"), /UNIQUE/);`),
      ],
      hints: ['A composite foreign key must reference columns covered by a UNIQUE constraint, hence UNIQUE(tenant_id, id).', 'FOREIGN KEY(tenant_id, project_id) REFERENCES projects(tenant_id, id)'],
      skills: ['schema-design', 'authorization'],
      explanation:
        'Composite keys make cross-tenant references impossible at the database level, a second wall behind the repository. Per-tenant unique constraints match the product rule ("slugs are unique within your workspace") instead of leaking one tenant\'s choices to another.',
    }),
    codeEx({
      slug: 'offboard-tenant',
      title: 'Offboard a tenant atomically',
      prompt:
        'The tests create the composite-key schema from the lesson with acme projects 1, 2 and globex project 3, plus tasks in both tenants. When a customer leaves, their data must be removed without touching anyone else\'s.\n\n' +
        "Export `deleteTenant(db, tenantId)`: throw `Error('tenant required')` if falsy; in one transaction delete the tenant's tasks, then its projects (children first, because of the foreign key); return `{ tasks, projects }` with the deleted counts. Roll back on error.",
      starter: S('deleteTenant(db, tenantId)'),
      solution: code`
        export function deleteTenant(db, tenantId) {
          if (!tenantId) throw new Error('tenant required');
          db.exec('BEGIN');
          try {
            const tasks = db.prepare('DELETE FROM tasks WHERE tenant_id = ?').run(tenantId).changes;
            const projects = db.prepare('DELETE FROM projects WHERE tenant_id = ?').run(tenantId).changes;
            db.exec('COMMIT');
            return { tasks, projects };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('removes one tenant only', `${TEN} assert.equal(typeof mod.deleteTenant, 'function', 'export deleteTenant');
          assert.deepStrictEqual(plain(mod.deleteTenant(db, 'acme')), { tasks: 3, projects: 2 });
          assert.deepStrictEqual(plain(db.prepare('SELECT tenant_id, COUNT(*) AS n FROM tasks GROUP BY tenant_id').all()), [{ tenant_id: 'globex', n: 1 }]);
          assert.deepStrictEqual(plain(db.prepare('SELECT id FROM projects').all()), [{ id: 3 }]);
          assert.deepStrictEqual(plain(mod.deleteTenant(db, 'nobody')), { tasks: 0, projects: 0 });
          assert.throws(() => mod.deleteTenant(db, ''), /tenant required/);
          ${USABLE}`),
        t('rolls back when a delete fails', `${TEN} db.exec("CREATE TABLE comments(id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES tasks(id)); INSERT INTO comments VALUES (1, 4)");
          assert.throws(() => mod.deleteTenant(db, 'acme'), /FOREIGN KEY/);
          ${USABLE}
          assert.equal(db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE tenant_id = 'acme'").get().n, 3, 'nothing deleted');`),
        t("offboarding the other tenant", `${TEN} assert.deepStrictEqual(plain(mod.deleteTenant(db, 'globex')), { tasks: 1, projects: 1 }); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE tenant_id = 'acme'").get().n, 3); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM projects WHERE tenant_id = 'acme'").get().n, 2); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM projects').get().n, 2); db.exec('BEGIN'); db.exec('ROLLBACK');`),
      ],
      hints: ['Delete children (tasks) before parents (projects).', 'Return the .changes of each DELETE.'],
      skills: ['sql-transactions', 'authorization'],
      explanation:
        'In a shared schema, offboarding is a set of scoped deletes that must succeed or fail together; in schema-per-tenant it would be one DROP SCHEMA. The second test shows why the transaction matters: a forgotten child table makes the delete fail halfway, and without rollback the tenant would be left half-deleted.',
    }),
    codeEx({
      slug: 'task-repo',
      title: 'Challenge: a tenant-safe task repository',
      difficulty: 3,
      prompt:
        'The tests create the composite-key schema from the lesson with projects `1 acme web`, `2 acme app`, `3 globex web` and tasks `1 acme/1 Fix header`, `2 acme/1 Add footer`, `3 globex/3 Launch`, `4 acme/2 Login`.\n\n' +
        "Export `taskRepo(db, tenantId)` (throw `Error('tenant required')` if falsy) returning:\n" +
        "- `addTask(projectId, title)` → the new task id; throw `Error('project not found')` if the project is not in this tenant;\n" +
        "- `listTasks(projectId)` → `[{ id, title }]` by id; throw `Error('project not found')` likewise;\n" +
        "- `moveTask(taskId, toProjectId)` → `false` if the task is not in this tenant; throw `Error('project not found')` if the target project is not in this tenant; otherwise move it and return `true`;\n" +
        '- `countByProject()` → `[{ projectId, slug, n }]` for **every** project of the tenant (n = 0 when empty), ordered by slug.\n' +
        'Check the project explicitly (the composite foreign key is the backstop, not the error message).',
      starter: S('taskRepo(db, tenantId)'),
      solution: code`
        export function taskRepo(db, tenantId) {
          if (!tenantId) throw new Error('tenant required');
          const requireProject = (id) => {
            if (!db.prepare('SELECT 1 FROM projects WHERE tenant_id = ? AND id = ?').get(tenantId, id)) throw new Error('project not found');
          };
          return {
            addTask(projectId, title) {
              requireProject(projectId);
              return Number(db.prepare('INSERT INTO tasks(tenant_id, project_id, title) VALUES (?, ?, ?)').run(tenantId, projectId, title).lastInsertRowid);
            },
            listTasks(projectId) {
              requireProject(projectId);
              return db.prepare('SELECT id, title FROM tasks WHERE tenant_id = ? AND project_id = ? ORDER BY id').all(tenantId, projectId).map((r) => ({ id: r.id, title: r.title }));
            },
            moveTask(taskId, toProjectId) {
              if (!db.prepare('SELECT 1 FROM tasks WHERE tenant_id = ? AND id = ?').get(tenantId, taskId)) return false;
              requireProject(toProjectId);
              return db.prepare('UPDATE tasks SET project_id = ? WHERE tenant_id = ? AND id = ?').run(toProjectId, tenantId, taskId).changes === 1;
            },
            countByProject() {
              return db.prepare('SELECT p.id AS projectId, p.slug AS slug, COUNT(t.id) AS n FROM projects p LEFT JOIN tasks t ON t.project_id = p.id AND t.tenant_id = p.tenant_id WHERE p.tenant_id = ? GROUP BY p.id ORDER BY p.slug')
                .all(tenantId).map((r) => ({ projectId: r.projectId, slug: r.slug, n: r.n }));
            },
          };
        }
      `,
      tests: [
        t('scoped reads and writes', `${TEN} assert.equal(typeof mod.taskRepo, 'function', 'export taskRepo');
          const acme = mod.taskRepo(db, 'acme'); const globex = mod.taskRepo(db, 'globex');
          assert.deepStrictEqual(plain(acme.listTasks(1)), [{ id: 1, title: 'Fix header' }, { id: 2, title: 'Add footer' }]);
          assert.throws(() => acme.listTasks(3), /project not found/);
          assert.throws(() => acme.addTask(3, 'sneaky'), /project not found/);
          const id = acme.addTask(2, 'Signup');
          assert.equal(typeof id, 'number');
          assert.deepStrictEqual(plain(acme.listTasks(2)), [{ id: 4, title: 'Login' }, { id, title: 'Signup' }]);
          assert.deepStrictEqual(plain(globex.listTasks(3)), [{ id: 3, title: 'Launch' }]);
          assert.throws(() => mod.taskRepo(db, null), /tenant required/);`),
        t('moves stay inside the tenant', `${TEN} const acme = mod.taskRepo(db, 'acme');
          assert.equal(acme.moveTask(3, 1), false, "globex's task is invisible");
          assert.equal(db.prepare('SELECT project_id FROM tasks WHERE id = 3').get().project_id, 3);
          assert.throws(() => acme.moveTask(1, 3), /project not found/);
          assert.equal(acme.moveTask(1, 2), true);
          assert.equal(db.prepare('SELECT project_id FROM tasks WHERE id = 1').get().project_id, 2);
          assert.equal(acme.moveTask(999, 1), false);`),
        t('counts include empty projects', `${TEN} db.exec("INSERT INTO projects VALUES (5, 'acme', 'docs'), (6, 'globex', 'zzz')");
          assert.deepStrictEqual(plain(mod.taskRepo(db, 'acme').countByProject()), [{ projectId: 2, slug: 'app', n: 1 }, { projectId: 5, slug: 'docs', n: 0 }, { projectId: 1, slug: 'web', n: 2 }]);
          assert.deepStrictEqual(plain(mod.taskRepo(db, 'globex').countByProject()), [{ projectId: 3, slug: 'web', n: 1 }, { projectId: 6, slug: 'zzz', n: 0 }]);`),
      ],
      hints: [
        'Write a requireProject(id) helper that checks tenant_id AND id.',
        'moveTask: check the task first (false), then the target project (throw).',
        'countByProject: LEFT JOIN tasks so empty projects appear, filter projects by tenant.',
      ],
      skills: ['authorization', 'sql-joins'],
      explanation:
        'Every path, including the target of a move and an aggregate count, is scoped by tenant. The explicit checks produce clean domain errors (404s), while the composite foreign key guarantees that even a buggy future method cannot attach a task to another tenant\'s project.',
    }),
    writtenEx({
      slug: 'review-tenant-pr',
      title: 'Design review: invoice endpoints in a multi-tenant app',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'authorization'],
      prompt: code`
        A PR adds invoice endpoints to a shared-schema SaaS app:

        \`\`\`js
        app.get('/invoices/:id', auth, async (req, res) => {
          const inv = await db.get('SELECT * FROM invoices WHERE id = ?', req.params.id);
          if (!inv) return res.status(404).end();
          if (inv.tenant_id !== req.body.tenantId) return res.status(403).json({ owner: inv.tenant_id });
          res.json(inv);
        });
        app.put('/invoices/:id', auth, async (req, res) => {
          await db.run('UPDATE invoices SET total = ? WHERE id = ?', req.body.total, req.params.id);
          res.json({ ok: true });
        });
        // schema: invoices(id INTEGER PRIMARY KEY, tenant_id, number TEXT UNIQUE, customer_id REFERENCES customers(id), total)
        \`\`\`

        Write a review: list each defect with a concrete cross-tenant scenario, and describe the code, schema and tests you would accept.
      `,
      starter: 'Defects:\n\nAccepted design:\n\nTests I would require:\n',
      solution: code`
        Defects:
        1. Tenant from req.body: an acme user sends { tenantId: 'globex' } and reads globex invoices. The tenant must come from the session (req.auth.tenantId).
        2. The 403 response returns the owner tenant, confirming the id exists and revealing who owns it; a scoped lookup should return 404.
        3. The PUT has no tenant filter at all: any authenticated user can change any tenant's invoice total by id. Every UPDATE/DELETE needs WHERE tenant_id = ? AND id = ?, and 0 changes means 404.
        4. number TEXT UNIQUE is global, so tenant B cannot use invoice number INV-001 once tenant A has it; it should be UNIQUE(tenant_id, number).
        5. customer_id references customers(id) alone, so an invoice can point at another tenant's customer; use a composite FK (tenant_id, customer_id) -> customers(tenant_id, id) with UNIQUE(tenant_id, id) on customers.
        6. SQL lives in route handlers, so the next endpoint can forget the filter again.
        Accepted design: middleware resolves { userId, tenantId, role } from the session; routes call invoiceRepo(db, tenantId) whose get/update/list always filter by tenant; 404 for anything outside the tenant; per-tenant unique and composite foreign keys in the schema.
        Tests: a leak suite that creates invoices in tenant A and calls get/update/list/delete as tenant B expecting 404/0 rows and unchanged data; body tenantId ignored; same invoice number allowed in two tenants; cross-tenant customer_id rejected by the database.
      `,
      rubric: rubric([
        ['session-tenant', 'Rejects req.body.tenantId and derives the tenant from the authenticated session.'],
        ['scoped-writes', 'Flags the unscoped UPDATE with a concrete cross-tenant edit and requires tenant_id in every WHERE.'],
        ['not-found', 'Replaces the 403-with-owner response with a scoped 404 that reveals nothing.'],
        ['schema-rules', 'Fixes the global unique number and the single-column foreign key with per-tenant constraints and composite keys.'],
        ['repository', 'Moves queries into a tenant-scoped repository so new endpoints cannot forget the filter.'],
        ['leak-tests', 'Requires tests that act as tenant B against tenant A data for every method.'],
      ]),
      hints: ['Try each endpoint as a user of a different tenant.', 'Which constraints are global but should be per tenant?'],
      explanation:
        'Tenant leaks come from many small omissions: trusting input, a missing WHERE, a global constraint. The fix is structural (session-derived tenant, scoped repository, composite keys) plus a test suite that tries to leak.',
    }),
  ],
);

// ---------- Lesson 2: authorization policies, quotas, noisy neighbors ----------

const CAN_SOL = code`
  export function can(user, action, resource) {
    if (!user || !resource || user.tenantId !== resource.tenantId) return false;
    if (user.role === 'admin') return true;
    if (user.role === 'editor') {
      if (['read', 'create', 'update'].includes(action)) return true;
      return action === 'delete' && resource.ownerId === user.id;
    }
    if (user.role === 'viewer') return action === 'read';
    return false;
  }
`;

const authzQuotas = lesson(
  'authz-quotas',
  'Authorization policies, quotas and noisy neighbors',
  `
## What you already know

- **Web Security & Auth Fundamentals** and **Express APIs**: authentication middleware, 401 vs 403, and checking ownership before an update.
- **Design Patterns for Web Apps**: strategy objects and a single place for a rule.
- **System Design Case Studies** (rate limiter): token buckets per key. Quotas are their slower, business-level cousin.
- **System Design Fundamentals** (reliability): bulkheads, isolating one workload so it cannot sink the rest.

## One policy function

Authorization logic scattered across route handlers drifts: one endpoint checks ownership, the next forgets. Put it in one pure function:

\`\`\`js
can(user, action, resource) // -> true | false
\`\`\`

**RBAC** (role-based access control) grants actions by role: viewers read, editors write, admins do everything. **Ownership** adds per-record rules: an editor may delete only what they created. In a multi-tenant app the very first rule is the tenant: a user from another tenant can do nothing, whatever their role. Because \`can\` is pure, you can test the whole matrix (roles x actions x owner/non-owner x tenant) in a table.

The HTTP mapping follows from the previous lesson: not logged in → **401**; resource in another tenant → **404**; visible but not allowed → **403**; allowed but over the plan's limit → **429** (or 402/403 with a clear "upgrade" message, a product choice).

## Quotas and noisy neighbors

Plans have limits: 3 projects on Free, 10,000 API units per day on Pro. A quota check must be **atomic**. "Count, then insert" lets two parallel requests both see 2 of 3 and both insert. One statement fixes it:

\`\`\`sql
INSERT INTO projects(tenant_id, name)
SELECT ?, ? WHERE (SELECT COUNT(*) FROM projects WHERE tenant_id = ?) < ?;
\`\`\`

A **noisy neighbor** is one tenant whose load (a bulk import, a runaway integration) degrades everyone else on shared infrastructure. Defenses: per-tenant quotas, **fair scheduling** of background jobs (round-robin across tenants instead of first-in-first-out), detecting outliers, and moving the biggest tenants to dedicated capacity (the hybrid layout from the previous lesson). In this lesson, schedulers and meters are plain-JS simulations; the quota insert is real SQLite.

### Worked example: the policy

\`\`\`js
${CAN_SOL}
\`\`\`

The tenant check comes first and short-circuits everything. Admins pass. Editors get read/create/update, and delete only when they own the resource. Viewers only read. Unknown roles fall through to \`false\`: **deny by default**, so a typo in a role name locks someone out instead of granting access.

### Common mistakes

- Checking the role but not the tenant ("admins can do anything" across every customer).
- Allow-by-default policies, where a new action or role is permitted until someone remembers to forbid it.
- Count-then-insert quota checks that race.
- FIFO job queues where one tenant's 50,000 exports starve everyone else's password-reset emails.
`,
  [
    quiz({
      slug: 'quiz-rbac-ownership',
      prompt: 'Rule: "editors can edit any task, but only delete tasks they created; admins can do anything". Which model does this combine?',
      options: [
        'RBAC (role grants) plus an ownership rule on the specific resource',
        'Pure RBAC: roles alone decide',
        'Pure ownership: only the creator of a resource can do anything with it',
        'Tenant isolation only',
      ],
      answer: 0,
      hints: ['Part of the rule depends on the role, part on the record.'],
      skills: ['authorization'],
      explanation:
        'Real policies mix role grants with attributes of the resource (owner, visibility, status). Encoding both in one can(user, action, resource) function keeps the combinations testable in a single table.',
    }),
    quiz({
      slug: 'quiz-deny-default',
      prompt: "A new role 'billing' is added to the user table, but nobody updates can(). With a deny-by-default policy, what can billing users do?",
      options: [
        'Nothing until the policy grants them actions: safe, if inconvenient',
        'Everything, because the role is unknown',
        'Whatever viewers can do',
        'It depends on the order in which the routes and their policies were registered',
      ],
      answer: 0,
      hints: ['What does the final return statement of the policy say?'],
      skills: ['authorization'],
      explanation:
        'Deny by default turns forgotten cases into a support ticket instead of a breach. Allow-by-default policies fail open: every new role, action or resource type is accessible until someone remembers to restrict it.',
    }),
    quiz({
      slug: 'quiz-noisy-neighbor',
      prompt: 'One tenant starts a 2-million-row CSV import at 9:00. From 9:05, page loads for all other tenants slow from 80 ms to 900 ms. Which change best limits the damage next time?',
      options: [
        'Run imports as background jobs with per-tenant concurrency limits and fair scheduling, so one tenant cannot hog the database',
        'Buy a bigger database server and change nothing else, since the extra capacity absorbs any single tenant\'s large CSV imports',
        'Ask the tenant to import at night',
        'Disable imports for everyone',
      ],
      answer: 0,
      hints: ['Think about bulkheads from System Design Fundamentals.'],
      skills: ['system-design', 'rate-limiting'],
      explanation:
        'Noisy-neighbor problems are fixed by isolation: per-tenant limits, fair queues and, for the largest tenants, dedicated capacity. A bigger machine only raises the threshold at which the next big import hurts everyone.',
    }),
    quiz({
      slug: 'quiz-quota-race',
      prompt: 'Free plans allow 3 projects. The code runs SELECT COUNT(*) and inserts if the count is below 3. A tenant with 2 projects double-clicks "Create". What can happen, and what fixes it?',
      options: [
        'Both see 2 and both insert, giving 4 projects; make the check and insert one atomic statement or one serialized transaction',
        'The second request always waits for the first automatically, so its quota check sees 3 projects and correctly rejects it',
        'SQLite rejects the second insert with a UNIQUE error',
        'Nothing; double-clicks cannot produce two requests',
      ],
      answer: 0,
      hints: ['This is the same check-then-act race as the unique-email problem.'],
      skills: ['rate-limiting', 'sql-transactions'],
      explanation:
        'Any check-then-act sequence can interleave between requests. Folding the condition into the write makes it atomic. Module 3 of this course explores these races in depth.',
    }),
    outputEx({
      slug: 'output-policy-matrix',
      prompt: 'Predict exactly what this prints.',
      code: CAN_SOL.replace(/^export /m, '') + '\n' + code`
        const doc = { tenantId: 'acme', ownerId: 'u1' };
        for (const [id, role, tenantId] of [['u1', 'editor', 'acme'], ['u2', 'editor', 'acme'], ['u3', 'viewer', 'acme'], ['u4', 'admin', 'globex']]) {
          const user = { id, role, tenantId };
          console.log(id, ['read', 'update', 'delete'].map((a) => (can(user, a, doc) ? 'Y' : 'n')).join(''));
        }
      `,
      difficulty: 2,
      hints: ['u1 owns the doc; u4 is an admin of a different tenant.'],
      skills: ['authorization'],
      explanation:
        'u1 (owner editor) can do all three; u2 (non-owner editor) cannot delete; the viewer can only read; the globex admin gets nothing because the tenant check runs before the role check.',
    }),
    fnEx({
      slug: 'can',
      title: 'The policy function',
      reviewOf: ref(M, 'authz-quotas', 'decide'),
      prompt: code`
        Export \`can(user, action, resource)\`. \`user\` is \`{ id, tenantId, role }\`, \`resource\` is \`{ tenantId, ownerId }\`, \`action\` is \`'read' | 'create' | 'update' | 'delete'\`.
        - Different tenant (or a missing user/resource) → \`false\`.
        - \`admin\` → \`true\`.
        - \`editor\` → read, create, update; delete only if \`resource.ownerId === user.id\`.
        - \`viewer\` → read only.
        - Any other role → \`false\` (deny by default).
      `,
      fn: 'can',
      cases: (() => {
        const doc = { tenantId: 'acme', ownerId: 'u1' };
        const u = (id, role, tenantId = 'acme') => ({ id, role, tenantId });
        return [
          { args: [u('u1', 'editor'), 'delete', doc], expect: true },
          { args: [u('u2', 'editor'), 'delete', doc], expect: false },
          { args: [u('u2', 'editor'), 'update', doc], expect: true },
          { args: [u('u3', 'viewer'), 'read', doc], expect: true },
          { args: [u('u3', 'viewer'), 'update', doc], expect: false },
          { args: [u('u4', 'admin'), 'delete', doc], expect: true },
          { args: [u('u5', 'admin', 'globex'), 'read', doc], expect: false },
          { args: [u('u1', 'editor', 'globex'), 'read', doc], expect: false },
          { args: [u('u6', 'billing'), 'read', doc], expect: false },
          { args: [u('u3', 'viewer'), 'archive', doc], expect: false },
          { args: [null, 'read', doc], expect: false },
        ];
      })(),
      starter: S('can(user, action, resource)'),
      solution: CAN_SOL,
      hints: ['Check the tenant before the role.', 'End with return false so unknown roles and actions are denied.'],
      skills: ['authorization'],
      explanation:
        'A pure policy function is trivial to test exhaustively and impossible to bypass if every route calls it. The order of checks encodes priorities: tenant isolation beats any role, and deny-by-default handles everything not listed.',
    }),
    fnEx({
      slug: 'expand-roles',
      title: 'Role inheritance',
      prompt: code`
        Roles can inherit from others. Export \`expandRoles(roles, role)\` returning the sorted, de-duplicated permissions of \`role\` including everything it inherits (transitively). \`roles\` maps a role name to \`{ perms: [...], inherits: [...] }\` (\`inherits\` may be missing). Unknown roles contribute nothing. Inheritance cycles must not loop forever.
      `,
      fn: 'expandRoles',
      cases: (() => {
        const roles = {
          viewer: { perms: ['project.read', 'task.read'] },
          editor: { perms: ['task.create', 'task.update'], inherits: ['viewer'] },
          admin: { perms: ['member.invite', 'project.delete'], inherits: ['editor', 'billing'] },
          billing: { perms: ['invoice.read'] },
        };
        const cyclic = { a: { perms: ['x'], inherits: ['b'] }, b: { perms: ['y', 'x'], inherits: ['a', 'ghost'] } };
        return [
          { args: [roles, 'viewer'], expect: ['project.read', 'task.read'] },
          { args: [roles, 'editor'], expect: ['project.read', 'task.create', 'task.read', 'task.update'] },
          { args: [roles, 'admin'], expect: ['invoice.read', 'member.invite', 'project.delete', 'project.read', 'task.create', 'task.read', 'task.update'] },
          { args: [roles, 'nobody'], expect: [] },
          { args: [cyclic, 'a'], expect: ['x', 'y'] },
        ];
      })(),
      starter: S('expandRoles(roles, role)'),
      solution: code`
        export function expandRoles(roles, role) {
          const seen = new Set();
          const perms = new Set();
          const visit = (name) => {
            if (seen.has(name) || !Object.hasOwn(roles, name)) return;
            seen.add(name);
            for (const p of roles[name].perms ?? []) perms.add(p);
            for (const parent of roles[name].inherits ?? []) visit(parent);
          };
          visit(role);
          return [...perms].sort();
        }
      `,
      hints: ['A recursive visit with a seen Set handles cycles.', 'Collect permissions in a Set, then sort.'],
      skills: ['authorization', 'recursion'],
      explanation:
        'Inheritance keeps role definitions short (admin = editor + billing + a few extras), and precomputing the expanded set makes checks fast. The seen set is the same graph-traversal guard from Data Structures & Algorithms.',
    }),
    fnEx({
      slug: 'visible-docs',
      title: 'Filter a list through the policy',
      prompt: code`
        Lists must apply the same policy as single reads. Export \`visibleDocs(user, docs)\` returning the ids (ascending) of docs the user may see. \`docs\` are \`{ id, tenantId, ownerId, visibility }\` where \`visibility\` is \`'team'\` or \`'private'\`.
        A doc is visible when it is in the user's tenant **and** (it is \`'team'\`, or the user owns it, or the user's role is \`'admin'\`).
      `,
      fn: 'visibleDocs',
      cases: (() => {
        const docs = [
          { id: 4, tenantId: 'acme', ownerId: 'u1', visibility: 'private' },
          { id: 1, tenantId: 'acme', ownerId: 'u2', visibility: 'team' },
          { id: 2, tenantId: 'acme', ownerId: 'u2', visibility: 'private' },
          { id: 3, tenantId: 'globex', ownerId: 'u1', visibility: 'team' },
        ];
        return [
          { args: [{ id: 'u1', tenantId: 'acme', role: 'editor' }, docs], expect: [1, 4] },
          { args: [{ id: 'u2', tenantId: 'acme', role: 'viewer' }, docs], expect: [1, 2] },
          { args: [{ id: 'u9', tenantId: 'acme', role: 'admin' }, docs], expect: [1, 2, 4] },
          { args: [{ id: 'u1', tenantId: 'globex', role: 'admin' }, docs], expect: [3] },
          { args: [{ id: 'u1', tenantId: 'acme', role: 'editor' }, []], expect: [] },
        ];
      })(),
      starter: S('visibleDocs(user, docs)'),
      solution: code`
        export function visibleDocs(user, docs) {
          return docs
            .filter((d) => d.tenantId === user.tenantId && (d.visibility === 'team' || d.ownerId === user.id || user.role === 'admin'))
            .map((d) => d.id)
            .sort((a, b) => a - b);
        }
      `,
      hints: ['One filter with the tenant check AND an OR of the three visibility rules.', 'Sort numerically.'],
      skills: ['authorization', 'data-transformation'],
      explanation:
        'A common leak is a detail endpoint that checks permissions while the list endpoint returns everything. In SQL this filter becomes part of the WHERE clause so pagination counts stay correct; here it is the same rule in plain JS.',
    }),
    codeEx({
      slug: 'quota-insert',
      title: 'An atomic plan limit',
      prompt:
        'The tests create `projects(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL, name TEXT NOT NULL)`.\n\n' +
        'Export `createProject(db, tenantId, name, limit)` that inserts the project **only if** the tenant has fewer than `limit` projects, in **one** SQL statement (`INSERT ... SELECT ... WHERE (SELECT COUNT(*) ...) < ?`). Return the new id (a number) or `null` when the quota is full.\n\n' +
        'One test wraps the database so that standalone `SELECT` statements return stale answers (a plain-JS simulation of a concurrent request that inserted after your check). A separate count-then-insert will be fooled; a single atomic statement will not.',
      starter: S('createProject(db, tenantId, name, limit)'),
      solution: code`
        export function createProject(db, tenantId, name, limit) {
          const r = db.prepare('INSERT INTO projects(tenant_id, name) SELECT ?, ? WHERE (SELECT COUNT(*) FROM projects WHERE tenant_id = ?) < ?').run(tenantId, name, tenantId, limit);
          return r.changes === 1 ? Number(r.lastInsertRowid) : null;
        }
      `,
      tests: [
        t('enforces the limit per tenant', `${withSchema(PROJ_SQL)} assert.equal(typeof mod.createProject, 'function', 'export createProject');
          db.exec("INSERT INTO projects(tenant_id, name) VALUES ('globex', 'g1'), ('globex', 'g2'), ('globex', 'g3')");
          const a = mod.createProject(db, 'acme', 'one', 2);
          assert.equal(typeof a, 'number');
          assert.equal(typeof mod.createProject(db, 'acme', 'two', 2), 'number');
          assert.equal(mod.createProject(db, 'acme', 'three', 2), null);
          assert.equal(db.prepare("SELECT COUNT(*) AS n FROM projects WHERE tenant_id = 'acme'").get().n, 2);
          assert.equal(mod.createProject(db, 'globex', 'g4', 3), null, 'globex is already full');
          assert.equal(typeof mod.createProject(db, 'globex', 'g4', 4), 'number');`),
        t('is not fooled by a stale check', `${withSchema(PROJ_SQL)} db.exec("INSERT INTO projects(tenant_id, name) VALUES ('acme', 'a1'), ('acme', 'a2'), ('acme', 'a3')");
          const zero = new Proxy({}, { get: () => 0 });
          const stale = { exec: (s) => db.exec(s), prepare: (sql) => (/^\\s*select/i.test(sql) ? { get: () => zero, all: () => [] } : db.prepare(sql)) };
          assert.equal(mod.createProject(stale, 'acme', 'a4', 3), null);
          assert.equal(db.prepare("SELECT COUNT(*) AS n FROM projects WHERE tenant_id = 'acme'").get().n, 3);`),
        t("a limit of 0 and the stored name", `${withSchema(PROJ_SQL)} assert.equal(mod.createProject(db, 'acme', 'x', 0), null); const id = mod.createProject(db, 'acme', "it's", 1); assert.equal(typeof id, 'number'); assert.deepStrictEqual(plain(db.prepare('SELECT tenant_id, name FROM projects WHERE id = ?').get(id)), { tenant_id: 'acme', name: "it's" }); assert.equal(mod.createProject(db, 'acme', 'y', 1), null); assert.equal(typeof mod.createProject(db, 'other', 'y', 1), 'number');`),
      ],
      hints: ['INSERT INTO projects(tenant_id, name) SELECT ?, ? WHERE (...) < ?', 'changes is 0 when the WHERE filtered the row out.'],
      skills: ['rate-limiting', 'sql-transactions'],
      explanation:
        'Folding the condition into the write makes the check and the insert indivisible. SQLite serializes writers, so two such statements cannot both see "2 of 3"; in Postgres you would add a lock on the tenant row or a SERIALIZABLE transaction, because a concurrent COUNT can still miss uncommitted rows.',
    }),
    codeEx({
      slug: 'usage-meter',
      title: 'Daily usage quotas per tenant',
      prompt: code`
        Export \`makeUsageMeter(plans, clock)\`. \`plans\` maps a plan to its daily unit limit (\`{ free: 100, pro: 10000 }\`); \`clock.now()\` returns ms. Return \`{ record(tenant, plan, units) }\`:
        - throw \`Error('unknown plan')\` for a plan not in \`plans\` and \`Error('invalid units')\` unless \`units\` is a positive integer;
        - usage is counted per tenant per UTC day (\`Math.floor(clock.now() / 86400000)\`) and resets when the day changes;
        - if \`used + units\` would exceed the limit, reject without counting: \`{ allowed: false, used, remaining }\`;
        - otherwise count it and return \`{ allowed: true, used, remaining }\` (after counting).
        This meter is an in-memory simulation; production would keep counters in a shared store.
      `,
      starter: S('makeUsageMeter(plans, clock)'),
      solution: code`
        export function makeUsageMeter(plans, clock) {
          const usage = new Map();
          return {
            record(tenant, plan, units) {
              if (!Object.hasOwn(plans, plan)) throw new Error('unknown plan');
              if (!Number.isInteger(units) || units <= 0) throw new Error('invalid units');
              const day = Math.floor(clock.now() / 86400000);
              let u = usage.get(tenant);
              if (!u || u.day !== day) { u = { day, used: 0 }; usage.set(tenant, u); }
              const limit = plans[plan];
              if (u.used + units > limit) return { allowed: false, used: u.used, remaining: limit - u.used };
              u.used += units;
              return { allowed: true, used: u.used, remaining: limit - u.used };
            },
          };
        }
      `,
      tests: [
        t('counts and rejects', `${CLOCK} assert.equal(typeof mod.makeUsageMeter, 'function', 'export makeUsageMeter');
          const clock = makeClock(1000); const m = mod.makeUsageMeter({ free: 100, pro: 1000 }, clock);
          assert.deepStrictEqual(m.record('acme', 'free', 60), { allowed: true, used: 60, remaining: 40 });
          assert.deepStrictEqual(m.record('acme', 'free', 50), { allowed: false, used: 60, remaining: 40 });
          assert.deepStrictEqual(m.record('acme', 'free', 40), { allowed: true, used: 100, remaining: 0 });
          assert.deepStrictEqual(m.record('globex', 'pro', 500), { allowed: true, used: 500, remaining: 500 }, 'tenants are independent');
          assert.deepStrictEqual(m.record('acme', 'free', 1), { allowed: false, used: 100, remaining: 0 });`),
        t('resets at the day boundary and validates', `${CLOCK}
          const clock = makeClock(86400000 - 1); const m = mod.makeUsageMeter({ free: 10 }, clock);
          assert.deepStrictEqual(m.record('t', 'free', 10), { allowed: true, used: 10, remaining: 0 });
          clock.advance(1);
          assert.deepStrictEqual(m.record('t', 'free', 3), { allowed: true, used: 3, remaining: 7 });
          assert.throws(() => m.record('t', 'gold', 1), /unknown plan/);
          assert.throws(() => m.record('t', 'toString', 1), /unknown plan/);
          for (const u of [0, -1, 1.5, '2']) assert.throws(() => m.record('t', 'free', u), /invalid units/);`),
        t("exactly the limit is allowed; each tenant resets on its own", `${CLOCK} const clock = makeClock(0); const m = mod.makeUsageMeter({ pro: 5 }, clock); assert.deepStrictEqual(m.record('a', 'pro', 5), { allowed: true, used: 5, remaining: 0 }); assert.deepStrictEqual(m.record('b', 'pro', 6), { allowed: false, used: 0, remaining: 5 }); clock.set(86400000 * 3 + 5); assert.deepStrictEqual(m.record('a', 'pro', 1), { allowed: true, used: 1, remaining: 4 });`),
      ],
      hints: ['Store { day, used } per tenant in a Map.', 'Reset when the stored day differs from today.'],
      skills: ['rate-limiting', 'closures'],
      explanation:
        'Quotas are business limits measured over long windows (days, months), unlike the per-second rate limiters from System Design Case Studies. Rejecting without counting means a client that retries an oversized request does not burn its remaining budget.',
    }),
    fnEx({
      slug: 'fair-order',
      title: 'Fair scheduling across tenants',
      prompt: code`
        Background jobs arrive in order \`[{ id, tenant }]\`. FIFO lets one tenant's flood starve the others. Export \`fairOrder(jobs)\` returning job ids in **round-robin** order: tenants are visited in order of their first job's arrival, each round takes the next job (in arrival order) from every tenant that still has one.
      `,
      fn: 'fairOrder',
      cases: [
        {
          args: [[{ id: 1, tenant: 'big' }, { id: 2, tenant: 'big' }, { id: 3, tenant: 'big' }, { id: 4, tenant: 'small' }, { id: 5, tenant: 'big' }, { id: 6, tenant: 'tiny' }, { id: 7, tenant: 'small' }]],
          expect: [1, 4, 6, 2, 7, 3, 5],
        },
        { args: [[{ id: 'a', tenant: 'x' }, { id: 'b', tenant: 'x' }]], expect: ['a', 'b'] },
        { args: [[]], expect: [] },
        { args: [[{ id: 9, tenant: 'q' }, { id: 8, tenant: 'r' }, { id: 7, tenant: 's' }]], expect: [9, 8, 7] },
      ],
      starter: S('fairOrder(jobs)'),
      solution: code`
        export function fairOrder(jobs) {
          const queues = new Map();
          for (const j of jobs) {
            if (!queues.has(j.tenant)) queues.set(j.tenant, []);
            queues.get(j.tenant).push(j.id);
          }
          const out = [];
          let progressed = true;
          for (let round = 0; progressed; round++) {
            progressed = false;
            for (const q of queues.values()) {
              if (round < q.length) { out.push(q[round]); progressed = true; }
            }
          }
          return out;
        }
      `,
      hints: ['Group ids per tenant in a Map (insertion order = first arrival).', 'Round r takes element r of every queue that is long enough.'],
      skills: ['system-design', 'data-transformation'],
      explanation:
        "With FIFO, tiny's single job waits behind all of big's work; with round-robin it runs third. Real schedulers add weights (paid plans get more turns) and per-tenant concurrency caps, but the fairness idea is the same: one tenant's backlog should not become everyone's latency.",
    }),
    fnEx({
      slug: 'noisy-tenants',
      title: 'Detect noisy neighbors',
      prompt: code`
        Export \`noisyTenants(usage, factor)\`: \`usage\` maps tenant → requests in the last minute. Compute the **median** of the values (the average of the two middle values when the count is even). Return the tenants (sorted by name) whose usage is strictly greater than \`factor * median\`. Return \`[]\` for empty input.
      `,
      fn: 'noisyTenants',
      cases: [
        { args: [{ acme: 120, globex: 100, initech: 5000, umbrella: 90, hooli: 110 }, 10], expect: ['initech'] },
        { args: [{ a: 10, b: 20, c: 30, d: 400 }, 5], expect: ['d'] },
        { args: [{ a: 10, b: 20, c: 30, d: 125 }, 5], expect: [] },
        { args: [{ z: 900, y: 1000, x: 1, w: 2, v: 3 }, 100], expect: ['y', 'z'] },
        { args: [{}, 3], expect: [] },
      ],
      starter: S('noisyTenants(usage, factor)'),
      solution: code`
        export function noisyTenants(usage, factor) {
          const values = Object.values(usage).sort((a, b) => a - b);
          if (!values.length) return [];
          const mid = Math.floor(values.length / 2);
          const median = values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
          return Object.keys(usage).filter((k) => usage[k] > factor * median).sort();
        }
      `,
      hints: ['Sort the values numerically before taking the middle.', 'Even count: average values[mid - 1] and values[mid].'],
      skills: ['observability'],
      explanation:
        'The median is robust to the outlier you are looking for; a mean would be dragged up by the noisy tenant itself. Flagged tenants can get tighter limits, a dedicated worker pool or a call from their account manager.',
    }),
    fnEx({
      slug: 'decide',
      title: 'Challenge: one authorization decision with HTTP status',
      difficulty: 3,
      prompt: code`
        Export \`decide(user, action, resource, ctx)\` returning \`{ allow, status, reason }\`, checking in this order:
        1. no \`user\` → \`{ allow: false, status: 401, reason: 'unauthenticated' }\`;
        2. no \`resource\`, or \`resource.tenantId !== user.tenantId\` → \`404\`, \`'not found'\`;
        3. the policy denies → \`403\`, \`'forbidden'\`. The policy: \`admin\` may do anything; \`editor\` may read/create/update and delete only resources it owns (\`resource.ownerId === user.id\`); \`viewer\` may only read; other roles nothing;
        4. \`action === 'create'\` and \`ctx.count >= ctx.limit\` (when \`ctx.limit\` is a number) → \`429\`, \`'quota exceeded'\`;
        5. otherwise \`{ allow: true, status: 200, reason: 'ok' }\`.
        For \`create\`, \`resource\` is the container being created in (for example \`{ tenantId }\` of the workspace).
      `,
      fn: 'decide',
      cases: (() => {
        const ed = { id: 'u1', tenantId: 'acme', role: 'editor' };
        const vw = { id: 'u2', tenantId: 'acme', role: 'viewer' };
        const ad = { id: 'u3', tenantId: 'acme', role: 'admin' };
        const doc = { tenantId: 'acme', ownerId: 'u9' };
        const ws = { tenantId: 'acme' };
        const ok = { allow: true, status: 200, reason: 'ok' };
        return [
          { args: [null, 'read', doc, {}], expect: { allow: false, status: 401, reason: 'unauthenticated' } },
          { args: [ed, 'read', { tenantId: 'globex', ownerId: 'u1' }, {}], expect: { allow: false, status: 404, reason: 'not found' } },
          { args: [ed, 'read', null, {}], expect: { allow: false, status: 404, reason: 'not found' } },
          { args: [ed, 'delete', doc, {}], expect: { allow: false, status: 403, reason: 'forbidden' } },
          { args: [ed, 'delete', { tenantId: 'acme', ownerId: 'u1' }, {}], expect: ok },
          { args: [vw, 'create', ws, { count: 99, limit: 3 }], expect: { allow: false, status: 403, reason: 'forbidden' } },
          { args: [ed, 'create', ws, { count: 3, limit: 3 }], expect: { allow: false, status: 429, reason: 'quota exceeded' } },
          { args: [ed, 'create', ws, { count: 2, limit: 3 }], expect: ok },
          { args: [ad, 'create', ws, {}], expect: ok },
          { args: [ad, 'update', doc, { count: 5, limit: 1 }], expect: ok },
          { args: [{ id: 'u4', tenantId: 'acme', role: 'guest' }, 'read', doc, {}], expect: { allow: false, status: 403, reason: 'forbidden' } },
        ];
      })(),
      starter: S('decide(user, action, resource, ctx)'),
      solution: code`
        function can(user, action, resource) {
          if (user.role === 'admin') return true;
          if (user.role === 'editor') return ['read', 'create', 'update'].includes(action) || (action === 'delete' && resource.ownerId === user.id);
          if (user.role === 'viewer') return action === 'read';
          return false;
        }
        export function decide(user, action, resource, ctx = {}) {
          if (!user) return { allow: false, status: 401, reason: 'unauthenticated' };
          if (!resource || resource.tenantId !== user.tenantId) return { allow: false, status: 404, reason: 'not found' };
          if (!can(user, action, resource)) return { allow: false, status: 403, reason: 'forbidden' };
          if (action === 'create' && typeof ctx.limit === 'number' && ctx.count >= ctx.limit) return { allow: false, status: 429, reason: 'quota exceeded' };
          return { allow: true, status: 200, reason: 'ok' };
        }
      `,
      hints: ['Follow the numbered order exactly; each step returns early.', 'Reuse your can() for step 3.', 'Only create is subject to the quota.'],
      skills: ['authorization', 'http-semantics'],
      explanation:
        'The order of checks is itself a security decision: authentication, then tenant visibility (404 hides existence), then permission (403), then business limits (429). A viewer over quota gets 403, not 429, because telling them about the quota would be misleading: they could never create anything anyway.',
    }),
    writtenEx({
      slug: 'incident-noisy-neighbor',
      title: 'Incident review: one tenant slowed everyone down',
      format: 'incident',
      difficulty: 2,
      skills: ['system-design', 'rate-limiting'],
      prompt: code`
        Timeline (all times UTC) for a shared-schema project-management SaaS with 3,000 tenants on one Postgres primary and 4 job workers:
        - 14:02 tenant "megacorp" connects a new integration that calls POST /tasks 400 times per second with no backoff.
        - 14:03 the integration also triggers an "export all tasks" job for each of its 2,000 projects. Jobs are processed FIFO.
        - 14:06 p95 latency for all tenants rises from 120 ms to 2.4 s; password-reset emails for other tenants are delayed by 40 minutes.
        - 14:40 an engineer blocks megacorp's API key by hand.
        Write the incident review: the root causes, why one tenant could affect all others, and the changes you would make (with the limits or numbers you would pick and how you would detect this next time).
      `,
      starter: 'Root causes:\n\nWhy it spread:\n\nChanges:\n\nDetection:\n',
      solution: code`
        Root causes: no per-tenant rate limit on the API, so one integration could consume most of the primary's write capacity; a FIFO job queue with no per-tenant concurrency cap, so 2,000 export jobs occupied all 4 workers; no automated detection, so mitigation took 38 minutes by hand.
        Why it spread: all tenants share the same database primary, connection pool and worker pool (no bulkheads). Load from one tenant is indistinguishable from organic growth unless metrics are broken down by tenant.
        Changes: (1) per-API-key and per-tenant rate limits (for example a token bucket of 50 req/s with a burst of 100 per tenant on the Pro plan), returning 429 with Retry-After so well-behaved clients back off; (2) daily usage quotas per plan; (3) fair scheduling: round-robin across tenants with at most 1 concurrent export per tenant, and a separate high-priority queue for transactional email so password resets never wait behind bulk work; (4) for persistently heavy tenants, a dedicated worker pool or database (hybrid tenancy).
        Detection: per-tenant request-rate and job-backlog metrics; an alert when a tenant exceeds 10x the median tenant's rate for 2 minutes, or when the email queue age passes 60 s; dashboards that show the top tenants by load.
      `,
      rubric: rubric([
        ['root-causes', 'Names the missing per-tenant API limit and the FIFO queue without per-tenant caps as root causes.'],
        ['shared-resources', 'Explains which shared resources (primary, pools, workers) let one tenant degrade the rest.'],
        ['limits', 'Proposes concrete per-tenant rate limits or quotas with numbers and a 429/Retry-After response.'],
        ['fair-queues', 'Proposes fair scheduling or per-tenant concurrency and separates critical jobs like password resets.'],
        ['detection', 'Adds per-tenant metrics and an outlier alert so the response is automatic or fast.'],
      ]),
      hints: ['List every resource megacorp shared with the other 2,999 tenants.', 'What would have happened if jobs were round-robin per tenant?'],
      explanation:
        'Noisy-neighbor incidents are a multi-tenancy tax: shared infrastructure is cheap until one tenant monopolizes it. The fixes combine this lesson\'s tools (quotas, fair ordering, outlier detection) with System Design Fundamentals\' bulkheads.',
    }),
  ],
);

export default module_(M, 'Multi-tenancy and authorization', [tenantScoping, authzQuotas]);
