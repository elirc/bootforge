// Multi-tenancy across relationships (rv-reinforce-b gap 6). The tenant-scoped repository itself is owned by
// system-design-crud/multi-tenancy (retrieved here); this lesson adds the relational angle: tenant id on every
// table including join tables, links that stay inside one tenant, unique-per-tenant names, reports and caches
// that bypass the repository, and Postgres RLS as a backstop.
import { lesson, quiz, codeEx, reviewEx, writtenEx, retrieve, code } from '../_lib.mjs';
import { crudHelpers, DB, HOUSE_LINK } from '../_crud.mjs';

const { t, S, has } = crudHelpers('crud-relations');

const TENANT_SQL = "db.exec(\"CREATE TABLE projects(id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL, name TEXT NOT NULL); CREATE TABLE tasks(id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL, project_id INTEGER NOT NULL REFERENCES projects(id), status TEXT NOT NULL); INSERT INTO projects VALUES (1,10,'Website'),(2,10,'Mobile'),(3,20,'Website'),(4,20,'Billing'); INSERT INTO tasks VALUES (100,10,1,'open'),(101,10,1,'done'),(102,10,2,'open'),(103,20,3,'open'),(104,20,3,'open'),(105,20,4,'done');\");";

const LABEL_SQL = "db.exec(\"CREATE TABLE tasks(id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL, title TEXT NOT NULL); CREATE TABLE labels(id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL, name TEXT NOT NULL); CREATE TABLE task_labels(task_id INTEGER NOT NULL REFERENCES tasks(id), label_id INTEGER NOT NULL REFERENCES labels(id), tenant_id INTEGER NOT NULL, PRIMARY KEY(task_id, label_id)); INSERT INTO tasks VALUES (100,10,'Login'),(101,10,'Signup'),(200,20,'Invoice'); INSERT INTO labels VALUES (1,10,'bug'),(2,10,'ux'),(7,20,'urgent');\"); const links = () => db.prepare('SELECT task_id, label_id, tenant_id FROM task_labels ORDER BY task_id, label_id').all().map((r) => [r.task_id, r.label_id, r.tenant_id]);";

const multiTenancy = lesson('multi-tenancy', 'Multi-Tenant Data Across Relationships', `
## Retrieve first: the tenant-scoped repository

*System Design for CRUD Apps* put \`tenant_id\` on every row and built one repository per request, bound to the tenant from the session, so route code cannot forget the filter ([Tenant scoping in the repository layer](/lesson/system-design-crud/multi-tenancy/tenant-scoping)). This lesson follows that rule through the relationships of this course, and into the reads that do not go through a repository.

## Links stay inside one tenant

Parents and children are scoped through each other (the previous lesson). Many-to-many links need the same care: a task of tenant 10 must never carry a label of tenant 20, even though both ids exist. Give the join table its own \`tenant_id\`, and create a link only when **both** ends belong to the caller's tenant, checked in the write itself:

\`\`\`sql
INSERT OR IGNORE INTO task_labels(task_id, label_id, tenant_id)
SELECT t.id, l.id, t.tenant_id
FROM tasks t JOIN labels l ON l.tenant_id = t.tenant_id
WHERE t.id = ? AND l.id = ? AND t.tenant_id = ?
\`\`\`

Line by line: the \`SELECT\` finds a row only when the task and the label exist **and** share the caller's tenant, so a foreign label produces nothing to insert. The API answers that case with the same 404 as a missing label (${HOUSE_LINK}). Moves between parents work the same way: both the source and the destination must be in the tenant.

## Unique per tenant

Two customers may both have a project called "Website". Uniqueness is a rule **inside** a tenant: \`CREATE UNIQUE INDEX ... ON projects(tenant_id, lower(name))\`. A global \`UNIQUE(name)\` blocks the second customer and, through its error, tells them that another tenant has one.

## Where filters go missing

Single-record endpoints usually go through the repository and are right. Leaks come from the reads that do not: **reports, exports, admin jobs and caches**. A dashboard query joins three tables and filters one; a CSV export is written in a hurry; a cache key has the date but not the tenant. Child tables carry their own \`tenant_id\` precisely so that a report can filter the table it counts.

## A second guard in the database: row-level security

PostgreSQL can enforce the rule itself. \`ALTER TABLE projects ENABLE ROW LEVEL SECURITY\` and \`CREATE POLICY tenant_isolation ON projects USING (tenant_id = current_setting('app.tenant_id')::int)\` make every query see only the rows of the tenant the app set for the transaction (\`SET LOCAL app.tenant_id = '10'\`). A forgotten \`WHERE\` in a report then returns nothing instead of every customer's rows. RLS is a backstop, not a replacement: the application still scopes its queries, and its database role must not bypass the policies. (SQLite has no RLS, so the exercises scope in SQL.)

### Common mistakes

- A join table without \`tenant_id\`, or a link created after checking only one of its ends.
- Global unique constraints on names, slugs or emails that are unique only inside a tenant.
- A report or export that filters the parent table but not the child table it counts.
- Cache keys, file paths and search indexes without the tenant id.
`, [
  retrieve('system-design-crud/multi-tenancy/tenant-scoped-repository', quiz({
    slug: 'quiz-tenant-from-session',
    title: 'Where the tenant id comes from',
    prompt: 'A request arrives with the header `X-Tenant-Id: 20`, but the signed-in user is a member of tenant 10 only. Which tenant do the queries use?',
    options: [
      'Tenant 10, from the session after its membership check',
      'Tenant 20, because the request header names it explicitly',
      'Both, merging their rows into one response',
      'Neither: answer 400, because the header and the session disagree',
    ],
    answer: 0,
    hints: ['Which of the two values can the client change freely?'],
    explanation: 'The tenant comes from the authenticated session, where the server checked the membership. A header is input the client controls; trusting it lets anyone read any tenant by changing a number.',
    skills: ['authorization'],
  })),
  retrieve('system-design-crud/multi-tenancy/tenant-scoped-repository', codeEx({
    slug: 'tenant-repo',
    title: 'A tenant-bound repository with a report (real SQLite)',
    prompt: `Export \`repoFor(db, tenantId)\` for \`projects(id, tenant_id, name)\` and \`tasks(id, tenant_id, project_id, status)\`. Return an object whose methods only ever see \`tenantId\`'s rows:

- \`getProject(id)\` → \`{ id, name }\` or \`null\`;
- \`renameProject(id, name)\` → \`true\` when a row of this tenant was renamed, else \`false\` (and nothing changes);
- \`statusCounts()\` → \`[{ status, n }]\` for this tenant's tasks, ordered by status: the report filters \`tasks\` by its own \`tenant_id\`.

Every statement filters by \`tenant_id\` with a bound parameter (one query per method call).`,
    starter: S('repoFor(db, tenantId)'),
    solution: `export function repoFor(db, tenantId) {
  return {
    getProject(id) {
      const row = db.prepare('SELECT id, name FROM projects WHERE id = ? AND tenant_id = ?').get(id, tenantId);
      return row ? { id: row.id, name: row.name } : null;
    },
    renameProject(id, name) {
      return db.prepare('UPDATE projects SET name = ? WHERE id = ? AND tenant_id = ?').run(name, id, tenantId).changes === 1;
    },
    statusCounts() {
      return db.prepare('SELECT status, COUNT(*) AS n FROM tasks WHERE tenant_id = ? GROUP BY status ORDER BY status').all(tenantId).map((r) => ({ status: r.status, n: r.n }));
    },
  };
}`,
    tests: [
      t('reads and renames only the tenant\'s projects', `${has('repoFor')} ${DB} ${TENANT_SQL} const a = mod.repoFor(db, 10); assert.deepStrictEqual(a.getProject(2), { id: 2, name: 'Mobile' }); assert.equal(a.getProject(3), null); assert.equal(mod.repoFor(db, 20).getProject(1), null); assert.equal(a.renameProject(1, 'Site'), true); assert.equal(a.renameProject(3, 'Hacked'), false); assert.equal(db.prepare('SELECT name FROM projects WHERE id = 3').get().name, 'Website');`),
      t('the report counts only the tenant\'s tasks', `${has('repoFor')} ${DB} ${TENANT_SQL} assert.deepStrictEqual(mod.repoFor(db, 10).statusCounts(), [{ status: 'done', n: 1 }, { status: 'open', n: 2 }]); db.exec("INSERT INTO tasks VALUES (106,20,3,'open')"); assert.deepStrictEqual(mod.repoFor(db, 10).statusCounts(), [{ status: 'done', n: 1 }, { status: 'open', n: 2 }]); assert.deepStrictEqual(mod.repoFor(db, 20).statusCounts(), [{ status: 'done', n: 1 }, { status: 'open', n: 3 }]); assert.deepStrictEqual(mod.repoFor(db, 30).statusCounts(), []);`),
      t('every statement binds the tenant id', `${has('repoFor')} ${DB} ${TENANT_SQL} const sqls = []; const orig = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return orig(sql); }; const a = mod.repoFor(db, 10); a.getProject(2); a.renameProject(2, 'App'); a.statusCounts(); assert.equal(sqls.length, 3, 'one query per method call'); assert.ok(sqls.every((s) => /tenant_id\\s*=\\s*\\?/i.test(s)), 'every statement filters tenant_id = ?: ' + sqls.join(' | ')); assert.ok(sqls.every((s) => !/\\b10\\b/.test(s)), 'bind the tenant id, do not paste it');`),
    ],
    hints: ['Capture `tenantId` in the closure and add `tenant_id = ?` to every statement.', '`run(...).changes` tells `renameProject` whether a row of this tenant matched.'],
    explanation: '*System Design for CRUD Apps* built this repository; the report is the new piece. Because `tasks` carries its own `tenant_id`, the count filters the table it counts and cannot depend on remembering a join.',
    skills: ['authorization', 'architecture'],
  })),
  retrieve('fullstack-crud/data-layer/owner-scoped-sql', quiz({
    slug: 'retrieve-scope-the-write',
    title: 'The write that forgot its scope',
    prompt: 'A handler checks `repo.getProject(id)` (tenant-scoped), then runs `db.prepare(\'UPDATE projects SET name = ? WHERE id = ?\').run(name, id)`. What is wrong?',
    options: [
      'The UPDATE is not scoped itself; it is safe only while that check stays',
      'Nothing: the earlier read already proved the project belongs to the tenant',
      'The UPDATE should use string concatenation so the id is checked by the database',
      'The read should come after the write, so the response shows the new name',
    ],
    answer: 0,
    hints: ['What happens when the next developer reuses this UPDATE elsewhere?'],
    explanation: 'Every statement carries its own scope: `WHERE id = ? AND tenant_id = ?`, bound from the session. A separate check is one refactor away from being skipped, and a write scoped by id alone is the classic IDOR. Concatenation is never the answer.',
    skills: ['authorization'],
  })),
  quiz({
    slug: 'quiz-cross-tenant-link',
    title: 'A label from another tenant',
    prompt: '`POST /tasks/100/labels { "labelId": 7 }` arrives from a user of tenant 10. Task 100 belongs to tenant 10; label 7 exists but belongs to tenant 20. What should happen?',
    options: [
      '404 for the label, and nothing is linked',
      'The link is created, since both ids exist',
      '403, because the label belongs to another tenant',
      'The label is copied into tenant 10, then linked',
    ],
    answer: 0,
    hints: ['For tenant 10, does label 7 exist?'],
    explanation: 'Inside tenant 10, label 7 does not exist, so the answer is the same 404 as for a missing label and no link is written. A 403 confirms the id exists elsewhere, linking it mixes two customers\' data, and copying it invents data the user never created.',
    skills: ['authorization'],
  }),
  codeEx({
    slug: 'link-label',
    tier: 'core',
    title: 'Link two rows only inside one tenant (real SQLite)',
    prompt: `Export \`labelTask(db, tenantId, taskId, labelId)\` for \`tasks(id, tenant_id, title)\`, \`labels(id, tenant_id, name)\` and \`task_labels(task_id, label_id, tenant_id)\` (primary key \`(task_id, label_id)\`). Return:

- \`'not_found'\` when the task or the label is not in \`tenantId\` (missing or another tenant's), and write nothing;
- \`'linked'\` when a new link was created, stored with the tenant id;
- \`'unchanged'\` when the link already existed.

Check both ends in the write itself: an \`INSERT OR IGNORE ... SELECT\` that joins the task and the label on their tenant. Use placeholders for every value.`,
    starter: S('labelTask(db, tenantId, taskId, labelId)'),
    solution: `export function labelTask(db, tenantId, taskId, labelId) {
  const info = db.prepare(
    'INSERT OR IGNORE INTO task_labels(task_id, label_id, tenant_id) ' +
    'SELECT t.id, l.id, t.tenant_id FROM tasks t JOIN labels l ON l.tenant_id = t.tenant_id ' +
    'WHERE t.id = ? AND l.id = ? AND t.tenant_id = ?'
  ).run(taskId, labelId, tenantId);
  if (info.changes === 1) return 'linked';
  const both = db.prepare('SELECT 1 FROM tasks t JOIN labels l ON l.tenant_id = t.tenant_id WHERE t.id = ? AND l.id = ? AND t.tenant_id = ?').get(taskId, labelId, tenantId);
  return both ? 'unchanged' : 'not_found';
}`,
    tests: [
      t('links inside the tenant, once', `${has('labelTask')} ${DB} ${LABEL_SQL} assert.equal(mod.labelTask(db, 10, 100, 1), 'linked'); assert.equal(mod.labelTask(db, 10, 100, 1), 'unchanged'); assert.equal(mod.labelTask(db, 10, 101, 2), 'linked'); assert.deepStrictEqual(links(), [[100, 1, 10], [101, 2, 10]]);`),
      t("another tenant's label or task is not found", `${has('labelTask')} ${DB} ${LABEL_SQL} assert.equal(mod.labelTask(db, 10, 100, 7), 'not_found'); assert.equal(mod.labelTask(db, 10, 200, 1), 'not_found'); assert.equal(mod.labelTask(db, 20, 100, 7), 'not_found'); assert.equal(mod.labelTask(db, 10, 100, 99), 'not_found'); assert.deepStrictEqual(links(), []);`),
      t('the tenant check is part of the write', `${has('labelTask')} ${DB} ${LABEL_SQL} const orig = db.prepare.bind(db); let fired = false; db.prepare = (sql) => { if (/^\\s*INSERT/i.test(sql) && !fired) { fired = true; orig('UPDATE labels SET tenant_id = 20 WHERE id = 2').run(); } return orig(sql); }; assert.equal(mod.labelTask(db, 10, 100, 2), 'not_found'); assert.deepStrictEqual(links(), [], 'a label that moved to another tenant before the write must not be linked');`),
      t('values are bound, not concatenated', `${has('labelTask')} ${DB} ${LABEL_SQL} const sqls = []; const orig = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return orig(sql); }; mod.labelTask(db, 10, 101, 2); mod.labelTask(db, 10, 101, 7); assert.ok(sqls.every((s) => !/\\b(10|101|7)\\b/.test(s)), 'use placeholders: ' + sqls.join(' | '));`),
    ],
    hints: [
      '`INSERT ... SELECT` inserts whatever rows the `SELECT` returns, so a `SELECT` that finds nothing inserts nothing.',
      'Join `tasks` and `labels` on `tenant_id` and filter by the task id, the label id and the caller\'s tenant; store `t.tenant_id` in the link.',
      'With zero changes, run the same check as a plain `SELECT` to tell an existing link (`unchanged`) from a foreign or missing row (`not_found`).',
    ],
    explanation: 'Putting the tenant check inside the `INSERT ... SELECT` makes "both ends are mine" and "create the link" one atomic statement: there is no gap in which either row could change tenant, and a foreign id simply finds nothing. Storing `tenant_id` on the link lets every later query of the join table filter it directly. The HTTP layer maps `not_found` to the same 404 as a missing id.',
    skills: ['authorization', 'schema-design'],
  }),
  codeEx({
    slug: 'tenant-unique-names',
    tier: 'core',
    title: 'Unique per tenant, not globally (real SQLite)',
    prompt: 'Export `createProjects(db)` that creates `projects(id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL, name TEXT NOT NULL)` so that the **database** refuses two projects of the same tenant whose names differ only in letter case (`Website` and `website`), while different tenants may use the same name.',
    starter: S('createProjects(db)'),
    solution: `export function createProjects(db) {
  db.exec(\`
    CREATE TABLE projects(id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL, name TEXT NOT NULL);
    CREATE UNIQUE INDEX projects_name_per_tenant ON projects(tenant_id, lower(name));
  \`);
}`,
    tests: [
      t('the same name in two tenants is fine', `${has('createProjects')} ${DB} mod.createProjects(db); const add = (id, tenant, name) => db.prepare('INSERT INTO projects VALUES (?, ?, ?)').run(id, tenant, name); add(1, 10, 'Website'); add(2, 20, 'Website'); add(3, 10, 'Mobile'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM projects').get().n, 3);`),
      t('a duplicate inside one tenant is refused, whatever the case', `${has('createProjects')} ${DB} mod.createProjects(db); const add = (id, tenant, name) => db.prepare('INSERT INTO projects VALUES (?, ?, ?)').run(id, tenant, name); add(1, 10, 'Website'); assert.throws(() => add(2, 10, 'Website'), /UNIQUE/i); assert.throws(() => add(3, 10, 'WEBSITE'), /UNIQUE/i); add(4, 20, 'website');`),
      t('renames are checked too', `${has('createProjects')} ${DB} mod.createProjects(db); const add = (id, tenant, name) => db.prepare('INSERT INTO projects VALUES (?, ?, ?)').run(id, tenant, name); add(1, 10, 'Website'); add(2, 10, 'Mobile'); assert.throws(() => db.prepare("UPDATE projects SET name = 'website' WHERE id = 2").run(), /UNIQUE/i); assert.equal(db.prepare('SELECT name FROM projects WHERE id = 2').get().name, 'Mobile');`),
    ],
    hints: ['A unique index can cover an expression: `lower(name)`.', 'Put `tenant_id` first in the index, so uniqueness is checked inside each tenant.'],
    explanation: 'An expression index on `(tenant_id, lower(name))` encodes the real rule, unique inside a tenant and ignoring case, where every write path has to obey it. A global `UNIQUE(name)` would block a second customer\'s "Website" and, through the error, reveal that another tenant has one.',
    skills: ['schema-design'],
  }),
  reviewEx({
    slug: 'review-tenant-report',
    tier: 'core',
    title: 'Review: the overdue report',
    prompt: 'This PR adds the dashboard card "Overdue tasks by project". Every table has `tenant_id`; `cache` is shared by all requests on the server. Flag each problem and tag it.',
    code: code`
      // reports/overdue.js: the "overdue by project" dashboard card.
      export function overdueReport(db, cache, tenantId, today) {
        const key = 'overdue:' + today;
        if (cache.has(key)) return cache.get(key);
        const rows = db.prepare(
          'SELECT p.id, p.name, COUNT(*) AS overdue FROM tasks t JOIN projects p ON p.id = t.project_id ' +
          'WHERE t.done = 0 AND t.due_date < ? ' +
          'GROUP BY p.name ORDER BY overdue DESC, p.id'
        ).all(today);
        cache.set(key, rows);
        return rows;
      }
    `,
    issues: [
      { match: "const key = 'overdue:' + today;", category: 'security', note: 'The cache key has no tenant, so the first tenant to load the dashboard fills the cache for everyone. Put the tenant in the key: `\'overdue:\' + tenantId + \':\' + today`.' },
      { match: "'WHERE t.done = 0 AND t.due_date < ? ' +", category: 'security', note: 'The report has no tenant filter at all (`tenantId` is never used), so it counts every customer\'s tasks. Add `t.tenant_id = ?` and bind `tenantId`.' },
      { match: "'GROUP BY p.name ORDER BY overdue DESC, p.id'", category: 'bug', note: 'Grouping by name merges different projects that share a name (two tenants\' "Website" today, two renamed projects tomorrow). Group by `p.id, p.name`.' },
    ],
    explanation: 'Reports are where tenant filters go missing: they join several tables, run outside the usual repository methods, and are often cached. The fix moves the query into the tenant-bound repository, so the filter and the cache key cannot be forgotten.',
    skills: ['authorization', 'code-reading'],
  }),
  quiz({
    slug: 'quiz-row-level-security',
    title: 'What row-level security adds',
    prompt: 'The app already scopes every query in its repository. What does enabling PostgreSQL row-level security with a `tenant_id = current_setting(\'app.tenant_id\')` policy add?',
    options: [
      'A forgotten WHERE fails closed: no rows instead of all tenants\' rows',
      'The tenant_id columns can be dropped, since the policy knows the tenant',
      'Each tenant\'s rows are encrypted with that tenant\'s own key',
      'Queries run faster, because each policy works like an index',
    ],
    answer: 0,
    hints: ['RLS is a second guard behind the application\'s own filter.'],
    explanation: 'The policy filters every query by the tenant the app set for the transaction, so a missing filter in a report fails closed. It needs the `tenant_id` column, does not encrypt anything, and adds a predicate rather than speed. The app still scopes its queries, and its database role must not bypass RLS.',
    skills: ['authorization', 'architecture'],
  }),
  writtenEx({
    slug: 'explain-multi-tenancy',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: tenants across relationships',
    prompt: 'In 2–3 sentences, explain how tenant isolation extends beyond the repository: to links between rows, to unique names, and to reports and caches.',
    solution: 'Every table, join tables included, carries tenant_id, and a link is written only when both ends are in the caller\'s tenant, checked inside the INSERT. Names are unique per tenant, not globally. Reports, exports and cache keys filter by tenant too, because they bypass the repository, and Postgres RLS can back this up.',
    rubric: [
      { id: 'links', label: 'tenant_id on join tables; a link only when both ends are in the tenant, checked in the write.' },
      { id: 'unique', label: 'Uniqueness per tenant (an index on tenant_id plus the name), never global.' },
      { id: 'reports-why', label: 'Why reports and caches: they bypass the repository, so that is where filters go missing (RLS as a backstop).' },
    ],
    hints: ['Links, names, and the reads that skip the repository.'],
    explanation: 'The repository makes ordinary endpoints safe; relationships, constraints and side reads are where multi-tenant leaks still happen.',
    skills: ['authorization', 'architecture'],
  }),
]);

export default multiTenancy;
