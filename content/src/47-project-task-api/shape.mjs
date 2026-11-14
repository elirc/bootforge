import { lesson, quiz, writtenEx, traceStateEx, reviewEx, retrieve, code } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';
import { drill } from './_pack.mjs';

// Wave 15 core shape for "Task API: lesson pack" (c18). The course is the reading list for the real `bf` task-api
// project (/projects/task-api): every lesson ends with the project step it prepares, and a new lesson prepares step 11
// (projects-ordering). Also: one explain-back per lesson, retrievals of the fullstack-crud hub ideas and of the other
// owner ideas these lessons used to re-teach, one core new-format item per module, stronger tests for the mutation
// survivors, and explicit core picks. The practice lab is cut (course spec).

const C = 'project-task-api';
const STEP = (id, title) => `[task-api, step: ${title}](/projects/task-api?step=${id})`;

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, starter: '', difficulty: 2, tier: 'core', skills: ['crud-design'] });

// ---------------------------------------------------------------- project step per lesson

const STEPS = {
  'domain-model/task-model': [['create-read', 'Create and read tasks']],
  'domain-model/validation': [['validation', 'Validation and one error format']],
  'domain-model/status-rules': [['update', 'PATCH and optimistic concurrency']],
  'persistence/schema': [['schema', 'Schema and migrations']],
  'persistence/repository': [['create-read', 'Create and read tasks']],
  'handlers/create-read': [['create-read', 'Create and read tasks']],
  'handlers/update-delete': [['update', 'PATCH and optimistic concurrency'], ['delete', 'Delete, soft delete and restore']],
  'handlers/routing-errors': [['validation', 'Validation and one error format']],
  'auth-ownership/authentication': [['auth', 'Sign-in, sessions and ownership']],
  'auth-ownership/ownership': [['auth', 'Sign-in, sessions and ownership']],
  'lists-tests/list-queries': [['list', 'List with filters, sorting and cursor pages']],
  'lists-tests/api-tests': [['tests', 'Write the tests']],
  'lists-tests/projects-ordering': [['projects-ordering', 'Projects and ordered tasks']],
};
const stepSection = (steps) => `
### Build it in the project

This lesson prepares ${steps.map(([id, title]) => STEP(id, title)).join(' and ')}. The exercises here practise the pieces one at a time; the project step puts them in a real Express and SQLite app, checked by \`bf check\`.
`;

// ---------------------------------------------------------------- explain-backs

export const EXPLAIN_BACKS = {
  'domain-model/task-model': explain({
    slug: 'explain-pure-core',
    title: 'Explain: why the task rules are plain functions',
    prompt: 'In 2–3 sentences, explain why the task rules (normalizing, defaults, status changes) live in plain functions with no I/O, and what those functions take instead of reading the clock or the database themselves.',
    solution: 'The rules are plain functions that take their inputs, including an injected `now` and the new id, and return new task objects. With no database or clock inside, they are fast to test with exact values and the same code serves handlers, scripts and tests. The handler stays thin: parse, call the rule, save, respond.',
    rubric: [
      { id: 'pure', label: 'Says the rules take inputs (including now and id) and return new objects, with no I/O.' },
      { id: 'why-test', label: 'Says why: exact, fast tests and reuse by handlers, scripts and tests.' },
      { id: 'thin-handler', label: 'Says the handler stays thin around the pure core.' },
    ],
    hints: ['What would a test need to control if `makeTask` called `Date.now()` itself?'],
    explanation: 'A pure core with an injected clock is the "functional core, imperative shell" shape. Every later lesson in this pack builds on it: the repository and handlers wrap these rules without changing them.',
  }),
  'domain-model/validation': explain({
    slug: 'explain-collect-errors',
    title: 'Explain: validate once, report every error',
    prompt: 'In 2–3 sentences, explain where the task API validates a request body, what it returns when several fields are wrong, and why it collects all the errors instead of stopping at the first.',
    solution: 'The body is validated once at the boundary, before any rule or query runs, and turned into a clean value or a list of field errors. When several fields are wrong, the API answers one 422 with every field error, so the client can show them all at once instead of fixing one per round trip. Unknown fields are reported too.',
    rubric: [
      { id: 'boundary', label: 'Validates once at the boundary, before rules or queries.' },
      { id: 'all-errors', label: 'Returns one 422 listing every field error (unknown fields included).' },
      { id: 'why-all', label: 'Says why: the client fixes everything in one round trip.' },
    ],
    hints: ['How many requests does a form with three mistakes need if the API reports one error at a time?'],
    explanation: 'Collecting errors is a small code change with a big UX effect, and it keeps the error format the same for every endpoint, which the routing lesson turns into one error-mapping layer.',
  }),
  'domain-model/status-rules': explain({
    slug: 'explain-transition-table',
    title: 'Explain: status as a transition table',
    prompt: 'In 2–3 sentences, explain how the task API decides whether a status change is allowed, what it answers for an illegal move, and why one table beats if statements spread across handlers.',
    solution: 'A transition table lists the allowed moves for each status, for example todo to doing and doing to done, and one function checks a move against it. An illegal move is an expected outcome: the handler answers 409 with a clear code instead of crashing. One table enforces the rule everywhere and can also tell the UI which buttons to show.',
    rubric: [
      { id: 'table', label: 'Describes a table of allowed moves checked by one function.' },
      { id: 'status', label: 'Answers 409 (an expected outcome, not a crash) for an illegal move.' },
      { id: 'why-one', label: 'Says why: one rule everywhere, and the UI can read the same table.' },
    ],
    hints: ['Where would you change the rules if "done" may go back to "todo" next month?'],
    explanation: 'A state machine in data is easy to read, test and change. Spread across if statements it drifts: one endpoint allows a move another forbids.',
  }),
  'persistence/schema': explain({
    slug: 'explain-constraints',
    title: 'Explain: invariants in the schema',
    prompt: 'In 2–3 sentences, explain which task rules the schema enforces itself (give two), and why they belong in the database when the API already validates input.',
    solution: 'The schema enforces NOT NULL titles, a CHECK that status is one of todo, doing or done, a foreign key from tasks to users with cascade, and a composite key on task_tags. The API validates too, but scripts, future endpoints and bugs can skip the validator; constraints make the database refuse bad data whichever code path writes it.',
    rubric: [
      { id: 'examples', label: 'Names at least two constraints (NOT NULL, CHECK, foreign key, unique or composite key).' },
      { id: 'why-defense', label: 'Says why: other code paths can skip the validator, the database cannot be skipped.' },
      { id: 'layers', label: 'Keeps API validation for good messages and the schema as the last line.' },
    ],
    hints: ['What happens when a one-off script inserts tasks directly?'],
    explanation: 'Validation gives friendly messages; constraints give guarantees. A real API needs both, and the project step checks the constraints by writing bad rows directly.',
  }),
  'persistence/repository': explain({
    slug: 'explain-repository',
    title: 'Explain: what the repository returns',
    prompt: 'In 2–3 sentences, explain what a task repository method takes and returns, how it builds its SQL, and why handlers never see raw rows.',
    solution: 'Each method takes domain values, runs SQL with bound `?` parameters (never string concatenation), and returns a domain task with ownerId, dueDate and a tags array, or null when it is missing. Handlers never see snake_case rows or SQL, so storage can change without touching them, and injection has no way in.',
    rubric: [
      { id: 'contract', label: 'Returns mapped domain objects (or null), not raw rows.' },
      { id: 'params', label: 'Builds SQL with bound parameters only.' },
      { id: 'why-boundary', label: 'Says why: handlers stay independent of storage, and injection is closed off.' },
    ],
    hints: ['What would every handler need to know if the repository returned raw rows?'],
    explanation: 'The repository is the one place that knows table and column names. Keeping its contract in domain terms is what lets the project swap a fake repository in tests.',
  }),
  'handlers/create-read': explain({
    slug: 'explain-create-response',
    title: 'Explain: the create and read responses',
    prompt: 'In 2–3 sentences, describe what `POST /tasks` and `GET /tasks/:id` answer on success and on the common failures, and why the house conventions are fixed.',
    solution: 'A create answers 201 with a Location header and the new task; invalid input is a 422 with field errors; a read answers 200 with the task, 400 for a malformed id, and 404 when the task is missing or belongs to someone else. Fixed conventions let one client error handler and one test helper cover every endpoint.',
    rubric: [
      { id: 'create', label: 'Create: 201 with Location and the task; 422 with field errors.' },
      { id: 'read', label: 'Read: 200; 400 for a bad id; 404 for missing or not yours.' },
      { id: 'why-fixed', label: 'Says why: one client handler and one test helper work everywhere.' },
    ],
    hints: ['Which header tells the client where the new task lives?'],
    explanation: 'The status codes come from the HTTP course; this pack fixes them as house rules so every handler in the project answers the same way.',
  }),
  'handlers/update-delete': explain({
    slug: 'explain-version-guard',
    title: 'Explain: guarding an update with a version',
    prompt: 'In 2–3 sentences, explain how a PATCH carries the version the client read, what happens when the version is stale, and which bug this prevents.',
    solution: 'The client sends the version it read (in the body or If-Match), and the update runs WHERE id = ? AND version = ?, bumping the version. If another save got there first, no row matches and the API answers 409 with the current version, so the client can reload or merge. This prevents lost updates where the last writer silently wins.',
    rubric: [
      { id: 'carry', label: 'The request carries the version that was read.' },
      { id: 'stale', label: 'A stale version matches no row and answers 409 (with the current version).' },
      { id: 'why-lost', label: 'Says why: it prevents silent lost updates when two clients edit the same task.' },
    ],
    hints: ['Two tabs both load version 3. What does the second save do without a version check?'],
    explanation: 'Optimistic concurrency costs one column and one WHERE condition. Without it, the project\'s two-tab check fails: the second save erases the first.',
  }),
  'handlers/routing-errors': explain({
    slug: 'explain-error-layer',
    title: 'Explain: one error-mapping layer',
    prompt: 'In 2–3 sentences, explain how the task API turns thrown errors into responses, what a client sees for an unexpected error, and why this lives in one place.',
    solution: 'Handlers throw or return errors with a status and a code, and one wrapper maps them to the house shape { error: { code, message } }. Known 4xx errors keep their status and code; anything else becomes a generic 500, with the details logged. One layer means one format for every route and no stack traces leaking to clients.',
    rubric: [
      { id: 'one-layer', label: 'One wrapper (middleware) maps errors to the { error: { code, message } } shape.' },
      { id: 'unexpected', label: 'Unexpected errors become a generic 500; details are logged, not sent.' },
      { id: 'why-one', label: 'Says why: one format everywhere and no leaked internals.' },
    ],
    hints: ['What would a client see if each handler wrote its own error JSON?'],
    explanation: 'The error layer is where consistency and safety meet: the client parses one shape, and the logs keep what the client must not see.',
  }),
  'auth-ownership/authentication': explain({
    slug: 'explain-authn-middleware',
    title: 'Explain: authenticate once',
    prompt: 'In 2–3 sentences, explain where the task API checks the session token, what the handlers read afterwards, and why the token is stored hashed.',
    solution: 'One middleware reads the Bearer token, looks up the hash of it in the sessions table, checks expiry, and attaches req.user, or answers 401. Handlers trust req.user.id and never a user id from the body or query. Only a hash of each token is stored, so a leaked sessions table cannot be used to sign in as anyone.',
    rubric: [
      { id: 'middleware', label: 'One middleware checks the token and expiry, then sets req.user or answers 401.' },
      { id: 'trust', label: 'Handlers use req.user.id, never a client-supplied user id.' },
      { id: 'why-hash', label: 'Says why tokens are hashed: a leaked table cannot be used to sign in.' },
    ],
    hints: ['What can an attacker do with a copy of a sessions table that stores raw tokens?'],
    explanation: 'Centralising authentication means one place to get it right. The project\'s auth step also rotates the session on sign-in, which the auth course explains.',
  }),
  'auth-ownership/ownership': explain({
    slug: 'explain-scoped-queries',
    title: 'Explain: ownership in the query',
    prompt: 'In 2–3 sentences, explain how the task API makes sure a user only reads or changes their own tasks, and what it answers for someone else\'s task.',
    solution: 'Every query includes the owner, for example WHERE id = ? AND owner_id = ?, including updates and deletes, so another user\'s task simply is not found. The API answers 404, not 403, so it does not reveal that the task exists. Shared tasks are checked in the same query through the shares table.',
    rubric: [
      { id: 'scoped', label: 'Scopes every query (including UPDATE and DELETE) by owner.' },
      { id: 'status', label: 'Answers 404 for another user\'s task.' },
      { id: 'why-404', label: 'Says why: 404 hides existence, and a scoped write cannot be bypassed by a later code change.' },
    ],
    hints: ['What does a 403 tell an attacker who is guessing task ids?'],
    explanation: 'A separate "load, then check owner" step is easy to forget in one handler. Putting the owner in the WHERE clause makes the safe behaviour the default.',
  }),
  'lists-tests/list-queries': explain({
    slug: 'explain-list-contract',
    title: 'Explain: the list endpoint contract',
    prompt: 'In 2–3 sentences, describe how `GET /tasks` handles filters, sorting and pages, and why it uses a cursor instead of an offset.',
    solution: 'Filters and the sort field are checked against allowlists and mapped to real columns, values go into placeholders, and the limit is capped. Pages use an opaque cursor of (created_at, id), so the next page starts strictly after the last row seen. An offset shifts when rows are inserted, which repeats or skips tasks between pages.',
    rubric: [
      { id: 'allowlist', label: 'Allowlists filter and sort fields; values stay in placeholders; the limit is capped.' },
      { id: 'cursor', label: 'Uses an opaque cursor on (created_at, id) with a unique tie-breaker.' },
      { id: 'why-cursor', label: 'Says why: offsets repeat or skip rows when data changes between pages.' },
    ],
    hints: ['A task is inserted while you read page 1. What does page 2 look like with OFFSET?'],
    explanation: 'The cursor and the allowlist come from the full-stack course; this lesson fixes them as the task API\'s contract, which the project\'s list step checks page by page.',
  }),
  'lists-tests/api-tests': explain({
    slug: 'explain-unhappy-tests',
    title: 'Explain: which API tests matter',
    prompt: 'In 2–3 sentences, explain what a good test for a task endpoint asserts, which unhappy paths every endpoint needs, and why.',
    solution: 'A good test calls the handler or the real HTTP route with a fresh database and asserts the status, the body and the side effect, such as the row being gone. Every endpoint needs its unhappy paths: 422 for bad input, 404 for another user\'s task, 409 for a stale version. Those paths are where real bugs and security holes hide.',
    rubric: [
      { id: 'asserts', label: 'Asserts status, body and the side effect, on a fresh database.' },
      { id: 'unhappy', label: 'Covers 422, 404 for not-yours, and 409 for a stale version.' },
      { id: 'why-unhappy', label: 'Says why: bugs and security holes live in the unhappy paths.' },
    ],
    hints: ['Which test would catch a handler that lets Ben delete Ana\'s task?'],
    explanation: 'Happy-path tests prove the demo works. The unhappy paths prove the contract, and the project\'s tests step checks that your suite catches planted bugs.',
  }),
  'lists-tests/projects-ordering': explain({
    slug: 'explain-restrict-preview',
    title: 'Explain: deleting a project that still has tasks',
    prompt: 'In 2–3 sentences, explain what `DELETE /projects/:id` does when the project still has tasks, what the dry-run preview returns, and why the API offers it.',
    solution: 'Tasks are restricted, not cascaded: deleting a project that still has tasks answers 409 project_not_empty with the counts of live and deleted tasks. A dry run (GET ?dryRun=delete) returns the same verdict and blockers without deleting anything, so the UI can explain why the button is disabled before the user clicks.',
    rubric: [
      { id: 'restrict', label: 'Restricts the delete: 409 project_not_empty with the blocking counts.' },
      { id: 'preview', label: 'Describes the dry run: same verdict and blockers, nothing deleted.' },
      { id: 'why-preview', label: 'Says why: the client can show the impact before the user acts.' },
    ],
    hints: ['What should a user see before they lose 40 tasks by accident?'],
    explanation: 'The delete policy is a per-relation decision (crud-relations); the preview is how the API makes that decision visible to the client.',
  }),
};

// ---------------------------------------------------------------- retrievals (owner ideas) with recaps

const RETRIEVE = {
  'domain-model/validation': {
    recap: 'Validation itself is taught in [HTTP: request validation](/lesson/http-rest/rest-and-urls/request-validation) and the full pipeline in [Full-stack: the validation pipeline](/lesson/fullstack-crud/integration/validation-pipeline). Here you apply it to the task model.',
    items: [
      retrieve('http-rest/rest-and-urls/validate-request-bodies', quiz({
        slug: 'quiz-retrieve-validate', title: 'Where does validation happen?', difficulty: 1,
        prompt: 'The React form already checks that the title is not empty. What should `POST /tasks` still do?',
        options: [
          'Trust the form, since the same team wrote both sides',
          'Validate it again: 422 with the field errors',
          'Check only the types, since the form checked the values',
          'Store the task and let the database reject bad rows',
        ],
        answer: 1,
        hints: ['Who else can send a request to the API?'],
        explanation: 'Anyone can call the API without the form (curl, scripts, an old app version). The server validates every request and returns all field errors at once; database constraints are the last line, not the first.',
        skills: ['crud-validation'],
      })),
      retrieve('fullstack-crud/integration/validate-at-the-edge', quiz({
        slug: 'quiz-retrieve-edge', title: 'One validation step', difficulty: 1,
        prompt: 'A team validates the task title in the handler, again in the service and again in the repository. What does the pipeline rule say?',
        options: [
          'Keep all three: more checks always mean safer data',
          'Validate once at the edge; later layers trust it',
          'Move every check into the repository, next to the SQL',
          'Drop validation and rely on the CHECK constraints',
        ],
        answer: 1,
        hints: ['What happens when the three copies disagree about the maximum length?'],
        explanation: 'One step at the edge sanitizes, coerces and validates against one spec and returns every field error; the rest of the code receives a clean value. Three copies drift apart. Constraints stay as the database\'s own guarantee.',
        skills: ['crud-validation'],
      })),
    ],
  },
  'domain-model/status-rules': {
    recap: 'Typed transition tables are taught in [TypeScript apps: type-safe state](/lesson/ts-apps/modeling/type-safe-state). Here the same table drives the task API\'s 409 answers.',
    items: [retrieve('ts-apps/modeling/legal-transitions-only', quiz({
      slug: 'quiz-retrieve-transitions', title: 'Where do the allowed moves live?', difficulty: 1,
      prompt: 'Which design keeps "which status can follow which" in one place?',
      options: [
        'An if statement in each handler that changes a status',
        'A `Record<Status, Status[]>` table, one checker',
        'A database trigger that rejects some status values',
        'A comment above the status column listing the moves',
      ],
      answer: 1,
      hints: ['Where would you change the rule if a new status is added?'],
      explanation: 'A transition table is data: one function checks a move against it, the UI can read it to show buttons, and the compiler can check it covers every status. If statements spread across handlers drift apart.',
      skills: ['state-machines'],
    }))],
  },
  'persistence/schema': {
    recap: 'Versioned migrations are taught in [Full-stack: migrations](/lesson/fullstack-crud/data-layer/migrations-thinking): ordered files recorded in a ledger, never edited once applied. The task schema here is the project\'s first migration.',
    items: [retrieve('fullstack-crud/data-layer/versioned-migrations', quiz({
      slug: 'quiz-retrieve-migrations', title: 'Changing a shipped schema', difficulty: 1,
      prompt: 'Migration 001 created `tasks` and has run in production. You need a `due_date` column. What do you do?',
      options: [
        'Edit 001 to add the column, then rerun it everywhere',
        'Add 002 that alters the table; never edit 001',
        'Drop and recreate the table with the new column',
        'Add the column by hand on each server',
      ],
      answer: 1,
      hints: ['Which databases have already recorded 001 as applied?'],
      explanation: 'Applied migrations are history: every database recorded 001 and will not run it again, so editing it creates databases with different schemas. A new, ordered migration moves every environment forward the same way.',
      skills: ['migrations'],
    }))],
  },
  'persistence/repository': {
    recap: 'The repository boundary is taught in [Full-stack: repositories](/lesson/fullstack-crud/data-layer/repositories): domain methods that copy rows in and out, so handlers never know the store. Here you build the task repository on real SQLite.',
    items: [retrieve('fullstack-crud/data-layer/repository-boundary', quiz({
      slug: 'quiz-retrieve-repo', title: 'What crosses the boundary?', difficulty: 1,
      prompt: 'A handler calls `repo.findById(7)` and then reads `row.owner_id`. What is wrong?',
      options: [
        'Nothing: snake_case is the usual SQL naming convention',
        'A raw row leaked; return a domain object instead',
        'The handler should run the SELECT itself instead',
        'findById should return every row so the handler can filter',
      ],
      answer: 1,
      hints: ['What breaks in the handler if the column is renamed?'],
      explanation: 'The repository\'s contract is in domain terms (`ownerId`, a tags array). A handler that reads `owner_id` depends on the table layout, so a schema change breaks code far from the SQL.',
      skills: ['repositories'],
    }))],
  },
  'handlers/update-delete': {
    recap: 'Version columns are taught in [Full-stack: transactions and consistency](/lesson/fullstack-crud/data-layer/transactions-and-consistency): UPDATE ... WHERE id = ? AND version = ? detects a lost update. Here you turn its result into the right response.',
    items: [retrieve('fullstack-crud/data-layer/transactions-and-versions', quiz({
      slug: 'quiz-retrieve-version-guard', title: 'Zero rows changed', difficulty: 1,
      prompt: '`UPDATE tasks SET title = ?, version = version + 1 WHERE id = ? AND version = ?` changes **0 rows**, and the task does exist. What happened?',
      options: [
        'The title was the same, so SQLite skipped the write',
        'Someone saved first; the client\'s version is stale',
        'The transaction was rolled back by a constraint',
        'The id was parsed as a string instead of a number',
      ],
      answer: 1,
      hints: ['Which part of the WHERE clause no longer matches?'],
      explanation: 'The row exists, so the version must have moved on: another save committed first. The handler answers 409 with the current version instead of silently overwriting it.',
      skills: ['optimistic-concurrency'],
    }))],
  },
  'auth-ownership/ownership': {
    recap: 'The middleware order is taught in [Express: auth middleware](/lesson/express-api/middleware-and-routing/auth-middleware) and owner-scoped SQL in [Full-stack: SQL CRUD integration](/lesson/fullstack-crud/data-layer/sql-crud-integration). This lesson adds sharing on top.',
    items: [
      retrieve('express-api/middleware-and-routing/authn-then-authz', quiz({
        slug: 'quiz-retrieve-authz', title: 'Who answers 401?', difficulty: 1,
        prompt: 'A request reaches `PATCH /tasks/9` with no session. Which layer answers, and with what?',
        options: [
          'The handler, with 404, because the task is not visible',
          'The auth middleware answers 401 first',
          'The repository, with 403, when the owner check fails',
          'The error layer, with 500, because req.user is undefined',
        ],
        answer: 1,
        hints: ['Authentication runs before authorization.'],
        explanation: 'Authentication middleware either sets req.user or stops the request with 401. Only then does authorization (here, the owner-scoped query) decide between the task and a 404.',
        skills: ['authorization'],
      })),
      retrieve('fullstack-crud/data-layer/owner-scoped-sql', quiz({
        slug: 'quiz-retrieve-scoped', title: 'The scoped delete', difficulty: 1,
        prompt: 'Which DELETE is safe for `DELETE /tasks/:id`?',
        options: [
          '`DELETE FROM tasks WHERE id = ?` after loading the task',
          '`DELETE FROM tasks WHERE id = ? AND owner_id = ?`, 404 on 0 rows',
          '`DELETE FROM tasks WHERE owner_id = ?` for the signed-in user',
          '`DELETE FROM tasks WHERE id = ?` inside a transaction',
        ],
        answer: 1,
        hints: ['Which statement stays safe if someone later removes the load?'],
        explanation: 'Scoping the write itself by owner makes it impossible to delete someone else\'s task, and zero changed rows maps to 404. A transaction does not add an owner check, and the third option deletes every task the user has.',
        skills: ['authorization'],
      })),
    ],
  },
  'lists-tests/list-queries': {
    recap: 'Cursor pagination is taught in [Full-stack: pagination](/lesson/fullstack-crud/api-patterns/pagination): keyset cursors on a unique sort key do not drift under inserts. Here you build the task list on it.',
    items: [retrieve('fullstack-crud/api-patterns/cursor-over-offset', quiz({
      slug: 'quiz-retrieve-cursor', title: 'Why a cursor?', difficulty: 1,
      prompt: 'Page 1 of `GET /tasks?limit=20` is shown. Two new tasks are created. With `?offset=20`, what can page 2 show?',
      options: [
        'Exactly the next 20 tasks, since offsets count from the start',
        'Two tasks again from page 1, because every row shifted',
        'An error, because the total changed between requests',
        'Only the two new tasks, since they are the newest',
      ],
      answer: 1,
      hints: ['Where do the new rows land in the sort order?'],
      explanation: 'New rows earlier in the order push everything down, so the offset now points two rows earlier and page 2 repeats them. A keyset cursor says "after (created_at, id)", which does not move when rows are inserted.',
      skills: ['pagination'],
    }))],
  },
};

// ---------------------------------------------------------------- the new lesson: projects and ordered tasks

const planSol = code`
  export function planProjectDelete(project, tasks) {
    const own = tasks.filter((t) => t.projectId === project.id);
    const live = own.filter((t) => t.deletedAt === null).length;
    const deleted = own.length - live;
    return { action: 'delete', allowed: own.length === 0, blockers: { tasks: live, deletedTasks: deleted } };
  }`;

const scopedSol = code`
  export function findProjectTask(repo, userId, projectId, taskId) {
    const project = repo.getProject(projectId);
    if (!project || project.ownerId !== userId) return { status: 404, body: { error: { code: 'not_found', message: 'project not found' } } };
    const task = repo.getTask(taskId);
    if (!task || task.projectId !== projectId) return { status: 404, body: { error: { code: 'not_found', message: 'task not found' } } };
    return { status: 200, body: task };
  }`;

const P = (id, ownerId) => ({ id, ownerId, name: `P${id}` });
const T = (id, projectId, deletedAt = null) => ({ id, projectId, title: `T${id}`, deletedAt });
const FAKE = (projects, tasks) => `const repo = { getProject: (id) => (${JSON.stringify(projects)}).find((p) => p.id === id) ?? null, getTask: (id) => (${JSON.stringify(tasks)}).find((t) => t.id === id) ?? null };`;

export const projectsOrdering = lesson('projects-ordering', 'Projects and Ordered Tasks', `
## Tasks that belong to a project

Step 11 of the project adds **projects**: each task can belong to one, tasks inside a project have a manual order, and a project cannot be deleted while it still has tasks. Two ideas are taught in depth later, in the CRUD relations course; here is what the project needs from them. Children are always read and changed **through their parent** ([scoped children](/lesson/crud-relations/parent-child/scoped-children)): \`/projects/3/tasks/7\` loads task 7 only if it belongs to project 3, which belongs to you. Manual order uses **fractional rank keys** ([rank keys](/lesson/crud-relations/ordering/rank-keys)), so "move after X" changes one row.

This lesson adds the task-api angle: what the routes look like, and how the delete policy shows itself to the client.

### The routes

\`\`\`text
POST   /projects                         create
GET    /projects/:id?dryRun=delete       preview a delete: { action, allowed, blockers }
DELETE /projects/:id                     204, or 409 project_not_empty
POST   /projects/:id/tasks               create a task inside the project
GET    /projects/:id/tasks/:taskId       404 unless the task is in that project (and the project is yours)
POST   /projects/:id/tasks/:taskId/move  { after, version } → a new rank between two neighbours
\`\`\`

The old \`/tasks\` routes keep working unchanged: existing clients do not break.

### Restrict, and say why before the click

Deleting a project could cascade to its tasks, orphan them, or refuse. For tasks, losing work silently is the worst outcome, so the policy is **restrict**: \`DELETE\` answers **409 \`project_not_empty\`** with the blocking counts. The same verdict is available as a **dry run** (\`GET /projects/3?dryRun=delete\`):

\`\`\`json
{ "action": "delete", "allowed": false, "blockers": { "tasks": 4, "deletedTasks": 1 } }
\`\`\`

The UI can show "4 tasks still in this project" and disable the button before the user acts. Count and delete happen in one \`BEGIN IMMEDIATE\` transaction, so a task created in between cannot slip through.

### Common mistakes

- Fetching \`/tasks/7\` by id alone and forgetting to check that it belongs to project 3.
- Answering 403 for someone else's project, which reveals that it exists. It is a 404.
- Recomputing the whole order (renumbering every task) on each move instead of one rank between two neighbours.
`, [
  quiz({
    slug: 'quiz-parent-scope', title: 'The wrong parent', difficulty: 1,
    prompt: 'Task 7 belongs to project 5. A client requests `GET /projects/3/tasks/7` (project 3 is also theirs). What should the API answer?',
    options: [
      '200 with task 7, since the user owns both projects',
      '404: task 7 is not a child of project 3',
      '301 redirect to /projects/5/tasks/7',
      '409, because the project id conflicts with the task',
    ],
    answer: 1,
    hints: ['Children are loaded through their parent.'],
    explanation: 'The URL says "task 7 of project 3", and there is no such child. Loading through the parent (WHERE id = ? AND project_id = ?) answers 404 and keeps every nested route honest; a redirect would confirm where the task lives.',
    skills: ['crud-relations'],
  }),
  quiz({
    slug: 'quiz-rank-move', title: 'Moving one task', difficulty: 1,
    prompt: 'Tasks in a project have ranks `a`, `m` and `t`. The user drags the last task between the first two. With fractional rank keys, what changes?',
    options: [
      'Every task gets a new integer position from 1 to 3',
      'Only the moved task: it gets a key between `a` and `m`',
      'The first two tasks swap their keys with the moved one',
      'Nothing is stored; the order is computed in the browser',
    ],
    answer: 1,
    hints: ['What is special about the space between two string keys?'],
    explanation: 'There is always a key between two others (such as `g` between `a` and `m`), so a move writes one row. Integer positions would renumber neighbours, and concurrent moves would collide.',
    skills: ['crud-relations'],
  }),
  quiz({
    slug: 'quiz-delete-policy', title: 'Which delete policy?',
    prompt: 'A project still holds 12 tasks. The product owner says "users must never lose tasks by accident". What should `DELETE /projects/:id` do?',
    options: [
      'Cascade: delete the project and its 12 tasks in one transaction',
      'Restrict: answer 409 with the counts that block the delete',
      'Set null: keep the tasks and clear their projectId',
      'Soft-delete the project and hide the tasks from lists',
    ],
    answer: 1,
    hints: ['Which policy cannot lose a task?'],
    explanation: 'Restrict refuses the delete and says why (409 with the blockers), and the dry run shows the same before the click. Cascade loses the tasks; set-null quietly moves them out of the project; a soft delete hides them, which users experience as loss.',
    skills: ['crud-relations'],
  }),
  drill({
    slug: 'plan-project-delete', title: 'The delete preview', difficulty: 2, tier: 'core',
    prompt: 'Export `planProjectDelete(project, tasks)`. `tasks` is every task row (any project); a task with `deletedAt !== null` is soft-deleted. Return `{ action: "delete", allowed, blockers: { tasks, deletedTasks } }`, where `tasks` counts the project\'s live tasks, `deletedTasks` its soft-deleted ones, and `allowed` is true only when the project has no tasks of either kind.',
    fn: 'planProjectDelete', params: 'project, tasks', sol: planSol,
    cases: [
      [[P(3, 1), [T(1, 3), T(2, 3, 50), T(3, 4)]], { action: 'delete', allowed: false, blockers: { tasks: 1, deletedTasks: 1 } }],
      [[P(3, 1), []], { action: 'delete', allowed: true, blockers: { tasks: 0, deletedTasks: 0 } }],
      [[P(3, 1), [T(1, 4), T(2, 5)]], { action: 'delete', allowed: true, blockers: { tasks: 0, deletedTasks: 0 } }],
      [[P(3, 1), [T(1, 3, 10), T(2, 3, 20)]], { action: 'delete', allowed: false, blockers: { tasks: 0, deletedTasks: 2 } }],
      [[P(7, 2), [T(1, 7), T(2, 7), T(3, 7), T(4, 1)]], { action: 'delete', allowed: false, blockers: { tasks: 3, deletedTasks: 0 } }],
    ],
    hints: ['Filter to the project first, then split live and soft-deleted.', 'Soft-deleted tasks still block: they can be restored.'],
    why: 'The preview is pure: the route computes it from the same rows the DELETE checks, inside one transaction. Soft-deleted tasks block too, because restoring them would need their project; the fourth case checks that.',
    skills: ['crud-relations'],
  }),
  drill({
    slug: 'find-project-task', title: 'A task through its project', difficulty: 2, tier: 'core',
    prompt: 'Export `findProjectTask(repo, userId, projectId, taskId)` for `GET /projects/:id/tasks/:taskId`. `repo.getProject(id)` and `repo.getTask(id)` return an object or `null`. Return `{ status: 200, body: task }` only when the project exists, belongs to `userId`, and the task\'s `projectId` is `projectId`. Otherwise return `{ status: 404, body: { error: { code: "not_found", message } } }` with message `"project not found"` (missing or not yours) or `"task not found"`.',
    fn: 'findProjectTask', params: 'repo, userId, projectId, taskId', sol: scopedSol,
    starter: 'export function findProjectTask(repo, userId, projectId, taskId) {\n  // your code here\n}\n',
    cases: [],
    hints: ['Check the parent first, then the child against the parent.'],
    why: 'Each check closes one hole: someone else\'s project, a task from another project, and a missing task. All three answer 404, so nothing leaks about which ids exist.',
    skills: ['crud-relations', 'authorization'],
    extraTests: [
      { name: 'returns the task through its own project', code: `${FAKE([P(3, 1), P(5, 1)], [T(7, 3), T(8, 5)])}\nassert.deepStrictEqual(mod.findProjectTask(repo, 1, 3, 7), { status: 200, body: ${JSON.stringify(T(7, 3))} });` },
      { name: 'a task of another project is a 404', code: `${FAKE([P(3, 1), P(5, 1)], [T(7, 3), T(8, 5)])}\nassert.deepStrictEqual(mod.findProjectTask(repo, 1, 3, 8), { status: 404, body: { error: { code: 'not_found', message: 'task not found' } } });` },
      { name: 'someone else\'s project is a 404, not a 403', code: `${FAKE([P(3, 2)], [T(7, 3)])}\nassert.deepStrictEqual(mod.findProjectTask(repo, 1, 3, 7), { status: 404, body: { error: { code: 'not_found', message: 'project not found' } } });` },
      { name: 'missing project and missing task', code: `${FAKE([P(3, 1)], [])}\nassert.equal(mod.findProjectTask(repo, 1, 9, 7).body.error.message, 'project not found');\nassert.equal(mod.findProjectTask(repo, 1, 3, 7).body.error.message, 'task not found');` },
    ],
  }),
]);

// ---------------------------------------------------------------- core new-format items (one per module)

const NEW_CORE = {
  'domain-model/status-rules': await traceStateEx({
    slug: 'trace-transitions', title: 'Trace: four status changes', tier: 'core', skills: ['state-machines'],
    code: code`
      const TRANSITIONS = { todo: ['doing'], doing: ['todo', 'done'], done: ['doing'] };
      let task = { status: 'todo', version: 1 };
      const log = [];
      for (const to of ['done', 'doing', 'done', 'todo']) {
        if (!TRANSITIONS[task.status].includes(to)) { log.push('409 ' + task.status + '->' + to); continue; }
        task = { ...task, status: to, version: task.version + 1 };
        log.push('200 v' + task.version);
      }
      console.log(log);
    `,
    probes: { 5: ['to', 'task.status', 'task.version'] },
    end: ['log'],
    ask: [{ line: 5, visit: 3 }, { end: true }],
    hints: ['A rejected move changes nothing, not even the version.'],
    explanation: 'todo cannot jump to done (409, version unchanged), doing and then done are allowed (versions 2 and 3), and done cannot go back to todo. The table, not the order of if statements, decides every answer.',
  }),
  'persistence/repository': reviewEx({
    slug: 'review-update-task', title: 'Review: a repository update', tier: 'core', skills: ['repositories'],
    prompt: 'A teammate wrote `updateTask` for the repository. Flag every problem and tag it.',
    code: code`
      export function updateTask(db, id, changes, version) {
        const sets = Object.keys(changes).filter((k) => k !== 'tags').map((k) => k + " = '" + changes[k] + "'").join(', ');
        db.exec('UPDATE tasks SET ' + sets + ', version = version + 1 WHERE id = ' + id);
        db.prepare('DELETE FROM task_tags WHERE task_id = ?').run(id);
        for (const tag of changes.tags ?? []) db.prepare('INSERT INTO task_tags(task_id, tag) VALUES (?, ?)').run(id, tag);
        return db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
      }
    `,
    issues: [
      { match: `k + " = '" + changes[k]`, category: 'security', note: 'Values (and column names) are pasted into SQL: injection. Map allowed fields to columns and bind values with `?`.' },
      { match: "', version = version + 1 WHERE id = ' + id", category: 'bug', note: 'The `version` argument is never checked, so a stale save overwrites a newer one. Add `AND version = ?` and treat 0 changed rows as a conflict.' },
      { match: "db.prepare('DELETE FROM task_tags WHERE task_id = ?')", category: 'bug', note: 'The task update and the tag rewrite are separate writes with no transaction: a failure in between leaves a task with no tags. Wrap them in one transaction.' },
      { match: "return db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);", category: 'naming', note: 'It returns the raw snake_case row without tags, leaking the table layout to callers. Return the mapped domain task.' },
    ],
    hints: ['Read it as an attacker, then as two users saving at once, then as a caller.'],
    explanation: 'Every repository write needs the same four things: bound parameters, the version guard, one transaction for multi-step writes, and a domain object out. Missing any one shows up as a security hole, a lost update, half-written data, or a handler coupled to the schema.',
  }),
  'handlers/update-delete': reviewEx({
    slug: 'review-patch-if-match', title: 'Review: "support If-Match on PATCH"', tier: 'core', skills: ['optimistic-concurrency'],
    prompt: 'This PR adds If-Match support to `PATCH /tasks/:id`. Flag every problem it introduces and tag it.',
    before: code`
      export const patchTask = ({ repo }) => (req, res) => {
        const id = parseId(req.params.id);
        if (!id) return res.status(400).json({ error: { code: 'bad_id', message: 'id must be a positive integer' } });
        const task = repo.get(id);
        if (!task || task.ownerId !== req.user.id) return res.status(404).json({ error: { code: 'not_found', message: 'task not found' } });
        const result = repo.update(id, req.body, req.body.version);
        return sendRepoResult(res, result);
      };
    `,
    after: code`
      export const patchTask = ({ repo }) => (req, res) => {
        const id = parseId(req.params.id);
        if (!id) return res.status(400).json({ error: { code: 'bad_id', message: 'id must be a positive integer' } });
        const task = repo.get(id);
        if (!task) return res.status(404).json({ error: { code: 'not_found', message: 'task not found' } });
        if (task.ownerId !== req.user.id) return res.status(403).json({ error: { code: 'forbidden', message: 'not your task' } });
        const expected = Number(req.get('If-Match'));
        const result = repo.update(id, req.body, expected || task.version);
        return sendRepoResult(res, result);
      };
    `,
    issues: [
      { match: 'status(403)', category: 'security', note: 'A 403 tells the caller the task exists. Another user\'s task is a 404 in this API.' },
      { match: "Number(req.get('If-Match'))", category: 'bug', note: 'An ETag is quoted (`"4"`), so `Number` gives NaN. Strip the quotes and reject a malformed value with 400.' },
      { match: 'expected || task.version', category: 'bug', note: 'Falling back to the version just loaded makes every save "current": the precondition is silently skipped and lost updates come back. Missing or bad versions must not pass.' },
    ],
    hints: ['What does `Number(\'"4"\')` return?', 'Which version does the fallback compare against?'],
    explanation: 'The guard only works if the version comes from what the client read. Any fallback to the server\'s own current version turns optimistic locking off without a single failing happy-path test.',
  }),
  'auth-ownership/authentication': reviewEx({
    slug: 'review-authenticate', title: 'Review: a quick authenticate()', tier: 'core', skills: ['sessions'],
    prompt: 'A teammate rewrote `authenticate` "to make it simpler". Flag every problem and tag it.',
    code: code`
      export function authenticate(db, header, clock) {
        const token = header.replace('Bearer ', '');
        const row = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
        if (!row) return { error: 'invalid_token' };
        if (row.expires_at < clock.now()) return { error: 'expired_token' };
        console.log('authenticated', token, row.user_id);
        return { user: { id: row.user_id } };
      }
    `,
    issues: [
      { match: "header.replace('Bearer ', '')", category: 'bug', note: 'A missing header crashes, `bearer` in lower case is not accepted, and a header with no scheme passes as a token. Parse with a case-insensitive pattern and reject anything else.' },
      { match: "WHERE token = ?", category: 'security', note: 'Raw tokens are stored and compared, so a leaked sessions table signs anyone in. Store and look up a SHA-256 hash of the token.' },
      { match: 'row.expires_at < clock.now()', category: 'bug', note: 'A session that expires exactly now still works, and expired rows are never deleted. Use `<=` and delete the row.' },
      { match: "console.log('authenticated', token", category: 'security', note: 'Logging the token copies a live credential into every log store. Log the user id only.' },
    ],
    hints: ['Look at what is stored, what is logged, and what happens at the boundaries.'],
    explanation: 'Authentication bugs hide in "simplifications": the parsing that tolerates too much, the stored secret, the off-by-one expiry and the debug log. Each one here is a real incident pattern.',
  }),
  'lists-tests/api-tests': testEx({
    slug: 'test-can-transition-bugs', title: 'Write the tests that catch these regressions', tier: 'core', subject: 'transitions.js',
    prompt: 'Three regressions in `canTransition` reached production last quarter. Write `node:test` tests against the module below that would have caught all three. Your tests must pass on the correct version.',
    implementation: "const TRANSITIONS = { todo: ['doing'], doing: ['todo', 'done'], done: ['doing'] };\nexport function canTransition(from, to) {\n  return Object.hasOwn(TRANSITIONS, from) && TRANSITIONS[from].includes(to);\n}\n",
    bugs: [
      { name: 'allows every move', replace: ['Object.hasOwn(TRANSITIONS, from) && TRANSITIONS[from].includes(to)', 'true'] },
      { name: 'crashes on an unknown status', replace: ['Object.hasOwn(TRANSITIONS, from) && ', ''] },
      { name: 'done can jump back to todo', replace: ["done: ['doing']", "done: ['doing', 'todo']"] },
    ],
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { canTransition } from './transitions.js';
      test('allowed moves', () => {
        assert.equal(canTransition('todo', 'doing'), true);
        assert.equal(canTransition('doing', 'done'), true);
        assert.equal(canTransition('done', 'doing'), true);
      });
      test('illegal moves are refused', () => {
        assert.equal(canTransition('todo', 'done'), false);
        assert.equal(canTransition('done', 'todo'), false);
      });
      test('an unknown status is refused, not a crash', () => {
        assert.equal(canTransition('archived', 'todo'), false);
      });
    `,
    explanation: 'Testing only the allowed moves lets "allow everything" pass. The unhappy paths (an illegal move, an unknown status) are what pin the rule down, the same way the API tests need their 422, 404 and 409 cases.',
  }),
};

// ---------------------------------------------------------------- core picks, cuts, stronger tests

export const CORE_CODE = {
  'domain-model/task-model': ['normalize-title', 'duplicate-task'],
  'domain-model/validation': ['validate-title', 'validate-signup'],
  'domain-model/status-rules': ['can-transition', 'diff-tasks'],
  'persistence/schema': ['create-tasks-table', 'seed-database'],
  'persistence/repository': ['insert-task', 'user-repo'],
  'handlers/create-read': ['parse-id', 'signup-handler'],
  'handlers/update-delete': ['delete-handler', 'bulk-complete-handler'],
  'handlers/routing-errors': ['match-path', 'run-pipeline'],
  'auth-ownership/authentication': ['parse-bearer', 'require-auth'],
  'auth-ownership/ownership': ['can-access', 'share-handler'],
  'lists-tests/list-queries': ['parse-list-query', 'page-by-due-date'],
  'lists-tests/api-tests': ['test-delete-handler'],
};

const row = (fn, args, expect) => ({
  name: `${fn}(${args.map((a) => JSON.stringify(a)).join(', ')}) → ${JSON.stringify(expect)}`.slice(0, 300),
  input: args,
  code: `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\nassert.deepStrictEqual(mod.${fn}(...${JSON.stringify(args)}), ${JSON.stringify(expect)});`,
});
const frozen = (fn, args, expect) => ({
  name: `${fn} leaves its (frozen) input unchanged`,
  input: args,
  code: `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\nconst deepFreeze = (v) => { if (v && typeof v === 'object') { Object.values(v).forEach(deepFreeze); Object.freeze(v); } return v; };\nconst args = deepFreeze(${JSON.stringify(args)});\nlet got;\nassert.doesNotThrow(() => { got = mod.${fn}(...args); }, 'do not modify the input: work on a copy');\nassert.deepStrictEqual(got, ${JSON.stringify(expect)});`,
});
/** A test that re-uses an existing test's setup: everything before `marker` in test `from`, then `body`. */
const fromSetup = (name, from, marker, body) => (ex) => {
  const base = ex.tests[from].code;
  const at = base.indexOf(marker);
  if (at < 0) throw new Error(`${C}: setup marker not found in ${ex.id}: ${marker}`);
  return { name, code: `${base.slice(0, at)}${body}` };
};
const D2000 = 'd'.repeat(2000);
const Q100 = 'q'.repeat(100);

export const EXTRA_TESTS = {
  'domain-model/task-model/sort-tasks': [() => frozen('sortTasks', [[{ id: 1, priority: 'low', dueDate: null }, { id: 2, priority: 'high', dueDate: null }]], [{ id: 2, priority: 'high', dueDate: null }, { id: 1, priority: 'low', dueDate: null }])],
  'domain-model/task-model/make-task': [() => ({ name: 'makeTask copies the tags and leaves a frozen input alone', code: "assert.equal(typeof mod.makeTask, 'function', 'export a function named makeTask');\nconst input = Object.freeze({ title: 'Plan', tags: Object.freeze(['work']) });\nconst t = mod.makeTask(input, { id: 1, ownerId: 1, now: 5 });\nassert.notStrictEqual(t.tags, input.tags, 'copy the tags array');\nassert.deepStrictEqual(input.tags, ['work']);" })],
  'domain-model/task-model/duplicate-task': [fromSetup('a second task copies its own fields', 1, "const src = task({ tags: ['a'] });", "const src = task({ id: 7, ownerId: 2, title: 'Pay rent', priority: 'low', tags: [], dueDate: null, version: 3, status: 'doing' }); const got = mod.duplicateTask(src, { id: 11, now: 900 }); assert.equal(got.id, 11); assert.equal(got.ownerId, 2); assert.equal(got.title, 'Pay rent (copy)'); assert.equal(got.priority, 'low'); assert.equal(got.status, 'todo'); assert.equal(got.createdAt, 900); assert.equal(got.version, 1); assert.equal(got.dueDate, null);")],
  'domain-model/validation/validate-tags': [() => row('validateTags', ['abcdefg'], 'tags must be an array'), () => row('validateTags', [['a', 'b', 'c', 'd', 'e']], null)],
  'domain-model/validation/validate-new-task': [() => ({ name: 'a description of exactly 2000 characters is allowed', code: `assert.equal(typeof mod.validateNewTask, 'function', 'export a function named validateNewTask');\nassert.deepStrictEqual(mod.validateNewTask({ title: 'x', description: ${JSON.stringify(D2000)} }), { ok: true, value: { title: 'x', description: ${JSON.stringify(D2000)} } });` })],
  'domain-model/validation/validate-signup': [() => row('validateSignup', [{ email: 'a@x.com', name: 'A' }], { ok: true, value: { email: 'a@x.com', name: 'A' } })],
  'lists-tests/list-queries/parse-list-query': [() => row('parseListQuery', [{ q: 'a' }], { ok: true, value: { sort: 'createdAt', order: 'asc', limit: 20, q: 'a' } }), () => ({ name: 'q of exactly 100 characters is allowed', code: `assert.equal(typeof mod.parseListQuery, 'function', 'export a function named parseListQuery');\nassert.deepStrictEqual(mod.parseListQuery({ q: ${JSON.stringify(Q100)} }), { ok: true, value: { sort: 'createdAt', order: 'asc', limit: 20, q: ${JSON.stringify(Q100)} } });` })],
  'handlers/update-delete/bulk-complete-handler': [fromSetup('exactly 50 ids is allowed', 0, 'const res = mkRes();', "const ids = Array.from({ length: 50 }, (_, i) => i + 100); const res = mkRes(); await mod.makeBulkComplete({ repo, clock: makeClock(70) })({ method: 'POST', body: { ids }, headers: {} }, res); assert.equal(res.statusCode, 200, '50 ids is the maximum, not over it'); assert.equal(res.body.notFound.length, 50);")],
  'handlers/routing-errors/safe-handler': [fromSetup('client errors at the edges of 4xx keep their status', 2, 'const h = mod.safeHandler(', "for (const status of [400, 499]) { const h = mod.safeHandler(() => { throw Object.assign(new Error('nope'), { status, code: 'edge' }); }, () => {}); const res = mkRes(); await h({}, res); assert.equal(res.statusCode, status); assert.equal(res.body.error.code, 'edge'); }")],
  'handlers/routing-errors/make-app': [fromSetup('405 with a single allowed method, and a 400 error keeps its status', 0, 'const app = mod.makeApp(', "const app = mod.makeApp([{ method: 'GET', path: '/x', handler: (req, res) => res.json(1) }, { method: 'GET', path: '/bad', handler: () => { throw Object.assign(new Error('bad id'), { status: 400, code: 'invalid_id' }); } }], () => {}); const r1 = mkRes(); await app.handle({ method: 'POST', path: '/x', headers: {} }, r1); assert.equal(r1.statusCode, 405); assert.equal(r1.headers.allow, 'GET'); const r2 = mkRes(); await app.handle({ method: 'GET', path: '/bad', headers: {} }, r2); assert.equal(r2.statusCode, 400); assert.equal(r2.body.error.code, 'invalid_id');")],
  'auth-ownership/authentication/authenticate': [fromSetup('exactly one day left is not extended', 3, "addSession(1, 'tok-ana', 86400000 + 1000);", "addSession(1, 'tok-ana', 2000 + 86400000); mod.authenticate(db, 'Bearer tok-ana', makeClock(2000)); assert.equal(db.prepare('SELECT expires_at FROM sessions').get().expires_at, 2000 + 86400000, 'only sessions with less than a day left slide');")],
  'lists-tests/list-queries/cursor-codec': [() => ({ name: 'id 1 is a valid cursor id', code: "assert.equal(typeof mod.decodeCursor, 'function', 'export a function named decodeCursor');\nassert.deepStrictEqual(mod.decodeCursor(Buffer.from('[5,1]').toString('base64url')), { createdAt: 5, id: 1 });" })],
  'lists-tests/list-queries/list-page': [fromSetup('orders by created_at, not by id; cursor id 1 is valid and id 0 is not', 2, "ins(1, 1, 'a', { createdAt: 10 });", "ins(1, 1, 'a', { createdAt: 30 }); ins(2, 1, 'b', { createdAt: 10 }); ins(3, 1, 'c', { createdAt: 20 }); const enc = (v) => Buffer.from(JSON.stringify(v)).toString('base64url'); assert.deepStrictEqual(mod.listPage(db, 1, { limit: 5 }).data.map((x) => x.id), [2, 3, 1]); assert.deepStrictEqual(mod.listPage(db, 1, { limit: 5, cursor: enc([10, 1]) }).data.map((x) => x.id), [2, 3, 1]); assert.deepStrictEqual(mod.listPage(db, 1, { cursor: enc([10, 0]) }), { error: 'invalid_cursor' });")],
  'lists-tests/api-tests/fake-clock': [() => ({ name: 'setting the current time again is allowed', code: "assert.equal(typeof mod.makeFakeClock, 'function', 'export a function named makeFakeClock');\nconst c = mod.makeFakeClock(100); c.set(100); assert.equal(c.now(), 100); c.set(101); assert.equal(c.now(), 101);" })],
};

/** Applies everything above (mutates and returns the course). Call after adding the new lesson. */
export function applyCoreShape(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    if (NEW_CORE[key]) l.exercises = [...l.exercises, NEW_CORE[key]];
    for (const slug of CORE_CODE[key] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex || ex.type !== 'code') throw new Error(`${C}: no code exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    const eb = EXPLAIN_BACKS[key];
    if (eb) {
      const at = l.exercises.findIndex((e) => e.type === 'code' && e.tier === 'core');
      l.exercises.splice(at < 0 ? l.exercises.length : at, 0, eb);
    }
    const r = RETRIEVE[key];
    if (r) {
      l.exercises = [...r.items, ...l.exercises];
      l.explanation = l.explanation.replace(/^(\s*## [^\n]*\n)/, `$1\n${r.recap}\n`);
    }
    if (STEPS[key]) l.explanation = `${l.explanation.trimEnd()}\n${stepSection(STEPS[key])}`;
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra.map((make) => make(ex))]; used.add(`${key}/${ex.id}`); }
    }
  }
  const missing = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (missing.length) throw new Error(`${C}: extra tests for unknown exercises: ${missing.join(', ')}`);
  return course;
}
