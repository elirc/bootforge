import { lesson, quiz, codeEx, reviewEx, flashcard, retrieve, code } from '../_lib.mjs';
import { t, has } from './_sec.mjs';

// Wave 15 (c17b): the architecture angle on multi-tenancy (rv-reinforce-b 3.6). The CRUD-level lesson
// (tenant id on every row, one scoped repository) is owned by System Design for CRUD Apps (31) and retrieved here;
// Relationships, Trees & Ordering (65) gets its own Multi-tenancy lesson in the same wave (c19a).

const DB = "process.removeAllListeners('warning'); const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:');";

export default lesson('tenant-isolation', 'Tenant isolation across indexes, caches and jobs', `
**What you already know.** Every row carries \`tenant_id\`, and one scoped repository adds it to every query, so a handler cannot forget it ([System Design for CRUD Apps: tenant scoping](/lesson/system-design-crud/multi-tenancy/tenant-scoping)). This lesson follows the tenant boundary into the rest of the architecture: indexes, a second database layer, caches, search, exports and jobs. (The CRUD-level version, with the same conventions, is the Multi-tenancy lesson of [Relationships, Trees & Ordering](/course/crud-relations).)

## Where cross-tenant leaks really happen

Leaks rarely come from the main read path, which the repository protects. They come from the places that bypass it:

- **Unique indexes.** \`UNIQUE (slug)\` makes tenant A's project block tenant B's, and the error message tells B that the slug exists somewhere. Uniqueness is per tenant: \`UNIQUE (tenant_id, slug)\`.
- **Report and admin queries** written by hand, often by another team, that join tables without the tenant filter.
- **Cache keys** built from an id alone (\`report:2026-11\`): the first tenant to load the report fills the entry for everyone.
- **Search indexes and exports**: every document needs a \`tenant_id\` field, every query filters on it, and an export job runs with one tenant's scope.
- **Background jobs**: the payload carries the tenant id, and the job builds its scoped repository from it, not from "all rows".

### A second layer: row-level security (concept)

Postgres can enforce the filter in the database itself:

\`\`\`sql
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON projects
  USING (tenant_id = current_setting('app.tenant_id'));
-- each request: SET LOCAL app.tenant_id = 't1'; inside its transaction
\`\`\`

With the policy on, a query that forgot \`WHERE tenant_id = ?\` returns nothing instead of every tenant's rows. It is defense in depth, not a replacement: the table owner and superusers bypass policies unless the table also has \`FORCE ROW LEVEL SECURITY\`, so the app must connect as a separate, non-owner role, and pooled connections must set the tenant per transaction (\`SET LOCAL\`), never per connection.

### Worked example: a tenant-aware schema and repository

\`\`\`js
db.exec('CREATE TABLE projects (id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL, slug TEXT NOT NULL, name TEXT NOT NULL);' +
  'CREATE UNIQUE INDEX projects_tenant_slug ON projects (tenant_id, slug);');

function projectsFor(db, tenantId) {
  if (!tenantId) throw new Error('tenant required');
  return {
    bySlug: (slug) => db.prepare('SELECT id, slug, name FROM projects WHERE tenant_id = ? AND slug = ?').get(tenantId, slug) ?? null,
  };
}
\`\`\`

Line by line: the unique index leads with \`tenant_id\`, so two tenants can both own \`roadmap\` and the same index serves every scoped lookup. \`projectsFor\` refuses to build a repository without a tenant, so there is no "unscoped" mode to call by accident. Every statement binds \`tenantId\` as a parameter; it never comes from the request body, only from the authenticated session.

### Common mistakes

- A global unique index on a tenant-owned field (slug, email within a workspace, invoice number).
- A cache key, search query or export job without the tenant id.
- An admin or support endpoint that queries tables directly instead of through the scoped repository (and its audit log).
- Turning on row-level security while the app still connects as the table owner, so the policy never applies.
`, [
  retrieve('system-design-crud/multi-tenancy/tenant-scoped-repository', quiz({
    slug: 'quiz-where-tenant-filter', title: 'Where does the tenant filter live?',
    prompt: 'A multi-tenant API has forty handlers that read tenant data. Where should the `tenant_id` filter be applied?',
    options: ['In one scoped repository that every query goes through', 'In each route handler, written by hand', "In the frontend, which only ever shows the tenant's own ids", 'In a nightly job that removes rows other tenants can see'],
    answer: 0,
    hints: ['Which option leaves no place to forget it?'],
    explanation: 'One scoped repository, built from the authenticated tenant, puts the filter in a single place that tests can cover. Hand-written filters in forty handlers fail on the forty-first.',
    skills: ['multi-tenancy', 'authorization'],
  })),
  quiz({
    slug: 'quiz-unique-per-tenant', title: 'Uniqueness per tenant',
    prompt: 'Two tenants both want a project with the slug `roadmap`. Which index is right?',
    options: ['UNIQUE (tenant_id, slug)', 'UNIQUE (slug)', 'No index: check for the slug in code before inserting', 'UNIQUE (id, slug)'],
    answer: 0,
    hints: ['Within what scope must a slug be unique?'],
    explanation: 'Uniqueness of a tenant-owned field is per tenant. A global index makes one tenant block another and leaks that the slug exists elsewhere; checking in code races; (id, slug) is always unique and enforces nothing.',
    skills: ['multi-tenancy', 'sql-constraints'],
  }),
  quiz({
    slug: 'quiz-rls-bypass', title: 'When row-level security does nothing',
    prompt: 'You enabled Postgres row-level security on `projects` with a policy on `tenant_id`. Which setup makes the policy silently do nothing?',
    options: [
      'The app connects as the table owner, and the table does not have FORCE ROW LEVEL SECURITY',
      'Each transaction runs SET LOCAL app.tenant_id before its first query',
      'The scoped repository also adds WHERE tenant_id = ?',
      'Reports run under a separate read-only role that the policy covers',
    ],
    answer: 0,
    hints: ['Who bypasses policies by default?'],
    explanation: 'Table owners and superusers bypass row-level security unless the table forces it. Connect the app as a separate role, and keep the repository filter too: the policy is the second layer, not the only one.',
    skills: ['multi-tenancy', 'authorization'],
  }),
  flashcard({
    slug: 'card-tenant-copies',
    front: 'Name five places outside the main repository where a tenant filter is often missing.',
    back: 'Unique indexes, hand-written report and admin queries, cache keys, search indexes and their queries, export and background jobs (whose payload must carry the tenant id).',
    explanation: 'Leaks come from paths that bypass the scoped repository; list them in the design review.',
  }),
  codeEx({
    slug: 'tenant-projects', title: 'A tenant-aware schema and repository', tier: 'core',
    prompt:
      'Write the projects storage for a multi-tenant app on real SQLite. Export two functions:\n\n' +
      '- `ensureSchema(db)`: create (if missing) `projects(id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL, slug TEXT NOT NULL, name TEXT NOT NULL)` with a unique index so a slug is unique **within a tenant** (two tenants may share one). Calling it twice must not fail.\n' +
      '- `projectsFor(db, tenantId)`: throw `Error(\'tenant required\')` when `tenantId` is empty or missing; otherwise return `{ create(slug, name), bySlug(slug), list() }`, all scoped to that tenant:\n' +
      '  - `create` inserts and returns the new id as a number (a duplicate slug in the same tenant throws the database error);\n' +
      '  - `bySlug` returns `{ id, slug, name }` or `null`;\n' +
      '  - `list` returns the tenant\'s projects as `{ id, slug, name }`, ordered by id.\n\n' +
      'Bind every value as a parameter.',
    starter: 'export function ensureSchema(db) {\n  // your code here\n}\n\nexport function projectsFor(db, tenantId) {\n  // your code here\n}\n',
    solution: code`
      export function ensureSchema(db) {
        db.exec('CREATE TABLE IF NOT EXISTS projects (id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL, slug TEXT NOT NULL, name TEXT NOT NULL);' +
          'CREATE UNIQUE INDEX IF NOT EXISTS projects_tenant_slug ON projects (tenant_id, slug);');
      }

      export function projectsFor(db, tenantId) {
        if (!tenantId) throw new Error('tenant required');
        const plain = (r) => ({ id: r.id, slug: r.slug, name: r.name });
        return {
          create(slug, name) {
            const info = db.prepare('INSERT INTO projects (tenant_id, slug, name) VALUES (?, ?, ?)').run(tenantId, slug, name);
            return Number(info.lastInsertRowid);
          },
          bySlug(slug) {
            const row = db.prepare('SELECT id, slug, name FROM projects WHERE tenant_id = ? AND slug = ?').get(tenantId, slug);
            return row ? plain(row) : null;
          },
          list() {
            return db.prepare('SELECT id, slug, name FROM projects WHERE tenant_id = ? ORDER BY id').all(tenantId).map(plain);
          },
        };
      }
    `,
    tests: [
      t('a slug is unique within a tenant, not across tenants', `${has('ensureSchema')} ${has('projectsFor')} ${DB}
        mod.ensureSchema(db); mod.ensureSchema(db);
        const a = mod.projectsFor(db, 't1'); const b = mod.projectsFor(db, 't2');
        assert.equal(a.create('roadmap', 'A'), 1);
        assert.equal(b.create('roadmap', 'B'), 2, 'another tenant may use the same slug');
        assert.throws(() => a.create('roadmap', 'again'), /UNIQUE|constraint/i, 'the same tenant may not');`),
      t('reads see only their own tenant', `${has('projectsFor')} ${DB}
        mod.ensureSchema(db);
        const a = mod.projectsFor(db, 't1'); const b = mod.projectsFor(db, 't2');
        a.create('roadmap', 'A'); b.create('roadmap', 'B'); b.create('only-b', 'B2');
        assert.deepStrictEqual(a.bySlug('roadmap'), { id: 1, slug: 'roadmap', name: 'A' });
        assert.deepStrictEqual(b.bySlug('roadmap'), { id: 2, slug: 'roadmap', name: 'B' });
        assert.equal(a.bySlug('only-b'), null);
        assert.deepStrictEqual(a.list(), [{ id: 1, slug: 'roadmap', name: 'A' }]);`),
      t('list is ordered by id even when the index would return slug order', `${has('projectsFor')} ${DB}
        mod.ensureSchema(db);
        const a = mod.projectsFor(db, 't1');
        a.create('zeta', 'Z'); a.create('alpha', 'A'); mod.projectsFor(db, 't2').create('beta', 'B');
        assert.deepStrictEqual(a.list(), [{ id: 1, slug: 'zeta', name: 'Z' }, { id: 2, slug: 'alpha', name: 'A' }]);`),
      t('no repository without a tenant', `${has('projectsFor')} ${DB}
        mod.ensureSchema(db);
        assert.throws(() => mod.projectsFor(db, ''), /tenant required/);
        assert.throws(() => mod.projectsFor(db, undefined), /tenant required/);`),
      t('a hostile slug is data, not SQL', `${has('projectsFor')} ${DB}
        mod.ensureSchema(db);
        const a = mod.projectsFor(db, 't1'); mod.projectsFor(db, 't2').create('secret', 'S');
        a.create("x' OR '1'='1", 'X');
        assert.equal(a.bySlug("x' OR tenant_id = 't2"), null);
        assert.deepStrictEqual(a.list().map((p) => p.slug), ["x' OR '1'='1"]);`),
    ],
    hints: ['The unique index starts with tenant_id.', 'Every statement binds tenantId; ORDER BY id in list().'],
    explanation: 'The index makes uniqueness a per-tenant rule and serves every scoped lookup. The repository has no unscoped mode: it cannot be built without a tenant, and every statement binds it. Without ORDER BY, SQLite may return rows in index (slug) order.',
    skills: ['multi-tenancy', 'sql-constraints'],
  }),
  reviewEx({
    slug: 'review-tenant-report', title: 'Review: a monthly report and an export', tier: 'core',
    prompt: 'This PR adds a monthly report and an admin export to a multi-tenant project tracker. Tenant admins have the role `admin` inside their own tenant. Flag each line that leaks data across tenants or computes the wrong result, and tag it.',
    code: [
      'export async function monthlyReport(db, cache, search, tenantId, month) {',
      '  const key = `report:${month}`;',
      '  const hit = await cache.get(key);',
      '  if (hit) return hit;',
      '  const rows = await db.all(',
      "    'SELECT p.name, COUNT(t.id) AS open FROM projects p JOIN tasks t ON t.project_id = p.id ' +",
      "    'WHERE p.tenant_id = ? AND t.status = ? GROUP BY p.name', tenantId, 'open');",
      "  const overdue = await search.query({ text: 'overdue', limit: 10 });",
      '  const report = { rows, overdue };',
      '  await cache.set(key, report, { ttlSec: 3600 });',
      '  return report;',
      '}',
      '',
      'export async function exportInvoices(db, user) {',
      "  if (user.role !== 'admin') throw new Error('forbidden');",
      "  return db.all('SELECT * FROM invoices ORDER BY id');",
      '}',
    ].join('\n'),
    issues: [
      { match: 'const key = `report:${month}`', category: 'security', note: 'The cache key has no tenant: the first tenant to load November fills the entry every other tenant then reads. Use `report:${tenantId}:${month}`.' },
      { match: 'GROUP BY p.name', category: 'bug', note: 'Two projects with the same name are merged into one row. Group by `p.id` (and select the name).' },
      { match: "search.query({ text: 'overdue'", category: 'security', note: 'The search query has no tenant filter, so the report lists other tenants\' overdue tasks. Every search document carries tenant_id and every query filters on it.' },
      { match: "db.all('SELECT * FROM invoices ORDER BY id')", category: 'security', note: 'A tenant admin exports every tenant\'s invoices: `admin` is a role inside one tenant, not across tenants. Scope the query by the caller\'s tenant (through the scoped repository) and audit the export.' },
    ],
    hints: ['For each line, ask which tenant\'s data it can return.', 'Is a role global or per tenant?'],
    explanation: 'The main query is scoped correctly; the leaks are in everything around it: the cache, the search index and an admin path. That is the usual shape of a cross-tenant incident, and the reason reviews check every copy and every bypass.',
    skills: ['multi-tenancy', 'authorization'],
  }),
]);
