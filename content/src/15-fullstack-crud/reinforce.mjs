// Wave 15 round 2 (c07r): reinforcement pass for fullstack-crud (rv-reinforce-a 4.8, 5 row 15).
//   - retrieval openers (`retrieve()`) plus a two-sentence recap at the start of the lessons that build on an idea
//     owned by an earlier course (http-rest, express-api, sql-data, arrays-objects);
//   - the warm-up bridge items mapped to their prerequisite ideas;
//   - core items for the hub ideas this course owns (cursor pagination, ETag/If-Match and idempotency keys,
//     repository, owner-scoped SQL, migrations, the validation pipeline) and for layers-tested-at-seams;
//   - links to the real project steps added in wave 15 (task-api projects-ordering, inventory-api alerts-outbox and
//     supplier-webhooks, ship-it zero-downtime-migration).
// withReinforce(module) runs after withCore (so it sees the explain-backs and the "Build it for real" section).
// Unknown slugs throw.
import { fnEx, codeEx, quiz, reviewEx, retrieve, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { testEx } from '../_testing.mjs';

const API = (step, title) => `[task-api, step: ${title}](/projects/task-api?step=${step})`;
const INV = (step, title) => `[inventory-api, step: ${title}](/projects/inventory-api?step=${step})`;
const SHIP = (step, title) => `[ship-it, step: ${title}](/projects/ship-it?step=${step})`;

// ---------------------------------------------------------------- new items

const preconditionStatus = fnEx({
  slug: 'precondition-status',
  title: 'ETag preconditions: 304 for reads, 412 for writes',
  tier: 'core',
  skills: ['http-semantics', 'data-integrity'],
  prompt: code`
    Export \`preconditionStatus(req, currentEtag)\`. \`req\` is \`{ method, headers }\` (method in upper case, header names in lower case). \`currentEtag\` is the quoted ETag of the resource as it is now, or \`null\` when the resource does not exist.

    - \`GET\` or \`HEAD\` with an \`if-none-match\` header: return **304** when the header lists the current ETag; otherwise \`null\`.
    - \`PUT\`, \`PATCH\` or \`DELETE\` with an \`if-match\` header: return **412** when the header does **not** list the current ETag; otherwise \`null\`.
    - Anything else: \`null\` (the request goes ahead).

    A header can list several ETags separated by commas (\`"a", "b"\`): trim each one and compare exactly. \`*\` matches any existing resource, and nothing (not even \`*\`) matches a missing one.
  `,
  fn: 'preconditionStatus',
  cases: [
    { args: [{ method: 'GET', headers: { 'if-none-match': '"v2"' } }, '"v2"'], expect: 304 },
    { args: [{ method: 'GET', headers: { 'if-none-match': '"v1"' } }, '"v2"'], expect: null },
    { args: [{ method: 'HEAD', headers: { 'if-none-match': '"v1", "v2"' } }, '"v2"'], expect: 304 },
    { args: [{ method: 'GET', headers: { 'if-none-match': '*' } }, '"v2"'], expect: 304 },
    { args: [{ method: 'GET', headers: { 'if-none-match': '*' } }, null], expect: null },
    { args: [{ method: 'GET', headers: {} }, '"v2"'], expect: null },
    { args: [{ method: 'PUT', headers: { 'if-match': '"v2"' } }, '"v2"'], expect: null },
    { args: [{ method: 'PUT', headers: { 'if-match': '"v1"' } }, '"v2"'], expect: 412 },
    { args: [{ method: 'PATCH', headers: { 'if-match': '"v0" ,"v2"' } }, '"v2"'], expect: null },
    { args: [{ method: 'DELETE', headers: { 'if-match': '*' } }, '"v2"'], expect: null },
    { args: [{ method: 'DELETE', headers: { 'if-match': '*' } }, null], expect: 412 },
    { args: [{ method: 'PATCH', headers: {} }, '"v2"'], expect: null },
    { args: [{ method: 'POST', headers: { 'if-match': '"v1"' } }, '"v2"'], expect: null },
    { args: [{ method: 'PUT', headers: { 'if-none-match': '"v2"' } }, '"v2"'], expect: null },
  ],
  difficulty: 2,
  starter: 'export function preconditionStatus(req, currentEtag) {\n  // your code here\n}\n',
  solution: code`
    function lists(header, etag) {
      if (etag === null) return false;
      return header.split(',').map((v) => v.trim()).some((v) => v === '*' || v === etag);
    }

    export function preconditionStatus(req, currentEtag) {
      const { method, headers } = req;
      if ((method === 'GET' || method === 'HEAD') && headers['if-none-match'] !== undefined) {
        return lists(headers['if-none-match'], currentEtag) ? 304 : null;
      }
      if ((method === 'PUT' || method === 'PATCH' || method === 'DELETE') && headers['if-match'] !== undefined) {
        return lists(headers['if-match'], currentEtag) ? null : 412;
      }
      return null;
    }
  `,
  hints: [
    'Write one helper `lists(header, etag)`: split on commas, trim, and accept `*` or an exact match, but never for a missing resource.',
    'Reads ask "does the client already have this version?" (304 when yes). Writes ask "is the client editing this version?" (412 when no).',
  ],
  explanation:
    'One fingerprint guards both directions. On a read, a listed ETag means the client\'s copy is current, so 304 saves the body. On a write, an ETag that is no longer current means someone changed the resource after this client read it, so 412 refuses to overwrite their change: the HTTP form of the version check in the transactions lesson. `If-Match: *` on a missing resource fails on purpose: "only if it exists".',
});

const todoRowToDto = retrieve('arrays-objects/data-shaping/rows-to-dto', pureFnEx({
  slug: 'todo-row-to-dto',
  title: 'A SQLite row to the API shape',
  tier: 'core',
  skills: ['data-transformation'],
  prompt: code`
    SQLite returns todo rows as \`{ id, user_id, title, done, created_at, deleted_at }\`, with \`done\` stored as \`0\` or \`1\`. Export \`toTodoDto(row)\` returning exactly \`{ id, title, done, createdAt }\`:
    - \`done\` is a boolean (\`true\` only for \`1\`);
    - \`created_at\` is renamed to \`createdAt\`;
    - \`user_id\` and \`deleted_at\` are internal and left out.
    Build a new object; do not change \`row\`.
  `,
  fn: 'toTodoDto',
  cases: [
    { args: [{ id: 3, user_id: 1, title: 'Write spec', done: 1, created_at: '2026-01-05T10:00:00Z', deleted_at: null }], expect: { id: 3, title: 'Write spec', done: true, createdAt: '2026-01-05T10:00:00Z' } },
    { args: [{ id: 8, user_id: 2, title: 'Deploy', done: 0, created_at: '2026-02-01T08:30:00Z', deleted_at: null }], expect: { id: 8, title: 'Deploy', done: false, createdAt: '2026-02-01T08:30:00Z' } },
    { args: [{ id: 9, user_id: 2, title: 'Old idea', done: 0, created_at: '2025-12-31T23:59:59Z', deleted_at: '2026-01-02T00:00:00Z' }], expect: { id: 9, title: 'Old idea', done: false, createdAt: '2025-12-31T23:59:59Z' } },
  ],
  difficulty: 2,
  starter: 'export function toTodoDto(row) {\n  // your code here\n}\n',
  solution: code`
    export function toTodoDto(row) {
      return { id: row.id, title: row.title, done: row.done === 1, createdAt: row.created_at };
    }
  `,
  hints: ['Write the object literal field by field: the shape of the result is the API contract, so it should be visible in the code.'],
  explanation:
    'An explicit object literal is the whole technique from course 2: it picks, renames and converts, and anything you do not name (the owner id, the soft-delete stamp, one day a password hash) cannot leak. Spreading the row (`{ ...row, done: row.done === 1 }`) would ship `user_id` and `deleted_at` to every client. Every list and detail endpoint in this module ends with this mapper.',
}));

const reviewTodoSql = reviewEx({
  slug: 'review-todo-sql',
  title: 'Review: the todo repository\'s SQL',
  tier: 'core',
  skills: ['injection-defense', 'authorization'],
  prompt: 'A teammate wrote the SQL behind four todo endpoints. Every function receives the signed-in user\'s id. Flag each problem line and tag it; leave the correct lines alone.',
  code: code`
    export function renameTodo(db, userId, id, title) {
      const info = db.prepare('UPDATE todos SET title = ? WHERE id = ?').run(title, id);
      if (info.changes === 0) return null;
      return db.prepare('SELECT id, title, done FROM todos WHERE id = ? AND user_id = ?').get(id, userId);
    }

    export function searchTodos(db, userId, q) {
      return db.prepare(\`SELECT id, title, done FROM todos WHERE user_id = ? AND title LIKE '%\${q}%' ORDER BY id\`).all(userId);
    }

    export function listTodos(db, userId, limit) {
      return db.prepare('SELECT id, title, done FROM todos WHERE user_id = ? LIMIT ?').all(userId, limit);
    }

    export function deleteTodo(db, userId, id) {
      const info = db.prepare('DELETE FROM todos WHERE id = ? AND user_id = ?').run(id, userId);
      return info.changes > 0;
    }
  `,
  issues: [
    { match: "WHERE id = ?').run(title, id)", category: 'security', note: 'The UPDATE is not scoped by owner, so any signed-in user can rename anyone\'s todo by id. The SELECT after it is scoped, which hides the damage: the write already happened. Add `AND user_id = ?` to the UPDATE.' },
    { match: "LIKE '%${q}%'", category: 'security', note: 'The search term is pasted into the SQL text: SQL injection, and a title with an apostrophe breaks the query. Bind it: `title LIKE \'%\' || ? || \'%\'`.' },
    { match: 'user_id = ? LIMIT ?', category: 'bug', note: 'A list with LIMIT but no ORDER BY has no defined order, so pages can repeat or skip rows. Order by a unique key: `ORDER BY id`.' },
  ],
  explanation: 'Three rules cover most CRUD SQL bugs: scope every read and write by owner, bind every value, and order every list by a unique key. `deleteTodo` is the model to copy: scoped, parameterised, and it reports whether a row was really deleted, so the handler can answer 404.',
});

const LAYER_EXPLANATION = (body) => `${body} Knowing which layer owns a rule tells you where the fix goes and which test proves it: validation is tested with bodies, services with fake repositories, SQL against a real database, and the whole flow over HTTP.`;

const whichLayer = quiz({
  slug: 'quiz-which-layer',
  tier: 'core',
  title: 'Which layer owns this bug?',
  prompt: 'Bug report: `PATCH /todos/7` with `{ "title": "   " }` answers 200 and saves a blank title. Which layer owns the fix?',
  options: [
    'Validation at the edge: trim the title, then reject the blank one with a 422',
    'The repository: refuse to write a row whose title is blank, and return null',
    'The router: register PATCH before the auth middleware so that it runs first',
    'The React form: disable the Save button while the title field is blank',
  ],
  answer: 0,
  skills: ['crud-validation'],
  explanation: LAYER_EXPLANATION('Input rules belong to the validation step, which runs before the service and answers 422 with the field error. The form check is a nicety (any client can skip it), and a repository that silently returns null turns a client mistake into a confusing 404. A CHECK constraint in the schema is a good backstop, not the fix.'),
});

const whichLayerOwner = quiz({
  slug: 'quiz-which-layer-owner',
  tier: 'extra',
  title: 'Which layer owns this bug?',
  prompt: 'Bug report: Grace can read Ada\'s todo by guessing its id, `GET /todos/9`. Which layer owns the fix?',
  options: [
    'The data layer: the query must be scoped by owner, so the row is never found',
    'Validation: reject any id larger than the newest id the user created',
    'The React client: hide links to todos that the signed-in user does not own',
    'The auth middleware: answer 401 when the id in the URL is not the user\'s',
  ],
  answer: 0,
  skills: ['authorization'],
  explanation: LAYER_EXPLANATION('Ownership is a data rule: `WHERE id = ? AND user_id = ?` makes another user\'s row invisible, and the handler answers 404. Hiding links protects nobody, id arithmetic is not authorization, and the auth middleware only knows who the caller is: the caller is signed in, so 401 is the wrong answer.'),
});

const whichLayerConflict = quiz({
  slug: 'quiz-which-layer-conflict',
  tier: 'extra',
  title: 'Which layer owns this bug?',
  prompt: 'Bug report: two tabs edit the same todo; the second save silently overwrites the first. Which layer owns the fix?',
  options: [
    'The UPDATE: put the version the client read in its WHERE and report 0 rows as a 409',
    'Validation: reject a PATCH whose title is the same as the title already stored',
    'The router: answer 429 when two requests for one todo arrive close together',
    'The client: reload the whole page every few seconds so that both tabs stay current',
  ],
  answer: 0,
  skills: ['data-integrity'],
  explanation: LAYER_EXPLANATION('Only the database can decide atomically whether the row is still the version the client saw: `UPDATE ... WHERE id = ? AND version = ?` with `changes === 0` becomes a conflict that the service returns and the handler maps to 409. Polling narrows the window without closing it, and rate limiting is unrelated.'),
});

const SERVICE = code`
  const ok = (value) => ({ ok: true, value });
  const err = (code, message) => ({ ok: false, error: { code, message } });

  export function makeTodoService({ repo, now, idGen }) {
    return {
      create(title) {
        if (typeof title !== 'string' || title.trim() === '') return err('VALIDATION', 'title is required');
        const trimmed = title.trim();
        if (repo.findAll().some((t) => t.title === trimmed)) return err('CONFLICT', 'title already exists');
        const todo = { id: idGen(), title: trimmed, done: false, createdAt: now() };
        repo.insert(todo);
        return ok(todo);
      },
      get(id) {
        const todo = repo.findById(id);
        return todo ? ok(todo) : err('NOT_FOUND', 'todo ' + id + ' not found');
      },
    };
  }
`;

const testServiceSeam = testEx({
  slug: 'test-service-seam',
  title: 'Test the service at its seam',
  subject: 'todo-service.js',
  tier: 'core',
  difficulty: 2,
  skills: ['testing', 'dependency-injection'],
  prompt: 'The service sits between the handler and the repository. Test it at that seam: pass a small fake `repo` (an array with `findAll`, `findById` and `insert`), a fixed `now` and a fixed `idGen`. No HTTP and no database. Three regressions shipped before: blank titles were accepted, the injected clock was ignored, and a duplicate that differed only by spaces slipped through.',
  implementation: SERVICE,
  bugs: [
    { name: 'blank titles are accepted', replace: ["title.trim() === ''", "title === ''"] },
    { name: 'the injected clock is ignored', replace: ['createdAt: now()', 'createdAt: Date.now()'] },
    { name: 'duplicates that differ by spaces get through', replace: ['t.title === trimmed', 't.title === title'] },
  ],
  solution: code`
    import { test } from 'node:test';
    import assert from 'node:assert/strict';
    import { makeTodoService } from './todo-service.js';

    const setup = (rows = []) => {
      const repo = {
        findAll: () => rows.map((r) => ({ ...r })),
        findById: (id) => rows.find((r) => r.id === id) ?? null,
        insert: (row) => rows.push({ ...row }),
      };
      return { rows, service: makeTodoService({ repo, now: () => 1000, idGen: () => 't1' }) };
    };

    test('create trims the title and stamps the injected clock and id', () => {
      const { rows, service } = setup();
      assert.deepEqual(service.create('  Ship it '), { ok: true, value: { id: 't1', title: 'Ship it', done: false, createdAt: 1000 } });
      assert.equal(rows.length, 1);
    });

    test('a blank title is a VALIDATION error and nothing is stored', () => {
      const { rows, service } = setup();
      assert.equal(service.create('   ').error?.code, 'VALIDATION');
      assert.equal(rows.length, 0);
    });

    test('a duplicate that differs only by spaces is a CONFLICT', () => {
      const { service } = setup([{ id: 'a', title: 'Ship it', done: false, createdAt: 0 }]);
      assert.equal(service.create(' Ship it ').error?.code, 'CONFLICT');
    });
  `,
  hints: [
    'Build the fake repo over a plain array so a test can assert what was inserted.',
    'Pass `now: () => 1000`: a fixed clock is the only way to assert an exact `createdAt`.',
    'For the duplicate bug, store `Ship it` and create `" Ship it "`: the two only match after trimming.',
  ],
  explanation: 'This is what "test each layer at its seam" means in practice: the service is a function of its injected collaborators, so the test controls them completely and runs in microseconds. Rules such as trimming, duplicates and timestamps are proven here once; the HTTP tests of the whole app then only need to show that the layers are wired together (one happy path and one error per route), not re-check every rule.',
});

// ---------------------------------------------------------------- per-lesson additions

const LESSONS = {
  // The warm-up items retrieve the prerequisite courses' ideas; the derived core (3 items) is kept explicitly.
  'warmup-bridge': {
    wrap: {
      'quiz-middleware-contract': ['express-api/middleware-and-routing/middleware-order', 'core'],
      'require-json-middleware': ['express-api/middleware-and-routing/middleware-order', 'core'],
      'quiz-params-safe': ['sql-data/mutations-and-modeling/parameterize-allowlist', 'extra'],
      'sql-join-owner-param': ['sql-data/queries/inner-vs-left-join', 'extra'],
      'output-left-join-count': ['sql-data/queries/inner-vs-left-join', 'extra'],
      'toggle-todo-state': ['react-state/state-mechanics/immutable-state-updates', 'core'],
      'quiz-create-status': ['http-rest/http/status-by-scenario', 'extra'],
    },
  },
  pagination: {
    tiers: { 'quiz-cursor-vs-offset': 'core', 'paginate-rows': 'core', 'cursor-page': 'core', 'trace-keyset-loop': 'core' },
    project: `Cursor pages over a stock ledger come back in ${INV('pagination', 'Cursor-paginated lists')}.`,
  },
  'filtering-sorting': {
    recap: '> **Retrieve from courses 5 and 10.** Query values arrive as strings, or not at all, and are parsed and defaulted before use ([Params & Query in Handlers](/lesson/express-api/handlers/route-params-and-query)); a boundary accepts only allowlisted values and fails fast on the rest ([Guards, Assertions, and Fail-Fast](/lesson/errors-modules/errors/defensive-coding)). The two Retrieve items check that; this lesson\'s new angle is mapping those allowlisted fields onto real columns for filters and sorts.',
    openers: [
      retrieve('express-api/handlers/params-are-strings', quiz({
        slug: 'retrieve-query-strings',
        title: 'What the query string gives you',
        prompt: '`GET /todos?limit=5&done=false` reaches an Express handler. What are `req.query.limit` and `req.query.done`?',
        options: [
          'The strings `"5"` and `"false"`: query values stay text until you parse them',
          'The number `5` and the boolean `false`, because Express parses JSON-like values',
          'The number `5` and the string `"false"`, because only digits are converted',
          '`undefined` for both, unless `express.json()` is registered before the route',
        ],
        answer: 0,
        skills: ['crud-validation'],
        explanation: 'The query string is text, so Express hands you strings; `"false"` is truthy, which is how `?done=false` ends up showing completed todos. `express.json()` parses request bodies, not the query. Course 10 owns this; here every filter and sort parameter starts as one of those strings.',
      })),
      retrieve('errors-modules/errors/guard-the-boundary', quiz({
        slug: 'retrieve-boundary-allowlist',
        title: 'Guard the boundary',
        prompt: 'A function receives `sort` straight from the query string and will use it to order rows. Which check belongs at that boundary?',
        options: [
          'Compare it with an allowlist of known values and reject anything else',
          'Escape the quotes in it so it can be pasted into the SQL text safely',
          'Accept it whenever the request carries a valid session token',
          'Lower-case it, since values that only differ by case are harmless',
        ],
        answer: 0,
        skills: ['crud-validation'],
        explanation: 'At a boundary you accept what you know and fail fast on everything else: an allowlist cannot be talked around, while escaping is easy to get wrong and a signed-in user can still send anything. Course 5 owns the rule; this lesson applies it to column names.',
      })),
    ],
  },
  'auth-tokens': {
    recap: '> **Retrieve from courses 9 and 10.** Credentials travel in the `Authorization` header or an HttpOnly cookie, never in the URL ([Headers, Content Types & Auth](/lesson/http-rest/http/headers-and-content)), and auth middleware turns them into `req.user` or a 401 while the per-resource ownership check answers 403 or 404 ([Auth Middleware](/lesson/express-api/middleware-and-routing/auth-middleware)). The two Retrieve items check that; this lesson\'s new angle is the token itself: how to sign it so it cannot be forged, and how to store the password behind it.',
    openers: [
      retrieve('express-api/middleware-and-routing/authn-then-authz', quiz({
        slug: 'retrieve-authn-authz',
        title: '401, 403 or 404?',
        prompt: 'Ada is signed in (the auth middleware set `req.user = { id: 1 }`) and sends `DELETE /todos/9`, which belongs to Grace. What should the API answer?',
        options: [
          '404 (or 403) from the ownership check: Ada is authenticated, not authorized',
          '401 from the auth middleware, because a failed ownership check ends the session',
          '204, because authentication already proved who Ada is, so the delete may run',
          '400, because the id in the URL does not match the user id in the session',
        ],
        answer: 0,
        skills: ['authorization'],
        explanation: 'Authentication answers "who is calling?" (401 when nobody valid is); authorization answers "may this caller touch this row?" (403, or 404 to avoid confirming the row exists). Ada is a valid caller, so the session stays alive and only this request is refused. Course 10 owns this split; here you build the token the middleware reads.',
      })),
      retrieve('http-rest/http/credentials-in-headers', quiz({
        slug: 'retrieve-credentials-where',
        title: 'Where credentials travel',
        prompt: 'A mobile client must send its session token with every API request. Where does the token go?',
        options: [
          'In the `Authorization: Bearer <token>` header of each request',
          'In the query string as `?token=...`, so proxies can route on it',
          'In the JSON body of every request, GET requests included',
          'In an `X-User-Id` header that names the signed-in user directly',
        ],
        answer: 0,
        skills: ['tokens'],
        explanation: 'The `Authorization` header is made for credentials: it is not logged in access logs or stored in browser history the way URLs are, and GET requests have no body. A header that just names the user is no credential at all: anyone can type any id.',
      })),
    ],
    project: `The same HMAC-over-the-body check, with a timestamp window and \`timingSafeEqual\`, verifies supplier webhooks in ${INV('supplier-webhooks', 'Receive supplier webhooks')}.`,
  },
  'caching-idempotency': {
    recap: '> **Retrieve from course 9.** GET, PUT and DELETE are idempotent, so a client may resend them after a timeout; POST is not, which is why a retried POST needs an idempotency key ([Methods: Safety & Idempotency](/lesson/http-rest/http/methods-and-semantics)). The first item checks that. This lesson builds the server side of both: ETag preconditions for reads and writes, and the store that replays a keyed POST.',
    openers: [
      retrieve('http-rest/http/safe-and-idempotent', quiz({
        slug: 'retrieve-safe-retry',
        title: 'Which request is safe to resend?',
        prompt: 'A request times out and the client cannot tell whether the server processed it. Which one may it simply send again?',
        options: [
          '`PUT /todos/7` with the full new todo: repeating it leaves the same state',
          '`POST /orders` with the same body, because servers drop exact duplicates by default',
          '`POST /payments` after a five-second wait, so the first attempt has surely finished',
          '`PATCH /counters/3` with `{ "increment": 1 }`, since PATCH is idempotent like PUT',
        ],
        answer: 0,
        skills: ['idempotency', 'http-semantics'],
        explanation: 'PUT replaces the resource with the same representation, so two PUTs end in the same state as one. A POST runs its side effect again (a second order, a second charge), whatever the delay, unless it carries an idempotency key. A PATCH that increments is not idempotent at all: each copy adds one more.',
      })),
    ],
    section: {
      before: '### Common mistakes',
      md: `### Preconditions on writes: If-Match

The same ETag guards updates. The client sends the ETag it read back in \`If-Match\`; if the resource changed in the meantime, the server answers **412 Precondition Failed** instead of overwriting someone else's edit. A missing resource matches nothing, not even \`*\`, so \`If-Match: *\` means "only if it exists". Reads use \`If-None-Match\` and get **304**; writes use \`If-Match\` and get **412**. The version column in the next module's UPDATE is the database half of the same idea.

`,
    },
    tiers: { 'quiz-idempotency-key': 'core', 'idempotency-store': 'core' },
    add: [preconditionStatus],
    project: `Idempotency keys come back twice in inventory-api: a retried CSV upload is replayed instead of imported again in ${INV('csv-import', 'CSV import with per-row errors and an idempotency key')}, and the alert worker sends every outbox row with that row's \`Idempotency-Key\` so the supplier can drop duplicates in ${INV('alerts-outbox', 'Low-stock alerts via an outbox and a worker')}.`,
  },
  'sql-crud-integration': {
    recap: '> **Retrieve from course 2.** Map every row to the API shape with an explicit object literal: pick, rename, convert, and never pass internal columns through ([Reshaping Records: the CRUD Workhorse](/lesson/arrays-objects/data-shaping/transformations)). The first item asks for exactly that on a SQLite row; this lesson\'s new angle is the SQL that produces those rows: parameterised, scoped to the owner and explicitly ordered.',
    openers: [todoRowToDto],
    tiers: { 'sql-list-page': 'core' },
    add: [reviewTodoSql],
  },
  'transactions-and-consistency': {
    recap: '> **Retrieve from course 11.** Every UPDATE and DELETE is scoped by id and owner, and `changes === 0` means 404 ([INSERT, UPDATE, DELETE, RETURNING](/lesson/sql-data/mutations-and-modeling/insert-update-delete)). The first item checks that. This lesson adds what one statement cannot give you: several writes that succeed or fail together, and a version check that turns a lost update into a 409.',
    openers: [
      retrieve('sql-data/mutations-and-modeling/scoped-writes', quiz({
        slug: 'retrieve-changes-zero',
        title: 'Zero rows changed',
        prompt: '`UPDATE todos SET done = 1 WHERE id = ? AND user_id = ?` runs for todo 42 and reports `changes: 0`. What should the endpoint answer?',
        options: [
          '404: no row matched, so the todo is missing or belongs to another user',
          '200: the statement ran without an error, so the update counts as a success',
          '500: zero changed rows means the database rejected the statement itself',
          '204: nothing needed to change, because the todo was already marked done',
        ],
        answer: 0,
        skills: ['data-integrity'],
        explanation: 'Zero changes means the WHERE matched nothing: the id does not exist or is not this user\'s, and both are a 404 for this caller. SQLite counts matched rows, so an already-done todo still reports `changes: 1`; and a rejected statement throws instead of returning 0. Course 11 owns this rule; here it becomes the signal for a stale version too.',
      })),
    ],
    tiers: { 'with-transaction': 'core', 'update-if-version': 'core' },
    project: `Atomic multi-row writes come back in ${INV('transfers', 'Atomic transfers between locations')}, and an outbox row written in the same transaction as the stock movement it announces is ${INV('alerts-outbox', 'Low-stock alerts via an outbox and a worker')}.`,
  },
  'migrations-thinking': {
    project: `Migration 4 of task-api adds projects and ordered tasks to a schema that already holds data in ${API('projects-ordering', 'Projects and ordered tasks')}. Renaming a column with no downtime (expand, backfill, contract, over two releases) is ${SHIP('zero-downtime-migration', 'Rename a column with expand, backfill, contract')}.`,
  },
  'validation-pipeline': {
    recap: '> **Retrieve from course 9.** Validate every request body at the edge with explicit rules and report every field error at once ([Validating Request Bodies](/lesson/http-rest/rest-and-urls/request-validation)). The first item checks that. This lesson\'s new angle is the full pipeline this course owns: sanitize, coerce, validate against one spec and pass clean data inward; later courses reuse it instead of writing another validator.',
    openers: [
      retrieve('http-rest/rest-and-urls/validate-request-bodies', quiz({
        slug: 'retrieve-all-field-errors',
        title: 'What a 422 carries',
        prompt: 'A create endpoint receives `{ "title": "", "priority": 9 }`. The title is required and the priority must be 1 to 5. What should the 422 response carry?',
        options: [
          'Both field errors, keyed by field, so the form can show them together',
          'Only the first error found, so the client fixes one problem at a time',
          'A generic "invalid request", so attackers learn nothing about the rules',
          'Nothing: a 422 status alone tells the client that the body was wrong',
        ],
        answer: 0,
        skills: ['crud-validation'],
        explanation: 'Returning every field error at once lets the client fix the whole form in one round trip, and keying them by field lets the UI put each message next to its input. Validation rules are not secrets: the form already shows them. Course 9 owns this rule; this lesson builds the pipeline that produces those errors.',
      })),
    ],
  },
  'service-layer': {
    recap: '> **Retrieve from course 9.** The status follows the scenario: 400 for a malformed request, 422 for an invalid field, 401 or 403, 404, and 409 for a clash with the current state ([Status Codes](/lesson/http-rest/http/status-codes)). The first item checks that. Here the choice moves to one place: the service returns a domain code, and a thin handler maps it to the status.',
    openers: [
      retrieve('http-rest/http/status-by-scenario', quiz({
        slug: 'retrieve-status-conflict',
        title: 'Pick the status',
        prompt: '`POST /projects` with a name that already exists in the team. The JSON is valid and every field passes its rules. Which status fits?',
        options: [
          '409 Conflict: a valid request that clashes with the current state',
          '400 Bad Request: the server cannot accept what the client sent',
          '422 Unprocessable Content: a field value breaks a validation rule',
          '403 Forbidden: the user may not create a second project of that name',
        ],
        answer: 0,
        skills: ['http-semantics', 'error-contracts'],
        explanation: 'Nothing is wrong with the request on its own: it conflicts with a row that already exists, which is exactly 409. 400 and 422 describe the request itself, and 403 is about who the caller is. In this lesson the service returns `CONFLICT` and the handler owns the mapping to 409.',
      })),
    ],
  },
  'systems-view': {
    project: `### Build it for real\n\nThe transactional outbox and an idempotent consumer are a real project step: ${INV('alerts-outbox', 'Low-stock alerts via an outbox and a worker')}, where two workers must never send one row twice and a worker killed mid-delivery is taken over after its lease expires.`,
  },
  'capstone-drills': {
    tiers: { 'make-api-sqlite': 'challenge' },
    add: [whichLayer, whichLayerOwner, whichLayerConflict, testServiceSeam],
    section: {
      before: '### Build it for real',
      md: `### Which layer owns it?

Every rule in this course has one home, and that home decides where a bug is fixed and which test proves it:

| Layer | Owns | Tested with |
|---|---|---|
| Route + middleware | who may call (401), the order of stages | one HTTP request per route |
| Validation | input shape and rules (422 with field errors, 400 for a body that cannot be read) | request bodies |
| Service | business rules, domain errors, injected clock and ids | a fake repository |
| Repository + SQL | owner scope, versions, ordering, transactions | a real (in-memory) database |

Test each layer at its seam, where you can control what goes in, and test the whole stack over HTTP only for the wiring: one happy path and one error per route.

`,
    },
  },
};

const insertBefore = (text, anchor, md) => {
  const at = text.indexOf(anchor);
  if (at < 0) throw new Error(`withReinforce: anchor ${JSON.stringify(anchor)} not found`);
  return text.slice(0, at) + md + text.slice(at);
};

/** Puts the recap right after the lesson's first `## ` heading (or at the top). */
const withRecap = (text, recap) => {
  const m = /^## .*$/m.exec(text);
  if (!m) return `\n${recap}\n${text}`;
  const end = m.index + m[0].length;
  return `${text.slice(0, end)}\n\n${recap}${text.slice(end)}`;
};

/** Adds retrieval openers, recaps, tiers, items and project links to a module's lessons (after withCore). */
export function withReinforce(mod) {
  return {
    ...mod,
    lessons: mod.lessons.map((l) => {
      const add = LESSONS[l.id];
      if (!add) return l;
      const ids = new Set(l.exercises.map((e) => e.id));
      for (const slug of [...Object.keys(add.tiers ?? {}), ...Object.keys(add.wrap ?? {})]) if (!ids.has(slug)) throw new Error(`withReinforce: ${l.id} has no exercise ${slug}`);
      const patched = l.exercises.map((e) => {
        const wrap = add.wrap?.[e.id];
        const tiered = add.tiers?.[e.id] ? { ...e, tier: add.tiers[e.id] } : e;
        return wrap ? retrieve(wrap[0], { ...tiered, tier: wrap[1] }) : tiered;
      });
      // New items go before the lesson's explain-back (the last core written item), if it has one.
      const last = patched.length - 1;
      const explainAt = last >= 0 && patched[last].type === 'written' && patched[last].tier === 'core' ? last : patched.length;
      const exercises = [
        ...(add.openers ?? []),
        ...patched.slice(0, explainAt),
        ...(add.add ?? []),
        ...patched.slice(explainAt),
      ];
      let explanation = l.explanation;
      if (add.recap) explanation = withRecap(explanation, add.recap);
      if (add.section) explanation = insertBefore(explanation, add.section.before, add.section.md);
      if (add.project) explanation = `${explanation.trimEnd()}\n\n${add.project}\n`;
      return { ...l, explanation, exercises };
    }),
  };
}

export const REINFORCED_LESSONS = Object.keys(LESSONS);
