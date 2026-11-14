import { writtenEx, reviewEx, retrieve, code } from '../_lib.mjs';

// Wave 15 core shape for HTTP & REST (c04, round 2): one explain-back per core lesson (each states one key idea and
// puts its "why" in the rubric), explicit core code picks, one core new-format item per module, and the retrievals
// that open a lesson whose mechanism an earlier course owns. The new lessons (fetch-client, cookies-cors-csrf,
// read-openapi) carry their explain-backs inline.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

export const EXPLAIN_BACKS = {
  'http/requests-and-responses': explain({
    slug: 'explain-request-parts',
    title: 'Explain: the parts of a request and a response',
    prompt: 'In 2–3 sentences, name the parts of an HTTP request and of a response, say what Content-Type tells the receiver, and why you read these parts first when an API call misbehaves.',
    solution:
      'A request is a method, a URL (path and query), headers and an optional body; a response is a status code, headers and a body. Content-Type says how to read the body, such as application/json. When a call fails, these parts in the network tab or the logs show whether the method, URL, auth header, body or status is wrong.',
    rubric: [
      { id: 'parts', label: 'Names method, URL, headers and body for the request, and status, headers and body for the response.' },
      { id: 'content-type', label: 'Says Content-Type describes the format of the body being sent.' },
      { id: 'why-debug', label: 'Says debugging starts by reading these parts (network tab, logs) to find which one is wrong.' },
    ],
    hints: ['What would you check first in the network tab when a POST fails?'],
    explanation: 'Every HTTP tool, from curl to the browser network tab to Express, shows exactly these parts. Knowing them by name is how you turn "the API is broken" into "the body was sent as text/plain".',
    skills: ['http-semantics'],
  }),
  'http/methods-and-semantics': explain({
    slug: 'explain-safe-idempotent',
    title: 'Explain: safe and idempotent methods',
    prompt: 'In 2–3 sentences, explain what "safe" and "idempotent" mean for HTTP methods, which common methods are which, and why a retried POST needs an idempotency key.',
    solution:
      'A safe method (GET, HEAD) only reads; an idempotent one (GET, PUT, DELETE) leaves the same state however often it runs. POST is neither, so a retry after a timeout can create a second order or charge. Retries, caches and proxies rely on these rules, so a POST that may be retried carries an Idempotency-Key the server deduplicates.',
    rubric: [
      { id: 'definitions', label: 'Defines safe (read-only) and idempotent (same effect when repeated).' },
      { id: 'which', label: 'Places GET/HEAD as safe, PUT/DELETE as idempotent, and POST as neither.' },
      { id: 'why-retries', label: 'Says retries, caches or proxies depend on these rules, so a retried POST needs an idempotency key.' },
    ],
    hints: ['What happens if the network drops right after the server charged the card?'],
    explanation: 'Method semantics are a promise to every machine between client and server. Breaking them (a GET that writes, a retried POST without a key) produces bugs that only show up under failure.',
    skills: ['http-semantics'],
  }),
  'http/status-codes': explain({
    slug: 'explain-status-choice',
    title: 'Explain: choosing the status code',
    prompt: 'In 2–3 sentences, explain how a create endpoint chooses between 201, 400, 401, 403, 404 and 409, and why the choice matters to the client.',
    solution:
      '201 with a Location header means created. 400 means the body is malformed or invalid, 401 that nobody is signed in, 403 that the user is known but not allowed, 404 that the resource does not exist (or must not be revealed), 409 that it conflicts with existing data. Clients branch on the status: log in again, show field errors, or retry.',
    rubric: [
      { id: 'success', label: 'Uses 201 (with Location) for a successful create.' },
      { id: 'errors', label: 'Distinguishes 400 invalid input, 401 not signed in, 403 not allowed, 404 missing, 409 conflict.' },
      { id: 'why-clients', label: 'Says clients branch on the status (log in, show errors, retry), so a wrong code breaks them.' },
    ],
    hints: ['For each code, what should the client do next?'],
    explanation: 'A status code is the one part of a response every client, proxy and monitoring tool reads. Choosing it by scenario, in a fixed order of checks, is what lets the client react correctly without parsing messages.',
    skills: ['http-semantics'],
  }),
  'http/headers-and-content': explain({
    slug: 'explain-headers',
    title: 'Explain: Content-Type, Accept and Authorization',
    prompt: 'In 2–3 sentences, explain the difference between Content-Type and Accept, where credentials belong in a request, and why they never go in the URL.',
    solution:
      'Content-Type describes the body being sent; Accept says which formats the client wants back. Credentials travel in the Authorization header (Bearer <token>) or an HttpOnly cookie. A URL is copied into server logs, browser history and Referer headers, so a token in the query string leaks to everyone who can read those.',
    rubric: [
      { id: 'ct-accept', label: 'Says Content-Type describes the sent body and Accept the wanted response format.' },
      { id: 'where', label: 'Puts credentials in the Authorization header (or an HttpOnly cookie).' },
      { id: 'why-url-leaks', label: 'Says URLs leak through logs, history or Referer, so tokens there are exposed.' },
    ],
    hints: ['Where does a URL end up after the request is done?'],
    explanation: 'Headers are metadata with fixed jobs. Putting each piece of information where the protocol expects it keeps content negotiation working and keeps secrets out of places that were never meant to hold them.',
    skills: ['http-semantics', 'tokens'],
  }),
  'rest-and-urls/urls-and-query-strings': explain({
    slug: 'explain-query-strings',
    title: 'Explain: build query strings with URLSearchParams',
    prompt: 'In 2–3 sentences, explain why a list endpoint\'s URL should be built and read with URLSearchParams instead of string concatenation, and what the server must still do with the values.',
    solution:
      'URLSearchParams encodes spaces, & and = for you and parses repeated keys with getAll, while concatenation breaks on "coffee & mug" and lets input inject extra parameters. Every value it returns is a string or null, so the server still converts and clamps them: page to an integer of at least 1, limit capped at a maximum.',
    rubric: [
      { id: 'encoding', label: 'Says URLSearchParams handles encoding (and repeated keys) that concatenation gets wrong.' },
      { id: 'why-injection', label: 'Says hand-built strings break on special characters or let input inject parameters.' },
      { id: 'strings', label: 'Says values are strings (or null) that must be converted and clamped.' },
    ],
    hints: ['What does `"?q=" + "coffee & mug"` send?'],
    explanation: 'The query string is a tiny serialization format with its own escaping rules. Letting the platform encode and decode it, and treating every value as untrusted text, is the same boundary discipline as validating a body.',
    skills: ['http-semantics', 'pagination'],
  }),
  'rest-and-urls/rest-resource-design': explain({
    slug: 'explain-resource-urls',
    title: 'Explain: nouns in URLs, verbs in methods',
    prompt: 'In 2–3 sentences, explain how a REST API names its URLs for a project\'s tasks, how it expresses actions such as "complete a task", and why that convention helps.',
    solution:
      'URLs name resources with plural nouns and ids, like /projects/42/tasks and /tasks/7, and the HTTP method is the verb: GET reads, POST creates, PATCH updates, DELETE removes. "Complete" becomes PATCH /tasks/7 with { "done": true }, not POST /completeTask. Predictable URLs make the API learnable and let caches and tools reason about it.',
    rubric: [
      { id: 'nouns', label: 'Uses plural nouns with ids (and nesting for ownership) in the URL.' },
      { id: 'methods-verbs', label: 'Expresses actions with methods (e.g. PATCH a field) instead of verbs in the path.' },
      { id: 'why-predictable', label: 'Says predictable URLs make the API learnable (or cacheable, tool-friendly).' },
    ],
    hints: ['Which part of the request already says "change this"?'],
    explanation: 'When every resource follows the same shape, a developer who knows one endpoint can guess the rest, and generic tooling (caches, logs, OpenAPI generators) works without special cases.',
    skills: ['http-semantics'],
  }),
  'rest-and-urls/json-apis': explain({
    slug: 'explain-error-envelope',
    title: 'Explain: one error envelope',
    prompt: 'In 2–3 sentences, describe the error body every endpoint of a JSON API should return, and why one shape for all failures is worth the discipline.',
    solution:
      'Every failure returns the same JSON shape, for example { "error": { "code": "VALIDATION", "message": "Title is required", "fields": { "title": "required" } } }, with the matching status. code is stable for programs, message is for people, fields maps inputs to errors. One shape lets the client handle every error with one function.',
    rubric: [
      { id: 'shape', label: 'Gives one shape with a machine-readable code and a human message (and field details).' },
      { id: 'with-status', label: 'Says the envelope comes with the matching status code, not a 200.' },
      { id: 'why-generic', label: 'Says one shape lets clients handle all errors generically instead of per endpoint.' },
    ],
    hints: ['How many error-handling branches does a client need if every endpoint invents its own format?'],
    explanation: 'An error envelope is a contract. Once every endpoint follows it, the client gets one error parser, the UI gets field-level messages for free, and log searches can group failures by code.',
    skills: ['error-contracts'],
  }),
  'rest-and-urls/request-validation': explain({
    slug: 'explain-validate-at-edge',
    title: 'Explain: validate at the edge',
    prompt: 'In 2–3 sentences, explain where and how a server validates a request body, what it returns when the body is invalid, and why it cannot rely on the client\'s form validation.',
    solution:
      'The handler validates the parsed body before any other code uses it: required fields, types, lengths, ranges and allowed values, collecting every field error. An invalid body gets a 400 (or 422) with the error envelope listing each field. Anyone can call the API without the form, and unvalidated input causes 500s and bad rows.',
    rubric: [
      { id: 'edge', label: 'Validates at the edge, before the data reaches business logic or the database.' },
      { id: 'all-errors', label: 'Checks required/type/range rules and returns all field errors with 400 or 422.' },
      { id: 'why-server', label: 'Says clients can bypass the form, and unvalidated input causes 500s, bad data or mass assignment.' },
    ],
    hints: ['Who else can send a POST to your API besides your own form?'],
    explanation: 'Client-side checks are a convenience for honest users; server-side validation is the actual rule. Returning every field error at once saves the user a round trip per mistake.',
    skills: ['crud-validation'],
  }),
};

/** Lesson core code picks (marked tier core; a quiz/prediction and the explain-back complete the set). */
export const CORE_CODE = {
  'rest-and-urls/urls-and-query-strings': ['build-query', 'parse-pagination'],
  'rest-and-urls/json-apis': ['ok-envelope', 'make-error'],
};

/** Other items to mark core: one new-format item per module. */
export const CORE_OTHER = {
  'client-and-browser/cookies-cors-csrf': ['review-cors-cookie-config'],
};

/** http module: review a "simplify responses" PR that breaks five status-code rules. Core in http/status-codes. */
const reviewStatusCodes = reviewEx({
  slug: 'review-status-codes',
  title: 'Review: a "simplify the responses" PR',
  prompt: 'This PR adds sign-in checks and a delete handler, and "simplifies" the responses. Flag every line that returns the wrong status (or a body that must not be there), and tag it.',
  before: code`
    export function createTask(req, store) {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      if (!title) return { status: 400, body: { error: { code: 'VALIDATION', message: 'title is required' } } };
      const task = store.insert({ title });
      return { status: 201, headers: { location: '/tasks/' + task.id }, body: task };
    }
  `,
  after: code`
    export function createTask(req, store) {
      if (!req.user) return { status: 403, body: { error: { code: 'UNAUTHENTICATED', message: 'sign in first' } } };
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      if (!title) return { status: 200, body: { ok: false, error: 'title is required' } };
      const task = store.insert({ title });
      return { status: 200, body: task };
    }

    export function deleteTask(req, store) {
      const removed = store.remove(req.params.id);
      if (!removed) return { status: 500, body: { error: { code: 'NOT_FOUND', message: 'no such task' } } };
      return { status: 204, body: { deleted: true } };
    }
  `,
  issues: [
    { match: 'status: 403', category: 'bug', note: 'Nobody is signed in: that is 401 Unauthorized. 403 means "known user, not allowed".' },
    { match: "status: 200, body: { ok: false", category: 'bug', note: 'A validation failure behind a 200 is read as success by every client and monitor. Keep the 400 and the error envelope.' },
    { match: 'return { status: 200, body: task }', category: 'bug', note: 'A create answers 201 with a Location header pointing at the new resource.' },
    { match: 'status: 500', category: 'bug', note: 'A missing task is the client asking for something that is not there: 404. A 500 pages the on-call engineer for nothing.' },
    { match: 'status: 204, body', category: 'bug', note: '204 No Content must not carry a body; drop it (or answer 200 with the body).' },
  ],
  tier: 'core',
  skills: ['http-semantics', 'error-contracts'],
  hints: ['For each return, ask what the client will do with that status.', 'There are five problems, all in the new lines.'],
  explanation:
    'Each change looks harmless in isolation, and each one breaks a client: a 403 sends signed-out users to an "access denied" page instead of the login, a 200 error is shown as success, a 200 create loses the Location, a 500 for a missing row triggers alerts and retries, and a 204 with a body confuses HTTP libraries.',
});

/** node-core retrieval at the top of urls-and-query-strings: the URL parser itself is course 8's. */
export const RETRIEVE = {
  'rest-and-urls/urls-and-query-strings': { 'output-url-parse': 'node-core/runtime/path-and-url-apis' },
};

const ADDED = {
  'http/status-codes': [reviewStatusCodes],
};

// ---------- Stronger tests (mutation survivors and "returns a new object" prompts without a freeze check) ----------

const frozen = (fn, args, expect, inputIndex = 0) => ({
  name: `${fn} leaves frozen inputs untouched and returns a new object`,
  code: [
    `const args = ${JSON.stringify(args)}.map((a) => (a && typeof a === 'object' ? Object.freeze(a) : a));`,
    `const before = JSON.stringify(args);`,
    `const got = mod.${fn}(...args);`,
    `assert.deepStrictEqual(got, ${JSON.stringify(expect)});`,
    `assert.notStrictEqual(got, args[${inputIndex}], 'return a new object, not the input');`,
    `assert.equal(JSON.stringify(args), before, 'the inputs are unchanged');`,
  ].join('\n'),
});
const cases = (fn, name, rows) => ({
  name,
  code: rows.map(([args, expect]) => `assert.deepStrictEqual(mod.${fn}(...${JSON.stringify(args)}), ${JSON.stringify(expect)});`).join('\n'),
});

export const EXTRA_TESTS = {
  'http/requests-and-responses/normalize-headers': [frozen('normalizeHeaders', [{ 'Content-Type': ' text/plain ', Accept: 'a' }], { 'content-type': 'text/plain', accept: 'a' })],
  'http/headers-and-content/merge-headers': [frozen('mergeHeaders', [{ accept: 'text/html', 'x-a': '1' }, { accept: 'application/json' }], { accept: 'application/json', 'x-a': '1' })],
  'http/headers-and-content/remove-header': [
    cases('removeHeader', 'removes a header whatever the casing, keeps the rest', [
      [[{ authorization: 'Bearer t', accept: 'application/json', 'x-trace': '9' }, 'Authorization'], { accept: 'application/json', 'x-trace': '9' }],
      [[{}, 'accept'], {}],
    ]),
    frozen('removeHeader', [{ accept: 'text/html', 'x-debug': '1' }, 'x-debug'], { accept: 'text/html' }),
  ],
  'rest-and-urls/json-apis/pick-fields': [frozen('pickFields', [{ id: 7, name: 'Ada', passwordHash: 'x' }, ['id', 'name']], { id: 7, name: 'Ada' })],
  'rest-and-urls/json-apis/redact-fields': [frozen('redactFields', [{ user: 'ada', password: 'hunter2' }, ['password']], { user: 'ada', password: '[REDACTED]' })],
  'rest-and-urls/json-apis/strip-empty-fields': [frozen('stripEmptyFields', [{ a: 1, b: null, c: 0 }], { a: 1, c: 0 })],
  'rest-and-urls/request-validation/normalize-strings': [frozen('normalizeStrings', [{ name: '  Ada ', age: 36 }], { name: 'Ada', age: 36 })],
  'rest-and-urls/request-validation/clean-body': [frozen('cleanBody', [{ name: 'Ada', role: 'admin' }, ['name', 'email']], { name: 'Ada' })],
  'http/methods-and-semantics/idempotency-key-layer': [{
    name: 'a 500 exactly is not stored either',
    code: "let runs = 0;\nconst handle = mod.createIdempotencyLayer(() => { runs++; return runs === 1 ? { status: 500, body: { error: 'boom' } } : { status: 201, body: { id: 1 } }; });\nconst req = { method: 'POST', path: '/payments', key: 'k-500', body: { amount: 5 } };\nassert.equal(handle(req).status, 500);\nconst second = handle(req);\nassert.equal(runs, 2, 'a 500 must not be replayed: run the handler again');\nassert.deepStrictEqual(second, { status: 201, body: { id: 1 } });",
  }],
  'http/status-codes/status-for-create': [cases('statusFor', 'a viewer who is not a member gets 404, not 403 (do not reveal the project)', [
    [[{ user: { id: 9, role: 'viewer' }, project: { ownerId: 1, memberIds: [2, 3] }, body: { title: 'x' }, titleTaken: false }], 404],
  ])],
  'rest-and-urls/urls-and-query-strings/parse-pagination': [cases('parsePagination', 'boundaries: page 0 falls back, perPage 1 and 100 are kept', [
    [['page=0&perPage=1'], { page: 1, perPage: 1 }],
    [['page=1&perPage=100'], { page: 1, perPage: 100 }],
  ])],
  'rest-and-urls/request-validation/is-non-empty-string': [cases('isNonEmptyString', 'a single character counts', [[['a'], true], [[' b '], true]])],
  'rest-and-urls/request-validation/validate-id-param': [cases('validateIdParam', 'id 1 is the smallest valid id', [[['1'], { ok: true, id: 1 }]])],
  'rest-and-urls/request-validation/too-long-fields': [cases('tooLong', 'exactly at the limit is fine', [[[{ name: 'abcde' }, { name: 5 }], []]])],
  'rest-and-urls/request-validation/validate-range': [{
    name: 'absent is fine, the minimum is inside, a numeric string is still not a number',
    code: "assert.equal(mod.validateRange(undefined, 'qty', 1, 10), null);\nassert.equal(mod.validateRange(1, 'qty', 1, 10), null);\nassert.equal(mod.validateRange('50', 'qty', 1, 10), 'qty must be a number');\nassert.equal(mod.validateRange(NaN, 'qty', 1, 10), 'qty must be a number');",
  }],
  'rest-and-urls/request-validation/validate-new-todo': [cases('validateNewTodo', 'a title of exactly 100 characters is allowed, 101 is not', [
    [[{ title: 'a'.repeat(100) }], []],
    [[{ title: 'a'.repeat(101) }], ['title must be at most 100 characters']],
  ])],
  'rest-and-urls/request-validation/validate-new-user': [cases('validateNewUser', 'boundaries: age 13 and 120 and a 50-character name are allowed', [
    [[{ name: 'n'.repeat(50), email: 'a@x.io', age: 13 }], []],
    [[{ name: 'Ada', email: 'a@x.io', age: 120 }], []],
    [[{ name: 'Ada', email: 'a@x.io', age: 121 }], ['age must be between 13 and 120']],
  ])],
  'rest-and-urls/request-validation/validate-body-generic': [cases('validateBody', 'a string exactly at maxLength passes', [
    [[{ title: 'abc' }, { title: { type: 'string', maxLength: 3 } }], []],
  ])],
  'rest-and-urls/request-validation/process-registration': [cases('processRegistration', 'one error is enough to reject; a 50-character name is allowed', [
    [[{ name: 'Ada', email: 'nope' }], { ok: false, errors: ['email must contain @'] }],
    [[{ name: 'n'.repeat(50), email: 'a@x.io' }], { ok: true, user: { name: 'n'.repeat(50), email: 'a@x.io', role: 'user' } }],
  ])],
  'client-and-browser/fetch-client/retry-fetch': [{
    name: 'waits for sleep() to finish before the next attempt',
    code: "let calls = 0; let release;\nconst statuses = [503, 200];\nconst fetchFn = async () => new Response('', { status: statuses[calls++] });\nconst p = mod.fetchWithRetry(fetchFn, '/x', {}, { sleep: () => new Promise((r) => { release = r; }) });\nawait new Promise((r) => setTimeout(r, 20));\nassert.equal(calls, 1, 'await sleep(ms) before fetching again');\nrelease();\nconst res = await p;\nassert.equal(res.status, 200);\nassert.equal(calls, 2);",
  }],
};

/** Adds the explain-backs and new items, marks the core picks and wraps the retrievals (mutates and returns the course). */
export function applyCoreShape(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    if (ADDED[key]) l.exercises = [...l.exercises, ...ADDED[key]];
    if (EXPLAIN_BACKS[key]) l.exercises = [...l.exercises, EXPLAIN_BACKS[key]];
    for (const slug of [...(CORE_CODE[key] ?? []), ...(CORE_OTHER[key] ?? [])]) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`http-rest: no exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`${key}/${ex.id}`); }
    }
    const wraps = RETRIEVE[key];
    if (wraps) {
      l.exercises = l.exercises.map((e) => (wraps[e.id] ? retrieve(wraps[e.id], e) : e));
      l.exercises = [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)];
    }
  }
  const unused = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (unused.length) throw new Error(`http-rest: EXTRA_TESTS for unknown exercises: ${unused.join(', ')}`);
  return course;
}
