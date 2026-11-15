import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref, DB, USABLE, schema, S } from './_cc.mjs';

const M = 'saas-project-tracker';

const TRACK_SQL =
  "CREATE TABLE workspaces(id TEXT PRIMARY KEY, name TEXT NOT NULL, plan TEXT NOT NULL DEFAULT 'free' CHECK(plan IN ('free','pro','enterprise'))); " +
  'CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE); ' +
  "CREATE TABLE memberships(workspace_id TEXT NOT NULL REFERENCES workspaces(id), user_id TEXT NOT NULL REFERENCES users(id), role TEXT NOT NULL CHECK(role IN ('owner','admin','member','viewer')), PRIMARY KEY(workspace_id, user_id)); " +
  'CREATE TABLE projects(workspace_id TEXT NOT NULL REFERENCES workspaces(id), id TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY(workspace_id, id)); ' +
  "CREATE TABLE tasks(id INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id TEXT NOT NULL, project_id TEXT NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo','doing','done')), assignee TEXT REFERENCES users(id), created_by TEXT NOT NULL REFERENCES users(id), FOREIGN KEY(workspace_id, project_id) REFERENCES projects(workspace_id, id)); " +
  'CREATE INDEX tasks_ws_status ON tasks(workspace_id, status);';
const L2_SQL =
  ' CREATE TABLE activity(id INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id TEXT NOT NULL REFERENCES workspaces(id), actor_id TEXT NOT NULL, verb TEXT NOT NULL, entity TEXT NOT NULL, entity_id TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL); ' +
  'CREATE INDEX activity_ws ON activity(workspace_id, id); ' +
  "CREATE TABLE invites(id INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id TEXT NOT NULL REFERENCES workspaces(id), email TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','member','viewer')), token_hash TEXT NOT NULL UNIQUE, invited_by TEXT NOT NULL, expires_at INTEGER NOT NULL, accepted_at INTEGER);";
const FULL_SQL = TRACK_SQL + L2_SQL;

const TRACK_DOC = code`
  \`\`\`sql
  CREATE TABLE workspaces(id TEXT PRIMARY KEY, name TEXT NOT NULL,
    plan TEXT NOT NULL DEFAULT 'free' CHECK(plan IN ('free','pro','enterprise')));
  CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE);
  CREATE TABLE memberships(workspace_id TEXT NOT NULL REFERENCES workspaces(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    role TEXT NOT NULL CHECK(role IN ('owner','admin','member','viewer')),
    PRIMARY KEY(workspace_id, user_id));
  CREATE TABLE projects(workspace_id TEXT NOT NULL REFERENCES workspaces(id),
    id TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY(workspace_id, id));
  CREATE TABLE tasks(id INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id TEXT NOT NULL, project_id TEXT NOT NULL, title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo','doing','done')),
    assignee TEXT REFERENCES users(id), created_by TEXT NOT NULL REFERENCES users(id),
    FOREIGN KEY(workspace_id, project_id) REFERENCES projects(workspace_id, id));
  CREATE INDEX tasks_ws_status ON tasks(workspace_id, status);
  \`\`\`
`;
const L2_DOC = code`
  \`\`\`sql
  CREATE TABLE activity(id INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id), actor_id TEXT NOT NULL,
    verb TEXT NOT NULL, entity TEXT NOT NULL, entity_id TEXT NOT NULL,
    data TEXT NOT NULL, at INTEGER NOT NULL);                 -- data is JSON
  CREATE INDEX activity_ws ON activity(workspace_id, id);
  CREATE TABLE invites(id INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id), email TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin','member','viewer')),
    token_hash TEXT NOT NULL UNIQUE, invited_by TEXT NOT NULL,
    expires_at INTEGER NOT NULL, accepted_at INTEGER);        -- NULL = not used yet
  \`\`\`
`;

const ROLES_DOC = code`
  | role | allowed actions |
  |---|---|
  | viewer | \`read\` |
  | member | viewer + \`task:create\`, \`task:update\` |
  | admin | member + \`task:delete\`, \`project:create\`, \`member:invite\`, \`member:remove\` |
  | owner | admin + \`billing:manage\` |
`;
const LIMITS_DOC = code`
  | plan | members | projects |
  |---|---|---|
  | free | 3 | 2 |
  | pro | 25 | 50 |
  | enterprise | unlimited (\`null\`) | unlimited (\`null\`) |
`;

const SEED =
  "db.exec(\"INSERT INTO workspaces VALUES ('acme', 'Acme', 'free'), ('globex', 'Globex', 'pro'); " +
  "INSERT INTO users VALUES ('ana', 'ana@x.io'), ('ben', 'ben@x.io'), ('cat', 'cat@x.io'), ('dan', 'dan@x.io'), ('eve', 'eve@x.io'), ('fay', 'fay@x.io'); " +
  "INSERT INTO memberships VALUES ('acme', 'ana', 'owner'), ('acme', 'ben', 'admin'), ('acme', 'cat', 'member'), ('acme', 'dan', 'viewer'), ('globex', 'eve', 'owner'), ('globex', 'cat', 'member'); " +
  "INSERT INTO projects VALUES ('acme', 'web', 'Website'), ('acme', 'api', 'API'), ('globex', 'web', 'Globex web'); " +
  "INSERT INTO tasks(workspace_id, project_id, title, status, assignee, created_by) VALUES ('acme', 'web', 'Login page', 'todo', 'cat', 'ana'), ('acme', 'api', 'Rate limits', 'doing', NULL, 'ben'), ('globex', 'web', 'Globex secret', 'todo', 'eve', 'eve')\");";
const TR = `${DB} ${schema(TRACK_SQL)} ${SEED}`;
const FULL = `${DB} ${schema(FULL_SQL)} ${SEED}`;
const SEED_DOC =
  'The tests create this schema and seed workspaces `acme` (plan free) and `globex` (plan pro); users `ana`..`fay` with emails like `ana@x.io`; acme members ana (owner), ben (admin), cat (member), dan (viewer); globex members eve (owner) and cat (member); projects acme/web, acme/api, globex/web; tasks 1 (acme, "Login page", todo, assignee cat, created by ana), 2 (acme, "Rate limits", doing, no assignee, created by ben) and 3 (globex, "Globex secret").';

const ROLE_FN = code`
  const ROLE_ACTIONS = {
    viewer: ['read'],
    member: ['read', 'task:create', 'task:update'],
    admin: ['read', 'task:create', 'task:update', 'task:delete', 'project:create', 'member:invite', 'member:remove'],
    owner: ['read', 'task:create', 'task:update', 'task:delete', 'project:create', 'member:invite', 'member:remove', 'billing:manage'],
  };
  const can = (role, action) => Object.hasOwn(ROLE_ACTIONS, role) && ROLE_ACTIONS[role].includes(action);
`;
const LIMITS_FN = code`
  const PLAN_LIMITS = {
    free: { members: 3, projects: 2 },
    pro: { members: 25, projects: 50 },
    enterprise: { members: null, projects: null },
  };
`;

// ---------- Lesson 1 ----------

const tenancy = lesson(
  'tenant-schema-roles',
  'Tenant-scoped schema and workspace roles',
  `
## What you already know

- **Web Security & Auth Fundamentals**: *Roles and Permissions* ("can", "allowedActions") and *Ownership and Guard Middleware* ("findOwned", "canModify", "Challenge: ownership-scoped update").
- **Full-Stack CRUD Patterns**: *The Repository Pattern* ("Read-only repository (isolation!)", "Full CRUD repository"). Here the repository is also the tenant boundary.
- **SQL & Data Modeling** and **Advanced SQL**: composite keys, foreign keys, \`LEFT JOIN\` with \`GROUP BY\`.
- **API Design & Data Contracts**: "Per-tenant token buckets at the gateway". Tenants also need fairness, not just isolation.

## The system

A project tracker sold as SaaS: companies sign up as **workspaces**, invite teammates, create projects and tasks.

**Functional:** workspaces, members with roles, projects, tasks, an activity feed, invites, plan limits.
**Non-functional:** **tenant isolation** above all: one customer must never see another's data. Then fairness (one huge tenant must not slow everyone down) and auditability.

### Shared schema, tenant column

Every tenant-owned row carries \`workspace_id\`, and every query filters on it. Two techniques make leaks hard:

1. **Composite keys.** \`projects\` is keyed by \`(workspace_id, id)\` and tasks reference \`(workspace_id, project_id)\`, so the database itself refuses a task in acme pointing at a globex project.
2. **A scoped repository.** Handlers never write raw SQL; they get a repository already bound to the authenticated workspace, and every method adds \`WHERE workspace_id = ?\`.

### Estimate

5,000 workspaces averaging 2,000 tasks is 10 million task rows. If one enterprise tenant holds 40% of them, an index that does not lead with \`workspace_id\` makes every small tenant's queries pay for the big one. Indexes start with the tenant column: \`(workspace_id, status)\`.

> These exercises run **real SQLite** (\`node:sqlite\`, in memory). The schema:

${TRACK_DOC}

### Worked example: a repository bound to a tenant

\`\`\`js
function createTaskRepo(db, workspaceId) {
  return {
    get(id) {
      return db.prepare('SELECT id, title FROM tasks WHERE workspace_id = ? AND id = ?')
        .get(workspaceId, id) ?? null;
    },
  };
}
const acme = createTaskRepo(db, 'acme');
acme.get(3);   // null: task 3 belongs to globex
\`\`\`

Line by line: the workspace id is captured once, from the authenticated session, in a closure (the factory pattern from Functions Deep Dive). The caller can choose a task id but never a tenant. Asking for another tenant's task returns \`null\`, exactly like a task that does not exist, so the API responds 404 and leaks nothing about other tenants.

### Common mistakes

- \`WHERE id = ?\` without the tenant column: guessable ids become a data leak (an IDOR).
- Taking the workspace id from the request body or query string instead of the session.
- Returning 403 for another tenant's resource, which confirms that it exists.
- Indexes on \`(status)\` alone in a shared schema.
`,
  [
    quiz({
      slug: 'quiz-composite-fk',
      prompt: 'Why does `tasks` reference projects with `FOREIGN KEY(workspace_id, project_id) REFERENCES projects(workspace_id, id)` instead of just the project id?',
      options: [
        'So the database rejects a task whose project belongs to a different workspace',
        'Composite keys make inserts faster',
        'SQLite cannot reference a single column',
        'It lets two workspaces share one project row, so a task can belong to both of them',
      ],
      answer: 0,
      hints: ['What would stop a buggy handler from attaching acme\'s task to a globex project?'],
      skills: ['schema-design', 'authorization'],
      explanation:
        'With a single-column reference, nothing ties the task\'s tenant to the project\'s tenant, and one bug creates a cross-tenant link that later leaks data in joins. The composite key makes that state unrepresentable: defense in depth below the application code.',
    }),
    quiz({
      slug: 'quiz-tenant-index',
      prompt: 'A shared-schema tracker has 10 million tasks; one tenant owns 4 million. The hot query is "open tasks for this workspace". Which index fits best?',
      options: ['(workspace_id, status)', '(status)', '(status, workspace_id) with status first because it is more selective', 'No index; scan and filter in JavaScript'],
      answer: 0,
      hints: ['Every query filters on the tenant first.'],
      skills: ['partitioning', 'schema-design'],
      explanation:
        'Leading with workspace_id narrows the search to one tenant\'s rows, so a small tenant never wades through the giant one\'s 4 million rows. An index on status alone mixes every tenant together, which is how one noisy neighbor makes everyone slow. Tenant-first keys are also what you would later shard by.',
    }),
    quiz({
      slug: 'quiz-scope-where',
      prompt: 'Where should tenant scoping be enforced so that a forgotten filter is caught by tests rather than by a customer?',
      options: [
        'In a repository bound to the signed-in workspace, so every query carries the tenant and tests can probe other ids',
        'In each route handler, by remembering to add WHERE workspace_id = ? to every single query, with code review as the backstop',
        'In the frontend, by hiding other tenants\' ids',
        'In a nightly job that deletes leaked rows',
      ],
      answer: 0,
      hints: ['How many places would you have to remember the filter in the other options?'],
      skills: ['authorization'],
      explanation:
        'Centralizing the filter in one repository means one place to get right and one place to test. A test that asks the acme repository for a globex id catches the leak. Per-handler discipline fails the first time someone writes a new endpoint in a hurry; the frontend cannot enforce anything.',
    }),
    outputEx({
      slug: 'output-cross-tenant-fk',
      prompt: 'This snippet runs real SQLite in memory. Predict exactly what it prints.',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('PRAGMA foreign_keys = ON');
        db.exec('CREATE TABLE projects(workspace_id TEXT, id TEXT, PRIMARY KEY(workspace_id, id))');
        db.exec('CREATE TABLE tasks(id INTEGER PRIMARY KEY, workspace_id TEXT, project_id TEXT, FOREIGN KEY(workspace_id, project_id) REFERENCES projects(workspace_id, id))');
        db.exec("INSERT INTO projects VALUES ('acme', 'web'), ('globex', 'api')");
        const ins = db.prepare('INSERT INTO tasks(workspace_id, project_id) VALUES (?, ?)');
        for (const [ws, p] of [['acme', 'web'], ['acme', 'api'], ['globex', 'api']]) {
          try {
            ins.run(ws, p);
            console.log(ws, p, 'ok');
          } catch (err) {
            console.log(ws, p, err.message);
          }
        }
      `,
      difficulty: 2,
      hints: ['There is no (acme, api) project.'],
      skills: ['schema-design'],
      explanation:
        'acme/web and globex/api exist, so those inserts succeed. acme/api does not exist as a pair, even though a project named api exists in globex, so the composite foreign key rejects it. The database enforces tenant consistency even if application code is wrong.',
    }),
    codeEx({
      slug: 'tracker-schema',
      title: 'Create the tenant-scoped schema',
      prompt:
        'Export `createTrackerSchema(db)` that creates the schema exactly as documented (foreign keys are already on):\n\n' +
        TRACK_DOC +
        '\n\nThe tests check behavior, including that a task cannot reference another workspace\'s project and that the index exists.',
      starter: S('createTrackerSchema(db)'),
      solution: code`
        export function createTrackerSchema(db) {
          db.exec(
            "CREATE TABLE workspaces(id TEXT PRIMARY KEY, name TEXT NOT NULL, plan TEXT NOT NULL DEFAULT 'free' CHECK(plan IN ('free','pro','enterprise'))); " +
              'CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE); ' +
              'CREATE TABLE memberships(workspace_id TEXT NOT NULL REFERENCES workspaces(id), user_id TEXT NOT NULL REFERENCES users(id), ' +
              "role TEXT NOT NULL CHECK(role IN ('owner','admin','member','viewer')), PRIMARY KEY(workspace_id, user_id)); " +
              'CREATE TABLE projects(workspace_id TEXT NOT NULL REFERENCES workspaces(id), id TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY(workspace_id, id)); ' +
              'CREATE TABLE tasks(id INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id TEXT NOT NULL, project_id TEXT NOT NULL, title TEXT NOT NULL, ' +
              "status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo','doing','done')), assignee TEXT REFERENCES users(id), " +
              'created_by TEXT NOT NULL REFERENCES users(id), FOREIGN KEY(workspace_id, project_id) REFERENCES projects(workspace_id, id)); ' +
              'CREATE INDEX tasks_ws_status ON tasks(workspace_id, status);',
          );
        }
      `,
      tests: [
        t('accepts the seed data', `${DB} assert.equal(typeof mod.createTrackerSchema, 'function', 'export createTrackerSchema'); mod.createTrackerSchema(db); ${SEED} assert.equal(count('tasks'), 3); assert.equal(db.prepare("SELECT plan FROM workspaces WHERE id = 'acme'").get().plan, 'free'); db.exec("INSERT INTO workspaces(id, name) VALUES ('w3', 'W3')"); assert.equal(db.prepare("SELECT plan FROM workspaces WHERE id = 'w3'").get().plan, 'free'); assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = 'tasks_ws_status'").get(), 'index tasks_ws_status');`),
        t('rejects cross-tenant and invalid rows', `${DB} mod.createTrackerSchema(db); ${SEED} const task = db.prepare('INSERT INTO tasks(workspace_id, project_id, title, created_by) VALUES (?, ?, ?, ?)'); assert.throws(() => task.run('globex', 'api', 'x', 'eve'), /FOREIGN KEY/); assert.throws(() => task.run('acme', 'nope', 'x', 'ana'), /FOREIGN KEY/); assert.throws(() => db.exec("INSERT INTO memberships VALUES ('acme', 'eve', 'superuser')"), /CHECK/); assert.throws(() => db.exec("INSERT INTO memberships VALUES ('acme', 'ana', 'admin')"), /UNIQUE|PRIMARY/); assert.throws(() => db.exec("INSERT INTO users VALUES ('zed', 'ana@x.io')"), /UNIQUE/); assert.throws(() => db.exec("INSERT INTO projects VALUES ('acme', 'web', 'dup')"), /UNIQUE|PRIMARY/); db.exec("INSERT INTO projects VALUES ('globex', 'api', 'ok in another tenant')"); assert.throws(() => db.exec("UPDATE tasks SET status = 'blocked' WHERE id = 1"), /CHECK/); assert.throws(() => db.exec("INSERT INTO workspaces VALUES ('w9', 'W', 'gold')"), /CHECK/);`),
        t("defaults, NOT NULL creators, user foreign keys and the index columns", `${DB} mod.createTrackerSchema(db); db.exec("INSERT INTO workspaces(id, name) VALUES ('w', 'W'); INSERT INTO users VALUES ('u', 'u@x.io'); INSERT INTO projects VALUES ('w', 'p', 'P')"); db.exec("INSERT INTO tasks(workspace_id, project_id, title, created_by) VALUES ('w', 'p', 'T', 'u')"); assert.deepStrictEqual(plain(db.prepare('SELECT id, status, assignee FROM tasks').get()), { id: 1, status: 'todo', assignee: null }); assert.throws(() => db.exec("INSERT INTO tasks(workspace_id, project_id, title) VALUES ('w', 'p', 'no creator')"), /NOT NULL/); assert.throws(() => db.exec("INSERT INTO tasks(workspace_id, project_id, title, assignee, created_by) VALUES ('w', 'p', 'x', 'ghost', 'u')"), /FOREIGN KEY/); assert.throws(() => db.exec("INSERT INTO memberships VALUES ('w', 'ghost', 'member')"), /FOREIGN KEY/); assert.throws(() => db.exec("INSERT INTO users(id) VALUES ('v')"), /NOT NULL/); assert.deepStrictEqual(db.prepare("SELECT name FROM pragma_index_info('tasks_ws_status') ORDER BY seqno").all().map((r) => r.name), ['workspace_id', 'status']);`),
      ],
      hints: ['projects has a composite PRIMARY KEY(workspace_id, id).', 'The tasks foreign key lists two columns on both sides.'],
      skills: ['schema-design'],
      explanation:
        'Project ids only need to be unique within a workspace (both tenants can have "web"), and the composite foreign key ties each task to a project in its own workspace. The constraints catch the bugs a repository might miss, such as a migration script that forgets the tenant.',
    }),
    fnEx({
      slug: 'workspace-can',
      title: 'Workspace role matrix',
      prompt: 'Restating `can` from Web Security & Auth Fundamentals for workspace roles. Export `can(role, action)` returning `true` only when the role allows the action (unknown roles or actions are `false`):\n\n' + ROLES_DOC,
      fn: 'can',
      cases: [
        { args: ['viewer', 'read'], expect: true },
        { args: ['viewer', 'task:create'], expect: false },
        { args: ['member', 'task:update'], expect: true },
        { args: ['member', 'task:delete'], expect: false },
        { args: ['admin', 'member:invite'], expect: true },
        { args: ['admin', 'billing:manage'], expect: false },
        { args: ['owner', 'billing:manage'], expect: true },
        { args: ['owner', 'read'], expect: true },
        { args: ['guest', 'read'], expect: false },
        { args: ['admin', 'drop:tables'], expect: false },
        { args: ['constructor', 'read'], expect: false },
      ],
      starter: S('can(role, action)'),
      solution: code`
        const ROLE_ACTIONS = {
          viewer: ['read'],
          member: ['read', 'task:create', 'task:update'],
          admin: ['read', 'task:create', 'task:update', 'task:delete', 'project:create', 'member:invite', 'member:remove'],
          owner: ['read', 'task:create', 'task:update', 'task:delete', 'project:create', 'member:invite', 'member:remove', 'billing:manage'],
        };
        export function can(role, action) {
          return Object.hasOwn(ROLE_ACTIONS, role) && ROLE_ACTIONS[role].includes(action);
        }
      `,
      hints: ['A table from role to allowed actions.', 'Object.hasOwn guards against "constructor" and other inherited keys.'],
      skills: ['authorization'],
      explanation:
        'Default-deny is the rule: anything not listed is refused, including roles that do not exist. Keeping the matrix as data makes it easy to review in a PR and to show in the product\'s "roles" settings page.',
    }),
    fnEx({
      slug: 'can-edit-task',
      title: 'Ownership on top of roles',
      prompt: code`
        Roles are not the whole story: a **member** may update a task only if they are its assignee or its creator. Export \`canEditTask(user, task)\` where \`user\` is \`{ id, role }\` and \`task\` is \`{ assignee, createdBy }\`:
        - \`owner\` and \`admin\`: always \`true\`;
        - \`member\`: \`true\` if \`task.assignee === user.id\` or \`task.createdBy === user.id\`;
        - anyone else (viewer, unknown): \`false\`.
      `,
      fn: 'canEditTask',
      cases: [
        { args: [{ id: 'ana', role: 'owner' }, { assignee: 'cat', createdBy: 'ben' }], expect: true },
        { args: [{ id: 'ben', role: 'admin' }, { assignee: null, createdBy: 'ana' }], expect: true },
        { args: [{ id: 'cat', role: 'member' }, { assignee: 'cat', createdBy: 'ana' }], expect: true },
        { args: [{ id: 'cat', role: 'member' }, { assignee: null, createdBy: 'cat' }], expect: true },
        { args: [{ id: 'cat', role: 'member' }, { assignee: 'ben', createdBy: 'ana' }], expect: false },
        { args: [{ id: 'dan', role: 'viewer' }, { assignee: 'dan', createdBy: 'dan' }], expect: false },
        { args: [{ id: 'x', role: 'member' }, { assignee: null, createdBy: 'y' }], expect: false },
      ],
      starter: S('canEditTask(user, task)'),
      solution: code`
        export function canEditTask(user, task) {
          if (user.role === 'owner' || user.role === 'admin') return true;
          if (user.role === 'member') return task.assignee === user.id || task.createdBy === user.id;
          return false;
        }
      `,
      hints: ['Check the privileged roles first.', 'A viewer assigned to a task still cannot edit it.'],
      skills: ['authorization'],
      explanation:
        'This is "canModify" from Web Security & Auth applied per workspace: role decides the ceiling, ownership decides within it. The null-assignee case shows why strict equality matters: an unassigned task must not match a user whose id is somehow null.',
    }),
    codeEx({
      slug: 'authorize-member',
      title: 'Authorize from the membership table',
      prompt:
        SEED_DOC +
        '\n\nRoles (restated):\n\n' +
        ROLES_DOC +
        "\n\nExport `authorize(db, { workspaceId, userId, action })`: look up the user's role in that workspace; throw `Error('not a member')` if there is none and `Error('forbidden')` if the role does not allow the action. Return the role.",
      starter: S('authorize(db, { workspaceId, userId, action })'),
      solution:
        ROLE_FN +
        '\n' +
        code`
          export function authorize(db, { workspaceId, userId, action }) {
            const row = db.prepare('SELECT role FROM memberships WHERE workspace_id = ? AND user_id = ?').get(workspaceId, userId);
            if (!row) throw new Error('not a member');
            if (!can(row.role, action)) throw new Error('forbidden');
            return row.role;
          }
        `,
      tests: [
        t('roles per workspace', `${TR} assert.equal(typeof mod.authorize, 'function', 'export authorize'); assert.equal(mod.authorize(db, { workspaceId: 'acme', userId: 'ana', action: 'billing:manage' }), 'owner'); assert.equal(mod.authorize(db, { workspaceId: 'acme', userId: 'cat', action: 'task:create' }), 'member'); assert.equal(mod.authorize(db, { workspaceId: 'globex', userId: 'cat', action: 'read' }), 'member'); assert.throws(() => mod.authorize(db, { workspaceId: 'acme', userId: 'dan', action: 'task:create' }), /forbidden/); assert.throws(() => mod.authorize(db, { workspaceId: 'acme', userId: 'ben', action: 'billing:manage' }), /forbidden/); assert.throws(() => mod.authorize(db, { workspaceId: 'globex', userId: 'ana', action: 'read' }), /not a member/); assert.throws(() => mod.authorize(db, { workspaceId: 'acme', userId: 'eve', action: 'read' }), /not a member/);`),
        t("each role allows exactly its actions", `${TR} const allowed = (u, a) => { try { mod.authorize(db, { workspaceId: 'acme', userId: u, action: a }); return true; } catch (e) { if (!/forbidden/.test(e.message)) throw e; return false; } }; const actions = ['read', 'task:create', 'task:update', 'task:delete', 'project:create', 'member:invite', 'member:remove', 'billing:manage']; assert.deepStrictEqual(['dan', 'cat', 'ben', 'ana'].map((u) => actions.filter((a) => allowed(u, a))), [['read'], ['read', 'task:create', 'task:update'], actions.slice(0, 7), actions]);`),
        t("a role change in the table takes effect, and unknown actions are forbidden", `${TR} db.exec("UPDATE memberships SET role = 'admin' WHERE workspace_id = 'acme' AND user_id = 'dan'"); assert.equal(mod.authorize(db, { workspaceId: 'acme', userId: 'dan', action: 'task:delete' }), 'admin'); assert.throws(() => mod.authorize(db, { workspaceId: 'acme', userId: 'ana', action: 'delete:everything' }), /forbidden/); assert.throws(() => mod.authorize(db, { workspaceId: 'acme', userId: 'fay', action: 'read' }), /not a member/); assert.throws(() => mod.authorize(db, { workspaceId: 'nowhere', userId: 'ana', action: 'read' }), /not a member/);`),
      ],
      hints: ['One query on memberships by (workspace_id, user_id).', 'Reuse the role matrix from the previous exercise.'],
      skills: ['authorization'],
      explanation:
        'Roles live per workspace: cat is a member of both acme and globex, and ana is an owner in acme but a stranger in globex. Authorization therefore always needs the workspace from the session plus the user, never a global "role" field on the user.',
    }),
    codeEx({
      slug: 'task-repo',
      title: 'A repository bound to one tenant',
      prompt:
        SEED_DOC +
        '\n\nExport `createTaskRepo(db, workspaceId)` returning an object whose every query is scoped to `workspaceId`:\n' +
        "- `list({ status } = {})`: `[{ id, title, status, assignee }]` ordered by id, optionally filtered by status;\n" +
        '- `get(id)`: that object or `null`;\n' +
        '- `create({ projectId, title, assignee = null, createdBy })`: insert and return the new id as a number (the composite foreign key rejects another tenant\'s project);\n' +
        '- `update(id, patch)`: apply only the `title`, `status` and `assignee` keys present in `patch` (ignore anything else, such as `workspace_id`); return `true` if a row changed;\n' +
        '- `remove(id)`: return `true` if a row was deleted.\n' +
        'Another tenant\'s task must behave exactly like a missing one.',
      starter: S('createTaskRepo(db, workspaceId)'),
      solution: code`
        const EDITABLE = ['title', 'status', 'assignee'];
        export function createTaskRepo(db, workspaceId) {
          const shape = (r) => ({ id: r.id, title: r.title, status: r.status, assignee: r.assignee });
          return {
            list({ status } = {}) {
              const rows =
                status === undefined
                  ? db.prepare('SELECT id, title, status, assignee FROM tasks WHERE workspace_id = ? ORDER BY id').all(workspaceId)
                  : db.prepare('SELECT id, title, status, assignee FROM tasks WHERE workspace_id = ? AND status = ? ORDER BY id').all(workspaceId, status);
              return rows.map(shape);
            },
            get(id) {
              const r = db.prepare('SELECT id, title, status, assignee FROM tasks WHERE workspace_id = ? AND id = ?').get(workspaceId, id);
              return r ? shape(r) : null;
            },
            create({ projectId, title, assignee = null, createdBy }) {
              const r = db
                .prepare('INSERT INTO tasks(workspace_id, project_id, title, assignee, created_by) VALUES (?, ?, ?, ?, ?)')
                .run(workspaceId, projectId, title, assignee, createdBy);
              return Number(r.lastInsertRowid);
            },
            update(id, patch) {
              const keys = EDITABLE.filter((k) => Object.hasOwn(patch, k));
              if (keys.length === 0) return false;
              const sql = 'UPDATE tasks SET ' + keys.map((k) => k + ' = ?').join(', ') + ' WHERE workspace_id = ? AND id = ?';
              return db.prepare(sql).run(...keys.map((k) => patch[k]), workspaceId, id).changes === 1;
            },
            remove(id) {
              return db.prepare('DELETE FROM tasks WHERE workspace_id = ? AND id = ?').run(workspaceId, id).changes === 1;
            },
          };
        }
      `,
      tests: [
        t('scoped reads', `${TR} assert.equal(typeof mod.createTaskRepo, 'function', 'export createTaskRepo'); const acme = mod.createTaskRepo(db, 'acme'); assert.deepStrictEqual(plain(acme.list()), [{ id: 1, title: 'Login page', status: 'todo', assignee: 'cat' }, { id: 2, title: 'Rate limits', status: 'doing', assignee: null }]); assert.deepStrictEqual(plain(acme.list({ status: 'doing' })), [{ id: 2, title: 'Rate limits', status: 'doing', assignee: null }]); assert.equal(acme.get(3), null, 'globex task is invisible'); assert.equal(mod.createTaskRepo(db, 'globex').get(3).title, 'Globex secret'); assert.deepStrictEqual(plain(mod.createTaskRepo(db, 'nobody').list()), []);`),
        t('scoped writes', `${TR} const acme = mod.createTaskRepo(db, 'acme'); const id = acme.create({ projectId: 'api', title: 'Docs', createdBy: 'ben' }); assert.equal(typeof id, 'number'); assert.deepStrictEqual(plain(acme.get(id)), { id, title: 'Docs', status: 'todo', assignee: null }); assert.throws(() => acme.create({ projectId: 'nope', title: 'x', createdBy: 'ana' }), /FOREIGN KEY/); assert.equal(acme.update(3, { title: 'pwned' }), false); assert.equal(acme.remove(3), false); assert.equal(db.prepare('SELECT title FROM tasks WHERE id = 3').get().title, 'Globex secret'); assert.equal(acme.update(1, { status: 'done', workspace_id: 'globex', created_by: 'dan' }), true); assert.deepStrictEqual(plain(db.prepare('SELECT workspace_id, status, created_by FROM tasks WHERE id = 1').get()), { workspace_id: 'acme', status: 'done', created_by: 'ana' }); assert.equal(acme.update(1, {}), false); assert.equal(acme.remove(1), true); assert.equal(acme.get(1), null);`),
        t("status filters per tenant, clearing an assignee, and another tenant's project", `${TR} const g = mod.createTaskRepo(db, 'globex'); const id = g.create({ projectId: 'web', title: 'G2', assignee: 'cat', createdBy: 'eve' }); assert.deepStrictEqual(plain(g.list({ status: 'todo' })).map((t) => t.id), [3, id]); assert.deepStrictEqual(plain(g.list({ status: 'doing' })), []); assert.equal(g.update(id, { assignee: null, status: 'doing' }), true); assert.deepStrictEqual(plain(g.get(id)), { id, title: 'G2', status: 'doing', assignee: null }); assert.throws(() => g.create({ projectId: 'api', title: 'x', createdBy: 'eve' }), /FOREIGN KEY/, 'api belongs to acme'); assert.equal(g.get(1), null); assert.equal(g.remove(2), false); assert.equal(count('tasks'), 4);`),
      ],
      hints: ['Capture workspaceId in the closure and add it to every WHERE clause.', 'Build the SET clause from an allowlist of column names, never from patch keys directly.'],
      skills: ['authorization', 'injection-defense'],
      explanation:
        'The repository is the tenant boundary: no method accepts a workspace id, so no handler can query the wrong tenant. The update allowlist closes two holes at once: mass assignment (moving a task to another workspace via workspace_id) and SQL injection through column names built from user-controlled keys.',
    }),
    codeEx({
      slug: 'change-role',
      title: 'Change a role without losing the last owner',
      prompt:
        SEED_DOC +
        '\n\nExport `changeRole(db, { workspaceId, actorId, targetId, role })`, in one transaction:\n' +
        "- the actor must be an `owner` or `admin` of the workspace, else `Error('forbidden')` (also for non-members);\n" +
        "- the target must be a member, else `Error('not a member')`;\n" +
        "- only an owner may grant the `owner` role or change an existing owner's role, else `Error('forbidden')`;\n" +
        "- demoting the **last** owner throws `Error('last owner')`;\n" +
        '- update the role and return `{ from, to }`.',
      starter: S('changeRole(db, { workspaceId, actorId, targetId, role })'),
      solution: code`
        export function changeRole(db, { workspaceId, actorId, targetId, role }) {
          const roleOf = (u) => db.prepare('SELECT role FROM memberships WHERE workspace_id = ? AND user_id = ?').get(workspaceId, u)?.role;
          db.exec('BEGIN');
          try {
            const actor = roleOf(actorId);
            if (actor !== 'owner' && actor !== 'admin') throw new Error('forbidden');
            const from = roleOf(targetId);
            if (!from) throw new Error('not a member');
            if ((role === 'owner' || from === 'owner') && actor !== 'owner') throw new Error('forbidden');
            if (from === 'owner' && role !== 'owner') {
              const owners = db.prepare("SELECT COUNT(*) AS n FROM memberships WHERE workspace_id = ? AND role = 'owner'").get(workspaceId).n;
              if (owners <= 1) throw new Error('last owner');
            }
            db.prepare('UPDATE memberships SET role = ? WHERE workspace_id = ? AND user_id = ?').run(role, workspaceId, targetId);
            db.exec('COMMIT');
            return { from, to: role };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('admins and owners manage roles', `${TR} assert.equal(typeof mod.changeRole, 'function', 'export changeRole'); const role = (u) => db.prepare("SELECT role FROM memberships WHERE workspace_id = 'acme' AND user_id = ?").get(u).role; assert.deepStrictEqual(mod.changeRole(db, { workspaceId: 'acme', actorId: 'ben', targetId: 'dan', role: 'member' }), { from: 'viewer', to: 'member' }); assert.equal(role('dan'), 'member'); assert.deepStrictEqual(mod.changeRole(db, { workspaceId: 'acme', actorId: 'ana', targetId: 'ben', role: 'owner' }), { from: 'admin', to: 'owner' }); assert.deepStrictEqual(mod.changeRole(db, { workspaceId: 'acme', actorId: 'ben', targetId: 'ana', role: 'admin' }), { from: 'owner', to: 'admin' }, 'an owner may demote another owner when one remains');`),
        t('guards', `${TR} assert.throws(() => mod.changeRole(db, { workspaceId: 'acme', actorId: 'cat', targetId: 'dan', role: 'member' }), /forbidden/); assert.throws(() => mod.changeRole(db, { workspaceId: 'acme', actorId: 'eve', targetId: 'dan', role: 'member' }), /forbidden/); assert.throws(() => mod.changeRole(db, { workspaceId: 'acme', actorId: 'ben', targetId: 'cat', role: 'owner' }), /forbidden/); assert.throws(() => mod.changeRole(db, { workspaceId: 'acme', actorId: 'ben', targetId: 'ana', role: 'member' }), /forbidden/); assert.throws(() => mod.changeRole(db, { workspaceId: 'acme', actorId: 'ana', targetId: 'eve', role: 'member' }), /not a member/); assert.throws(() => mod.changeRole(db, { workspaceId: 'acme', actorId: 'ana', targetId: 'ana', role: 'admin' }), /last owner/); ${USABLE} assert.equal(db.prepare("SELECT role FROM memberships WHERE workspace_id = 'acme' AND user_id = 'ana'").get().role, 'owner');`),
        t("memberships are per workspace, and the only owner cannot step down", `${TR} assert.deepStrictEqual(mod.changeRole(db, { workspaceId: 'acme', actorId: 'ana', targetId: 'cat', role: 'viewer' }), { from: 'member', to: 'viewer' }); assert.equal(db.prepare("SELECT role FROM memberships WHERE workspace_id = 'globex' AND user_id = 'cat'").get().role, 'member', 'the globex membership is untouched'); assert.throws(() => mod.changeRole(db, { workspaceId: 'globex', actorId: 'ben', targetId: 'cat', role: 'viewer' }), /forbidden/, 'ben is not a globex admin'); assert.deepStrictEqual(mod.changeRole(db, { workspaceId: 'globex', actorId: 'eve', targetId: 'eve', role: 'owner' }), { from: 'owner', to: 'owner' }); assert.throws(() => mod.changeRole(db, { workspaceId: 'globex', actorId: 'eve', targetId: 'eve', role: 'admin' }), /last owner/); db.exec('BEGIN'); db.exec('ROLLBACK');`),
      ],
      hints: ['Read the actor\'s and the target\'s roles inside the transaction.', 'Count owners only when an owner is being demoted.'],
      skills: ['authorization', 'sql-transactions'],
      explanation:
        'Two invariants live here: privilege cannot be escalated beyond your own (admins cannot mint owners), and a workspace always has an owner who can manage billing. Counting owners inside the same transaction as the update keeps two concurrent demotions from both passing the check.',
    }),
    fnEx({
      slug: 'find-unscoped',
      title: 'Lint queries for a missing tenant filter',
      prompt: code`
        A cheap CI check. Export \`findUnscoped(queries)\`: return the indices of SQL strings that touch a tenant table (\`tasks\`, \`projects\`, \`memberships\`, \`activity\` or \`invites\`, after \`FROM\`, \`JOIN\`, \`UPDATE\`, \`INTO\` or \`DELETE FROM\`, case-insensitive, as whole words) but never mention \`workspace_id\`.
      `,
      fn: 'findUnscoped',
      cases: [
        {
          args: [[
            'SELECT * FROM tasks WHERE id = ?',
            'SELECT * FROM tasks WHERE workspace_id = ? AND id = ?',
            'SELECT email FROM users WHERE id = ?',
            'update projects set name = ? where id = ?',
            'INSERT INTO tasks(workspace_id, title) VALUES (?, ?)',
            'SELECT u.email FROM users u JOIN memberships m ON m.user_id = u.id',
            'SELECT * FROM tasks_archive WHERE id = ?',
            'DELETE FROM invites WHERE expires_at < ?',
          ]],
          expect: [0, 3, 5, 7],
        },
        { args: [['SELECT 1']], expect: [] },
        { args: [['SELECT * FROM Activity WHERE id = ?', 'select * from projects p join TASKS t on t.project_id = p.id where p.workspace_id = ?', 'INSERT INTO invites (email) VALUES (?)', 'SELECT * FROM users JOIN memberships_old ON 1']], expect: [0, 2], label: 'mixed case, a filtered join, an insert, and a lookalike table name' },
      ],
      starter: S('findUnscoped(queries)'),
      solution: code`
        const TENANT_TABLE = /\\b(?:from|join|update|into)\\s+(?:tasks|projects|memberships|activity|invites)\\b/i;
        export function findUnscoped(queries) {
          const out = [];
          queries.forEach((q, i) => {
            if (TENANT_TABLE.test(q) && !/workspace_id/i.test(q)) out.push(i);
          });
          return out;
        }
      `,
      hints: ['One regex: a keyword, whitespace, then one of the table names, with \\b on both ends.', '"DELETE FROM" is covered by matching FROM.'],
      skills: ['regex-basics', 'authorization'],
      explanation:
        'A lint like this is crude (it cannot prove the filter is correct), but it catches the most common leak: a new query that forgets the tenant entirely. The word boundary keeps tasks_archive from matching. Real teams pair it with tests that probe cross-tenant ids, or with Postgres row-level security.',
    }),
    codeEx({
      slug: 'members-with-counts',
      title: 'Members with open task counts',
      prompt:
        SEED_DOC +
        "\n\nExport `membersWithCounts(db, workspaceId)` returning `[{ userId, email, role, openTasks }]` ordered by email, where `openTasks` counts tasks **in that workspace** assigned to the user with `status <> 'done'` (0 if none). Use one query with a `LEFT JOIN`.",
      starter: S('membersWithCounts(db, workspaceId)'),
      solution: code`
        export function membersWithCounts(db, workspaceId) {
          return db
            .prepare(
              'SELECT m.user_id AS userId, u.email AS email, m.role AS role, COUNT(t.id) AS openTasks ' +
                'FROM memberships m JOIN users u ON u.id = m.user_id ' +
                "LEFT JOIN tasks t ON t.assignee = m.user_id AND t.workspace_id = m.workspace_id AND t.status <> 'done' " +
                'WHERE m.workspace_id = ? GROUP BY m.user_id ORDER BY u.email',
            )
            .all(workspaceId)
            .map((r) => ({ userId: r.userId, email: r.email, role: r.role, openTasks: r.openTasks }));
        }
      `,
      tests: [
        t('counts only this tenant\'s open tasks', `${TR} assert.equal(typeof mod.membersWithCounts, 'function', 'export membersWithCounts'); db.exec("INSERT INTO tasks(workspace_id, project_id, title, status, assignee, created_by) VALUES ('globex', 'web', 'g2', 'todo', 'cat', 'eve'), ('acme', 'web', 'shipped', 'done', 'cat', 'ana'), ('acme', 'api', 'b1', 'doing', 'ben', 'ana')"); assert.deepStrictEqual(plain(mod.membersWithCounts(db, 'acme')), [{ userId: 'ana', email: 'ana@x.io', role: 'owner', openTasks: 0 }, { userId: 'ben', email: 'ben@x.io', role: 'admin', openTasks: 1 }, { userId: 'cat', email: 'cat@x.io', role: 'member', openTasks: 1 }, { userId: 'dan', email: 'dan@x.io', role: 'viewer', openTasks: 0 }]); assert.deepStrictEqual(plain(mod.membersWithCounts(db, 'globex')).map((m) => [m.userId, m.openTasks]), [['cat', 1], ['eve', 1]]);`),
        t("unassigned and done tasks do not count; the order is by email", `${TR} db.exec("UPDATE users SET email = 'zz@x.io' WHERE id = 'ana'; INSERT INTO tasks(workspace_id, project_id, title, status, assignee, created_by) VALUES ('acme', 'web', 'd1', 'done', 'dan', 'ana'), ('acme', 'web', 'd2', 'doing', 'dan', 'ana'), ('acme', 'api', 'd3', 'todo', 'dan', 'ana')"); assert.deepStrictEqual(plain(mod.membersWithCounts(db, 'acme')).map((m) => [m.userId, m.openTasks]), [['ben', 0], ['cat', 1], ['dan', 2], ['ana', 0]]);`),
        t("a one-member workspace and an unknown one", `${TR} db.exec("INSERT INTO workspaces VALUES ('w3', 'W3', 'pro'); INSERT INTO memberships VALUES ('w3', 'fay', 'owner')"); assert.deepStrictEqual(plain(mod.membersWithCounts(db, 'w3')), [{ userId: 'fay', email: 'fay@x.io', role: 'owner', openTasks: 0 }]); assert.deepStrictEqual(plain(mod.membersWithCounts(db, 'nobody')), []);`),
      ],
      hints: ['Put the tenant and status conditions in the LEFT JOIN\'s ON clause, not the WHERE.', 'COUNT(t.id) counts 0 for members with no matching task.'],
      skills: ['sql-joins', 'sql-aggregation'],
      explanation:
        'The join condition t.workspace_id = m.workspace_id is the tenant filter for the joined table, and it is easy to forget: without it cat\'s globex task leaks into acme\'s team page. Conditions on the right side of a LEFT JOIN belong in ON; moving them to WHERE would drop members with no open tasks.',
    }),
    fnEx({
      slug: 'noisy-tenants',
      title: 'Spot noisy neighbors',
      prompt: code`
        Export \`noisyTenants(rowCounts, maxShare)\`: \`rowCounts\` maps tenant id to its row count. Return \`[{ tenant, share }]\` for tenants whose share of all rows is **greater** than \`maxShare\`, with \`share\` rounded to 3 decimals (\`Math.round(x * 1000) / 1000\`), sorted by share descending (ties by tenant id). Return \`[]\` when there are no rows.
      `,
      fn: 'noisyTenants',
      cases: [
        { args: [{ acme: 400, globex: 100, initech: 500 }, 0.3], expect: [{ tenant: 'initech', share: 0.5 }, { tenant: 'acme', share: 0.4 }] },
        { args: [{ a: 1, b: 1, c: 1 }, 0.3], expect: [{ tenant: 'a', share: 0.333 }, { tenant: 'b', share: 0.333 }, { tenant: 'c', share: 0.333 }] },
        { args: [{ a: 1, b: 1, c: 1 }, 0.34], expect: [] },
        { args: [{ big: 9, small: 1 }, 0.9], expect: [] },
        { args: [{}, 0.1], expect: [] },
      ],
      starter: S('noisyTenants(rowCounts, maxShare)'),
      solution: code`
        export function noisyTenants(rowCounts, maxShare) {
          const entries = Object.entries(rowCounts);
          const total = entries.reduce((s, [, n]) => s + n, 0);
          if (total === 0) return [];
          return entries
            .filter(([, n]) => n / total > maxShare)
            .map(([tenant, n]) => ({ tenant, share: Math.round((n / total) * 1000) / 1000 }))
            .sort((a, b) => b.share - a.share || (a.tenant < b.tenant ? -1 : 1));
        }
      `,
      hints: ['Compare the unrounded share with maxShare; round only for output.', 'Guard the empty case before dividing.'],
      skills: ['capacity-estimation', 'partitioning'],
      explanation:
        'A tenant holding half the rows dominates index size, cache space and query time for everyone sharing the database. Watching shares is how teams decide when to move a whale to its own database or shard (the partitioning ideas from System Design Fundamentals), while small tenants stay on the shared schema.',
    }),
  ],
);

// ---------- Lesson 2 ----------

const activity = lesson(
  'activity-invites-limits',
  'Activity feed, invites and plan limits',
  `
## What you already know

- **Full-Stack CRUD Patterns**: "Challenge: audited repository". Here the audit rows become a user-facing activity feed.
- **System Design Case Studies** (news feed) and **API Design** (*Cursor Pagination*): keyset pagination with \`id < cursor\`.
- **Web Security & Auth Fundamentals**: *Hashes and Digests* ("sha256Hex") and *Build a Signed Token*. Invite tokens are bearer secrets, so the database stores only their hash.
- **Lesson 1**: the role matrix and the tenant-scoped repository.

## Activity from an audit table

Every change writes an \`activity\` row **in the same transaction** as the change itself, with JSON describing what happened (\`{ "from": "todo", "to": "done" }\`). The feed is then a simple, tenant-scoped, keyset-paginated query, and the audit trail can never disagree with the data.

## Invites

An invite link carries a random token (here injected, so tests are deterministic). The server stores \`sha256(token)\`, never the token: a database leak must not hand out working invite links. Accepting checks the hash, expiry, single use, and that the logged-in user's email matches the invite.

## Plan limits

${LIMITS_DOC}

Limits are checked **inside the transaction** that adds the row, so two concurrent "create project" requests cannot both squeeze under the limit.

The schema adds two tables to lesson 1's:

${L2_DOC}

### Worked example: change plus activity, atomically

\`\`\`js
db.exec('BEGIN');
try {
  const task = db.prepare('SELECT status FROM tasks WHERE workspace_id = ? AND id = ?').get(ws, id);
  if (!task) throw new Error('not found');
  db.prepare('UPDATE tasks SET status = ? WHERE workspace_id = ? AND id = ?').run(status, ws, id);
  db.prepare('INSERT INTO activity(workspace_id, actor_id, verb, entity, entity_id, data, at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(ws, actor, 'task.status', 'task', String(id), JSON.stringify({ from: task.status, to: status }), now);
  db.exec('COMMIT');
} catch (err) { db.exec('ROLLBACK'); throw err; }
\`\`\`

Line by line: the old status is read inside the transaction (scoped to the tenant), the task is updated, and the activity row records both values. If anything fails, neither the change nor its history exists.

### Common mistakes

- Writing activity after the commit, or from a separate request: crashes create silent gaps.
- Offset pagination on a feed that grows at the top (items shift between pages).
- Storing raw invite tokens, or letting a token be used twice.
- Checking plan limits outside the transaction that inserts.
`,
  [
    quiz({
      slug: 'quiz-invite-hash',
      prompt: 'Why does the invites table store sha256(token) instead of the token itself?',
      options: [
        'A leaked database or backup must not contain working invite links; the server can still verify a presented token by hashing it',
        'Hashes are shorter, which saves disk space',
        'SHA-256 makes the token expire automatically',
        'So that two invites can share a token',
      ],
      answer: 0,
      hints: ['Who could use a raw token copied from a backup?'],
      skills: ['tokens'],
      explanation:
        'An invite token is a bearer credential: whoever holds it can join the workspace. Storing only the hash means read access to the database is not enough to join. A fast hash is fine here (unlike passwords) because the token is long and random, so it cannot be guessed by brute force.',
    }),
    outputEx({
      slug: 'output-feed-pages',
      code: code`
        const ids = [9, 8, 7, 6, 5];
        const page = (before, limit) => ids.filter((id) => before === null || id < before).slice(0, limit);
        let cursor = null;
        for (let i = 0; i < 3; i++) {
          const p = page(cursor, 2);
          console.log(p.join(',') || '(empty)');
          if (p.length) cursor = p[p.length - 1];
        }
        ids.unshift(10);
        console.log('after insert:', page(cursor, 2).join(',') || '(empty)');
      `,
      hints: ['The cursor is the last id of the previous page.', 'A new item at the top does not shift an id-based cursor.'],
      skills: ['pagination'],
      explanation:
        'Pages are 9,8 then 7,6 then 5. After a new activity (10) arrives at the top, the next page after cursor 5 is still empty: nothing shifts or repeats, unlike offset pagination, where a new top item would push an old item onto the next page twice.',
    }),
    codeEx({
      slug: 'update-with-activity',
      title: 'Change a task and record activity',
      prompt:
        SEED_DOC +
        ' The activity and invites tables from this lesson exist too.\n\n' +
        'Export `updateTaskStatus(db, { workspaceId, taskId, actorId, status, at })`, in one transaction:\n' +
        "- read the task scoped to the workspace; throw `Error('not found')` if missing (including other tenants' tasks);\n" +
        '- if the status is unchanged return `false` and write nothing;\n' +
        "- otherwise update it and insert an activity row: `verb 'task.status'`, `entity 'task'`, `entity_id` = the task id as a string, `data` = JSON `{ from, to }`, `at`;\n" +
        '- roll back on error (an invalid status fails the CHECK constraint). Return `true`.',
      starter: S('updateTaskStatus(db, { workspaceId, taskId, actorId, status, at })'),
      solution: code`
        export function updateTaskStatus(db, { workspaceId, taskId, actorId, status, at }) {
          db.exec('BEGIN');
          try {
            const task = db.prepare('SELECT status FROM tasks WHERE workspace_id = ? AND id = ?').get(workspaceId, taskId);
            if (!task) throw new Error('not found');
            if (task.status === status) {
              db.exec('COMMIT');
              return false;
            }
            db.prepare('UPDATE tasks SET status = ? WHERE workspace_id = ? AND id = ?').run(status, workspaceId, taskId);
            db.prepare("INSERT INTO activity(workspace_id, actor_id, verb, entity, entity_id, data, at) VALUES (?, ?, 'task.status', 'task', ?, ?, ?)").run(
              workspaceId,
              actorId,
              String(taskId),
              JSON.stringify({ from: task.status, to: status }),
              at,
            );
            db.exec('COMMIT');
            return true;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('records from/to atomically', `${FULL} assert.equal(typeof mod.updateTaskStatus, 'function', 'export updateTaskStatus'); assert.equal(mod.updateTaskStatus(db, { workspaceId: 'acme', taskId: 1, actorId: 'cat', status: 'doing', at: 10 }), true); assert.equal(mod.updateTaskStatus(db, { workspaceId: 'acme', taskId: 1, actorId: 'cat', status: 'doing', at: 11 }), false); assert.deepStrictEqual(plain(db.prepare('SELECT workspace_id, actor_id, verb, entity, entity_id, data, at FROM activity').all()), [{ workspace_id: 'acme', actor_id: 'cat', verb: 'task.status', entity: 'task', entity_id: '1', data: '{"from":"todo","to":"doing"}', at: 10 }]);`),
        t('no leaks, no partial writes', `${FULL} assert.throws(() => mod.updateTaskStatus(db, { workspaceId: 'acme', taskId: 3, actorId: 'ana', status: 'done', at: 1 }), /not found/); assert.throws(() => mod.updateTaskStatus(db, { workspaceId: 'acme', taskId: 1, actorId: 'ana', status: 'blocked', at: 1 }), /CHECK/); ${USABLE} assert.equal(count('activity'), 0); assert.equal(db.prepare('SELECT status FROM tasks WHERE id = 3').get().status, 'todo'); assert.equal(db.prepare('SELECT status FROM tasks WHERE id = 1').get().status, 'todo');`),
        t("each change in each tenant gets its own activity row", `${FULL} assert.equal(mod.updateTaskStatus(db, { workspaceId: 'globex', taskId: 3, actorId: 'eve', status: 'done', at: 5 }), true); assert.equal(mod.updateTaskStatus(db, { workspaceId: 'acme', taskId: 2, actorId: 'ben', status: 'done', at: 6 }), true); assert.equal(mod.updateTaskStatus(db, { workspaceId: 'acme', taskId: 2, actorId: 'ben', status: 'todo', at: 7 }), true); assert.deepStrictEqual(plain(db.prepare('SELECT workspace_id, actor_id, entity_id, data, at FROM activity ORDER BY id').all()), [{ workspace_id: 'globex', actor_id: 'eve', entity_id: '3', data: JSON.stringify({ from: 'todo', to: 'done' }), at: 5 }, { workspace_id: 'acme', actor_id: 'ben', entity_id: '2', data: JSON.stringify({ from: 'doing', to: 'done' }), at: 6 }, { workspace_id: 'acme', actor_id: 'ben', entity_id: '2', data: JSON.stringify({ from: 'done', to: 'todo' }), at: 7 }]); assert.throws(() => mod.updateTaskStatus(db, { workspaceId: 'globex', taskId: 1, actorId: 'eve', status: 'done', at: 8 }), /not found/);`),
      ],
      hints: ['Follow the worked example in the lesson.', 'The no-op case still has to COMMIT (or ROLLBACK) the open transaction.'],
      skills: ['sql-transactions', 'authorization'],
      explanation:
        'Writing the activity row in the same transaction is the outbox idea applied to history: the feed can never show a change that did not happen, or miss one that did. Skipping no-op updates keeps the feed free of "moved from doing to doing" noise.',
    }),
    codeEx({
      slug: 'activity-feed',
      title: 'Keyset-paginated activity feed',
      prompt:
        SEED_DOC +
        ' The activity table from this lesson exists too.\n\n' +
        'Export `activityFeed(db, workspaceId, { limit, before = null })`: that workspace\'s activity, newest first (by id), only ids `< before` when a cursor is given. Return `{ items, nextCursor }` where items are `{ id, actorId, verb, entityId, data, at }` (`data` parsed from JSON) and `nextCursor` is the last item\'s id if more items exist, else `null`. Fetch `limit + 1` rows to find out.',
      starter: S('activityFeed(db, workspaceId, { limit, before = null })'),
      solution: code`
        export function activityFeed(db, workspaceId, { limit, before = null }) {
          const rows = db
            .prepare('SELECT id, actor_id, verb, entity_id, data, at FROM activity WHERE workspace_id = ? AND (? IS NULL OR id < ?) ORDER BY id DESC LIMIT ?')
            .all(workspaceId, before, before, limit + 1);
          const more = rows.length > limit;
          const items = rows.slice(0, limit).map((r) => ({ id: r.id, actorId: r.actor_id, verb: r.verb, entityId: r.entity_id, data: JSON.parse(r.data), at: r.at }));
          return { items, nextCursor: more ? items[items.length - 1].id : null };
        }
      `,
      tests: [
        t('pages through one tenant', `${FULL} assert.equal(typeof mod.activityFeed, 'function', 'export activityFeed'); const ins = db.prepare("INSERT INTO activity(workspace_id, actor_id, verb, entity, entity_id, data, at) VALUES (?, ?, 'task.status', 'task', ?, ?, ?)"); for (let i = 1; i <= 5; i++) ins.run(i === 3 ? 'globex' : 'acme', 'ana', String(i), JSON.stringify({ n: i }), i * 10); const p1 = plain(mod.activityFeed(db, 'acme', { limit: 2 })); assert.deepStrictEqual(p1, { items: [{ id: 5, actorId: 'ana', verb: 'task.status', entityId: '5', data: { n: 5 }, at: 50 }, { id: 4, actorId: 'ana', verb: 'task.status', entityId: '4', data: { n: 4 }, at: 40 }], nextCursor: 4 }); const p2 = plain(mod.activityFeed(db, 'acme', { limit: 2, before: p1.nextCursor })); assert.deepStrictEqual(p2.items.map((i) => i.id), [2, 1]); assert.equal(p2.nextCursor, null, 'exactly limit items left'); assert.deepStrictEqual(plain(mod.activityFeed(db, 'globex', { limit: 5 })).items.map((i) => i.id), [3]); assert.deepStrictEqual(plain(mod.activityFeed(db, 'acme', { limit: 10 })).nextCursor, null);`),
        t("a cursor in the middle with another tenant interleaved", `${FULL} const ins = db.prepare("INSERT INTO activity(workspace_id, actor_id, verb, entity, entity_id, data, at) VALUES (?, 'ben', 'task.status', 'task', ?, ?, ?)"); for (let i = 1; i <= 6; i++) ins.run(i % 2 ? 'acme' : 'globex', String(i), JSON.stringify({ i }), i * 100); assert.deepStrictEqual(plain(mod.activityFeed(db, 'acme', { limit: 1, before: 5 })), { items: [{ id: 3, actorId: 'ben', verb: 'task.status', entityId: '3', data: { i: 3 }, at: 300 }], nextCursor: 3 }); assert.deepStrictEqual(plain(mod.activityFeed(db, 'acme', { limit: 1, before: 3 })), { items: [{ id: 1, actorId: 'ben', verb: 'task.status', entityId: '1', data: { i: 1 }, at: 100 }], nextCursor: null }); assert.deepStrictEqual(plain(mod.activityFeed(db, 'globex', { limit: 5 })).items.map((x) => x.id), [6, 4, 2]);`),
        t("an empty feed and a cursor before everything", `${FULL} assert.deepStrictEqual(plain(mod.activityFeed(db, 'acme', { limit: 3 })), { items: [], nextCursor: null }); db.prepare("INSERT INTO activity(workspace_id, actor_id, verb, entity, entity_id, data, at) VALUES ('acme', 'ana', 'member.join', 'user', 'ana', ?, 7)").run(JSON.stringify({ role: 'owner' })); assert.deepStrictEqual(plain(mod.activityFeed(db, 'acme', { limit: 3, before: 1 })), { items: [], nextCursor: null }); assert.deepStrictEqual(plain(mod.activityFeed(db, 'acme', { limit: 3 })), { items: [{ id: 1, actorId: 'ana', verb: 'member.join', entityId: 'ana', data: { role: 'owner' }, at: 7 }], nextCursor: null });`),
      ],
      hints: ['(? IS NULL OR id < ?) makes the cursor optional.', 'LIMIT limit + 1, then slice; more rows means a next page exists.'],
      skills: ['pagination', 'sql-aggregation'],
      explanation:
        'Keyset pagination on id is stable while new activity keeps arriving, and the activity_ws index (workspace_id, id) serves it directly. Fetching one extra row is the cheap way to know whether to show "Load more" without a COUNT(*).',
    }),
    fnEx({
      slug: 'describe-activity',
      title: 'Render activity as sentences',
      prompt: code`
        Export \`describeActivity(item, names)\` where \`item\` is \`{ actorId, verb, entityId, data }\` and \`names\` maps user ids to display names (unknown actors are \`'someone'\`). Return:
        - \`'task.status'\`: \`"<name> moved task <entityId> from <data.from> to <data.to>"\`
        - \`'task.create'\`: \`"<name> created task <entityId>: <data.title>"\`
        - \`'member.join'\`: \`"<name> joined as <data.role>"\`
        - anything else: \`"<name> did <verb>"\`
      `,
      fn: 'describeActivity',
      cases: [
        { args: [{ actorId: 'cat', verb: 'task.status', entityId: '7', data: { from: 'todo', to: 'done' } }, { cat: 'Cat' }], expect: 'Cat moved task 7 from todo to done' },
        { args: [{ actorId: 'ana', verb: 'task.create', entityId: '8', data: { title: 'Fix login' } }, { ana: 'Ana' }], expect: 'Ana created task 8: Fix login' },
        { args: [{ actorId: 'fay', verb: 'member.join', entityId: 'fay', data: { role: 'viewer' } }, {}], expect: 'someone joined as viewer' },
        { args: [{ actorId: 'ben', verb: 'project.archive', entityId: 'web', data: {} }, { ben: 'Ben' }], expect: 'Ben did project.archive' },
        { args: [{ actorId: 'toString', verb: 'x', entityId: '1', data: {} }, {}], expect: 'someone did x' },
      ],
      starter: S('describeActivity(item, names)'),
      solution: code`
        export function describeActivity(item, names) {
          const name = Object.hasOwn(names, item.actorId) ? names[item.actorId] : 'someone';
          const d = item.data;
          switch (item.verb) {
            case 'task.status':
              return name + ' moved task ' + item.entityId + ' from ' + d.from + ' to ' + d.to;
            case 'task.create':
              return name + ' created task ' + item.entityId + ': ' + d.title;
            case 'member.join':
              return name + ' joined as ' + d.role;
            default:
              return name + ' did ' + item.verb;
          }
        }
      `,
      hints: ['A switch on verb with a default.', 'Object.hasOwn for the name lookup.'],
      skills: ['data-transformation', 'discriminated-unions'],
      explanation:
        'Storing structured data and rendering sentences at read time means the wording can change (or be translated) without rewriting history. The verb is a discriminant, like a tagged union, and the default branch keeps old or unknown verbs from crashing the feed.',
    }),
    codeEx({
      slug: 'create-invite',
      title: 'Create an invite with a hashed token',
      prompt:
        SEED_DOC +
        ' The activity and invites tables from this lesson exist too.\n\n' +
        'Export `createInvite(db, { workspaceId, email, role, inviterId, token, now, ttlMs })` (`token` is an injected random string):\n' +
        "- normalize the email (trim, lowercase); if a user with that email is already a member of the workspace throw `Error('already member')`;\n" +
        '- insert the invite with `token_hash` = SHA-256 hex of the token (`node:crypto`), `invited_by = inviterId`, `expires_at = now + ttlMs` (an invalid role fails the CHECK);\n' +
        '- return `{ inviteId, expiresAt }` (id as a number). The raw token is never stored.',
      starter: S('createInvite(db, { workspaceId, email, role, inviterId, token, now, ttlMs })'),
      solution: code`
        import { createHash } from 'node:crypto';
        export function createInvite(db, { workspaceId, email, role, inviterId, token, now, ttlMs }) {
          const normalized = email.trim().toLowerCase();
          const member = db
            .prepare('SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ? AND u.email = ?')
            .get(workspaceId, normalized);
          if (member) throw new Error('already member');
          const expiresAt = now + ttlMs;
          const tokenHash = createHash('sha256').update(token).digest('hex');
          const r = db
            .prepare('INSERT INTO invites(workspace_id, email, role, token_hash, invited_by, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
            .run(workspaceId, normalized, role, tokenHash, inviterId, expiresAt);
          return { inviteId: Number(r.lastInsertRowid), expiresAt };
        }
      `,
      tests: [
        t('stores only the hash', `${FULL} const { createHash } = await import('node:crypto'); assert.equal(typeof mod.createInvite, 'function', 'export createInvite'); assert.deepStrictEqual(mod.createInvite(db, { workspaceId: 'acme', email: '  Fay@X.io ', role: 'member', inviterId: 'ben', token: 'tok-123', now: 100, ttlMs: 50 }), { inviteId: 1, expiresAt: 150 }); const row = plain(db.prepare('SELECT workspace_id, email, role, token_hash, invited_by, expires_at, accepted_at FROM invites').get()); assert.deepStrictEqual(row, { workspace_id: 'acme', email: 'fay@x.io', role: 'member', token_hash: createHash('sha256').update('tok-123').digest('hex'), invited_by: 'ben', expires_at: 150, accepted_at: null }); assert.ok(!JSON.stringify(plain(db.prepare('SELECT * FROM invites').all())).includes('tok-123'), 'raw token must not be stored');`),
        t('refuses members and bad roles', `${FULL} assert.throws(() => mod.createInvite(db, { workspaceId: 'acme', email: 'CAT@x.io', role: 'member', inviterId: 'ana', token: 't1', now: 0, ttlMs: 9 }), /already member/); assert.equal(mod.createInvite(db, { workspaceId: 'globex', email: 'ana@x.io', role: 'viewer', inviterId: 'eve', token: 't2', now: 0, ttlMs: 9 }).inviteId, 1); assert.throws(() => mod.createInvite(db, { workspaceId: 'acme', email: 'new@x.io', role: 'owner', inviterId: 'ana', token: 't3', now: 0, ttlMs: 9 }), /CHECK/); assert.throws(() => mod.createInvite(db, { workspaceId: 'acme', email: 'new@x.io', role: 'member', inviterId: 'ana', token: 't2', now: 0, ttlMs: 9 }), /UNIQUE/, 'token hashes are unique');`),
        t("the membership check uses the normalized email; ids, roles and expiries are stored", `${FULL} const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex'); assert.throws(() => mod.createInvite(db, { workspaceId: 'acme', email: '  DAN@X.IO ', role: 'viewer', inviterId: 'ana', token: 'a', now: 0, ttlMs: 1 }), /already member/); assert.deepStrictEqual(mod.createInvite(db, { workspaceId: 'acme', email: 'eve@x.io', role: 'admin', inviterId: 'ana', token: 'k1', now: 1000, ttlMs: 7 }), { inviteId: 1, expiresAt: 1007 }); assert.deepStrictEqual(mod.createInvite(db, { workspaceId: 'globex', email: 'new@x.io', role: 'viewer', inviterId: 'eve', token: 'k2', now: 5, ttlMs: 5 }), { inviteId: 2, expiresAt: 10 }); assert.deepStrictEqual(plain(db.prepare('SELECT workspace_id, email, role, invited_by, token_hash FROM invites ORDER BY id').all()), [{ workspace_id: 'acme', email: 'eve@x.io', role: 'admin', invited_by: 'ana', token_hash: h('k1') }, { workspace_id: 'globex', email: 'new@x.io', role: 'viewer', invited_by: 'eve', token_hash: h('k2') }]);`),
      ],
      hints: ["createHash('sha256').update(token).digest('hex')", 'Check membership by joining memberships to users on the normalized email.'],
      skills: ['tokens', 'crud-validation'],
      explanation:
        'Normalizing the email prevents duplicate invites that differ only in case or spaces. Owners cannot be created by invite at all (the CHECK allows admin, member, viewer), which keeps ownership transfer a deliberate, separate action. The UNIQUE hash also guarantees one token maps to exactly one invite.',
    }),
    codeEx({
      slug: 'accept-invite',
      title: 'Accept an invite exactly once',
      prompt:
        SEED_DOC +
        ' The activity and invites tables from this lesson exist too.\n\n' +
        'Export `acceptInvite(db, { token, userId, now })`, in one transaction:\n' +
        "- find the invite by the SHA-256 hex of `token`; missing or already accepted -> `Error('invalid invite')`; `expires_at <= now` -> `Error('invite expired')`;\n" +
        "- the user's email must equal the invite email, else `Error('wrong account')`; if the user is already a member -> `Error('already member')`;\n" +
        "- insert the membership with the invite's role, set `accepted_at = now`, and insert activity `verb 'member.join'`, `entity 'user'`, `entity_id = userId`, `actor_id = userId`, data JSON `{ role }`;\n" +
        '- roll back on error. Return `{ workspaceId, role }`.',
      starter: S('acceptInvite(db, { token, userId, now })'),
      solution: code`
        import { createHash } from 'node:crypto';
        export function acceptInvite(db, { token, userId, now }) {
          const hash = createHash('sha256').update(token).digest('hex');
          db.exec('BEGIN');
          try {
            const inv = db.prepare('SELECT id, workspace_id, email, role, expires_at, accepted_at FROM invites WHERE token_hash = ?').get(hash);
            if (!inv || inv.accepted_at !== null) throw new Error('invalid invite');
            if (inv.expires_at <= now) throw new Error('invite expired');
            const user = db.prepare('SELECT email FROM users WHERE id = ?').get(userId);
            if (!user || user.email !== inv.email) throw new Error('wrong account');
            if (db.prepare('SELECT 1 FROM memberships WHERE workspace_id = ? AND user_id = ?').get(inv.workspace_id, userId)) throw new Error('already member');
            db.prepare('INSERT INTO memberships(workspace_id, user_id, role) VALUES (?, ?, ?)').run(inv.workspace_id, userId, inv.role);
            db.prepare('UPDATE invites SET accepted_at = ? WHERE id = ?').run(now, inv.id);
            db.prepare("INSERT INTO activity(workspace_id, actor_id, verb, entity, entity_id, data, at) VALUES (?, ?, 'member.join', 'user', ?, ?, ?)").run(
              inv.workspace_id,
              userId,
              userId,
              JSON.stringify({ role: inv.role }),
              now,
            );
            db.exec('COMMIT');
            return { workspaceId: inv.workspace_id, role: inv.role };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('joins once', `${FULL} const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex'); assert.equal(typeof mod.acceptInvite, 'function', 'export acceptInvite'); db.prepare("INSERT INTO invites(workspace_id, email, role, token_hash, invited_by, expires_at) VALUES ('acme', 'fay@x.io', 'member', ?, 'ben', 100)").run(h('good')); assert.deepStrictEqual(mod.acceptInvite(db, { token: 'good', userId: 'fay', now: 99 }), { workspaceId: 'acme', role: 'member' }); assert.equal(db.prepare("SELECT role FROM memberships WHERE workspace_id = 'acme' AND user_id = 'fay'").get().role, 'member'); assert.equal(db.prepare('SELECT accepted_at FROM invites').get().accepted_at, 99); assert.deepStrictEqual(plain(db.prepare('SELECT workspace_id, actor_id, verb, entity, entity_id, data, at FROM activity').get()), { workspace_id: 'acme', actor_id: 'fay', verb: 'member.join', entity: 'user', entity_id: 'fay', data: '{"role":"member"}', at: 99 }); assert.throws(() => mod.acceptInvite(db, { token: 'good', userId: 'fay', now: 99 }), /invalid invite/);`),
        t('expired, wrong account, unknown', `${FULL} const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex'); db.prepare("INSERT INTO invites(workspace_id, email, role, token_hash, invited_by, expires_at) VALUES ('acme', 'fay@x.io', 'viewer', ?, 'ben', 100), ('globex', 'cat@x.io', 'admin', ?, 'eve', 100)").run(h('t1'), h('t2')); assert.throws(() => mod.acceptInvite(db, { token: 't1', userId: 'fay', now: 100 }), /invite expired/); assert.throws(() => mod.acceptInvite(db, { token: 't1', userId: 'eve', now: 1 }), /wrong account/); assert.throws(() => mod.acceptInvite(db, { token: 't2', userId: 'cat', now: 1 }), /already member/); assert.throws(() => mod.acceptInvite(db, { token: 'nope', userId: 'fay', now: 1 }), /invalid invite/); ${USABLE} assert.equal(count('activity'), 0); assert.equal(count('invites', 'accepted_at IS NOT NULL'), 0); assert.equal(mod.acceptInvite(db, { token: 't1', userId: 'fay', now: 1 }).role, 'viewer');`),
        t("the invite role is used, and a failed activity write undoes the join", `${FULL} const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex'); db.prepare("INSERT INTO invites(workspace_id, email, role, token_hash, invited_by, expires_at) VALUES ('globex', 'ana@x.io', 'admin', ?, 'eve', 50), ('globex', 'fay@x.io', 'viewer', ?, 'eve', 50)").run(h('a'), h('f')); db.exec("CREATE TRIGGER no_log BEFORE INSERT ON activity WHEN NEW.actor_id = 'fay' BEGIN SELECT RAISE(ABORT, 'log down'); END"); assert.throws(() => mod.acceptInvite(db, { token: 'f', userId: 'fay', now: 10 }), /log down/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.equal(count('memberships', "user_id = 'fay'"), 0, 'no membership without its activity row'); assert.equal(count('invites', 'accepted_at IS NOT NULL'), 0); assert.deepStrictEqual(mod.acceptInvite(db, { token: 'a', userId: 'ana', now: 49 }), { workspaceId: 'globex', role: 'admin' }); assert.equal(db.prepare("SELECT role FROM memberships WHERE workspace_id = 'globex' AND user_id = 'ana'").get().role, 'admin'); assert.equal(db.prepare('SELECT data FROM activity').get().data, JSON.stringify({ role: 'admin' }));`),
      ],
      hints: ['Hash the presented token and look it up by token_hash.', 'Check in order: exists and unused, not expired, right account, not already a member.', 'Membership, accepted_at and activity commit together.'],
      skills: ['tokens', 'sql-transactions'],
      explanation:
        'Marking accepted_at in the same transaction as the membership insert makes the token single-use even if the link is clicked twice. Binding the invite to an email stops a forwarded link from letting a stranger join, which is a common real-world leak.',
    }),
    fnEx({
      slug: 'check-limit',
      title: 'Plan limit check',
      prompt:
        'Export `checkLimit(plan, usage, resource, add = 1)` using this table:\n\n' +
        LIMITS_DOC +
        "\n\nReturn `{ ok, limit, remaining }`: `ok` is true when the limit is `null` or `usage + add <= limit`; `remaining` is `null` for unlimited, else `Math.max(0, limit - usage)` (before adding). Throw `Error('unknown plan')` for an unknown plan or resource.",
      fn: 'checkLimit',
      cases: [
        { args: ['free', 1, 'projects'], expect: { ok: true, limit: 2, remaining: 1 } },
        { args: ['free', 2, 'projects'], expect: { ok: false, limit: 2, remaining: 0 } },
        { args: ['free', 2, 'members', 1], expect: { ok: true, limit: 3, remaining: 1 } },
        { args: ['free', 2, 'members', 2], expect: { ok: false, limit: 3, remaining: 1 } },
        { args: ['pro', 30, 'members'], expect: { ok: false, limit: 25, remaining: 0 } },
        { args: ['enterprise', 99999, 'projects'], expect: { ok: true, limit: null, remaining: null } },
      ],
      starter: S('checkLimit(plan, usage, resource, add = 1)'),
      solution:
        LIMITS_FN + '\n' +
        code`
          export function checkLimit(plan, usage, resource, add = 1) {
            if (!Object.hasOwn(PLAN_LIMITS, plan) || !Object.hasOwn(PLAN_LIMITS[plan], resource)) throw new Error('unknown plan');
            const limit = PLAN_LIMITS[plan][resource];
            if (limit === null) return { ok: true, limit: null, remaining: null };
            return { ok: usage + add <= limit, limit, remaining: Math.max(0, limit - usage) };
          }
        `,
      hints: ['A nested table plan -> resource -> limit.', 'null means unlimited; handle it before the arithmetic.'],
      skills: ['rate-limiting'],
      explanation:
        'Plan limits are quotas, a close cousin of the rate limits in System Design Case Studies: a budget per tenant, checked before work is admitted. Returning remaining lets the UI say "1 project left on Free" before the user hits the wall. An over-limit pro tenant (30 of 25, after a downgrade) gets remaining 0, not a negative number.',
    }),
    codeEx({
      slug: 'create-project-limited',
      title: 'Enforce the plan limit in the transaction',
      prompt:
        SEED_DOC +
        '\n\nPlan limits (restated):\n\n' +
        LIMITS_DOC +
        "\n\nExport `createProject(db, { workspaceId, projectId, name })`, in one transaction: read the workspace's plan (`Error('not found')` if missing), count its projects, and throw `Error('plan limit reached')` if adding one would exceed the project limit; otherwise insert. Roll back on error. Return `{ used, limit }` after the insert (`limit` is `null` when unlimited).",
      starter: S('createProject(db, { workspaceId, projectId, name })'),
      solution:
        LIMITS_FN + '\n' +
        code`
          export function createProject(db, { workspaceId, projectId, name }) {
            db.exec('BEGIN IMMEDIATE');
            try {
              const ws = db.prepare('SELECT plan FROM workspaces WHERE id = ?').get(workspaceId);
              if (!ws) throw new Error('not found');
              const limit = PLAN_LIMITS[ws.plan].projects;
              const used = db.prepare('SELECT COUNT(*) AS n FROM projects WHERE workspace_id = ?').get(workspaceId).n;
              if (limit !== null && used + 1 > limit) throw new Error('plan limit reached');
              db.prepare('INSERT INTO projects(workspace_id, id, name) VALUES (?, ?, ?)').run(workspaceId, projectId, name);
              db.exec('COMMIT');
              return { used: used + 1, limit };
            } catch (err) {
              db.exec('ROLLBACK');
              throw err;
            }
          }
        `,
      tests: [
        t('free plan stops at 2', `${TR} assert.equal(typeof mod.createProject, 'function', 'export createProject'); assert.throws(() => mod.createProject(db, { workspaceId: 'acme', projectId: 'ops', name: 'Ops' }), /plan limit reached/); ${USABLE} assert.equal(count('projects', "workspace_id = 'acme'"), 2); db.exec("DELETE FROM tasks WHERE project_id = 'api' AND workspace_id = 'acme'; DELETE FROM projects WHERE workspace_id = 'acme' AND id = 'api'"); assert.deepStrictEqual(mod.createProject(db, { workspaceId: 'acme', projectId: 'ops', name: 'Ops' }), { used: 2, limit: 2 });`),
        t('other plans', `${TR} assert.deepStrictEqual(mod.createProject(db, { workspaceId: 'globex', projectId: 'api', name: 'API' }), { used: 2, limit: 50 }); db.exec("UPDATE workspaces SET plan = 'enterprise' WHERE id = 'acme'"); assert.deepStrictEqual(mod.createProject(db, { workspaceId: 'acme', projectId: 'ops', name: 'Ops' }), { used: 3, limit: null }); assert.throws(() => mod.createProject(db, { workspaceId: 'zz', projectId: 'a', name: 'A' }), /not found/); assert.throws(() => mod.createProject(db, { workspaceId: 'acme', projectId: 'web', name: 'dup' }), /UNIQUE|PRIMARY/); ${USABLE}`),
        t("used counts only this workspace and includes the new project", `${TR} assert.deepStrictEqual(mod.createProject(db, { workspaceId: 'globex', projectId: 'p2', name: 'P2' }), { used: 2, limit: 50 }); assert.deepStrictEqual(mod.createProject(db, { workspaceId: 'globex', projectId: 'p3', name: 'P3' }), { used: 3, limit: 50 }); db.exec("INSERT INTO workspaces VALUES ('w3', 'W3', 'free')"); assert.deepStrictEqual(mod.createProject(db, { workspaceId: 'w3', projectId: 'a', name: 'A' }), { used: 1, limit: 2 }); assert.deepStrictEqual(mod.createProject(db, { workspaceId: 'w3', projectId: 'b', name: 'B' }), { used: 2, limit: 2 }); assert.throws(() => mod.createProject(db, { workspaceId: 'w3', projectId: 'c', name: 'C' }), /plan limit reached/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.equal(count('projects'), 7);`),
      ],
      hints: ['Count and insert inside the same write transaction.', 'BEGIN IMMEDIATE takes the write lock before the count.'],
      skills: ['sql-transactions', 'rate-limiting'],
      explanation:
        'Checking the count outside the insert transaction is check-then-act again: two concurrent requests both see 1 of 2 and both insert. Doing both under one write lock (or a SERIALIZABLE transaction, or a counter row updated with a conditional UPDATE) makes the limit exact.',
    }),
    codeEx({
      slug: 'tracker-challenge',
      title: 'Challenge: the workspace service',
      difficulty: 3,
      prompt:
        'Export `createTracker(db, { now, newToken })` for an empty `node:sqlite` database with foreign keys on (`now()` is a clock, `newToken()` returns a fresh random token string). Every mutation runs in one transaction and rolls back on error.\n\n' +
        '- `init()`: create every table and index from both lessons of this module.\n' +
        '- `addUser(id, email)`; `createWorkspace(id, name, plan, ownerId)`: insert the workspace and the owner membership.\n' +
        "- Authorization for the methods below uses the role matrix (`'not a member'` / `'forbidden'`, checked first).\n" +
        "- `invite(wsId, actorId, email, role)` (needs `member:invite`): refuse with `'plan limit reached'` if members + 1 would exceed the plan's member limit; otherwise store the invite (hashed token, `expires_at = now() + 7 days` = 604800000 ms) and return the raw token.\n" +
        "- `accept(token, userId)`: as in `acceptInvite` (`'invalid invite'`, `'invite expired'`, `'wrong account'`, `'already member'`; also `'plan limit reached'` if the workspace filled up since), with the `member.join` activity row. Returns `{ workspaceId, role }`.\n" +
        "- `createProject(wsId, actorId, projectId, name)` (needs `project:create`, plan limit `'plan limit reached'`).\n" +
        "- `createTask(wsId, actorId, projectId, title)` (needs `task:create`): insert with `created_by = actorId` and activity `task.create`, entity `task`, data `{ title }`. Returns the task id.\n" +
        "- `moveTask(wsId, actorId, taskId, status)` (needs `task:update` and the ownership rule from `canEditTask`, else `'forbidden'`; another tenant's task is `'not found'`): update plus `task.status` activity `{ from, to }`. Returns `true`, or `false` for a no-op.\n" +
        '- `feed(wsId, actorId, limit)` (needs `read`): the newest `limit` activity rows as `[{ verb, actorId, entityId, data }]` (data parsed).',
      starter: S('createTracker(db, { now, newToken })'),
      solution:
        ROLE_FN + '\n' +
        LIMITS_FN + '\n' +
        code`
          import { createHash } from 'node:crypto';
          const sha = (s) => createHash('sha256').update(s).digest('hex');
          const WEEK = 604800000;
          export function createTracker(db, { now, newToken }) {
            const tx = (fn) => {
              db.exec('BEGIN IMMEDIATE');
              try {
                const result = fn();
                db.exec('COMMIT');
                return result;
              } catch (err) {
                db.exec('ROLLBACK');
                throw err;
              }
            };
            const authorize = (wsId, userId, action) => {
              const row = db.prepare('SELECT role FROM memberships WHERE workspace_id = ? AND user_id = ?').get(wsId, userId);
              if (!row) throw new Error('not a member');
              if (!can(row.role, action)) throw new Error('forbidden');
              return row.role;
            };
            const limitOf = (wsId, resource) => PLAN_LIMITS[db.prepare('SELECT plan FROM workspaces WHERE id = ?').get(wsId).plan][resource];
            const countOf = (table, wsId) => db.prepare('SELECT COUNT(*) AS n FROM ' + table + ' WHERE workspace_id = ?').get(wsId).n;
            const full = (wsId, table, resource) => {
              const limit = limitOf(wsId, resource);
              return limit !== null && countOf(table, wsId) + 1 > limit;
            };
            const log = (wsId, actorId, verb, entity, entityId, data) =>
              db
                .prepare('INSERT INTO activity(workspace_id, actor_id, verb, entity, entity_id, data, at) VALUES (?, ?, ?, ?, ?, ?, ?)')
                .run(wsId, actorId, verb, entity, String(entityId), JSON.stringify(data), now());
            return {
              init() {
                db.exec(
                  "CREATE TABLE workspaces(id TEXT PRIMARY KEY, name TEXT NOT NULL, plan TEXT NOT NULL DEFAULT 'free' CHECK(plan IN ('free','pro','enterprise'))); " +
                    'CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE); ' +
                    "CREATE TABLE memberships(workspace_id TEXT NOT NULL REFERENCES workspaces(id), user_id TEXT NOT NULL REFERENCES users(id), role TEXT NOT NULL CHECK(role IN ('owner','admin','member','viewer')), PRIMARY KEY(workspace_id, user_id)); " +
                    'CREATE TABLE projects(workspace_id TEXT NOT NULL REFERENCES workspaces(id), id TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY(workspace_id, id)); ' +
                    "CREATE TABLE tasks(id INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id TEXT NOT NULL, project_id TEXT NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo','doing','done')), assignee TEXT REFERENCES users(id), created_by TEXT NOT NULL REFERENCES users(id), FOREIGN KEY(workspace_id, project_id) REFERENCES projects(workspace_id, id)); " +
                    'CREATE INDEX tasks_ws_status ON tasks(workspace_id, status); ' +
                    'CREATE TABLE activity(id INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id TEXT NOT NULL REFERENCES workspaces(id), actor_id TEXT NOT NULL, verb TEXT NOT NULL, entity TEXT NOT NULL, entity_id TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL); ' +
                    'CREATE INDEX activity_ws ON activity(workspace_id, id); ' +
                    "CREATE TABLE invites(id INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id TEXT NOT NULL REFERENCES workspaces(id), email TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','member','viewer')), token_hash TEXT NOT NULL UNIQUE, invited_by TEXT NOT NULL, expires_at INTEGER NOT NULL, accepted_at INTEGER);",
                );
              },
              addUser(id, email) {
                db.prepare('INSERT INTO users VALUES (?, ?)').run(id, email.trim().toLowerCase());
              },
              createWorkspace(id, name, plan, ownerId) {
                tx(() => {
                  db.prepare('INSERT INTO workspaces VALUES (?, ?, ?)').run(id, name, plan);
                  db.prepare("INSERT INTO memberships VALUES (?, ?, 'owner')").run(id, ownerId);
                });
              },
              invite(wsId, actorId, email, role) {
                return tx(() => {
                  authorize(wsId, actorId, 'member:invite');
                  if (full(wsId, 'memberships', 'members')) throw new Error('plan limit reached');
                  const token = newToken();
                  db.prepare('INSERT INTO invites(workspace_id, email, role, token_hash, invited_by, expires_at) VALUES (?, ?, ?, ?, ?, ?)').run(
                    wsId,
                    email.trim().toLowerCase(),
                    role,
                    sha(token),
                    actorId,
                    now() + WEEK,
                  );
                  return token;
                });
              },
              accept(token, userId) {
                return tx(() => {
                  const inv = db.prepare('SELECT id, workspace_id, email, role, expires_at, accepted_at FROM invites WHERE token_hash = ?').get(sha(token));
                  if (!inv || inv.accepted_at !== null) throw new Error('invalid invite');
                  if (inv.expires_at <= now()) throw new Error('invite expired');
                  const user = db.prepare('SELECT email FROM users WHERE id = ?').get(userId);
                  if (!user || user.email !== inv.email) throw new Error('wrong account');
                  if (db.prepare('SELECT 1 FROM memberships WHERE workspace_id = ? AND user_id = ?').get(inv.workspace_id, userId)) throw new Error('already member');
                  if (full(inv.workspace_id, 'memberships', 'members')) throw new Error('plan limit reached');
                  db.prepare('INSERT INTO memberships VALUES (?, ?, ?)').run(inv.workspace_id, userId, inv.role);
                  db.prepare('UPDATE invites SET accepted_at = ? WHERE id = ?').run(now(), inv.id);
                  log(inv.workspace_id, userId, 'member.join', 'user', userId, { role: inv.role });
                  return { workspaceId: inv.workspace_id, role: inv.role };
                });
              },
              createProject(wsId, actorId, projectId, name) {
                tx(() => {
                  authorize(wsId, actorId, 'project:create');
                  if (full(wsId, 'projects', 'projects')) throw new Error('plan limit reached');
                  db.prepare('INSERT INTO projects VALUES (?, ?, ?)').run(wsId, projectId, name);
                });
              },
              createTask(wsId, actorId, projectId, title) {
                return tx(() => {
                  authorize(wsId, actorId, 'task:create');
                  const r = db.prepare('INSERT INTO tasks(workspace_id, project_id, title, created_by) VALUES (?, ?, ?, ?)').run(wsId, projectId, title, actorId);
                  const id = Number(r.lastInsertRowid);
                  log(wsId, actorId, 'task.create', 'task', id, { title });
                  return id;
                });
              },
              moveTask(wsId, actorId, taskId, status) {
                return tx(() => {
                  const role = authorize(wsId, actorId, 'task:update');
                  const task = db.prepare('SELECT status, assignee, created_by FROM tasks WHERE workspace_id = ? AND id = ?').get(wsId, taskId);
                  if (!task) throw new Error('not found');
                  const owns = task.assignee === actorId || task.created_by === actorId;
                  if (!(role === 'owner' || role === 'admin' || (role === 'member' && owns))) throw new Error('forbidden');
                  if (task.status === status) return false;
                  db.prepare('UPDATE tasks SET status = ? WHERE workspace_id = ? AND id = ?').run(status, wsId, taskId);
                  log(wsId, actorId, 'task.status', 'task', taskId, { from: task.status, to: status });
                  return true;
                });
              },
              feed(wsId, actorId, limit) {
                authorize(wsId, actorId, 'read');
                return db
                  .prepare('SELECT verb, actor_id, entity_id, data FROM activity WHERE workspace_id = ? ORDER BY id DESC LIMIT ?')
                  .all(wsId, limit)
                  .map((r) => ({ verb: r.verb, actorId: r.actor_id, entityId: r.entity_id, data: JSON.parse(r.data) }));
              },
            };
          }
        `,
      tests: [
        t('invite, accept, work, feed', `${DB} assert.equal(typeof mod.createTracker, 'function', 'export createTracker'); let clock = 0; let n = 0; const tr = mod.createTracker(db, { now: () => clock, newToken: () => 'tok' + (++n) }); tr.init(); for (const u of ['ana', 'ben', 'cat', 'dan']) tr.addUser(u, u + '@x.io'); tr.createWorkspace('acme', 'Acme', 'free', 'ana'); const tok = tr.invite('acme', 'ana', 'BEN@x.io', 'member'); assert.equal(tok, 'tok1'); assert.ok(!JSON.stringify(plain(db.prepare('SELECT * FROM invites').all())).includes('tok1'), 'store only the hash'); clock = 10; assert.deepStrictEqual(tr.accept('tok1', 'ben'), { workspaceId: 'acme', role: 'member' }); assert.throws(() => tr.accept('tok1', 'ben'), /invalid invite/); tr.createProject('acme', 'ana', 'web', 'Web'); const t1 = tr.createTask('acme', 'ben', 'web', 'Login'); const t2 = tr.createTask('acme', 'ana', 'web', 'Billing'); assert.equal(tr.moveTask('acme', 'ben', t1, 'doing'), true); assert.equal(tr.moveTask('acme', 'ben', t1, 'doing'), false); assert.throws(() => tr.moveTask('acme', 'ben', t2, 'done'), /forbidden/, 'members edit only their own tasks'); assert.equal(tr.moveTask('acme', 'ana', t2, 'done'), true); assert.deepStrictEqual(plain(tr.feed('acme', 'ben', 3)), [{ verb: 'task.status', actorId: 'ana', entityId: String(t2), data: { from: 'todo', to: 'done' } }, { verb: 'task.status', actorId: 'ben', entityId: String(t1), data: { from: 'todo', to: 'doing' } }, { verb: 'task.create', actorId: 'ana', entityId: String(t2), data: { title: 'Billing' } }]); assert.equal(count('activity', "verb = 'member.join'"), 1);`),
        t('authorization, limits and tenants', `${DB} let clock = 0; let n = 0; const tr = mod.createTracker(db, { now: () => clock, newToken: () => 'tok' + (++n) }); tr.init(); for (const u of ['ana', 'ben', 'cat', 'dan', 'eve']) tr.addUser(u, u + '@x.io'); tr.createWorkspace('acme', 'Acme', 'free', 'ana'); tr.createWorkspace('globex', 'Globex', 'pro', 'eve'); tr.createProject('globex', 'eve', 'web', 'Web'); const secret = tr.createTask('globex', 'eve', 'web', 'Secret'); assert.throws(() => tr.feed('globex', 'ana', 5), /not a member/); assert.throws(() => tr.moveTask('acme', 'ana', secret, 'done'), /not found/); const v = tr.invite('acme', 'ana', 'dan@x.io', 'viewer'); tr.accept(v, 'dan'); assert.throws(() => tr.createTask('acme', 'dan', 'web', 'x'), /forbidden/); assert.throws(() => tr.invite('acme', 'dan', 'cat@x.io', 'member'), /forbidden/); const a = tr.invite('acme', 'ana', 'ben@x.io', 'member'); const b = tr.invite('acme', 'ana', 'cat@x.io', 'member'); tr.accept(a, 'ben'); assert.throws(() => tr.invite('acme', 'ana', 'eve@x.io', 'member'), /plan limit reached/); assert.throws(() => tr.accept(b, 'cat'), /plan limit reached/); ${USABLE} assert.equal(count('memberships', "workspace_id = 'acme'"), 3); assert.throws(() => tr.accept(b, 'eve'), /wrong account/); tr.createProject('acme', 'ana', 'p1', 'P1'); tr.createProject('acme', 'ana', 'p2', 'P2'); assert.throws(() => tr.createProject('acme', 'ana', 'p3', 'P3'), /plan limit reached/); const late = tr.invite('globex', 'eve', 'ana@x.io', 'admin'); clock = 604800000; assert.throws(() => tr.accept(late, 'ana'), /invite expired/); ${USABLE} assert.equal(count('projects', "workspace_id = 'acme'"), 2);`),
        t("enterprise has no limits, members move only their own tasks, and the feed is newest first", `${DB} let clock = 5; let n = 0; const tr = mod.createTracker(db, { now: () => clock, newToken: () => 'k' + (++n) }); tr.init(); for (const u of ['ana', 'ben', 'cat', 'dan', 'eve']) tr.addUser(u, u + '@x.io'); tr.createWorkspace('big', 'Big', 'enterprise', 'ana'); for (const u of ['ben', 'cat', 'dan', 'eve']) tr.accept(tr.invite('big', 'ana', u + '@x.io', 'member'), u); assert.equal(count('memberships', "workspace_id = 'big'"), 5, 'enterprise has no member limit'); for (const p of ['p1', 'p2', 'p3']) tr.createProject('big', 'ana', p, p); const t = tr.createTask('big', 'ben', 'p3', 'Mine'); assert.equal(tr.moveTask('big', 'ben', t, 'done'), true); assert.throws(() => tr.moveTask('big', 'cat', t, 'todo'), /forbidden/); assert.throws(() => tr.moveTask('big', 'ben', 999, 'todo'), /not found/); assert.deepStrictEqual(plain(tr.feed('big', 'eve', 2)), [{ verb: 'task.status', actorId: 'ben', entityId: String(t), data: { from: 'todo', to: 'done' } }, { verb: 'task.create', actorId: 'ben', entityId: String(t), data: { title: 'Mine' } }]); assert.equal(tr.feed('big', 'eve', 100).filter((a) => a.verb === 'member.join').length, 4);`),
      ],
      hints: [
        'Helpers: tx(fn), authorize(wsId, userId, action), full(wsId, table, resource) and log(...) for activity rows.',
        'Authorize first, then load scoped rows, then check limits, then write.',
        'Reuse the role table, the plan table and SHA-256 hashing from the earlier exercises.',
      ],
      skills: ['system-design', 'authorization'],
      explanation:
        'A multi-tenant SaaS backend is mostly this: every operation authorizes against the workspace from the session, reads and writes only that tenant\'s rows, enforces plan quotas inside the transaction, and writes an audit row alongside each change. Invites close the loop with single-use, hashed, email-bound tokens.',
    }),
    codeEx({
      slug: 'downgrade-plan',
      title: 'Downgrade only when usage fits',
      reviewOf: ref(M, 'activity-invites-limits', 'tracker-challenge'),
      prompt:
        SEED_DOC +
        '\n\nPlan limits (restated):\n\n' +
        LIMITS_DOC +
        "\n\nA customer wants to move to a cheaper plan. Export `changePlan(db, { workspaceId, plan })`, in one transaction: throw `Error('not found')` for an unknown workspace and `Error('unknown plan')` for a plan not in the table. Count members and projects; if either exceeds the new plan's limit, change nothing and return `{ ok: false, over: { members, projects } }` where each value is how many must be removed (0 if within the limit). Otherwise update the plan and return `{ ok: true, over: { members: 0, projects: 0 } }`.",
      starter: S('changePlan(db, { workspaceId, plan })'),
      solution:
        LIMITS_FN + '\n' +
        code`
          export function changePlan(db, { workspaceId, plan }) {
            db.exec('BEGIN IMMEDIATE');
            try {
              if (!db.prepare('SELECT 1 FROM workspaces WHERE id = ?').get(workspaceId)) throw new Error('not found');
              if (!Object.hasOwn(PLAN_LIMITS, plan)) throw new Error('unknown plan');
              const usage = {
                members: db.prepare('SELECT COUNT(*) AS n FROM memberships WHERE workspace_id = ?').get(workspaceId).n,
                projects: db.prepare('SELECT COUNT(*) AS n FROM projects WHERE workspace_id = ?').get(workspaceId).n,
              };
              const over = {};
              for (const k of ['members', 'projects']) {
                const limit = PLAN_LIMITS[plan][k];
                over[k] = limit === null ? 0 : Math.max(0, usage[k] - limit);
              }
              const ok = over.members === 0 && over.projects === 0;
              if (ok) db.prepare('UPDATE workspaces SET plan = ? WHERE id = ?').run(plan, workspaceId);
              db.exec('COMMIT');
              return { ok, over };
            } catch (err) {
              db.exec('ROLLBACK');
              throw err;
            }
          }
        `,
      tests: [
        t('refuses an over-limit downgrade', `${TR} assert.equal(typeof mod.changePlan, 'function', 'export changePlan'); db.exec("UPDATE workspaces SET plan = 'pro' WHERE id = 'acme'"); assert.deepStrictEqual(mod.changePlan(db, { workspaceId: 'acme', plan: 'free' }), { ok: false, over: { members: 1, projects: 0 } }); assert.equal(db.prepare("SELECT plan FROM workspaces WHERE id = 'acme'").get().plan, 'pro'); db.exec("DELETE FROM memberships WHERE workspace_id = 'acme' AND user_id = 'dan'"); assert.deepStrictEqual(mod.changePlan(db, { workspaceId: 'acme', plan: 'free' }), { ok: true, over: { members: 0, projects: 0 } }); assert.equal(db.prepare("SELECT plan FROM workspaces WHERE id = 'acme'").get().plan, 'free');`),
        t('upgrades and errors', `${TR} assert.deepStrictEqual(mod.changePlan(db, { workspaceId: 'acme', plan: 'enterprise' }), { ok: true, over: { members: 0, projects: 0 } }); db.exec("INSERT INTO projects VALUES ('globex', 'a', 'A'), ('globex', 'b', 'B')"); assert.deepStrictEqual(mod.changePlan(db, { workspaceId: 'globex', plan: 'free' }), { ok: false, over: { members: 0, projects: 1 } }); assert.throws(() => mod.changePlan(db, { workspaceId: 'zz', plan: 'free' }), /not found/); assert.throws(() => mod.changePlan(db, { workspaceId: 'acme', plan: 'gold' }), /unknown plan/); ${USABLE}`),
        t("both limits can be over at once, and a fitting downgrade applies", `${TR} db.exec("INSERT INTO projects VALUES ('acme', 'p3', 'P3'), ('acme', 'p4', 'P4'); INSERT INTO memberships VALUES ('acme', 'eve', 'member'), ('acme', 'fay', 'member'); UPDATE workspaces SET plan = 'pro' WHERE id = 'acme'"); assert.deepStrictEqual(mod.changePlan(db, { workspaceId: 'acme', plan: 'free' }), { ok: false, over: { members: 3, projects: 2 } }); assert.equal(db.prepare("SELECT plan FROM workspaces WHERE id = 'acme'").get().plan, 'pro'); assert.deepStrictEqual(mod.changePlan(db, { workspaceId: 'acme', plan: 'pro' }), { ok: true, over: { members: 0, projects: 0 } }); assert.deepStrictEqual(mod.changePlan(db, { workspaceId: 'globex', plan: 'free' }), { ok: true, over: { members: 0, projects: 0 } }); assert.equal(db.prepare("SELECT plan FROM workspaces WHERE id = 'globex'").get().plan, 'free');`),
      ],
      hints: ['Compute usage for both resources inside the transaction.', 'over = max(0, usage - limit), with null meaning unlimited.'],
      skills: ['rate-limiting', 'sql-transactions'],
      explanation:
        'Downgrades are where quota systems get awkward: the tenant already has more than the new plan allows. Refusing with a precise "remove 1 member" is friendlier and safer than silently deleting data or leaving the tenant over quota in a way every later check has to special-case.',
    }),
    writtenEx({
      slug: 'design-tenant-isolation',
      title: 'Design doc: tenant isolation for the tracker',
      format: 'project',
      difficulty: 2,
      skills: ['system-design', 'authorization'],
      prompt: code`
        The tracker has grown to 5,000 workspaces on one Postgres database. Last month a support engineer found that \`GET /tasks/:id\` returned another company's task when given its id; the handler queried \`WHERE id = $1\`. Leadership asks for a one-page design that makes cross-tenant leaks structurally unlikely and keeps one 4-million-task customer from slowing everyone else down.

        Write the design: where the tenant id comes from, how queries are scoped, what the schema enforces, how you would test for leaks, how authorization and invites fit in, and what you would do about the large tenant. This application cannot inspect or run your design; self-assess honestly against the rubric and leave unmet items unchecked.
      `,
      starter: 'Tenant identity:\n\nQuery scoping:\n\nSchema guarantees:\n\nTesting for leaks:\n\nRoles, invites, audit:\n\nThe large tenant:\n',
      solution: code`
        Tenant identity: the workspace id comes only from the authenticated session (the URL slug is checked against the user's memberships); request bodies and query strings never choose the tenant.
        Query scoping: handlers receive a repository created per request with the workspace id captured in a closure; every method adds WHERE workspace_id = ?. A CI lint flags SQL touching tenant tables without workspace_id. As a backstop, enable Postgres row-level security with a policy on current_setting('app.workspace_id'), set per transaction by the repository layer.
        Schema guarantees: composite keys (workspace_id, id) on projects and composite foreign keys from tasks, comments and attachments, so a cross-tenant reference cannot be stored; every index leads with workspace_id.
        Testing for leaks: a shared test suite seeds two tenants with colliding ids and asserts that every repository method and every GET/PUT/DELETE route returns 404 for the other tenant's ids; the same suite runs against new endpoints automatically by iterating the route table.
        Roles, invites, audit: authorization goes through one can(role, action) matrix per workspace plus ownership rules; invites store sha256 of a random token, expire, are single-use and bound to an email; every change writes an activity row in the same transaction, which doubles as the audit log for incidents like this one.
        The large tenant: tenant-first indexes keep small tenants' queries off the big tenant's rows; per-tenant rate limits and plan quotas cap bursts; monitor each tenant's share of rows and query time, and when one exceeds a threshold move it to its own database (routing by workspace id), which the tenant-first key design makes possible without changing queries.
        Rollout: fix the leaking handler today, add the leak test suite, then migrate handlers to the repository behind a lint that fails CI.
      `,
      rubric: rubric([
        ['session-tenant', 'States that the tenant id comes from the authenticated session, never from client-controlled input.'],
        ['central-scoping', 'Centralizes scoping in a repository (or row-level security) rather than per-handler discipline.'],
        ['schema-enforced', 'Uses composite keys/foreign keys and tenant-first indexes so the database enforces tenant consistency.'],
        ['leak-tests', 'Describes tests that seed two tenants and assert 404 for cross-tenant ids across all routes.'],
        ['auth-invites-audit', 'Covers a role matrix with ownership, hashed single-use invites, and an activity/audit trail written atomically.'],
        ['noisy-neighbor', 'Addresses the large tenant with tenant-first indexes, quotas or rate limits, monitoring, and a path to isolate it.'],
      ]),
      hints: ['Start from the bug: which layer should have made WHERE id = $1 impossible?', 'Think about what the database can enforce even if code is wrong.'],
      explanation:
        'Tenant isolation is defense in depth: identity from the session, scoping in one layer, constraints in the schema, and tests that actively try to leak. The noisy-neighbor half reuses partitioning ideas from System Design Fundamentals, because tenant-first keys are what make moving a whale to its own database practical.',
    }),
  ],
);

export default module_(M, 'Case study: multi-tenant project tracker', [tenancy, activity]);
